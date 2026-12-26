/**
 * Acceptance test suite for the Itinerary Approval Status Alert requirement.
 * Verifies all 6 acceptance criteria + zero buttons/enquiry prompts/dismiss/modals
 * + exact owner-requested wording + admin MFA RPC wiring + treks.js status forwarding.
 *
 * Local only — zero network, zero database mutations, zero Production access.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ITINERARY_APPROVAL_NOTICE,
  isItineraryApproved,
  shouldShowItineraryApprovalAlert
} from '../src/lib/announcements.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${err?.stack || err}`);
  }
}

test('1. Exact owner-requested alert copy (informational only, no enquiry prompt)', () => {
  assert.equal(ITINERARY_APPROVAL_NOTICE.title, 'Important Notice — Itinerary Not Yet Confirmed');
  assert.equal(
    ITINERARY_APPROVAL_NOTICE.body,
    'This itinerary is currently under review and has not yet received final approval. The details shown are provisional and may be revised.'
  );
  assert.doesNotMatch(ITINERARY_APPROVAL_NOTICE.body, /contact us|ask us|enquire/i);
});

test('2. Approval logic never infers confirmation from visibility or unapproved statuses', () => {
  for (const s of ['tentative', 'under_review', 'updated', 'draft', 'pending', 'rejected', null, undefined, '', 'unknown']) {
    assert.equal(isItineraryApproved(s, 'published'), false, `status=${String(s)} must not be approved`);
    assert.equal(shouldShowItineraryApprovalAlert(s, 'published'), true, `status=${String(s)} must show alert`);
  }
  // Draft/rejected/unpublished/archived publication status must NOT appear confirmed even if itinerary_status='confirmed'
  for (const pub of ['draft', 'pending', 'rejected', 'unpublished', 'archived', 'under_review']) {
    assert.equal(isItineraryApproved('confirmed', pub), false, `pub=${pub} must not appear confirmed`);
    assert.equal(shouldShowItineraryApprovalAlert('confirmed', pub), true, `pub=${pub} must show alert`);
  }
  // Approved & published hides provisional alert automatically
  assert.equal(isItineraryApproved('confirmed', 'published'), true);
  assert.equal(shouldShowItineraryApprovalAlert('confirmed', 'published'), false);
  assert.equal(isItineraryApproved('CONFIRMED', 'published'), true);
});

test('3. treks.js trekOverrideFromRow forwards live Supabase itinerary_status to public pages', () => {
  const treksSrc = read('src/lib/treks.js');
  assert.match(treksSrc, /itinerary_status:\s*row\.itinerary_status\s*\|\|\s*null/);
  assert.match(treksSrc, /publicationStatus:\s*row\.publication_status\s*\|\|\s*'published'/);
});

test('4. Component renders non-intrusively with zero buttons, links, dismiss icons, emojis, or popups', () => {
  const comp = read('src/components/ItineraryApprovalAlert.jsx');
  const code = comp.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.match(code, /role="note"/);
  assert.match(code, /shouldShowItineraryApprovalAlert/);
  assert.match(code, /AlertTriangle/);
  assert.doesNotMatch(code, /<button\b/i, 'must not include dismiss or CTA buttons');
  assert.doesNotMatch(code, /<a\b|<Link\b/i, 'must not include enquiry/contact links');
  assert.doesNotMatch(code, /role="dialog"|\bmodal\b|\balert\(|\bconfirm\(/i, 'must not use popup/modal/browser alert');
  assert.doesNotMatch(code, /contact us|ask us|enquire/i, 'must remain purely informational');
  assert.doesNotMatch(code, /[\u{1F300}-\u{1FAFF}]/u, 'must not contain decorative emojis');
});

test('5. All public itinerary pages display ItineraryApprovalAlert near the title and itinerary section', () => {
  const trek = read('src/modules/design_team/pages/TrekItineraryPage.jsx');
  assert.match(trek, /import ItineraryApprovalAlert/);
  assert.match(trek, /data-testid="trek-itinerary-status-badge"/);
  assert.match(trek, /data-testid="trek-itinerary-advisory"/);
  assert.match(trek, /!isItineraryApproved\(trek\.itinerary_status, trek\.publicationStatus\)/);

  const gok = read('src/modules/design_team/pages/GokarnaNewYearPage.jsx');
  assert.match(gok, /import ItineraryApprovalAlert/);
  assert.match(gok, /gokarna-itinerary-approval-alert/);

  const state = read('src/modules/state_tourism/pages/StateItineraryDetailPage.jsx');
  assert.match(state, /import ItineraryApprovalAlert/);
  assert.match(state, /state-itinerary-approval-alert/);
});

test('6. Admin ItineraryEditor connects to Step 115 MFA-guarded admin_set_trek_itinerary_status RPC with exact p_reason and treks.edit gate', () => {
  const ed = read('src/admin/editors/ItineraryEditor.jsx');
  assert.match(ed, /admin-itinerary-approval-panel/);
  assert.match(ed, /admin_set_trek_itinerary_status/);
  assert.match(ed, /p_reason:\s*approvalNote\.trim\(\)\s*\|\|\s*null/);
  assert.doesNotMatch(ed, /p_note:/, 'must match Step 115 RPC parameter p_reason');
  assert.match(ed, /const canApproveItinerary = canMutate\('treks', 'edit'\)/);
  assert.match(ed, /const canApproveStateItinerary = canMutate\('cms', 'publish'\)/);
  assert.match(ed, /requestStepUp\(isState \? 'state_itinerary_status' : 'trek_itinerary_status'\)/);
  assert.match(ed, /const canAct = isStateCircuit \? canApproveStateItinerary : canApproveItinerary/);
  assert.match(ed, /disabled=\{!canAct \|\| approvalBusy/);
  assert.match(ed, /Approve & Confirm/);
});

test('7. State tourism itinerary approval SQL 120 / read-only 120V / rollback 120R safety gates', () => {
  const m = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/120_STATE_ITINERARY_APPROVAL_WORKFLOW.sql');
  const v = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/120V_STATE_ITINERARY_APPROVAL_VERIFICATION.sql');
  const r = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/120R_STATE_ITINERARY_APPROVAL_ROLLBACK.sql');
  assert.match(m, /STAGING ONLY \(uygidabjpzbcmmgwnrku\)/);
  assert.match(m, /attendance_audit/);
  assert.match(m, /v_treks < 28/);
  assert.match(m, /default 'tentative'/);
  assert.match(m, /fn_can_publish_tourism_cms\(\)/);
  assert.match(m, /admin_mfa_satisfied\(\)/);
  assert.match(m, /set search_path = pg_catalog, pg_temp/);
  assert.match(m, /case when v_status = 'confirmed' then v_uid else null end/);
  assert.match(m, /state_itinerary_status_changed/);
  assert.match(m, /revoke all on function public\.admin_set_state_itinerary_status\(text, text, text\) from public, anon/);
  assert.ok(!/\b(insert|update|delete|truncate|alter|create|drop|grant|revoke)\b/i.test(v.replace(/--[^\n]*/g, '').replace(/'(?:''|[^'])*'/g, "''")), '120V must be read-only');
  assert.match(r, /drop function if exists public\.admin_set_state_itinerary_status/);
  assert.match(r, /drop column if exists itinerary_status/);
});

