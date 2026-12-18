/**
 * Drizzle ORM PostgreSQL schema for Burnline by Meterline (Cloud SQL).
 * Mirrors supabase/migrations/0001_initial_schema.sql with strict PII separation.
 * @author developeramjan
 */

import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    shortId: text('short_id').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    workloadsJson: jsonb('workloads_json').notNull(),
    resultsJson: jsonb('results_json').notNull(),
    currentMonthlyUsd: doublePrecision('current_monthly_usd').notNull(),
    optimizedMonthlyUsd: doublePrecision('optimized_monthly_usd').notNull(),
    monthlySavingsUsd: doublePrecision('monthly_savings_usd').notNull(),
    annualSavingsUsd: doublePrecision('annual_savings_usd').notNull(),
    ctaVariant: text('cta_variant').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_reports_short_id').on(table.shortId),
    index('idx_reports_created_at').on(table.createdAt),
  ],
);

export const leads = pgTable(
  'leads',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    companyName: text('company_name'),
    role: text('role'),
    monthlySpendBand: text('monthly_spend_band'),
    reportShortId: text('report_short_id').references(() => reports.shortId, {
      onDelete: 'set null',
    }),
    intent: text('intent').notNull().default('report_email'),
    emailSent: boolean('email_sent').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_leads_email').on(table.email),
    index('idx_leads_report_short_id').on(table.reportShortId),
    index('idx_leads_created_at').on(table.createdAt),
  ],
);

export const dailyAiSpend = pgTable('daily_ai_spend', {
  spendDate: text('spend_date').primaryKey(),
  estimatedUsd: doublePrecision('estimated_usd').notNull().default(0),
  requestCount: integer('request_count').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  reports: many(reports),
}));

export const reportsRelations = relations(reports, ({ one, many }) => ({
  owner: one(users, {
    fields: [reports.userId],
    references: [users.id],
  }),
  leads: many(leads),
}));

export const leadsRelations = relations(leads, ({ one }) => ({
  report: one(reports, {
    fields: [leads.reportShortId],
    references: [reports.shortId],
  }),
}));

export type UserRow = typeof users.$inferSelect;
export type ReportRow = typeof reports.$inferSelect;
export type LeadRow = typeof leads.$inferSelect;
export type DailyAiSpendRow = typeof dailyAiSpend.$inferSelect;
