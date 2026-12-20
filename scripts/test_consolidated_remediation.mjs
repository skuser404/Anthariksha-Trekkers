// Consolidated remediation audit (docs/audit/CONSOLIDATED_REMEDIATION): unit tests for the new
// client helpers and static checks for the prepared SQL (steps 78–81) and the corrected screens.
// Nothing here connects to a database or the network. Database behaviour is exercised by the PGlite
// simulations t_step78.mjs, t_step80.mjs and t_client_parity.mjs (docs/security/test_harness).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CUSTOM_TRIP, catalogueForTickets, ticketTrip, newRequestId, explainTicketError } from '../src/lib/ticketPayload.js';
import { toE164, contactChoiceErrors, buildBookingRequest, WHATSAPP_CONSENT_VERSION } from '../src/lib/bookingRequest.js';
import { REPORTS, fetchReport, exportReport, explainReportError, isMissingFunction } from '../src/lib/operationsReports.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const resolveSqlRel = (f) => {
  for (const dir of ['ANTHARIKSHA_STAGING_SQL', 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION', 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS']) {
    if (fs.existsSync(path.join(ROOT, dir, f))) return path.join(dir, f);
  }
  return path.join('ANTHARIKSHA_STAGING_SQL', f);
};
const SQL = (f) => read(resolveSqlRel(f)).replace(/\r\n/g, '\n');
const strip = (s) => s.replace(/--[^\n]*/g, '');
const STAGING_REF = 'uygidabjpzbcmmgwnrku';
const PRODUCTION_REF = 'nyeuhreixmpajemmhhwb';
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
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

// ── CD-01 admin tickets ─────────────────────────────────────────────────────
await test('CD-01 ticket form: database trips first; bundled list only when the database list is empty', () => {
  const stat = [{ id: 'static-only', name: 'Static', priceInr: 100 }];
  const db = [{ id: 'kudremukh', name: 'Kudremukh', price_inr: 4500 }];
  const a = catalogueForTickets(stat, db);
  assert.deepEqual(a.list.map((t) => t.id), ['kudremukh']);
  assert.equal(a.fromDatabase, true);
  const b = catalogueForTickets(stat, []);
  assert.deepEqual(b.list.map((t) => t.id), ['static-only']);
  assert.equal(b.fromDatabase, false);
});

await test('CD-01 ticket form: custom trip sends no trek_id and needs a 3–160 character name', () => {
  const list = [{ id: 'kudremukh', name: 'Kudremukh' }];
  assert.deepEqual(ticketTrip({ trek_id: CUSTOM_TRIP, trek_name: '  Hampi Heritage Walk ' }, list),
    { trek_id: null, trek_name: 'Hampi Heritage Walk', custom: true });
  assert.ok(ticketTrip({ trek_id: CUSTOM_TRIP, trek_name: 'Hi' }, list).error);
  assert.ok(ticketTrip({ trek_id: CUSTOM_TRIP, trek_name: 'x'.repeat(161) }, list).error);
  assert.deepEqual(ticketTrip({ trek_id: 'kudremukh', trek_name: 'Kudremukh' }, list), { trek_id: 'kudremukh', trek_name: 'Kudremukh', custom: false });
  assert.ok(ticketTrip({ trek_id: 'not-listed', trek_name: 'X' }, list).error, 'a trip outside the list is refused before the server');
  assert.ok(ticketTrip({ trek_id: '', trek_name: '' }, list).error);
  assert.ok(!JSON.stringify(ticketTrip({ trek_id: CUSTOM_TRIP, trek_name: 'Hampi Heritage Walk' })).includes(CUSTOM_TRIP), 'the select marker is never sent');
});

await test('CD-01 ticket form: request id is a version 4 UUID with or without crypto.randomUUID', () => {
  assert.match(newRequestId(), UUID4);
  assert.match(newRequestId({ getRandomValues: (b) => { for (let i = 0; i < b.length; i += 1) b[i] = (i * 37) & 255; return b; } }), UUID4);
  assert.match(newRequestId({}), UUID4);
  const form = read('src/admin/modules/TicketCreationForm.jsx');
  assert.ok(!form.includes('tk-${Date.now()}'), 'the non-UUID fallback (rejected by the ::uuid cast) is gone');
  assert.match(form, /const idempotencyKey = requestId;/, 'one request id per ticket, reused on retry');
  assert.match(form, /setRequestId\(newRequestId\(\)\);\s*\n\s*onClearEnquiry/, 'renewed only after success');
  assert.match(form, /Custom trip \(not in the catalogue\)/);
});

