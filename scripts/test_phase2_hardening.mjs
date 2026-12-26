#!/usr/bin/env node
/**
 * Phase 2 Engineering Hardening Regression Suite.
 * Verifies every P0/P1/P2/P3 fix applied during Phase 2:
 *   - Backup v2 envelope preservation & plaintext pagination/truncation notice
 *   - GroupPicturesManager RBAC parity with iamPolicy.js ('admin' tier included)
 *   - ThemeStudioView noopener,noreferrer; AdminRouter health fetch timeout; CSV 5MB guard
 *   - BookingModal non-variant packageVariant=null & contactSaved=false disclosure
 *   - bookingService consent alignment, invoke() error handling & sign-in guard order
 *   - TrekLeadPortal dedup initial load & UUID-safe evidence filename
 *   - emailTemplates post-render CRLF stripping & portal_url CTA preservation
 *   - bookingOps payment_id safe insert, retry_booking_email double-increment/leak/409 fixes
 *   - operationsOps atomic claim error handling, fail-closed suppression, whatsapp_group_link, 'processing'
 *   - iam.ts use_recovery_code profiles check & session revocation error handling
 *   - whatsapp-messaging db_errors persistence guard & null code handling
 *   - payment-gateway attach alert & order lookup error guard
 *   - SQL 109/109V/109R Production marker gates & additive invariants
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failures.push({ name, err });
    console.error(`FAIL  ${name}: ${err?.message || err}`);
  }
}

await test('1. CloudAndBackupView preserves v2 HKDF envelope fields and paginates plaintext export', () => {
  const src = read('src/admin/modules/CloudAndBackupView.jsx');
  assert.match(src, /encryptionVersion:\s*encVer/);
  assert.match(src, /kdf:\s*data\.kdf/);
  assert.match(src, /saltHex:\s*data\.saltHex/);
  assert.match(src, /aad:\s*data\.aad/);
  assert.match(src, /anthariksha-aes256gcm-v2/);
  assert.match(src, /offset \+= PAGE/);
  assert.match(src, /truncatedTables/);
  assert.doesNotMatch(src, /catch\s*\{\s*\}/);
});

await test('2. GroupPicturesManager grants admin tier role matching iamPolicy.js', () => {
  const src = read('src/admin/editors/GroupPicturesManager.jsx');
  assert.match(src, /MANAGER_ROLES\s*=\s*\['super_admin',\s*'admin',\s*'content_admin'\]/);
});

await test('3. ThemeStudioView noopener, AdminRouter fetch timeout, CatalogueImportView 5MB guard', () => {
  assert.match(read('src/admin/modules/ThemeStudioView.jsx'), /`noopener`,\s*`noreferrer`/);
  assert.match(read('src/admin/AdminRouter.jsx'), /new AbortController\(\)/);
  assert.match(read('src/admin/modules/CatalogueImportView.jsx'), /file\.size\s*>\s*5\s*\*\s*1024\s*\*\s*1024/);
});

await test('4. BookingModal enables universal transport options via resolveTrekTransportOptions & discloses contactSaved=false', () => {
  const src = read('src/components/BookingModal.jsx');
  assert.match(src, /resolveTrekTransportOptions/);
  assert.match(src, /const supportsVariants = true;/);
  assert.match(src, /submitted\.contactSaved === false/);
  assert.match(src, /submitted\.emailStatus\?\.deliveryStatus === 'failed'/);
});

await test('5. bookingService aligns WhatsApp consent flags, checks invoke errors & marks sign-in after ok', () => {
  const src = read('src/lib/bookingService.js');
  assert.match(src, /p_service_consent:\s*Boolean\(wantWhatsapp && contact\.serviceConsent\)/);
  assert.match(src, /p_marketing_consent:\s*Boolean\(contact\.marketingConsent && wa\.valid\)/);
  assert.match(src, /p_notify_staff:\s*true/);
  assert.match(src, /const \{ data: emailData, error: emailErr \} = await supabase\.functions\.invoke/);
  assert.match(src, /const \{ error: notifyErr \} = await supabase\.functions\.invoke/);
  assert.match(src, /if \(data\?\.ok !== false\)\s*\{\s*try \{ window\.sessionStorage\.setItem\(SIGNIN_NOTIFY_KEY/);
});

await test('6. TrekLeadPortal avoids duplicate initial loadPlanDetails & uses UUID-safe evidence path', () => {
  const src = read('src/trekLead/TrekLeadPortal.jsx');
  assert.match(src, /crypto\.randomUUID/);
  assert.doesNotMatch(src, /Date\.now\(\)\}-\$\{safeName\}/);
  assert.match(src, /if \(!selectedPlanId\)[\s\S]*?setSelectedPlanId\(chosenPlan\);[\s\S]*?\} else \{[\s\S]*?await loadPlanDetails\(chosenPlan\);/);
});

await test('7. emailTemplates strips CRLF post-render and preserves lead portal_url in button CTA', () => {
  const src = read('supabase/functions/admin-secure-ops/emailTemplates.ts');
  assert.match(src, /\.replace\(\/\[\\r\\n\\0\]\+\/g,\s*' '\)/);
  assert.match(src, /ctaUrl:\s*safeHttpsOrInternalUrl\(vars\.portal_url/);
});

await test('8. bookingOps removes nonexistent payment_id insert and fixes retry_booking_email bugs', () => {
  const src = read('supabase/functions/admin-secure-ops/bookingOps.ts');
  assert.doesNotMatch(src, /\.\.\.\(paymentId \? \{ payment_id: paymentId \} : \{\}\)/);
  assert.match(src, /ev\.status === 'sent' \|\| ev\.status === 'delivered'/);
  assert.match(src, /ev\.template_key === 'admin_new_enquiry_alert'/);
  assert.match(src, /retryCount:\s*Number\(ev\.attempt_count \|\| 0\)\s*\n/);
});

await test('9. operationsOps checks claim error, fails closed on suppression, uses processing & whatsapp_group_link', () => {
  const src = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(src, /if \(claimErr\)/);
  assert.match(src, /camp\.whatsapp_group_link/);
  assert.match(src, /Could not verify marketing suppression status/);
  assert.match(src, /oauth_consent_status:\s*providerType === 'google_oauth_gmail' \? 'pending_oauth' : 'not_applicable'/);
  assert.match(src, /const finalStatus = hasMoreQueued\s*\?\s*'processing'/);
  assert.doesNotMatch(src, /'in_progress'/);
  assert.doesNotMatch(src, /cancelErr\.message/);
  assert.match(src, /access_expires_at must be a valid date/);
  assert.match(src, /\.not\('email_status', 'in', '\(sent,delivered\)'\)/);
});

await test('10. iam.ts use_recovery_code checks profiles and handles session revocation failures', () => {
  const src = read('supabase/functions/admin-secure-ops/iam.ts');
  assert.match(src, /profile\.role !== 'admin'/);
  assert.match(src, /if \(sessRes\.error \|\| privRes\.error\)/);
  assert.match(src, /Active sessions were revoked/);
});

await test('11. whatsapp-messaging tracks db_errors & guards null code and AbortSignal.timeout', () => {
  const src = read('supabase/functions/whatsapp-messaging/handler.ts');
  assert.match(src, /let dbErrors = 0;/);
  assert.match(src, /if \(msErr\) dbErrors \+= 1;/);
  assert.match(src, /body\?\.error\?\.code != null \? Number\(body\.error\.code\) : NaN/);
  assert.match(src, /typeof AbortSignal\.timeout === 'function'/);
  assert.match(src, /return json\(dbErrors > 0 \? \{ \.\.\.result, db_errors: dbErrors \} : result, dbErrors > 0 \? 500 : 200\)/);
});

await test('12. payment-gateway checks order lookup error and logs orphan provider order alerts', () => {
  const src = read('supabase/functions/payment-gateway/handler.ts');
  assert.match(src, /orphan provider order attach failed/);
  assert.match(src, /if \(ownErr\) return json\(/);
  assert.doesNotMatch(src, /Our team has been notified\./);
});

await test('13. Prepared Staging SQL 109/109V/109R enforce Production gate and schema fixes', () => {
  const mig = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/109_PHASE2_BACKEND_SCHEMA_FIXES.sql');
  const ver = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql');
  const rb = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql');
  for (const [label, sql] of [['109', mig], ['109R', rb]]) {
    assert.match(sql, /attendance_audit/, `${label} missing Production marker gate`);
    assert.match(sql, /rotation_schedule_imports/, `${label} missing marker`);
    assert.match(sql, /raise exception 'ABORTED/i, `${label} must abort on Production`);
  }
  assert.match(mig, /'processing'/);
  assert.match(mig, /add column if not exists payment_id uuid/);
  assert.match(mig, /add column if not exists is_marketing boolean/);
  assert.match(mig, /trg_refunds_no_overrefund/);
  assert.match(mig, /for update/);
  assert.doesNotMatch(mig, /\bdrop table\b|\btruncate\b|\bdelete from\b/i);
  assert.match(ver, /06_refunds_cumulative_guard_trigger/);
  assert.match(rb, /drop trigger if exists trg_refunds_no_overrefund/);
});

console.log(`\nPHASE 2 HARDENING SUITE: ${passed} passed, ${failures.length} failed.`);
if (failures.length > 0) process.exit(1);
