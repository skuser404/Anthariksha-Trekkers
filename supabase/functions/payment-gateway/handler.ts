/**
 * Core HTTP handler for the Supabase Edge Function `payment-gateway`.
 * Shared by the Deno entry point (index.ts) and local Node tests (same pattern as admin-secure-ops).
 *
 * Routes
 *   POST /payment-gateway            customer actions (Authorization: Bearer <customer access token>)
 *        { action: 'config' }
 *        { action: 'create_order', booking_id, request_id }
 *        { action: 'verify_checkout', provider_order_id, provider_payment_id, signature }
 *   POST /payment-gateway/webhook    provider notifications (HMAC signature, no JWT)
 *
 * Rules
 *   - OFF unless PAYMENTS_ENABLED=true AND provider secrets are set AND the database switch
 *     (payment_gateway_settings.online_payments_enabled) is on.
 *   - The amount is always the booking's outstanding balance from the database. Any amount
 *     sent by the browser is ignored.
 *   - A booking is marked paid only by the database function svc_payment_record_event, and only for a
 *     signature-verified provider event (webhook) or a signature-verified checkout that the server
 *     re-confirmed with the provider's API. A browser redirect alone changes nothing.
 *   - Secrets are read from the environment and never returned or logged.
 */
import * as razorpay from './razorpay.ts';

const ALLOWED_HEADERS = 'authorization, x-client-info, apikey, content-type';
const ALLOWED_METHODS = 'POST, OPTIONS';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
const MAX_BODY = 256_000;

export function paymentConfig(getEnv) {
  const enabled = String(getEnv('PAYMENTS_ENABLED') || '').trim().toLowerCase() === 'true';
  const provider = String(getEnv('PAYMENT_PROVIDER') || 'razorpay').trim().toLowerCase();
  const keyId = String(getEnv('RAZORPAY_KEY_ID') || '').trim();
  const keySecret = String(getEnv('RAZORPAY_KEY_SECRET') || '').trim();
  const webhookSecret = String(getEnv('RAZORPAY_WEBHOOK_SECRET') || '').trim();
  const missing = [];
  if (!keyId) missing.push('RAZORPAY_KEY_ID');
  if (!keySecret) missing.push('RAZORPAY_KEY_SECRET');
  if (!webhookSecret) missing.push('RAZORPAY_WEBHOOK_SECRET');
  return {
    enabled,
    provider,
    keyId,
    keySecret,
    webhookSecret,
    missing,
    checkoutReady: enabled && provider === 'razorpay' && missing.length === 0
  };
}

function normalizeOrigin(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw || raw === '*') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    if (parsed.pathname && parsed.pathname !== '/') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function parseAllowedOrigins(allowedRaw) {
  const entries = String(allowedRaw || '')
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter(Boolean);
  return new Set(entries);
}

/**
 * Fail-closed CORS allowlist validation (matches admin-secure-ops):
 * - Wildcard '*' is never emitted (even if ALLOWED_ORIGINS is unset or contains '*').
 * - Requests carrying an Origin header require an exact normalized allowlist match.
 * - Missing Origin (non-browser / server-to-server) continues to bearer-token auth
 *   with Access-Control-Allow-Origin omitted.
 * - Access-Control-Allow-Credentials is intentionally omitted (bearer-token auth only).
 */
export function corsHeadersFor(origin, allowedRaw) {
  const base = {
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Allow-Methods': ALLOWED_METHODS,
    Vary: 'Origin'
  };
  if (!origin) return base;
  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) return base;
  const allowed = parseAllowedOrigins(allowedRaw);
  if (allowed.has(normalizedOrigin)) {
    return { ...base, 'Access-Control-Allow-Origin': normalizedOrigin };
  }
  return base;
}

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

function resolveCorrelationId(req) {
  const raw = String(req?.headers?.get?.('X-Correlation-ID') || '').trim();
  if (/^[A-Za-z0-9._-]{8,64}$/.test(raw)) return raw;
  const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 12)
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `pay-${rand}`;
}

function logPaymentEvent(level, event, correlationId, meta = {}) {
  const safe = {};
  for (const [k, v] of Object.entries(meta)) {
    safe[k] = /secret|token|signature|key|email|phone|authorization/i.test(k) ? '[REDACTED]' : v;
  }
  const line = JSON.stringify({ ts: new Date().toISOString(), level, service: 'payment-gateway', event, correlationId, ...safe });
  if (level === 'error') console.error(line);
  else console.info(line);
}

