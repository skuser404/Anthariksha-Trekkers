// Implementation-level checks for the whatsapp-messaging Edge Function handler.
// Uses mocks only: no Meta, Supabase or network call is made.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleWhatsAppRequest, whatsappConfig, verifyMetaSignature, parseWebhook, buildTemplatePayload, timingSafeEqual
} from '../supabase/functions/whatsapp-messaging/handler.ts';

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
const ACCESS = 'test-access-' + crypto.randomBytes(12).toString('hex');
const APP_SECRET = crypto.randomBytes(16).toString('hex');
const VERIFY = 'verify-' + crypto.randomBytes(8).toString('hex');
const DISPATCH = 'dispatch-' + crypto.randomBytes(12).toString('hex');
const sign = (raw, secret = APP_SECRET) => 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
const BASE = 'https://example.supabase.test/functions/v1/whatsapp-messaging';

function makeDeps({ env = {}, rpc = {}, graph = null } = {}) {
  const calls = { rpc: [], fetch: [] };
  const fullEnv = {
    SUPABASE_URL: 'https://example.supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'service',
    WHATSAPP_ENABLED: 'true', WHATSAPP_ACCESS_TOKEN: ACCESS, WHATSAPP_APP_SECRET: APP_SECRET,
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: VERIFY, WHATSAPP_DISPATCH_TOKEN: DISPATCH, ...env
  };
  const deps = {
    getEnv: (k) => fullEnv[k],
    createClient: () => ({
      rpc: async (fn, args) => {
        calls.rpc.push({ fn, args });
        if (rpc[fn]) return rpc[fn](args);
        return { data: { ok: true }, error: null };
      }
    }),
    fetch: async (url, init) => {
      calls.fetch.push({ url, init });
      const g = graph ? graph(calls.fetch.length, url, init) : { status: 200, body: { messages: [{ id: 'wamid.TEST' + calls.fetch.length }] } };
      if (g.throw) throw new Error('network');
      return new Response(JSON.stringify(g.body), { status: g.status, headers: { 'Content-Type': 'application/json' } });
    }
  };
  return { deps, calls };
}
const post = (route, body, headers = {}) => {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request(`${BASE}/${route}`, { method: 'POST', body: raw, headers: { 'Content-Type': 'application/json', ...headers } });
};

const statusBody = (status, extra = {}) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: '1', changes: [{ field: 'messages', value: { statuses: [{ id: 'wamid.ABC123', status, timestamp: '1765800000', recipient_id: '919876543210', ...extra }] } }] }]
});
const inboundBody = (text, from = '919876543210') => ({
  object: 'whatsapp_business_account',
  entry: [{ id: '1', changes: [{ field: 'messages', value: { messages: [{ from, id: 'wamid.IN' + text.length, type: 'text', text: { body: text } }] } }] }]
});

// ── Configuration ───────────────────────────────────────────────────────────
await test('config: off unless WHATSAPP_ENABLED=true and every secret is set; names only, never values', () => {
  const off = whatsappConfig(() => undefined);
  assert.equal(off.sendingReady, false);
  assert.deepEqual(off.missing.sort(), ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_APP_SECRET', 'WHATSAPP_DISPATCH_TOKEN', 'WHATSAPP_WEBHOOK_VERIFY_TOKEN']);
  const half = whatsappConfig((k) => ({ WHATSAPP_ENABLED: 'yes', WHATSAPP_ACCESS_TOKEN: 'x', WHATSAPP_APP_SECRET: 'y', WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'z', WHATSAPP_DISPATCH_TOKEN: 'w' })[k]);
  assert.equal(half.sendingReady, false, '"yes" is not "true"');
});

await test('timing-safe compare rejects empty and different values', () => {
  assert.equal(timingSafeEqual('', ''), false);
  assert.equal(timingSafeEqual('abc', 'abd'), false);
  assert.equal(timingSafeEqual('abc', 'abc'), true);
});

// ── Subscription check ──────────────────────────────────────────────────────
await test('GET webhook: answers the challenge only with the right verify token', async () => {
  const { deps } = makeDeps();
  const ok = await handleWhatsAppRequest(new Request(`${BASE}/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=12345`), deps);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), '12345');
  const bad = await handleWhatsAppRequest(new Request(`${BASE}/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345`), deps);
  assert.equal(bad.status, 403);
  const xss = await handleWhatsAppRequest(new Request(`${BASE}/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=%3Cscript%3E`), deps);
  assert.equal(xss.status, 403, 'a challenge with markup is not echoed');
  const { deps: none } = makeDeps({ env: { WHATSAPP_WEBHOOK_VERIFY_TOKEN: '' } });
  assert.equal((await handleWhatsAppRequest(new Request(`${BASE}/webhook?hub.mode=subscribe&hub.verify_token=&hub.challenge=1`), none)).status, 503);
});

