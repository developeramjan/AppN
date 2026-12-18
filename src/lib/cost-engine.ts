/**
 * 100% deterministic LLM cost optimization engine.
 * Enforces a strict 5-step sequential waterfall so savings levers NEVER double-count.
 * Zero LLM calls are made anywhere in this module.
 * @author developeramjan
 */

import { OPTIMIZER_CONSTANTS } from './meta.ts';
import {
  getModelById,
  MODEL_CATALOG,
  PROVIDER_MAP,
  type ModelPricing,
  type ModelSizeTier,
} from './pricing.ts';
import type { CtaVariant, ProviderId, WorkloadLine } from './schema.ts';
import {
  describeModelTradeoff,
  getEligibleModels,
  getRoutingCompanionCandidates,
  getTaskCapability,
  type TaskCapability,
} from './tiers.ts';

export interface ActiveModelLeg {
  modelId: string;
  displayName: string;
  provider: ProviderId;
  /** Fraction of workload requests served by this leg (sums to 1.0 across legs). */
  share: number;
  role: 'primary' | 'frontier_hard' | 'routed_easy';
}

export interface ModelComparisonOption {
  modelId: string;
  displayName: string;
  provider: ProviderId;
  providerName: string;
  tier: ModelSizeTier;
  taskCapability: TaskCapability;
  /** Estimated monthly cost after applying this workload's caching, batch, and committed discounts. */
  optimizedMonthlyUsd: number;
  /** Baseline uncached on-demand monthly cost on this model. */
  uncachedMonthlyUsd: number;
  /** Monthly savings compared to the user's current unoptimized spend (can be 0 or negative if more expensive). */
  monthlySavingsVsCurrentUsd: number;
  isCurrent: boolean;
  isRecommended: boolean;
  tradeoff: string;
}

export interface LineWaterfallBreakdown {
  /** Step 1: Baseline unoptimized monthly spend on current model. */
  currentMonthlyUsd: number;
  /** Step 2a: Savings from switching to a cheaper eligible model (mutually exclusive with routing). */
  downgradeSavingsUsd: number;
  /** Step 2b: Savings from 60% frontier / 40% small smart routing (mutually exclusive with downgrade). */
  routingSavingsUsd: number;
  /** Spend remaining after Step 2. */
  afterModelStepUsd: number;
  /** Step 3: Prompt caching savings computed strictly on the active/recommended model leg(s). */
  cachingSavingsUsd: number;
  /** Spend remaining after Step 3. */
  afterCachingUsd: number;
  /** Step 4: Batch API savings computed strictly on post-caching spend of eligible traffic. */
  batchSavingsUsd: number;
  /** Spend remaining after Step 4. */
  afterBatchUsd: number;
  /** Step 5: Meterline Committed Capacity (flat 20% off remaining spend; labeled assumption). */
  committedCapacitySavingsUsd: number;
  /** Final optimized monthly spend after all 5 sequential steps. */
  optimizedMonthlyUsd: number;
  /** Total monthly savings = currentMonthlyUsd - optimizedMonthlyUsd. */
  totalMonthlySavingsUsd: number;
  /** Total annual savings = totalMonthlySavingsUsd * 12. */
  totalAnnualSavingsUsd: number;
  /** Percentage saved off currentMonthlyUsd (0-100). */
  savingsPct: number;
}

export interface LineOptimizationResult {
  workloadId: string;
  workloadName: string;
  currentModelId: string;
  currentModelName: string;
  currentProvider: ProviderId;
  strategy: 'downgrade' | 'routing' | 'keep_current';
  routingSplitLabel: string | null;
  activeLegs: ActiveModelLeg[];
  monthlyInputTokensM: number;
  monthlyOutputTokensM: number;
  waterfall: LineWaterfallBreakdown;
  /** 1-sentence plain-English explanation of the deterministic recommendation. */
  reason: string;
  /** Top 3 model options ranked with monthly cost, quality tier, and explicit trade-off. */
  topOptions: ModelComparisonOption[];
}

export interface WaterfallChartDatum {
  key:
    | 'current'
    | 'downgrade'
    | 'routing'
    | 'caching'
    | 'batch'
    | 'committed'
    | 'optimized';
  label: string;
  amountUsd: number;
  isSavingsLever: boolean;
  description: string;
}

