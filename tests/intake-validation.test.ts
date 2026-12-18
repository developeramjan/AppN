/**
 * Vitest validation tests for plain-English AI intake payloads and Zod boundaries.
 * Verifies strict acceptance of valid JSON and graceful fallback rejection of malformed/invalid payloads.
 * @author developeramjan
 */

import { describe, expect, it } from 'vitest';
import { OPTIMIZER_CONSTANTS } from '../src/lib/meta.ts';
import { IntakeRequestSchema } from '../src/lib/schema.ts';
import { validateRawIntakePayload } from '../src/server/intake-service.ts';

describe('Plain-English AI intake Zod validation & fallback guards', () => {
  it('accepts a valid structured LLM extraction payload with inferredFields', () => {
    const validRawJson = JSON.stringify({
      summary: 'Extracted support chatbot on GPT-4o and nightly ticket tagger on Claude Sonnet 4.',
      workloads: [
        {
          id: 'support-bot',
          name: 'Support Chatbot',
          provider: 'openai',
          modelId: 'gpt-4o',
          requestsPerMonth: 40_000,
          avgInputTokens: 2800,
          avgOutputTokens: 350,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 60,
          batchablePct: 0,
        },
      ],
      inferredFields: [
        {
          workloadIndex: 0,
          field: 'avgInputTokens',
          reason: 'Estimated 2,800 tokens for a chat with a long system prompt.',
        },
        {
          workloadIndex: 0,
          field: 'repeatedPrefixPct',
          reason: 'Assumed 60% shared prefix due to long system prompt.',
        },
      ],
    });

    const outcome = validateRawIntakePayload(validRawJson);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.workloads).toHaveLength(1);
      expect(outcome.data.inferredFields).toHaveLength(2);
      expect(outcome.data.workloads[0]!.modelId).toBe('gpt-4o');
    }
  });

  it('rejects malformed non-JSON LLM output and triggers manual fallback', () => {
    const outcome = validateRawIntakePayload('Here is your JSON: { broken_json');
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.error).toContain('malformed JSON');
    }
  });

  it('rejects out-of-range numeric values from LLM JSON (triggers fallback)', () => {
    const outOfRangeJson = JSON.stringify({
      summary: 'Out of range test',
      workloads: [
        {
          id: 'bad-line',
          name: 'Bad Line',
          provider: 'openai',
          modelId: 'gpt-4o',
          requestsPerMonth: -500, // invalid negative volume
          avgInputTokens: 1000,
          avgOutputTokens: 200,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 140, // invalid > 95%
          batchablePct: 0,
        },
      ],
      inferredFields: [],
    });

    const outcome = validateRawIntakePayload(outOfRangeJson);
    expect(outcome.ok).toBe(false);
  });

  it('rejects hallucinated modelId or provider/model mismatch and enforces 1,500-char request cap', () => {
    const mismatchedModelJson = JSON.stringify({
      summary: 'Wrong provider/model pair',
      workloads: [
        {
          id: 'mismatch',
          name: 'Hallucinated Model',
          provider: 'openai',
          modelId: 'claude-opus-4', // belongs to anthropic, not openai
          requestsPerMonth: 10_000,
          avgInputTokens: 1000,
          avgOutputTokens: 200,
          taskType: 'chat',
          qualityRequirement: 'frontier',
          repeatedPrefixPct: 20,
          batchablePct: 0,
        },
      ],
      inferredFields: [],
    });

    const outcome = validateRawIntakePayload(mismatchedModelJson);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.error).toContain('unsupported model');
    }

    // Verify 1,500-char hard abuse protection cap on intake input
    const tooLong = 'a'.repeat(OPTIMIZER_CONSTANTS.MAX_INTAKE_CHARS + 1);
    expect(IntakeRequestSchema.safeParse({ description: tooLong }).success).toBe(false);
    expect(IntakeRequestSchema.safeParse({ description: 'a'.repeat(50) }).success).toBe(true);
  });
});
