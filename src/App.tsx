/**
 * Root application shell for Burnline by Meterline.
 * Routes "/" (interactive calculator) and "/r/:id" (sanitized public report),
 * persists workload form state in localStorage, and runs 100% deterministic cost math.
 * @author developeramjan
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { IntakeBox } from './components/IntakeBox.tsx';
import { LeadCaptureModal } from './components/LeadCaptureModal.tsx';
import { ResultsDashboard } from './components/ResultsDashboard.tsx';
import { WorkloadForm } from './components/WorkloadForm.tsx';
import { optimizeWorkloads } from './lib/cost-engine.ts';
import { COMPANY_NAME, OPTIMIZER_CONSTANTS } from './lib/meta.ts';
import { isValidModelForProvider, PRESET_WORKLOADS } from './lib/pricing.ts';
import { WorkloadLineSchema, type LeadIntent, type WorkloadLine } from './lib/schema.ts';
import { PublicReportPage } from './pages/PublicReportPage.tsx';

const STORAGE_KEY = 'burnline_workloads_v1';

function extractReportShortId(pathname: string): string | null {
  const match = pathname.match(/^\/r\/([A-Za-z0-9_-]{6,24})\/?$/);
  return match?.[1] ?? null;
}

function loadInitialWorkloads(): { workloads: WorkloadLine[]; presetId: string | null } {
  const defaultPreset = PRESET_WORKLOADS[0]!;
  if (typeof window === 'undefined') {
    return { workloads: defaultPreset.workloads.map((w) => ({ ...w })), presetId: defaultPreset.id };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const validLines: WorkloadLine[] = [];
        for (const item of parsed) {
          const check = WorkloadLineSchema.safeParse(item);
          if (check.success && isValidModelForProvider(check.data.provider, check.data.modelId)) {
            validLines.push(check.data);
          }
        }
        if (validLines.length > 0) {
          return { workloads: validLines, presetId: null };
        }
      }
    }
  } catch {
    // Ignore corrupt or blocked storage and fall back to default preset
  }

  return { workloads: defaultPreset.workloads.map((w) => ({ ...w })), presetId: defaultPreset.id };
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  const initial = useMemo(() => loadInitialWorkloads(), []);
  const [workloads, setWorkloads] = useState<WorkloadLine[]>(initial.workloads);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.presetId);
  const [bookingUrl, setBookingUrl] = useState<string>(OPTIMIZER_CONSTANTS.DEFAULT_BOOKING_URL);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalIntent, setShareModalIntent] = useState<LeadIntent>('report_email');
  const [lastSavedShortId, setLastSavedShortId] = useState<string | null>(null);

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load optional public booking URL from /api/health
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { bookingUrl?: string }) => {
        if (data.bookingUrl) setBookingUrl(data.bookingUrl);
      })
      .catch(() => {
        // Keep default booking URL silently
      });
  }, []);

  // Persist workloads across reloads in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workloads));
    } catch {
      // Storage quota or private browsing
    }
  }, [workloads]);

  const navigate = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const reportShortId = extractReportShortId(pathname);

  // Instant 100% deterministic calculation
  const reportResult = useMemo(() => {
    try {
      return optimizeWorkloads(workloads);
    } catch {
      return null;
    }
  }, [workloads]);

  const handleSelectPreset = useCallback((presetId: string) => {
    const found = PRESET_WORKLOADS.find((p) => p.id === presetId);
    if (!found) return;
    setWorkloads(found.workloads.map((w) => ({ ...w })));
    setActivePresetId(found.id);
    setLastSavedShortId(null);
  }, []);

  const handleWorkloadsChange = useCallback((next: WorkloadLine[]) => {
    setWorkloads(next);
    setActivePresetId(null);
    setLastSavedShortId(null);
  }, []);

  const handleApplyReviewedWorkloads = useCallback((extracted: WorkloadLine[]) => {
    setWorkloads(extracted.map((w) => ({ ...w })));
    setActivePresetId(null);
    setLastSavedShortId(null);
    const el = document.getElementById('results');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleOpenShareModal = useCallback((intent: LeadIntent) => {
    setShareModalIntent(intent);
    setShareModalOpen(true);
  }, []);

  const handleReportCreated = useCallback((shortId: string) => {
    setLastSavedShortId(shortId);
  }, []);

  const handleCloneFromPublicReport = useCallback(
    (clonedWorkloads: WorkloadLine[]) => {
      setWorkloads(clonedWorkloads.map((w) => ({ ...w })));
      setActivePresetId(null);
      setLastSavedShortId(null);
      navigate('/');
    },
    [navigate],
  );

  if (reportShortId) {
    return (
      <PublicReportPage
        shortId={reportShortId}
        bookingUrl={bookingUrl}
        onNavigateHome={() => navigate('/')}
        onCloneToCalculator={handleCloneFromPublicReport}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        mode="calculator"
        primaryActionLabel="Save & share report"
        primaryActionDisabled={!reportResult}
        onPrimaryAction={() => handleOpenShareModal('report_email')}
        onNavigateHome={() => navigate('/')}
      />

      <main className="mx-auto max-w-6xl space-y-10 px-4 pt-10 sm:px-6 lg:px-8">
        {/* Focused Editorial Hero */}
        <section className="max-w-3xl">
          <p className="text-xs font-semibold text-emerald-700">
            Free · No login required · Built for {COMPANY_NAME}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 [text-wrap:balance] sm:text-5xl sm:leading-[1.1]">
            Cut your monthly LLM API bill without guessing
          </h1>
          <p className="mt-3.5 text-base leading-relaxed text-slate-600">
            Model your real token volumes across 7 providers and 22 models. Get an auditable,
            zero-double-counting savings waterfall covering downgrades, 60/40 smart routing, prompt
            caching, async batching, and committed capacity.
          </p>
        </section>

        {/* Plain-English AI Intake (with Mandatory Review Step & Graceful Fallback) */}
        <IntakeBox onApplyReviewedWorkloads={handleApplyReviewedWorkloads} />

        {/* Multi-Line Manual Workload Editor */}
        <WorkloadForm
          workloads={workloads}
          activePresetId={activePresetId}
          onChangeWorkloads={handleWorkloadsChange}
          onSelectPreset={handleSelectPreset}
        />

        {/* Deterministic Results Dashboard */}
        {reportResult && (
          <ResultsDashboard
            report={reportResult}
            reportShortId={lastSavedShortId}
            bookingUrl={bookingUrl}
            onOpenShareModal={handleOpenShareModal}
          />
        )}
      </main>

      <Footer />

      <LeadCaptureModal
        open={shareModalOpen}
        intent={shareModalIntent}
        workloads={workloads}
        bookingUrl={bookingUrl}
        onClose={() => setShareModalOpen(false)}
        onReportCreated={handleReportCreated}
        onOpenPublicReport={(shortId) => navigate(`/r/${shortId}`)}
      />
    </div>
  );
}
