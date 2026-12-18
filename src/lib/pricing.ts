/**
 * Multi-provider LLM pricing catalog (7 providers, 22 models) with real prompt-cache
 * write/read pricing, batch API discounts, and realistic starter presets.
 * @author developeramjan
 */

import type { ProviderId, WorkloadLine } from './schema.ts';

export type ModelSizeTier = 'flagship' | 'mid' | 'small';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  shortName: string;
  pricingUrl: string;
}

export interface ModelPricing {
  id: string;
  provider: ProviderId;
  displayName: string;
  tier: ModelSizeTier;
  /** Standard on-demand input token price ($ per 1M tokens). */
  inputPer1M: number;
  /** Standard on-demand output token price ($ per 1M tokens). */
  outputPer1M: number;
  /** Whether the provider exposes prompt caching for this model. */
  supportsPromptCaching: boolean;
  /** Cost to write/populate cached prefix tokens ($ per 1M tokens). Equal to inputPer1M for implicit caching. */
  cacheWritePer1M: number;
  /** Cost to read cached prefix tokens ($ per 1M tokens). */
  cacheReadPer1M: number;
  /** Official asynchronous Batch API discount percentage (0 if unsupported). */
  batchDiscountPct: number;
  /** Context window size in tokens. */
  contextWindow: number;
  /** Concise model characterization for comparison tables. */
  strengthSummary: string;
  /** Official vendor pricing reference URL (flagged for periodic verification in PRICING_SOURCES.md). */
  pricingSourceUrl: string;
}

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    pricingUrl: 'https://openai.com/api/pricing/',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    shortName: 'Anthropic',
    pricingUrl: 'https://www.anthropic.com/pricing',
  },
  {
    id: 'google',
    name: 'Google (Gemini)',
    shortName: 'Google',
    pricingUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    shortName: 'Mistral',
    pricingUrl: 'https://mistral.ai/pricing',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    pricingUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
  },
  {
    id: 'groq',
    name: 'Groq (Llama)',
    shortName: 'Groq',
    pricingUrl: 'https://groq.com/pricing/',
  },
  {
    id: 'together',
    name: 'Together AI (Llama)',
    shortName: 'Together',
    pricingUrl: 'https://www.together.ai/pricing',
  },
] as const;

export const PROVIDER_MAP: Record<ProviderId, ProviderInfo> = Object.fromEntries(
  PROVIDERS.map((p) => [p.id, p]),
) as Record<ProviderId, ProviderInfo>;

/**
 * 22 models across 7 providers (Flagship, Mid-tier, and Smallest per provider).
 * Every figure is documented in PRICING_SOURCES.md with [VERIFY LIVE URL].
 */
