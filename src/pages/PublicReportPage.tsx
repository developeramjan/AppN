/**
 * Public shareable report page (/r/[id]).
 * Displays strictly sanitized workload & savings data (zero email or company PII),
 * dynamic Open Graph card preview (/api/og/[id]), and required developeramjan footer.
 * @author developeramjan
 */

import { ArrowLeft, Check, Copy, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Footer } from '../components/Footer.tsx';
import { Header } from '../components/Header.tsx';
import { ResultsDashboard } from '../components/ResultsDashboard.tsx';
import type { PublicReportRecord } from '../lib/db.ts';
import type { WorkloadLine } from '../lib/schema.ts';

interface PublicReportPageProps {
  shortId: string;
  bookingUrl: string;
  onNavigateHome: () => void;
  onCloneToCalculator: (workloads: WorkloadLine[]) => void;
}

export function PublicReportPage({
  shortId,
  bookingUrl,
  onNavigateHome,
  onCloneToCalculator,
}: PublicReportPageProps) {
  const [report, setReport] = useState<PublicReportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function fetchReport() {
      try {
        const res = await fetch(`/api/reports/${encodeURIComponent(shortId)}`);
        const data = (await res.json()) as {
          ok?: boolean;
          report?: PublicReportRecord;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.ok || !data.report) {
          setError(data.error || 'This public report could not be found.');
          return;
        }
        setReport(data.report);
      } catch {
        if (!cancelled) {
          setError('Unable to load this report right now. Please try again.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchReport();
    return () => {
      cancelled = true;
    };
  }, [shortId]);

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard API failure
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        mode="public_report"
        primaryActionLabel="New calculation"
        onPrimaryAction={onNavigateHome}
        onNavigateHome={onNavigateHome}
      />

      <main className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 lg:px-8">
        {loading && (
          <div className="space-y-6" aria-busy="true">
            <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-200" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
              <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
              <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
            </div>
            <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
          </div>
        )}

        {!loading && error && (
          <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
            <h1 className="text-xl font-bold text-slate-950">Report not found</h1>
            <p className="mt-2 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to calculator
            </button>
          </div>
        )}

        {!loading && report && (
          <div className="space-y-10">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>Public sanitized report</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">#{report.shortId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Email &amp; company stripped</span>
                </div>
                <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">
                  LLM Cost Optimization Report
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      Copied link
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy public link
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onCloneToCalculator(report.workloads)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  Clone &amp; edit workloads
                </button>
              </div>
            </div>

            <ResultsDashboard
              report={report.results}
              readOnly
              reportShortId={report.shortId}
              bookingUrl={bookingUrl}
            />

            {/* Dynamic Open Graph Social Share Card Preview */}
            <section
              id="share-card"
              aria-labelledby="share-card-heading"
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 id="share-card-heading" className="text-base font-bold text-slate-950">
                    Dynamic Open Graph social card
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Automatically attached as <span className="font-mono">og:image</span> and
                    Twitter <span className="font-mono">summary_large_image</span> when sharing this
                    URL.
                  </p>
                </div>
                <a
                  href={`/api/og/${report.shortId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-emerald-700 underline underline-offset-4 hover:text-emerald-900 whitespace-nowrap"
                >
                  Open full-size card
                </a>
              </div>

              <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                <img
                  src={`/api/og/${report.shortId}`}
                  alt={`Burnline by Meterline savings card showing ${Math.round(report.results.totals.totalAnnualSavingsUsd).toLocaleString('en-US')} dollars annual savings`}
                  referrerPolicy="no-referrer"
                  className="block w-full h-auto"
                />
              </div>
            </section>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
