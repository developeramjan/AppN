/**
 * High-impact deterministic results dashboard featuring headline KPI cards,
 * Recharts sequential savings waterfall chart, dynamic CTA logic (> $1,000/mo vs < $50/mo),
 * per-line breakdown, and Top-3 model comparison tables.
 * @author developeramjan
 */

import { ArrowUpRight, Bell, Calendar, Check, Loader2, Share2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OptimizationReportResult } from '../lib/cost-engine.ts';
import { COMPANY_NAME, OPTIMIZER_CONSTANTS } from '../lib/meta.ts';
import { PROVIDER_MAP } from '../lib/pricing.ts';
import type { LeadIntent } from '../lib/schema.ts';

interface ResultsDashboardProps {
  report: OptimizationReportResult;
  readOnly?: boolean;
  reportShortId?: string | null;
  bookingUrl?: string;
  onOpenShareModal?: (intent: LeadIntent) => void;
}

function formatUsd(amount: number): string {
  if (Math.abs(amount) >= 1000) {
    return `$${amount.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatUsdPrecise(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatBarLabel(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '$0';
  if (num >= 1000) return `$${(num / 1000).toFixed(1)}k`;
  if (num >= 100) return `$${Math.round(num)}`;
  return `$${num.toFixed(0)}`;
}

interface ChartRow {
  label: string;
  amountUsd: number;
  fill: string;
  isSavingsLever: boolean;
  description: string;
}

function buildWaterfallSeries(report: OptimizationReportResult): ChartRow[] {
  const { totals } = report;

  return [
    {
      label: 'Current',
      amountUsd: totals.currentMonthlyUsd,
      fill: '#334155',
      isSavingsLever: false,
      description: 'Baseline unoptimized monthly spend',
    },
    {
      label: 'Downgrade',
      amountUsd: totals.downgradeSavingsUsd,
      fill: '#059669',
      isSavingsLever: true,
      description: 'Switching non-frontier lines to cheapest eligible model',
    },
    {
      label: 'Routing',
      amountUsd: totals.routingSavingsUsd,
      fill: '#0D9488',
      isSavingsLever: true,
      description: '60% frontier / 40% small smart routing on frontier lines',
    },
    {
      label: 'Caching',
      amountUsd: totals.cachingSavingsUsd,
      fill: '#10B981',
      isSavingsLever: true,
      description: 'Repeated prompt prefix caching on active model rates',
    },
    {
      label: 'Batching',
      amountUsd: totals.batchSavingsUsd,
      fill: '#34D399',
      isSavingsLever: true,
      description: 'Async 24h batch discount on post-cache traffic',
    },
    {
      label: 'Committed',
      amountUsd: totals.committedCapacitySavingsUsd,
      fill: '#047857',
      isSavingsLever: true,
      description: `${OPTIMIZER_CONSTANTS.COMMITTED_CAPACITY_DISCOUNT_PCT}% Meterline committed capacity assumption`,
    },
    {
      label: 'Optimized',
      amountUsd: totals.optimizedMonthlyUsd,
      fill: '#0F172A',
      isSavingsLever: false,
      description: 'Projected monthly spend after all sequential levers',
    },
  ];
}

export function ResultsDashboard({
  report,
  readOnly = false,
  reportShortId = null,
  bookingUrl = OPTIMIZER_CONSTANTS.DEFAULT_BOOKING_URL,
  onOpenShareModal,
}: ResultsDashboardProps) {
  const { totals, lines, ctaVariant } = report;
  const chartData = buildWaterfallSeries(report);

  // Inline price-drop signup state for < $50/mo already-optimal stacks
  const [alertEmail, setAlertEmail] = useState('');
  const [alertSubmitting, setAlertSubmitting] = useState(false);
  const [alertSubmitted, setAlertSubmitted] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  async function handlePriceDropSignup(e: FormEvent) {
    e.preventDefault();
    setAlertError(null);
    if (!alertEmail.trim()) {
      setAlertError('Enter a valid email address.');
      return;
    }

    setAlertSubmitting(true);
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: alertEmail.trim(),
          reportId: reportShortId || undefined,
          intent: 'price_drop_alert',
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setAlertError(data.error || 'Could not save your alert subscription.');
        return;
      }
      setAlertSubmitted(true);
    } catch {
      setAlertError('Network error while subscribing. Please try again.');
    } finally {
      setAlertSubmitting(false);
    }
  }

  return (
    <section id="results" aria-labelledby="results-heading" className="space-y-8">
      <div id="summary" className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 id="results-heading" className="text-2xl font-extrabold tracking-tight text-slate-950">
            Optimization results
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Sequential 5-step waterfall across {lines.length} workload
            {lines.length === 1 ? '' : 's'} · zero double-counting
          </p>
        </div>

        {!readOnly && onOpenShareModal && (
          <button
            type="button"
            onClick={() => onOpenShareModal('report_email')}
            className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 sm:self-auto"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Save &amp; email report
          </button>
        )}
      </div>

      {/* Headline KPI Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div
          data-testid="kpi-current-spend"
          className="rounded-xl border border-slate-200 bg-white p-6"
        >
          <p className="text-xs font-semibold text-slate-500">Current monthly spend</p>
          <p className="mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums text-slate-950 sm:text-4xl">
            {formatUsd(totals.currentMonthlyUsd)}
            <span className="ml-1 text-base font-medium text-slate-400">/mo</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            {formatUsd(totals.currentMonthlyUsd * 12)}/yr at on-demand list rates
          </p>
        </div>

        <div
          data-testid="kpi-optimized-spend"
          className="rounded-xl border border-slate-200 bg-white p-6"
        >
          <p className="text-xs font-semibold text-slate-500">Optimized monthly spend</p>
          <p className="mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums text-slate-950 sm:text-4xl">
            {formatUsd(totals.optimizedMonthlyUsd)}
            <span className="ml-1 text-base font-medium text-slate-400">/mo</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            {formatUsd(totals.optimizedMonthlyUsd * 12)}/yr projected run rate
          </p>
        </div>

        <div
          data-testid="kpi-annual-savings"
          className="rounded-xl border border-emerald-200 bg-emerald-950 p-6 text-white"
        >
          <p className="text-xs font-semibold text-emerald-300">Projected annual savings</p>
          <p className="mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums text-white sm:text-4xl">
            {formatUsd(totals.totalAnnualSavingsUsd)}
            <span className="ml-1 text-base font-medium text-emerald-300">/yr</span>
          </p>
          <p className="mt-2 font-mono text-xs tabular-nums text-emerald-200">
            {formatUsd(totals.totalMonthlySavingsUsd)}/mo saved · {totals.savingsPct.toFixed(1)}%
            reduction
          </p>
        </div>
      </div>

      {/* Dynamic CTA Logic */}
      {ctaVariant === 'book_call' && (
        <div
          data-testid="cta-book-call"
          className="flex flex-col items-start justify-between gap-5 rounded-xl border border-slate-900 bg-slate-950 p-6 text-white lg:flex-row lg:items-center"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-emerald-400">
              High-impact savings opportunity (&gt;$1,000/mo)
            </p>
            <h3 className="mt-1 text-xl font-bold tracking-tight text-white">
              {report.ctaHeadline}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              {report.ctaDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!readOnly && onOpenShareModal ? (
              <button
                type="button"
                onClick={() => onOpenShareModal('book_call')}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Book a call with {COMPANY_NAME}
              </button>
            ) : (
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Book a call with {COMPANY_NAME}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}

      {ctaVariant === 'price_drop_alert' && (
        <div
          data-testid="cta-price-drop-alert"
          className="rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="text-xs font-semibold text-emerald-700">Honest assessment</p>
              <h3 className="mt-1 text-lg font-bold tracking-tight text-slate-950">
                {report.ctaHeadline}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {report.ctaDescription}
              </p>
            </div>

            {alertSubmitted ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
                <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                You&apos;re subscribed to price-drop alerts for this stack.
              </div>
            ) : (
              <form
                onSubmit={handlePriceDropSignup}
                className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto"
              >
                <label htmlFor="price-drop-email" className="sr-only">
                  Work email for price drop notifications
                </label>
                <input
                  id="price-drop-email"
                  type="email"
                  required
                  value={alertEmail}
                  onChange={(e) => setAlertEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="min-h-10 min-w-60 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                <button
                  type="submit"
                  disabled={alertSubmitting}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {alertSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Bell className="h-4 w-4" aria-hidden="true" />
                  )}
                  Notify me when prices drop
                </button>
              </form>
            )}
          </div>
          {alertError && (
            <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
              {alertError}
            </p>
          )}
        </div>
      )}

      {/* Recharts Sequential Savings Waterfall */}
      <div id="waterfall" className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              Sequential monthly savings waterfall
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Each lever is applied strictly to the remaining spend from the prior step — never
              double-counted.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            USD / month · Committed = {report.assumptions.committedCapacityDiscountPct}% assumption
          </span>
        </div>

        <div className="mt-6 h-72 w-full" data-testid="waterfall-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 24, right: 16, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#475569', fontSize: 12 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) =>
                  v >= 1000 ? `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `$${v}`
                }
                tick={{ fill: '#475569', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as ChartRow | undefined;
                  if (!row) return null;
                  return (
                    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-md">
                      <p className="text-xs font-bold text-slate-950">{row.label}</p>
                      <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-emerald-700">
                        {row.isSavingsLever && row.amountUsd > 0 ? '−' : ''}
                        {formatUsdPrecise(row.amountUsd)}/mo
                      </p>
                      <p className="mt-1 max-w-56 text-xs text-slate-600">{row.description}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="amountUsd" radius={[6, 6, 0, 0]} maxBarSize={72} isAnimationActive={false}>
                {chartData.map((entry) => (
                  <Cell key={entry.label} fill={entry.fill} />
                ))}
                <LabelList
                  dataKey="amountUsd"
                  position="top"
                  formatter={formatBarLabel}
                  style={{
                    fill: '#334155',
                    fontSize: 11,
                    fontWeight: 600,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Exact Lever Breakdown Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-5">
          {[
            { label: 'Model downgrade', value: totals.downgradeSavingsUsd },
            { label: 'Smart routing', value: totals.routingSavingsUsd },
            { label: 'Prompt caching', value: totals.cachingSavingsUsd },
            { label: 'Async batching', value: totals.batchSavingsUsd },
            {
              label: `Committed (${report.assumptions.committedCapacityDiscountPct}%)`,
              value: totals.committedCapacitySavingsUsd,
            },
          ].map((item) => (
            <div key={item.label} className="space-y-0.5">
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                {item.value > 0 ? `−${formatUsdPrecise(item.value)}` : '$0.00'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Per-Line Breakdown & Top-3 Model Options */}
      <div id="lines" className="space-y-5">
        <h3 className="text-lg font-bold tracking-tight text-slate-950">
          Per-workload breakdown &amp; top 3 model options
        </h3>

        {lines.map((line) => (
          <article
            key={line.workloadId}
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start">
              <div>
                <h4 className="text-base font-bold text-slate-950">{line.workloadName}</h4>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span>Current: {line.currentModelName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{PROVIDER_MAP[line.currentProvider].shortName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {line.monthlyInputTokensM.toLocaleString('en-US')}M in /{' '}
                    {line.monthlyOutputTokensM.toLocaleString('en-US')}M out per mo
                  </span>
                  {line.routingSplitLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-emerald-800">{line.routingSplitLabel}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="font-mono text-lg font-bold tabular-nums text-emerald-700">
                  Save {formatUsdPrecise(line.waterfall.totalMonthlySavingsUsd)}/mo
                </p>
                <p className="font-mono text-xs tabular-nums text-slate-500">
                  {formatUsdPrecise(line.waterfall.currentMonthlyUsd)} →{' '}
                  {formatUsdPrecise(line.waterfall.optimizedMonthlyUsd)}/mo (
                  {line.waterfall.savingsPct.toFixed(1)}%)
                </p>
              </div>
            </div>

            {/* 1-Sentence Plain-English Reason */}
            <p className="mt-4 text-sm leading-relaxed text-slate-800">{line.reason}</p>

            {/* Line-level 5-step sequential waterfall */}
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs sm:grid-cols-6">
              <div>
                <span className="block text-slate-500">1. Current</span>
                <span className="mt-0.5 block font-mono font-semibold tabular-nums text-slate-900">
                  {formatUsdPrecise(line.waterfall.currentMonthlyUsd)}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">
                  2. {line.strategy === 'routing' ? 'Routing' : 'Downgrade'}
                </span>
                <span className="mt-0.5 block font-mono font-semibold tabular-nums text-emerald-700">
                  {(line.strategy === 'routing'
                    ? line.waterfall.routingSavingsUsd
                    : line.waterfall.downgradeSavingsUsd) > 0
                    ? `−${formatUsdPrecise(
                        line.strategy === 'routing'
                          ? line.waterfall.routingSavingsUsd
                          : line.waterfall.downgradeSavingsUsd,
                      )}`
                    : '$0.00'}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">3. Caching</span>
                <span className="mt-0.5 block font-mono font-semibold tabular-nums text-emerald-700">
                  {line.waterfall.cachingSavingsUsd > 0
                    ? `−${formatUsdPrecise(line.waterfall.cachingSavingsUsd)}`
                    : '$0.00'}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">4. Batch</span>
                <span className="mt-0.5 block font-mono font-semibold tabular-nums text-emerald-700">
                  {line.waterfall.batchSavingsUsd > 0
                    ? `−${formatUsdPrecise(line.waterfall.batchSavingsUsd)}`
                    : '$0.00'}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">5. Committed</span>
                <span className="mt-0.5 block font-mono font-semibold tabular-nums text-emerald-700">
                  {line.waterfall.committedCapacitySavingsUsd > 0
                    ? `−${formatUsdPrecise(line.waterfall.committedCapacitySavingsUsd)}`
                    : '$0.00'}
                </span>
              </div>
              <div>
                <span className="block text-slate-500">Optimized</span>
                <span className="mt-0.5 block font-mono font-bold tabular-nums text-slate-950">
                  {formatUsdPrecise(line.waterfall.optimizedMonthlyUsd)}
                </span>
              </div>
            </div>

            {/* Top 3 Model Comparison Table */}
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2 pr-4">Top 3 Model Options</th>
                    <th className="py-2 pr-4">Quality Tier</th>
                    <th className="py-2 pr-4 text-right">Est. Monthly Cost</th>
                    <th className="py-2 pr-4 text-right">vs. Current</th>
                    <th className="py-2">Explicit Trade-off</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {line.topOptions.map((option) => (
                    <tr key={option.modelId} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-950">
                          {option.displayName}
                          {option.isRecommended && (
                            <span className="ml-1.5 text-xs font-semibold text-emerald-700">
                              · Recommended
                            </span>
                          )}
                          {option.isCurrent && !option.isRecommended && (
                            <span className="ml-1.5 text-xs font-medium text-slate-500">
                              · Current
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {option.providerName} · {option.tier} tier
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium capitalize text-slate-700">
                        {option.taskCapability}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums text-slate-950">
                        {formatUsdPrecise(option.optimizedMonthlyUsd)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs font-semibold tabular-nums">
                        {option.monthlySavingsVsCurrentUsd > 0 ? (
                          <span className="text-emerald-700">
                            −{formatUsdPrecise(option.monthlySavingsVsCurrentUsd)}
                          </span>
                        ) : option.monthlySavingsVsCurrentUsd < 0 ? (
                          <span className="text-rose-700">
                            +{formatUsdPrecise(Math.abs(option.monthlySavingsVsCurrentUsd))}
                          </span>
                        ) : (
                          <span className="text-slate-500">$0.00</span>
                        )}
                      </td>
                      <td className="py-3 text-xs leading-relaxed text-slate-600">
                        {option.tradeoff}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </div>

      {/* Transparent Waterfall Methodology Documentation */}
      <div
        id="methodology"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <h3 className="text-base font-bold text-slate-950">
          Deterministic waterfall methodology (zero double-counting)
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Every figure on this page is calculated deterministically in TypeScript with zero LLM
          calls. Levers apply strictly in sequence to the remaining dollar balance:
        </p>
        <ol className="mt-4 space-y-2 text-sm text-slate-700">
          {report.assumptions.waterfallOrder.map((step) => (
            <li key={step} className="font-normal">
              {step}
            </li>
          ))}
        </ol>
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          Modeling assumptions: Smart routing uses an explicit {report.assumptions.routingHardSharePct}
          % frontier / {report.assumptions.routingEasySharePct}% companion split. Prompt caching
          assumes an {report.assumptions.promptCacheHitRatioPct}% warm cache hit ratio (15% cache
          writes) on the active model&apos;s published cache pricing. Meterline Committed Capacity (
          {report.assumptions.committedCapacityDiscountPct}%) is an illustrative committed-use
          discount assumption.
        </p>
      </div>
    </section>
  );
}
