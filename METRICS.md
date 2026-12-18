# Product & Funnel Metrics — Burnline by Meterline

**Author:** developeramjan

## North Star Metric
- **Qualified Monthly Savings Identified**: Sum of monthly savings across unique non-preset reports saved with `totalMonthlySavingsUsd > $1,000/mo`.

## Core Funnel KPIs
1. **Calculator Completion Rate**: `%` of visitors who modify a workload or apply a plain-English intake extraction.
2. **AI Intake Review Conversion**: `%` of `/api/intake` extractions confirmed in the mandatory review step vs. discarded or fallen back.
3. **Report Save & Share Rate**: `POST /api/reports` created per active session, plus `/r/:id` secondary visits per saved report (viral coefficient).
4. **Post-Results Lead Conversion**:
   - `book_call` conversion rate among `>$1,000/mo` reports
   - `report_email` conversion rate among `$50–$1,000/mo` reports
   - `price_drop_alert` signup rate among `<$50/mo` reports
5. **Reliability & Cost Guardrails**:
   - AI intake p95 latency (`< 4s`, hard abort at `8s`)
   - Daily AI intake spend (`<= $5.00/day` ceiling)
   - Mobile Lighthouse Performance `>= 85`, Accessibility `>= 90`, Best Practices `>= 90`
