/**
 * Catalogue, states, coupons, campaigns and homestays (staging step 50).
 *   npm run test:catalogue
 *
 * Local only (no network, no database):
 *   1. Static checks on migration 50, verification 51 and rollback 50R
 *      (re-runnable, nothing destructive, no secrets, server-side pricing).
 *   2. Unit tests of the admin and public helpers, bundled with esbuild with the
 *      Supabase client replaced by a recorder, so the exact RPC calls and
 *      payloads the browser sends are checked (codes only, never amounts).
 *   3. Server-render smoke tests of the five new admin screens.
 *   4. Wiring checks: admin menu, role mapping, booking enquiry, public pages.
 *
 * The database behaviour itself (98–101 checks: coupon delete/archive, price
 * tampering, RLS, states, campaigns, homestays, rollback) is tested in a
 * PostgreSQL simulation kept outside the repository. Set CATALOGUE_SQL_SIM to
 * the harness folder to run it from here as well.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL: ${name}\n  ${err?.message || err}`);
  }
}

const SQL_DIR = 'ANTHARIKSHA_STAGING_SQL';
const M50 = `${SQL_DIR}/50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql`;
const V51 = `${SQL_DIR}/51_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_VERIFICATION.sql`;
const R50 = `${SQL_DIR}/50R_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_ROLLBACK.sql`;
const stripComments = (sql) => sql.replace(/--[^\n]*/g, '');

// ── 1. SQL files ─────────────────────────────────────────────────────────────
const m50 = read(M50);
const v51 = read(V51);
const r50 = read(R50);
const m50code = stripComments(m50);
const r50code = stripComments(r50);

await test('1.1 migration 50 is re-runnable (IF NOT EXISTS / OR REPLACE / ON CONFLICT throughout)', () => {
  assert.ok(!/create table (?!if not exists)/i.test(m50code), 'every CREATE TABLE uses IF NOT EXISTS');
  assert.ok(!/create (unique )?index (?!if not exists)/i.test(m50code), 'every CREATE INDEX uses IF NOT EXISTS');
  assert.ok(!/create function/i.test(m50code), 'functions use CREATE OR REPLACE');
  // Seed data (outside function bodies) must not duplicate on a second run.
  // (string literals blanked first so a ';' inside text does not end a statement early)
  const outsideFunctions = m50code.replace(/\$\$[\s\S]*?\$\$/g, '').replace(/'(?:[^']|'')*'/g, "''");
  const seeds = [...outsideFunctions.matchAll(/insert into public\.(\w+)[\s\S]*?;/g)];
  assert.ok(seeds.length >= 8, `found ${seeds.length} seed inserts`);
  for (const m of seeds) {
    assert.ok(/on conflict|where not exists/i.test(m[0]), `insert into ${m[1]} is guarded against duplicates`);
  }
});

await test('1.2 migration 50 deletes nothing: no DROP TABLE/COLUMN, TRUNCATE or unfiltered DELETE', () => {
  assert.ok(!/drop\s+table/i.test(m50code));
  assert.ok(!/drop\s+column/i.test(m50code));
  assert.ok(!/\btruncate\b/i.test(m50code));
  for (const m of m50code.matchAll(/delete\s+from\s+public\.(\w+)([^;]*);/gi)) {
    assert.ok(/\bwhere\b/i.test(m[2]), `DELETE on ${m[1]} has a WHERE clause`);
  }
});

await test('1.3 migration 50 aborts with zero changes if prerequisites are missing, and checks the 28 treks survive', () => {
  assert.match(m50, /ABORTED \(step 50, zero changes\)/);
  assert.match(m50, /expected at least 28 existing treks/);
  assert.match(m50, /% existing trek\(s\) would be lost/);
});

await test('1.4 coupons cannot be deleted directly; deletion is a checked RPC that archives used coupons', () => {
  assert.ok(!/grant[^;]*delete[^;]*on (table )?public\.coupons[^;]*to[^;]*(anon|authenticated)/i.test(m50code), 'no DELETE grant on coupons');
  assert.match(m50code, /create or replace function public\.admin_delete_coupon\(p_id uuid, p_confirm_code text\)/);
  assert.match(m50, /Type the coupon code exactly to confirm deletion\./);
  assert.match(m50, /so it was archived instead of deleted/);
  assert.match(v51, /V-07[\s\S]*not has_table_privilege\('authenticated', 'public\.coupons', 'DELETE'\)/);
});

await test('1.5 admin coupon functions check the role and the step-up session before reading input', () => {
  for (const fn of ['admin_save_coupon', 'admin_delete_coupon']) {
    const body = m50code.split(`create or replace function public.${fn}(`)[1].split('$$;')[0];
    const begin = body.indexOf('\nbegin');
    const roleAt = body.indexOf('_can_manage_coupons()', begin);
    const stepAt = body.indexOf('_require_admin_step_up()', begin);
    assert.ok(roleAt > begin && stepAt > roleAt, `${fn}: role check, then step-up`);
    const firstJson = body.indexOf('p_coupon', begin);
    if (fn === 'admin_save_coupon') assert.ok(firstJson > stepAt, 'admin_save_coupon parses input only after the checks');
  }
});

await test('1.6 the enquiry price is computed on the server; the client cannot write quote columns', () => {
  const quoted = m50code.split('create or replace function public.customer_submit_booking_enquiry_quoted(')[1].split('$$;')[0];
  const params = quoted.split('returns jsonb')[0];
  assert.ok(!/amount|price|paise|discount/i.test(params), 'the quoted RPC takes no amount, price or discount parameter');
  assert.match(quoted, /_booking_quote\(v_trek, p_traveller_count, v_code, v_uid, true\)/);
  assert.match(m50, /The price quoted on an enquiry cannot be changed\./);
  assert.match(m50code, /anth\.via_quote_rpc/);
});

await test('1.7 Gokarna New Year 2027: Rs 7,000 list, ATNEWYEAR2027 = Rs 1,501 off per person, Honnavara optional', () => {
  assert.match(m50, /'gokarna-beachside-new-year-2027', 'gokarna-beachside-new-year-2027', 'Gokarna Beachside New Year 2027'/);
  assert.match(m50, /null, 7000,/);
  assert.match(m50, /'ATNEWYEAR2027'[\s\S]*?'fixed', 150100, true, 0, array\['gokarna-beachside-new-year-2027'\], true/);
  assert.match(m50, /'\["Transport", "Meals", "Stay", "Tour guide"\]'::jsonb/);
  assert.match(m50, /'Honnavara backwater boat ride',[\s\S]*?null, 'per_person', false, true, 10/);
  assert.match(m50, /'9187876375'/);
});

