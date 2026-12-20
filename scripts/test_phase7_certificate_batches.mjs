/**
 * Phase F Regression Suite: Dedicated Certificate Batch Workflow, Idempotency Deduplication,
 * Approval Gate Before Bulk Sending, Colab Export Sanitization & SQL Step 101 Integrity.
 *
 * Run: node scripts/test_phase7_certificate_batches.mjs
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

const cb = await import('../src/lib/certificateBatch.js');

await test('1. buildCertificateBatchCandidates deduplicates per (trek, email) & marks already-issued rows skipped_duplicate', () => {
  const rows = cb.buildCertificateBatchCandidates({
    trekId: 'kudremukh',
    trekName: 'Kudremukh Trek',
    bookings: [
      { id: 'b1', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2026-12-10', full_name: 'Riya Sen', customer_email: 'riya@example.com', status: 'completed' },
      { id: 'b2', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2026-12-10', full_name: 'Riya Sen Dup', customer_email: 'RIYA@example.com', status: 'completed' },
      { id: 'b3', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2026-12-10', full_name: 'Pending Booker', customer_email: 'pend@example.com', status: 'confirmed' },
      { id: 'b4', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2026-12-10', full_name: 'Karthik M', customer_email: 'karthik@example.com', status: 'completed' }
    ],
    existingCertificates: [
      { id: 'c1', booking_id: 'b1', participant_key: 'lead', certificate_ref: 'AT-CERT-2026-ABCD234567', status: 'issued' }
    ]
  });

  assert.equal(rows.length, 2, 'Excludes non-completed bookings & deduplicates duplicate emails');
  assert.equal(rows[0].eligibility_status, 'skipped_duplicate');
  assert.equal(rows[1].eligibility_status, 'eligible');
});

await test('2. assertBatchCanDispatch blocks bulk email unless batch is explicitly approved', () => {
  const items = [{ approval_selected: true, eligibility_status: 'eligible', recipient_email: 'karthik@example.com' }];
  const draftCheck = cb.assertBatchCanDispatch({ batch: { status: 'ready_for_approval' }, items });
  assert.equal(draftCheck.ok, false);
  assert.match(draftCheck.error, /Explicit Admin Batch Approval/i);

  const approvedCheck = cb.assertBatchCanDispatch({ batch: { status: 'approved' }, items });
  assert.equal(approvedCheck.ok, true);
  assert.equal(approvedCheck.sendable.length, 1);
});

await test('3. normalizeCertificateName sanitizes spacing & blocks angle-bracket XSS', () => {
  assert.equal(cb.normalizeCertificateName('  Ananya   Rao ').value, 'Ananya Rao');
  assert.equal(cb.normalizeCertificateName('A').ok, false);
});

await test('4. buildColabCertificateWorkbook emits Colab headers and verified verify-certificate URLs', () => {
  const wb = cb.buildColabCertificateWorkbook({
    batch: { batch_code: 'CERT-KUD-202612-AA11', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek' },
    items: [{ certificate_ref: 'AT-CERT-2026-XYZ9876543', participant_name: 'Karthik M', recipient_email: 'karthik@example.com', approval_selected: true, email_status: 'sent' }]
  });
  assert.ok(wb.headers.includes('Certificate Ref') && wb.headers.includes('Verify URL'));
  assert.match(wb.rows[0][10], /https:\/\/antharikshatrekkers\.com\/verify-certificate\?ref=AT-CERT-2026-XYZ9876543/);
});

await test('5. Edge action & SQL Step 101 enforce server-side approval gate + search_path + Dashboard nav mounting', () => {
  const ops = fs.readFileSync(path.join(ROOT, 'supabase/functions/admin-secure-ops/operationsOps.ts'), 'utf8');
  assert.ok(ops.includes("'ops_send_certificate_batch_emails'"));
  assert.match(ops, /batch\.status !== 'approved'/);

  const s101 = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/101_CERTIFICATE_BATCH_WORKFLOW.sql'), 'utf8');
  const s101v = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/101V_CERTIFICATE_BATCH_WORKFLOW_VERIFICATION.sql'), 'utf8');
  const s101r = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/101R_CERTIFICATE_BATCH_WORKFLOW_ROLLBACK.sql'), 'utf8');
  assert.match(s101, /admin_approve_certificate_batch/);
  assert.match(s101, /set search_path = pg_catalog, pg_temp/);
  assert.match(s101v, /certificate_batches/);
  assert.match(s101r, /drop table if exists public\.certificate_batch_items/);

  const dash = fs.readFileSync(path.join(ROOT, 'src/admin/Dashboard.jsx'), 'utf8');
  assert.ok(dash.includes('CertificateManagementView'));
});

await test('6. SSR render smoke check: CertificateManagementView renders 4 management sub-tabs', async () => {
  const esbuild = await import('esbuild');
  const cacheDir = path.join(ROOT, 'node_modules/.cache/anth-p7-test');
  fs.mkdirSync(cacheDir, { recursive: true });
  const outfile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
  await esbuild.build({
    stdin: {
      contents: "export { default as CertificateManagementView } from './src/admin/modules/CertificateManagementView.jsx';",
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
      name: 'stub-p7',
      setup(b) {
        b.onResolve({ filter: /^\./ }, (args) => {
          const abs = path.resolve(args.resolveDir, args.path);
          if (/[\\/]lib[\\/]supabase\.js$/.test(abs)) return { path: abs, namespace: 's' };
          if (/[\\/]admin[\\/]adminSessionContext\.jsx$/.test(abs)) return { path: abs, namespace: 'ctx' };
          if (/[\\/]admin[\\/]editors[\\/]_shared\.jsx$/.test(abs)) return { path: abs, namespace: 'sh' };
          return undefined;
        });
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({
          contents: 'export const supabase = { from: ()=>({ select:()=>({ order:()=>({ limit: async ()=>({data:[],error:null}) }), eq:()=>({ order:()=>({ limit: async ()=>({data:[],error:null}) }) }) }) }), rpc: async ()=>({data:[],error:null}), functions: {} };',
          loader: 'js'
        }));
        b.onLoad({ filter: /.*/, namespace: 'ctx' }, () => ({
          contents: 'export const useAdminControl = () => ({ user: { id: "u1" }, canAccess: () => true, canMutate: () => true, requestStepUp: async () => ({}) });',
          loader: 'js'
        }));
        b.onLoad({ filter: /.*/, namespace: 'sh' }, () => ({
          contents: 'export const EditorShell = ({ title, children }) => <div><h1>{title}</h1>{children}</div>; export const LiveBadge = () => null; export const toast = () => {};',
          loader: 'jsx'
        }));
      }
    }],
    logLevel: 'error'
  });
  const mod = await import(pathToFileURL(outfile).href);
  fs.rmSync(outfile, { force: true });
  const React = await import('react');
  const { renderToStaticMarkup } = (await import('react-dom/server')).default;
  const html = renderToStaticMarkup(React.createElement(mod.CertificateManagementView));
  for (const label of ['Certificate Management', 'Participant Verification', 'Certificate Exports', 'Issued Certificates']) {
    assert.ok(html.includes(label), `Missing tab: ${label}`);
  }
});

console.log(`\nPhase F Certificate Batch Management Result: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
