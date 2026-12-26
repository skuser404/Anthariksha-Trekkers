/**
 * Core HTTP handler for the Supabase Edge Function `whatsapp-messaging` (WhatsApp Cloud API).
 * Shared by the Deno entry point (index.ts) and local Node tests (same pattern as payment-gateway).
 *
 * Routes
 *   GET  /whatsapp-messaging/webhook    Meta's subscription check (hub.mode / hub.verify_token / hub.challenge)
 *   POST /whatsapp-messaging/webhook    Meta's notifications, signed with X-Hub-Signature-256
 *        - delivery statuses  -> svc_whatsapp_record_status   (sent / delivered / read / failed)
 *        - a customer's STOP  -> svc_whatsapp_record_opt_out  (marketing consent withdrawn)
 *        Message content is never stored or logged.
 *   POST /whatsapp-messaging/dispatch   sends queued messages (Authorization: Bearer <WHATSAPP_DISPATCH_TOKEN>)
 *        svc_whatsapp_claim -> Graph API -> svc_whatsapp_mark_sent / svc_whatsapp_mark_failed
 *
 * Rules
 *   - OFF unless WHATSAPP_ENABLED=true AND the secrets are set AND the database switch
 *     (business_invoice_settings.whatsapp_api_enabled, checked inside svc_whatsapp_claim) is on.
 *   - "sent" means Meta accepted the message. Delivered / read come only from Meta's signed status
 *     callbacks. Nothing here claims delivery.
 *   - Consent, opt-outs and templates are enforced in the database before a message is queued.
 *   - Secrets are read from the environment and never returned or logged. Phone numbers are not logged.
 */

const enc = new TextEncoder();
const MAX_BODY = 512_000;
const GRAPH_BASE = 'https://graph.facebook.com';
const STOP_WORDS = new Set(['stop', 'stop all', 'unsubscribe', 'opt out', 'optout', 'stop messages']);
// Meta error codes worth retrying (rate limits and temporary errors).
const RETRYABLE_CODES = new Set([1, 2, 4, 17, 341, 80007, 130429, 131000, 131016, 131048, 131056, 133004]);

export function whatsappConfig(getEnv) {
  const v = (k) => String(getEnv(k) || '').trim();
  const enabled = v('WHATSAPP_ENABLED').toLowerCase() === 'true';
  const accessToken = v('WHATSAPP_ACCESS_TOKEN');
  const appSecret = v('WHATSAPP_APP_SECRET');
  const verifyToken = v('WHATSAPP_WEBHOOK_VERIFY_TOKEN');
  const dispatchToken = v('WHATSAPP_DISPATCH_TOKEN');
  const missing = [];
  if (!accessToken) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!appSecret) missing.push('WHATSAPP_APP_SECRET');
  if (!verifyToken) missing.push('WHATSAPP_WEBHOOK_VERIFY_TOKEN');
  if (!dispatchToken) missing.push('WHATSAPP_DISPATCH_TOKEN');
  return { enabled, accessToken, appSecret, verifyToken, dispatchToken, missing, sendingReady: enabled && missing.length === 0 };
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const toHex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

export async function sha256Hex(message) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(message)));
}

export function timingSafeEqual(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0 && x.length > 0;
}

// Meta signs the raw body: X-Hub-Signature-256: sha256=<hex>
export async function verifyMetaSignature(rawBody, header, appSecret) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(String(header || '').trim());
  if (!m || !appSecret) return false;
  return timingSafeEqual(await hmacSha256Hex(appSecret, rawBody), m[1].toLowerCase());
}