export interface OptimizationReportResult {
  calculatedAt: string;
  lines: LineOptimizationResult[];
  totals: LineWaterfallBreakdown;
  waterfallChart: WaterfallChartDatum[];
  ctaVariant: CtaVariant;
  ctaHeadline: string;
  ctaDescription: string;
  assumptions: {
    committedCapacityDiscountPct: number;
    routingEasySharePct: number;
    routingHardSharePct: number;
    promptCacheHitRatioPct: number;
    waterfallOrder: readonly string[];
  };
}

export const WATERFALL_STEP_ORDER = [
  '1. Current monthly spend (on-demand list price)',
  '2. Model downgrade OR 60/40 frontier smart routing (mutually exclusive)',
  '3. Prompt caching on the active/recommended model pricing (85% warm hit / 15% write)',
  '4. Async batch discount on remaining post-cache spend',
  `5. Meterline Committed Capacity (${OPTIMIZER_CONSTANTS.COMMITTED_CAPACITY_DISCOUNT_PCT}% assumption off remaining spend)`,
] as const;

function roundCurrency(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-9) return 0;
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Raw uncached on-demand monthly cost for a model given monthly millions of input/output tokens.
 */
export function computeBaseModelCost(
  model: ModelPricing,
  inputTokensM: number,
  outputTokensM: number,
): number {
  return inputTokensM * model.inputPer1M + outputTokensM * model.outputPer1M;
}

/**
 * Computes prompt caching savings for a single model leg on a given share of input tokens.
 * Uses real cache read & cache write pricing with an explicit 85% read / 15% write ratio.
 */
function computeLegCachingSavings(
  model: ModelPricing,
  legInputTokensM: number,
  repeatedPrefixPct: number,
): number {
  const prefixFraction = clamp(repeatedPrefixPct, 0, 95) / 100;
  if (!model.supportsPromptCaching || prefixFraction <= 0 || legInputTokensM <= 0) {
    return 0;
  }

  const repeatedTokensM = legInputTokensM * prefixFraction;
  const uncachedPrefixCost = repeatedTokensM * model.inputPer1M;
  const effectiveCachedRate =
    OPTIMIZER_CONSTANTS.PROMPT_CACHE_HIT_RATIO * model.cacheReadPer1M +
    OPTIMIZER_CONSTANTS.PROMPT_CACHE_WRITE_RATIO * model.cacheWritePer1M;
  const cachedPrefixCost = repeatedTokensM * effectiveCachedRate;

  return Math.max(0, uncachedPrefixCost - cachedPrefixCost);
}

/**
 * Evaluates a single candidate model end-to-end (after caching, batch, and committed capacity)
 * for fair comparison in the Top 3 options list.
 */
function evaluateSingleModelEndToEnd(
  model: ModelPricing,
  inputTokensM: number,
  outputTokensM: number,
  repeatedPrefixPct: number,
  batchablePct: number,
): { uncachedMonthlyUsd: number; optimizedMonthlyUsd: number } {
  const uncached = computeBaseModelCost(model, inputTokensM, outputTokensM);
  const cacheSaving = computeLegCachingSavings(model, inputTokensM, repeatedPrefixPct);
  const afterCache = Math.max(0, uncached - cacheSaving);
  const batchFraction = clamp(batchablePct, 0, 100) / 100;
  const batchSaving =
    model.batchDiscountPct > 0 ? afterCache * batchFraction * (model.batchDiscountPct / 100) : 0;
  const afterBatch = Math.max(0, afterCache - batchSaving);
  const committedSaving =
    afterBatch * (OPTIMIZER_CONSTANTS.COMMITTED_CAPACITY_DISCOUNT_PCT / 100);
  const optimized = Math.max(0, afterBatch - committedSaving);

  return {
    uncachedMonthlyUsd: roundCurrency(uncached),
    optimizedMonthlyUsd: roundCurrency(optimized),
  };
}