function serviceClient(deps) {
  const url = deps.getEnv('SUPABASE_URL') || '';
  const key = deps.getEnv('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !key) return null;
  return deps.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function handlePaymentGatewayRequest(req, deps) {
  const corrId = resolveCorrelationId(req);
  const url = new URL(req.url);
  if (/\/webhook\/?$/.test(url.pathname)) {
    const whRes = await handleWebhook(req, deps);
    const whHeaders = new Headers(whRes.headers);
    whHeaders.set('X-Correlation-ID', corrId);
    if (whRes.status >= 400) logPaymentEvent('error', 'webhook_error', corrId, { status: whRes.status });
    return new Response(whRes.body, { status: whRes.status, headers: whHeaders });
  }

  const allowedRaw = deps.getEnv('ALLOWED_ORIGINS');
  const origin = req.headers.get('Origin');
  const cors = corsHeadersFor(origin, allowedRaw);
  const withCorr = (extra = {}) => ({ ...extra, 'X-Correlation-ID': corrId });
  if (origin && !cors['Access-Control-Allow-Origin']) return json({ error: 'Origin not allowed.', correlationId: corrId }, 403, withCorr(cors));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: withCorr(cors) });
  if (req.method !== 'POST') return json({ error: 'POST required.', correlationId: corrId }, 405, withCorr(cors));
  if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'Payload too large.', correlationId: corrId }, 413, withCorr(cors));

  const res = await handleCustomer(req, deps);
  const headers = new Headers(res.headers);
  headers.delete('Access-Control-Allow-Origin');
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  headers.set('X-Correlation-ID', corrId);
  if (res.status >= 500) logPaymentEvent('error', 'customer_handler_error', corrId, { status: res.status });
  return new Response(res.body, { status: res.status, headers });
}

async function handleCustomer(req, deps) {
  const cfg = paymentConfig(deps.getEnv);
  const auth = req.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'Sign in to continue.' }, 401);
  let rawBody;
  try {
    rawBody = await req.text();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY) return json({ error: 'Payload too large.' }, 413);
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'JSON object body required.' }, 400);

  const action = String(body.action || '');
  if (action !== 'config' && action !== 'create_order' && action !== 'verify_checkout') return json({ error: 'Unknown action.' }, 400);

  const supabaseUrl = deps.getEnv('SUPABASE_URL') || '';
  const anonKey = deps.getEnv('SUPABASE_ANON_KEY') || '';
  const token = auth.slice(7).trim();
  const userClient = deps.createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user?.id) return json({ error: 'Sign in to continue.' }, 401);

  if (action === 'config') {
    // The Razorpay Key ID is a publishable identifier used by the checkout widget; the secret is never returned.
    return json({ configured: cfg.checkoutReady, provider: cfg.checkoutReady ? cfg.provider : null, key_id: cfg.checkoutReady ? cfg.keyId : null });
  }
  if (!cfg.checkoutReady) return json({ configured: false, code: 'payments_not_configured', error: 'Online payment is not available yet. Our team will share payment details.' }, 503);
  const user = userData.user;
  if (deps.checkRateLimit && !deps.checkRateLimit(`pay:${user.id}`, 10, 60_000)) return json({ error: 'Too many requests. Try again in a minute.' }, 429);

  const admin = serviceClient(deps);
  if (!admin) return json({ error: 'Payment service is not configured.' }, 503);
  const creds = { keyId: cfg.keyId, keySecret: cfg.keySecret };

  if (action === 'create_order') {
    const bookingId = String(body.booking_id || '');
    const requestId = String(body.request_id || '');
    if (!UUID_RE.test(bookingId) || !REQUEST_ID_RE.test(requestId)) return json({ error: 'booking_id (uuid) and request_id are required.' }, 400);
    // body.amount / body.amount_paise are deliberately ignored.
    const { data: prep, error: prepErr } = await admin.rpc('svc_payment_prepare_order', {
      p_user_id: user.id, p_booking_id: bookingId, p_idempotency_key: `${user.id}:${requestId}`
    });
    if (prepErr) {
      const notFound = prepErr.code === 'P0002';
      return json({ error: notFound ? 'Booking not found.' : 'Could not start the payment.' }, notFound ? 404 : 400);
    }
    if (!prep?.ok) return json({ code: prep?.code || 'not_payable', error: prep?.message || 'This booking cannot be paid online right now.' }, 409);
    if (prep.status === 'paid') return json({ code: 'nothing_due', error: 'This booking is already paid.' }, 409);
    if (prep.status !== 'created' && prep.status !== 'attempted') {
      return json({ code: 'order_closed', error: 'This payment attempt has closed. Start a new payment.' }, 409);
    }

    let providerOrderId = prep.provider_order_id;
    if (!providerOrderId) {
      let order;
      try {
        order = await razorpay.createOrder(deps.fetch, creds, {
          amount: prep.amount_paise, currency: prep.currency, receipt: prep.receipt, notes: { receipt: prep.receipt }
        });
      } catch {
        return json({ error: 'The payment provider is not responding. Please try again.' }, 502);
      }
      const { data: att, error: attErr } = await admin.rpc('svc_payment_attach_provider_order', {
        p_order_id: prep.order_id, p_provider_order_id: order.id, p_amount_paise: order.amount, p_currency: order.currency
      });
      if (attErr || !att?.ok) {
        console.error('[payment-gateway] orphan provider order attach failed', { order_id: prep.order_id, provider_order_id: order.id, code: attErr?.code || att?.code || 'attach_failed' });
        return json({ error: 'The payment order could not be linked to your booking. Please contact support before retrying.' }, 409);
      }
      providerOrderId = order.id;
    }
    return json({
      configured: true, provider: 'razorpay', key_id: cfg.keyId, provider_order_id: providerOrderId,
      amount_paise: prep.amount_paise, currency: prep.currency, receipt: prep.receipt
    });
  }

  // verify_checkout: signature check, then a server-to-server lookup before anything is recorded.
  const orderId = String(body.provider_order_id || '');
  const paymentId = String(body.provider_payment_id || '');
  const signature = String(body.signature || '');
  if (!(await razorpay.verifyCheckoutSignature(orderId, paymentId, signature, cfg.keySecret))) {
    return json({ verified: false, error: 'Payment could not be verified.' }, 400);
  }
  const { data: own, error: ownErr } = await admin.from('payment_gateway_orders').select('user_id').eq('provider_order_id', orderId).maybeSingle();
  if (ownErr) return json({ verified: false, error: 'Payment lookup failed temporarily. Please retry.' }, 503);
  if (!own || own.user_id !== user.id) return json({ verified: false, error: 'Payment not found.' }, 404);
  let pay;
  try {
    pay = await razorpay.fetchPayment(deps.fetch, creds, paymentId);
  } catch {
    return json({ verified: true, status: 'pending', message: 'Payment received by the provider; confirmation will follow shortly.' }, 202);
  }
  if (pay.order_id !== orderId) return json({ verified: false, error: 'Payment does not belong to this order.' }, 400);
  if (!Number.isInteger(pay.amount) || pay.amount <= 0 || !pay.currency) {
    return json({ verified: false, error: 'Payment amount or currency missing from provider response.' }, 400);
  }
  if (pay.status !== 'captured') {
    return json({ verified: true, status: 'pending', message: 'Payment is being confirmed by the provider.' }, 202);
  }
  const { data: rec, error: recErr } = await admin.rpc('svc_payment_record_event', {
    p_provider: 'razorpay', p_event_id: `checkout:${pay.id}`, p_event_type: 'checkout.verified',
    p_provider_order_id: pay.order_id, p_provider_payment_id: pay.id, p_amount_paise: pay.amount, p_currency: pay.currency,
    p_payment_status: pay.status, p_signature_verified: true,
    p_payload_sha256: await razorpay.sha256Hex(JSON.stringify(pay))
  });
  if (recErr) return json({ verified: true, status: 'pending', message: 'Payment received; confirmation will follow shortly.' }, 202);
  const outcome = rec?.outcome;
  const paid = outcome === 'applied' || outcome === 'already_applied';
  return json({ verified: true, status: paid ? 'paid' : 'review', outcome: paid ? 'paid' : 'needs_review' }, paid ? 200 : 202);
}

