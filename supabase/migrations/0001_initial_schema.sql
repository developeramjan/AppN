-- ============================================================================
-- Burnline by Meterline — Initial PostgreSQL / Supabase Migration
-- Author: developeramjan
-- Privacy guarantee: Public reports NEVER store email, company name, or role.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Optional authenticated workspace owners (used when Firebase Auth sign-in is active)
CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Publicly shareable cost optimization reports (/r/[id])
-- Strictly excludes PII (email, company_name, role) by schema design.
CREATE TABLE IF NOT EXISTS public.reports (
  id SERIAL PRIMARY KEY,
  short_id TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  workloads_json JSONB NOT NULL,
  results_json JSONB NOT NULL,
  current_monthly_usd DOUBLE PRECISION NOT NULL CHECK (current_monthly_usd >= 0),
  optimized_monthly_usd DOUBLE PRECISION NOT NULL CHECK (optimized_monthly_usd >= 0),
  monthly_savings_usd DOUBLE PRECISION NOT NULL CHECK (monthly_savings_usd >= 0),
  annual_savings_usd DOUBLE PRECISION NOT NULL CHECK (annual_savings_usd >= 0),
  cta_variant TEXT NOT NULL CHECK (cta_variant IN ('book_call', 'save_and_share', 'price_drop_alert')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_short_id ON public.reports (short_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON public.reports (created_at DESC);

-- Lead capture & price-drop alert signups (strictly private, server-side only)
CREATE TABLE IF NOT EXISTS public.leads (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  company_name TEXT,
  role TEXT,
  monthly_spend_band TEXT,
  report_short_id TEXT REFERENCES public.reports(short_id) ON DELETE SET NULL,
  intent TEXT NOT NULL DEFAULT 'report_email'
    CHECK (intent IN ('report_email', 'book_call', 'price_drop_alert')),
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_email ON public.leads (email);
CREATE INDEX IF NOT EXISTS idx_leads_report_short_id ON public.leads (report_short_id);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads (created_at DESC);

-- Server-side daily AI intake spend ledger (enforces hard $5.00/day cap)
CREATE TABLE IF NOT EXISTS public.daily_ai_spend (
  spend_date TEXT PRIMARY KEY, -- YYYY-MM-DD (UTC)
  estimated_usd DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (estimated_usd >= 0),
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Row Level Security (for standalone Supabase deployments)
-- Public anonymous clients can read sanitized reports by short_id,
-- while leads and spend ledgers are strictly server-only (service_role).
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_ai_spend ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reports' AND policyname = 'Public read sanitized reports'
  ) THEN
    CREATE POLICY "Public read sanitized reports"
      ON public.reports
      FOR SELECT
      USING (true);
  END IF;
END
$$;