function serviceClient(deps) {
  const url = deps.getEnv('SUPABASE_URL') || '';
  const key = deps.getEnv('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !key) return null;
  return deps.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Pulls statuses and inbound opt-out keywords out of a webhook body. Ignores everything else.
export function parseWebhook(body) {
  const statuses = [];
  const optOuts = [];
  let inbound = 0;
  for (const entry of Array.isArray(body?.entry) ? body.entry : []) {
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      const value = change?.value || {};
      for (const s of Array.isArray(value.statuses) ? value.statuses : []) {
        const id = String(s?.id || '');
        const status = String(s?.status || '').toLowerCase();
        if (!/^[A-Za-z0-9._=:+/-]{4,200}$/.test(id) || !status) continue;
        const ts = Number(s?.timestamp);
        const code = Array.isArray(s?.errors) && s.errors.length ? String(s.errors[0]?.code ?? '') : null;
        statuses.push({
          id, status, errorCode: code ? code.slice(0, 40) : null,
          occurredAt: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : null,
          eventId: `${id}:${status}:${Number.isFinite(ts) ? ts : 0}`.slice(0, 200)
        });
      }
      for (const msg of Array.isArray(value.messages) ? value.messages : []) {
        inbound += 1;
        const text = msg?.text?.body ?? msg?.button?.text ?? msg?.interactive?.button_reply?.title ?? '';
        const word = String(text).trim().toLowerCase().replace(/[.!]+$/, '');
        const from = String(msg?.from || '');
        const id = String(msg?.id || '');
        if (STOP_WORDS.has(word) && /^[0-9]{8,15}$/.test(from) && /^[A-Za-z0-9._=:+/-]{4,200}$/.test(id)) {
          optOuts.push({ from: `+${from}`, eventId: id });
        }
      }
    }
  }
  return { statuses, optOuts, inbound };
}

export async function handleWhatsAppRequest(req, deps) {
  const url = new URL(req.url);
  if (/\/webhook\/?$/.test(url.pathname)) {
    if (req.method === 'GET') return handleVerify(url, deps);
    if (req.method === 'POST') return handleWebhook(req, deps);
    return json({ error: 'Method not allowed.' }, 405);
  }
  if (/\/dispatch\/?$/.test(url.pathname)) {
    if (req.method !== 'POST') return json({ error: 'POST required.' }, 405);
    return handleDispatch(req, deps);
  }
  return json({ error: 'Not found.' }, 404);
}

function handleVerify(url, deps) {
  const cfg = whatsappConfig(deps.getEnv);
  if (!cfg.verifyToken) return json({ error: 'Webhook not configured.' }, 503);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge') || '';
  if (mode === 'subscribe' && timingSafeEqual(token, cfg.verifyToken) && /^[A-Za-z0-9_-]{1,200}$/.test(challenge)) {
    return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  }
  return json({ error: 'Verification failed.' }, 403);
}

async function handleWebhook(req, deps) {
  const cfg = whatsappConfig(deps.getEnv);
  // Status callbacks are recorded whenever the app secret is set, even if sending is switched off,
  // so messages already sent still get their delivery status.
  if (!cfg.appSecret) return json({ error: 'Webhook not configured.' }, 503);
  if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'Payload too large.' }, 413);
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return json({ error: 'Payload too large.' }, 413);
  if (!(await verifyMetaSignature(raw, req.headers.get('X-Hub-Signature-256'), cfg.appSecret))) {
    return json({ error: 'Invalid signature.' }, 401);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON.' }, 400);
  }
  const admin = serviceClient(deps);
  if (!admin) return json({ error: 'Messaging service is not configured.' }, 503);
  const payloadSha = await sha256Hex(raw);
  const { statuses, optOuts, inbound } = parseWebhook(body);
  let failed = 0;
  for (const s of statuses) {
    const { error } = await admin.rpc('svc_whatsapp_record_status', {
      p_provider_event_id: s.eventId, p_provider_message_id: s.id, p_status: s.status, p_error_code: s.errorCode,
      p_payload_sha256: payloadSha, p_occurred_at: s.occurredAt
    });
    if (error) failed += 1;
  }
  for (const o of optOuts) {
    const { error } = await admin.rpc('svc_whatsapp_record_opt_out', { p_from: o.from, p_provider_event_id: o.eventId });
    if (error) failed += 1;
  }
  // 500 makes Meta retry; every write above is idempotent on the provider's ids.
  if (failed) return json({ received: false }, 500);
  return json({ received: true, statuses: statuses.length, opt_outs: optOuts.length, inbound_ignored: inbound - optOuts.length });
}

export function buildTemplatePayload(msg) {
  const params = Array.isArray(msg.parameters) ? msg.parameters : [];
  const template = {
    name: msg.template_name, language: { code: msg.language || 'en' },
    ...(params.length
      ? { components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p ?? '').slice(0, 1024) })) }] }
      : {})
  };
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: String(msg.to || '').replace(/^\+/, ''), type: 'template', template };
}