function formatMoneyCompact(amount: number): string {
  if (amount >= 1000) {
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function buildLineReason(
  workload: WorkloadLine,
  currentModel: ModelPricing,
  strategy: 'downgrade' | 'routing' | 'keep_current',
  primaryTarget: ModelPricing,
  routedCompanion: ModelPricing | null,
  waterfall: LineWaterfallBreakdown,
): string {
  if (waterfall.totalMonthlySavingsUsd < 1) {
    return `${currentModel.displayName} is already at or near the lowest cost for this ${workload.taskType} workload with current traffic settings.`;
  }

  const extraLevers: string[] = [];
  if (waterfall.cachingSavingsUsd >= 1) {
    extraLevers.push(`prompt caching (${formatMoneyCompact(waterfall.cachingSavingsUsd)}/mo)`);
  }
  if (waterfall.batchSavingsUsd >= 1) {
    extraLevers.push(`async batching (${formatMoneyCompact(waterfall.batchSavingsUsd)}/mo)`);
  }
  if (waterfall.committedCapacitySavingsUsd >= 1) {
    extraLevers.push(
      `Meterline 20% committed capacity (${formatMoneyCompact(waterfall.committedCapacitySavingsUsd)}/mo)`,
    );
  }

  const extrasText = extraLevers.length > 0 ? `, layered with ${extraLevers.join(' and ')}` : '';

  if (strategy === 'downgrade' && waterfall.downgradeSavingsUsd > 0) {
    return `Switching from ${currentModel.displayName} to ${primaryTarget.displayName} saves ${formatMoneyCompact(waterfall.downgradeSavingsUsd)}/mo while meeting your ${workload.qualityRequirement.replace('_', ' ')} bar${extrasText}.`;
  }

  if (strategy === 'routing' && routedCompanion && waterfall.routingSavingsUsd > 0) {
    const easyPct = Math.round(OPTIMIZER_CONSTANTS.ROUTING_EASY_SHARE * 100);
    const hardPct = Math.round(OPTIMIZER_CONSTANTS.ROUTING_HARD_SHARE * 100);
    return `Routing ${easyPct}% of easy prompts to ${routedCompanion.displayName} while keeping ${hardPct}% on ${currentModel.displayName} saves ${formatMoneyCompact(waterfall.routingSavingsUsd)}/mo${extrasText}.`;
  }

  if (extraLevers.length > 0) {
    return `Staying on ${currentModel.displayName} is optimal for your quality target; savings come from ${extraLevers.join(' and ')}.`;
  }

  return `${currentModel.displayName} is well-matched for this workload with minimal cost reduction available.`;
}

function buildTopThreeOptions(
  workload: WorkloadLine,
  currentModel: ModelPricing,
  recommendedModelId: string,
  inputTokensM: number,
  outputTokensM: number,
  currentUncachedUsd: number,
): ModelComparisonOption[] {
  const eligible = getEligibleModels(workload.taskType, workload.qualityRequirement);
  const candidateMap = new Map<string, ModelPricing>();

  for (const model of eligible) {
    candidateMap.set(model.id, model);
  }
  candidateMap.set(currentModel.id, currentModel);

  const recommended = getModelById(recommendedModelId);
  if (recommended) {
    candidateMap.set(recommended.id, recommended);
  }

  // Fallback to full catalog if task had fewer than 3 eligible models
  if (candidateMap.size < 3) {
    for (const model of MODEL_CATALOG) {
      if (getTaskCapability(model.id, workload.taskType) !== 'unsuitable') {
        candidateMap.set(model.id, model);
      }
    }
  }

  const scored: ModelComparisonOption[] = Array.from(candidateMap.values()).map((model) => {
    const evalResult = evaluateSingleModelEndToEnd(
      model,
      inputTokensM,
      outputTokensM,
      workload.repeatedPrefixPct,
      workload.batchablePct,
    );
    return {
      modelId: model.id,
      displayName: model.displayName,
      provider: model.provider,
      providerName: PROVIDER_MAP[model.provider].shortName,
      tier: model.tier,
      taskCapability: getTaskCapability(model.id, workload.taskType),
      optimizedMonthlyUsd: evalResult.optimizedMonthlyUsd,
      uncachedMonthlyUsd: evalResult.uncachedMonthlyUsd,
      monthlySavingsVsCurrentUsd: roundCurrency(currentUncachedUsd - evalResult.optimizedMonthlyUsd),
      isCurrent: model.id === currentModel.id,
      isRecommended: model.id === recommendedModelId,
      tradeoff: describeModelTradeoff(model, currentModel, workload.taskType),
    };
  });

  // Sort primarily by optimized monthly cost ascending, then tie-break deterministically by modelId
  scored.sort(
    (a, b) =>
      a.optimizedMonthlyUsd - b.optimizedMonthlyUsd || a.modelId.localeCompare(b.modelId),
  );

  // Pick Top 3 diverse options:
  // 1. Recommended model (or cheapest eligible)
  // 2. Cheapest different provider/tier alternative
  // 3. Highest-capability / current anchor option so users can compare quality vs cost
  const picked: ModelComparisonOption[] = [];
  const addUnique = (opt: ModelComparisonOption | undefined) => {
    if (opt && !picked.some((existing) => existing.modelId === opt.modelId)) {
      picked.push(opt);
    }
  };

  addUnique(scored.find((o) => o.isRecommended));
  addUnique(scored.find((o) => !o.isRecommended && o.provider !== picked[0]?.provider));
  addUnique(
    scored.find(
      (o) =>
        !picked.some((p) => p.modelId === o.modelId) &&
        (o.taskCapability === 'frontier' || o.isCurrent),
    ),
  );

  for (const option of scored) {
    if (picked.length >= 3) break;
    addUnique(option);
  }

  return picked.slice(0, 3).sort((a, b) => a.optimizedMonthlyUsd - b.optimizedMonthlyUsd);
}

/**
 * Optimizes a single workload line using the strict 5-step sequential waterfall.
 */
export function optimizeWorkloadLine(workload: WorkloadLine): LineOptimizationResult {
  const currentModel = getModelById(workload.modelId);
  if (!currentModel) {
    throw new Error(`Unknown modelId "${workload.modelId}" in workload "${workload.name}".`);
  }

  const monthlyInputTokensM = (workload.requestsPerMonth * workload.avgInputTokens) / 1_000_000;
  const monthlyOutputTokensM = (workload.requestsPerMonth * workload.avgOutputTokens) / 1_000_000;

  // ── Step 1: Current monthly spend ──────────────────────────────────────────
  const step1CurrentRaw = computeBaseModelCost(
    currentModel,
    monthlyInputTokensM,
    monthlyOutputTokensM,
  );

  // ── Step 2: Model Downgrade OR Smart Routing (STRICTLY MUTUALLY EXCLUSIVE) ─
  let strategy: 'downgrade' | 'routing' | 'keep_current' = 'keep_current';
  let downgradeSavingsRaw = 0;
  let routingSavingsRaw = 0;
  let routingSplitLabel: string | null = null;
  let primaryTargetModel: ModelPricing = currentModel;
  let routedCompanionModel: ModelPricing | null = null;

  interface InternalLeg {
    model: ModelPricing;
    share: number;
    role: ActiveModelLeg['role'];
  }

  let internalLegs: InternalLeg[] = [{ model: currentModel, share: 1.0, role: 'primary' }];

  if (workload.qualityRequirement === 'frontier') {
    // Stay on frontier model for 60% hard queries, route 40% easy queries to cheapest companion
    const companions = getRoutingCompanionCandidates(workload.taskType);
    let cheapestCompanion: ModelPricing | null = null;
    let cheapestCompanionCost = Number.POSITIVE_INFINITY;

    for (const candidate of companions) {
      const candidateCost = computeBaseModelCost(
        candidate,
        monthlyInputTokensM,
        monthlyOutputTokensM,
      );
      if (candidateCost < cheapestCompanionCost) {
        cheapestCompanionCost = candidateCost;
        cheapestCompanion = candidate;
      }
    }

    if (cheapestCompanion && cheapestCompanionCost < step1CurrentRaw) {
      const hardShare = OPTIMIZER_CONSTANTS.ROUTING_HARD_SHARE;
      const easyShare = OPTIMIZER_CONSTANTS.ROUTING_EASY_SHARE;
      const routedCost = hardShare * step1CurrentRaw + easyShare * cheapestCompanionCost;

      if (routedCost < step1CurrentRaw) {
        strategy = 'routing';
        routingSavingsRaw = Math.max(0, step1CurrentRaw - routedCost);
        routedCompanionModel = cheapestCompanion;
        routingSplitLabel = `${Math.round(hardShare * 100)}% ${currentModel.displayName} / ${Math.round(easyShare * 100)}% ${cheapestCompanion.displayName}`;
        internalLegs = [
          { model: currentModel, share: hardShare, role: 'frontier_hard' },
          { model: cheapestCompanion, share: easyShare, role: 'routed_easy' },
        ];
      }
    }
  } else {
    // Downgrade path: cheapest eligible model meeting quality tier for this task
    const eligible = getEligibleModels(workload.taskType, workload.qualityRequirement);
    let bestModel: ModelPricing = currentModel;
    let bestCost = step1CurrentRaw;

    for (const candidate of eligible) {
      const candidateCost = computeBaseModelCost(
        candidate,
        monthlyInputTokensM,
        monthlyOutputTokensM,
      );
      if (candidateCost < bestCost) {
        bestCost = candidateCost;
        bestModel = candidate;
      }
    }

    if (bestModel.id !== currentModel.id && bestCost < step1CurrentRaw) {
      strategy = 'downgrade';
      downgradeSavingsRaw = Math.max(0, step1CurrentRaw - bestCost);
      primaryTargetModel = bestModel;
      internalLegs = [{ model: bestModel, share: 1.0, role: 'primary' }];
    }
  }

  const afterModelStepRaw = Math.max(
    0,
    step1CurrentRaw - downgradeSavingsRaw - routingSavingsRaw,
  );

  // ── Step 3: Prompt Caching Savings (strictly on active/recommended leg pricing) ─
  let cachingSavingsRaw = 0;
  const legPostCacheSpends: Array<{ leg: InternalLeg; postCacheUsd: number }> = [];

  for (const leg of internalLegs) {
    const legInputM = monthlyInputTokensM * leg.share;
    const legOutputM = monthlyOutputTokensM * leg.share;
    const legBaseSpend = computeBaseModelCost(leg.model, legInputM, legOutputM);
    const legCacheSaving = Math.min(
      legBaseSpend,
      computeLegCachingSavings(leg.model, legInputM, workload.repeatedPrefixPct),
    );
    cachingSavingsRaw += legCacheSaving;
    legPostCacheSpends.push({
      leg,
      postCacheUsd: Math.max(0, legBaseSpend - legCacheSaving),
    });
  }

  const afterCachingRaw = Math.max(0, afterModelStepRaw - cachingSavingsRaw);

  // ── Step 4: Batch Pricing Savings (strictly on remaining post-cache traffic) ─
  const batchFraction = clamp(workload.batchablePct, 0, 100) / 100;
  let batchSavingsRaw = 0;

  for (const entry of legPostCacheSpends) {
    if (entry.leg.model.batchDiscountPct > 0 && batchFraction > 0) {
      const legBatchSaving =
        entry.postCacheUsd * batchFraction * (entry.leg.model.batchDiscountPct / 100);
      batchSavingsRaw += Math.min(entry.postCacheUsd, legBatchSaving);
    }
  }

  const afterBatchRaw = Math.max(0, afterCachingRaw - batchSavingsRaw);

  // ── Step 5: Meterline Committed Capacity (flat 20% off remaining spend) ────
  const committedCapacitySavingsRaw =
    afterBatchRaw * (OPTIMIZER_CONSTANTS.COMMITTED_CAPACITY_DISCOUNT_PCT / 100);
  const optimizedRaw = Math.max(0, afterBatchRaw - committedCapacitySavingsRaw);

  // Reconcile rounded currency balances via telescoping differences so every waterfall
  // identity holds to the exact cent: sum(levers) === totalMonthlySavingsUsd === current - optimized.
  const currentMonthlyUsd = roundCurrency(step1CurrentRaw);
  const afterModelStepUsd =
    strategy === 'keep_current'
      ? currentMonthlyUsd
      : roundCurrency(Math.min(currentMonthlyUsd, afterModelStepRaw));
  const downgradeSavingsUsd =
    strategy === 'downgrade'
      ? roundCurrency(Math.max(0, currentMonthlyUsd - afterModelStepUsd))
      : 0;
  const routingSavingsUsd =
    strategy === 'routing'
      ? roundCurrency(Math.max(0, currentMonthlyUsd - afterModelStepUsd))
      : 0;

  const afterCachingUsd = roundCurrency(Math.min(afterModelStepUsd, afterCachingRaw));
  const cachingSavingsUsd = roundCurrency(Math.max(0, afterModelStepUsd - afterCachingUsd));

  const afterBatchUsd = roundCurrency(Math.min(afterCachingUsd, afterBatchRaw));
  const batchSavingsUsd = roundCurrency(Math.max(0, afterCachingUsd - afterBatchUsd));

  const optimizedMonthlyUsd = roundCurrency(Math.min(afterBatchUsd, optimizedRaw));
  const committedCapacitySavingsUsd = roundCurrency(
    Math.max(0, afterBatchUsd - optimizedMonthlyUsd),
  );

  const totalMonthlySavingsUsd = roundCurrency(currentMonthlyUsd - optimizedMonthlyUsd);
  const totalAnnualSavingsUsd = roundCurrency(totalMonthlySavingsUsd * 12);
  const savingsPct =
    currentMonthlyUsd > 0
      ? Math.round((totalMonthlySavingsUsd / currentMonthlyUsd) * 1000) / 10
      : 0;

  const waterfall: LineWaterfallBreakdown = {
    currentMonthlyUsd,
    downgradeSavingsUsd,
    routingSavingsUsd,
    afterModelStepUsd,
    cachingSavingsUsd,
    afterCachingUsd,
    batchSavingsUsd,
    afterBatchUsd,
    committedCapacitySavingsUsd,
    optimizedMonthlyUsd,
    totalMonthlySavingsUsd,
    totalAnnualSavingsUsd,
    savingsPct,
  };

  const activeLegs: ActiveModelLeg[] = internalLegs.map((leg) => ({
    modelId: leg.model.id,
    displayName: leg.model.displayName,
    provider: leg.model.provider,
    share: leg.share,
    role: leg.role,
  }));

  const reason = buildLineReason(
    workload,
    currentModel,
    strategy,
    primaryTargetModel,
    routedCompanionModel,
    waterfall,
  );

  const topOptions = buildTopThreeOptions(
    workload,
    currentModel,
    primaryTargetModel.id,
    monthlyInputTokensM,
    monthlyOutputTokensM,
    currentMonthlyUsd,
  );

  return {
    workloadId: workload.id,
    workloadName: workload.name,
    currentModelId: currentModel.id,
    currentModelName: currentModel.displayName,
    currentProvider: currentModel.provider,
    strategy,
    routingSplitLabel,
    activeLegs,
    monthlyInputTokensM: Math.round(monthlyInputTokensM * 1000) / 1000,
    monthlyOutputTokensM: Math.round(monthlyOutputTokensM * 1000) / 1000,
    waterfall,
    reason,
    topOptions,
  };
}

/**
 * Optimizes an entire multi-line LLM stack and produces portfolio totals,
 * waterfall chart data, and honest dynamic CTA logic.
 */
export function optimizeWorkloads(workloads: WorkloadLine[]): OptimizationReportResult {
  if (workloads.length === 0) {
    throw new Error('At least one workload line is required to run optimization.');
  }

  const lines = workloads.map((line) => optimizeWorkloadLine(line));

  const currentMonthlyUsd = roundCurrency(
    lines.reduce((sum, l) => sum + l.waterfall.currentMonthlyUsd, 0),
  );
  const downgradeSavingsUsd = roundCurrency(
    lines.reduce((sum, l) => sum + l.waterfall.downgradeSavingsUsd, 0),
  );
  const routingSavingsUsd = roundCurrency(
    lines.reduce((sum, l) => sum + l.waterfall.routingSavingsUsd, 0),
  );
  const cachingSavingsUsd = roundCurrency(
    lines.reduce((sum, l) => sum + l.waterfall.cachingSavingsUsd, 0),
  );
  const batchSavingsUsd = roundCurrency(
    lines.reduce((sum, l) => sum + l.waterfall.batchSavingsUsd, 0),
  );
  const committedCapacitySavingsUsd = roundCurrency(
    lines.reduce((sum, l) => sum + l.waterfall.committedCapacitySavingsUsd, 0),
  );

  const afterModelStepUsd = roundCurrency(
    Math.max(0, currentMonthlyUsd - downgradeSavingsUsd - routingSavingsUsd),
  );
  const afterCachingUsd = roundCurrency(Math.max(0, afterModelStepUsd - cachingSavingsUsd));
  const afterBatchUsd = roundCurrency(Math.max(0, afterCachingUsd - batchSavingsUsd));

  const totalMonthlySavingsUsd = Math.min(
    currentMonthlyUsd,
    roundCurrency(
      downgradeSavingsUsd +
        routingSavingsUsd +
        cachingSavingsUsd +
        batchSavingsUsd +
        committedCapacitySavingsUsd,
    ),
  );
  const optimizedMonthlyUsd = roundCurrency(Math.max(0, currentMonthlyUsd - totalMonthlySavingsUsd));
  const totalAnnualSavingsUsd = roundCurrency(totalMonthlySavingsUsd * 12);
  const savingsPct =
    currentMonthlyUsd > 0
      ? Math.round((totalMonthlySavingsUsd / currentMonthlyUsd) * 1000) / 10
      : 0;

  const totals: LineWaterfallBreakdown = {
    currentMonthlyUsd,
    downgradeSavingsUsd,
    routingSavingsUsd,
    afterModelStepUsd,
    cachingSavingsUsd,
    afterCachingUsd,
    batchSavingsUsd,
    afterBatchUsd,
    committedCapacitySavingsUsd,
    optimizedMonthlyUsd,
    totalMonthlySavingsUsd,
    totalAnnualSavingsUsd,
    savingsPct,
  };

  const waterfallChart: WaterfallChartDatum[] = [
    {
      key: 'current',
      label: 'Current Spend',
      amountUsd: currentMonthlyUsd,
      isSavingsLever: false,
      description: 'Baseline monthly spend on current models at on-demand list rates.',
    },
    {
      key: 'downgrade',
      label: 'Model Downgrade',
      amountUsd: downgradeSavingsUsd,
      isSavingsLever: true,
      description: 'Switching non-frontier workloads to cheaper eligible models.',
    },
    {
      key: 'routing',
      label: 'Smart Routing',
      amountUsd: routingSavingsUsd,
      isSavingsLever: true,
      description: 'Routing 40% easy queries to smaller companions on frontier workloads.',
    },
    {
      key: 'caching',
      label: 'Prompt Caching',
      amountUsd: cachingSavingsUsd,
      isSavingsLever: true,
      description: 'Repeated prompt prefix savings calculated on active model cache rates.',
    },
    {
      key: 'batch',
      label: 'Batch API',
      amountUsd: batchSavingsUsd,
      isSavingsLever: true,
      description: 'Async 24h batch discounts applied strictly to post-cache spend.',
    },
    {
      key: 'committed',
      label: 'Committed (20%)',
      amountUsd: committedCapacitySavingsUsd,
      isSavingsLever: true,
      description: 'Assumed 20% Meterline committed-capacity discount on remaining spend.',
    },
    {
      key: 'optimized',
      label: 'Optimized Spend',
      amountUsd: optimizedMonthlyUsd,
      isSavingsLever: false,
      description: 'Projected monthly LLM spend after all sequential levers.',
    },
  ];

  let ctaVariant: CtaVariant;
  let ctaHeadline: string;
  let ctaDescription: string;

  if (totalMonthlySavingsUsd > OPTIMIZER_CONSTANTS.HIGH_SAVINGS_CTA_THRESHOLD_USD) {
    ctaVariant = 'book_call';
    ctaHeadline = `Lock in ${formatMoneyCompact(totalMonthlySavingsUsd)}/mo in savings with Meterline`;
    ctaDescription =
      'Your spend qualifies for Meterline committed-use capacity and managed smart routing. Book a 15-minute architecture review to lock in wholesale token rates.';
  } else if (totalMonthlySavingsUsd < OPTIMIZER_CONSTANTS.ALREADY_OPTIMAL_THRESHOLD_USD) {
    ctaVariant = 'price_drop_alert';
    ctaHeadline = 'Your LLM stack is already highly efficient';
    ctaDescription =
      'We will not invent fake savings — your current setup leaves less than $50/mo on the table. Leave your email and we will notify you only when provider rates drop for your exact models.';
  } else {
    ctaVariant = 'save_and_share';
    ctaHeadline = `Save or share your ${formatMoneyCompact(totalAnnualSavingsUsd)}/yr optimization plan`;
    ctaDescription =
      'Generate a private-data-free public link for your team or email yourself the full sequential breakdown.';
  }

  return {
    calculatedAt: new Date().toISOString(),
    lines,
    totals,
    waterfallChart,
    ctaVariant,
    ctaHeadline,
    ctaDescription,
    assumptions: {
      committedCapacityDiscountPct: OPTIMIZER_CONSTANTS.COMMITTED_CAPACITY_DISCOUNT_PCT,
      routingEasySharePct: Math.round(OPTIMIZER_CONSTANTS.ROUTING_EASY_SHARE * 100),
      routingHardSharePct: Math.round(OPTIMIZER_CONSTANTS.ROUTING_HARD_SHARE * 100),
      promptCacheHitRatioPct: Math.round(OPTIMIZER_CONSTANTS.PROMPT_CACHE_HIT_RATIO * 100),
      waterfallOrder: WATERFALL_STEP_ORDER,
    },
  };
}
