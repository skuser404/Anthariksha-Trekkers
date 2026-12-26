/**
 * Supabase Edge Function: admin-secure-ops (Deno Runtime Entrypoint)
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.10.1';
import { handleAdminSecureOpsRequest } from './handler.ts';

const rateBuckets = new Map<string, number[]>();
function checkRateLimit(actorId: string, maxRequests = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    // Evict expired entries instead of wiping all active rate limits on a flood
    for (const [k, tsList] of rateBuckets) {
      const alive = tsList.filter((ts) => now - ts < windowMs);
      if (alive.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, alive);
    }
    if (rateBuckets.size > 5000) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
    }
  }
  const history = (rateBuckets.get(actorId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxRequests) {
    rateBuckets.set(actorId, history);
    return false;
  }
  history.push(now);
  rateBuckets.set(actorId, history);
  return true;
}

async function sendViaResend({ apiKey, from, to, subject, text, html, replyTo, attachments }: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: Array<{ filename: string; contentBase64: string; contentType?: string }>;
}) {
  const payloadBody: Record<string, unknown> = { from, to: [to], subject, text };
  if (html) payloadBody.html = html;
  if (replyTo) payloadBody.reply_to = replyTo;
  if (Array.isArray(attachments) && attachments.length > 0) {
    payloadBody.attachments = attachments.map((a) => ({
      filename: a.filename,
      content: a.contentBase64,
      ...(a.contentType ? { content_type: a.contentType } : {})
    }));
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payloadBody),
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(12_000) : undefined
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.message || payload?.error || `Resend HTTP ${res.status}`);
  }
  return { providerMessageId: payload?.id || null };
}

async function sendViaSmtp({ host, port, encryption, username, password, from, to, subject, text, html, replyTo, attachments }: {
  host: string;
  port: number;
  encryption: string;
  username: string;
  password: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: Array<{ filename: string; contentBase64: string; contentType?: string }>;
}) {
  const secure = encryption === 'tls' || port === 465;
  const requireTLS = encryption === 'starttls';
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS,
    auth: username ? { user: username, pass: password } : { user: 'apikey', pass: password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000
  });
  const mailAttachments = Array.isArray(attachments) && attachments.length > 0
    ? attachments.map((a) => ({
        filename: a.filename,
        content: a.contentBase64,
        encoding: 'base64',
        contentType: a.contentType || 'application/pdf'
      }))
    : undefined;
  try {
    const info = await transporter.sendMail({
      from,
      to,
      replyTo: replyTo || undefined,
      subject,
      text,
      html: html || undefined,
      attachments: mailAttachments
    });
    return { providerMessageId: info?.messageId || null };
  } finally {
    try { transporter.close?.(); } catch { /* ignore close error */ }
  }
}

Deno.serve((req) =>
  handleAdminSecureOpsRequest(req, {
    createClient,
    getEnv: (k: string) => Deno.env.get(k),
    checkRateLimit,
    sendViaResend,
    sendViaSmtp
  })
);
