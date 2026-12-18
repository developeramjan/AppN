/**
 * Post-results Save, Share & Lead Capture modal.
 * Only shown AFTER results are displayed and triggered by explicit user action.
 * Saves sanitized report (/r/[id]) and optionally emails the link via Resend.
 * @author developeramjan
 */

import { Check, Copy, ExternalLink, Loader2, Mail, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { COMPANY_NAME, OPTIMIZER_CONSTANTS } from '../lib/meta.ts';
import type { LeadIntent, SpendBand, WorkloadLine } from '../lib/schema.ts';

interface LeadCaptureModalProps {
  open: boolean;
  intent: LeadIntent;
  workloads: WorkloadLine[];
  bookingUrl?: string;
  onClose: () => void;
  onReportCreated: (shortId: string, shareUrl: string) => void;
  onOpenPublicReport: (shortId: string) => void;
}

const SPEND_BANDS: Array<{ value: SpendBand; label: string }> = [
  { value: 'under_1k', label: 'Under $1,000 / mo' },
  { value: '1k_to_5k', label: '$1,000 – $5,000 / mo' },
  { value: '5k_to_25k', label: '$5,000 – $25,000 / mo' },
  { value: '25k_to_100k', label: '$25,000 – $100,000 / mo' },
  { value: 'over_100k', label: 'Over $100,000 / mo' },
];

export function LeadCaptureModal({
  open,
  intent,
  workloads,
  bookingUrl = OPTIMIZER_CONSTANTS.DEFAULT_BOOKING_URL,
  onClose,
  onReportCreated,
  onOpenPublicReport,
}: LeadCaptureModalProps) {
  const [creatingReport, setCreatingReport] = useState(false);
  const [shortId, setShortId] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('');
  const [monthlySpendBand, setMonthlySpendBand] = useState<SpendBand | ''>('');
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadSuccessMsg, setLeadSuccessMsg] = useState<string | null>(null);
  const [leadError, setLeadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setCreatingReport(true);
    setReportError(null);
    setLeadSuccessMsg(null);
    setLeadError(null);
    setShortId(null);
    setShareUrl(null);

    async function persistReport() {
      try {
        const res = await fetch('/api/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workloads }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          shortId?: string;
          shareUrl?: string;
          error?: string;
        };

        if (cancelled) return;
        if (!res.ok || !data.ok || !data.shortId || !data.shareUrl) {
          setReportError(data.error || 'Could not generate a public share link right now.');
          return;
        }
        setShortId(data.shortId);
        setShareUrl(data.shareUrl);
        onReportCreated(data.shortId, data.shareUrl);
      } catch {
        if (!cancelled) {
          setReportError('Network error while saving report.');
        }
      } finally {
        if (!cancelled) {
          setCreatingReport(false);
        }
      }
    }

    void persistReport();
    return () => {
      cancelled = true;
    };
  }, [open, workloads, onReportCreated]);

  if (!open) return null;

  async function handleCopyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: ignore clipboard denial in headless/iframe contexts
    }
  }

  async function handleLeadSubmit(e: FormEvent) {
    e.preventDefault();
    setLeadError(null);
    setLeadSuccessMsg(null);

    if (!email.trim()) {
      setLeadError('Please enter your work email address.');
      return;
    }

    setSubmittingLead(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          companyName: companyName.trim() || undefined,
          role: role.trim() || undefined,
          monthlySpendBand: monthlySpendBand || undefined,
          reportId: shortId || undefined,
          intent,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setLeadError(data.error || 'Could not submit right now.');
        return;
      }
      setLeadSuccessMsg(data.message || 'Saved! Your report details have been recorded.');
    } catch {
      setLeadError('Network error while submitting. Please try again.');
    } finally {
      setSubmittingLead(false);
    }
  }

  const isBooking = intent === 'book_call';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="share-modal-title" className="text-lg font-bold text-slate-950">
              {isBooking
                ? `Book a committed-capacity review with ${COMPANY_NAME}`
                : 'Save & share your optimization report'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Your public report link strips email and company name completely by design.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save and share dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Shareable Public Report URL Block */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold text-slate-700">Shareable public link (no PII)</p>
          {creatingReport && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-700" aria-hidden="true" />
              Saving deterministic snapshot…
            </div>
          )}

          {reportError && (
            <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
              {reportError}
            </p>
          )}

          {shareUrl && shortId && (
            <div className="mt-2 space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Public report share URL"
                  value={shareUrl}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPublicReport(shortId);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 underline underline-offset-4 hover:text-emerald-900"
                >
                  Open public report page
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <a
                  href={`/api/og/${shortId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-600 underline underline-offset-4 hover:text-slate-900"
                >
                  Preview OG share card
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Optional Email / Lead Capture Form */}
        <form onSubmit={handleLeadSubmit} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="lead-email" className="block text-xs font-semibold text-slate-700">
              Work email <span className="text-rose-600">*</span>
            </label>
            <input
              id="lead-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@company.com"
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lead-company" className="block text-xs font-semibold text-slate-700">
                Company (optional)
              </label>
              <input
                id="lead-company"
                type="text"
                maxLength={120}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Labs"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label htmlFor="lead-role" className="block text-xs font-semibold text-slate-700">
                Role (optional)
              </label>
              <input
                id="lead-role"
                type="text"
                maxLength={100}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="CTO / Staff Engineer"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lead-spend-band" className="block text-xs font-semibold text-slate-700">
              Total monthly LLM spend band (optional)
            </label>
            <select
              id="lead-spend-band"
              value={monthlySpendBand}
              onChange={(e) => setMonthlySpendBand(e.target.value as SpendBand | '')}
              className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="">Prefer not to say</option>
              {SPEND_BANDS.map((band) => (
                <option key={band.value} value={band.value}>
                  {band.label}
                </option>
              ))}
            </select>
          </div>

          {leadError && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {leadError}
            </p>
          )}

          {leadSuccessMsg && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
            >
              {leadSuccessMsg}
              {isBooking && (
                <div className="mt-2">
                  <a
                    href={bookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-950 underline underline-offset-4"
                  >
                    Open {COMPANY_NAME} calendar
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Done
            </button>
            <button
              type="submit"
              disabled={submittingLead}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {submittingLead ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Mail className="h-4 w-4" aria-hidden="true" />
              )}
              {isBooking ? 'Request Meterline Call & Email Link' : 'Email My Report Link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
