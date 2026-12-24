#!/usr/bin/env node
/**
 * scripts/test_booking_payment_journey.mjs — End-to-end handler-level sandbox test
 * for the booking -> payment -> verification -> webhook -> replay -> cancellation PDF journey.
 * Uses strictly synthetic test data and mocked Razorpay / Supabase RPCs (zero real payments).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { handlePaymentGatewayRequest } from '../supabase/functions/payment-gateway/handler.ts';
import { handleWhatsAppRequest } from '../supabase/functions/whatsapp-messaging/handler.ts';
import { generateBookingPdfDocument } from '../src/lib/pdfDocument.js';

const KEY_SECRET = 'rzp_test_synthetic_secret_0001';
const WH_SECRET = 'whsec_synthetic_test_0001';
const ORIGIN = 'https://antharikshatrekkers.com';
const BOOKING_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER = '33333333-3333-4333-8333-333333333333';

const hmac = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('hex');

function makeEnv(overrides = {}) {
  const e = {
    ALLOWED_ORIGINS: ORIGIN,
    SUPABASE_URL: 'https://sandbox.invalid',
    SUPABASE_ANON_KEY: 'anon-test',
    SUPABASE_SERVICE_ROLE_KEY: 'srv-test',
    PAYMENTS_ENABLED: 'true',
    PAYMENT_PROVIDER: 'razorpay',
    RAZORPAY_KEY_ID: 'rzp_test_123456',
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WH_SECRET,
    WHATSAPP_ENABLED: 'true',
    WHATSAPP_ACCESS_TOKEN: 'wa_access_test_01',
    WHATSAPP_APP_SECRET: 'wa_test_secret_01',
    WHATSAPP_DISPATCH_TOKEN: 'wa_dispatch_test_01',
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'wa_verify_test_01',
    ...overrides,
  };
  return (k) => e[k] || '';
}

const seenEvents = new Set();
const rpcCalls = [];
function makeSupabaseMock({ ownerId = USER_ID, serverDuePaise = 354900 } = {}) {
  return () => ({
    auth: {
      getUser: async (tok) => (tok === 'valid-jwt' ? { data: { user: { id: USER_ID } }, error: null } : { data: { user: null }, error: { message: 'bad token' } }),
    },
    from: (table) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => (table === 'payment_gateway_orders' ? { data: { user_id: ownerId }, error: null } : { data: null, error: null }),
        }),
      }),
    }),
    rpc: async (name, params) => {
      rpcCalls.push({ name, params });
      if (name === 'svc_payment_prepare_order') {
        return { data: { ok: true, status: 'created', order_id: 'ord_db_1', amount_paise: serverDuePaise, currency: 'INR', receipt: 'AT-RCP-1', provider_order_id: null }, error: null };
      }
      if (name === 'svc_payment_attach_provider_order') {
        return { data: { ok: true }, error: null };
      }
      if (name === 'svc_payment_record_event') {
        if (seenEvents.has(params.p_event_id)) return { data: { outcome: 'already_applied' }, error: null };
        seenEvents.add(params.p_event_id);
        return { data: { outcome: 'applied' }, error: null };
      }
      return { data: null, error: null };
    },
  });
}

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}\n  ${err?.stack || err}`);
  }
}

await check('1. CORS rejects unapproved origins and never emits wildcard *', async () => {
  const req = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'config' }),
  });
  const res = await handlePaymentGatewayRequest(req, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
});

await check('2. config rejects invalid JWT and chunked oversized customer body (UTF-8 cap)', async () => {
  const badJwt = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: ORIGIN, Authorization: 'Bearer bad-jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'config' }),
  });
  const res1 = await handlePaymentGatewayRequest(badJwt, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch });
  assert.equal(res1.status, 401);

  const bigBody = JSON.stringify({ action: 'config', pad: 'a'.repeat(260_000) });
  const bigReq = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: ORIGIN, Authorization: 'Bearer valid-jwt', 'Content-Type': 'application/json' },
    body: bigBody,
  });
  const res2 = await handlePaymentGatewayRequest(bigReq, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch });
  assert.equal(res2.status, 413);
});

await check('3. create_order ignores tampered browser amount and uses DB amount_paise', async () => {
  let capturedRazorpayAmount = null;
  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    capturedRazorpayAmount = body.amount;
    return new Response(JSON.stringify({ id: 'order_RzpTest01', amount: body.amount, currency: 'INR' }), { status: 200 });
  };
  const req = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: ORIGIN, Authorization: 'Bearer valid-jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create_order', booking_id: BOOKING_ID, request_id: 'req_12345678', amount: 100, amount_paise: 100 }),
  });
  const res = await handlePaymentGatewayRequest(req, { getEnv: makeEnv(), createClient: makeSupabaseMock({ serverDuePaise: 354900 }), fetch: mockFetch });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(capturedRazorpayAmount, 354900);
  assert.equal(json.amount_paise, 354900);
});

await check('4. verify_checkout rejects forged signature, cross-user order, and missing provider amount', async () => {
  const forged = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: ORIGIN, Authorization: 'Bearer valid-jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'verify_checkout', provider_order_id: 'order_RzpTest01', provider_payment_id: 'pay_Test00001', signature: '00'.repeat(32) }),
  });
  const r1 = await handlePaymentGatewayRequest(forged, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch });
  assert.equal(r1.status, 400);

  const goodSig = hmac(KEY_SECRET, 'order_RzpTest01|pay_Test00001');
  const crossUser = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: ORIGIN, Authorization: 'Bearer valid-jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'verify_checkout', provider_order_id: 'order_RzpTest01', provider_payment_id: 'pay_Test00001', signature: goodSig }),
  });
  const r2 = await handlePaymentGatewayRequest(crossUser, { getEnv: makeEnv(), createClient: makeSupabaseMock({ ownerId: OTHER_USER }), fetch });
  assert.equal(r2.status, 404);

  const missingAmtFetch = async () => new Response(JSON.stringify({ id: 'pay_Test00001', order_id: 'order_RzpTest01', status: 'captured', amount: null, currency: 'INR' }), { status: 200 });
  const missingAmt = new Request('https://fn.invalid/payment-gateway', {
    method: 'POST',
    headers: { Origin: ORIGIN, Authorization: 'Bearer valid-jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'verify_checkout', provider_order_id: 'order_RzpTest01', provider_payment_id: 'pay_Test00001', signature: goodSig }),
  });
  const r3 = await handlePaymentGatewayRequest(missingAmt, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch: missingAmtFetch });
  assert.equal(r3.status, 400);
});

await check('5. webhook rejects unsigned payload, applies signed event once, and deduplicates replay', async () => {
  const payload = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_wh_1', order_id: 'order_rzp_1', amount: 354900, currency: 'INR', status: 'captured' } } } });
  const bad = new Request('https://fn.invalid/payment-gateway/webhook', { method: 'POST', headers: { 'X-Razorpay-Signature': 'bad' }, body: payload });
  assert.equal((await handlePaymentGatewayRequest(bad, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch })).status, 401);

  const sig = hmac(WH_SECRET, payload);
  const ev1 = new Request('https://fn.invalid/payment-gateway/webhook', { method: 'POST', headers: { 'X-Razorpay-Signature': sig, 'X-Razorpay-Event-Id': 'evt_journey_1' }, body: payload });
  const j1 = await (await handlePaymentGatewayRequest(ev1, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch })).json();
  assert.equal(j1.outcome, 'applied');

  const ev2 = new Request('https://fn.invalid/payment-gateway/webhook', { method: 'POST', headers: { 'X-Razorpay-Signature': sig, 'X-Razorpay-Event-Id': 'evt_journey_1' }, body: payload });
  const j2 = await (await handlePaymentGatewayRequest(ev2, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch })).json();
  assert.equal(j2.outcome, 'already_applied');
});

await check('6. whatsapp-messaging dispatch enforces Bearer prefix and rejects oversized body', async () => {
  const noBearer = new Request('https://fn.invalid/whatsapp-messaging/dispatch', { method: 'POST', headers: { Authorization: 'wa_dispatch_test_01' }, body: '{}' });
  assert.equal((await handleWhatsAppRequest(noBearer, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch })).status, 401);

  const bigDispatch = new Request('https://fn.invalid/whatsapp-messaging/dispatch', {
    method: 'POST',
    headers: { Authorization: 'Bearer wa_dispatch_test_01' },
    body: JSON.stringify({ pad: 'x'.repeat(520_000) }),
  });
  assert.equal((await handleWhatsAppRequest(bigDispatch, { getEnv: makeEnv(), createClient: makeSupabaseMock(), fetch })).status, 413);
});

await check('7. Cancellation & refund PDF renders clearly with pending manual finance disclosure', () => {
  const pdf = generateBookingPdfDocument({
    documentKind: 'cancellation_refund',
    bookingCode: 'AT-CANC-1',
    customerName: 'Sandbox Trekker',
    trekName: 'Kudremukh Peak',
    cancellationStatus: 'requested',
    refundStatus: 'refund_pending',
  });
  const text = Buffer.from(pdf.bytes).toString('latin1');
  assert.match(text, /%PDF-1\.4/);
  assert.match(text, /AT-CANC-1/);
  assert.match(text, /refund_pending/);
});

console.log(`\nBOOKING & PAYMENT JOURNEY SUITE: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
