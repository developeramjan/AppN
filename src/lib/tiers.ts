/**
 * Defensible quality-tier mapping per task type and routing companion eligibility.
 * Used exclusively by the deterministic cost engine (zero LLM calls).
 * @author developeramjan
 */

import { MODEL_CATALOG, type ModelPricing } from './pricing.ts';
import type { QualityRequirement, TaskType } from './schema.ts';

/**
 * Capability level of a specific model on a specific task type:
 * - 'frontier'   : Meets "must stay frontier" bar for this task.
 * - 'strong'     : Meets "good enough is fine" production quality bar.
 * - 'capable'    : Meets "cheapest that works" bar (suitable for simple/bulk tasks & easy routing legs).
 * - 'unsuitable' : Not recommended for this task even at lowest quality bar.
 */
export type TaskCapability = 'frontier' | 'strong' | 'capable' | 'unsuitable';

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  chat: 'Chat & Support',
  classification: 'Classification & Tagging',
  summarisation: 'Summarisation',
  code: 'Code Generation & Review',
  rag: 'RAG & Knowledge Q&A',
  agentic: 'Agentic Tool Use',
};

export const QUALITY_REQUIREMENT_LABELS: Record<
  QualityRequirement,
  { label: string; helper: string }
> = {
  frontier: {
    label: 'Must stay frontier',
    helper: 'Keep frontier quality on hard queries; evaluate 60/40 smart routing instead of full downgrade.',
  },
  good_enough: {
    label: 'Good enough is fine',
    helper: 'Allow production-proven strong models that match task accuracy at lower token cost.',
  },
  cheapest: {
    label: 'Cheapest that works',
    helper: 'Prioritize lowest-cost capable models that reliably pass schema and accuracy checks.',
  },
};

/**
 * Explicit capability matrix: modelId -> taskType -> TaskCapability.
 * Documented in full in MODEL_TIERS.md.
 */
export const MODEL_TASK_CAPABILITIES: Record<string, Record<TaskType, TaskCapability>> = {
  // OpenAI
  'gpt-4.1': {
    chat: 'frontier',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'frontier',
    rag: 'frontier',
    agentic: 'frontier',
  },
  'gpt-4o': {
    chat: 'frontier',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'strong',
    rag: 'frontier',
    agentic: 'strong',
  },
  'gpt-4.1-mini': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'strong',
    code: 'strong',
    rag: 'strong',
    agentic: 'strong',
  },
  'gpt-4.1-nano': {
    chat: 'capable',
    classification: 'strong',
    summarisation: 'strong',
    code: 'unsuitable',
    rag: 'capable',
    agentic: 'unsuitable',
  },

  // Anthropic
  'claude-opus-4': {
    chat: 'frontier',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'frontier',
    rag: 'frontier',
    agentic: 'frontier',
  },
  'claude-sonnet-4': {
    chat: 'frontier',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'frontier',
    rag: 'frontier',
    agentic: 'frontier',
  },
  'claude-haiku-3.5': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'strong',
    code: 'capable',
    rag: 'strong',
    agentic: 'capable',
  },

  // Google Gemini
  'gemini-2.5-pro': {
    chat: 'frontier',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'frontier',
    rag: 'frontier',
    agentic: 'frontier',
  },
  'gemini-2.5-flash': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'strong',
    rag: 'strong',
    agentic: 'strong',
  },
  'gemini-2.5-flash-lite': {
    chat: 'capable',
    classification: 'strong',
    summarisation: 'strong',
    code: 'unsuitable',
    rag: 'capable',
    agentic: 'unsuitable',
  },

  // Mistral
  'mistral-large-2': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'frontier',
    code: 'strong',
    rag: 'strong',
    agentic: 'strong',
  },
  'mistral-medium-3': {
    chat: 'strong',
    classification: 'strong',
    summarisation: 'strong',
    code: 'strong',
    rag: 'strong',
    agentic: 'capable',
  },
  'mistral-small-3.1': {
    chat: 'capable',
    classification: 'strong',
    summarisation: 'strong',
    code: 'unsuitable',
    rag: 'capable',
    agentic: 'unsuitable',
  },

  // DeepSeek
  'deepseek-reasoner': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'strong',
    code: 'frontier',
    rag: 'strong',
    agentic: 'strong',
  },
  'deepseek-chat': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'strong',
    code: 'strong',
    rag: 'strong',
    agentic: 'strong',
  },
  'deepseek-v2.5': {
    chat: 'capable',
    classification: 'strong',
    summarisation: 'capable',
    code: 'capable',
    rag: 'capable',
    agentic: 'unsuitable',
  },

  // Groq (Llama)
  'groq-llama-3.3-70b': {
    chat: 'strong',
    classification: 'strong',
    summarisation: 'strong',
    code: 'capable',
    rag: 'strong',
    agentic: 'capable',
  },
  'groq-llama-4-scout': {
    chat: 'capable',
    classification: 'strong',
    summarisation: 'strong',
    code: 'capable',
    rag: 'capable',
    agentic: 'unsuitable',
  },
  'groq-llama-3.1-8b': {
    chat: 'capable',
    classification: 'capable',
    summarisation: 'capable',
    code: 'unsuitable',
    rag: 'unsuitable',
    agentic: 'unsuitable',
  },

  // Together AI (Llama)
  'together-llama-3.1-405b': {
    chat: 'strong',
    classification: 'frontier',
    summarisation: 'strong',
    code: 'strong',
    rag: 'strong',
    agentic: 'strong',
  },
  'together-llama-3.3-70b': {
    chat: 'strong',
    classification: 'strong',
    summarisation: 'strong',
    code: 'capable',
    rag: 'strong',
    agentic: 'capable',
  },
  'together-llama-3.1-8b': {
    chat: 'capable',
    classification: 'capable',
    summarisation: 'capable',
    code: 'unsuitable',
    rag: 'unsuitable',
    agentic: 'unsuitable',
  },
};

