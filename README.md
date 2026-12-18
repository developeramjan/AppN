# Burnline by Meterline

> Free, no-login, 100% deterministic LLM Cost Optimizer & Smart Model-Routing Calculator.
>
> **Author:** [developeramjan](https://github.com/developeramjan) • **Built for:** Meterline

## Overview

**Burnline** helps engineering teams and founders audit their real LLM API bills in under 60 seconds. Users describe their workloads in plain English (via an optional AI intake parser with a mandatory review step) or configure multi-line token volumes manually across **7 providers and 22 models**, then get an auditable **5-step sequential savings waterfall** with zero double-counting.

## Key Capabilities

- **Multi-Line Workload Input**: 7 providers (`OpenAI`, `Anthropic`, `Google Gemini`, `Mistral`, `DeepSeek`, `Groq`, `Together AI`), 22 models (Flagship, Mid-tier, Smallest), prompt-cache pricing, batch API discounts, 3 realistic presets, and `localStorage` persistence.
- **Plain-English AI Intake (Only AI Feature)**: Server-side structured JSON extraction via `@google/genai` with an 8-second `AbortController` timeout, strict Zod validation, `inferredFields` review badges, and graceful manual fallback.
- **100% Deterministic 5-Step Waterfall**:
  1. Current monthly spend (on-demand list price)
  2. Model downgrade **OR** 60/40 frontier smart routing (mutually exclusive)
  3. Prompt caching on active/recommended model cache pricing (85% warm hit / 15% write)
  4. Async 24h batch discount on remaining post-cache spend
  5. Meterline Committed Capacity (20% assumption off remaining spend)
- **Honest Dynamic CTAs**: Surfaces a Meterline booking CTA when savings exceed `$1,000/mo`, and honestly tells teams their setup is already optimal (offering a price-drop alert instead of fake savings) when savings are under `$50/mo`.
- **Shareable Public Reports & Dynamic OG Cards**: `/r/:id` strips email, company name, and role completely and serves a dynamic `1200×630` Open Graph card at `/api/og/:id`.
- **Abuse Protection**: Per-IP sliding-window rate limiting (Upstash Redis with automatic in-memory fallback), 1,500-char intake cap, and a hard `$5.00/day` server-side AI intake spend cap.

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Run checks:

```bash
npm run lint
npm test
npm run build
```

## License

MIT — © 2026 **developeramjan**
