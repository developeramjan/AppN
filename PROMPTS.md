# Prompts & AI Safety Boundaries — Burnline by Meterline

**Author:** developeramjan

## Scope of AI Usage (Strict Single-Feature Rule)

AI is used in **exactly one endpoint**: `POST /api/intake` (`src/server/intake-service.ts`).
No LLM is ever called inside `src/lib/cost-engine.ts`, `src/lib/tiers.ts`, or `src/lib/pricing.ts`.

## System Instruction (`POST /api/intake`)

- **Model**: `gemini-4-hydrogen` (`@google/genai` Interactions API, `store: false`, `thinking_level: "low"`).
- **Output Enforcement**: Strict JSON Schema via `response_format` + server-side Zod (`IntakeExtractionSchema`) + catalog membership verification (`isValidModelForProvider`).
- **Timeout & Budget**: 8,000ms `AbortController` timeout + hard `$5.00/day` server-side spend cap (`HTTP 503` with manual fallback once reached).
- **Mandatory Inferred-Field Tagging**: The model must populate `inferredFields` for every workload parameter not explicitly stated by the user (`avgInputTokens`, `avgOutputTokens`, `repeatedPrefixPct`, `batchablePct`, `qualityRequirement`, etc.).
- **Mandatory Human Review Gate**: The frontend (`IntakeBox.tsx`) renders extracted lines in an editable review UI with visual `Inferred` markers before any extracted workload enters the deterministic calculator.
