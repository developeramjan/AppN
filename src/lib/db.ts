/**
 * Database access layer backed by Cloud SQL (PostgreSQL via Drizzle ORM)
 * with strict PII isolation for public reports and automatic in-memory fallback
 * only when SQL_HOST is absent (e.g. isolated unit tests).
 * @author developeramjan
 */

import { eq, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '../db/index.ts';
import { dailyAiSpend, leads, reports, users } from '../db/schema.ts';
import type { OptimizationReportResult } from './cost-engine.ts';
import type { LeadCaptureRequest, WorkloadLine } from './schema.ts';

export interface PublicReportRecord {
  shortId: string;
  createdAt: string;
  workloads: WorkloadLine[];
  results: OptimizationReportResult;
}

export interface SavedLeadRecord {
  id: number;
  reportShortId: string | null;
  intent: LeadCaptureRequest['intent'];
  emailSent: boolean;
  createdAt: string;
}

// Local-only fallback stores used strictly when SQL_HOST is unset (e.g. unit tests)
const memoryReports = new Map<string, PublicReportRecord>();
const memoryLeads: Array<SavedLeadRecord & { email: string }> = [];
const memoryDailySpend = new Map<string, { estimatedUsd: number; requestCount: number }>();

function hasPostgresConfig(): boolean {
  return Boolean(
    process.env['SQL_HOST'] &&
      process.env['SQL_USER'] &&
      process.env['SQL_DB_NAME'],
  );
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Atomic user upsert when optional Google Sign-In is used.
 */
export async function upsertAuthenticatedUser(uid: string, email: string): Promise<number | null> {
  if (!hasPostgresConfig()) return null;
  try {
    const [row] = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning({ id: users.id });
    return row?.id ?? null;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to sync account record.', { cause: error });
  }
}

/**
 * Persists a sanitized cost-optimization report (ZERO PII) and returns a unique shortId.
 */
export async function savePublicReport(params: {
  workloads: WorkloadLine[];
  results: OptimizationReportResult;
  userId?: number | null;
}): Promise<PublicReportRecord> {
  const shortId = nanoid(10);
  const createdAt = new Date().toISOString();

  if (!hasPostgresConfig()) {
    const record: PublicReportRecord = {
      shortId,
      createdAt,
      workloads: params.workloads,
      results: params.results,
    };
    memoryReports.set(shortId, record);
    return record;
  }

  try {
    const [inserted] = await db
      .insert(reports)
      .values({
        shortId,
        userId: params.userId ?? null,
        workloadsJson: params.workloads,
        resultsJson: params.results,
        currentMonthlyUsd: params.results.totals.currentMonthlyUsd,
        optimizedMonthlyUsd: params.results.totals.optimizedMonthlyUsd,
        monthlySavingsUsd: params.results.totals.totalMonthlySavingsUsd,
        annualSavingsUsd: params.results.totals.totalAnnualSavingsUsd,
        ctaVariant: params.results.ctaVariant,
      })
      .returning({
        shortId: reports.shortId,
        createdAt: reports.createdAt,
        workloadsJson: reports.workloadsJson,
        resultsJson: reports.resultsJson,
      });

    if (!inserted) {
      throw new Error('Report insert returned no row.');
    }

    return {
      shortId: inserted.shortId,
      createdAt: inserted.createdAt.toISOString(),
      workloads: inserted.workloadsJson as WorkloadLine[],
      results: inserted.resultsJson as OptimizationReportResult,
    };
  } catch (error) {
    console.error('Database report insert failed:', error);
    throw new Error('Unable to save report right now. Please try again shortly.', {
      cause: error,
    });
  }
}

/**
 * Fetches a public report by shortId.
 * Strictly returns ONLY workloads and deterministic cost breakdown — never PII.
 */
export async function getPublicReportByShortId(
  shortId: string,
): Promise<PublicReportRecord | null> {
  if (!hasPostgresConfig()) {
    return memoryReports.get(shortId) ?? null;
  }

  try {
    const [row] = await db
      .select({
        shortId: reports.shortId,
        createdAt: reports.createdAt,
        workloadsJson: reports.workloadsJson,
        resultsJson: reports.resultsJson,
      })
      .from(reports)
      .where(eq(reports.shortId, shortId))
      .limit(1);

    if (!row) return null;

    return {
      shortId: row.shortId,
      createdAt: row.createdAt.toISOString(),
      workloads: row.workloadsJson as WorkloadLine[],
      results: row.resultsJson as OptimizationReportResult,
    };
  } catch (error) {
    console.error('Database report lookup failed:', error);
    throw new Error('Unable to load report right now. Please try again shortly.', {
      cause: error,
    });
  }
}

/**
 * Stores a private lead or price-drop alert request in the leads table.
 */
export async function saveLeadRecord(
  input: LeadCaptureRequest,
  emailSent: boolean,
): Promise<SavedLeadRecord> {
  const reportShortId = input.reportId?.trim() || null;

  if (!hasPostgresConfig()) {
    const record = {
      id: memoryLeads.length + 1,
      email: input.email,
      reportShortId,
      intent: input.intent,
      emailSent,
      createdAt: new Date().toISOString(),
    };
    memoryLeads.push(record);
    return {
      id: record.id,
      reportShortId: record.reportShortId,
      intent: record.intent,
      emailSent: record.emailSent,
      createdAt: record.createdAt,
    };
  }

  try {
    // Verify reportShortId exists before attaching FK so an invalid/stale ID never causes FK failure
    let verifiedReportId: string | null = null;
    if (reportShortId) {
      const [existingReport] = await db
        .select({ shortId: reports.shortId })
        .from(reports)
        .where(eq(reports.shortId, reportShortId))
        .limit(1);
      verifiedReportId = existingReport?.shortId ?? null;
    }

    const [inserted] = await db
      .insert(leads)
      .values({
        email: input.email,
        companyName: input.companyName?.trim() || null,
        role: input.role?.trim() || null,
        monthlySpendBand: input.monthlySpendBand ?? null,
        reportShortId: verifiedReportId,
        intent: input.intent,
        emailSent,
      })
      .returning({
        id: leads.id,
        reportShortId: leads.reportShortId,
        intent: leads.intent,
        emailSent: leads.emailSent,
        createdAt: leads.createdAt,
      });

    if (!inserted) {
      throw new Error('Lead insert returned no row.');
    }

    return {
      id: inserted.id,
      reportShortId: inserted.reportShortId,
      intent: inserted.intent as LeadCaptureRequest['intent'],
      emailSent: inserted.emailSent,
      createdAt: inserted.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Database lead insert failed:', error);
    throw new Error('Unable to save your request right now. Please try again shortly.', {
      cause: error,
    });
  }
}

/**
 * Reads today's accumulated AI intake spend from PostgreSQL (UTC day).
 */
export async function getDailyAiSpendFromDb(dateKey: string = getUtcDateKey()): Promise<number> {
  if (!hasPostgresConfig()) {
    return memoryDailySpend.get(dateKey)?.estimatedUsd ?? 0;
  }

  try {
    const [row] = await db
      .select({ estimatedUsd: dailyAiSpend.estimatedUsd })
      .from(dailyAiSpend)
      .where(eq(dailyAiSpend.spendDate, dateKey))
      .limit(1);
    return row?.estimatedUsd ?? 0;
  } catch (error) {
    console.error('Failed to read daily AI spend:', error);
    return 0;
  }
}

/**
 * Atomically records estimated AI intake token cost against today's spend ledger.
 */
export async function recordDailyAiSpendInDb(
  costUsd: number,
  dateKey: string = getUtcDateKey(),
): Promise<number> {
  const safeCost = Math.max(0, Number.isFinite(costUsd) ? costUsd : 0);

  if (!hasPostgresConfig()) {
    const prev = memoryDailySpend.get(dateKey) ?? { estimatedUsd: 0, requestCount: 0 };
    const next = {
      estimatedUsd: Math.round((prev.estimatedUsd + safeCost) * 100000) / 100000,
      requestCount: prev.requestCount + 1,
    };
    memoryDailySpend.set(dateKey, next);
    return next.estimatedUsd;
  }

  try {
    const [row] = await db
      .insert(dailyAiSpend)
      .values({
        spendDate: dateKey,
        estimatedUsd: safeCost,
        requestCount: 1,
      })
      .onConflictDoUpdate({
        target: dailyAiSpend.spendDate,
        set: {
          estimatedUsd: sql`${dailyAiSpend.estimatedUsd} + ${safeCost}`,
          requestCount: sql`${dailyAiSpend.requestCount} + 1`,
          updatedAt: new Date(),
        },
      })
      .returning({ estimatedUsd: dailyAiSpend.estimatedUsd });

    return row?.estimatedUsd ?? safeCost;
  } catch (error) {
    console.error('Failed to record daily AI spend:', error);
    return safeCost;
  }
}
