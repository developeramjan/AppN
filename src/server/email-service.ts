/**
 * Transactional email helper via Resend for delivering public report links.
 * Gracefully degrades when RESEND_API_KEY is unset so lead capture still persists cleanly.
 * @author developeramjan
 */

import { Resend } from 'resend';
import { COMPANY_NAME, DEVELOPER_NAME, PRODUCT_FULL_TITLE } from '../lib/meta.ts';
import type { LeadIntent } from '../lib/schema.ts';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendReportEmail(params: {
  to: string;
  shareUrl: string | null;
  intent: LeadIntent;
  annualSavingsUsd?: number;
}): Promise<{ sent: boolean; skippedReason?: string }> {
  const apiKey = process.env['RESEND_API_KEY']?.trim();
  if (!apiKey) {
    return {
      sent: false,
      skippedReason: 'RESEND_API_KEY not configured; lead persisted in database.',
    };
  }

  const fromEmail = process.env['RESEND_FROM_EMAIL']?.trim() || 'reports@meterline.dev';
  const resend = new Resend(apiKey);

  const subject =
    params.intent === 'price_drop_alert'
      ? `You're on the ${COMPANY_NAME} price-drop watch list`
      : params.annualSavingsUsd && params.annualSavingsUsd > 0
        ? `Your ${PRODUCT_FULL_TITLE} report ($${Math.round(params.annualSavingsUsd).toLocaleString('en-US')}/yr savings)`
        : `Your ${PRODUCT_FULL_TITLE} cost optimization report`;

  const safeUrl = params.shareUrl ? escapeHtml(params.shareUrl) : null;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0F172A;">
      <p style="font-size: 13px; color: #059669; font-weight: 600; margin: 0 0 8px 0;">${escapeHtml(PRODUCT_FULL_TITLE)}</p>
      <h1 style="font-size: 22px; margin: 0 0 12px 0;">${escapeHtml(subject)}</h1>
      ${
        safeUrl
          ? `<p style="font-size: 15px; line-height: 1.6; color: #334155;">Your deterministic LLM cost breakdown is ready. Your public share link strips your email and company name automatically:</p>
             <p style="margin: 20px 0;"><a href="${safeUrl}" style="display: inline-block; background: #0F172A; color: #FFFFFF; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">View Public Report</a></p>
             <p style="font-size: 13px; color: #64748B; word-break: break-all;">${safeUrl}</p>`
          : `<p style="font-size: 15px; line-height: 1.6; color: #334155;">We have saved your stack preferences and will notify you only when provider pricing drops for your active models.</p>`
      }
      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 28px 0 16px 0;" />
      <p style="font-size: 12px; color: #64748B; margin: 0;">Crafted by ${escapeHtml(DEVELOPER_NAME)} · Built for ${escapeHtml(COMPANY_NAME)}</p>
    </div>
  `;

  try {
    const response = await resend.emails.send({
      from: `${PRODUCT_FULL_TITLE} <${fromEmail}>`,
      to: [params.to],
      subject,
      html,
    });
    if (response.error) {
      console.error('Resend returned error:', response.error);
      return { sent: false, skippedReason: response.error.message };
    }
    return { sent: true };
  } catch (error) {
    console.error('Resend send failed:', error);
    return { sent: false, skippedReason: 'Email provider temporarily unreachable.' };
  }
}
