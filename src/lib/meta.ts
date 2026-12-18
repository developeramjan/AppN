/**
 * Central application metadata and developer attribution constants.
 * @author developeramjan
 */

export const DEVELOPER_NAME = 'developeramjan' as const;
export const DEVELOPER_HANDLE = '@developeramjan' as const;
export const DEVELOPER_GITHUB_URL = 'https://github.com/developeramjan' as const;

export const COMPANY_NAME = 'Meterline' as const;
export const PRODUCT_NAME = 'Burnline' as const;
export const PRODUCT_FULL_TITLE = `${PRODUCT_NAME} by ${COMPANY_NAME}` as const;
export const PRODUCT_TAGLINE =
  'Deterministic LLM cost optimizer & smart model-routing calculator' as const;

export const APP_METADATA = {
  title: `${PRODUCT_FULL_TITLE} — Deterministic LLM Cost Optimizer`,
  description:
    'Describe your LLM workloads in plain English or enter exact token volumes to get an instant, zero-double-counting savings breakdown across 7 providers.',
  authors: [{ name: DEVELOPER_NAME, url: DEVELOPER_GITHUB_URL }],
  creator: DEVELOPER_NAME,
  footerCreditPrefix: `Crafted by ${DEVELOPER_NAME}`,
  footerCreditSuffix: `Built for ${COMPANY_NAME}`,
  ogAttributionTag: `by ${DEVELOPER_NAME}`,
} as const;

/**
 * Transparent, deterministic business & modeling constants referenced
 * identically by the cost engine, UI explanations, and documentation.
 */
export const OPTIMIZER_CONSTANTS = {
  /** Flat Meterline committed-capacity discount applied at waterfall Step 5 (assumption). */
  COMMITTED_CAPACITY_DISCOUNT_PCT: 20,
  /** Explicit easy/hard routing split when a workload must stay frontier. */
  ROUTING_EASY_SHARE: 0.4,
  ROUTING_HARD_SHARE: 0.6,
  /** Realistic cache warm-hit ratio for repeated prompt prefixes (85% reads, 15% writes). */
  PROMPT_CACHE_HIT_RATIO: 0.85,
  PROMPT_CACHE_WRITE_RATIO: 0.15,
  /** CTA threshold above which we surface the Meterline sales booking CTA ($/month). */
  HIGH_SAVINGS_CTA_THRESHOLD_USD: 1000,
  /** Threshold below which we honestly report the stack is already efficient ($/month). */
  ALREADY_OPTIMAL_THRESHOLD_USD: 50,
  /** Hard server-side daily spend cap for the plain-English AI intake endpoint ($/day). */
  DAILY_AI_SPEND_CAP_USD: 5.0,
  /** Hard character limit on plain-English intake descriptions. */
  MAX_INTAKE_CHARS: 1500,
  /** AbortController timeout for the plain-English AI intake LLM call (ms). */
  INTAKE_TIMEOUT_MS: 8000,
  /** Default booking URL when METERLINE_BOOKING_URL env var is unset. */
  DEFAULT_BOOKING_URL: 'https://cal.com/meterline/committed-capacity',
} as const;