async function handleDispatch(req, deps) {
  const cfg = whatsappConfig(deps.getEnv);
  if (!cfg.dispatchToken) return json({ error: 'Dispatch not configured.' }, 503);
  const authHeader = String(req.headers.get('Authorization') || '');
  if (!/^Bearer\s+/i.test(authHeader)) return json({ error: 'Unauthorized.' }, 401);
  const auth = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!timingSafeEqual(auth, cfg.dispatchToken)) return json({ error: 'Unauthorized.' }, 401);
  if (!cfg.sendingReady) return json({ enabled: false, reason: 'WhatsApp sending is switched off or not configured.' }, 200);
  let limit = 20;
  try {
    if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'Payload too large.' }, 413);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return json({ error: 'Payload too large.' }, 413);
    if (raw.trim()) {
      const b = JSON.parse(raw);
      if (Number.isInteger(b?.limit)) limit = Math.min(Math.max(b.limit, 1), 50);
    }
  } catch { /* empty or non-JSON body defaults safely */ }

  const admin = serviceClient(deps);
  if (!admin) return json({ error: 'Messaging service is not configured.' }, 503);
  const { data, error } = await admin.rpc('svc_whatsapp_claim', { p_limit: limit });
  if (error) return json({ error: 'Could not read the message queue.' }, 500);
  if (!data?.enabled) return json({ enabled: false, reason: 'WhatsApp API is switched off in the admin settings.' }, 200);

  const phoneId = String(data.phone_number_id || '');
  const version = String(data.graph_api_version || '');
  const configOk = /^[0-9]{5,30}$/.test(phoneId) && /^v[0-9]{1,3}\.[0-9]{1,2}$/.test(version);
  let dbErrors = 0;
  const result = { enabled: true, claimed: 0, accepted: 0, retry: 0, failed: 0 };
  for (const msg of Array.isArray(data.messages) ? data.messages : []) {
    result.claimed += 1;
    if (!configOk || !msg.template_name || !/^\+?[0-9]{8,15}$/.test(String(msg.to || ''))) {
      const reason = !configOk ? 'WhatsApp phone number id or API version is not set.' : 'Template or recipient missing.';
      const { error: mfErr } = await admin.rpc('svc_whatsapp_mark_failed', { p_message_id: msg.id, p_error_code: 'not_configured', p_error_message: reason, p_retryable: !configOk });
      if (mfErr) dbErrors += 1;
      if (!configOk) result.retry += 1; else result.failed += 1;
      continue;
    }
    let status = 0;
    let body = null;
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10_000) : undefined;
      const res = await deps.fetch(`${GRAPH_BASE}/${version}/${phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(buildTemplatePayload(msg)),
        ...(signal ? { signal } : {})
      });
      status = res.status;
      body = await res.json().catch(() => null);
    } catch {
      status = 0;
    }
    const providerId = body?.messages?.[0]?.id;
    if (status >= 200 && status < 300 && providerId) {
      const { error: msErr } = await admin.rpc('svc_whatsapp_mark_sent', { p_message_id: msg.id, p_provider_message_id: String(providerId) });
      if (msErr) dbErrors += 1;
      else result.accepted += 1;
      continue;
    }
    const code = body?.error?.code != null ? Number(body.error.code) : NaN;
    const retryable = status === 0 || status === 429 || status >= 500 || RETRYABLE_CODES.has(code);
    // Only Meta's short error title is kept; never the request, the token or the number.
    const message = String(body?.error?.error_data?.details || body?.error?.message || `HTTP ${status || 'network error'}`).slice(0, 300);
    const { error: mfErr } = await admin.rpc('svc_whatsapp_mark_failed', {
      p_message_id: msg.id, p_error_code: String(Number.isFinite(code) ? code : status || 'network').slice(0, 40),
      p_error_message: message, p_retryable: retryable
    });
    if (mfErr) dbErrors += 1;
    if (retryable) result.retry += 1; else result.failed += 1;
  }
  return json(dbErrors > 0 ? { ...result, db_errors: dbErrors } : result, dbErrors > 0 ? 500 : 200);
}