// ── Signed notifications ────────────────────────────────────────────────────
await test('POST webhook: unsigned or wrongly signed bodies are refused and nothing is recorded', async () => {
  const { deps, calls } = makeDeps();
  const raw = JSON.stringify(statusBody('delivered'));
  assert.equal((await handleWhatsAppRequest(post('webhook', raw), deps)).status, 401);
  assert.equal((await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw, 'other-secret') }), deps)).status, 401);
  assert.equal((await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw + ' ') }), deps)).status, 401);
  assert.equal(calls.rpc.length, 0);
  assert.equal(await verifyMetaSignature(raw, sign(raw), APP_SECRET), true);
});

await test('POST webhook: a delivered status is recorded with an idempotent event id and the payload hash', async () => {
  const { deps, calls } = makeDeps();
  const raw = JSON.stringify(statusBody('delivered'));
  const res = await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw) }), deps);
  assert.equal(res.status, 200);
  const c = calls.rpc.find((x) => x.fn === 'svc_whatsapp_record_status');
  assert.equal(c.args.p_provider_message_id, 'wamid.ABC123');
  assert.equal(c.args.p_status, 'delivered');
  assert.equal(c.args.p_provider_event_id, 'wamid.ABC123:delivered:1765800000');
  assert.match(c.args.p_payload_sha256, /^[0-9a-f]{64}$/);
  assert.equal(c.args.p_occurred_at, new Date(1765800000 * 1000).toISOString());
});

await test('POST webhook: a failed status carries the error code', async () => {
  const { deps, calls } = makeDeps();
  const raw = JSON.stringify(statusBody('failed', { errors: [{ code: 131026, title: 'Message undeliverable' }] }));
  await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw) }), deps);
  assert.equal(calls.rpc[0].args.p_error_code, '131026');
});

await test('POST webhook: STOP withdraws marketing consent; other replies are ignored and never stored', async () => {
  const { deps, calls } = makeDeps();
  for (const word of ['STOP', 'Stop.', 'unsubscribe', 'Opt out']) {
    const raw = JSON.stringify(inboundBody(word));
    const r = await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw) }), deps);
    assert.equal(r.status, 200);
  }
  const opt = calls.rpc.filter((x) => x.fn === 'svc_whatsapp_record_opt_out');
  assert.equal(opt.length, 4);
  assert.equal(opt[0].args.p_from, '+919876543210');
  const before = calls.rpc.length;
  const raw = JSON.stringify(inboundBody('Please cancel my booking, my phone is 9876543210'));
  const r = await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw) }), deps);
  assert.equal(calls.rpc.length, before, 'an ordinary reply makes no database call');
  assert.equal((await r.json()).inbound_ignored, 1);
  assert.ok(!JSON.stringify(calls.rpc).includes('Please cancel'), 'message text never reaches the database');
});

await test('POST webhook: a database error returns 500 so Meta retries', async () => {
  const { deps } = makeDeps({ rpc: { svc_whatsapp_record_status: () => ({ data: null, error: { message: 'down' } }) } });
  const raw = JSON.stringify(statusBody('read'));
  assert.equal((await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw) }), deps)).status, 500);
});

