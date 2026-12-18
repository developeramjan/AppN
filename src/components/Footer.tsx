/**
 * Clean, subtle global footer rendered across all pages including /r/[id].
 * Displays required developeramjan attribution and Meterline ownership cleanly.
 * @author developeramjan
 */

import {
  COMPANY_NAME,
  DEVELOPER_GITHUB_URL,
  DEVELOPER_NAME,
  PRODUCT_FULL_TITLE,
} from '../lib/meta.ts';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-slate-600 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-900">{PRODUCT_FULL_TITLE}</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>100% deterministic cost math across 7 LLM providers</span>
        </div>

        <p className="text-sm text-slate-500">
          Crafted by{' '}
          <a
            href={DEVELOPER_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-slate-800 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-emerald-700 hover:decoration-emerald-600"
          >
            {DEVELOPER_NAME}
          </a>{' '}
          • Built for <span className="font-medium text-slate-800">{COMPANY_NAME}</span>
        </p>
      </div>
    </footer>
  );
}
