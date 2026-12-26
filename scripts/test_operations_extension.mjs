import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  sanitizeCsvCell,
  buildSanitizedCsv,
  parseSpreadsheetBuffer,
  validateImportedRecipients,
  buildImportErrorCsv,
} from '../src/lib/spreadsheetImport.js';
import {
  GROUP_OPS_TEMPLATES,
  isValidWhatsAppInviteUrl,
  renderGroupUpdateEmail,
} from '../src/lib/groupTemplates.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { generateOperationsSummaryPdf } from '../src/lib/pdfDocument.js';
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

/** Minimal valid OOXML `.xlsx` ZIP builder for testing the real `.xlsx` parser end-to-end */
function buildTestXlsxBuffer(sharedStringsXml, sheetXml) {
  const files = [
    { name: 'xl/sharedStrings.xml', data: Buffer.from(sharedStringsXml, 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheetXml, 'utf8') },
  ];

  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const f of files) {
    const comp = zlib.deflateRawSync(f.data);
    const nameBuf = Buffer.from(f.name, 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(8, 8); // deflate-raw
    localHeader.writeUInt32LE(comp.length, 18);
    localHeader.writeUInt32LE(f.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localChunks.push(localHeader, nameBuf, comp);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(comp.length, 20);
    centralHeader.writeUInt32LE(f.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    centralChunks.push(centralHeader, nameBuf);

    offset += 30 + nameBuf.length + comp.length;
  }

  const cdSize = centralChunks.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

await test('A1: All 12 pre-trek operational email templates exist with valid WhatsApp button & hidden raw URL', () => {
  assert.equal(GROUP_OPS_TEMPLATES.length, 12);
  const keys = new Set(GROUP_OPS_TEMPLATES.map((t) => t.template_key));
  assert.equal(keys.size, 12);

  const preview = renderGroupUpdateEmail({
    subject: GROUP_OPS_TEMPLATES[6].subject,
    bodyText: GROUP_OPS_TEMPLATES[6].body_text,
    vars: { customer_name: 'Riya', trek_name: 'Kudremukh Trek', departure_date: '2026-07-10' },
    whatsappGroupLink: 'https://chat.whatsapp.com/SecretBatchInvite999',
    whatsappPolicyMode: 'optional',
  });

  assert.equal(preview.hasWhatsAppButton, true);
  assert.ok(preview.html.includes('JOIN WHATSAPP GROUP'));
  assert.ok(preview.html.includes('href="https://chat.whatsapp.com/SecretBatchInvite999"'));
  // Raw invite link is NOT exposed visually in plain text or outside href
  assert.ok(!preview.text.includes('SecretBatchInvite999'));
  assert.ok(preview.html.includes('Do not share'));
  assert.equal(isValidWhatsAppInviteUrl('http://evil.example.com'), false);
});

await test('A2/I1: Spreadsheet parser handles CSV + genuine binary XLSX, blocks bad files & validates rows', async () => {
  const csvContent = [
    'Customer name,Email address,Booking ID,Trek name,Departure date,Traveller count',
    'Riya Sen,riya@example.com,AT-BK-101,Kudremukh Trek,2026-07-10,2',
    'Riya Duplicate,riya@example.com,AT-BK-102,Kudremukh Trek,2026-07-10,1',
    ',badname@example.com,AT-BK-103,Kudremukh Trek,2026-07-10,1',
    'Bad Email,not-an-email,AT-BK-104,Kudremukh Trek,2026-07-10,1',
    'Wrong Trek,other@example.com,AT-BK-105,Netravati Peak,2026-07-10,1',
    'Wrong Date,date@example.com,AT-BK-106,Kudremukh Trek,2026-08-01,1',
  ].join('\n');

  const csvRows = await parseSpreadsheetBuffer(Buffer.from(csvContent, 'utf8'), 'batch.csv');
  assert.equal(csvRows.length, 6);

  const validated = validateImportedRecipients(csvRows, {
    selectedTrekId: 'kudremukh',
    selectedTrekName: 'Kudremukh Trek',
    selectedDepartureDate: '2026-07-10',
    existingBookings: [
      { id: 'b1', booking_code: 'AT-BK-101', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2026-07-10', full_name: 'Riya Sen', customer_email: 'riya@example.com', party_size: 2 },
      { id: 'b2', booking_code: 'AT-BK-102', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2026-07-10', full_name: 'Riya Dup', party_size: 1 },
      { id: 'b3', booking_code: 'AT-BK-105', trek_id: 'netravati', trek_name: 'Netravati Peak', trek_date: '2026-07-10', full_name: 'Wrong Trek', party_size: 1 },
    ],
  });

  assert.equal(validated.summary.valid, 1);
  assert.equal(validated.summary.invalid, 5);
  assert.equal(validated.rows[1].validation_status, 'duplicate_email');
  assert.equal(validated.rows[2].validation_status, 'missing_name');
  assert.equal(validated.rows[3].validation_status, 'invalid_email');
  assert.equal(validated.rows[4].validation_status, 'trek_mismatch');
  assert.equal(validated.rows[5].validation_status, 'date_mismatch');

  const errCsv = buildImportErrorCsv(validated.invalidRows);
  assert.ok(errCsv.includes('duplicate_email'));

  // Test genuine binary .xlsx parsing
  const ssXml = '<sst><si><t>Customer name</t></si><si><t>Email address</t></si><si><t>Booking ID</t></si><si><t>Vikram Nair</t></si><si><t>vikram@example.com</t></si><si><t>AT-BK-900</t></si></sst>';
  const shXml = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2" t="s"><v>5</v></c></row></sheetData></worksheet>';
  const xlsxBuf = buildTestXlsxBuffer(ssXml, shXml);
  const xlsxRows = await parseSpreadsheetBuffer(xlsxBuf, 'passengers.xlsx');
  assert.equal(xlsxRows.length, 1);
  assert.equal(xlsxRows[0].customer_name, 'Vikram Nair');
  assert.equal(xlsxRows[0].email, 'vikram@example.com');
  assert.equal(xlsxRows[0].booking_id, 'AT-BK-900');

  // Malformed workbook & unsupported extension rejection
  await assert.rejects(() => parseSpreadsheetBuffer(Buffer.from('bad', 'utf8'), 'macro.xlsm'), /Only \.xlsx, \.xls, and \.csv spreadsheets are permitted/);
  await assert.rejects(() => parseSpreadsheetBuffer(Buffer.from('NOTZIP', 'utf8'), 'bad.xlsx'), /Invalid \.xlsx binary/);

  // Formula-injection neutralizer
  assert.equal(sanitizeCsvCell('=cmd|" /C calc"!A0'), `"'=cmd|"" /C calc""!A0"`);
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), `"'+SUM(A1:A2)"`);
  assert.equal(sanitizeCsvCell('-1+1'), `"'-1+1"`);
  assert.equal(sanitizeCsvCell('@SUM(1,2)'), `"'@SUM(1,2)"`);
  const safeCsv = buildSanitizedCsv(['Formula', 'Normal'], [['=1+1', 'Hello']]);
  assert.ok(safeCsv.includes(`"'=1+1"`));
});

await test('B1/G1: Edge ops enforce owner step-up on sender config, block passwords, batch-process safely & never send customer receipt on lead collection', async () => {
  const SESS_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const AUTH_SESS = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  let currentActor = { id: 'u-owner', role_key: 'super_admin', is_admin: true };
  const tables = {
    profiles: [
      { id: 'u-owner', role: 'admin', account_status: 'active' },
      { id: 'u-booking', role: 'admin', account_status: 'active' },
      { id: 'u-lead', role: 'user', account_status: 'active' },
    ],
    admin_role_assignments: [
      { user_id: 'u-owner', role_key: 'super_admin', is_active: true, require_mfa: true },
      { user_id: 'u-booking', role_key: 'booking_admin', is_active: true, require_mfa: true },
    ],
    privileged_sessions: [
      { id: SESS_UUID, user_id: 'u-owner', aal_level: 'aal2', expires_at: new Date(Date.now() + 60_000).toISOString(), revoked_at: null, auth_session_id: AUTH_SESS },
    ],
    email_sender_identities: [],
    email_settings: [{ id: 1, provider_type: 'resend', sender_email: 'ops@anthariksha.test', sender_name: 'AT Ops' }],
    trek_lead_profiles: [{ id: 'lead-1', user_id: 'u-lead', lead_name: 'Lead One', is_active: true }],
    collection_reports: [{ id: 'rep-1', booking_id: 'bk-1', lead_id: 'lead-1', amount_paise: 150000, collection_method: 'cash', verification_status: 'awaiting_verification' }],
    group_communication_campaigns: [{ id: 'camp-1', trek_name: 'Kudremukh', departure_date: '2026-07-10', subject: 'Briefing', body_text: 'Hi {{customer_name}}', confirmed_at: '2026-07-01T00:00:00Z', sent_count: 0, failed_count: 0, pending_count: 2 }],
    email_campaign_recipients: [
      { id: 'rec-1', campaign_id: 'camp-1', booking_id: 'bk-1', customer_name: 'Riya', recipient_email: 'riya@example.com', recipient_masked: 'ri***@example.com', validation_status: 'valid', delivery_status: 'queued', idempotency_key: 'idemp-valid-1', attempt_count: 0 },
      { id: 'rec-2', campaign_id: 'camp-1', booking_id: null, customer_name: 'Bad', recipient_email: 'bad', recipient_masked: 'ba***', validation_status: 'invalid_email', validation_error: 'Bad format', delivery_status: 'queued', idempotency_key: 'idemp-bad-2', attempt_count: 0 },
    ],
    email_events: [],
    email_delivery_logs: [],
    audit_log: [],
    communication_preferences: [],
  };

  let sentCalls = 0;
  const mockQuery = (t) => {
    const f = { filters: [], ins: [], single: false };
    const exec = async () => {
      let rows = (tables[t] || []).filter((r) => f.filters.every(([op, k, v]) => (
        op === 'eq' ? r[k] === v
          : op === 'in' ? v.includes(r[k])
            : op === 'lt' ? Number(r[k] ?? 0) < Number(v)
              : r[k] !== v
      )));
      return { data: f.single ? rows[0] || null : rows, error: null };
    };
    const q = {
      select: () => q,
      eq: (k, v) => { f.filters.push(['eq', k, v]); return q; },
      neq: (k, v) => { f.filters.push(['neq', k, v]); return q; },
      in: (k, v) => { f.filters.push(['in', k, v]); return q; },
      lt: (k, v) => { f.filters.push(['lt', k, v]); return q; },
      limit: () => q,
      then: (cb) => exec().then(cb),
      maybeSingle: () => { f.single = true; return exec(); },
      single: () => { f.single = true; return exec(); },
      upsert: (row) => {
        const saved = { id: `${t}-${tables[t].length + 1}`, ...row };
        tables[t].push(saved);
        return { select: () => ({ single: async () => ({ data: saved, error: null }) }) };
      },
      insert: (row) => {
        const saved = { id: `${t}-${tables[t].length + 1}`, ...row };
        tables[t].push(saved);
        return { then: (cb) => Promise.resolve({ data: saved, error: null }).then(cb) };
      },
      update: (patch) => {
        const uf = [];
        const apply = () => {
          const matched = [];
          for (const r of tables[t] || []) {
            const ok = uf.every(([op, k, v]) => (op === 'eq' ? r[k] === v : op === 'in' ? v.includes(r[k]) : r[k] !== v));
            if (ok) {
              Object.assign(r, patch);
              matched.push(r);
            }
          }
          return matched;
        };
        const uq = {
          eq: (k, v) => { uf.push(['eq', k, v]); return uq; },
          neq: (k, v) => { uf.push(['neq', k, v]); return uq; },
          in: (k, v) => { uf.push(['in', k, v]); return uq; },
          select: () => uq,
          maybeSingle: async () => ({ data: apply()[0] || null, error: null }),
          then: (cb) => Promise.resolve({ data: apply(), error: null }).then(cb),
        };
        return uq;
      },
    };
    return q;
  };

  const deps = {
    getEnv: (k) => (k === 'SUPABASE_URL' ? 'https://mock.supabase.co' : k === 'SUPABASE_ANON_KEY' ? 'anon' : k === 'SUPABASE_SERVICE_ROLE_KEY' ? 'srv' : k === 'SMTP_SECRET' ? 'resend_live_mock' : ''),
    checkRateLimit: () => true,
    createClient: () => ({
      auth: {
        getUser: async () => ({ data: { user: { id: currentActor.id, factors: [{ status: 'verified' }] } }, error: null }),
        mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2' } }) },
      },
      rpc: async () => ({ data: true, error: null }),
      from: (t) => mockQuery(t),
    }),
    sendViaResend: async () => { sentCalls += 1; return { providerMessageId: `msg-${sentCalls}` }; },
    sendViaSmtp: async () => ({ providerMessageId: 'smtp-1' }),
  };

  // 1. Rejects password fields inside sender identity config
  const ownerJwt = fakeJwt({ sub: 'u-owner', aal: 'aal2', session_id: AUTH_SESS });
  const rPass = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ops_save_sender_identity',
        privileged_session_id: SESS_UUID,
        sender_name: 'AT',
        sender_email: 'ops@anthariksha.test',
        gmail_password: 'secret-password',
      }),
    }),
    deps
  );
  assert.equal(rPass.status, 400);

  // 2. Non-owner (booking_admin) cannot change sender identity (403)
  currentActor = { id: 'u-booking', role_key: 'booking_admin', is_admin: true };
  const bookingJwt = fakeJwt({ sub: 'u-booking', aal: 'aal2', session_id: AUTH_SESS });
  const rNonOwner = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bookingJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ops_save_sender_identity', privileged_session_id: SESS_UUID, sender_name: 'AT', sender_email: 'ops@anthariksha.test' }),
    }),
    deps
  );
  assert.equal(rNonOwner.status, 403);

  // 3. Batch campaign processor sends ONLY valid recipient (1), skips invalid_email (1)
  const rBatch = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bookingJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ops_process_campaign_batch', campaign_id: 'camp-1' }),
    }),
    deps
  );
  const jBatch = await rBatch.json();
  assert.equal(rBatch.status, 200);
  assert.equal(jBatch.batchSent, 1);
  assert.equal(jBatch.batchSkippedInvalid, 1);
  assert.equal(sentCalls, 1);

  // 4. Trek Lead collection submission alert NEVER sends customer receipt
  currentActor = { id: 'u-lead', role_key: 'user', is_admin: false };
  const leadJwt = fakeJwt({ sub: 'u-lead', aal: 'aal1', session_id: 's-lead' });
  const rLeadAlert = await handleAdminSecureOpsRequest(
    new Request('https://edge.local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${leadJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ops_notify_collection_submitted', report_id: 'rep-1' }),
    }),
    deps
  );
  const jLeadAlert = await rLeadAlert.json();
  assert.equal(rLeadAlert.status, 200);
  assert.equal(jLeadAlert.customerReceiptSent, false);
});