await test('POST webhook: invalid JSON (correctly signed) is refused; oversized bodies are refused', async () => {
  const { deps } = makeDeps();
  const raw = '{not json';
  assert.equal((await handleWhatsAppRequest(post('webhook', raw, { 'X-Hub-Signature-256': sign(raw) }), deps)).status, 400);
  const big = 'x'.repeat(600_000);
  assert.equal((await handleWhatsAppRequest(post('webhook', big, { 'X-Hub-Signature-256': sign(big) }), deps)).status, 413);
});

await test('parseWebhook ignores malformed ids and numbers', () => {
  const p = parseWebhook({ entry: [{ changes: [{ value: {
    statuses: [{ id: '<x>', status: 'read' }, { id: 'wamid.OK1', status: 'read', timestamp: 'abc' }],
    messages: [{ from: '12', id: 'wamid.X', text: { body: 'STOP' } }, { from: '919876543210', id: 'wamid.Y', button: { text: 'Stop' } }]
  } }] }] });
  assert.equal(p.statuses.length, 1);
  assert.equal(p.statuses[0].occurredAt, null);
  assert.equal(p.optOuts.length, 1, 'a too-short number is ignored; a STOP button is honoured');
});

// ── Dispatch (outbox sender) ────────────────────────────────────────────────
const claim = (messages, extra = {}) => ({
  svc_whatsapp_claim: () => ({ data: { enabled: true, phone_number_id: '123456789012345', graph_api_version: 'v21.0', messages, ...extra }, error: null })
});
const M1 = { id: 'm1', to: '+919876543210', language: 'en', template_name: 'booking_received_v1', parameters: ['Asha', 'AT-ENQ-1'], audience: 'customer', purpose: 'transactional' };

await test('dispatch: needs its own token; never the service key or nothing', async () => {
  const { deps, calls } = makeDeps({ rpc: claim([M1]) });
  assert.equal((await handleWhatsAppRequest(post('dispatch', {}), deps)).status, 401);
  assert.equal((await handleWhatsAppRequest(post('dispatch', {}, { Authorization: 'Bearer service' }), deps)).status, 401);
  assert.equal(calls.rpc.length, 0);
  assert.equal((await handleWhatsAppRequest(new Request(`${BASE}/dispatch`), deps)).status, 405);
});

await test('dispatch: switched off -> nothing is claimed or sent', async () => {
  const { deps, calls } = makeDeps({ env: { WHATSAPP_ENABLED: 'false' }, rpc: claim([M1]) });
  const r = await (await handleWhatsAppRequest(post('dispatch', {}, { Authorization: `Bearer ${DISPATCH}` }), deps)).json();
  assert.equal(r.enabled, false);
  assert.equal(calls.rpc.length, 0);
  assert.equal(calls.fetch.length, 0);
  const { deps: d2, calls: c2 } = makeDeps({ rpc: { svc_whatsapp_claim: () => ({ data: { enabled: false, messages: [] }, error: null }) } });
  const r2 = await (await handleWhatsAppRequest(post('dispatch', {}, { Authorization: `Bearer ${DISPATCH}` }), d2)).json();
  assert.equal(r2.enabled, false, 'the admin switch in the database also stops sending');
  assert.equal(c2.fetch.length, 0);
});

