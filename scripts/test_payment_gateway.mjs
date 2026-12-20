// Implementation-level checks for the payment-gateway Edge Function (handler + Razorpay adapter) and the
// step 60/61 SQL files. Uses mocks only: no provider, database or network is contacted.
// The database behaviour itself is exercised by the PGlite simulation (not part of this script).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handlePaymentGatewayRequest, paymentConfig } from '../supabase/functions/payment-gateway/handler.ts';
import * as rz from '../supabase/functions/payment-gateway/razorpay.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n`, err);
    process.exitCode = 1;
  }
}

// Test-only values generated per run (not real credentials).
const KEY_ID = 'rzp_test_' + crypto.randomBytes(6).toString('hex');
const KEY_SECRET = crypto.randomBytes(16).toString('hex');
const WH_SECRET = crypto.randomBytes(16).toString('hex');
const USER = '11111111-1111-4111-8111-111111111111';
const BOOKING = '22222222-2222-4222-8222-222222222222';
const hmac = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('hex');

function makeDeps({ env = {}, rpc = {}, orderOwner = USER, provider = {}, user = { id: USER } } = {}) {
  const calls = { rpc: [], fetch: [] };
  const fullEnv = {
    SUPABASE_URL: 'https://example.supabase.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
    PAYMENTS_ENABLED: 'true', PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: KEY_ID, RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WH_SECRET, ...env
  };
  const client = {
    auth: { getUser: async () => (user ? { data: { user }, error: null } : { data: { user: null }, error: new Error('bad') }) },
    rpc: async (name, args) => {
      calls.rpc.push({ name, args });
      const h = rpc[name];
      return h ? h(args) : { data: null, error: { message: 'unexpected rpc ' + name } };
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: orderOwner ? { user_id: orderOwner } : null }) }) }) })
  };
  const deps = {
    getEnv: (k) => fullEnv[k],
    createClient: () => client,
    checkRateLimit: () => true,
    fetch: async (url, init) => {
      calls.fetch.push({ url, init });
      if (url.endsWith('/orders')) return provider.order ? provider.order(JSON.parse(init.body)) : new Response('{}', { status: 500 });
      if (url.includes('/payments/')) return provider.payment ? provider.payment(url) : new Response('{}', { status: 500 });
      return new Response('{}', { status: 404 });
    }
  };
  return { deps, calls };
}
const post = (body, { path = '', auth = 'Bearer token', headers = {} } = {}) =>
  new Request('https://example.supabase.test/functions/v1/payment-gateway' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}), ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
const bodyOf = async (res) => JSON.parse(await res.text());

