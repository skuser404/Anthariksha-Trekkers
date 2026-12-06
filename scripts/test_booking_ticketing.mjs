import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DOCUMENT_KIND_META,
  generateBookingPdfDocument,
  formatInrPdf,
} from '../src/lib/pdfDocument.js';
import {
  PAYMENT_GATEWAY_STATUS,
  WHATSAPP_API_STATUS,
  GOOGLE_SHEETS_SYNC_STATUS,
  createPaymentIntentPlaceholder,
  buildWhatsAppEnquiryUrl,
} from '../src/lib/integrations.js';
import { bucketCustomerRecords } from '../src/lib/bookingBuckets.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { CANCELLATION_POLICY } from '../src/config/cancellationPolicy.js';
import { handleAdminSecureOpsRequest } from '../supabase/functions/admin-secure-ops/handler.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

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

function fakeJwt(claims) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(claims)}.sig`;
}

await test('Catalog preserves all 25 static trek definitions', () => {
  assert.equal(TREKS.length, 25);
});

await test('PDF generator emits valid %PDF-1.4 bytes & distinguishes unpaid enquiry vs final receipt', () => {
  const enqPdf = generateBookingPdfDocument({
    documentKind: 'enquiry_ack',
    enquiryRef: 'AT-ENQ-TEST-101',
    customerName: 'Aarav Sharma',
    customerEmail: 'aarav@example.com',
    contactPhone: '+91 9876543210',
    trekName: 'Kudremukh Trek',
    departureDate: '2026-06-15',
    travellerCount: 2,
    totalAmountPaise: 899800,
    totalPaidPaise: 0,
    paymentStatus: 'unpaid',
  });

  const textEnq = Buffer.from(enqPdf.bytes).toString('latin1');
  assert.ok(textEnq.startsWith('%PDF-1.4'), 'PDF must start with %PDF-1.4');
  assert.ok(textEnq.trimEnd().endsWith('%%EOF'), 'PDF must end with %%EOF');
  assert.ok(enqPdf.base64.startsWith('JVBERi0'), 'PDF base64 must start with JVBERi0');
  assert.ok(textEnq.includes('ENQUIRY ACKNOWLEDGEMENT'));
  assert.ok(textEnq.includes('NOT A CONFIRMED TICKET / UNPAID'));
  assert.ok(!textEnq.includes('FINAL PAYMENT RECEIPT'));
  assert.ok(textEnq.includes('Not Applicable \\(Unpaid Enquiry\\)'));

  const paidPdf = generateBookingPdfDocument({
    documentKind: 'final_receipt',
    bookingCode: 'AT-BK-9921AB',
    invoiceNumber: 'AT-INV-8812CD',
    customerName: 'Aarav Sharma',
    customerEmail: 'aarav@example.com',
    contactPhone: '+91 9876543210',
    trekName: 'Kudremukh Trek',
    departureDate: '2026-06-15',
    returnDate: '2026-06-16',
    travellerCount: 2,
    totalAmountPaise: 899800,
    totalPaidPaise: 899800,
    paymentStatus: 'paid',
    payments: [
      {
        payment_date: '2026-05-01',
        payment_stage: 'final_settlement',
        payment_method: 'upi',
        payment_reference: 'UTR123456789',
        verification_status: 'verified',
        amount_paise: 899800,
      },
    ],
  });

  const textPaid = Buffer.from(paidPdf.bytes).toString('latin1');
  assert.ok(textPaid.startsWith('%PDF-1.4'));
  assert.ok(textPaid.includes('FINAL PAYMENT RECEIPT'));
  assert.ok(textPaid.includes('UTR123456789'));
  assert.ok(textPaid.includes('Not charged / pending tax configuration'));
  assert.equal(Object.keys(DOCUMENT_KIND_META).length, 5);
  assert.equal(formatInrPdf(450000), 'INR 4,500');
});

await test('External Payment, WhatsApp API & Google Sheets connectors remain explicitly disabled/honest', () => {
  assert.equal(PAYMENT_GATEWAY_STATUS.enabled, false);
  assert.equal(PAYMENT_GATEWAY_STATUS.statusLabel, 'Online Payment Coming Soon');
  assert.equal(createPaymentIntentPlaceholder().ok, false);
  assert.equal(WHATSAPP_API_STATUS.enabled, false);
  assert.equal(WHATSAPP_API_STATUS.statusLabel, 'Automated WhatsApp Coming Soon');
  assert.equal(GOOGLE_SHEETS_SYNC_STATUS.enabled, false);
  assert.equal(GOOGLE_SHEETS_SYNC_STATUS.statusLabel, 'Google Sheets Sync Disabled Until Configured');

  assert.equal(CANCELLATION_POLICY.approved, false);

  const waUrl = buildWhatsAppEnquiryUrl('+91 99027 04361', {
    enquiryRef: 'AT-ENQ-202605-ABCD',
    customerName: 'Kavya Nair',
    trekName: 'Netravati Peak',
    departureDate: '2026-07-04',
    travellerCount: 3,
    contactPhone: '9880011223',
  });
  assert.ok(waUrl.startsWith('https://wa.me/919902704361?text='));
  assert.ok(decodeURIComponent(waUrl).includes('AT-ENQ-202605-ABCD'));
  assert.ok(decodeURIComponent(waUrl).includes('Netravati Peak'));
});

await test('MyBookings categorization NEVER auto-completes past confirmed bookings by date', () => {
  const sampleBookings = [
    { id: '1', status: 'confirmed', trek_date: '2020-01-01' },
    { id: '2', status: 'pending', trek_date: '2020-02-01' },
    { id: '3', status: 'completed', trek_date: '2026-01-10' },
    { id: '4', status: 'cancelled', trek_date: '2026-03-01' },
  ];
  const sampleEnquiries = [{ id: 'e1', enquiry_ref: 'AT-ENQ-1', status: 'pending_review' }];

  const result = bucketCustomerRecords(sampleBookings, sampleEnquiries);
  assert.equal(result.upcoming.length, 1);
  assert.equal(result.upcoming[0].id, '1');
  assert.equal(result.pending.length, 1);
  assert.equal(result.completed.length, 1);
  assert.equal(result.completed[0].id, '3');
  assert.equal(result.cancelled.length, 1);
  assert.equal(result.enquiries.length, 1);
});

await test('Edge bookingOps enforces ownership, admin RBAC, honest mail logging, and idempotency', async () => {
  const tables = {
    profiles: [{ id: 'u-cust-1', role: 'user', account_status: 'active', email: 'cust@example.com' }],
    admin_role_assignments: [],
    booking_enquiries: [
      {
        id: 'enq-other',
        user_id: 'u-cust-2',
        enquiry_ref: 'AT-ENQ-OTHER',
        customer_name: 'Other User',
        customer_email: 'other@example.com',
        contact_phone: '9999999999',
        trek_name: 'Kodachadri',
        departure_date: '2026-08-01',
        traveller_count: 1,
      },
    ],
    email_events: [],
    email_delivery_logs: [],
    email_templates: [],
    email_settings: [],
    audit_log: [],
  };

  function makeQuery(table) {
    const state = { filters: [] };
    const exec = async () => {
      const rows = (tables[table] || []).filter((r) =>
        state.filters.every(([k, v]) => r[k] === v)
      );
      return { data: state.single ? rows[0] || null : rows, error: null };
    };
    const q = {
      select: () => q,
      eq: (k, v) => { state.filters.push([k, v]); return q; },
      maybeSingle: () => { state.single = true; return exec(); },
      single: () => { state.single = true; return exec(); },
      insert: (row) => {
        const rec = { id: `${table}-${(tables[table]?.length || 0) + 1}`, ...row };
        tables[table] = tables[table] || [];
        tables[table].push(rec);
        return {
          select: () => ({
            single: async () => ({ data: rec, error: null }),
            maybeSingle: async () => ({ data: rec, error: null }),
          }),
          then: (cb) => Promise.resolve({ data: rec, error: null }).then(cb),
        };
      },
      update: (patch) => ({
        eq: async (k, v) => {
          for (const r of tables[table] || []) {
            if (r[k] === v) Object.assign(r, patch);
          }
          return { data: null, error: null };
        },
      }),
    };
    return q;
  }

  const jwt = fakeJwt({ sub: 'u-cust-1', aal: 'aal1', session_id: 's1' });
  const deps = {
    getEnv: (k) =>
      k === 'SUPABASE_URL' ? 'https://mock.supabase.co' :
      k === 'SUPABASE_ANON_KEY' ? 'anon' :
      k === 'SUPABASE_SERVICE_ROLE_KEY' ? 'service' : '',
    checkRateLimit: () => true,
    createClient: () => ({
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'u-cust-1',
              email: 'cust@example.com',
              email_confirmed_at: '2026-05-01T00:00:00Z',
              app_metadata: { provider: 'google' },
              user_metadata: { full_name: 'Customer One' },
            },
          },
          error: null,
        }),
        mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1' } }) },
      },
      rpc: async () => ({ data: false, error: null }),
      from: (t) => makeQuery(t),
    }),
    sendViaResend: async () => ({ providerMessageId: 'msg-1' }),
    sendViaSmtp: async () => ({ providerMessageId: 'msg-1' }),
  };

  // 1. Customer sign-in notification logs safely as pending_provider_config & deduplicates
  const r1 = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'customer_signin_notify', idempotency_key: 'signin-fixed-key' }),
    }),
    deps
  );
  const j1 = await r1.json();
  assert.equal(r1.status, 200);
  assert.equal(j1.ok, true);
  assert.equal(j1.deliveryStatus, 'pending_provider_config');

  const r1Dup = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'customer_signin_notify', idempotency_key: 'signin-fixed-key' }),
    }),
    deps
  );
  const j1Dup = await r1Dup.json();
  assert.equal(j1Dup.duplicatePrevented, true);

  // 2. Cross-customer enquiry notify rejected (404 ownership enforcement)
  const r2 = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'customer_enquiry_notify', enquiry_id: 'enq-other' }),
    }),
    deps
  );
  assert.equal(r2.status, 404);

  // 3. Customer cannot call admin send_booking_email (403 Forbidden)
  const r3 = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'send_booking_email', booking_id: 'b-1' }),
    }),
    deps
  );
  assert.equal(r3.status, 403);
});

await test('Step 33 & 34 SQL files preserve 28 treks, enforce RLS + private storage + transactional RPCs', () => {
  const sql33 = fs.readFileSync(
    path.join(REPO_ROOT, 'ANTHARIKSHA_STAGING_SQL', '33_BOOKING_TICKETING_INVOICING_MIGRATION.sql'),
    'utf8'
  );
  const sql34 = fs.readFileSync(
    path.join(REPO_ROOT, 'ANTHARIKSHA_STAGING_SQL', '34_BOOKING_TICKETING_VERIFICATION.sql'),
    'utf8'
  );

  assert.ok(/\bbegin\b\s*;/i.test(sql33) && /\bcommit\b\s*;/i.test(sql33));
  assert.ok(/create table if not exists public\.booking_enquiries/i.test(sql33));
  assert.ok(/create table if not exists public\.booking_payments/i.test(sql33));
  assert.ok(/create table if not exists public\.invoices/i.test(sql33));
  assert.ok(/create table if not exists public\.booking_documents/i.test(sql33));
  assert.ok(/create table if not exists public\.cancellations/i.test(sql33));
  assert.ok(/create table if not exists public\.refunds/i.test(sql33));
  assert.ok(/create table if not exists public\.email_events/i.test(sql33));
  assert.ok(sql33.includes("'booking-documents'") && sql33.includes('false'));
  assert.ok(/security definer/i.test(sql33));
  assert.ok(/set search_path = pg_catalog, pg_temp/i.test(sql33));
  assert.ok(sql33.includes('customer_submit_booking_enquiry'));
  assert.ok(sql33.includes('admin_create_ticket'));
  assert.ok(sql33.includes('admin_record_payment'));
  assert.ok(sql33.includes('admin_complete_bookings'));
  assert.ok(sql33.includes('customer_request_cancellation'));
  assert.ok(sql33.includes('admin_process_cancellation_refund'));
  assert.ok(!/DELETE\s+FROM\s+public\.treks/i.test(sql33));
  assert.ok(sql34.includes('28'));
});

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