export const MODEL_CATALOG: readonly ModelPricing[] = [
  // ── OpenAI ──────────────────────────────────────────────────────────────────
  {
    id: 'gpt-4.1',
    provider: 'openai',
    displayName: 'GPT-4.1',
    tier: 'flagship',
    inputPer1M: 2.0,
    outputPer1M: 8.0,
    supportsPromptCaching: true,
    cacheWritePer1M: 2.0, // Automatic caching: no extra write surcharge
    cacheReadPer1M: 0.5, // 75% discount on cached reads
    batchDiscountPct: 50,
    contextWindow: 1_047_576,
    strengthSummary: 'Flagship instruction following, long-context synthesis, and software engineering',
    pricingSourceUrl: 'https://openai.com/api/pricing/',
  },
  {
    id: 'gpt-4o',
    provider: 'openai',
    displayName: 'GPT-4o',
    tier: 'flagship',
    inputPer1M: 2.5,
    outputPer1M: 10.0,
    supportsPromptCaching: true,
    cacheWritePer1M: 2.5,
    cacheReadPer1M: 1.25, // 50% discount on cached reads
    batchDiscountPct: 50,
    contextWindow: 128_000,
    strengthSummary: 'Broadly deployed multimodal flagship; frequently over-provisioned on routine tasks',
    pricingSourceUrl: 'https://openai.com/api/pricing/',
  },
  {
    id: 'gpt-4.1-mini',
    provider: 'openai',
    displayName: 'GPT-4.1 Mini',
    tier: 'mid',
    inputPer1M: 0.4,
    outputPer1M: 1.6,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.4,
    cacheReadPer1M: 0.1, // 75% discount
    batchDiscountPct: 50,
    contextWindow: 1_047_576,
    strengthSummary: 'Strong general-purpose mid-tier model with reliable structured JSON output',
    pricingSourceUrl: 'https://openai.com/api/pricing/',
  },
  {
    id: 'gpt-4.1-nano',
    provider: 'openai',
    displayName: 'GPT-4.1 Nano',
    tier: 'small',
    inputPer1M: 0.1,
    outputPer1M: 0.4,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.1,
    cacheReadPer1M: 0.025, // 75% discount
    batchDiscountPct: 50,
    contextWindow: 1_047_576,
    strengthSummary: 'Ultra-low-cost model built for classification, routing, and extraction',
    pricingSourceUrl: 'https://openai.com/api/pricing/',
  },

  // ── Anthropic ───────────────────────────────────────────────────────────────
  {
    id: 'claude-opus-4',
    provider: 'anthropic',
    displayName: 'Claude Opus 4',
    tier: 'flagship',
    inputPer1M: 15.0,
    outputPer1M: 75.0,
    supportsPromptCaching: true,
    cacheWritePer1M: 18.75, // 1.25x 5-minute cache write
    cacheReadPer1M: 1.5, // 90% discount on cached reads
    batchDiscountPct: 50,
    contextWindow: 200_000,
    strengthSummary: 'Maximum-depth frontier reasoning and multi-step autonomous coding',
    pricingSourceUrl: 'https://www.anthropic.com/pricing',
  },
  {
    id: 'claude-sonnet-4',
    provider: 'anthropic',
    displayName: 'Claude Sonnet 4',
    tier: 'mid',
    inputPer1M: 3.0,
    outputPer1M: 15.0,
    supportsPromptCaching: true,
    cacheWritePer1M: 3.75, // 1.25x cache write
    cacheReadPer1M: 0.3, // 90% discount
    batchDiscountPct: 50,
    contextWindow: 200_000,
    strengthSummary: 'Frontier-grade coding, agentic tool use, and high-nuance customer chat',
    pricingSourceUrl: 'https://www.anthropic.com/pricing',
  },
  {
    id: 'claude-haiku-3.5',
    provider: 'anthropic',
    displayName: 'Claude 3.5 Haiku',
    tier: 'small',
    inputPer1M: 0.8,
    outputPer1M: 4.0,
    supportsPromptCaching: true,
    cacheWritePer1M: 1.0, // 1.25x cache write
    cacheReadPer1M: 0.08, // 90% discount
    batchDiscountPct: 50,
    contextWindow: 200_000,
    strengthSummary: 'Fast Anthropic model with deep prompt-cache discounts for high-prefix chat',
    pricingSourceUrl: 'https://www.anthropic.com/pricing',
  },

  // ── Google (Gemini) ─────────────────────────────────────────────────────────
  {
    id: 'gemini-2.5-pro',
    provider: 'google',
    displayName: 'Gemini 2.5 Pro',
    tier: 'flagship',
    inputPer1M: 1.25,
    outputPer1M: 10.0,
    supportsPromptCaching: true,
    cacheWritePer1M: 1.25,
    cacheReadPer1M: 0.3125, // 75% discount on cached reads
    batchDiscountPct: 50,
    contextWindow: 1_000_000,
    strengthSummary: 'Flagship reasoning with massive context window for codebase and RAG tasks',
    pricingSourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
  },
  {
    id: 'gemini-2.5-flash',
    provider: 'google',
    displayName: 'Gemini 2.5 Flash',
    tier: 'mid',
    inputPer1M: 0.3,
    outputPer1M: 2.5,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.3,
    cacheReadPer1M: 0.075, // 75% discount
    batchDiscountPct: 50,
    contextWindow: 1_000_000,
    strengthSummary: 'High-throughput mid-tier workhorse with strong RAG and summarization accuracy',
    pricingSourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
  },
  {
    id: 'gemini-2.5-flash-lite',
    provider: 'google',
    displayName: 'Gemini 2.5 Flash-Lite',
    tier: 'small',
    inputPer1M: 0.1,
    outputPer1M: 0.4,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.1,
    cacheReadPer1M: 0.025, // 75% discount
    batchDiscountPct: 50,
    contextWindow: 1_000_000,
    strengthSummary: 'Cost-optimized high-volume classifier and summarizer with 1M context',
    pricingSourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
  },

  // ── Mistral AI ──────────────────────────────────────────────────────────────
  {
    id: 'mistral-large-2',
    provider: 'mistral',
    displayName: 'Mistral Large 2',
    tier: 'flagship',
    inputPer1M: 2.0,
    outputPer1M: 6.0,
    supportsPromptCaching: false,
    cacheWritePer1M: 2.0,
    cacheReadPer1M: 2.0,
    batchDiscountPct: 50,
    contextWindow: 128_000,
    strengthSummary: 'Strong multilingual flagship and European compliance alternative',
    pricingSourceUrl: 'https://mistral.ai/pricing',
  },
  {
    id: 'mistral-medium-3',
    provider: 'mistral',
    displayName: 'Mistral Medium 3',
    tier: 'mid',
    inputPer1M: 0.4,
    outputPer1M: 2.0,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.4,
    cacheReadPer1M: 0.4,
    batchDiscountPct: 50,
    contextWindow: 128_000,
    strengthSummary: 'High price-performance enterprise mid-tier model for chat, RAG, and code',
    pricingSourceUrl: 'https://mistral.ai/pricing',
  },
  {
    id: 'mistral-small-3.1',
    provider: 'mistral',
    displayName: 'Mistral Small 3.1',
    tier: 'small',
    inputPer1M: 0.1,
    outputPer1M: 0.3,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.1,
    cacheReadPer1M: 0.1,
    batchDiscountPct: 50,
    contextWindow: 128_000,
    strengthSummary: 'Compact, low-latency model ideal for batch tagging and short summaries',
    pricingSourceUrl: 'https://mistral.ai/pricing',
  },

  // ── DeepSeek ────────────────────────────────────────────────────────────────
  {
    id: 'deepseek-reasoner',
    provider: 'deepseek',
    displayName: 'DeepSeek R1 (Reasoner)',
    tier: 'flagship',
    inputPer1M: 0.55,
    outputPer1M: 2.19,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.55, // Implicit context caching
    cacheReadPer1M: 0.14, // ~75% cache hit discount
    batchDiscountPct: 0, // No separate async batch discount tier
    contextWindow: 64_000,
    strengthSummary: 'Low-cost reasoning flagship for complex coding, math, and multi-step logic',
    pricingSourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
  },
  {
    id: 'deepseek-chat',
    provider: 'deepseek',
    displayName: 'DeepSeek V3 (Chat)',
    tier: 'mid',
    inputPer1M: 0.27,
    outputPer1M: 1.1,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.27,
    cacheReadPer1M: 0.07, // ~74% cache hit discount
    batchDiscountPct: 0,
    contextWindow: 64_000,
    strengthSummary: 'Aggressive cost-to-quality ratio across chat, RAG, and code generation',
    pricingSourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
  },
  {
    id: 'deepseek-v2.5',
    provider: 'deepseek',
    displayName: 'DeepSeek V2.5 Economy',
    tier: 'small',
    inputPer1M: 0.14,
    outputPer1M: 0.28,
    supportsPromptCaching: true,
    cacheWritePer1M: 0.14,
    cacheReadPer1M: 0.014, // 90% cache hit discount
    batchDiscountPct: 0,
    contextWindow: 64_000,
    strengthSummary: 'Budget open-weights model for bulk classification and text extraction',
    pricingSourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
  },

  // ── Groq (Hosted Llama) ─────────────────────────────────────────────────────
  {
    id: 'groq-llama-3.3-70b',
    provider: 'groq',
    displayName: 'Llama 3.3 70B (Groq)',
    tier: 'flagship',
    inputPer1M: 0.59,
    outputPer1M: 0.79,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.59,
    cacheReadPer1M: 0.59,
    batchDiscountPct: 25,
    contextWindow: 128_000,
    strengthSummary: 'Ultra-fast LPU inference on open-weight 70B Llama for real-time chat & RAG',
    pricingSourceUrl: 'https://groq.com/pricing/',
  },
  {
    id: 'groq-llama-4-scout',
    provider: 'groq',
    displayName: 'Llama 4 Scout 17B (Groq)',
    tier: 'mid',
    inputPer1M: 0.11,
    outputPer1M: 0.34,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.11,
    cacheReadPer1M: 0.11,
    batchDiscountPct: 25,
    contextWindow: 128_000,
    strengthSummary: 'Fast MoE mid-tier Llama on Groq with low output token cost',
    pricingSourceUrl: 'https://groq.com/pricing/',
  },
  {
    id: 'groq-llama-3.1-8b',
    provider: 'groq',
    displayName: 'Llama 3.1 8B Instant (Groq)',
    tier: 'small',
    inputPer1M: 0.05,
    outputPer1M: 0.08,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.05,
    cacheReadPer1M: 0.05,
    batchDiscountPct: 25,
    contextWindow: 128_000,
    strengthSummary: 'Sub-second 8B model for massive-volume tagging, triage, and simple routing',
    pricingSourceUrl: 'https://groq.com/pricing/',
  },

  // ── Together AI (Hosted Llama) ──────────────────────────────────────────────
  {
    id: 'together-llama-3.1-405b',
    provider: 'together',
    displayName: 'Llama 3.1 405B Turbo (Together)',
    tier: 'flagship',
    inputPer1M: 3.5,
    outputPer1M: 3.5,
    supportsPromptCaching: false,
    cacheWritePer1M: 3.5,
    cacheReadPer1M: 3.5,
    batchDiscountPct: 50,
    contextWindow: 130_000,
    strengthSummary: 'Open-weight flagship 405B Llama for synthetic data and complex reasoning',
    pricingSourceUrl: 'https://www.together.ai/pricing',
  },
  {
    id: 'together-llama-3.3-70b',
    provider: 'together',
    displayName: 'Llama 3.3 70B Turbo (Together)',
    tier: 'mid',
    inputPer1M: 0.88,
    outputPer1M: 0.88,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.88,
    cacheReadPer1M: 0.88,
    batchDiscountPct: 50,
    contextWindow: 130_000,
    strengthSummary: 'Dedicated-grade 70B Llama with 50% async batch API discounts',
    pricingSourceUrl: 'https://www.together.ai/pricing',
  },
  {
    id: 'together-llama-3.1-8b',
    provider: 'together',
    displayName: 'Llama 3.1 8B Turbo (Together)',
    tier: 'small',
    inputPer1M: 0.18,
    outputPer1M: 0.18,
    supportsPromptCaching: false,
    cacheWritePer1M: 0.18,
    cacheReadPer1M: 0.18,
    batchDiscountPct: 50,
    contextWindow: 130_000,
    strengthSummary: 'Economical open-weight 8B Llama with 50% batch discount for nightly jobs',
    pricingSourceUrl: 'https://www.together.ai/pricing',
  },
] as const;

