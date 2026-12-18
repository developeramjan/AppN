/**
 * Full-stack Express server for Burnline by Meterline.
 * Mounts /api/intake, /api/reports, /api/reports/:id, /api/leads, /api/og/:id,
 * SSR Open Graph meta tags for /r/:id, and Vite dev middleware / static dist assets.
 * @author developeramjan
 */

import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimizeWorkloads } from './src/lib/cost-engine.ts';
import {
  getPublicReportByShortId,
  saveLeadRecord,
  savePublicReport,
  upsertAuthenticatedUser,
} from './src/lib/db.ts';
import { verifyOptionalBearerToken } from './src/lib/firebase-admin.ts';
import { APP_METADATA, OPTIMIZER_CONSTANTS, PRODUCT_FULL_TITLE } from './src/lib/meta.ts';
import { renderReportOgSvg } from './src/lib/og-image.ts';
import { isValidModelForProvider } from './src/lib/pricing.ts';
import {
  checkDailyAiBudget,
  checkRateLimit,
  extractClientIp,
  recordDailyAiSpend,
} from './src/lib/rate-limit.ts';
import {
  CreateReportRequestSchema,
  IntakeRequestSchema,
  LeadCaptureRequestSchema,
  PublicReportParamsSchema,
} from './src/lib/schema.ts';
import { sendReportEmail } from './src/server/email-service.ts';
import { extractWorkloadsFromPlainEnglish } from './src/server/intake-service.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