// ── Adapter ─────────────────────────────────────────────────────────────────
await test('webhook signature: valid HMAC accepted, tampered body or wrong secret refused', async () => {
  const raw = JSON.stringify({ event: 'payment.captured' });
  const sig = hmac(WH_SECRET, raw);
  assert.equal(await rz.verifyWebhookSignature(raw, sig, WH_SECRET), true);
  assert.equal(await rz.verifyWebhookSignature(raw + ' ', sig, WH_SECRET), false);
  assert.equal(await rz.verifyWebhookSignature(raw, hmac('other', raw), WH_SECRET), false);
  assert.equal(await rz.verifyWebhookSignature(raw, '', WH_SECRET), false);
  assert.equal(await rz.verifyWebhookSignature(raw, sig, ''), false);
});
await test('checkout signature: HMAC(order_id|payment_id, key secret)', async () => {
  const sig = hmac(KEY_SECRET, 'order_ABC123456|pay_XYZ987654');
  assert.equal(await rz.verifyCheckoutSignature('order_ABC123456', 'pay_XYZ987654', sig, KEY_SECRET), true);
  assert.equal(await rz.verifyCheckoutSignature('order_ABC123456', 'pay_OTHER9876', sig, KEY_SECRET), false);
  assert.equal(await rz.verifyCheckoutSignature('order_ABC123456', 'pay_XYZ987654', sig, 'wrong'), false);
  assert.equal(await rz.verifyCheckoutSignature('bad id', 'pay_XYZ987654', sig, KEY_SECRET), false);
});
await test('constant-time comparison rejects different lengths and case-folds hex', () => {
  assert.equal(rz.timingSafeEqualHex('abcd', 'ABCD'), true);
  assert.equal(rz.timingSafeEqualHex('abcd', 'abc'), false);
  assert.equal(rz.timingSafeEqualHex('', ''), false);
});
await test('webhook parser keeps only well-formed ids', () => {
  const e = rz.parseWebhookEvent({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_AAAAAA1', order_id: 'order_BBBBBB1', amount: 449900, currency: 'INR', status: 'captured' } } } });
  assert.deepEqual(e, { type: 'payment.captured', orderId: 'order_BBBBBB1', paymentId: 'pay_AAAAAA1', amount: 449900, currency: 'INR', status: 'captured' });
  const bad = rz.parseWebhookEvent({ event: 'x', payload: { payment: { entity: { id: "pay_1'; drop", order_id: '../../x' } } } });
  assert.equal(bad.paymentId, null);
  assert.equal(bad.orderId, null);
});

// ── Configuration ───────────────────────────────────────────────────────────
await test('OFF by default: no flag or missing secrets → not ready, names of missing secrets only', () => {
  const off = paymentConfig(() => undefined);
  assert.equal(off.checkoutReady, false);
  assert.deepEqual(off.missing, ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']);
  const noFlag = paymentConfig((k) => ({ RAZORPAY_KEY_ID: 'a', RAZORPAY_KEY_SECRET: 'b', RAZORPAY_WEBHOOK_SECRET: 'c' })[k]);
  assert.equal(noFlag.checkoutReady, false);
});
await test('create_order while disabled → 503 payments_not_configured; nothing called', async () => {
  const { deps, calls } = makeDeps({ env: { PAYMENTS_ENABLED: 'false' } });
  const res = await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'req-00000001' }), deps);
  assert.equal(res.status, 503);
  assert.equal((await bodyOf(res)).code, 'payments_not_configured');
  assert.equal(calls.rpc.length + calls.fetch.length, 0);
});
await test('config action never returns a secret', async () => {
  const { deps } = makeDeps();
  const res = await handlePaymentGatewayRequest(post({ action: 'config' }), deps);
  const text = await res.text();
  assert.ok(text.includes(KEY_ID));
  assert.ok(!text.includes(KEY_SECRET) && !text.includes(WH_SECRET));
});
await test('customer actions need a verified sign-in', async () => {
  const { deps } = makeDeps({ user: null });
  assert.equal((await handlePaymentGatewayRequest(post({ action: 'create_order' }, { auth: '' }), deps)).status, 401);
  assert.equal((await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'req-00000001' }), deps)).status, 401);
});

// ── create_order ────────────────────────────────────────────────────────────
await test('create_order uses the database amount, ignores a browser amount, attaches the provider order', async () => {
  const { deps, calls } = makeDeps({
    rpc: {
      svc_payment_prepare_order: () => ({ data: { ok: true, order_id: 'o1', receipt: 'AT-PAY-1', amount_paise: 449900, currency: 'INR', provider_order_id: null, status: 'created' } }),
      svc_payment_attach_provider_order: (a) => ({ data: { ok: a.p_amount_paise === 449900 && a.p_provider_order_id === 'order_NEW00001' } })
    },
    provider: { order: (b) => new Response(JSON.stringify({ id: 'order_NEW00001', amount: b.amount, currency: b.currency }), { status: 200 }) }
  });
  const res = await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'req-00000001', amount: 1, amount_paise: 1 }), deps);
  const b = await bodyOf(res);
  assert.equal(res.status, 200);
  assert.equal(b.amount_paise, 449900);
  assert.equal(b.provider_order_id, 'order_NEW00001');
  assert.equal(JSON.parse(calls.fetch[0].init.body).amount, 449900);
  assert.equal(calls.rpc[0].args.p_user_id, USER);
  assert.equal(calls.rpc[0].args.p_idempotency_key, `${USER}:req-00000001`);
  assert.ok(!('p_amount_paise' in calls.rpc[0].args));
  assert.ok(!JSON.stringify(b).includes(KEY_SECRET));
});
await test('create_order: provider returns a different amount → refused', async () => {
  const { deps } = makeDeps({
    rpc: {
      svc_payment_prepare_order: () => ({ data: { ok: true, order_id: 'o1', receipt: 'R', amount_paise: 449900, currency: 'INR', provider_order_id: null, status: 'created' } }),
      svc_payment_attach_provider_order: () => ({ data: { ok: false, code: 'amount_mismatch' } })
    },
    provider: { order: () => new Response(JSON.stringify({ id: 'order_NEW00002', amount: 100, currency: 'INR' }), { status: 200 }) }
  });
  assert.equal((await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'req-00000002' }), deps)).status, 409);
});
await test('create_order: closed or paid orders are not reopened; not-payable bookings get 409', async () => {
  for (const status of ['paid', 'failed', 'needs_review', 'expired']) {
    const { deps, calls } = makeDeps({ rpc: { svc_payment_prepare_order: () => ({ data: { ok: true, order_id: 'o', receipt: 'R', amount_paise: 1, currency: 'INR', provider_order_id: 'order_OLD00001', status } }) } });
    const res = await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'req-00000003' }), deps);
    assert.equal(res.status, 409, status);
    assert.equal(calls.fetch.length, 0);
  }
  const { deps } = makeDeps({ rpc: { svc_payment_prepare_order: () => ({ data: { ok: false, code: 'not_payable' } }) } });
  assert.equal((await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'req-00000004' }), deps)).status, 409);
});
await test('create_order validates ids', async () => {
  const { deps, calls } = makeDeps();
  assert.equal((await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: "x' or 1=1", request_id: 'req-00000005' }), deps)).status, 400);
  assert.equal((await handlePaymentGatewayRequest(post({ action: 'create_order', booking_id: BOOKING, request_id: 'x' }), deps)).status, 400);
  assert.equal(calls.rpc.length, 0);
});

