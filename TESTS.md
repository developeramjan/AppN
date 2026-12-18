# Test Strategy & Coverage — Burnline by Meterline

**Author:** developeramjan

## Automated Test Suite (Vitest)

Run all tests locally or in CI:

```bash
npm test
```

### `tests/cost-engine.test.ts` (7 tests)
1. **Zero Double-Counting Mathematical Proof**: Proves across every preset that `downgrade + routing + caching + batch + committed === totalMonthlySavingsUsd`, `current - optimized === totalMonthlySavingsUsd`, and savings never exceed current spend.
2. **Mutual Exclusivity Proof**: Verifies `downgradeSavingsUsd` and `routingSavingsUsd` are never simultaneously non-zero on the same workload line.
3. **Active-Model Caching Isolation**: Proves prompt caching uses the *recommended/active* model's real cache rates (not the old model's rates), yielding `$0` when downgrading to a non-caching model.
4. **Sequential Batch-After-Cache & Zero Edge Cases**: Confirms `0%` prefix and `0%` batch produce `$0` savings, batch applies strictly to post-cache spend, and committed capacity equals `20%` of post-batch spend.
5. **Already-Optimal Honest CTA (`<$50/mo`)**: Confirms low-spend optimized stacks return `ctaVariant: 'price_drop_alert'`.
6. **Enterprise Call CTA (`>$1,000/mo`)**: Confirms high-savings stacks return `ctaVariant: 'book_call'`.
7. **Top-3 Model Options Integrity**: Confirms every line outputs 3 sorted options with non-empty explicit trade-offs.

### `tests/intake-validation.test.ts` (4 tests)
1. Accepts valid structured extraction JSON with `inferredFields`.
2. Rejects malformed non-JSON LLM strings and returns a clean fallback outcome.
3. Rejects out-of-range numeric values (negative requests, `repeatedPrefixPct > 95`) and triggers fallback.
4. Rejects provider/model catalog mismatches and enforces the hard 1,500-character intake input limit.