await test('1.8 no invented prices or dates: the two new treks are "coming soon" with no price, no departure dates seeded', () => {
  const seed = m50.split('-- ── 12. CATALOGUE RECORDS')[1].split('-- ── 13.')[0];
  assert.match(seed, /'\/images\/treks\/gadaikallu\.webp', null,[\s\S]*?true, true, false, 'coming_soon', 'published'/);
  assert.match(seed, /'\/images\/web\/twin-falls-1600\.webp', null,/);
  assert.ok(!/insert into public\.batches/i.test(seed), 'no departure batches are seeded');
  assert.ok(!/\b20(26|27)-\d\d-\d\d\b/.test(seed), 'no calendar dates in the seed data');
});

await test('1.9 mountain treks in the trending campaign get no party highlights', () => {
  const trending = m50.split("values ('trending-treks'")[1].split('-- ── 13.')[0];
  assert.ok(!/bonfire|dj|masquerade|party|fire show/i.test(trending.split('insert into public.campaign_treks (campaign_id, trek_id, is_featured, display_order)')[1]));
});

await test('1.10 new tables have RLS on; every write policy requires the catalogue-editor check', () => {
  for (const t of ['catalogue_states', 'trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays']) {
    assert.match(m50code, new RegExp(`alter table public\\.${t} enable row level security`));
  }
  for (const m of m50code.matchAll(/create policy (\w+) on public\.(\w+)\s+for (all|insert|update|delete)[\s\S]*?;/gi)) {
    assert.match(m[0], /_can_edit_catalogue\(\)/, `${m[1]} requires _can_edit_catalogue()`);
  }
});

await test('1.11 visitors get read-only access and only the public entry points', () => {
  assert.match(m50code, /grant execute on function public\.get_live_campaigns\(boolean\) to anon, authenticated, service_role/);
  assert.match(m50code, /grant execute on function public\.get_hidden_trek_ids\(\) to anon, authenticated, service_role/);
  assert.match(m50code, /revoke all on function public\.customer_submit_booking_enquiry_quoted\([^)]*\) from public, anon;/);
  assert.match(m50code, /public\._booking_quote\(text, integer, text, uuid, boolean\)[\s\S]*?from public, anon, authenticated;/);
  assert.ok(!/grant (insert|update|delete|all)[^;]*to anon/i.test(m50code), 'no write grant to anon');
});

await test('1.12 the hidden-trek list returns ids only (no names, prices or content)', () => {
  const fn = m50code.split('create or replace function public.get_hidden_trek_ids()')[1].split('$$;')[0];
  assert.match(fn, /returns text\[\]/);
  assert.match(fn, /array_agg\(t\.id order by t\.id\)/);
  assert.ok(!/name|price|description|itinerary/i.test(fn.replace(/returns text\[\]/, '')));
});

