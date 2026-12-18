# Architecture — Burnline by Meterline

**Author:** developeramjan

## System Diagram

```mermaid
flowchart TD
    User[Engineer / Founder Browser] -->|Manual Form + localStorage| UI[React 19 + Tailwind + Recharts SPA]
    UI -->|100% Deterministic Local Math| Engine[src/lib/cost-engine.ts + pricing.ts + tiers.ts]

    User -->|Plain-English Description| IntakeAPI[POST /api/intake]
    IntakeAPI --> RL[src/lib/rate-limit.ts<br/>Upstash Redis / Memory Fallback]
    IntakeAPI --> Cap[Daily $5.00 AI Spend Ledger]
    IntakeAPI -->|8s AbortController + JSON Schema| Gemini[Gemini Interactions API<br/>gemini-4-hydrogen]
    Gemini --> Zod[src/lib/schema.ts Strict Zod Validation]
    Zod -->|Mandatory Review UI + Inferred Badges| UI

    UI -->|Save Snapshot| ReportAPI[POST /api/reports]
    ReportAPI -->|Server-side Deterministic Recalc| Engine
    ReportAPI --> DB[(PostgreSQL<br/>Cloud SQL / Supabase)]

    UI -->|Email Link / Book Call / Price Alert| LeadAPI[POST /api/leads]
    LeadAPI --> RL
    LeadAPI --> DB
    LeadAPI --> Resend[Resend Transactional Email]

    Social[Twitter/X / Slack / LinkedIn Crawler] -->|GET /r/:id| SSR[Express Meta Injection]
    SSR --> DB
    Social -->|GET /api/og/:id| OG[src/lib/og-image.ts<br/>1200x630 Dynamic SVG Card]
```

## Core Design Principles

1. **Zero LLM Calls in Financial Math**: `src/lib/cost-engine.ts` is pure, deterministic TypeScript. Every report saved via `POST /api/reports` is recalculated server-side from validated workload inputs so savings figures cannot be forged.
2. **PII Isolation by Schema Design**: `reports` stores only `short_id`, `workloads_json`, `results_json`, and aggregate dollar totals. `leads` stores `email`, `company_name`, `role`, and `monthly_spend_band` in a separate table never queried by `/r/:id` or `/api/reports/:id`.
3. **Graceful Degradation Everywhere**:
   - Missing `GEMINI_API_KEY`, timeout (>8s), invalid LLM JSON, or `$5.00/day` budget exhaustion falls back cleanly to the manual calculator.
   - Missing `UPSTASH_REDIS_REST_*` falls back to an in-memory sliding-window limiter.
   - Missing `RESEND_API_KEY` still persists the lead and surfaces the live `/r/:id` share link immediately.
4. **PostgreSQL Portability**: Runs natively on Cloud SQL PostgreSQL via Drizzle ORM (`src/db/schema.ts`) and ships an identical standalone Supabase migration (`supabase/migrations/0001_initial_schema.sql`) with Row Level Security policies.
