#!/usr/bin/env node
/**
 * scripts/test_cto_remediation.mjs — Unit & invariant checks for the CTO programme fixes.
 * Never connects to Supabase or modifies protected files.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { safeInternalPath } from '../src/lib/safeRedirect.js';
import { generateBookingPdfDocument, generateOperationsSummaryPdf } from '../src/lib/pdfDocument.js';

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}\n  ${err?.stack || err}`);
  }
}

const read = (p) => fs.readFileSync(p, 'utf8');

await check('1. hooks.js useGuardedSubmit uses synchronous ref lock and clears cooldown timer on unmount', () => {
  const s = read('src/lib/hooks.js');
  assert.match(s, /const busyRef = useRef\(false\)/);
  assert.match(s, /if \(busyRef\.current\) return \{ skipped: 'busy' \}/);
  assert.match(s, /clearTimeout\(cooldownTimerRef\.current\)/);
  assert.match(s, /mountedRef\.current = false/);
});

await check('2. AppRouter ProtectedCustomerRoute preserves search and hash and safeInternalPath validates them', () => {
  const s = read('src/app/AppRouter.jsx');
  assert.match(s, /location\.pathname \|\| '\/'\}\$\{location\.search \|\| ''\}\$\{location\.hash \|\| ''\}/);
  assert.equal(safeInternalPath('/my-bookings?tab=payments#inv-1'), '/my-bookings?tab=payments#inv-1');
  assert.equal(safeInternalPath('//evil.example/x'), '/');
  assert.equal(safeInternalPath('/\\evil.example'), '/');
});

await check('3. CertificateVerifyPage and UnsubscribePage sanitize errors; UnsubscribePage hydrates async session email', () => {
  const cv = read('src/modules/design_team/pages/CertificateVerifyPage.jsx');
  assert.match(cv, /sanitizeUserErrorMessage\(rpcErr,/);
  assert.match(cv, /sanitizeUserErrorMessage\(err,/);
  const u = read('src/modules/design_team/pages/UnsubscribePage.jsx');
  assert.match(u, /sanitizeUserErrorMessage\(err,/);
  assert.match(u, /if \(!emailTouched && !email && user\?\.email\)/);
});

await check('4. CustomerAuthPanel and AccountPages clean up redirect/auth timeouts on unmount', () => {
  const cap = read('src/components/auth/CustomerAuthPanel.jsx');
  assert.match(cap, /timers\.current\.forEach\(\(id\) => window\.clearTimeout\(id\)\)/);
  assert.doesNotMatch(cap, /window\.setTimeout\(\(\) => onAuthenticated/);
  const ap = read('src/modules/design_team/pages/AccountPages.jsx');
  assert.match(ap, /adminTimerRef\.current/);
  assert.match(ap, /window\.clearTimeout\(adminTimerRef\.current\)/);
  assert.doesNotMatch(ap, /GST invoices/);
});

await check('5. customer.js collects partialErrors from secondary queries instead of silently dropping errors', () => {
  const s = read('src/lib/customer.js');
  assert.match(s, /const partialErrors = secondarySources/);
  assert.match(s, /partialErrors,/);
});

await check('6. operationsOps.ts uses safeLeadName in collection report body and redacts upErr.message', () => {
  const s = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(s, /Trek Lead \$\{safeLeadName\} submitted/);
  assert.doesNotMatch(s, /Trek Lead \$\{leadProfile\.lead_name\} submitted/);
  assert.doesNotMatch(s, /error: upErr\?\.message/);
});

await check('7. pdfDocument.js discloses omitted rows when paymentRows > 7 or summary rows > 40', () => {
  const manyPayments = Array.from({ length: 9 }, (_, i) => ({
    payment_date: '2026-12-01',
    payment_stage: 'part',
    payment_method: 'upi',
    payment_reference: `REF-${i}`,
    verification_status: 'verified',
    amount_paise: 100000,
  }));
  const inv = generateBookingPdfDocument({
    documentKind: 'payment_receipt',
    bookingCode: 'AT-TEST-1',
    customerName: 'Test Trekker',
    trekName: 'Kudremukh',
    payments: manyPayments,
  });
  const invText = Buffer.from(inv.bytes).toString('latin1');
  assert.match(invText, /2 additional payment entry\\\(ies\\\) omitted/);

  const manyRows = Array.from({ length: 45 }, (_, i) => [`Row ${i}`, 'OK']);
  const ops = generateOperationsSummaryPdf({
    title: 'Test Roster',
    columns: ['Name', 'Status'],
    rows: manyRows,
  });
  const opsText = Buffer.from(ops.bytes).toString('latin1');
  assert.match(opsText, /additional row\\\(s\\\) omitted/);
});

await check('8. HomePage removes duplicate withExplorerSection call and BookingModal removes duplicate reset', () => {
  const hp = read('src/modules/design_team/pages/HomePage.jsx');
  assert.doesNotMatch(hp, /const withExp = withExplorerSection\(ordered\);\s*\r?\n\s*const placed = withExplorerSection\(ordered\)/);
  const bm = read('src/components/BookingModal.jsx');
  assert.doesNotMatch(bm, /transportPref: defaultVar === 'without_transport' \? 'self_arrival' : 'group_coach',\s*\r?\n\s*\}\)\);\s*\r?\n\s*setWhatsappOptIn\(false\);/);
});

await check('9. All 20 Antigravity project skills exist with valid YAML frontmatter', () => {
  const expected = [
    'full-stack-architecture', 'react-engineering', 'supabase-postgresql-engineering',
    'application-security', 'secure-authentication-rbac', 'api-security',
    'database-security', 'devsecops', 'cloud-infrastructure', 'performance-engineering',
    'qa-automation', 'playwright-testing', 'payment-security',
    'privacy-and-data-protection', 'backup-and-disaster-recovery',
    'monitoring-and-observability', 'incident-response', 'technical-documentation',
    'dependency-and-supply-chain-security', 'production-readiness-review',
  ];
  for (const skill of expected) {
    const p = `.agents/skills/${skill}/SKILL.md`;
    assert.ok(fs.existsSync(p), `Missing skill: ${p}`);
    const content = read(p);
    assert.match(content, new RegExp(`^---\\r?\\nname: ${skill}\\r?\\ndescription:`), `Bad frontmatter in ${p}`);
  }
});

console.log(`\nCTO REMEDIATION SUITE: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
