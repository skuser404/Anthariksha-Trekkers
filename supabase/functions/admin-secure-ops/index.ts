/**
 * Supabase Edge Function: admin-secure-ops (Deno Runtime Entrypoint)
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.15';
import { handleAdminSecureOpsRequest } from './handler.ts';

const rateBuckets = new Map<string, number[]>();
function checkRateLimit(actorId: string, maxRequests = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const history = (rateBuckets.get(actorId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxRequests) {
    rateBuckets.set(actorId, history);
    return false;
  }
  history.push(now);
  rateBuckets.set(actorId, history);
  return true;
}

async function sendViaResend({ apiKey, from, to, subject, text }: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
}) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from, to: [to], subject, text })
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.message || payload?.error || `Resend HTTP ${res.status}`);
  }
  return { providerMessageId: payload?.id || null };
}

async function sendViaSmtp({ host, port, encryption, username, password, from, to, subject, text }: {
  host: string;
  port: number;
  encryption: string;
  username: string;
  password: string;
  from: string;
  to: string;
  subject: string;
  text: string;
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
  const info = await transporter.sendMail({ from, to, subject, text });
  return { providerMessageId: info?.messageId || null };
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