function getAppOrigin(req: Request): string {
  const configured = process.env['APP_URL']?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/$/, '');
  }
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function injectReportMetaTags(
  html: string,
  meta: { title: string; description: string; ogImageUrl: string; pageUrl: string },
): string {
  const t = escapeHtmlAttr(meta.title);
  const d = escapeHtmlAttr(meta.description);
  const img = escapeHtmlAttr(meta.ogImageUrl);
  const url = escapeHtmlAttr(meta.pageUrl);

  const ogBlock = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${img}" />`,
  ].join('\n    ');

  return html
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta[^>]+property="og:(?:title|description|image|url)"[^>]*>\s*/g, '')
    .replace(/<meta[^>]+name="twitter:(?:card|title|description|image)"[^>]*>\s*/g, '')
    .replace('</head>', `    ${ogBlock}\n  </head>`);
}

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Health & public config endpoint (never exposes secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      product: PRODUCT_FULL_TITLE,
      bookingUrl:
        process.env['METERLINE_BOOKING_URL']?.trim() ||
        OPTIMIZER_CONSTANTS.DEFAULT_BOOKING_URL,
    });
  });

  // ── 1. POST /api/intake — Plain-English AI Extraction (THE ONLY AI ROUTE) ──
  app.post('/api/intake', async (req: Request, res: Response) => {
    const ip = extractClientIp(req.headers['x-forwarded-for'], req.socket.remoteAddress);
    const rl = await checkRateLimit('intake', ip);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        fallbackToManual: true,
        error:
          'Too many AI intake requests from your network. Please wait a few minutes or use the manual calculator below.',
      });
      return;
    }

    const parsed = IntakeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        fallbackToManual: false,
        error: parsed.error.issues[0]?.message || 'Invalid workload description.',
      });
      return;
    }

    const budget = await checkDailyAiBudget();
    if (!budget.allowed) {
      res.status(503).json({
        ok: false,
        fallbackToManual: true,
        budgetExhausted: true,
        error: `Daily AI intake budget ($${budget.capUsd.toFixed(2)}/day) has been reached. AI intake is paused until tomorrow UTC — the manual calculator remains 100% open below.`,
      });
      return;
    }

    const outcome = await extractWorkloadsFromPlainEnglish(parsed.data.description);
    if (outcome.estimatedCostUsd > 0) {
      await recordDailyAiSpend(outcome.estimatedCostUsd);
    }

    if (!outcome.ok || !outcome.data) {
      res.status(outcome.timedOut ? 504 : 503).json({
        ok: false,
        fallbackToManual: true,
        error:
          outcome.fallbackReason ||
          'AI intake could not parse your description. Please use the manual calculator below.',
      });
      return;
    }

    res.json({
      ok: true,
      extraction: outcome.data,
    });
  });

  // ── 2. POST /api/reports — Save Deterministic Public Report ──────────────────
  app.post('/api/reports', async (req: Request, res: Response) => {
    const ip = extractClientIp(req.headers['x-forwarded-for'], req.socket.remoteAddress);
    const rl = await checkRateLimit('reports', ip);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: 'Rate limit reached while saving reports. Please wait a moment and try again.',
      });
      return;
    }

    const parsed = CreateReportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid workload configuration.',
      });
      return;
    }

    for (const w of parsed.data.workloads) {
      if (!isValidModelForProvider(w.provider, w.modelId)) {
        res.status(400).json({
          ok: false,
          error: `Model "${w.modelId}" is not valid for provider "${w.provider}".`,
        });
        return;
      }
    }

    try {
      // Compute deterministically server-side so saved figures cannot be tampered with
      const results = optimizeWorkloads(parsed.data.workloads);

      // Optional authenticated owner attribution (never blocks anonymous users)
      let userId: number | null = null;
      const verifiedToken = await verifyOptionalBearerToken(req.headers.authorization);
      if (verifiedToken?.uid) {
        userId = await upsertAuthenticatedUser(verifiedToken.uid, verifiedToken.email ?? '');
      }

      const saved = await savePublicReport({
        workloads: parsed.data.workloads,
        results,
        userId,
      });

      const origin = getAppOrigin(req);
      const shareUrl = `${origin}/r/${saved.shortId}`;

      res.status(201).json({
        ok: true,
        shortId: saved.shortId,
        shareUrl,
        ogImageUrl: `${origin}/api/og/${saved.shortId}`,
        report: saved,
      });
    } catch (error) {
      console.error('POST /api/reports failed:', error);
      const message =
        error instanceof Error ? error.message : 'Unable to save report right now.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // ── 3. GET /api/reports/:id — Read Sanitized Public Report (ZERO PII) ───────
  app.get('/api/reports/:id', async (req: Request, res: Response) => {
    const parsedParams = PublicReportParamsSchema.safeParse({ shortId: req.params['id'] });
    if (!parsedParams.success) {
      res.status(400).json({ ok: false, error: 'Invalid report ID format.' });
      return;
    }

    try {
      const report = await getPublicReportByShortId(parsedParams.data.shortId);
      if (!report) {
        res.status(404).json({ ok: false, error: 'Report not found.' });
        return;
      }

      // Public payload contains strictly shortId, createdAt, workloads, and results (never email/company/role)
      res.json({
        ok: true,
        report: {
          shortId: report.shortId,
          createdAt: report.createdAt,
          workloads: report.workloads,
          results: report.results,
        },
      });
    } catch (error) {
      console.error('GET /api/reports/:id failed:', error);
      res.status(500).json({ ok: false, error: 'Unable to load report right now.' });
    }
  });

  // ── 4. POST /api/leads — Save Lead & Send Resend Email ──────────────────────
  app.post('/api/leads', async (req: Request, res: Response) => {
    const ip = extractClientIp(req.headers['x-forwarded-for'], req.socket.remoteAddress);
    const rl = await checkRateLimit('leads', ip);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        error: 'Too many requests from your network. Please try again in a few minutes.',
      });
      return;
    }

    const parsed = LeadCaptureRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Please check your email and form details.',
      });
      return;
    }

    try {
      const origin = getAppOrigin(req);
      let shareUrl: string | null = null;
      let annualSavingsUsd: number | undefined;

      if (parsed.data.reportId) {
        const existingReport = await getPublicReportByShortId(parsed.data.reportId);
        if (existingReport) {
          shareUrl = `${origin}/r/${existingReport.shortId}`;
          annualSavingsUsd = existingReport.results.totals.totalAnnualSavingsUsd;
        }
      }

      const emailOutcome = await sendReportEmail({
        to: parsed.data.email,
        shareUrl,
        intent: parsed.data.intent,
        annualSavingsUsd,
      });

      const savedLead = await saveLeadRecord(parsed.data, emailOutcome.sent);

      res.status(201).json({
        ok: true,
        leadId: savedLead.id,
        emailSent: emailOutcome.sent,
        shareUrl,
        message: emailOutcome.sent
          ? 'Saved! Check your inbox for your public report link.'
          : 'Saved! Your details are recorded and your shareable report link is ready below.',
      });
    } catch (error) {
      console.error('POST /api/leads failed:', error);
      const message =
        error instanceof Error ? error.message : 'Unable to submit your request right now.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // ── 5. GET /api/og/:id — Dynamic Open Graph Image (1200x630 SVG) ───────────
  app.get('/api/og/:id', async (req: Request, res: Response) => {
    const parsedParams = PublicReportParamsSchema.safeParse({ shortId: req.params['id'] });
    let report = null;
    if (parsedParams.success) {
      try {
        report = await getPublicReportByShortId(parsedParams.data.shortId);
      } catch (error) {
        console.error('OG lookup error:', error);
      }
    }

    const svg = renderReportOgSvg(report);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.status(200).send(svg);
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use(async (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);

        // Inject dynamic OG metadata on /r/:id routes
        const reportMatch = req.path.match(/^\/r\/([A-Za-z0-9_-]{6,24})$/);
        if (reportMatch?.[1]) {
          const report = await getPublicReportByShortId(reportMatch[1]);
          if (report) {
            const origin = getAppOrigin(req);
            const annual = Math.round(report.results.totals.totalAnnualSavingsUsd).toLocaleString(
              'en-US',
            );
            const monthly = Math.round(
              report.results.totals.totalMonthlySavingsUsd,
            ).toLocaleString('en-US');
            html = injectReportMetaTags(html, {
              title: `Save $${annual}/yr ($${monthly}/mo) — ${PRODUCT_FULL_TITLE}`,
              description: `Deterministic LLM savings breakdown across ${report.results.lines.length} workload(s): $${Math.round(report.results.totals.currentMonthlyUsd).toLocaleString('en-US')}/mo to $${Math.round(report.results.totals.optimizedMonthlyUsd).toLocaleString('en-US')}/mo.`,
              ogImageUrl: `${origin}/api/og/${report.shortId}`,
              pageUrl: `${origin}/r/${report.shortId}`,
            });
          }
        }

        res.status(200).setHeader('Content-Type', 'text/html').end(html);
      } catch (error) {
        vite.ssrFixStacktrace(error as Error);
        next(error);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));

    app.use(async (req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      let html = fs.readFileSync(indexPath, 'utf-8');

      const reportMatch = req.path.match(/^\/r\/([A-Za-z0-9_-]{6,24})$/);
      if (reportMatch?.[1]) {
        const report = await getPublicReportByShortId(reportMatch[1]).catch(() => null);
        if (report) {
          const origin = getAppOrigin(req);
          const annual = Math.round(report.results.totals.totalAnnualSavingsUsd).toLocaleString(
            'en-US',
          );
          const monthly = Math.round(
            report.results.totals.totalMonthlySavingsUsd,
          ).toLocaleString('en-US');
          html = injectReportMetaTags(html, {
            title: `Save $${annual}/yr ($${monthly}/mo) — ${PRODUCT_FULL_TITLE}`,
            description: APP_METADATA.description,
            ogImageUrl: `${origin}/api/og/${report.shortId}`,
            pageUrl: `${origin}/r/${report.shortId}`,
          });
        }
      }

      res.status(200).setHeader('Content-Type', 'text/html').end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`${PRODUCT_FULL_TITLE} server running on http://0.0.0.0:${PORT}`);
  });
}

// Only start listening when invoked directly (keeps createApp cleanly importable in tests)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  void startServer();
}
