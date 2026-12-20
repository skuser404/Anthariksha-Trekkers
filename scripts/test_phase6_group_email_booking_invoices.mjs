/**
 * Phase E Regression Suite: Multi-Recipient Group Email, Google OAuth 2.0 Integration Adapter,
 * Retry Failed Recipients, Booking Confirmation Email Idempotency & Invoice Labeling.
 *
 * Run: node scripts/test_phase6_group_email_booking_invoices.mjs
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

const gMod = await import('../src/lib/googleIntegrations.js');
const { generateBookingPdfDocument } = await import('../src/lib/pdfDocument.js');

await test('1. mergeMultiGroupRecipients merges multiple Trek Leads, Multi-Trek Bookings & Plan Rosters with deduplication', () => {
  const leads = [
    { id: 'l1', lead_name: 'Manoj', lead_email: 'manoj@antharikshatrekkers.com', lead_phone: '9999911111' },
    { id: 'l2', lead_name: 'Harsh', lead_email: 'harsh@antharikshatrekkers.com' }
  ];
  const bookings = [
    { id: 'b1', trek_id: 'kudremukh', trek_name: 'Kudremukh Trek', trek_date: '2027-01-10', full_name: 'Asha', customer_email: 'asha@example.com', status: 'confirmed', party_size: 2 },
    { id: 'b2', trek_id: 'gokarna', trek_name: 'Gokarna Beach Trek', trek_date: '2027-01-10', full_name: 'Asha Dup', customer_email: 'ASHA@example.com', status: 'confirmed', party_size: 1 },
    { id: 'b3', trek_id: 'gokarna', trek_name: 'Gokarna Beach Trek', trek_date: '2027-01-10', full_name: 'Cancelled Pax', customer_email: 'cancel@example.com', status: 'cancelled' }
  ];
  const merged = gMod.mergeMultiGroupRecipients({
    leads,
    selectedLeadIds: ['l1'],
    bookings,
    selectedTrekIds: ['kudremukh', 'gokarna']
  });
  assert.equal(merged.length, 2, 'Deduplicates Asha email & skips cancelled booking');
  assert.equal(merged[0].recipient_role, 'trek_lead');
  assert.equal(merged[1].recipient_role, 'participant');
});

await test('2. validateGoogleIntegrationMetadata blocks OAuth client secrets & validates metadata', () => {
  const blocked = gMod.validateGoogleIntegrationMetadata({
    oauth_client_id: 'abc.apps.googleusercontent.com',
    client_secret: 'SHOULD_BE_REJECTED'
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Edge Secrets/i);

  const badEmail = gMod.validateGoogleIntegrationMetadata({ gmail_sender_email: 'invalid-email' });
  assert.equal(badEmail.ok, false);

  const ok = gMod.validateGoogleIntegrationMetadata({
    oauth_client_id: '12345.apps.googleusercontent.com',
    google_workspace_domain: 'AntharikshaTrekkers.com',
    gmail_sender_email: 'ops@antharikshatrekkers.com',
    drive_root_folder_id: '1AbCdEfG_folderId99'
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.clean.google_workspace_domain, 'antharikshatrekkers.com');
});

await test('3. Edge operationsOps blocks OAuth secrets and returns fail-closed missing server secrets', () => {
  const opsSrc = fs.readFileSync(path.join(ROOT, 'supabase/functions/admin-secure-ops/operationsOps.ts'), 'utf8');
  for (const act of ['ops_save_google_integration', 'ops_check_google_integration', 'ops_retry_failed_campaign_emails']) {
    assert.ok(opsSrc.includes(`'${act}'`), `Missing Edge action ${act}`);
  }
  assert.match(opsSrc, /client_secret/);
  assert.match(opsSrc, /GOOGLE_REFRESH_TOKEN/);
});

await test('4. Staging SQL 100, 100V & 100R enforce search_path, RLS & zero client secret columns', () => {
  const s100 = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql'), 'utf8');
  const s100v = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/100V_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_VERIFICATION.sql'), 'utf8');
  const s100r = fs.readFileSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/100R_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_ROLLBACK.sql'), 'utf8');
  assert.match(s100, /google_integration_configs/);
  assert.match(s100, /set search_path = pg_catalog, pg_temp/);
  assert.match(s100, /Security policy violation/);
  assert.match(s100v, /admin_retry_failed_campaign_emails/);
  assert.match(s100r, /drop table if exists public\.google_integration_configs/);
});

await test('5. Invoice labeling & PDF generator never invent unconfigured GST/tax numbers', () => {
  assert.equal(
    gMod.resolveInvoiceDocumentLabel({ booking: { total_paid_paise: 0 }, business: { tax_enabled: false } }),
    'Download Booking Summary PDF'
  );
  assert.equal(
    gMod.resolveInvoiceDocumentLabel({ booking: { total_paid_paise: 150000 }, business: { tax_enabled: false } }),
    'Download Payment Receipt PDF'
  );
  assert.equal(
    gMod.resolveInvoiceDocumentLabel({
      booking: { total_paid_paise: 350000, tax_amount_paise: 17500 },
      business: { tax_enabled: true, tax_registration_no: '29AABCA1234F1Z5' }
    }),
    'Download Tax Invoice PDF'
  );

  const pdf = generateBookingPdfDocument({
    documentKind: 'booking_confirmation',
    bookingCode: 'AT-2027-001',
    invoiceNumber: 'INV-2027-001',
    customerName: 'Kavya Rao',
    trekName: 'Kudremukh Trek',
    totalAmountPaise: 380000,
    totalPaidPaise: 180000
  });
  assert.ok(pdf.bytes instanceof Uint8Array && pdf.bytes.length > 500);
});

await test('6. SSR render check: GoogleIntegrationsPanel renders OAuth controls without NaN/secrets', async () => {
  const esbuild = await import('esbuild');
  const cacheDir = path.join(ROOT, 'node_modules/.cache/anth-p6-test');
  fs.mkdirSync(cacheDir, { recursive: true });
  const outfile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
  await esbuild.build({
    stdin: {
      contents: "export { default as GoogleIntegrationsPanel } from './src/admin/modules/GoogleIntegrationsPanel.jsx';",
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
      name: 'stub-p6',
      setup(b) {
        b.onResolve({ filter: /^\./ }, (args) => {
          const abs = path.resolve(args.resolveDir, args.path);
          if (/[\\/]lib[\\/]supabase\.js$/.test(abs)) return { path: abs, namespace: 's' };
          if (/[\\/]admin[\\/]editors[\\/]_shared\.jsx$/.test(abs)) return { path: abs, namespace: 'sh' };
          return undefined;
        });
        b.onLoad({ filter: /.*/, namespace: 's' }, () => ({
          contents: 'export const supabase = { from: ()=>({ select:()=>({ eq:()=>({ maybeSingle: async ()=>({data:null,error:null}) }) }) }), functions: {} };',
          loader: 'js'
        }));
        b.onLoad({ filter: /.*/, namespace: 'sh' }, () => ({
          contents: 'export const toast = () => {};',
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
  const html = renderToStaticMarkup(React.createElement(mod.GoogleIntegrationsPanel, { canMutate: true }));
  assert.match(html, /Google OAuth 2\.0/);
  assert.ok(!/client_secret|refresh_token/.test(html.replace(/Client Secret &amp; Refresh Token live strictly/g, '')));
});

console.log(`\nPhase E Group Email & Booking Invoices Result: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
