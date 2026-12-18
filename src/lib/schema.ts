/**
 * Strict Zod runtime validation schemas for workloads, AI intake, reports, and leads.
 * @author developeramjan
 */

import { z } from 'zod';
import { OPTIMIZER_CONSTANTS } from './meta.ts';

export const ProviderIdSchema = z.enum([
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'groq',
  'together',
]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const TaskTypeSchema = z.enum([
  'chat',
  'classification',
  'summarisation',
  'code',
  'rag',
  'agentic',
]);
export type TaskType = z.infer<typeof TaskTypeSchema>;

export const QualityRequirementSchema = z.enum([
  'frontier',
  'good_enough',
  'cheapest',
]);
export type QualityRequirement = z.infer<typeof QualityRequirementSchema>;

export const SpendBandSchema = z.enum([
  'under_1k',
  '1k_to_5k',
  '5k_to_25k',
  '25k_to_100k',
  'over_100k',
]);
export type SpendBand = z.infer<typeof SpendBandSchema>;

export const LeadIntentSchema = z.enum([
  'report_email',
  'book_call',
  'price_drop_alert',
]);
export type LeadIntent = z.infer<typeof LeadIntentSchema>;

export const CtaVariantSchema = z.enum([
  'book_call',
  'save_and_share',
  'price_drop_alert',
]);
export type CtaVariant = z.infer<typeof CtaVariantSchema>;

/**
 * Single workload line entered manually or extracted from plain-English intake.
 */
export const WorkloadLineSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1, 'Workload name is required').max(120),
  provider: ProviderIdSchema,
  modelId: z.string().trim().min(1, 'Model selection is required').max(80),
  requestsPerMonth: z
    .number()
    .finite()
    .int('Requests per month must be a whole number')
    .min(1, 'Requests per month must be at least 1')
    .max(1_000_000_000, 'Requests per month exceeds supported cap (1B)'),
  avgInputTokens: z
    .number()
    .finite()
    .int('Average input tokens must be a whole number')
    .min(1, 'Average input tokens must be at least 1')
    .max(2_000_000, 'Average input tokens exceeds 2M limit'),
  avgOutputTokens: z
    .number()
    .finite()
    .int('Average output tokens must be a whole number')
    .min(1, 'Average output tokens must be at least 1')
    .max(200_000, 'Average output tokens exceeds 200k limit'),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  repeatedPrefixPct: z
    .number()
    .finite()
    .min(0, 'Repeated prefix % cannot be negative')
    .max(95, 'Repeated prefix % cannot exceed 95%'),
  batchablePct: z
    .number()
    .finite()
    .min(0, 'Batchable % cannot be negative')
    .max(100, 'Batchable % cannot exceed 100%'),
});
export type WorkloadLine = z.infer<typeof WorkloadLineSchema>;

/**
 * Request body for POST /api/intake (plain-English description).
 */
export const IntakeRequestSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, 'Please describe your workload in at least 10 characters.')
    .max(
      OPTIMIZER_CONSTANTS.MAX_INTAKE_CHARS,
      `Description must be ${OPTIMIZER_CONSTANTS.MAX_INTAKE_CHARS} characters or fewer.`,
    ),
});
export type IntakeRequest = z.infer<typeof IntakeRequestSchema>;

export const InferredFieldKeySchema = z.enum([
  'provider',
  'modelId',
  'requestsPerMonth',
  'avgInputTokens',
  'avgOutputTokens',
  'taskType',
  'qualityRequirement',
  'repeatedPrefixPct',
  'batchablePct',
]);
export type InferredFieldKey = z.infer<typeof InferredFieldKeySchema>;

export const InferredFieldSchema = z.object({
  workloadIndex: z.number().int().min(0).max(9),
  field: InferredFieldKeySchema,
  reason: z.string().trim().min(1).max(200),
});
export type InferredField = z.infer<typeof InferredFieldSchema>;

/**
 * Strict schema validated against the LLM's structured JSON output.
 * Any malformed or out-of-range LLM payload fails validation and triggers manual fallback.
 */
export const IntakeExtractionSchema = z.object({
  workloads: z.array(WorkloadLineSchema).min(1).max(10),
  inferredFields: z.array(InferredFieldSchema).max(100),
  summary: z.string().trim().min(1).max(400),
});
export type IntakeExtraction = z.infer<typeof IntakeExtractionSchema>;

/**
 * Request body for POST /api/reports.
 */
export const CreateReportRequestSchema = z.object({
  workloads: z
    .array(WorkloadLineSchema)
    .min(1, 'Add at least one workload line to generate a report.')
    .max(12, 'A single report supports up to 12 workload lines.'),
});
export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;

/**
 * Request body for POST /api/leads (strictly private; never returned on /r/[id]).
 */
export const LeadCaptureRequestSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email address.').max(254),
  companyName: z.string().trim().max(120).optional().or(z.literal('')),
  role: z.string().trim().max(100).optional().or(z.literal('')),
  monthlySpendBand: SpendBandSchema.optional(),
  reportId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{6,24}$/, 'Invalid report identifier')
    .optional(),
  intent: LeadIntentSchema.default('report_email'),
});
export type LeadCaptureRequest = z.infer<typeof LeadCaptureRequestSchema>;

/**
 * Sanitized public report payload schema (guarantees email, companyName, and role are never exposed).
 */
export const PublicReportParamsSchema = z.object({
  shortId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{6,24}$/, 'Invalid report ID'),
});