await test('1.13 verification 51 is read-only and covers 19 checks', () => {
  const code = stripComments(v51);
  assert.ok(!/\b(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b/i.test(code.replace(/has_table_privilege|has_function_privilege|'(INSERT|UPDATE|DELETE)'/g, '')));
  const ids = new Set([...v51.matchAll(/'V-(\d\d)'/g)].map((m) => m[1]));
  assert.equal(ids.size, 19);
});

await test('1.14 rollback 50R keeps data: no DROP TABLE/COLUMN, TRUNCATE or DELETE; restores step 43 pricing', () => {
  assert.ok(!/drop\s+table/i.test(r50code));
  assert.ok(!/drop\s+column/i.test(r50code));
  assert.ok(!/\btruncate\b/i.test(r50code));
  assert.ok(!/\bdelete\s+from\b/i.test(r50code));
  assert.match(r50code, /create or replace function public\.preview_booking_pricing/);
  assert.match(r50code, /drop function if exists public\.get_hidden_trek_ids\(\);/);
});

await test('1.15 no secrets, keys, project refs or personal paths in the SQL files', () => {
  for (const [name, text] of [['50', m50], ['51', v51], ['50R', r50]]) {
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(text), `${name}: no JWT`);
    assert.ok(!/service_role_key|sk_live|password\s*=\s*'/i.test(text), `${name}: no keys or passwords`);
    assert.ok(!/[a-z]{20}\.supabase\.co/.test(text), `${name}: no project URL`);
    assert.ok(!/[A-Z]:\\Users\\|\/Users\/|@gmail\.com/i.test(text), `${name}: no local paths or personal e-mail`);
  }
});

// ── 2. Helpers, bundled with a recording Supabase stub ───────────────────────
const STUBS = [
  [/[\\/]lib[\\/]supabase\.js$/, `
    const calls = { push: (x) => (globalThis.__anthCalls = globalThis.__anthCalls || []).push(x) };
    const result = (name) => (globalThis.__anthRpc && globalThis.__anthRpc[name]) || { data: { ok: true, enquiry_id: 'e1', enquiry_ref: 'ENQ-1' }, error: null };
    const chain = (table, op, payload) => {
      const q = { eqs: [], select() { return q; }, eq(k, v) { q.eqs.push([k, v]); return q; }, maybeSingle() { return q; },
        then(res) { calls.push({ kind: 'table', table, op, payload, eqs: q.eqs }); return Promise.resolve({ data: op === 'delete' ? [{ trek_id: 'x' }] : [{ ...payload }], error: null }).then(res); } };
      return q;
    };
    export const supabaseEnabled = true;
    export const supabase = {
      rpc: async (name, params) => { calls.push({ kind: 'rpc', name, params }); const r = result(name); return typeof r === 'function' ? r(params) : r; },
      from: (table) => ({ insert: (p) => chain(table, 'insert', p), update: (p) => chain(table, 'update', p), delete: () => chain(table, 'delete') }),
      functions: { invoke: async () => ({ data: null, error: null }) },
      storage: { from: () => ({ upload: async () => ({ data: { path: 'x' }, error: null }), createSignedUrl: async () => ({ data: null }) }) },
      auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }
    };
    export const runtimeEnvironment = { blocked: false };
    export const environmentBlocked = false;`],
  [/[\\/]services[\\/]platform[\\/]platformClient\.js$/, `
    const calls = { push: (x) => (globalThis.__anthCalls = globalThis.__anthCalls || []).push(x) };
    export const platformClient = {
      isConfigured: () => true,
      repository: {
        list: async (table, opts) => { calls.push({ kind: 'list', table, opts }); return { data: (globalThis.__anthRows || {})[table] || [], error: null }; },
        rpc: async (name, params) => { calls.push({ kind: 'rpc', name, params }); const r = (globalThis.__anthRpc || {})[name]; if (r instanceof Error) throw r; return typeof r === 'function' ? r(params) : (r ?? { ok: true }); },
        insert: async (table, row) => { calls.push({ kind: 'insert', table, row }); return { id: 'new', ...row }; },
        update: async (table, id, patch, idColumn = 'id') => { calls.push({ kind: 'update', table, id, patch, idColumn }); return { id, ...patch }; },
        remove: async (table, id, idColumn = 'id') => { calls.push({ kind: 'remove', table, id, idColumn }); return { deleted: true }; },
        upsert: async () => []
      },
      realtime: { subscribeTable: () => () => {} },
      storage: { uploadImage: async () => ({ publicUrl: 'https://example.test/x.webp' }) }
    };`],
  [/[\\/]admin[\\/]adminSessionContext\.jsx$/, `
    export function useAdminControl() {
      const role = globalThis.__ANTH_TEST_ROLE || 'super_admin';
      return { user: { id: 'u1' }, roleKey: role, canAccess: () => role !== 'viewer', canMutate: () => role !== 'viewer', requestStepUp: async () => ({}) };
    }`]
];
const stubPlugin = {
  name: 'anth-test-stubs',
  setup(build) {
    build.onResolve({ filter: /^\./ }, (args) => {
      const abs = path.resolve(args.resolveDir, args.path);
      const hit = STUBS.findIndex(([re]) => re.test(abs));
      return hit >= 0 ? { path: abs, namespace: 'anth-stub', pluginData: hit } : undefined;
    });
    build.onLoad({ filter: /.*/, namespace: 'anth-stub' }, (args) => ({ contents: STUBS[args.pluginData][1], loader: 'js' }));
  }
};
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-catalogue-test');
fs.mkdirSync(cacheDir, { recursive: true });
const outfile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
const esbuild = await import('esbuild');
await esbuild.build({
  stdin: {
    contents: [
      "export * as coupon from './src/lib/couponAdmin.js';",
      "export * as cat from './src/lib/catalogueAdmin.js';",
      "export * as states from './src/lib/catalogueStates.js';",
      "export * as campaigns from './src/lib/campaigns.js';",
      "export * as homestays from './src/lib/homestays.js';",
      "export * as extras from './src/lib/tripExtras.js';",
      "export * as explorer from './src/modules/destination_discovery/data/explorerData.js';",
      "export { submitCustomerEnquiry } from './src/lib/bookingService.js';",
      "export { default as CouponManagerView } from './src/admin/modules/CouponManagerView.jsx';",
      "export { default as StateManagerView } from './src/admin/modules/StateManagerView.jsx';",
      "export { default as CampaignManagerView } from './src/admin/modules/CampaignManagerView.jsx';",
      "export { default as HomestayManagerView } from './src/admin/modules/HomestayManagerView.jsx';",
      "export { default as TrekExtrasView } from './src/admin/modules/TrekExtrasView.jsx';",
      "export * as lifecycle from './src/lib/tripLifecycle.js';",
      "export { default as TripStatusView } from './src/admin/modules/TripStatusView.jsx';"
    ].join('\n'),
    resolveDir: root,
    sourcefile: 'catalogue-test-entry.jsx',
    loader: 'jsx'
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  packages: 'external',
  jsx: 'automatic',
  define: { 'import.meta.env': '{"MODE":"test"}' },
  outfile,
  plugins: [stubPlugin],
  logLevel: 'error'
});
const B = await import(pathToFileURL(outfile).href);
fs.rmSync(outfile, { force: true });
const calls = () => globalThis.__anthCalls || [];
const resetCalls = () => { globalThis.__anthCalls = []; globalThis.__anthRpc = {}; };

await test('2.1 coupon form: rupees in, server payload carries form values only (no computed discount)', async () => {
  resetCalls();
  const f = { ...B.coupon.couponToForm(null), code: 'atnewyear2027', title: 'Gokarna NY', discount_type: 'fixed', discount_value: '1501', discount_per_person: true, eligible_trek_ids: ['gokarna-beachside-new-year-2027'], is_active: true };
  assert.equal(B.coupon.validateCouponForm(f), null);
  await B.coupon.saveCoupon(f);
  const c = calls().find((x) => x.name === 'admin_save_coupon');
  assert.equal(c.params.p_coupon.code, 'ATNEWYEAR2027');
  assert.equal(c.params.p_coupon.discount_value, 1501);
  assert.equal(c.params.p_coupon.discount_per_person, true);
  assert.deepEqual(c.params.p_coupon.eligible_trek_ids, ['gokarna-beachside-new-year-2027']);
  assert.ok(!('final_amount_paise' in c.params.p_coupon) && !('discount_paise' in c.params.p_coupon));
});

await test('2.2 coupon form validation refuses bad codes, >100%, HTML, inverted dates', () => {
  const base = { ...B.coupon.couponToForm(null), code: 'OK10', title: 'Ten off' };
  assert.equal(B.coupon.validateCouponForm(base), null);
  assert.match(B.coupon.validateCouponForm({ ...base, code: 'a b' }), /Coupon code/);
  assert.match(B.coupon.validateCouponForm({ ...base, discount_value: '150' }), /cannot exceed 100/);
  assert.match(B.coupon.validateCouponForm({ ...base, title: '<b>x</b>' }), /< or >/);
  assert.match(B.coupon.validateCouponForm({ ...base, starts_at: '2030-01-02T00:00', expires_at: '2030-01-01T00:00' }), /after the start/);
  assert.equal(B.coupon.validateCouponForm({ ...base, id: 'x', code: '' }), null, 'existing coupon: code is not re-validated (immutable)');
});

await test('2.3 coupon edit round-trip: paise in the row become rupees in the form', () => {
  const row = { id: 'c1', code: 'ATNEWYEAR2027', title: 'T', discount_type: 'fixed', discount_value: 150100, discount_per_person: true, min_booking_paise: 0, max_discount_paise: null, usage_limit: null, per_user_limit: 2, eligible_destinations: ['g'], is_active: true };
  const f = B.coupon.couponToForm(row);
  assert.equal(f.discount_value, '1501');
  assert.equal(f.per_user_limit, '2');
  assert.equal(B.coupon.describeDiscount(row), '₹1,501 off per person');
  assert.equal(B.coupon.describeDiscount({ discount_type: 'percentage', discount_value: 10, max_discount_paise: 50000 }), '10% off (up to ₹500)');
});

await test('2.4 coupon status: archived > expired > limit reached > paused > scheduled > active', () => {
  const now = Date.parse('2026-12-14T00:00:00Z');
  const s = (r) => B.coupon.couponStatus({ is_active: true, ...r }, now);
  assert.equal(s({}), 'active');
  assert.equal(s({ archived_at: '2026-01-01' }), 'archived');
  assert.equal(s({ expires_at: '2026-12-01T00:00:00Z' }), 'expired');
  assert.equal(s({ usage_limit: 2, usage_count: 2 }), 'used_up');
  assert.equal(s({ is_active: false }), 'paused');
  assert.equal(s({ starts_at: '2027-01-01T00:00:00Z' }), 'scheduled');
});

await test('2.5 delete sends the typed confirmation; server errors become clear messages', async () => {
  resetCalls();
  await B.coupon.deleteCoupon('c1', 'ATNEWYEAR2027');
  assert.deepEqual(calls().find((x) => x.name === 'admin_delete_coupon').params, { p_id: 'c1', p_confirm_code: 'ATNEWYEAR2027' });
  assert.match(B.coupon.describeCouponError({ code: 'PGRST202', message: 'Could not find the function public.admin_delete_coupon' }), /staging step 50/);
  assert.match(B.coupon.describeCouponError({ message: 'Privileged step-up verification is required for this action.' }), /authenticator/);
  assert.match(B.coupon.describeCouponError({ message: 'Permission denied: your role cannot delete coupons.' }), /^Permission denied/);
  assert.equal(B.coupon.describeCouponError({ message: 'Type the coupon code exactly to confirm deletion.' }), 'Type the coupon code exactly to confirm deletion.');
});

await test('2.6 catalogue forms refuse HTML, unsafe links and bad slugs before sending', () => {
  assert.match(B.cat.stateFromForm({ name: 'X<script>', code: 'x' }, { isNew: true }).error, /< or >/);
  assert.match(B.cat.stateFromForm({ name: 'Coorg', hero_image_url: 'javascript:alert(1)' }, { isNew: true }).error, /https:\/\//);
  assert.equal(B.cat.stateFromForm({ name: 'Coorg Region', visibility: 'unavailable' }, { isNew: true }).value.code, 'coorg-region');
  assert.match(B.cat.campaignFromForm({ title: 'Monsoon', highlights: 'ok\n<img src=x>' }).error, /Highlights/);
  assert.match(B.cat.campaignFromForm({ title: 'Monsoon', starts_at: '2027-02-01T00:00', ends_at: '2027-01-01T00:00' }).error, /after the offer start/);
  assert.match(B.cat.homestayFromForm({ name: 'Stay', map_url: 'http://x' }).error, /https/);
  assert.match(B.cat.homestayFromForm({ name: 'Stay', gallery: 'data:image/png;base64,AAAA' }).error, /Gallery/);
  assert.match(B.cat.homestayFromForm({ name: 'Stay', contact_email: 'not-an-email' }).error, /e-mail/);
  const included = B.cat.addOnFromForm({ trek_id: 't', title: 'Boat ride', is_included: true, price_inr: '500' }).value;
  assert.equal(included.price_inr, null, 'an included extra carries no separate price');
  assert.equal(B.cat.addOnFromForm({ trek_id: 't', title: 'Boat ride', price_inr: '' }).value.price_inr, null, 'no price = confirmed by our team');
});

await test('2.7 built-in state names are not sent on edit; custom ones are', async () => {
  resetCalls();
  await B.cat.saveState({ code: 'karnataka', name: 'Renamed', visibility: 'unavailable', is_custom: false }, { isNew: false });
  const u = calls().find((x) => x.kind === 'update');
  assert.equal(u.table, 'catalogue_states');
  assert.equal(u.idColumn, 'code');
  assert.ok(!('name' in u.patch));
  assert.equal(u.patch.visibility, 'unavailable');
  resetCalls();
  await B.cat.saveState({ code: 'coorg', name: 'Coorg', visibility: 'auto', is_custom: true }, { isNew: false });
  assert.equal(calls().find((x) => x.kind === 'update').patch.name, 'Coorg');
});

await test('2.8 catalogue errors are explained (missing step 50, duplicates, check constraints, RLS)', () => {
  assert.match(B.cat.describeCatalogueError({ code: 'PGRST205', message: "Could not find the table 'public.homestays'" }), /step 50/);
  assert.match(B.cat.describeCatalogueError({ code: '23505' }), /already exists/);
  assert.match(B.cat.describeCatalogueError({ code: '23514' }), /refused a value/);
  assert.match(B.cat.describeCatalogueError({ message: 'No record was changed. It may not exist any more, or your administrator role is not permitted to modify it.' }), /Permission denied/);
  assert.match(B.cat.describeCatalogueError({ code: '23503', message: 'This state still has treks assigned. Move or archive those treks first.' }), /still has treks/);
});

await test('2.9 state availability: unavailable trips are not bookable; others unchanged', () => {
  const st = { loaded: true, byCode: new Map([['kerala', { code: 'kerala', name: 'Kerala', visibility: 'unavailable', unavailable_message: 'Back after the monsoon.' }]]), byName: new Map([['kerala', { code: 'kerala', name: 'Kerala', visibility: 'unavailable', unavailable_message: 'Back after the monsoon.' }]]) };
  const exp = { id: 'meesapulimala', state: null, location: 'Munnar · Kerala', bookingAllowed: true, isOpen: true, pricing: { bookingAllowed: true, availabilityStatus: 'available' }, raw: { region: 'Munnar · Kerala' } };
  const out = B.states.applyStateAvailability(exp, st);
  assert.equal(out.bookingAllowed, false);
  assert.equal(out.pricing.bookingAllowed, false);
  assert.equal(out.pricing.statusLabel, 'Currently Unavailable');
  assert.equal(out.stateUnavailableMessage, 'Back after the monsoon.');
  const ka = { ...exp, state: 'Karnataka', location: 'Chikkamagaluru · Karnataka', raw: { region: 'Chikkamagaluru · Karnataka' } };
  assert.equal(B.states.applyStateAvailability(ka, st), ka, 'other states untouched');
  assert.equal(B.states.applyStateAvailability(exp, { byName: new Map() }), exp, 'no settings (before step 50): untouched');
});

await test('2.10 explorer: hidden removed, unavailable listed without links, enabled shown without trips', () => {
  const recs = B.explorer.buildIndiaExplorer([]);
  const settings = {
    byCode: new Map([
      ['tamil-nadu', { visibility: 'unavailable', unavailable_message: null }],
      ['kerala', { visibility: 'hidden' }],
      ['haryana', { visibility: 'enabled' }],
      ['maharashtra', { visibility: 'auto', description: 'Admin text' }]
    ])
  };
  const shown = B.explorer.availableIndiaRegions(B.explorer.applyStateSettings(recs, settings));
  const by = Object.fromEntries(shown.map((r) => [r.slug, r]));
  assert.ok(!by.kerala, 'hidden state removed');
  assert.equal(by['tamil-nadu'].status, 'unavailable');
  assert.equal(by['tamil-nadu'].primaryLink, null);
  assert.deepEqual(by['tamil-nadu'].links, []);
  assert.equal(by['tamil-nadu'].unavailableMessage, 'Currently Unavailable');
  assert.equal(by.haryana.status, 'listed');
  assert.equal(by.maharashtra.description, 'Admin text');
  assert.ok(!by.goa, 'auto: a state with no trips or guide stays unlisted, as today');
  const before = B.explorer.availableIndiaRegions(recs).map((r) => r.slug).join();
  assert.equal(B.explorer.availableIndiaRegions(B.explorer.applyStateSettings(recs, null)).map((r) => r.slug).join(), before, 'no settings: same as today');
});

const enquiryArgs = (couponCode) => ({
  user: { id: 'u1' },
  trek: { id: 'gokarna-beachside-new-year-2027', name: 'Gokarna Beachside New Year 2027', priceInr: 7000 },
  form: { customerName: 'Test Customer', customerEmail: 'c@example.test', contactPhone: '9000000000', departureDate: '2026-12-30', travellerCount: 2, travellers: [], pickupLocation: '', accommodationPref: 'standard', transportPref: 'group_coach', emergencyContact: '', specialRequests: '' },
  business: {},
  clientRequestId: '00000000-0000-4000-8000-000000000001',
  couponCode
});

await test('2.11 enquiry sends the coupon CODE only to the quoted RPC; no amount leaves the browser', async () => {
  resetCalls();
  globalThis.__anthRpc = { customer_submit_booking_enquiry_quoted: { data: { ok: true, enquiry_id: 'e1', enquiry_ref: 'ENQ-1', quote: { final_amount_paise: 1099800 } }, error: null } };
  const res = await B.submitCustomerEnquiry(enquiryArgs(' atnewyear2027 '));
  const c = calls().filter((x) => x.kind === 'rpc' && /customer_submit_booking_enquiry/.test(x.name));
  assert.equal(c.length, 1);
  assert.equal(c[0].name, 'customer_submit_booking_enquiry_quoted');
  assert.equal(c[0].params.p_coupon_code, 'ATNEWYEAR2027');
  assert.ok(!Object.keys(c[0].params).some((k) => /amount|price|paise|discount|total/i.test(k)), Object.keys(c[0].params).join());
  assert.equal(res.enquiry_ref, 'ENQ-1');
});

await test('2.12 before step 50: no coupon → falls back to the original RPC; with a coupon → clear refusal, nothing sent', async () => {
  resetCalls();
  const missing = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.customer_submit_booking_enquiry_quoted' } };
  globalThis.__anthRpc = { customer_submit_booking_enquiry_quoted: missing };
  await B.submitCustomerEnquiry(enquiryArgs(null));
  assert.deepEqual(calls().filter((x) => x.kind === 'rpc').map((x) => x.name).slice(0, 2), ['customer_submit_booking_enquiry_quoted', 'customer_submit_booking_enquiry']);
  resetCalls();
  globalThis.__anthRpc = { customer_submit_booking_enquiry_quoted: missing };
  await assert.rejects(() => B.submitCustomerEnquiry(enquiryArgs('ATNEWYEAR2027')), /Coupons cannot be applied/);
  assert.ok(!calls().some((x) => x.name === 'customer_submit_booking_enquiry'), 'the coupon is not silently dropped');
});

await test('2.13 a server refusal (invalid coupon / unavailable state) is shown, not swallowed', async () => {
  resetCalls();
  globalThis.__anthRpc = { customer_submit_booking_enquiry_quoted: { data: null, error: { code: '22023', message: 'This coupon has expired.' } } };
  await assert.rejects(() => B.submitCustomerEnquiry(enquiryArgs('OLD10')), /This coupon has expired\./);
});

await test('2.14 campaign feed: server figures are used as-is; missing function → available:false', async () => {
  resetCalls();
  globalThis.__anthRpc = { get_live_campaigns: [{ slug: 'gokarna-beachside-new-year-2027', treks: [{ trek_id: 'g', list_price_paise: 700000, coupon_price_paise: 549900, coupon_savings_paise: 150100 }] }] };
  const a = await B.campaigns.fetchLiveCampaigns({ homepageOnly: true });
  assert.equal(a.available, true);
  assert.equal(a.campaigns[0].treks[0].coupon_price_paise, 549900);
  globalThis.__anthRpc = { get_live_campaigns: Object.assign(new Error('Could not find the function'), { code: 'PGRST202' }) };
  const b = await B.campaigns.fetchLiveCampaigns({ homepageOnly: false });
  assert.deepEqual(b, { campaigns: [], available: false });
});

await test('2.15 public homestays: drafts never listed; extras are described, never priced in the browser', async () => {
  resetCalls();
  globalThis.__anthRows = { homestays: [
    { id: '1', slug: 'a', name: 'A', status: 'published', is_available: true },
    { id: '2', slug: 'b', name: 'B', status: 'unavailable', is_available: false },
    { id: '3', slug: 'c', name: 'C', status: 'draft' }
  ] };
  const r = await B.homestays.fetchPublicHomestays();
  assert.deepEqual(r.homestays.map((h) => h.slug), ['a', 'b']);
  assert.equal(B.homestays.homestayBookable(r.homestays[0]), true);
  assert.equal(B.homestays.homestayBookable(r.homestays[1]), false);
  const list = calls().find((x) => x.kind === 'list' && x.table === 'homestays');
  assert.ok(!/created_by|updated_by/.test(list.opts.select), 'no staff ids requested');
  globalThis.__anthRows = {};
  assert.equal(B.extras.describeTripExtra({ is_included: false, price_inr: null }), 'Optional extra · charge confirmed by our team');
  assert.equal(B.extras.describeTripExtra({ is_included: true, price_inr: null }), 'Included in the package price');
  assert.equal(B.extras.describeTripExtra({ is_included: false, price_inr: 600, price_unit: 'per_person' }), 'Optional extra · ₹600 per person');
});

// ── 3. Admin screens render ──────────────────────────────────────────────────
const { createElement: h } = await import('react');
const { renderToStaticMarkup } = (await import('react-dom/server')).default;
const { MemoryRouter } = await import('react-router-dom');
// React warns that the router's useLayoutEffect does nothing on the server; expected here.
const consoleError = console.error;
console.error = (...args) => { if (!String(args[0]).includes('useLayoutEffect does nothing on the server')) consoleError(...args); };
const render = (C) => renderToStaticMarkup(h(MemoryRouter, null, h(C)));

await test('3.1 the five admin screens render for an editor (titles and create actions present)', () => {
  globalThis.__ANTH_TEST_ROLE = 'super_admin';
  const cases = [
    [B.CouponManagerView, 'Coupons', 'New coupon'],
    [B.StateManagerView, 'States &amp; Regions', 'Add region'],
    [B.CampaignManagerView, 'Seasonal Campaigns', 'New campaign'],
    [B.HomestayManagerView, 'Homestays', 'New homestay'],
    [B.TrekExtrasView, 'Trip Extras', 'New extra']
  ];
  for (const [C, title, action] of cases) {
    const html = render(C);
    assert.ok(html.includes(title), `${title} rendered`);
    assert.ok(html.includes(action), `${title}: "${action}" shown`);
    assert.ok(!/NaN|undefined|\[object Object\]/.test(html), `${title}: no NaN/undefined`);
  }
});

await test('3.2 a viewer sees the screens without create actions (the server refuses writes anyway)', () => {
  globalThis.__ANTH_TEST_ROLE = 'viewer';
  assert.ok(!render(B.CouponManagerView).includes('New coupon'));
  assert.ok(!render(B.CampaignManagerView).includes('New campaign'));
  assert.ok(!render(B.HomestayManagerView).includes('New homestay'));
  globalThis.__ANTH_TEST_ROLE = 'super_admin';
});

// ── 4. Wiring ────────────────────────────────────────────────────────────────
await test('4.1 admin menu: coupons, states, campaigns, homestays and trip extras are reachable', () => {
  const dash = read('src/admin/Dashboard.jsx');
  for (const [id, view] of [['coupons', 'CouponManagerView'], ['states', 'StateManagerView'], ['campaigns', 'CampaignManagerView'], ['homestays', 'HomestayManagerView'], ['trek_extras', 'TrekExtrasView']]) {
    assert.match(dash, new RegExp(`\\{ id: '${id}',\\s+cap: '${id}'`), `${id} menu item`);
    assert.match(dash, new RegExp(`\\n  ${id}:\\s+${view},`), `${id} view`);
  }
  for (const id of ['reviews', 'itinerary', 'treks']) assert.match(dash, new RegExp(`\\{ id: '${id}',`), `${id} still in the menu`);
});

await test('4.2 role mapping mirrors the server (catalogue editors; coupons for admin/finance/booking roles)', async () => {
  const iam = await import(pathToFileURL(path.join(root, 'src/admin/iamPolicy.js')).href);
  for (const cap of ['states', 'campaigns', 'homestays', 'trek_extras']) {
    assert.equal(iam.capabilityAllowed(cap, iam.ROLE_TEMPLATES.editor), true, `editor can open ${cap}`);
    assert.equal(iam.capabilityAllowed(cap, iam.ROLE_TEMPLATES.viewer), false, `viewer cannot open ${cap}`);
  }
  assert.equal(iam.capabilityAllowed('coupons', iam.ROLE_TEMPLATES.admin), false, 'coupons are role-gated, not permission-gated');
  assert.equal(iam.roleGatedCapability('coupons', 'admin'), true);
  assert.equal(iam.roleGatedCapability('coupons', 'editor'), false);
  assert.equal(iam.roleGatedCapability('coupons', 'viewer'), false);
  const ctx = read('src/admin/adminSessionContext.jsx');
  assert.match(ctx, /booking_admin: \[[^\]]*'coupons'/);
  assert.match(ctx, /content_admin: \[[^\]]*'states', 'campaigns', 'homestays', 'trek_extras'/);
});

await test('4.3 the old direct coupon insert/toggle is gone from the finance screen', () => {
  const bf = read('src/admin/modules/BusinessFinanceView.jsx');
  assert.ok(!/repository\.(insert|update)\('coupons'/.test(bf));
  assert.match(bf, /<CouponManagerView embedded \/>/);
  const cm = read('src/admin/modules/CouponManagerView.jsx');
  assert.ok(!/repository\.(insert|update|remove)\('coupons'/.test(cm), 'coupon screen writes only through RPCs');
});

await test('4.4 public site: booking passes the code only; unpublished trips hidden; state + campaign settings applied', () => {
  const modal = read('src/components/BookingModal.jsx');
  assert.match(modal, /couponCode: couponState\.applied \?/);
  assert.match(read('src/lib/treks.js'), /rpc\('get_hidden_trek_ids'/);
  assert.match(read('src/lib/catalog.js'), /applyStateAvailability\(toExperience\(/);
  assert.match(read('src/modules/destination_discovery/pages/DestinationExplorerPage.jsx'), /applyStateSettings\(buildIndiaExplorer/);
  assert.match(read('src/modules/design_team/home/DestinationExplorerCards.jsx'), /applyStateSettings\(buildIndiaExplorer/);
  assert.match(read('src/modules/destination_discovery/components/RegionCard.jsx'), /Currently Unavailable/);
  assert.match(read('src/modules/state_tourism/components/StateEnquiryForm.jsx'), /visibility === 'unavailable'/);
  assert.match(read('src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx'), /useLiveCampaign\(/);
  assert.match(read('src/modules/design_team/home/TrendingSeasonalTreks.jsx'), /useLiveCampaign\('trending-treks'\)/);
});

await test('4.5 no secrets in the new browser files', () => {
  const files = ['src/lib/couponAdmin.js', 'src/lib/catalogueAdmin.js', 'src/lib/catalogueStates.js', 'src/lib/campaigns.js',
    'src/admin/modules/CouponManagerView.jsx', 'src/admin/modules/StateManagerView.jsx', 'src/admin/modules/CampaignManagerView.jsx',
    'src/admin/modules/HomestayManagerView.jsx', 'src/admin/modules/TrekExtrasView.jsx', 'src/admin/editors/AdminDialog.jsx',
    'src/lib/homestays.js', 'src/lib/tripExtras.js', 'src/lib/tripLifecycle.js', 'src/admin/modules/TripStatusView.jsx'];
  for (const f of files) {
    const t = read(f);
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}|service_role|SUPABASE_SERVICE|sk_live/i.test(t), `${f}: no keys`);
    assert.ok(!/dangerouslySetInnerHTML/.test(t), `${f}: no raw HTML rendering`);
  }
});

// ── 6. Trip lifecycle (steps 52–54) ──────────────────────────────────────────
const S52 = read('ANTHARIKSHA_STAGING_SQL/52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql');
const S53 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql');
const S52R = read('ANTHARIKSHA_STAGING_SQL/52R_TRIP_LIFECYCLE_AND_BOOKING_GUARD_ROLLBACK.sql');
const S54 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql');
const S54R = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql');
const noComments = (sql) => sql.replace(/--[^\n]*/g, '');

await test('6.1 steps 52/54 and rollbacks: transactional, re-runnable, nothing dropped or deleted, no secrets', () => {
  for (const [name, sql] of [['52', S52], ['52R', S52R], ['54', S54], ['54R', S54R]]) {
    const code = noComments(sql);
    assert.match(code, /^\s*begin;/m, `${name}: BEGIN`);
    assert.match(code, /^\s*commit;\s*$/m, `${name}: COMMIT`);
    assert.ok(!/\bdrop\s+table\b|\bdrop\s+column\b|\btruncate\b/i.test(code), `${name}: no DROP TABLE/COLUMN or TRUNCATE`);
    // The only DELETE allowed anywhere: 54R removing the one trip step 54 itself created, and
    // only when it is unchanged and unreferenced (exact rollback). Everything else: no DELETE.
    const deletes = code.match(/\bdelete\s+from\s+[\w.]+[^;]*;/gi) || [];
    if (name === '54R') assert.deepEqual(deletes, ['delete from public.treks where id = r.row_id;'], '54R: one guarded DELETE');
    else assert.equal(deletes.length, 0, `${name}: no DELETE`);
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}|service_role_key|sk_live|[A-Z]:\\\\|\/Users\//i.test(sql), `${name}: no secrets or local paths`);
  }
  assert.ok(!/create function|create trigger (?!trg_booking_enquiries_lifecycle_guard)/i.test(noComments(S52)), '52: CREATE OR REPLACE only; its own trigger is dropped first');
  assert.match(S52, /drop trigger if exists trg_booking_enquiries_lifecycle_guard/);
  assert.ok(!/\bset\s+price\b|\bprice\s*=\s*\d/i.test(noComments(S54)), '54 never changes a price');
  assert.match(S54, /'54-priority-catalogue'/);
  assert.match(S54R, /distinct on \(table_name, row_id\)[\s\S]*order by table_name, row_id, id/, '54R restores the FIRST snapshot');
});

await test('6.1b step 54 never touches the priority experiences; no duplicates; 54R deletes only an unused, unchanged created trip', () => {
  const code = noComments(S54);
  const priority = ['gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati'];
  const wanted = code.slice(code.indexOf('insert into _s54_wanted values'), code.indexOf('create temporary table _s54_targets'));
  for (const id of priority) {
    assert.ok(!new RegExp(`'${id}'`).test(wanted), `${id} is not a Coming Soon target`);
    assert.match(code.slice(code.indexOf('insert into _s54_priority_ids values')), new RegExp(`\\('${id}'\\)`), `${id} is frozen and compared`);
  }
  assert.ok(!/gadaikallu/.test(wanted), 'Gadaikallu (Jamalabad Fort) is not confused with Gangadikal');
  assert.match(code, /matches more than one trip record/, 'aborts on possible duplicates');
  assert.match(code, /resolved to priority experience/, 'aborts if a target resolves to a priority experience');
  assert.match(code, /to_jsonb\(t\) <> p\.row_json/, 'priority rows compared in full');
  assert.match(code, /to_jsonb\(tp\) <> p\.row_json/, 'priority price tiers compared in full');
  assert.match(code, /where not exists \(select 1 from _s54_targets x where x\.label = 'Merthigutta'\)/, 'Merthi Gudda created only if no record under any spelling');
  const r = noComments(S54R);
  const guard = r.slice(r.indexOf('for c in'), r.indexOf('delete from public.treks'));
  assert.match(guard, /k\.confrelid = 'public\.treks'::regclass/, 'checks foreign keys to treks');
  assert.match(guard, /column_name = 'trek_id'/, 'checks every trek_id column');
  assert.match(guard, /if v_refs is null and \(v_row - 'updated_at'\) = \(r\.after_row - 'updated_at'\) then/, 'deletes only when unreferenced and unchanged');
  assert.match(r, /updated_at\s+= \(f\.before_row ->> 'updated_at'\)::timestamptz/, 'restores updated_at exactly');
});

await test('6.2 step 52: guard runs BEFORE INSERT as definer; admin RPC checks role then step-up before touching data', () => {
  assert.match(S52, /before insert on public\.booking_enquiries/);
  const guard = S52.slice(S52.indexOf('function public.fn_booking_enquiries_lifecycle_guard'));
  assert.match(guard.slice(0, 400), /security definer\s+set search_path = public/);
  const rpc = S52.slice(S52.indexOf('function public.admin_set_trek_lifecycle'), S52.indexOf('-- ── 4.'));
  const iRole = rpc.indexOf('_can_edit_catalogue()');
  const iStep = rpc.indexOf('_require_admin_step_up()');
  const iRead = rpc.indexOf('from public.treks');
  assert.ok(iRole > 0 && iStep > iRole && iRead > iStep, 'role check → step-up → read');
  assert.match(S52, /revoke all on function public\.admin_set_trek_lifecycle\(text, text, text\) from public, anon;/);
  assert.match(S52, /perform public\._audit\('trek\.lifecycle'/);
});

await test('6.3 verification 53 is read-only and has 13 checks (V-13: priority experiences Booking open)', () => {
  const code = noComments(S53);
  assert.ok(!/\b(insert|update|delete|alter|create|drop|truncate|grant|revoke)\b/i.test(code.replace(/'[^']*'/g, "''")), 'read-only');
  assert.equal((code.match(/select 'V-\d\d /g) || []).length, 13);
  assert.match(code, /'V-13 priority experiences[\s\S]{0,300}'gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati'[\s\S]{0,120}= 4/);
  assert.match(noComments(S52), /would be refused afterwards/, '52 aborts if a published bookable trip would lose booking');
});

await test('6.4 browser lifecycle mirrors the server rules exactly', () => {
  const L = B.lifecycle;
  const row = (o) => ({ publication_status: 'published', is_active: true, availability_status: 'available', is_open: true, bookable: true, price: 4499, ...o });
  const cases = [
    [row({}), 'booking_open'], [row({ bookable: false }), 'published'], [row({ price: null }), 'published'],
    [row({ availability_status: 'coming_soon' }), 'coming_soon'], [row({ availability_status: 'closed' }), 'temporarily_unavailable'],
    [row({ is_open: false }), 'temporarily_unavailable'], [row({ is_active: false }), 'hidden'],
    [row({ publication_status: 'draft' }), 'draft'], [row({ publication_status: 'under_review' }), 'under_review'],
    [row({ publication_status: 'archived', is_active: false }), 'archived']
  ];
  for (const [r, want] of cases) assert.equal(L.deriveTripLifecycle(r), want, JSON.stringify(r));
  const sqlOrder = ['archived', 'draft', 'under_review', 'hidden', 'coming_soon', 'temporarily_unavailable', 'booking_open', 'published'];
  const sqlCase = S52.slice(S52.indexOf('function public.trek_lifecycle'), S52.indexOf('comment on function'));
  const found = [...sqlCase.matchAll(/then '([a-z_]+)'|else '([a-z_]+)'/g)].map((m) => m[1] || m[2]);
  assert.deepEqual(found, sqlOrder, 'SQL evaluation order');
  assert.deepEqual(L.LIFECYCLE_STATES.map((s) => s.value), ['draft', 'under_review', 'published', 'booking_open', 'coming_soon', 'temporarily_unavailable', 'archived']);
});

await test('6.5 status change: price required for Published/Booking open; reason checked; only id/state/reason sent', async () => {
  const L = B.lifecycle;
  assert.match(L.validateLifecycleChange({ state: 'booking_open', reason: '', price: null }), /price/i);
  assert.match(L.validateLifecycleChange({ state: 'published', reason: '', price: 0 }), /price/i);
  assert.equal(L.validateLifecycleChange({ state: 'coming_soon', reason: '', price: null }), null);
  assert.match(L.validateLifecycleChange({ state: 'coming_soon', reason: '<b>x</b>' }), /< or >/);
  assert.match(L.validateLifecycleChange({ state: 'sold_out' }), /Choose a status/);
  resetCalls();
  globalThis.__anthRpc = { admin_set_trek_lifecycle: { ok: true, before: 'booking_open', after: 'coming_soon', warnings: [] } };
  const res = await L.setTripLifecycle('kudremukh', 'coming_soon', '  Waiting for price sheet  ');
  assert.equal(res.after, 'coming_soon');
  const c = calls().find((x) => x.kind === 'rpc');
  assert.deepEqual(c, { kind: 'rpc', name: 'admin_set_trek_lifecycle', params: { p_trek_id: 'kudremukh', p_state: 'coming_soon', p_reason: 'Waiting for price sheet' } });
  assert.match(L.describeLifecycleError({ code: 'PGRST202', message: 'Could not find the function' }), /step 52/);
  assert.match(L.describeLifecycleError({ message: 'privileged session required (step-up)' }), /authenticator/);
});

await test('6.6 Trip Status screen renders; Change is gated by the editor permission; menu entry (frontend workstream\'s choice) needs the treks permission', () => {
  // Server rendering does not run effects, so the trip list itself is covered by 6.4/6.5 and the simulation.
  globalThis.__ANTH_TEST_ROLE = 'super_admin';
  const html = render(B.TripStatusView);
  assert.ok(html.includes('Trip Status'), 'title');
  assert.ok(!/NaN|undefined|\[object Object\]/.test(html));
  const src = read('src/admin/modules/TripStatusView.jsx');
  assert.match(src, /const canEdit = canAccess\('treks'\) && canMutate\(\);/);
  assert.match(src, /\{canEdit && \(\s*<Button[\s\S]{0,300}?Change\s*<\/Button>/, 'Change button only for editors');
  assert.match(src, /await requestStepUp\(STEP_UP_SCOPE\);\s*const res = await setTripLifecycle\(/, 'step-up before the change');
  // Admin screens belong to the frontend workstream (owner decision 2026-12-15); whether the menu
  // shows this screen is their choice (docs/enterprise/89_*). If it is shown, it must need 'treks'.
  const dash = read('src/admin/Dashboard.jsx');
  if (/trip_status/.test(dash)) assert.match(dash, /\{ id: 'trip_status',\s+cap: 'treks'/, 'menu entry requires the treks permission');
});

// ── 5. Optional: PostgreSQL simulation ───────────────────────────────────────
const sim = process.env.CATALOGUE_SQL_SIM;
if (sim) {
  await test('5.1 PostgreSQL simulation of steps 50/51, 52/53, 54/54R and rollbacks 50R / 52R', () => {
    const runs = [['t_step50.mjs', {}], ['t_step50.mjs', { WITH47: 'after' }], ['t_rollback50.mjs', {}],
      ['t_step52.mjs', {}], ['t_step52.mjs', { WITH47: 'before' }]];
    // Optional: replay of staging's live trip rows (STAGING_REPLICA = JSON read anonymously from staging).
    if (process.env.STAGING_REPLICA) runs.push(['t_step54_replica.mjs', {}]);
    else console.log('  (staging replica run skipped: STAGING_REPLICA not set)');
    for (const [script, env] of runs) {
      const r = spawnSync(process.execPath, [script], { cwd: sim, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 600000 });
      const last = (r.stdout || '').trim().split('\n').pop();
      const m = /^(\d+)\/(\d+) PASS$/.exec(last || '');
      assert.ok(m && m[1] === m[2], `${script} ${JSON.stringify(env)}: ${last || r.stderr}`);
      console.log(`  ${script} ${env.WITH47 ? `(step 47 ${env.WITH47})` : ''}: ${last}`);
    }
  });
} else {
  console.log('SKIP: 5.1 PostgreSQL simulation (set CATALOGUE_SQL_SIM to the harness folder to run it)');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