await test('dispatch: sends a template message and marks it sent (accepted), never delivered', async () => {
  const { deps, calls } = makeDeps({ rpc: claim([M1]) });
  const r = await (await handleWhatsAppRequest(post('dispatch', { limit: 5 }, { Authorization: `Bearer ${DISPATCH}` }), deps)).json();
  assert.deepEqual(r, { enabled: true, claimed: 1, accepted: 1, retry: 0, failed: 0 });
  assert.equal(calls.rpc[0].args.p_limit, 5);
  const f = calls.fetch[0];
  assert.equal(f.url, 'https://graph.facebook.com/v21.0/123456789012345/messages');
  assert.equal(f.init.headers.Authorization, `Bearer ${ACCESS}`);
  const payload = JSON.parse(f.init.body);
  assert.equal(payload.to, '919876543210');
  assert.equal(payload.type, 'template');
  assert.deepEqual(payload.template.components[0].parameters.map((p) => p.text), ['Asha', 'AT-ENQ-1']);
  const sent = calls.rpc.find((x) => x.fn === 'svc_whatsapp_mark_sent');
  assert.equal(sent.args.p_provider_message_id, 'wamid.TEST1');
  assert.ok(!calls.rpc.some((x) => /delivered/.test(JSON.stringify(x.args))), 'delivery is only recorded from Meta callbacks');
  assert.ok(!JSON.stringify(r).includes(ACCESS));
});

await test('dispatch: rate limits and server errors are retried; a rejected template fails; the token never reaches the database', async () => {
  const msgs = [M1, { ...M1, id: 'm2' }, { ...M1, id: 'm3' }, { ...M1, id: 'm4' }];
  const answers = [
    { status: 429, body: { error: { code: 130429, message: 'Rate limit hit' } } },
    { status: 500, body: {} },
    { status: 400, body: { error: { code: 132001, message: 'Template name does not exist in the translation' } } },
    { throw: true }
  ];
  const { deps, calls } = makeDeps({ rpc: claim(msgs), graph: (n) => answers[n - 1] });
  const r = await (await handleWhatsAppRequest(post('dispatch', {}, { Authorization: `Bearer ${DISPATCH}` }), deps)).json();
  assert.deepEqual(r, { enabled: true, claimed: 4, accepted: 0, retry: 3, failed: 1 });
  const marks = calls.rpc.filter((x) => x.fn === 'svc_whatsapp_mark_failed').map((x) => [x.args.p_message_id, x.args.p_error_code, x.args.p_retryable]);
  assert.deepEqual(marks, [['m1', '130429', true], ['m2', '500', true], ['m3', '132001', false], ['m4', 'network', true]]);
  assert.ok(!JSON.stringify(calls.rpc).includes(ACCESS));
});

await test('dispatch: missing phone number id / API version -> retried later, nothing sent', async () => {
  const { deps, calls } = makeDeps({ rpc: claim([M1], { phone_number_id: null }) });
  const r = await (await handleWhatsAppRequest(post('dispatch', {}, { Authorization: `Bearer ${DISPATCH}` }), deps)).json();
  assert.equal(r.retry, 1);
  assert.equal(calls.fetch.length, 0);
  assert.equal(calls.rpc.find((x) => x.fn === 'svc_whatsapp_mark_failed').args.p_error_code, 'not_configured');
});

await test('template payload without variables has no components', () => {
  const p = buildTemplatePayload({ to: '+919876543210', template_name: 'hello_v1', parameters: [] });
  assert.equal(p.template.components, undefined);
  assert.equal(p.template.language.code, 'en');
});

// ── Static checks on the function files ─────────────────────────────────────
await test('function files: no hard-coded secrets, no console logging of numbers or tokens, verify_jwt documented', () => {
  const h = read('supabase/functions/whatsapp-messaging/handler.ts');
  const i = read('supabase/functions/whatsapp-messaging/index.ts');
  assert.ok(!/console\.(log|info|warn|error)/.test(h + i), 'no logging');
  assert.ok(!/EAA[A-Za-z0-9]{20,}/.test(h + i), 'no Meta token pattern');
  assert.ok(!/\+?91[0-9]{10}/.test(h + i), 'no phone numbers in code');
  assert.match(read('supabase/config.toml'), /\[functions\.whatsapp-messaging\]\s*\nverify_jwt = false/);
  assert.match(read('supabase/functions/whatsapp-messaging/README.md'), /prepared, not deployed, OFF by default/);
});

console.log(`\n${passed} passed, ${failed} failed`);
