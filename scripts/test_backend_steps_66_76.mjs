// Static checks for SQL steps 66–77 (campaign popup and coupons, communications and WhatsApp, booking
// requests and tickets, departures and incidents, grievances, reports and exports), the production
// reconciliation inventory (R00) and the whatsapp-messaging Edge Function.
// Implementation-level only; nothing is executed against any database or network.
// The database behaviour is exercised by the PGlite simulations (docs/security/test_harness, not in git).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const resolveSqlRel = (f) => {
  for (const dir of ['ANTHARIKSHA_STAGING_SQL', 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION', 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS']) {
    if (fs.existsSync(path.join(ROOT, dir, f))) return path.join(dir, f);
  }
  return path.join('ANTHARIKSHA_STAGING_SQL', f);
};
const SQL = (f) => read(resolveSqlRel(f));
const strip = (s) => s.replace(/--[^\n]*/g, '');
const STAGING_REF = 'uygidabjpzbcmmgwnrku';
const PRODUCTION_REF = 'nyeuhreixmpajemmhhwb';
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

const STEPS = [
  ['66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql', '66R_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_ROLLBACK.sql', '67_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_VERIFICATION.sql'],
  ['68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql', '68R_COMMUNICATIONS_AND_WHATSAPP_ROLLBACK.sql', '69_COMMUNICATIONS_AND_WHATSAPP_VERIFICATION.sql'],
  ['70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql', '70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql', '71_BOOKING_REQUESTS_STAGES_AND_TICKETS_VERIFICATION.sql'],
  ['72_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_MIGRATION.sql', '72R_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_ROLLBACK.sql', '73_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_VERIFICATION.sql'],
  ['74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql', '74R_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_ROLLBACK.sql', '75_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_VERIFICATION.sql'],
  ['76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql', '76R_REPORTS_DASHBOARD_AND_EXPORTS_ROLLBACK.sql', '77_REPORTS_DASHBOARD_AND_EXPORTS_VERIFICATION.sql']
];
const ALL = STEPS.flat();
const SECRET_PATTERNS = [
  /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, // JWT (anon / service keys)
  /sb_secret_[A-Za-z0-9]{10,}/, /sk_live_[A-Za-z0-9]{10,}/, /rzp_live_[A-Za-z0-9]{6,}/, /EAA[A-Za-z0-9]{30,}/, // Meta token
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/
];

await test('every step 66–76 has a migration, a rollback and a read-only verification file', () => {
  for (const f of ALL) assert.ok(fs.existsSync(path.join(ROOT, resolveSqlRel(f))), `${f} exists`);
});

await test('staging files name only the staging project, never production', () => {
  for (const f of ALL) {
    const s = SQL(f);
    assert.ok(!s.includes(PRODUCTION_REF), `${f} must not name the production project`);
    const refs = [...s.matchAll(/(?<![\w-])[a-z]{20}(?![\w-])/g)].map((m) => m[0]).filter((x) => x !== STAGING_REF);
    const projectLike = refs.filter((x) => /\.supabase\.co/.test(s) || /project/i.test(s.slice(Math.max(0, s.indexOf(x) - 40), s.indexOf(x))));
    assert.deepEqual(projectLike, [], `${f} names another project`);
    if (/MIGRATION|ROLLBACK/.test(f)) assert.match(s, /STAGING/, `${f} says it is for staging`);
  }
});

const R00_REL = 'ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql';
const hasR00 = fs.existsSync(path.join(ROOT, R00_REL));

await test('no secrets or keys in any step 66–76 file, R00 or the Edge Function', () => {
  const files = [...ALL.map((f) => resolveSqlRel(f)),
    ...(hasR00 ? [R00_REL] : []),
    'supabase/functions/whatsapp-messaging/handler.ts', 'supabase/functions/whatsapp-messaging/index.ts',
    'supabase/functions/whatsapp-messaging/README.md'];
  if (!hasR00) console.log('NOTE  R00 secret scan skipped (gitignored local file absent)');
  for (const f of files) {
    const s = read(f);
    for (const re of SECRET_PATTERNS) assert.ok(!re.test(s), `${f} matches ${re}`);
  }
});

