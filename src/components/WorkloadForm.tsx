/**
 * Multi-line LLM workload editor supporting 7 providers, 22 models,
 * realistic presets, and full localStorage persistence.
 * @author developeramjan
 */

import { Plus, Trash2 } from 'lucide-react';
import {
  getModelById,
  getModelsByProvider,
  PRESET_WORKLOADS,
  PROVIDERS,
} from '../lib/pricing.ts';
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadLine,
} from '../lib/schema.ts';
import { QUALITY_REQUIREMENT_LABELS, TASK_TYPE_LABELS } from '../lib/tiers.ts';

interface WorkloadFormProps {
  workloads: WorkloadLine[];
  activePresetId: string | null;
  onChangeWorkloads: (next: WorkloadLine[]) => void;
  onSelectPreset: (presetId: string) => void;
}

const QUALITY_OPTIONS: readonly QualityRequirement[] = ['frontier', 'good_enough', 'cheapest'];
const TASK_OPTIONS: readonly TaskType[] = [
  'chat',
  'classification',
  'summarisation',
  'code',
  'rag',
  'agentic',
];

export function WorkloadForm({
  workloads,
  activePresetId,
  onChangeWorkloads,
  onSelectPreset,
}: WorkloadFormProps) {
  function handleFieldChange<K extends keyof WorkloadLine>(
    id: string,
    field: K,
    value: WorkloadLine[K],
  ) {
    onChangeWorkloads(
      workloads.map((line) => {
        if (line.id !== id) return line;
        if (field === 'provider') {
          const nextProvider = value as ProviderId;
          const models = getModelsByProvider(nextProvider);
          return {
            ...line,
            provider: nextProvider,
            modelId: models[0]?.id ?? line.modelId,
          };
        }
        return { ...line, [field]: value };
      }),
    );
  }

  function handleAddWorkload() {
    if (workloads.length >= 12) return;
    const nextNumber = workloads.length + 1;
    const newLine: WorkloadLine = {
      id: `workload-${Date.now()}-${nextNumber}`,
      name: `Workload #${nextNumber}`,
      provider: 'openai',
      modelId: 'gpt-4.1',
      requestsPerMonth: 50_000,
      avgInputTokens: 1500,
      avgOutputTokens: 350,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixPct: 30,
      batchablePct: 0,
    };
    onChangeWorkloads([...workloads, newLine]);
  }

  function handleRemoveWorkload(id: string) {
    if (workloads.length <= 1) return;
    onChangeWorkloads(workloads.filter((line) => line.id !== id));
  }

  return (
    <section id="workloads" aria-labelledby="workloads-heading" className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 id="workloads-heading" className="text-xl font-bold tracking-tight text-slate-950">
            Workload lines
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Configure each production workload line. Changes recalculate instantly and save to your
            browser automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddWorkload}
          disabled={workloads.length >= 12}
          className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add workload line
        </button>
      </div>

      {/* Preset selector bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold text-slate-500">Quick presets:</span>
        {PRESET_WORKLOADS.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isActive
                  ? 'border-slate-950 bg-slate-950 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Workload cards (flat single-elevation hairline surfaces) */}
      <div className="space-y-4">
        {workloads.map((line, index) => {
          const providerModels = getModelsByProvider(line.provider);
          const selectedModel = getModelById(line.modelId) ?? providerModels[0];

          return (
            <article
              key={line.id}
              data-testid="workload-line-card"
              className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-slate-400">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1 max-w-md">
                    <label htmlFor={`wl-name-${line.id}`} className="sr-only">
                      Workload line name
                    </label>
                    <input
                      id={`wl-name-${line.id}`}
                      type="text"
                      value={line.name}
                      onChange={(e) => handleFieldChange(line.id, 'name', e.target.value)}
                      placeholder="e.g. Customer Support Chatbot"
                      className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 font-display text-base font-bold text-slate-950 transition-colors hover:border-slate-200 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {selectedModel && (
                    <div className="hidden text-xs text-slate-500 sm:flex sm:items-center sm:gap-2">
                      <span className="font-mono tabular-nums">
                        ${selectedModel.inputPer1M}/1M in
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        ${selectedModel.outputPer1M}/1M out
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {selectedModel.batchDiscountPct > 0
                          ? `${selectedModel.batchDiscountPct}% batch`
                          : 'No batch tier'}
                      </span>
                    </div>
                  )}

                  {workloads.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveWorkload(line.id)}
                      aria-label={`Remove '${line.name}'`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-rose-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Row 1: Provider, Model, Task Type */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor={`wl-provider-${line.id}`}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Provider
                  </label>
                  <select
                    id={`wl-provider-${line.id}`}
                    value={line.provider}
                    onChange={(e) =>
                      handleFieldChange(line.id, 'provider', e.target.value as ProviderId)
                    }
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  >
                    {PROVIDERS.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`wl-model-${line.id}`}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Current model
                  </label>
                  <select
                    id={`wl-model-${line.id}`}
                    value={line.modelId}
                    onChange={(e) => handleFieldChange(line.id, 'modelId', e.target.value)}
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  >
                    {providerModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.displayName} ({model.tier})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`wl-task-${line.id}`}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Task type
                  </label>
                  <select
                    id={`wl-task-${line.id}`}
                    value={line.taskType}
                    onChange={(e) =>
                      handleFieldChange(line.id, 'taskType', e.target.value as TaskType)
                    }
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  >
                    {TASK_OPTIONS.map((task) => (
                      <option key={task} value={task}>
                        {TASK_TYPE_LABELS[task]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Volume & Token Counts */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor={`wl-requests-${line.id}`}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Requests per month
                  </label>
                  <input
                    id={`wl-requests-${line.id}`}
                    type="number"
                    min={1}
                    max={1_000_000_000}
                    step={1000}
                    value={line.requestsPerMonth}
                    onChange={(e) =>
                      handleFieldChange(
                        line.id,
                        'requestsPerMonth',
                        Math.min(1_000_000_000, Math.max(1, Math.round(Number(e.target.value) || 1))),
                      )
                    }
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`wl-input-${line.id}`}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Avg input tokens / request
                  </label>
                  <input
                    id={`wl-input-${line.id}`}
                    type="number"
                    min={1}
                    max={2_000_000}
                    step={100}
                    value={line.avgInputTokens}
                    onChange={(e) =>
                      handleFieldChange(
                        line.id,
                        'avgInputTokens',
                        Math.min(2_000_000, Math.max(1, Math.round(Number(e.target.value) || 1))),
                      )
                    }
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`wl-output-${line.id}`}
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Avg output tokens / request
                  </label>
                  <input
                    id={`wl-output-${line.id}`}
                    type="number"
                    min={1}
                    max={200_000}
                    step={50}
                    value={line.avgOutputTokens}
                    onChange={(e) =>
                      handleFieldChange(
                        line.id,
                        'avgOutputTokens',
                        Math.min(200_000, Math.max(1, Math.round(Number(e.target.value) || 1))),
                      )
                    }
                    className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              {/* Row 3: Quality Requirement + Caching/Batching sliders */}
              <div className="mt-5 grid grid-cols-1 gap-5 border-t border-slate-100 pt-4 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <span className="block text-xs font-semibold text-slate-700">
                    Quality requirement
                  </span>
                  <div
                    role="group"
                    aria-label={`Quality requirement for ${line.name}`}
                    className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
                  >
                    {QUALITY_OPTIONS.map((q) => {
                      const active = line.qualityRequirement === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleFieldChange(line.id, 'qualityRequirement', q)}
                          aria-pressed={active}
                          className={`min-h-9 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                            active
                              ? 'bg-white text-slate-950 shadow-xs'
                              : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          {QUALITY_REQUIREMENT_LABELS[q].label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {QUALITY_REQUIREMENT_LABELS[line.qualityRequirement].helper}
                  </p>
                </div>

                <div className="lg:col-span-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`wl-prefix-${line.id}`}
                      className="text-xs font-semibold text-slate-700"
                    >
                      Repeated input prefix
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {line.repeatedPrefixPct}%
                    </span>
                  </div>
                  <input
                    id={`wl-prefix-${line.id}`}
                    type="range"
                    min={0}
                    max={95}
                    step={5}
                    value={line.repeatedPrefixPct}
                    onChange={(e) =>
                      handleFieldChange(line.id, 'repeatedPrefixPct', Number(e.target.value))
                    }
                    className="mt-2.5 w-full accent-emerald-700"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Shared system prompt / RAG context eligible for caching
                  </p>
                </div>

                <div className="lg:col-span-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`wl-batch-${line.id}`}
                      className="text-xs font-semibold text-slate-700"
                    >
                      Batchable traffic (24h)
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {line.batchablePct}%
                    </span>
                  </div>
                  <input
                    id={`wl-batch-${line.id}`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={line.batchablePct}
                    onChange={(e) =>
                      handleFieldChange(line.id, 'batchablePct', Number(e.target.value))
                    }
                    className="mt-2.5 w-full accent-emerald-700"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Async jobs that can wait up to 24h for batch rates
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