const CAPABILITY_RANK: Record<TaskCapability, number> = {
  frontier: 3,
  strong: 2,
  capable: 1,
  unsuitable: 0,
};

const MINIMUM_CAPABILITY_BY_QUALITY: Record<QualityRequirement, TaskCapability> = {
  frontier: 'frontier',
  good_enough: 'strong',
  cheapest: 'capable',
};

export function getTaskCapability(modelId: string, taskType: TaskType): TaskCapability {
  return MODEL_TASK_CAPABILITIES[modelId]?.[taskType] ?? 'unsuitable';
}

export function meetsQualityRequirement(
  modelId: string,
  taskType: TaskType,
  qualityRequirement: QualityRequirement,
): boolean {
  const cap = getTaskCapability(modelId, taskType);
  const minCap = MINIMUM_CAPABILITY_BY_QUALITY[qualityRequirement];
  return CAPABILITY_RANK[cap] >= CAPABILITY_RANK[minCap];
}

/**
 * Returns all catalog models that satisfy the task's quality bar.
 */
export function getEligibleModels(
  taskType: TaskType,
  qualityRequirement: QualityRequirement,
): ModelPricing[] {
  return MODEL_CATALOG.filter((model) =>
    meetsQualityRequirement(model.id, taskType, qualityRequirement),
  );
}

/**
 * Returns candidate small/mid companion models eligible to handle the "easy 40%"
 * traffic leg when smart routing a frontier workload.
 * Complex tasks (code, agentic) require at least 'strong' for the easy leg so
 * accuracy stays reliable; simpler tasks accept 'capable' or 'strong'.
 */
export function getRoutingCompanionCandidates(taskType: TaskType): ModelPricing[] {
  const minEasyLegCap: TaskCapability =
    taskType === 'code' || taskType === 'agentic' ? 'strong' : 'capable';
  const minRank = CAPABILITY_RANK[minEasyLegCap];

  return MODEL_CATALOG.filter((model) => {
    const cap = getTaskCapability(model.id, taskType);
    return CAPABILITY_RANK[cap] >= minRank && model.tier !== 'flagship';
  });
}

/**
 * Builds an explicit, honest trade-off statement for a candidate model on a task.
 */
export function describeModelTradeoff(
  model: ModelPricing,
  currentModel: ModelPricing,
  taskType: TaskType,
): string {
  const capability = getTaskCapability(model.id, taskType);

  if (model.id === currentModel.id) {
    return 'Current model — zero migration risk, optimize via caching, batching, or committed rates.';
  }

  const parts: string[] = [];

  if (capability === 'frontier') {
    parts.push('Matches frontier quality for this task');
  } else if (capability === 'strong') {
    parts.push('Strong production accuracy with minor headroom reduction on edge cases');
  } else {
    parts.push('Best for structured/repeatable prompts; lower nuance on ambiguous inputs');
  }

  if (model.provider !== currentModel.provider) {
    parts.push(`requires cross-provider switch from ${currentModel.provider} to ${model.provider}`);
  } else {
    parts.push('same-provider drop-in API');
  }

  if (!model.supportsPromptCaching) {
    parts.push('no native prompt caching');
  }

  return `${parts[0]}; ${parts.slice(1).join(', ')}.`;
}
