# Unit Economics — Burnline by Meterline

**Author:** developeramjan

## Calculator Operating Costs (Per 1,000 Sessions)

| Cost Component | Unit Assumption | Est. Monthly Cost (10k visits / 2k AI intakes) |
| :--- | :--- | ---: |
| Deterministic Cost Engine | Client + lightweight Node compute | ~$0.00 |
| Plain-English AI Intake (`gemini-4-hydrogen`) | ~$0.0015 / extraction (hard capped at $5/day) | ~$3.00 – $150.00 max |
| PostgreSQL Storage (Cloud SQL / Supabase) | ~5 KB per saved report | Free / Scale-to-zero tier |
| Rate Limiting (Upstash Redis / Memory) | ~10k commands / day | Free tier |
| Transactional Email (Resend) | 1 email per opted-in lead | Free tier (<3,000/mo) |

## Meterline Conversion Economics (Illustrative Model)

- **Target Qualified Lead**: Teams with `>$1,000/mo` projected savings (`ctaVariant === 'book_call'`).
- **Typical Committed-Use Contract**: `$5,000 – $50,000/mo` routed LLM spend through Meterline Gateway.
- **Gross Margin Driver**: Wholesale committed-capacity spread + smart routing gateway fee.
- **Payback**: A single mid-market conversion pays for >12 months of Burnline operating spend, even at the hard `$5/day` (`$150/mo`) AI intake ceiling.