await test('CD-01 ticket form: server errors are explained (missing step 78 / step 70, permission)', () => {
  assert.match(explainTicketError({ code: '23503', message: 'violates foreign key constraint' }, { custom: true }), /database update 78/);
  assert.match(explainTicketError({ code: '23503', message: 'violates foreign key constraint' }), /not in the database catalogue/);
  assert.match(explainTicketError({ code: '23502', message: 'null value in column "status"' }), /update 70/);
  assert.match(explainTicketError({ code: '42501', message: 'x' }), /permission/);
  assert.equal(explainTicketError({ code: 'P0002', message: 'That trip is not in the catalogue.' }), 'That trip is not in the catalogue.');
});

// ── CD-05 booking form ──────────────────────────────────────────────────────
await test('CD-05 phone numbers follow the server rule (_e164, step 68)', () => {
  const ok = { '98765 43210': '+919876543210', '098765 43210': '+919876543210', '91 98765 43210': '+919876543210',
    '+91 98765-43210': '+919876543210', '0091 9876543210': '+919876543210', '+1 (415) 555-0199': '+14155550199' };
  for (const [raw, want] of Object.entries(ok)) assert.equal(toE164(raw).e164, want, raw);
  for (const raw of ['12345', '+91 12345 67890', '5876543210', '+91 98765 4321', '919876543210123', '']) {
    assert.equal(toE164(raw).valid, false, raw);
  }
  assert.equal(toE164('4155550199', '+1').e164, '+14155550199');
  assert.equal(toE164('7911123456', '+44').e164, '+447911123456');
});

await test('CD-05 WhatsApp follow-up needs a valid number and the explicit (unticked) booking-messages consent', () => {
  const base = { preferredChannel: 'whatsapp', whatsappNumber: '', contactPhone: '98765 43210', whatsappCountryCode: '+91' };
  assert.ok(contactChoiceErrors(base, { serviceConsent: false }).whatsappServiceConsent);
  assert.deepEqual(contactChoiceErrors(base, { serviceConsent: true }), {});
  assert.ok(contactChoiceErrors({ ...base, contactPhone: '12345' }, { serviceConsent: true }).whatsappNumber);
  assert.deepEqual(contactChoiceErrors({ ...base, preferredChannel: 'email' }), {});
  const modal = read('src/components/BookingModal.jsx');
  assert.match(modal, /const \[whatsappServiceConsent, setWhatsappServiceConsent\] = useState\(false\)/);
  assert.match(modal, /const \[whatsappOptIn, setWhatsappOptIn\] = useState\(false\)/);
});

await test('CD-05 booking request: structured fields; special requests keep only the customer text', () => {
  const form = { preferredChannel: 'whatsapp', whatsappNumber: '', contactPhone: '98765 43210', whatsappCountryCode: '+91',
    customerName: ' Asha ', customerEmail: 'A@Example.test ', departureDate: '2027-01-10', travellerCount: 2,
    pickupLocation: 'Majestic', emergencyContact: 'Ravi 9000000000', specialRequests: ' Vegetarian food ' };
  const r = buildBookingRequest({ trek: { id: 'kudremukh', name: 'Kudremukh' }, form, clientRequestId: 'id-1', serviceConsent: true, marketingConsent: false });
  assert.equal(r.special_requests, 'Vegetarian food');
  assert.equal(r.contact_channel, 'whatsapp');
  assert.equal(r.whatsapp_number, '+919876543210');
  assert.equal(r.whatsapp_service_consent, true);
  assert.equal(r.whatsapp_marketing_consent, false, 'offers only when ticked');
  assert.equal(r.consent_version, WHATSAPP_CONSENT_VERSION);
  assert.equal(r.customer_email, 'a@example.test');
  const e = buildBookingRequest({ trek: { id: 'kudremukh' }, form: { ...form, preferredChannel: 'email' }, clientRequestId: 'id-2', serviceConsent: true });
  assert.equal(e.contact_channel, 'email');
  assert.equal(e.whatsapp_service_consent, false, 'no WhatsApp booking messages when e-mail is chosen');
  assert.equal(e.whatsapp_number, null);
  const m = buildBookingRequest({ trek: { id: 'kudremukh' }, form: { ...form, preferredChannel: 'email' }, clientRequestId: 'id-3', marketingConsent: true });
  assert.equal(m.whatsapp_marketing_consent, true);
  assert.equal(m.whatsapp_number, '+919876543210');
});

