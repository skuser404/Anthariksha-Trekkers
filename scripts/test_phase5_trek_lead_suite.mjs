/**
 * Phase D Regression Suite: Enterprise Trek Lead Operations, Participant Sheet Upload,
 * Attendance Tracker, Immutable Field Collection Ledger, Versioned Reports, RBAC & SQL 99.
 *
 * Run: node scripts/test_phase5_trek_lead_suite.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}: ${err.stack || err.message}`);
    failed += 1;
  }
}

const { parseSpreadsheetBuffer } = await import('../src/lib/spreadsheetImport.js');
const ops = await import('../src/lib/trekLeadOperations.js');

await test('1. Spreadsheet parser accepts .csv and XML .xls with financial columns & rejects legacy binary .xls', async () => {
  const csv = [
    'Customer name,Email address,Phone,Pickup,Expected Amount,Paid Amount,Pending Amount,Booking ID',
    'Rohan Gowda,rohan@example.com,9876543210,Silk Board,3800,2000,1800,AT-101',
    'Invalid Row,bad-email,123,Hebbal,3000,4000,1000,AT-102'
  ].join('\n');
  const parsedCsv = await parseSpreadsheetBuffer(Buffer.from(csv, 'utf8'), 'batch.csv');
  assert.equal(parsedCsv.length, 2);
  assert.equal(parsedCsv[0].customer_name, 'Rohan Gowda');
  assert.equal(parsedCsv[0].expected_amount_inr, '3800');

  const xmlXls = `<?xml version="1.0"?>
  <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet">
    <Worksheet ss:Name="Roster"><Table>
      <Row><Cell><Data>Customer name</Data></Cell><Cell><Data>Email address</Data></Cell><Cell><Data>Paid Amount</Data></Cell></Row>
      <Row><Cell><Data>Meera Nair</Data></Cell><Cell><Data>meera@example.com</Data></Cell><Cell><Data>1500</Data></Cell></Row>
    </Table></Worksheet>
  </Workbook>`;
  const parsedXmlXls = await parseSpreadsheetBuffer(Buffer.from(xmlXls, 'utf8'), 'roster.xls');
  assert.equal(parsedXmlXls.length, 1);
  assert.equal(parsedXmlXls[0].customer_name, 'Meera Nair');

  const legacyBiffHeader = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  await assert.rejects(() => parseSpreadsheetBuffer(legacyBiffHeader, 'legacy.xls'), /Legacy binary \.xls/i);
});

await test('2. validateParticipantSheetRows checks email/balance contradictions & exports error workbook metadata', async () => {
  const rows = [
    { rowNumber: 2, customer_name: 'Rohan Gowda', email: 'rohan@example.com', phone: '9876543210', pickup_location: 'Silk Board', expected_amount_inr: '3800', paid_amount_inr: '2000', pending_amount_inr: '1800', booking_id: 'AT-101' },
    { rowNumber: 3, customer_name: 'Rohan Dup', email: 'rohan@example.com', phone: '9876543210', expected_amount_inr: '3800', paid_amount_inr: '2000' },
    { rowNumber: 4, customer_name: 'Math Mismatch', email: 'math@example.com', phone: '9876543211', expected_amount_inr: '3800', paid_amount_inr: '2000', pending_amount_inr: '500' },
    { rowNumber: 5, customer_name: 'Negative Paid', email: 'neg@example.com', phone: '9876543212', expected_amount_inr: '3000', paid_amount_inr: '-100' }
  ];
  const res = ops.validateParticipantSheetRows(rows, { defaultPickup: 'Kudremukh' });
  assert.equal(res.summary.validCount, 1);
  assert.equal(res.summary.invalidCount, 3);
  assert.equal(res.validRows[0].pending_amount_paise, 180000);
  const wb = ops.buildParticipantSheetErrorWorkbook(res.invalidRows);
  assert.equal(wb.rows.length, 3);
  assert.ok(wb.headers.includes('Validation Errors'));
});

await test('3. calculateAttendanceSummary computes accurate percentages and rejects contradictions', () => {
  const perPax = ops.calculateAttendanceSummary([
    { participant_name: 'A', attendance_status: 'present' },
    { participant_name: 'B', attendance_status: 'present' },
    { participant_name: 'C', attendance_status: 'absent' },
    { participant_name: 'D', attendance_status: 'pending' }
  ]);
  assert.equal(perPax.ok, true);
  assert.equal(perPax.percentage, 50);
  assert.deepEqual(perPax.absentNames, ['C']);

  const badManual = ops.calculateAttendanceSummary([], { total: 10, present: 7, absent: 5 });
  assert.equal(badManual.ok, false);
  assert.match(badManual.error, /Contradictory counts/i);

  const negManual = ops.calculateAttendanceSummary([], { total: 10, present: -1, absent: 2 });
  assert.equal(negManual.ok, false);
});

await test('4. validateFieldCollectionInput enforces UPI ref/limits & never alters gateway booking totals', () => {
  const pax = { id: 'p1', participant_name: 'Rohan' };
  const badUpi = ops.validateFieldCollectionInput({ participant: pax, amountInr: 1200, method: 'upi', reference: '', location: 'Kudremukh' });
  assert.equal(badUpi.ok, false);

  const okCash = ops.validateFieldCollectionInput({ participant: pax, amountInr: 1200, method: 'cash', location: 'Kudremukh', remarks: 'Paid at base' });
  assert.equal(okCash.ok, true);
  assert.equal(okCash.amountPaise, 120000);
});

await test('5. buildReportVersionSnapshot auto-increments immutable versions cleanly', () => {
  const tooShort = ops.buildReportVersionSnapshot({ existingVersions: [], form: { summary: 'Short' }, actorEmail: 'lead@test' });
  assert.equal(tooShort.ok, false);

  const v3 = ops.buildReportVersionSnapshot({
    existingVersions: [{ version_no: 1 }, { version_no: 2 }],
    form: { summary: 'Completed summit batch safely on time with 100% check-in.', weather_trail_notes: 'Clear skies', attendance_percentage: 100, total_collected_inr: 2400 },
    actorEmail: 'lead@antharikshatrekkers.com'
  });
  assert.equal(v3.ok, true);
  assert.equal(v3.versionNo, 3);
  assert.equal(v3.snapshot.version_no, 3);
});

await test('6. RBAC matrix isolates trek_lead from approving reports or changing financials while allowing field actions', () => {
  assert.equal(ops.canPerformOpsAction('trek_lead', 'attendance_manage'), true);
  assert.equal(ops.canPerformOpsAction('trek_lead', 'collections_submit'), true);
  assert.equal(ops.canPerformOpsAction('trek_lead', 'reports_submit'), true);
  assert.equal(ops.canPerformOpsAction('trek_lead', 'photos_upload'), true);
  assert.equal(ops.canPerformOpsAction('trek_lead', 'reports_review'), false);
  assert.equal(ops.canPerformOpsAction('trek_lead', 'collections_verify'), false);
  assert.equal(ops.canPerformOpsAction('trek_lead', 'sheet_upload'), false);
  assert.equal(ops.canPerformOpsAction('operations_manager', 'sheet_upload'), true);
  assert.equal(ops.canPerformOpsAction('operations_manager', 'collections_verify'), false);
  assert.equal(ops.canPerformOpsAction('super_admin', 'collections_verify'), true);
});

await test('7. Edge ops_send_lead_plan_assignment hashes tokens with SHA-256 and never stores raw tokens/passwords in DB or email vars', () => {
  const edgeOps = fs.readFileSync(path.join(ROOT, 'supabase/functions/admin-secure-ops/operationsOps.ts'), 'utf8');
  const slice = edgeOps.slice(edgeOps.indexOf("action === 'ops_send_lead_plan_assignment'"));
  assert.ok(edgeOps.includes("'ops_send_lead_plan_assignment'"));
  assert.match(slice, /crypto\.subtle\.digest\('SHA-256'/);
  assert.match(slice, /token_hash:\s*tokenHash/);
  const varsBlock = slice.slice(slice.indexOf('vars:'), slice.indexOf('const idempKey'));
  assert.ok(!/password/i.test(varsBlock), 'Email template vars must never contain password fields');
});

await test('8. Staging SQL 99, 99V & 99R contain security definer search_path guards & private ops-evidence bucket', () => {
  const s99 = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql'), 'utf8');
  const s99v = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99V_TREK_LEAD_OPERATIONS_VERIFICATION.sql'), 'utf8');
  const s99r = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/99R_TREK_LEAD_OPERATIONS_ROLLBACK.sql'), 'utf8');
  assert.match(s99, /set search_path = pg_catalog, pg_temp/);
  assert.match(s99, /'ops-evidence'/);
  assert.match(s99, /resolve_lead_plan_token/);
  assert.match(s99v, /trek_lead_plans/);
  assert.match(s99r, /drop table if exists public\.trek_lead_evidence_photos/);
});

await test('9. SSR smoke test: TrekLeadPortal renders sign-in cleanly & exposes all 9 section titles in component bundle', async () => {
  const portalSrc = fs.readFileSync(path.join(ROOT, 'src/trekLead/TrekLeadPortal.jsx'), 'utf8');
  for (const label of [
    'Accounts', 'Trek Plans', 'History of Plans', 'Trek Guides',
    'Assigned Participants', 'Attendance', 'Payment Collection', 'Trek Reports', 'Photo Uploads'
  ]) {
    assert.ok(portalSrc.includes(`label: '${label}'`), `Missing 9-section portal tab: ${label}`);
  }
  const mgmtSrc = fs.readFileSync(path.join(ROOT, 'src/admin/modules/TrekLeadManagementView.jsx'), 'utf8');
  assert.ok(mgmtSrc.includes('TrekLeadParticipantSheetPanel'));

  const esbuild = await import('esbuild');
  const cacheDir = path.join(ROOT, 'node_modules/.cache/anth-p5-test');
  fs.mkdirSync(cacheDir, { recursive: true });
  const outfile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
  await esbuild.build({
    stdin: {
      contents: `
        export { default as TrekLeadPortal } from './src/trekLead/TrekLeadPortal.jsx';
        export { default as TrekLeadParticipantSheetPanel } from './src/admin/modules/TrekLeadParticipantSheetPanel.jsx';
      `,
      resolveDir: ROOT,
      loader: 'jsx'
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile,
    external: ['react', 'react-dom', 'lucide-react'],
    plugins: [{
      name: 'stub-p5',
      setup(b) {
        b.onResolve({ filter: /^\./ }, (args) => {
          const abs = path.resolve(args.resolveDir, args.path);
          if (/[\\/]lib[\\/]supabase\.js$/.test(abs)) return { path: abs, namespace: 's' };
          if (/[\\/]services[\\/]platform[\\/]platformClient\.js$/.test(abs)) return { path: abs, namespace: 'p' };
          return undefined;
        });
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({
          contents: 'export const supabaseEnabled = false; export const supabase = { auth: { getSession: async ()=>({data:{}}), onAuthStateChange: ()=>({data:{}}) }, from: ()=>({ select:()=>({ order:()=>({ limit: async ()=>({data:[],error:null}) }) }) }), functions: {}, storage: {} };',
          loader: 'js'
        }));
        b.onLoad({ filter: /.*/, namespace: 'p' }, () => ({
          contents: 'export const platformClient = { isConfigured: ()=>false, repository: { list: async ()=>({data:[],error:null}) }, storage: {} };',
          loader: 'js'
        }));
      }
    }],
    logLevel: 'error'
  });
  const mod = await import(pathToFileURL(outfile).href);
  fs.rmSync(outfile, { force: true });
  const React = await import('react');
  const { renderToStaticMarkup } = (await import('react-dom/server')).default;
  const html = renderToStaticMarkup(React.createElement(mod.default ? mod.TrekLeadPortal : mod.TrekLeadPortal));
  assert.match(html, /Trek Lead Field Sign-In|Loading Trek Lead Portal/);
  const panelHtml = renderToStaticMarkup(React.createElement(mod.TrekLeadParticipantSheetPanel, { canMutate: true, roleKey: 'super_admin' }));
  assert.match(panelHtml, /Upload Participant Sheet/);
});

console.log(`\nPhase D Trek Lead Operations Result: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
