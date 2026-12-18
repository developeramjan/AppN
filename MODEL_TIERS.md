# Model Quality Tiers & Routing Matrix — Burnline by Meterline

**Author:** developeramjan

## Capability Definitions (`src/lib/tiers.ts`)

| Capability | Meaning | Allowed when Quality Requirement is |
| :--- | :--- | :--- |
| `frontier` | Top-tier reasoning, instruction adherence, and tool reliability | `frontier`, `good_enough`, `cheapest` |
| `strong` | Production-reliable accuracy with minor margin trade-off on extreme edge cases | `good_enough`, `cheapest` |
| `capable` | Suitable for structured, bounded, or bulk tasks (tagging, triage, short summaries) | `cheapest` (and easy 40% routing leg on non-code/non-agentic tasks) |
| `unsuitable` | Excluded from recommendations for that task type | Never recommended |

## Smart Routing Policy (`qualityRequirement === 'frontier'`)

- **Never double-counted with downgrade**: Frontier lines do not downgrade the whole workload.
- **Explicit split**: **60%** of traffic stays on the user's frontier model (`frontier_hard`) and **40%** of easy prompts route to the cheapest eligible non-flagship companion (`routed_easy`).
- **Task safety guard**: For `code` and `agentic` tasks, the routed easy leg must meet at least the `strong` tier (preventing 8B/nano models from breaking code or multi-tool schemas).