async function handleWebhook(req, deps) {
  if (req.method !== 'POST') return json({ error: 'POST required.' }, 405);
  const cfg = paymentConfig(deps.getEnv);
  // The webhook stays active whenever its secret is set, even if new checkouts are switched off,
  // so a payment already in flight is still recorded.
  if (!cfg.webhookSecret) return json({ error: 'Webhook not configured.' }, 503);
  if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ error: 'Payload too large.' }, 413);
  let raw;
  try {
    raw = await req.text();
  } catch {
    return json({ error: 'Unable to read request body.' }, 400);
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return json({ error: 'Payload too large.' }, 413);

  const signature = req.headers.get('X-Razorpay-Signature') || '';
  if (!(await razorpay.verifyWebhookSignature(raw, signature, cfg.webhookSecret))) {
    // Not stored: an unsigned message must never claim a provider event id.
    return json({ error: 'Invalid signature.' }, 401);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON.' }, 400);
  }
  const payloadSha = await razorpay.sha256Hex(raw);
  const headerId = String(req.headers.get('X-Razorpay-Event-Id') || '').trim();
  const eventId = /^[A-Za-z0-9_:-]{3,200}$/.test(headerId) ? headerId : `sha256:${payloadSha}`;
  const evt = razorpay.parseWebhookEvent(body);

  const admin = serviceClient(deps);
  if (!admin) return json({ error: 'Payment service is not configured.' }, 503);
  const { data, error } = await admin.rpc('svc_payment_record_event', {
    p_provider: 'razorpay', p_event_id: eventId, p_event_type: evt.type, p_provider_order_id: evt.orderId,
    p_provider_payment_id: evt.paymentId, p_amount_paise: evt.amount, p_currency: evt.currency,
    p_payment_status: evt.status, p_signature_verified: true, p_payload_sha256: payloadSha
  });
  // A database error returns 500 so the provider retries; the event id makes the retry safe.
  if (error) return json({ received: false }, 500);
  return json({ received: true, outcome: data?.outcome || null });
}