// ── verify_checkout ─────────────────────────────────────────────────────────
const sigFor = (o, p) => hmac(KEY_SECRET, `${o}|${p}`);
await test('verify_checkout: bad signature → 400 and nothing recorded', async () => {
  const { deps, calls } = makeDeps();
  const res = await handlePaymentGatewayRequest(post({ action: 'verify_checkout', provider_order_id: 'order_AAAAAA1', provider_payment_id: 'pay_BBBBBB1', signature: 'f'.repeat(64) }), deps);
  assert.equal(res.status, 400);
  assert.equal(calls.rpc.length + calls.fetch.length, 0);
});
await test("verify_checkout: valid signature but someone else's order → 404", async () => {
  const { deps, calls } = makeDeps({ orderOwner: '99999999-9999-4999-8999-999999999999' });
  const res = await handlePaymentGatewayRequest(post({ action: 'verify_checkout', provider_order_id: 'order_AAAAAA1', provider_payment_id: 'pay_BBBBBB1', signature: sigFor('order_AAAAAA1', 'pay_BBBBBB1') }), deps);
  assert.equal(res.status, 404);
  assert.equal(calls.rpc.length, 0);
});
await test('verify_checkout: provider says not captured → pending, nothing recorded', async () => {
  const { deps, calls } = makeDeps({ provider: { payment: () => new Response(JSON.stringify({ id: 'pay_BBBBBB1', order_id: 'order_AAAAAA1', amount: 449900, currency: 'INR', status: 'authorized' }), { status: 200 }) } });
  const res = await handlePaymentGatewayRequest(post({ action: 'verify_checkout', provider_order_id: 'order_AAAAAA1', provider_payment_id: 'pay_BBBBBB1', signature: sigFor('order_AAAAAA1', 'pay_BBBBBB1') }), deps);
  assert.equal(res.status, 202);
  assert.equal(calls.rpc.length, 0);
});
await test('verify_checkout: captured → recorded with the PROVIDER amount and a checkout event id', async () => {
  const { deps, calls } = makeDeps({
    rpc: { svc_payment_record_event: () => ({ data: { ok: true, outcome: 'applied' } }) },
    provider: { payment: () => new Response(JSON.stringify({ id: 'pay_BBBBBB1', order_id: 'order_AAAAAA1', amount: 449900, currency: 'INR', status: 'captured' }), { status: 200 }) }
  });
  const res = await handlePaymentGatewayRequest(post({ action: 'verify_checkout', provider_order_id: 'order_AAAAAA1', provider_payment_id: 'pay_BBBBBB1', signature: sigFor('order_AAAAAA1', 'pay_BBBBBB1'), amount: 1 }), deps);
  const b = await bodyOf(res);
  assert.equal(res.status, 200);
  assert.equal(b.status, 'paid');
  const a = calls.rpc[0].args;
  assert.equal(a.p_event_id, 'checkout:pay_BBBBBB1');
  assert.equal(a.p_amount_paise, 449900);
  assert.equal(a.p_signature_verified, true);
  assert.match(a.p_payload_sha256, /^[0-9a-f]{64}$/);
});

