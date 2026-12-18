/**
 * Strict 3-zone top navigation bar for Burnline by Meterline.
 * @author developeramjan
 */

import { PRODUCT_NAME } from '../lib/meta.ts';

interface HeaderProps {
  mode: 'calculator' | 'public_report';
  onPrimaryAction: () => void;
  primaryActionLabel: string;
  primaryActionDisabled?: boolean;
  onNavigateHome: () => void;
}

export function Header({
  mode,
  onPrimaryAction,
  primaryActionLabel,
  primaryActionDisabled = false,
  onNavigateHome,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            if (mode === 'public_report') {
              e.preventDefault();
              onNavigateHome();
            }
          }}
          className="font-display text-lg font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          {PRODUCT_NAME}
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {mode === 'calculator' ? (
            <>
              <a
                href="#intake"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                AI Intake
              </a>
              <a
                href="#workloads"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Workloads
              </a>
              <a
                href="#results"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Savings Breakdown
              </a>
              <a
                href="#methodology"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Methodology
              </a>
            </>
          ) : (
            <>
              <a
                href="#summary"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Summary
              </a>
              <a
                href="#waterfall"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Waterfall
              </a>
              <a
                href="#lines"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Workloads
              </a>
              <a
                href="#share-card"
                className="transition-colors hover:text-slate-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Social Card
              </a>
            </>
          )}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={primaryActionDisabled}
            className="min-h-10 rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {primaryActionLabel}
          </button>
        </div>
      </div>
    </header>
  );
}
