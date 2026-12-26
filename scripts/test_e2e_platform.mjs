/**
 * End-to-End Platform Readiness & Regression Verification (`scripts/test_e2e_platform.mjs`).
 * Verifies cross-phase invariants across visual photography, modal navigation,
 * Trek Lead 9-section suite, multi-recipient group email & Google OAuth metadata isolation,
 * Certificate Batch approval workflow, cookie opt-in gating, Control Room grouping,
 * and portal Cache-Control / sitemap security headers.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}: ${err?.message || err}`);
  }
}

await check('1. Visual photography & header garland removal invariants', async () => {
  const header = read('src/modules/design_team/header/MainHeader.jsx');
  assert.ok(!header.includes('FestivalGarland'), 'MainHeader must not render FestivalGarland stars');

  const themes = read('src/lib/themeCatalog.js');
  assert.ok(!themes.includes('/images/festivals/'), 'themeCatalog must not reference artificial /images/festivals/ art');

  const { TREKS } = await import(pathToFileURL(path.join(ROOT, 'src/data/trekCatalog.js')).href);
  const kudImg = TREKS.find((t) => t.id === 'kudremukh')?.image;
  const kyaImg = TREKS.find((t) => t.id === 'kyatanamakki')?.image;
  const gokImg = TREKS.find((t) => t.id === 'gokarna')?.image;
  assert.ok(kudImg && kyaImg && gokImg, 'All three core treks must declare image');
  assert.equal(new Set([kudImg, kyaImg, gokImg]).size, 3, 'Kudremukh, Kyatanamakki & Gokarna images must be distinct');

  for (const rel of ['web/ridge-peak-1600.webp', 'web/hanging-bridge-in-kalasa-1-1600.webp', 'web/mist-ridge-1600.webp', 'treks/gokarna.jpg']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public/images', rel)), `Missing real photo on disk: public/images/${rel}`);
  }
});

await check('2. Modal close anti-reload routing & overlay safety invariants', () => {
  const router = read('src/app/AppRouter.jsx');
  assert.ok(
    router.includes("rawPath.startsWith('/experiences/')") && router.includes("? '/experiences'"),
    'routeBoundaryKey must normalize /experiences/:slug'
  );
  assert.ok(
    router.includes("rawPath.startsWith('/destinations/')") && router.includes("? '/destinations'"),
    'routeBoundaryKey must normalize /destinations/:placeId'
  );
  for (const rel of [
    'src/modules/design_team/pages/HomestaysPage.jsx',
    'src/modules/themes/ExperienceCampaignBand.jsx',
    'src/modules/design_team/home/NewYear2027CampaignSection.jsx',
    'src/modules/design_team/footer/MainFooter.jsx'
  ]) {
    assert.ok(!read(rel).includes('experienceModalLinkState'), `${rel} must navigate directly to full-page /experiences/:slug without modal state`);
  }
});

await check('3. Trek Lead 9-section workspace & Staging SQL 99 safety invariants', () => {
  const portal = read('src/trekLead/TrekLeadPortal.jsx');
  for (const section of ['Accounts', 'Trek Plans', 'History of Plans', 'Trek Guides', 'Assigned Participants', 'Attendance', 'Payment Collection', 'Trek Reports', 'Photo Uploads']) {
    assert.ok(portal.includes(section), `TrekLeadPortal missing section: ${section}`);
  }
  assert.ok(portal.includes('replaceState'), 'TrekLeadPortal must scrub URL token via history.replaceState');

  const sql99 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql');
  assert.ok(!sql99.includes('nyeuhreixmpajemmhhwb'), 'Step 99 SQL must never reference production project ref');
  assert.ok(sql99.includes('set search_path = pg_catalog, pg_temp'), 'Step 99 SECURITY DEFINER functions must pin search_path');
  assert.ok(sql99.includes('ABORTED (step 99'), 'Step 99 must declare fail-closed preflight block');
  assert.ok(!sql99.includes('is_admin_authenticated'), 'Step 99 must not call undefined is_admin_authenticated()');
});

await check('4. Group Email + Google OAuth secret isolation + Booking Invoice truth invariants', () => {
  const sql100 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql');
  assert.ok(!sql100.includes('nyeuhreixmpajemmhhwb'), 'Step 100 SQL must never reference production project ref');
  assert.ok(sql100.includes('ABORTED (step 100'), 'Step 100 must declare fail-closed preflight block');
  assert.ok(!sql100.includes('is_admin_authenticated'), 'Step 100 must not call undefined is_admin_authenticated()');
  assert.ok(!/email_campaign_recipients[\s\S]{0,120}updated_at/.test(sql100), 'Step 100 must not reference nonexistent email_campaign_recipients.updated_at');
  const ddlMatch = sql100.match(/create table if not exists public\.google_integration_configs\s*\(([\s\S]*?)\);/i);
  assert.ok(ddlMatch, 'Missing google_integration_configs DDL');
  assert.ok(!/\bclient_secret\b|\brefresh_token\b/i.test(ddlMatch[1]), 'Step 100 metadata table must not define client_secret/refresh_token columns');

  const myBookings = read('src/modules/design_team/pages/MyBookingsPage.jsx');
  assert.ok(myBookings.includes('resolveInvoiceDocumentLabel'), 'MyBookingsPage must use truthful resolveInvoiceDocumentLabel helper');
  assert.ok(!myBookings.includes('/images/ridge-peak.jpg'), 'MyBookingsPage must not contain broken /images/ridge-peak.jpg fallback');
});

await check('5. Certificate batch workflow & Admin Dashboard NAV_GROUPS parity invariants', () => {
  const sql101 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/101_CERTIFICATE_BATCH_WORKFLOW.sql');
  assert.ok(!sql101.includes('nyeuhreixmpajemmhhwb'), 'Step 101 SQL must never reference production project ref');
  assert.ok(sql101.includes('ABORTED (step 101'), 'Step 101 must declare fail-closed preflight block');
  assert.ok(!sql101.includes('is_admin_authenticated'), 'Step 101 must not call undefined is_admin_authenticated()');
  assert.ok(sql101.includes('admin_approve_certificate_batch'), 'Step 101 must define admin_approve_certificate_batch');

  const opsTs = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.ok(opsTs.includes("batch.status !== 'approved'"), 'Edge dispatch must enforce batch.status === approved');

  const authzTs = read('supabase/functions/admin-secure-ops/authz.ts');
  const opsSetMatch = opsTs.match(/export const ADMIN_OPS_ACTIONS = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(opsSetMatch, 'ADMIN_OPS_ACTIONS set must be readable');
  const opsActions = [...opsSetMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(opsActions.length >= 13, `Expected >=13 ADMIN_OPS_ACTIONS, got ${opsActions.length}`);
  for (const act of opsActions) {
    assert.ok(
      new RegExp(`\\b${act}\\s*:`).test(authzTs),
      `Edge action "${act}" is in ADMIN_OPS_ACTIONS but missing from authz.ts ACTION_ALLOWED_ROLES`
    );
  }

  const dash = read('src/admin/Dashboard.jsx');
  const ids = [...dash.matchAll(/\{\s*id:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.equal(ids.length, 47, `Expected 47 Control Room nav items, found ${ids.length}`);
  assert.equal(new Set(ids).size, 47, 'Control Room nav item IDs must be unique');
  for (const requiredId of ['certificates', 'trek_leads', 'group_updates', 'privacy', 'security']) {
    assert.ok(ids.includes(requiredId), `Control Room nav missing item: ${requiredId}`);
  }
});

await check('6. Privacy opt-in gating, legal fail-closed flags & Vercel portal security headers', () => {
  const compliance = read('src/config/complianceConfig.js');
  const cancel = read('src/config/cancellationPolicy.js');
  assert.ok(compliance.includes('approvedForPublication: false'), 'Legal compliance publication flag must stay fail-closed until owner confirmation');
  assert.ok(cancel.includes('approved: false'), 'Cancellation policy must stay fail-closed until owner confirmation');

  const contact = read('src/components/ContactSection.jsx');
  assert.ok(contact.includes('hasFunctional ? (') && contact.includes('Interactive map blocked until Functional consent'), 'ContactSection map must remain gated behind Functional consent');

  const vercel = JSON.parse(read('vercel.json'));
  const hasPortalNoStore = (source) => {
    const rule = (vercel.headers || []).find((h) => h.source === source);
    return Boolean(rule?.headers?.some((x) => x.key === 'Cache-Control' && /no-store/i.test(x.value)));
  };
  assert.ok(hasPortalNoStore('/control-room(.*)'), 'vercel.json must enforce Cache-Control: no-store on /control-room(.*)');
  assert.ok(hasPortalNoStore('/:portal(trek-lead|lead-portal)'), 'vercel.json must enforce Cache-Control: no-store on trek-lead/lead-portal');
  assert.ok(hasPortalNoStore('/:portal(trek-lead|lead-portal)/:rest(.*)'), 'vercel.json must enforce Cache-Control: no-store on portal subpaths');
});

await check('7. Built staging sitemap privacy & URL coverage invariants', () => {
  const sitemapPath = path.join(ROOT, 'dist/sitemap.xml');
  if (!fs.existsSync(sitemapPath)) {
    throw new Error('dist/sitemap.xml missing — run build:staging first');
  }
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const urlCount = (xml.match(/<url>/g) || []).length;
  assert.ok(urlCount >= 200, `Expected >=200 sitemap URLs, got ${urlCount}`);
  assert.ok(xml.includes('/experiences/kudremukh') && xml.includes('/experiences/kyatanamakki') && xml.includes('/experiences/gokarna'), 'Core trek URLs must appear in sitemap');
  for (const priv of ['/control-room', '/trek-lead', '/lead-portal', '/review']) {
    assert.ok(!xml.includes(`${priv}</loc>`), `Private/noindex route ${priv} must not appear in sitemap.xml`);
  }
});

console.log(`\nPhase H E2E Platform Check Result: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
