/**
 * Dynamic Open Graph social share card generator (1200x630 SVG) for /r/[id] reports.
 * Renders exact monthly & annual savings cleanly alongside the Meterline brand
 * and subtle bottom-right attribution tag (`by developeramjan`).
 * @author developeramjan
 */

import type { PublicReportRecord } from './db.ts';
import { APP_METADATA, COMPANY_NAME, PRODUCT_NAME } from './meta.ts';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function formatUsd(amount: number): string {
  if (amount >= 1000) {
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function renderReportOgSvg(report: PublicReportRecord | null): string {
  if (!report) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0F172A"/>
  <rect x="48" y="48" width="1104" height="534" rx="20" fill="#111C33" stroke="#1E293B" stroke-width="2"/>
  <text x="96" y="132" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" fill="#34D399">${escapeXml(PRODUCT_NAME)} by ${escapeXml(COMPANY_NAME)}</text>
  <text x="96" y="290" font-family="system-ui, -apple-system, sans-serif" font-size="60" font-weight="800" fill="#F8FAFC">Deterministic LLM Cost</text>
  <text x="96" y="365" font-family="system-ui, -apple-system, sans-serif" font-size="60" font-weight="800" fill="#F8FAFC">Optimization Report</text>
  <text x="96" y="438" font-family="system-ui, -apple-system, sans-serif" font-size="24" fill="#94A3B8">Model downgrades · 60/40 smart routing · Prompt caching · Batching · Committed capacity</text>
  <text x="1104" y="544" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="20" fill="#64748B">${escapeXml(COMPANY_NAME)} · ${escapeXml(APP_METADATA.ogAttributionTag)}</text>
</svg>`;
  }

  const { totals, lines } = report.results;
  const currentStr = formatUsd(totals.currentMonthlyUsd);
  const optimizedStr = formatUsd(totals.optimizedMonthlyUsd);
  const monthlySaveStr = formatUsd(totals.totalMonthlySavingsUsd);
  const annualSaveStr = formatUsd(totals.totalAnnualSavingsUsd);
  const savingsPctStr = `${totals.savingsPct.toFixed(1)}% reduction`;
  const workloadCountStr = `${lines.length} workload${lines.length === 1 ? '' : 's'} analyzed`;
  const shortIdSafe = escapeXml(report.shortId);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B1220"/>
      <stop offset="100%" stop-color="#111C33"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="44" y="44" width="1112" height="542" rx="20" fill="#0F172A" stroke="#1E293B" stroke-width="2"/>

  <!-- Brand Header -->
  <text x="92" y="114" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700" fill="#F8FAFC">${escapeXml(PRODUCT_NAME)} <tspan fill="#34D399">by ${escapeXml(COMPANY_NAME)}</tspan></text>
  <text x="1108" y="114" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="18" fill="#64748B">REPORT #${shortIdSafe} · ${escapeXml(workloadCountStr)}</text>

  <line x1="92" y1="142" x2="1108" y2="142" stroke="#1E293B" stroke-width="1.5"/>

  <!-- Primary Annual Savings Hero -->
  <text x="92" y="204" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600" fill="#94A3B8">Projected Annual LLM Savings</text>
  <text x="92" y="302" font-family="ui-monospace, SFMono-Regular, monospace" font-size="92" font-weight="800" fill="#34D399">${escapeXml(annualSaveStr)}<tspan font-size="38" fill="#6EE7B7">/yr</tspan></text>
  <text x="92" y="352" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="600" fill="#CBD5E1">${escapeXml(monthlySaveStr)}/mo saved · ${escapeXml(savingsPctStr)} · Zero double-counting</text>

  <!-- 3-Metric Strip -->
  <rect x="92" y="396" width="320" height="106" rx="12" fill="#162238" stroke="#24324B" stroke-width="1.5"/>
  <text x="116" y="432" font-family="system-ui, -apple-system, sans-serif" font-size="17" fill="#94A3B8">Current Monthly Spend</text>
  <text x="116" y="476" font-family="ui-monospace, SFMono-Regular, monospace" font-size="34" font-weight="700" fill="#F8FAFC">${escapeXml(currentStr)}/mo</text>

  <rect x="440" y="396" width="320" height="106" rx="12" fill="#162238" stroke="#24324B" stroke-width="1.5"/>
  <text x="464" y="432" font-family="system-ui, -apple-system, sans-serif" font-size="17" fill="#94A3B8">Optimized Monthly Spend</text>
  <text x="464" y="476" font-family="ui-monospace, SFMono-Regular, monospace" font-size="34" font-weight="700" fill="#34D399">${escapeXml(optimizedStr)}/mo</text>

  <rect x="788" y="396" width="320" height="106" rx="12" fill="#162238" stroke="#24324B" stroke-width="1.5"/>
  <text x="812" y="432" font-family="system-ui, -apple-system, sans-serif" font-size="17" fill="#94A3B8">Monthly Net Reduction</text>
  <text x="812" y="476" font-family="ui-monospace, SFMono-Regular, monospace" font-size="34" font-weight="700" fill="#F8FAFC">${escapeXml(monthlySaveStr)}/mo</text>

  <!-- Footer with required developeramjan attribution -->
  <text x="92" y="552" font-family="system-ui, -apple-system, sans-serif" font-size="18" fill="#64748B">Deterministic 5-step waterfall · Public report (PII stripped)</text>
  <text x="1108" y="552" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="19" font-weight="600" fill="#94A3B8">${escapeXml(COMPANY_NAME)} · ${escapeXml(APP_METADATA.ogAttributionTag)}</text>
</svg>`;
}
