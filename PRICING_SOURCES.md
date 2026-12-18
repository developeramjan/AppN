# LLM Pricing Sources — Burnline by Meterline

**Author:** developeramjan

> **Verification Notice**: Every price below is encoded in `src/lib/pricing.ts` and tagged with `[VERIFY LIVE URL]` so you can confirm current vendor rates before production launch.

| Provider | Model ID | Tier | Input ($/1M) | Output ($/1M) | Cache Write ($/1M) | Cache Read ($/1M) | Batch Discount | Verification Source |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| OpenAI | `gpt-4.1` | Flagship | $2.00 | $8.00 | $2.00 | $0.50 | 50% | `[VERIFY LIVE URL]` https://openai.com/api/pricing/ |
| OpenAI | `gpt-4o` | Flagship | $2.50 | $10.00 | $2.50 | $1.25 | 50% | `[VERIFY LIVE URL]` https://openai.com/api/pricing/ |
| OpenAI | `gpt-4.1-mini` | Mid | $0.40 | $1.60 | $0.40 | $0.10 | 50% | `[VERIFY LIVE URL]` https://openai.com/api/pricing/ |
| OpenAI | `gpt-4.1-nano` | Small | $0.10 | $0.40 | $0.10 | $0.025 | 50% | `[VERIFY LIVE URL]` https://openai.com/api/pricing/ |
| Anthropic | `claude-opus-4` | Flagship | $15.00 | $75.00 | $18.75 | $1.50 | 50% | `[VERIFY LIVE URL]` https://www.anthropic.com/pricing |
| Anthropic | `claude-sonnet-4` | Mid | $3.00 | $15.00 | $3.75 | $0.30 | 50% | `[VERIFY LIVE URL]` https://www.anthropic.com/pricing |
| Anthropic | `claude-haiku-3.5` | Small | $0.80 | $4.00 | $1.00 | $0.08 | 50% | `[VERIFY LIVE URL]` https://www.anthropic.com/pricing |
| Google | `gemini-2.5-pro` | Flagship | $1.25 | $10.00 | $1.25 | $0.3125 | 50% | `[VERIFY LIVE URL]` https://ai.google.dev/gemini-api/docs/pricing |
| Google | `gemini-2.5-flash` | Mid | $0.30 | $2.50 | $0.30 | $0.075 | 50% | `[VERIFY LIVE URL]` https://ai.google.dev/gemini-api/docs/pricing |
| Google | `gemini-2.5-flash-lite` | Small | $0.10 | $0.40 | $0.10 | $0.025 | 50% | `[VERIFY LIVE URL]` https://ai.google.dev/gemini-api/docs/pricing |
| Mistral | `mistral-large-2` | Flagship | $2.00 | $6.00 | N/A | N/A | 50% | `[VERIFY LIVE URL]` https://mistral.ai/pricing |
| Mistral | `mistral-medium-3` | Mid | $0.40 | $2.00 | N/A | N/A | 50% | `[VERIFY LIVE URL]` https://mistral.ai/pricing |
| Mistral | `mistral-small-3.1` | Small | $0.10 | $0.30 | N/A | N/A | 50% | `[VERIFY LIVE URL]` https://mistral.ai/pricing |
| DeepSeek | `deepseek-reasoner` | Flagship | $0.55 | $2.19 | $0.55 | $0.14 | 0% | `[VERIFY LIVE URL]` https://api-docs.deepseek.com/quick_start/pricing |
| DeepSeek | `deepseek-chat` | Mid | $0.27 | $1.10 | $0.27 | $0.07 | 0% | `[VERIFY LIVE URL]` https://api-docs.deepseek.com/quick_start/pricing |
| DeepSeek | `deepseek-v2.5` | Small | $0.14 | $0.28 | $0.14 | $0.014 | 0% | `[VERIFY LIVE URL]` https://api-docs.deepseek.com/quick_start/pricing |
| Groq (Llama) | `groq-llama-3.3-70b` | Flagship | $0.59 | $0.79 | N/A | N/A | 25% | `[VERIFY LIVE URL]` https://groq.com/pricing/ |
| Groq (Llama) | `groq-llama-4-scout` | Mid | $0.11 | $0.34 | N/A | N/A | 25% | `[VERIFY LIVE URL]` https://groq.com/pricing/ |
| Groq (Llama) | `groq-llama-3.1-8b` | Small | $0.05 | $0.08 | N/A | N/A | 25% | `[VERIFY LIVE URL]` https://groq.com/pricing/ |
| Together (Llama) | `together-llama-3.1-405b` | Flagship | $3.50 | $3.50 | N/A | N/A | 50% | `[VERIFY LIVE URL]` https://www.together.ai/pricing |
| Together (Llama) | `together-llama-3.3-70b` | Mid | $0.88 | $0.88 | N/A | N/A | 50% | `[VERIFY LIVE URL]` https://www.together.ai/pricing |
| Together (Llama) | `together-llama-3.1-8b` | Small | $0.18 | $0.18 | N/A | N/A | 50% | `[VERIFY LIVE URL]` https://www.together.ai/pricing |
