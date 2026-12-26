/**
 * Razorpay provider adapter for the payment-gateway Edge Function.
 * Plain JavaScript syntax (no type annotations) so the same file runs in Deno and in local Node tests.
 * Uses Web Crypto only. Never logs or returns secrets.
 */
const API_BASE = 'https://api.razorpay.com/v1';
const enc = new TextEncoder();

export const ORDER_ID_RE = /^order_[A-Za-z0-9]{6,40}$/;
export const PAYMENT_ID_RE = /^pay_[A-Za-z0-9]{6,40}$/;
export const SIGNATURE_RE = /^[0-9a-f]{64}$/i;

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

export async function sha256Hex(message) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(message)));
}

/** Constant-time comparison of two hex strings of equal length. */
export function timingSafeEqualHex(a, b) {
  const x = String(a || '').toLowerCase();
  const y = String(b || '').toLowerCase();
  if (!x || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** Webhook: X-Razorpay-Signature = HMAC-SHA256(raw request body, webhook secret). */
export async function verifyWebhookSignature(rawBody, signature, webhookSecret) {
  if (!webhookSecret || !signature || !SIGNATURE_RE.test(String(signature))) return false;
  return timingSafeEqualHex(await hmacSha256Hex(webhookSecret, rawBody), signature);
}

/** Checkout: razorpay_signature = HMAC-SHA256(order_id + "|" + payment_id, key secret). */
export async function verifyCheckoutSignature(orderId, paymentId, signature, keySecret) {
  if (!keySecret || !ORDER_ID_RE.test(String(orderId)) || !PAYMENT_ID_RE.test(String(paymentId)) || !SIGNATURE_RE.test(String(signature))) {
    return false;
  }
  return timingSafeEqualHex(await hmacSha256Hex(keySecret, `${orderId}|${paymentId}`), signature);
}

export class ProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

const basicAuth = (keyId, keySecret) => 'Basic ' + btoa(`${keyId}:${keySecret}`);
const timeout = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

/** Creates a provider order. Amount comes from the database (outstanding balance), never from the browser. */
export async function createOrder(fetchImpl, creds, { amount, currency, receipt, notes }) {
  const res = await fetchImpl(`${API_BASE}/orders`, {
    method: 'POST',
    headers: { Authorization: basicAuth(creds.keyId, creds.keySecret), 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, currency, receipt, notes: notes || {} }),
    signal: timeout(12_000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !ORDER_ID_RE.test(String(data?.id || ''))) {
    throw new ProviderError(`Provider order request failed (HTTP ${res.status}).`, res.status);
  }
  return { id: data.id, amount: Number(data.amount), currency: String(data.currency || '') };
}

/** Server-to-server lookup of a payment (used to confirm a checkout; never trusts the browser). */
export async function fetchPayment(fetchImpl, creds, paymentId) {
  if (!PAYMENT_ID_RE.test(String(paymentId))) throw new ProviderError('Invalid payment id.', 400);
  const res = await fetchImpl(`${API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: basicAuth(creds.keyId, creds.keySecret) },
    signal: timeout(12_000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.id !== paymentId) {
    throw new ProviderError(`Provider payment lookup failed (HTTP ${res.status}).`, res.status);
  }
  return {
    id: data.id,
    order_id: data.order_id || null,
    amount: data.amount == null ? null : Number(data.amount),
    currency: String(data.currency || ''),
    status: String(data.status || '')
  };
}

/** Extracts the fields we store from a webhook body. Unknown shapes yield nulls (recorded as "ignored"). */
export function parseWebhookEvent(body) {
  const type = typeof body?.event === 'string' ? body.event.slice(0, 80) : 'unknown';
  const pay = body?.payload?.payment?.entity || null;
  const order = body?.payload?.order?.entity || null;
  const orderId = pay?.order_id || order?.id || null;
  const paymentId = pay?.id || null;
  return {
    type,
    orderId: ORDER_ID_RE.test(String(orderId || '')) ? orderId : null,
    paymentId: PAYMENT_ID_RE.test(String(paymentId || '')) ? paymentId : null,
    amount: pay?.amount != null && Number.isFinite(Number(pay.amount)) ? Number(pay.amount) : null,
    currency: typeof pay?.currency === 'string' ? pay.currency : null,
    status: typeof pay?.status === 'string' ? pay.status : null
  };
}