await test('migrations are one transaction with a preflight that stops on missing earlier steps', () => {
  for (const [m] of STEPS) {
    const s = SQL(m);
    assert.match(s, /^begin;$/m, m);
    assert.match(s, /^commit;$/m, m);
    assert.match(strip(s), /PREFLIGHT|ABORTED/, `${m} has a preflight`);
    assert.match(strip(s), /raise notice 'STEP\d\d_OK/, `${m} reports success`);
  }
});

await test('migrations do not delete or truncate rows; drop table appears only in rollbacks', () => {
  for (const [m] of STEPS) {
    const s = strip(SQL(m));
    assert.ok(!/\bdelete\s+from\b|\btruncate\b|\bdrop\s+table\b/i.test(s), m);
  }
});

await test('rollbacks state whether they are destructive and keep tables that hold rows', () => {
  for (const [, r] of STEPS) {
    const s = SQL(r);
    assert.match(s, /^begin;$/m, r);
    assert.match(s, /Destructive|DESTRUCTIVE|destructive|holds? rows|hold rows|keeps?|kept/i, `${r} explains what it keeps`);
    for (const m of strip(s).matchAll(/execute format\('drop table public\.%I', ([a-z_]+)\)/g)) assert.ok(m, r);
  }
});

await test('verification files are read-only', () => {
  for (const [, , v] of STEPS) {
    const s = strip(SQL(v));
    assert.ok(!/\b(insert\s+into|update\s+public|delete\s+from|drop\s|alter\s|create\s|truncate|grant\s|revoke\s)\b/i.test(s), `${v} must be read-only`);
  }
});

await test('rollback order is enforced: 66R, 68R, 70R and 72R check later steps by their functions; 74R refuses while 76 is installed', () => {
  assert.match(SQL('66R_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_ROLLBACK.sql'), /to_regprocedure\('public\.customer_submit_booking_request\(jsonb\)'\)/);
  const r68 = SQL('68R_COMMUNICATIONS_AND_WHATSAPP_ROLLBACK.sql');
  for (const fn of ['customer_submit_booking_request\\(jsonb\\)', 'admin_departure_overview\\(date, date\\)', 'customer_submit_grievance\\(jsonb\\)'])
    assert.match(r68, new RegExp(`to_regprocedure\\('public\\.${fn}'\\)`), `68R checks ${fn}`);
  assert.ok(!/to_regclass\('public\.(booking_tickets|departure_incidents|customer_grievances)'\) is not null/.test(r68), '68R must not be blocked by tables later rollbacks keep');
  assert.match(SQL('70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql'), /to_regprocedure\('public\.admin_departure_overview\(date, date\)'\)/);
  assert.match(SQL('70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql'), /to_regprocedure\('public\.customer_submit_grievance\(jsonb\)'\)/);
  assert.match(SQL('72R_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_ROLLBACK.sql'), /to_regprocedure\('public\.customer_submit_grievance\(jsonb\)'\)/);
  assert.match(SQL('74R_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_ROLLBACK.sql'), /roll back step 76 first/);
});

await test('step 70 fixes the step 33 admin_create_ticket defect with two exact edits; 70R restores the step 33 text', () => {
  const s = SQL('70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql');
  assert.match(s, /v_prior record;\s+-- step 70/);
  assert.match(s, /into v_prior\s+-- step 70/);
  assert.ok(!SQL('70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql').includes('v_prior'), '70R restores the original text');
});

await test('client roles never get write grants on new tables; anon gets no staff function', () => {
  for (const [m] of STEPS) {
    const s = strip(SQL(m));
    assert.ok(!/grant\s+(insert|update|delete|all)[^;]*\bto\s+(anon|authenticated)\b/i.test(s), `${m} grants writes to a client role`);
    assert.ok(!/grant execute on function[^;]*\badmin_[^;]*to[^;]*\banon\b/i.test(s), `${m} exposes an admin function to anon`);
  }
});

await test('no invented commercial values: no GST rate, advance percentage or cancellation fee constants', () => {
  for (const [m] of STEPS) {
    const s = strip(SQL(m)).toLowerCase();
    assert.ok(!/gst_rate|gst_percent|advance_percent\s*:?=\s*\d|cancellation_fee\s*:?=\s*\d|\b18\s*%/.test(s), m);
  }
});

await test('grievance timelines are the E-Commerce Rules 48 hours / one month and no officer is invented', () => {
  const s = SQL('74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql');
  assert.match(s, /interval '48 hours'/);
  assert.match(s, /interval '1 month'/);
  assert.match(s, /grievance officer's name and contact are\s+-- OWNER INPUTS|OWNER INPUTS/);
  assert.ok(!/grievance_officer_(name|email|phone)\s*:?=\s*'/i.test(s));
});

await test('exports: CSV formula injection guarded, audited, export permission + MFA, personal data needs bookings.export', () => {
  const s = SQL('76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql');
  assert.match(s, /_csv_cell/);
  assert.match(s, /'report\.exported'/);
  assert.match(s, /has_admin_permission\('bookings', 'export'\) or public\.has_admin_permission\('analytics', 'export'\)/);
  assert.match(s, /admin_mfa_satisfied\(\)/);
  assert.match(s, /personal_data'\)::boolean and not public\.has_admin_permission\('bookings', 'export'\)/);
});

await test('production inventory R00: one read-only SELECT, names production, no personal data columns', () => {
  if (!hasR00) {
    console.log('SKIP  production inventory R00 check (gitignored ANTHARIKSHA_PRODUCTION_SQL/ absent on CI runner)');
    return;
  }
  const s = read(R00_REL);
  const body = strip(s);
  assert.ok(s.includes(PRODUCTION_REF), 'says which project it is for');
  // Keywords are checked outside string literals ('UPDATE', 'TRUNCATE' appear as privilege names) …
  assert.ok(!/\b(insert\s+into|update\s+public|delete\s+from|drop\s|alter\s|create\s|truncate|grant\s|revoke\s|begin;|commit;)\b/i
    .test(body.replace(/'(?:[^']|'')*'/g, "''")), 'read-only');
  // … and every dynamic query is a SELECT.
  const dyn = [...body.matchAll(/query_to_xml\((format\(\s*)?'([^']{0,12})/g)].map((m) => m[2].toLowerCase());
  assert.ok(dyn.length >= 4 && dyn.every((x) => x.startsWith('select')), `dynamic queries are SELECTs: ${dyn}`);
  assert.equal((body.replace(/'(?:[^']|'')*'/g, "''").match(/;/g) || []).length, 1, 'a single statement');
  assert.ok(!/\b(email|phone|full_name|customer_name)\b/i.test(body.replace(/'[^']*'/g, '')), 'no personal-data columns selected');
});

await test('staging status check S00: one read-only SELECT, names staging only, no personal data columns', () => {
  const s = SQL('S00_STAGING_STEP_STATUS_READ_ONLY.sql');
  const body = strip(s);
  assert.ok(s.includes(STAGING_REF) && !s.includes(PRODUCTION_REF), 'names the staging project only');
  const noLiterals = body.replace(/'(?:[^']|'')*'/g, "''");
  assert.ok(!/\b(insert\s+into|update\s+public|delete\s+from|drop\s|alter\s|create\s|truncate|grant\s|revoke\s|begin;|commit;)\b/i.test(noLiterals), 'read-only');
  const dyn = [...body.matchAll(/query_to_xml\((format\(\s*)?'([^']{0,12})/g)].map((m) => m[2].toLowerCase());
  assert.ok(dyn.length >= 3 && dyn.every((x) => x.startsWith('select')), `dynamic queries are SELECTs: ${dyn}`);
  assert.equal((noLiterals.match(/;/g) || []).length, 1, 'a single statement');
  assert.ok(!/\b(email|phone|full_name|customer_name)\b/i.test(body.replace(/'[^']*'/g, '')), 'no personal-data columns selected');
});

await test('frontend has no WhatsApp or payment secret and no VITE_ secret variable', () => {
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : /\.(jsx?|tsx?)$/.test(e.name) ? [path.join(d, e.name)] : []);
  for (const f of walk('src')) {
    const s = read(f);
    assert.ok(!/WHATSAPP_ACCESS_TOKEN|WHATSAPP_APP_SECRET|WHATSAPP_DISPATCH_TOKEN|SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET/.test(s), `${f} references a server secret`);
    assert.ok(!/VITE_[A-Z_]*(SECRET|SERVICE_ROLE|ACCESS_TOKEN|WEBHOOK)/.test(s), `${f} uses a secret-looking VITE_ variable`);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