export const MODEL_MAP: Record<string, ModelPricing> = Object.fromEntries(
  MODEL_CATALOG.map((model) => [model.id, model]),
);

export function getModelById(modelId: string): ModelPricing | undefined {
  return MODEL_MAP[modelId];
}

export function getModelsByProvider(provider: ProviderId): ModelPricing[] {
  return MODEL_CATALOG.filter((model) => model.provider === provider);
}

export function isValidModelForProvider(provider: ProviderId, modelId: string): boolean {
  const model = MODEL_MAP[modelId];
  return Boolean(model && model.provider === provider);
}

/**
 * 3 realistic preset scenarios for instant testing across all CTA thresholds:
 * 1. B2B SaaS Support + Nightly Ticket Tagger (> $1,000/mo savings -> Book a Call CTA)
 * 2. AI Engineering Copilot + Enterprise RAG Search (Frontier routing + caching showcase)
 * 3. Lean Startup Classifier (< $50/mo savings -> Honest "Already Optimal" Price-Drop Alert CTA)
 */
export interface WorkloadPreset {
  id: string;
  label: string;
  description: string;
  workloads: WorkloadLine[];
}

export const PRESET_WORKLOADS: readonly WorkloadPreset[] = [
  {
    id: 'saas-support-stack',
    label: 'B2B Support Bot + Nightly Tagger',
    description: 'High-volume customer support chat on GPT-4o with a long system prompt plus a nightly ticket classifier on Claude Sonnet 4.',
    workloads: [
      {
        id: 'preset-support-chat',
        name: 'Customer Support Chatbot',
        provider: 'openai',
        modelId: 'gpt-4o',
        requestsPerMonth: 180_000,
        avgInputTokens: 3200,
        avgOutputTokens: 450,
        taskType: 'chat',
        qualityRequirement: 'good_enough',
        repeatedPrefixPct: 65,
        batchablePct: 0,
      },
      {
        id: 'preset-ticket-tagger',
        name: 'Nightly Ticket Tagger',
        provider: 'anthropic',
        modelId: 'claude-sonnet-4',
        requestsPerMonth: 350_000,
        avgInputTokens: 1100,
        avgOutputTokens: 120,
        taskType: 'classification',
        qualityRequirement: 'cheapest',
        repeatedPrefixPct: 40,
        batchablePct: 100,
      },
    ],
  },
  {
    id: 'frontier-eng-agent',
    label: 'Frontier Code Reviewer + RAG Docs',
    description: 'Must-stay-frontier PR review agent on Claude Opus 4 paired with a high-traffic developer docs RAG assistant.',
    workloads: [
      {
        id: 'preset-pr-reviewer',
        name: 'Automated PR Code Reviewer',
        provider: 'anthropic',
        modelId: 'claude-opus-4',
        requestsPerMonth: 25_000,
        avgInputTokens: 6000,
        avgOutputTokens: 900,
        taskType: 'code',
        qualityRequirement: 'frontier',
        repeatedPrefixPct: 55,
        batchablePct: 30,
      },
      {
        id: 'preset-docs-rag',
        name: 'Developer Docs RAG Search',
        provider: 'openai',
        modelId: 'gpt-4.1',
        requestsPerMonth: 220_000,
        avgInputTokens: 4200,
        avgOutputTokens: 380,
        taskType: 'rag',
        qualityRequirement: 'good_enough',
        repeatedPrefixPct: 50,
        batchablePct: 0,
      },
    ],
  },
  {
    id: 'lean-already-optimal',
    label: 'Lean Startup Classifier (Already Efficient)',
    description: 'Small workload already running on an economy model with low spend — demonstrates honest zero-fluff reporting.',
    workloads: [
      {
        id: 'preset-lean-tagger',
        name: 'Webhook Lead Scorer',
        provider: 'groq',
        modelId: 'groq-llama-3.1-8b',
        requestsPerMonth: 85_000,
        avgInputTokens: 600,
        avgOutputTokens: 80,
        taskType: 'classification',
        qualityRequirement: 'cheapest',
        repeatedPrefixPct: 10,
        batchablePct: 0,
      },
    ],
  },
] as const;