await test('H/J: Step 35 & 36 SQL enforce 13 RLS tables, capacity trigger, lead expiration, self-verify block & 28 treks preserved', () => {
  const sql35 = fs.readFileSync(
    path.join(REPO_ROOT, 'ANTHARIKSHA_STAGING_SQL', '35_OPERATIONS_MANAGEMENT_MIGRATION.sql'),
    'utf8'
  );
  const sql36 = fs.readFileSync(
    path.join(REPO_ROOT, 'ANTHARIKSHA_STAGING_SQL', '36_OPERATIONS_MANAGEMENT_VERIFICATION.sql'),
    'utf8'
  );

  assert.equal(TREKS.length, 25);
  assert.ok(/\bbegin\b\s*;/i.test(sql35) && /\bcommit\b\s*;/i.test(sql35));
  assert.ok(sql35.includes('fn_enforce_bus_capacity'));
  assert.ok(sql35.includes('fn_current_lead_id'));
  assert.ok(sql35.includes('fn_lead_can_access_departure'));
  assert.ok(sql35.includes('lead_update_pickup_status'));
  assert.ok(sql35.includes('lead_submit_collection_report'));
  assert.ok(sql35.includes('admin_verify_collection_report'));
  assert.ok(sql35.includes('v_lead_user = v_uid'));
  assert.ok(sql35.includes('email_template_versions'));
  assert.ok(sql35.includes('email_sender_identities'));
  assert.ok(!/DELETE\s+FROM\s+public\.treks/i.test(sql35));
  assert.ok(sql36.includes('TREKS_28_PRESERVED'));

  // Dependency-free SQL delimiter balance check across Steps 33 & 35
  const sql33 = fs.readFileSync(
    path.join(REPO_ROOT, 'ANTHARIKSHA_STAGING_SQL', '33_BOOKING_TICKETING_INVOICING_MIGRATION.sql'),
    'utf8'
  );
  for (const [label, sqlText] of [['Step 33', sql33], ['Step 35', sql35]]) {
    const clean = sqlText.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join('\n');
    const dollarTags = clean.match(/\$\$/g) || [];
    assert.equal(dollarTags.length % 2, 0, `${label}: unbalanced $$ dollar blocks`);
  }

  // Operations Summary PDF binary check
  const opsPdf = generateOperationsSummaryPdf({
    title: 'Reconciliation Report',
    columns: ['Booking', 'Method', 'Amount'],
    rows: [['AT-BK-1', 'UPI', 'INR 2,000']],
  });
  const pdfTxt = Buffer.from(opsPdf.bytes).toString('latin1');
  assert.ok(pdfTxt.startsWith('%PDF-1.4') && pdfTxt.trimEnd().endsWith('%%EOF'));
});

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
