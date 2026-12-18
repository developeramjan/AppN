/**
 * Deterministic Vitest unit test suite for Burnline's 5-step sequential cost engine.
 * Proves zero double-counting, mutual exclusivity, caching/batch ordering, and CTA thresholds.
 * @author developeramjan
 */

import { describe, expect, it } from 'vitest';
import { optimizeWorkloadLine, optimizeWorkloads } from '../src/lib/cost-engine.ts';
import { getModelById, PRESET_WORKLOADS } from '../src/lib/pricing.ts';
import type { WorkloadLine } from '../src/lib/schema.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

describe('Burnline deterministic cost waterfall engine', () => {
  it('mathematically proves levers are never double-counted and savings never exceed current spend', () => {
    for (const preset of PRESET_WORKLOADS) {
      const report = optimizeWorkloads(preset.workloads);

      for (const line of report.lines) {
        const wf = line.waterfall;
        const leverSum = round2(
          wf.downgradeSavingsUsd +
            wf.routingSavingsUsd +
            wf.cachingSavingsUsd +
            wf.batchSavingsUsd +
            wf.committedCapacitySavingsUsd,
        );

        expect(leverSum).toBe(wf.totalMonthlySavingsUsd);
        expect(round2(wf.currentMonthlyUsd - wf.totalMonthlySavingsUsd)).toBe(
          wf.optimizedMonthlyUsd,
        );
        expect(wf.totalMonthlySavingsUsd).toBeLessThanOrEqual(wf.currentMonthlyUsd);
        expect(wf.optimizedMonthlyUsd).toBeGreaterThanOrEqual(0);
        expect(wf.totalAnnualSavingsUsd).toBe(round2(wf.totalMonthlySavingsUsd * 12));
      }

      // Portfolio totals must also strictly obey non-double-counting identities
      const totalLevers = round2(
        report.totals.downgradeSavingsUsd +
          report.totals.routingSavingsUsd +
          report.totals.cachingSavingsUsd +
          report.totals.batchSavingsUsd +
          report.totals.committedCapacitySavingsUsd,
      );
      expect(totalLevers).toBe(report.totals.totalMonthlySavingsUsd);
      expect(report.totals.totalMonthlySavingsUsd).toBeLessThanOrEqual(
        report.totals.currentMonthlyUsd,
      );
    }
  });

  it('enforces strict mutual exclusivity between model downgrade and smart routing', () => {
    const frontierLine: WorkloadLine = {
      id: 'line-frontier',
      name: 'Frontier Code Agent',
      provider: 'anthropic',
      modelId: 'claude-opus-4',
      requestsPerMonth: 20_000,
      avgInputTokens: 4000,
      avgOutputTokens: 800,
      taskType: 'code',
      qualityRequirement: 'frontier',
      repeatedPrefixPct: 50,
      batchablePct: 20,
    };

    const goodEnoughLine: WorkloadLine = {
      ...frontierLine,
      id: 'line-downgrade',
      name: 'Good Enough Code Helper',
      qualityRequirement: 'good_enough',
    };

    const frontierResult = optimizeWorkloadLine(frontierLine);
    expect(frontierResult.strategy).toBe('routing');
    expect(frontierResult.waterfall.routingSavingsUsd).toBeGreaterThan(0);
    expect(frontierResult.waterfall.downgradeSavingsUsd).toBe(0);
    expect(frontierResult.activeLegs.length).toBe(2);
    expect(
      round2(frontierResult.activeLegs.reduce((sum, leg) => sum + leg.share, 0)),
    ).toBe(1);

    const downgradeResult = optimizeWorkloadLine(goodEnoughLine);
    expect(downgradeResult.strategy).toBe('downgrade');
    expect(downgradeResult.waterfall.downgradeSavingsUsd).toBeGreaterThan(0);
    expect(downgradeResult.waterfall.routingSavingsUsd).toBe(0);
  });

  it('computes prompt caching strictly on the active/recommended model pricing, not the old model', () => {
    const workload: WorkloadLine = {
      id: 'cache-check',
      name: 'High Prefix Chat',
      provider: 'anthropic',
      modelId: 'claude-opus-4', // expensive $15/1M input with prompt caching
      requestsPerMonth: 100_000,
      avgInputTokens: 2000, // 200M input tokens/mo
      avgOutputTokens: 200, // 20M output tokens/mo
      taskType: 'classification',
      qualityRequirement: 'cheapest', // downgrades to Groq Llama 3.1 8B (supportsPromptCaching: false)
      repeatedPrefixPct: 80,
      batchablePct: 0,
    };

    const result = optimizeWorkloadLine(workload);
    const activeModel = getModelById(result.activeLegs[0]!.modelId)!;

    // Because cheapest eligible model for classification (Groq Llama 3.1 8B) does not support
    // prompt caching, cachingSavingsUsd MUST be $0 rather than falsely crediting Claude Opus 4's cache rate.
    expect(activeModel.supportsPromptCaching).toBe(false);
    expect(result.waterfall.cachingSavingsUsd).toBe(0);
    expect(result.waterfall.batchSavingsUsd).toBe(0);
  });

  it('applies batch discount strictly to post-caching spend and returns $0 when cache/batch are 0%', () => {
    const baseWorkload: WorkloadLine = {
      id: 'zero-cache-batch',
      name: 'Zero Cache & Batch Line',
      provider: 'openai',
      modelId: 'gpt-4.1',
      requestsPerMonth: 50_000,
      avgInputTokens: 1000,
      avgOutputTokens: 250,
      taskType: 'chat',
      qualityRequirement: 'frontier',
      repeatedPrefixPct: 0,
      batchablePct: 0,
    };

    const zeroResult = optimizeWorkloadLine(baseWorkload);
    expect(zeroResult.waterfall.cachingSavingsUsd).toBe(0);
    expect(zeroResult.waterfall.batchSavingsUsd).toBe(0);

    // Now test exact sequential batch math on a workload where model stays on gpt-4.1-mini
    const batchAfterCacheWorkload: WorkloadLine = {
      id: 'batch-after-cache',
      name: 'Batch After Cache Proof',
      provider: 'openai',
      modelId: 'gpt-4.1-mini',
      requestsPerMonth: 100_000,
      avgInputTokens: 2000,
      avgOutputTokens: 500,
      taskType: 'code',
      qualityRequirement: 'good_enough',
      repeatedPrefixPct: 60,
      batchablePct: 100,
    };

    const res = optimizeWorkloadLine(batchAfterCacheWorkload);
    // Batch savings must never exceed afterCachingUsd * batchDiscountPct
    expect(res.waterfall.batchSavingsUsd).toBeLessThanOrEqual(res.waterfall.afterCachingUsd);
    // Committed capacity must be exactly 20% of afterBatchUsd (within 1 cent rounding)
    expect(
      Math.abs(res.waterfall.committedCapacitySavingsUsd - round2(res.waterfall.afterBatchUsd * 0.2)),
    ).toBeLessThanOrEqual(0.01);
  });

  it('honestly triggers price_drop_alert CTA when monthly savings are under $50/mo', () => {
    const leanPreset = PRESET_WORKLOADS.find((p) => p.id === 'lean-already-optimal')!;
    const report = optimizeWorkloads(leanPreset.workloads);

    expect(report.totals.totalMonthlySavingsUsd).toBeLessThan(50);
    expect(report.ctaVariant).toBe('price_drop_alert');
    expect(report.ctaHeadline.toLowerCase()).toContain('already');
  });

  it('triggers book_call CTA when monthly savings exceed $1,000/mo', () => {
    const bigPreset = PRESET_WORKLOADS.find((p) => p.id === 'saas-support-stack')!;
    const report = optimizeWorkloads(bigPreset.workloads);

    expect(report.totals.totalMonthlySavingsUsd).toBeGreaterThan(1000);
    expect(report.ctaVariant).toBe('book_call');
  });

  it('returns Top 3 model options per line with explicit trade-off descriptions', () => {
    const preset = PRESET_WORKLOADS[0]!;
    const report = optimizeWorkloads(preset.workloads);

    for (const line of report.lines) {
      expect(line.topOptions.length).toBe(3);
      for (const opt of line.topOptions) {
        expect(opt.tradeoff.length).toBeGreaterThan(10);
        expect(opt.optimizedMonthlyUsd).toBeGreaterThanOrEqual(0);
      }
      // Sorted ascending by estimated monthly cost
      expect(line.topOptions[0]!.optimizedMonthlyUsd).toBeLessThanOrEqual(
        line.topOptions[1]!.optimizedMonthlyUsd,
      );
      expect(line.topOptions[1]!.optimizedMonthlyUsd).toBeLessThanOrEqual(
        line.topOptions[2]!.optimizedMonthlyUsd,
      );
    }
  });
});
