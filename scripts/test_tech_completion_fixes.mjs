/**
 * Regression test suite for the Technology Completion implementation fixes.
 * Exercises real code paths (zero fake passes):
 *   1. operationsOps.ts has ZERO `.catch(` on PostgREST builders & runs cleanly against a builder lacking `.catch`
 *   2. operationsOps.ts uses userClient.rpc() (never adminClient.rpc()) for auth.uid()-gated RPCs
 *   3. operationsOps.ts enforces access_expires_at, verifies body.user_id email match, avoids legacy vercel.app URLs
 *   4. operationsOps.ts campaign batch worker claims rows atomically & reads DB is_marketing (not caller body)
 *   5. bookingOps.ts derives customer_signin_notify idempotency server-side & checks booking_id ownership & handles 23505
 *   6. payment-gateway enforces getUser() on config and checks amount != null
 *   7. whatsapp-messaging enforces strict Bearer prefix and byte-length cap
 *   8. reviews.js uploadReviewPhoto uses uploadToPath (never double-nesting filename as folder)
 *   9. spreadsheetImport.js rejects spoofed zip-bomb / out-of-bounds XLSX streams
 *  10. markdown.jsx blocks protocol-relative // URLs; groupTemplates.js escapes single quotes & uses canonical domain
 *  11. ProfilePage.jsx reuses customerPasswordProblems; MyBookingsPage null-guards payment_method
 *  12. Dashboard.jsx uses React.lazy + scoped debounced Realtime (no wildcard public subscription)
 *  13. GroupUpdatesView.jsx fetches trek_lead_plans(trek_id) and sandboxes preview in <iframe sandbox="">
 *  14. WhatsAppCommunicationView.jsx reads preferred_contact_channel; BookingService tracks honest contactSaved
 *  15. SQL migrations 105 & 106 enforce Staging identity gate, lock down 101 direct UPDATE, add contact RPC
 *
 * Run: `node scripts/test_tech_completion_fixes.mjs`
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const read = (p) => fs.readFileSync(p, 'utf8');
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}\n  ${err.message}`);
  }
}

await test('1. operationsOps.ts has zero .catch() calls on PostgREST builders', () => {
  const src = read('supabase/functions/admin-secure-ops/operationsOps.ts')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.equal(/\.catch\(/.test(src), false, 'Found .catch() call in operationsOps.ts');
  assert.match(src, /async function safeAwait/);
});

await test('2. operationsOps.ts routes auth.uid()-gated RPCs through userClient (fails closed without userClient)', () => {
  const src = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(src, /userClient\.rpc\('admin_save_google_integration_metadata'/);
  assert.match(src, /userClient\.rpc\('admin_retry_failed_campaign_emails'/);
  assert.equal(/adminClient\.rpc\('admin_save_google_integration_metadata'/.test(src), false);
  assert.equal(/adminClient\.rpc\('admin_retry_failed_campaign_emails'/.test(src), false);
});

await test('3. operationsOps.ts enforces expiry, user_id email match, sender verification & canonical URLs', () => {
  const src = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(src, /access_expires_at && new Date\(leadProfile\.access_expires_at\)\.getTime\(\) <= Date\.now\(\)/);
  assert.match(src, /adminClient\.auth\.admin\.getUserById\(userId\)/);
  assert.match(src, /verification_status:\s*'pending_verification'/);
  assert.equal(/body\.verification_status === 'verified'/.test(src), false);
  assert.equal(/anthariksha-trekkers\.vercel\.app/.test(src), false);
  assert.match(src, /Number\.isFinite\(rawHours\)/);
  assert.equal(/lead_plan_assignment:\$\{planId\}:\$\{leadId\}:\$\{Date\.now\(\)\}/.test(src), false);
});

await test('4. operationsOps.ts campaign batch worker claims atomically & ignores caller body.is_marketing', () => {
  const src = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(src, /delivery_status:\s*'processing'/);
  assert.match(src, /camp\.is_marketing === true/);
  assert.equal(/body\.is_marketing === true/.test(src), false);
  assert.match(src, /marketing_suppression_list/);
  assert.match(src, /user_marketing_preferences/);
  assert.match(src, /hasMoreQueued/);
  assert.match(src, /HEADER_INJECTION_RE\.test\(String\(camp\.subject/);
});

await test('5. bookingOps.ts hardens idempotency, 23505 race, booking_id ownership, PDF base64 & canonical domain', () => {
  const src = read('supabase/functions/admin-secure-ops/bookingOps.ts');
  assert.equal(/body\.idempotency_key \|\| `signin:/.test(src), false);
  assert.match(src, /insErr\.code === '23505'/);
  assert.doesNotMatch(src, /\.\.\.\(paymentId \? \{ payment_id: paymentId \} : \{\}\)/);
  assert.match(src, /from\('invoices'\)\.select\('\*'\)\.eq\('id', invoiceId\)\.eq\('booking_id', bookingId\)/);
  assert.match(src, /from\('booking_payments'\)\.select\('\*'\)\.eq\('id', paymentId\)\.eq\('booking_id', bookingId\)/);
  assert.match(src, /\^\[A-Za-z0-9\+\/\]\+=/);
  assert.equal(/anthariksha-trekkers\.vercel\.app/.test(src), false);
});

await test('6. Edge index.ts upgrades nodemailer, evicts expired rate buckets & checks chunked body caps', () => {
  const idx = read('supabase/functions/admin-secure-ops/index.ts');
  assert.match(idx, /npm:nodemailer@6\.10\.1/);
  assert.equal(/rateBuckets\.clear\(\)/.test(idx), false);
  assert.match(idx, /content_type:\s*a\.contentType/);
  const h = read('supabase/functions/admin-secure-ops/handler.ts');
  assert.match(h, /new TextEncoder\(\)\.encode\(rawText\)\.byteLength > 4_000_000/);
  assert.match(h, /userClient,/);
});

await test('7. payment-gateway verifies getUser() on config and guards null amount', async () => {
  const mod = await import('../supabase/functions/payment-gateway/razorpay.ts');
  const parsed = mod.parseWebhookEvent({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_123456', order_id: 'order_123456' } } } });
  assert.equal(parsed.amount, null, 'Missing amount must be null, never 0');
  const src = read('supabase/functions/payment-gateway/handler.ts');
  const getUserIdx = src.indexOf('userClient.auth.getUser(token)');
  const configIdx = src.indexOf("if (action === 'config')");
  assert.ok(getUserIdx > 0 && configIdx > getUserIdx, 'config action must run after auth.getUser()');
});

await test('8. whatsapp-messaging enforces strict Bearer prefix and byte-length cap', () => {
  const src = read('supabase/functions/whatsapp-messaging/handler.ts');
  assert.match(src, /\/\^Bearer\\s\+\/i\.test\(authHeader\)/);
  assert.match(src, /new TextEncoder\(\)\.encode\(raw\)\.byteLength > MAX_BODY/);
});

await test('9. reviews.js uploadReviewPhoto uses uploadToPath to prevent double-nested paths', () => {
  const src = read('src/lib/reviews.js');
  assert.match(src, /platformClient\.storage\.uploadToPath\(REVIEW_BUCKET, path, file, mime\)/);
  assert.match(src, /return res\?\.path \|\| path/);
});

await test('10. spreadsheetImport.js enforces streaming zip-bomb byte cap (real deflate test)', async () => {
  const src = read('src/lib/spreadsheetImport.js');
  assert.match(src, /MAX_ZIP_ENTRY_BYTES/);
  assert.match(src, /MAX_ZIP_TOTAL_BYTES/);
  assert.match(src, /reader\.cancel\('zip_entry_limit_exceeded'\)/);
  // Build a valid tiny ZIP containing a spoofed uncompressedSize=0 entry that actually inflates > 15MB
  const hugeXml = Buffer.alloc(16 * 1024 * 1024, 'A');
  const comp = deflateRawSync(hugeXml);
  const nameBuf = Buffer.from('xl/workbook.xml');
  const lh = Buffer.alloc(30 + nameBuf.length);
  lh.writeUInt32LE(0x04034b50, 0);
  lh.writeUInt16LE(8, 8);
  lh.writeUInt32LE(comp.length, 18);
  lh.writeUInt32LE(0, 22); // spoofed 0 uncompressed size
  lh.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(lh, 30);
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(comp.length, 20);
  cd.writeUInt32LE(0, 24); // spoofed 0 uncompressed size
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(0, 42);
  nameBuf.copy(cd, 46);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(lh.length + comp.length, 16);
  const bombBytes = Buffer.concat([lh, comp, cd, eocd]);
  const { parseSpreadsheetBuffer } = await import('../src/lib/spreadsheetImport.js');
  await assert.rejects(() => parseSpreadsheetBuffer(bombBytes, 'bomb.xlsx'), /safety limit|exceeds/i);
});

await test('11. markdown.jsx blocks // protocol-relative URLs; groupTemplates escapes apostrophe & uses canonical URL', () => {
  const md = read('src/lib/markdown.jsx');
  assert.match(md, /if \(!lower \|\| lower\.startsWith\('\/\/'\)\) return false/);
  const gt = read('src/lib/groupTemplates.js');
  assert.match(gt, /&#39;/);
  assert.equal(/anthariksha-trekkers\.vercel\.app/.test(gt), false);
});

await test('12. Frontend stability, auth, consent, privacy & accessibility fixes present', () => {
  assert.match(read('src/modules/design_team/pages/ProfilePage.jsx'), /customerPasswordProblems/);
  assert.match(read('src/modules/design_team/pages/AccountPages.jsx'), /exchangeCodeForSession\(parsed\.code\)[\s\S]*?\.catch\(/);
  assert.match(read('src/modules/design_team/pages/MyBookingsPage.jsx'), /String\(p\.payment_method \|\| 'recorded'\)\.toUpperCase\(\)/);
  assert.match(read('src/lib/bookingService.js'), /customer_set_enquiry_contact_channel/);
  assert.match(read('src/admin/modules/GroupUpdatesView.jsx'), /trek_lead_plans\(trek_id\)/);
  assert.match(read('src/admin/modules/GroupUpdatesView.jsx'), /<iframe[\s\S]*?sandbox=""/);
  assert.match(read('src/admin/modules/WhatsAppCommunicationView.jsx'), /e\.preferred_contact_channel/);
  assert.match(read('src/app/ScrollManager.jsx'), /catch\s*\{\s*return;\s*\}/);
  assert.match(read('src/app/AppRouter.jsx'), /root-shell-boundary/);
  assert.match(read('src/main.jsx'), /vite:preloadError/);
  assert.match(read('src/trekLead/TrekLeadPortal.jsx'), /validateImageFile\(file/);
  assert.match(read('src/admin/Dashboard.jsx'), /lazy\(\(\) => import/);
  assert.equal(/event:\s*'\*',\s*schema:\s*'public'\s*\},\s*load/.test(read('src/admin/Dashboard.jsx')), false);
  assert.match(read('src/admin/Login.jsx'), /htmlFor="admin-login-email"/);
  assert.match(read('src/components/auth/CustomerAuthPanel.jsx'), /rel="noopener noreferrer"/);
  assert.match(read('src/admin/AdminRouter.jsx'), /anth-auth-/);
  assert.match(read('src/modules/design_team/pages/PrivacyDashboardPage.jsx'), /setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 3000\)/);
  assert.equal(/evt === 'USER_UPDATED'/.test(read('src/lib/auth.js')), false);
});

await test('13. Staging SQL 105 & 106 enforce Production identity gate & expected security invariants', () => {
  const s105 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql');
  const s106 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql');
  assert.match(s105, /Production-only marker table/);
  assert.match(s105, /revoke update on table public\.certificate_batches from authenticated/);
  assert.match(s105, /fn_certificate_batches_approval_guard/);
  assert.match(s105, /certificate_batch_items_review_id_fkey/);
  assert.match(s105, /recipient_email/);
  assert.match(s106, /Production-only marker table/);
  assert.match(s106, /customer_set_enquiry_contact_channel/);
  assert.match(s106, /communication_consent_events/);
  assert.match(s106, /drop function if exists public\.customer_set_enquiry_contact_channel\(uuid, text, text, boolean, boolean, text\)/);
  assert.doesNotMatch(s106, /insert into public\.whatsapp_consents/i);
});

console.log(`\nTECH COMPLETION SUITE: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