// ── webhook ─────────────────────────────────────────────────────────────────
const hook = (obj, { sig, id = 'evt_TEST0001' } = {}) => {
  const raw = JSON.stringify(obj);
  return post(raw, { path: '/webhook', auth: '', headers: { 'X-Razorpay-Signature': sig ?? hmac(WH_SECRET, raw), 'X-Razorpay-Event-Id': id } });
};
const captured = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_WWWWWW1', order_id: 'order_WWWWWW1', amount: 449900, currency: 'INR', status: 'captured' } } } };
await test('webhook: bad signature → 401 and NOTHING is stored (no event-id squatting)', async () => {
  const { deps, calls } = makeDeps();
  const res = await handlePaymentGatewayRequest(hook(captured, { sig: 'a'.repeat(64) }), deps);
  assert.equal(res.status, 401);
  assert.equal(calls.rpc.length, 0);
});
await test('webhook: signed event recorded once with provider event id and payload hash', async () => {
  const { deps, calls } = makeDeps({ rpc: { svc_payment_record_event: () => ({ data: { ok: true, outcome: 'applied' } }) } });
  const res = await handlePaymentGatewayRequest(hook(captured), deps);
  assert.equal(res.status, 200);
  const a = calls.rpc[0].args;
  assert.equal(a.p_event_id, 'evt_TEST0001');
  assert.equal(a.p_provider_order_id, 'order_WWWWWW1');
  assert.equal(a.p_amount_paise, 449900);
  assert.equal(a.p_signature_verified, true);
  assert.equal(a.p_payload_sha256, crypto.createHash('sha256').update(JSON.stringify(captured)).digest('hex'));
});
await test('webhook: database error → 500 so the provider retries (retry is idempotent)', async () => {
  const { deps } = makeDeps({ rpc: { svc_payment_record_event: () => ({ data: null, error: { message: 'down' } }) } });
  assert.equal((await handlePaymentGatewayRequest(hook(captured), deps)).status, 500);
});
await test('webhook: works while new checkouts are switched off (in-flight payments still recorded)', async () => {
  const { deps } = makeDeps({ env: { PAYMENTS_ENABLED: 'false' }, rpc: { svc_payment_record_event: () => ({ data: { ok: true, outcome: 'applied' } }) } });
  assert.equal((await handlePaymentGatewayRequest(hook(captured), deps)).status, 200);
});
await test('webhook: without a webhook secret → 503', async () => {
  const { deps } = makeDeps({ env: { RAZORPAY_WEBHOOK_SECRET: '' } });
  assert.equal((await handlePaymentGatewayRequest(hook(captured), deps)).status, 503);
});

// ── Static safety checks ────────────────────────────────────────────────────
await test('no payment secret is referenced in frontend code or VITE_ variables', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(path.join(ROOT, 'src')).filter((f) => /\.(js|jsx|ts|tsx)$/.test(f))) {
    const t = fs.readFileSync(f, 'utf8');
    assert.ok(!/RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|VITE_RAZORPAY|SERVICE_ROLE_KEY/.test(t), f);
  }
  const envEx = fs.existsSync(path.join(ROOT, '.env.example')) ? read('.env.example') : '';
  assert.ok(!/VITE_[A-Z_]*(SECRET|RAZORPAY)/.test(envEx));
});
await test('step 60 SQL: OFF by default, service-only functions, idempotent ledger key, no browser grants', () => {
  const sql = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql');
  assert.match(sql, /online_payments_enabled boolean not null default false/);
  assert.match(sql, /'gw:' \|\| p_order\.provider \|\| ':' \|\| p_provider_payment_id/);
  assert.match(sql, /grant execute on function public\.svc_payment_record_event\([^)]*\) to service_role;/);
  assert.ok(!/grant execute on function public\.svc_[^;]*to (anon|authenticated)/.test(sql));
  assert.ok(!/\b(drop table|truncate|delete from)\b/i.test(sql));
  assert.match(sql, /Unsigned notifications are refused WITHOUT storing their event id/);
  assert.match(read('supabase/config.toml'), /\[functions\.payment-gateway\]\s*\nverify_jwt = false/);
});
await test('step 60R keeps payment history when any exists; 61 checks P-01..P-11', () => {
  const rb = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/60R_ONLINE_PAYMENT_GATEWAY_ROLLBACK.sql');
  assert.match(rb, /if v_rows = 0 then/);
  assert.ok(!/delete from|truncate/i.test(rb));
  const v = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/61_ONLINE_PAYMENT_GATEWAY_VERIFICATION.sql');
  for (let i = 1; i <= 11; i++) assert.match(v, new RegExp(`'P-${String(i).padStart(2, '0')} `));
  assert.ok(!/\b(insert|update|delete|drop|alter|create)\b\s+(into|table|from|function)/i.test(v));
});

console.log(`\n${passed} passed, ${failed} failed`);