await test('CD-05 the booking form and service no longer write channel or consent into special requests', () => {
  const modal = read('src/components/BookingModal.jsx');
  assert.ok(!/Follow-up channel:/.test(modal), 'no channel tag is built');
  assert.ok(!/specialRequests: trimmedNotes/.test(modal));
  assert.match(modal, /contact: \{ serviceConsent: whatsappServiceConsent, marketingConsent: whatsappOptIn \}/);
  const svc = read('src/lib/bookingService.js');
  assert.match(svc, /rpc\('customer_submit_booking_request'/);
  assert.match(svc, /contactSaved: structured/);
  const crm = read('src/admin/modules/BusinessFinanceView.jsx');
  assert.match(crm, /preferred_contact_channel/);
  const selects = crm.match(/\.select\('[^']*'\)/g) || [];
  assert.ok(selects.length > 0 && selects.every((q) => !q.includes('recipient_email')), 'email_events has no recipient_email column');
});

// ── SF-06 / CD-03 reports and exports ───────────────────────────────────────
function mockClient(installed) {
  const calls = [];
  return {
    calls,
    async rpc(fn, args) {
      calls.push([fn, args]);
      if (!installed.includes(fn)) return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn}` } };
      if (fn === 'admin_export_report') return { data: { csv: '﻿"a"\r\n', filename: 'f.csv', row_count: 1, truncated: false }, error: null };
      return { data: { rows: [{ report: args.p_report }] }, error: null };
    },
    from() { throw new Error('reports must not read tables from the browser'); },
  };
}

await test('SF-06 reports: step 76 first, step 62 fallback for its nine reports, no browser table reads', async () => {
  const full = mockClient(['admin_operations_report', 'admin_report', 'admin_export_report']);
  const a = await fetchReport(full, 'customers', null, null);
  assert.equal(a.source, 'admin_operations_report');
  assert.deepEqual(full.calls.map((c) => c[0]), ['admin_operations_report']);
  const only62 = mockClient(['admin_report']);
  const b = await fetchReport(only62, 'revenue_by_trip', '2026-12-01', '2026-12-31');
  assert.equal(b.source, 'admin_report');
  const c = await fetchReport(only62, 'customers');
  assert.equal(c.missing, 'step76', 'the customer report needs the masked server report; no profiles fallback');
  const none = mockClient([]);
  assert.equal((await fetchReport(none, 'payments')).missing, 'step62');
  const legacyKeys = REPORTS.filter((r) => r.legacy).map((r) => r.key).sort();
  assert.deepEqual(legacyKeys, ['cancellations', 'collections', 'coupons', 'departures', 'enquiry_funnel', 'outstanding', 'payments', 'refunds', 'revenue_by_trip']);
  assert.equal(REPORTS.length, 20);
});

await test('SF-06 exports: only through admin_export_report (server permission + audit); missing step 76 = no export', async () => {
  const full = mockClient(['admin_operations_report', 'admin_export_report']);
  const e = await exportReport(full, 'customers');
  assert.equal(e.rowCount, 1);
  assert.equal(full.calls[0][0], 'admin_export_report');
  assert.equal((await exportReport(mockClient(['admin_report']), 'payments')).missing, 'step76');
  assert.match(explainReportError({ code: '42501', message: 'Permission denied: exporting needs the bookings.export permission' }), /^exporting needs/);
  assert.ok(isMissingFunction({ code: '42883' }));
  const view = read('src/admin/modules/OperationsReportsView.jsx');
  for (const bad of [".from('profiles')", 'buildSanitizedCsv', 'recipient_email', 'lead_role', 'assigned_at', "from('trek_lead_assignments')", "from('email_events')"]) {
    assert.ok(!view.includes(bad), `reports view still contains ${bad}`);
  }
  assert.match(view, /exportReport\(supabase/);
  assert.match(view, /source !== 'admin_operations_report'/, 'export button only for step 76 reports');
});

// ── Prepared SQL (steps 78–81) ──────────────────────────────────────────────
const NEW_SQL = ['78_CUSTOM_TRIP_TICKETS_MIGRATION.sql', '78R_CUSTOM_TRIP_TICKETS_ROLLBACK.sql', '79_CUSTOM_TRIP_TICKETS_VERIFICATION.sql',
  '80_ADMIN_READ_BOUNDARIES_MIGRATION.sql', '80R_ADMIN_READ_BOUNDARIES_ROLLBACK.sql', '81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql',
  '82_COUPON_WRITE_PATHS_MIGRATION.sql', '82R_COUPON_WRITE_PATHS_ROLLBACK.sql', '83_COUPON_WRITE_PATHS_VERIFICATION.sql',
  'S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql'];

await test('SQL 78–81: labelled for manual review, staging only, no production reference', () => {
  for (const f of NEW_SQL) {
    const s = SQL(f);
    assert.match(s, /PREPARED FOR MANUAL REVIEW — NOT EXECUTED\./, f);
    assert.ok(s.includes(STAGING_REF), `${f} names the staging project`);
    assert.ok(!s.includes(PRODUCTION_REF), `${f} must not contain the production ref`);
  }
});

await test('SQL 78: no placeholder trek, foreign key kept, CHECK and guard added, idempotency kept', () => {
  const s = strip(SQL('78_CUSTOM_TRIP_TICKETS_MIGRATION.sql'));
  assert.ok(!/insert\s+into\s+public\.treks/i.test(s), 'no trek row is created');
  assert.ok(!/drop\s+constraint/i.test(s), 'no constraint is dropped');
  assert.ok(!/disable\s+row\s+level\s+security|disable\s+trigger/i.test(s));
  assert.match(s, /alter table public\.bookings alter column trek_id drop not null;/);
  assert.match(s, /add constraint bookings_trip_identified\s+check \(trek_id is not null or char_length\(btrim\(coalesce\(trek_name, ''\)\)\) >= 3\)/);
  assert.match(s, /create trigger trg_bookings_custom_trip_guard/);
  assert.ok(!s.includes("coalesce(v_trek_id, 'custom')"));
  assert.match(s, /v_prior record;/, 'step 70 idempotency fix kept');
  assert.match(s, /'not in the catalogue|not in the catalogue/);
  assert.match(s, /group by b\.trek_id, case when b\.trek_id is null then lower\(btrim\(b\.trek_name\)\) end/);
});

await test('SQL 79 / 81 / 83 / S01: read-only (one SELECT, no DDL or DML)', () => {
  for (const f of ['79_CUSTOM_TRIP_TICKETS_VERIFICATION.sql', '81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql', '83_COUPON_WRITE_PATHS_VERIFICATION.sql',
                   'S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql']) {
    const s = strip(SQL(f)).trim();
    assert.ok(/^with\b/i.test(s), f);
    assert.equal(s.replace(/'(?:[^']|'')*'/g, "''").split(';').filter((x) => x.trim()).length, 1, `${f} is a single statement`);
    assert.ok(!/\b(insert|update|delete|alter|create|drop|grant|revoke|truncate)\b\s/i.test(s.replace(/'[^']*'/g, "''")), `${f} changes nothing`);
  }
});

await test('SQL 80: narrows two SELECT policies only; keeps RLS; rollback restores step 05 text', () => {
  const s = strip(SQL('80_ADMIN_READ_BOUNDARIES_MIGRATION.sql'));
  assert.match(s, /drop policy if exists audit_admin_read on public\.audit_log;/);
  assert.ok(!/create policy audit_admin_read/.test(s));
  assert.match(s, /create policy profiles_admin_read on public\.profiles\s+for select to authenticated/);
  assert.ok(!/disable row level security|grant |alter table/i.test(s));
  const r = strip(SQL('80R_ADMIN_READ_BOUNDARIES_ROLLBACK.sql'));
  const s05 = SQL('05_STAGE6_ADMIN_MIGRATION.sql');
  assert.ok(s05.includes("using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin', 'read_only_auditor']));"));
  assert.ok(r.includes("using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin', 'read_only_auditor']));"));
  assert.ok(r.includes('for select to authenticated using (public.has_admin_role(null));'));
});

await test('SQL 82: removes the two direct coupon write policies only; coupon rows untouched; rollback = step 05 text', () => {
  const s = strip(SQL('82_COUPON_WRITE_PATHS_MIGRATION.sql'));
  assert.match(s, /drop policy if exists coupons_admin_write on public\.coupons;/);
  assert.match(s, /drop policy if exists coupon_redemptions_admin_write on public\.coupon_redemptions;/);
  assert.ok(!/\b(update|insert into|delete from)\s+public\.coupon/i.test(s), 'no coupon data is changed');
  assert.ok(!/create policy|disable row level security|grant /i.test(s));
  const r = strip(SQL('82R_COUPON_WRITE_PATHS_ROLLBACK.sql'));
  const w = "using (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']))\n  with check (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']));";
  assert.ok(SQL('05_STAGE6_ADMIN_MIGRATION.sql').includes(w));
  assert.equal(r.split(w).length - 1, 2, 'both step 05 policies restored verbatim');
  const app = ['src/lib/couponAdmin.js', 'src/admin/modules/CouponManagerView.jsx'].map(read).join('\n');
  assert.ok(!/from\('coupons'\)\s*\.(insert|update|delete|upsert)/.test(app), 'the admin app writes coupons only through RPCs');
});

await test('Rollback order: 70R refuses while 78 is installed; 62R refuses while 76 or 78 is installed', () => {
  assert.match(SQL('70R_BOOKING_REQUESTS_STAGES_AND_TICKETS_ROLLBACK.sql'), /conname = 'bookings_trip_identified'\) then\s+raise exception 'STEP70R: roll back step 78 first \(78R\)\.';/);
  const r62 = SQL('62R_OPERATIONS_REPORTING_ROLLBACK.sql');
  assert.match(r62, /admin_operations_report\(text, date, date, integer\)'\) is not null then\s+raise exception 'STEP62R: roll back step 76 first/);
  assert.match(r62, /STEP62R: roll back step 78 first/);
  assert.match(SQL('78R_CUSTOM_TRIP_TICKETS_ROLLBACK.sql'), /booking\(s\) are custom trips/);
});

console.log(`\n${passed} passed, ${failed} failed`);
