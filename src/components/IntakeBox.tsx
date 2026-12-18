/**
 * Plain-English AI Intake panel with mandatory editable review step,
 * inferred-field badges, and graceful fallback banner to the manual form.
 * @author developeramjan
 */

import { AlertTriangle, ArrowRight, Check, Loader2, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { OPTIMIZER_CONSTANTS } from '../lib/meta.ts';
import { getModelsByProvider, PROVIDERS } from '../lib/pricing.ts';
import type {
  InferredField,
  InferredFieldKey,
  IntakeExtraction,
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadLine,
} from '../lib/schema.ts';
import { QUALITY_REQUIREMENT_LABELS, TASK_TYPE_LABELS } from '../lib/tiers.ts';

interface IntakeBoxProps {
  onApplyReviewedWorkloads: (workloads: WorkloadLine[]) => void;
}

const SAMPLE_PROMPT =
  'We run a customer support chatbot on GPT-4o handling 120k chats/month with a long shared system prompt (~3,000 input tokens, ~400 output tokens), plus a nightly job tagging 250k support tickets on Claude Sonnet 4 where cheapest accurate model is fine.';

export function IntakeBox({ onApplyReviewedWorkloads }: IntakeBoxProps) {
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [fallbackMessage, setFallbackMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Mandatory review state before applying extracted workloads to the calculator
  const [reviewSummary, setReviewSummary] = useState<string | null>(null);
  const [draftWorkloads, setDraftWorkloads] = useState<WorkloadLine[] | null>(null);
  const [inferredFields, setInferredFields] = useState<InferredField[]>([]);

  const charCount = description.length;
  const maxChars = OPTIMIZER_CONSTANTS.MAX_INTAKE_CHARS;

  function getInferredReason(workloadIndex: number, field: InferredFieldKey): string | null {
    const match = inferredFields.find(
      (item) => item.workloadIndex === workloadIndex && item.field === field,
    );
    return match ? match.reason : null;
  }

  function clearInferredFlag(workloadIndex: number, field: InferredFieldKey): void {
    setInferredFields((prev) =>
      prev.filter((item) => !(item.workloadIndex === workloadIndex && item.field === field)),
    );
  }

  async function handleExtract() {
    setValidationError(null);
    setFallbackMessage(null);

    const trimmed = description.trim();
    if (trimmed.length < 10) {
      setValidationError('Please write at least 10 characters describing your LLM usage.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        extraction?: IntakeExtraction;
        fallbackToManual?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok || !payload.extraction) {
        if (payload.fallbackToManual || response.status >= 429) {
          setFallbackMessage(
            payload.error ||
              'AI intake is currently unavailable. Please enter or adjust your workloads directly in the manual calculator below.',
          );
        } else {
          setValidationError(payload.error || 'Could not parse that description.');
        }
        return;
      }

      setReviewSummary(payload.extraction.summary);
      setDraftWorkloads(payload.extraction.workloads);
      setInferredFields(payload.extraction.inferredFields);
    } catch {
      setFallbackMessage(
        'Network error while reaching AI intake. The manual calculator below works 100% locally without AI.',
      );
    } finally {
      setIsLoading(false);
    }
  }

  function updateDraftField<K extends keyof WorkloadLine>(
    index: number,
    field: K,
    value: WorkloadLine[K],
  ) {
    setDraftWorkloads((prev) => {
      if (!prev) return prev;
      return prev.map((line, idx) => {
        if (idx !== index) return line;
        if (field === 'provider') {
          const nextProvider = value as ProviderId;
          const providerModels = getModelsByProvider(nextProvider);
          return {
            ...line,
            provider: nextProvider,
            modelId: providerModels[0]?.id ?? line.modelId,
          };
        }
        return { ...line, [field]: value };
      });
    });

    if (field !== 'id' && field !== 'name') {
      clearInferredFlag(index, field as InferredFieldKey);
    }
  }

  function handleConfirmReview() {
    if (!draftWorkloads || draftWorkloads.length === 0) return;
    onApplyReviewedWorkloads(draftWorkloads);
    setDraftWorkloads(null);
    setReviewSummary(null);
    setInferredFields([]);
  }

  function handleDiscardReview() {
    setDraftWorkloads(null);
    setReviewSummary(null);
    setInferredFields([]);
  }

  return (
    <section
      id="intake"
      aria-labelledby="intake-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 id="intake-heading" className="text-lg font-bold tracking-tight text-slate-950">
            Describe your stack in plain English
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Optional AI parser extracts your workload lines for review. All cost math below is 100%
            deterministic and works with AI turned off.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDescription(SAMPLE_PROMPT);
            setValidationError(null);
          }}
          className="self-start text-xs font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 transition-colors hover:text-emerald-900 whitespace-nowrap shrink-0 sm:self-auto"
        >
          Fill sample prompt
        </button>
      </div>

      <div className="mt-4">
        <label htmlFor="plain-english-intake" className="sr-only">
          Describe your LLM workloads in plain English
        </label>
        <textarea
          id="plain-english-intake"
          rows={3}
          maxLength={maxChars}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (validationError) setValidationError(null);
          }}
          placeholder='e.g. "We run a support bot on GPT-4o, 40k chats/month with a long system prompt, plus a nightly job tagging 200k tickets"'
          className="w-full rounded-lg border border-slate-300 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />

        <div className="mt-2.5 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {charCount.toLocaleString('en-US')} / {maxChars.toLocaleString('en-US')} chars
          </span>

          <button
            type="button"
            onClick={handleExtract}
            disabled={isLoading || description.trim().length === 0}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Extracting workloads…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Extract for review
              </>
            )}
          </button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {fallbackMessage && (
        <div
          role="status"
          className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Switched to manual calculator mode</p>
              <p className="mt-0.5 text-amber-900">{fallbackMessage}</p>
            </div>
          </div>
          <a
            href="#workloads"
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-950 underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Edit manually
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      )}

      {/* Mandatory Review Step before applying AI-extracted workloads */}
      {draftWorkloads && (
        <div
          data-testid="intake-review-panel"
          className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50/40 p-5"
        >
          <div className="flex flex-col justify-between gap-3 border-b border-emerald-200/80 pb-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Review extracted workloads before calculating
              </h3>
              {reviewSummary && <p className="mt-0.5 text-sm text-slate-700">{reviewSummary}</p>}
              <p className="mt-1 text-xs text-slate-600">
                Fields marked{' '}
                <span className="inline-block rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-900">
                  Inferred
                </span>{' '}
                were estimated by the parser — edit any value before confirming.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDiscardReview}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Discard
              </button>
              <button
                type="button"
                onClick={handleConfirmReview}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Confirm &amp; Calculate
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-5">
            {draftWorkloads.map((line, index) => {
              const providerModels = getModelsByProvider(line.provider);
              const inferredForLine = inferredFields.filter((f) => f.workloadIndex === index);

              const renderInferredTag = (field: InferredFieldKey) => {
                const reason = getInferredReason(index, field);
                if (!reason) return null;
                return (
                  <span
                    title={reason}
                    className="ml-1.5 inline-block rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900"
                  >
                    Inferred
                  </span>
                );
              };

              return (
                <div
                  key={`${line.id}-${index}`}
                  className="rounded-lg border border-slate-200 bg-white p-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label
                        htmlFor={`review-name-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Workload name
                      </label>
                      <input
                        id={`review-name-${index}`}
                        type="text"
                        value={line.name}
                        onChange={(e) => updateDraftField(index, 'name', e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`review-provider-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Provider
                        {renderInferredTag('provider')}
                      </label>
                      <select
                        id={`review-provider-${index}`}
                        value={line.provider}
                        onChange={(e) =>
                          updateDraftField(index, 'provider', e.target.value as ProviderId)
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                      >
                        {PROVIDERS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`review-model-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Model
                        {renderInferredTag('modelId')}
                      </label>
                      <select
                        id={`review-model-${index}`}
                        value={line.modelId}
                        onChange={(e) => updateDraftField(index, 'modelId', e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                      >
                        {providerModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`review-task-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Task type
                        {renderInferredTag('taskType')}
                      </label>
                      <select
                        id={`review-task-${index}`}
                        value={line.taskType}
                        onChange={(e) =>
                          updateDraftField(index, 'taskType', e.target.value as TaskType)
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                      >
                        {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map((t) => (
                          <option key={t} value={t}>
                            {TASK_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`review-reqs-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Requests / month
                        {renderInferredTag('requestsPerMonth')}
                      </label>
                      <input
                        id={`review-reqs-${index}`}
                        type="number"
                        min={1}
                        value={line.requestsPerMonth}
                        onChange={(e) =>
                          updateDraftField(
                            index,
                            'requestsPerMonth',
                            Math.max(1, Number(e.target.value) || 1),
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`review-in-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Avg input tokens
                        {renderInferredTag('avgInputTokens')}
                      </label>
                      <input
                        id={`review-in-${index}`}
                        type="number"
                        min={1}
                        value={line.avgInputTokens}
                        onChange={(e) =>
                          updateDraftField(
                            index,
                            'avgInputTokens',
                            Math.max(1, Number(e.target.value) || 1),
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`review-out-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Avg output tokens
                        {renderInferredTag('avgOutputTokens')}
                      </label>
                      <input
                        id={`review-out-${index}`}
                        type="number"
                        min={1}
                        value={line.avgOutputTokens}
                        onChange={(e) =>
                          updateDraftField(
                            index,
                            'avgOutputTokens',
                            Math.max(1, Number(e.target.value) || 1),
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`review-quality-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Quality bar
                        {renderInferredTag('qualityRequirement')}
                      </label>
                      <select
                        id={`review-quality-${index}`}
                        value={line.qualityRequirement}
                        onChange={(e) =>
                          updateDraftField(
                            index,
                            'qualityRequirement',
                            e.target.value as QualityRequirement,
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                      >
                        {(Object.keys(QUALITY_REQUIREMENT_LABELS) as QualityRequirement[]).map(
                          (q) => (
                            <option key={q} value={q}>
                              {QUALITY_REQUIREMENT_LABELS[q].label}
                            </option>
                          ),
                        )}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`review-prefix-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Repeated prefix %
                        {renderInferredTag('repeatedPrefixPct')}
                      </label>
                      <input
                        id={`review-prefix-${index}`}
                        type="number"
                        min={0}
                        max={95}
                        value={line.repeatedPrefixPct}
                        onChange={(e) =>
                          updateDraftField(
                            index,
                            'repeatedPrefixPct',
                            Math.min(95, Math.max(0, Number(e.target.value) || 0)),
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`review-batch-${index}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Batchable % (24h)
                        {renderInferredTag('batchablePct')}
                      </label>
                      <input
                        id={`review-batch-${index}`}
                        type="number"
                        min={0}
                        max={100}
                        value={line.batchablePct}
                        onChange={(e) =>
                          updateDraftField(
                            index,
                            'batchablePct',
                            Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                          )
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                      />
                    </div>
                  </div>

                  {inferredForLine.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                      <span className="font-semibold text-amber-900">Parser notes: </span>
                      {inferredForLine.map((note, noteIdx) => (
                        <span key={`${note.field}-${noteIdx}`}>
                          {noteIdx > 0 ? ' · ' : ''}
                          <span className="font-medium text-slate-800">{note.field}</span>:{' '}
                          {note.reason}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