test('8. State itineraries never misuse verification_status as approval; admin publish gates enforced', () => {
  const st = read('src/lib/stateTourism.js');
  assert.match(st, /itinerary_status:\s*row\.itinerary_status\s*\|\|\s*'tentative'/);
  assert.match(st, /itinerary_status:\s*i\.itinerary_status\s*\|\|\s*'tentative'/);
  assert.doesNotMatch(st, /itinerary_status:.*verification_status/);

  const uc = read('src/lib/unifiedCatalog.js');
  assert.match(uc, /stateItineraryId:\s*dbItn\?\.id\s*\|\|\s*null/);
  assert.match(uc, /itinerary_status:\s*dbItn\?\.itinerary_status\s*\|\|\s*db\?\.itinerary_status\s*\|\|\s*'tentative'/);

  const page = read('src/modules/state_tourism/pages/StateItineraryDetailPage.jsx');
  assert.match(page, /data-testid="state-itinerary-status-badge"/);
  assert.match(page, /research notes do not constitute final confirmation/i);

  const ed = read('src/admin/editors/ItineraryEditor.jsx');
  assert.match(ed, /admin_set_state_itinerary_status/);
  assert.match(ed, /const canApproveStateItinerary = canMutate\('cms', 'publish'\)/);

  const tn = read('src/admin/editors/TamilNaduTourismView.jsx');
  assert.match(tn, /const canPublish = canMutate\('cms', 'publish'\)/);
  assert.doesNotMatch(tn, /disabled=\{!editable \|\| saving\}\s+onClick=\{\(\) => runApprovalRpc/);
});

console.log(`\nITINERARY APPROVAL ALERT: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
