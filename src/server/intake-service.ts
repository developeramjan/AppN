/**
 * Plain-English workload intake service (THE ONLY AI FEATURE in Burnline).
 * Uses @google/genai Interactions API with structured JSON output, 8s AbortController
 * timeout, strict Zod validation, and catalog ID verification.
 * @author developeramjan
 */

import { GoogleGenAI } from '@google/genai';
import { OPTIMIZER_CONSTANTS } from '../lib/meta.ts';
import { isValidModelForProvider, MODEL_CATALOG } from '../lib/pricing.ts';
import {
  IntakeExtractionSchema,
  type IntakeExtraction,
  type ProviderId,
} from '../lib/schema.ts';

const INTAKE_MODEL = 'gemini-4-hydrogen';

let sharedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

const VALID_MODELS_BY_PROVIDER = MODEL_CATALOG.map(
  (m) => `${m.provider}:${m.id} (${m.displayName}, ${m.tier})`,
).join(', ');

const SYSTEM_INSTRUCTION = `You extract structured LLM workload specifications from a user's plain-English description for a deterministic cost calculator.

STRICT RULES:
1. Return ONLY valid JSON matching the requested schema.
2. Every workload MUST pick a real provider and modelId from this exact catalog:
   ${VALID_MODELS_BY_PROVIDER}
3. Map informal model names sensibly:
   - "GPT-4", "GPT-4o", "GPT-4 class" -> provider "openai", modelId "gpt-4o"
   - "GPT-4.1" -> provider "openai", modelId "gpt-4.1"
   - "Claude", "Claude Sonnet" -> provider "anthropic", modelId "claude-sonnet-4"
   - "Claude Opus" -> provider "anthropic", modelId "claude-opus-4"
   - "Gemini Pro" -> provider "google", modelId "gemini-2.5-pro"
   - "Gemini Flash" -> provider "google", modelId "gemini-2.5-flash"
   - "Llama 70B" -> provider "groq", modelId "groq-llama-3.3-70b"
4. Whenever the user did NOT explicitly state a number or field (for example: avgInputTokens, avgOutputTokens, modelId, repeatedPrefixPct, batchablePct, qualityRequirement), infer a realistic engineering estimate AND add an entry to "inferredFields" naming that workloadIndex, field, and a concise reason.
5. Nightly/offline/async jobs should get batchablePct 80-100; real-time user-facing chat gets batchablePct 0.
6. Workloads mentioning "long system prompt", "shared context", or "RAG template" should get repeatedPrefixPct 40-75.
7. Never compute costs or recommend cheaper models — ONLY extract the user's current workload as described.`;

const JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'One concise sentence summarizing the extracted workloads.',
    },
    workloads: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          provider: {
            type: 'string',
            enum: ['openai', 'anthropic', 'google', 'mistral', 'deepseek', 'groq', 'together'],
          },
          modelId: { type: 'string' },
          requestsPerMonth: { type: 'integer' },
          avgInputTokens: { type: 'integer' },
          avgOutputTokens: { type: 'integer' },
          taskType: {
            type: 'string',
            enum: ['chat', 'classification', 'summarisation', 'code', 'rag', 'agentic'],
          },
          qualityRequirement: {
            type: 'string',
            enum: ['frontier', 'good_enough', 'cheapest'],
          },
          repeatedPrefixPct: { type: 'number' },
          batchablePct: { type: 'number' },
        },
        required: [
          'id',
          'name',
          'provider',
          'modelId',
          'requestsPerMonth',
          'avgInputTokens',
          'avgOutputTokens',
          'taskType',
          'qualityRequirement',
          'repeatedPrefixPct',
          'batchablePct',
        ],
      },
    },
    inferredFields: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          workloadIndex: { type: 'integer' },
          field: {
            type: 'string',
            enum: [
              'provider',
              'modelId',
              'requestsPerMonth',
              'avgInputTokens',
              'avgOutputTokens',
              'taskType',
              'qualityRequirement',
              'repeatedPrefixPct',
              'batchablePct',
            ],
          },
          reason: { type: 'string' },
        },
        required: ['workloadIndex', 'field', 'reason'],
      },
    },
  },
  required: ['summary', 'workloads', 'inferredFields'],
} as const;

export type IntakeValidationOutcome =
  | { ok: true; data: IntakeExtraction }
  | { ok: false; error: string };

/**
 * Strictly validates raw LLM JSON output against IntakeExtractionSchema AND
 * verifies every (provider, modelId) pair exists in our pricing catalog.
 * Exported as a pure function for deterministic Vitest unit testing.
 */
export function validateRawIntakePayload(rawJsonText: string): IntakeValidationOutcome {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJsonText);
  } catch {
    return { ok: false, error: 'AI intake returned malformed JSON.' };
  }

  const parsed = IntakeExtractionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: `AI extraction failed schema validation (${firstIssue?.path.join('.') || 'payload'}: ${firstIssue?.message || 'invalid'}).`,
    };
  }

  for (let i = 0; i < parsed.data.workloads.length; i++) {
    const w = parsed.data.workloads[i];
    if (!w || !isValidModelForProvider(w.provider as ProviderId, w.modelId)) {
      return {
        ok: false,
        error: `AI suggested unsupported model "${w?.modelId}" for provider "${w?.provider}".`,
      };
    }
  }

  return { ok: true, data: parsed.data };
}

export interface IntakeExecutionResult {
  ok: boolean;
  data?: IntakeExtraction;
  estimatedCostUsd: number;
  fallbackReason?: string;
  timedOut?: boolean;
}

/**
 * Calls Gemini Interactions API with an 8-second AbortController timeout.
 * Never invents fake AI outputs when the key is missing or the upstream call fails.
 */
export async function extractWorkloadsFromPlainEnglish(
  description: string,
): Promise<IntakeExecutionResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      estimatedCostUsd: 0,
      fallbackReason:
        'AI intake is not configured in this environment. Enter your workloads directly in the manual calculator below.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OPTIMIZER_CONSTANTS.INTAKE_TIMEOUT_MS);

  try {
    const interaction = await ai.interactions.create(
      {
        model: INTAKE_MODEL,
        input: description,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: JSON_SCHEMA,
        },
      },
      { signal: controller.signal },
    );

    const outputText = interaction.output_text?.trim() ?? '';
    // Conservative token cost estimate for budget ledger (~$0.0015 per short extraction call)
    const estimatedCostUsd = Math.max(
      0.001,
      ((description.length + outputText.length) / 4 / 1_000_000) * 1.5,
    );

    if (!outputText) {
      return {
        ok: false,
        estimatedCostUsd,
        fallbackReason:
          'AI intake returned an empty response. Please use the manual calculator below.',
      };
    }

    const validated = validateRawIntakePayload(outputText);
    if (!validated.ok) {
      return {
        ok: false,
        estimatedCostUsd,
        fallbackReason: `${validated.error} Switched to manual mode so you can enter exact numbers.`,
      };
    }

    return {
      ok: true,
      data: validated.data,
      estimatedCostUsd,
    };
  } catch (error: unknown) {
    const isAbort =
      error instanceof Error &&
      (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));

    console.error('Plain-English AI intake failed:', error);

    return {
      ok: false,
      estimatedCostUsd: 0.001,
      timedOut: isAbort,
      fallbackReason: isAbort
        ? 'AI intake timed out after 8 seconds. Please enter your workloads directly in the manual calculator below.'
        : 'AI intake is temporarily unavailable. The manual cost calculator works 100% offline below.',
    };
  } finally {
    clearTimeout(timer);
  }
}
