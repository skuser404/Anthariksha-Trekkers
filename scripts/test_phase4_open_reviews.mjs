/**
 * Phase 4 Verification Suite — Open Reviews, Admin Login Toggle,
 * 5 Moderation Statuses, 4 Verification Tiers, Certificate Audit & True .XLSX Export.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { buildXlsxBytes } from '../src/lib/xlsxExport.js';
import { parseSpreadsheetBuffer } from '../src/lib/spreadsheetImport.js';
import {
  REVIEW_PRIVACY_NOTICE,
  REVIEW_STATUS_LABELS,
  buildCertificatesWorkbook,
  buildFullReviewsWorkbook,
  describeReviewVerificationTiers,
  validateOpenReviewPayload
} from '../src/lib/reviewCompliance.js';
import { describeModerationResult } from '../src/lib/reviewModeration.js';

const ROOT = path.resolve('.');
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

await test('XLSX binary builder produces valid OOXML & round-trips through spreadsheetImport and XML parser with formula neutralization', async () => {
  const wb = buildFullReviewsWorkbook([
    {
      id: 'rev-1',
      private_traveller_name: '=CMD|calc',
      submitter_email: 'trekker@example.com',
      trek_id: 'kudremukh',
      trek_name: 'Kudremukh Peak Trek',
      participation_date: '2026-12-10',
      rating: 5,
      trek_experience_rating: 5,
      trek_leader_name: 'Manoj',
      trek_leader_rating: null,
      transportation_rating: 4,
      coordination_rating: 5,
      safety_rating: 5,
      enjoyed_most: 'Sunrise above Shola ridges 🏔️ — G. Sunil Kumar & Anushka',
      could_improve: '+something',
      body: 'Well organized climb!',
      submitted_at: '2026-12-19T08:00:00Z',
      moderation_status: 'needs_clarification',
      customer_submitted: true,
      identity_verified: true,
      participation_verified: false,
      certificate_full_name: '  Aarav   Sharma ',
      certificate_approval_status: 'pending'
    }
  ], { includeEmail: true });

  assert.ok(wb.headers.includes('Overall Rating'));
  assert.ok(wb.headers.includes('Certificate Display Name'));
  const bytes = buildXlsxBytes(wb);
  assert.equal(bytes[0], 0x50, 'PK signature byte 0');
  assert.equal(bytes[1], 0x4b, 'PK signature byte 1');

  // Round-trip through parseSpreadsheetBuffer using a Participant Sheet compatible header
  const participantWb = {
    headers: ['Customer name', 'Email address', 'Trek', 'Phone'],
    rows: [['Aarav Sharma', 'aarav@example.com', '=HYPERLINK("bad")', '9876543210']],
    sheetName: 'Participants'
  };
  const participantBytes = buildXlsxBytes(participantWb);
  const parsed = await parseSpreadsheetBuffer(
    participantBytes.buffer.slice(participantBytes.byteOffset, participantBytes.byteOffset + participantBytes.byteLength),
    'participants.xlsx'
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].customer_name, 'Aarav Sharma');
  assert.equal(parsed[0].email, 'aarav@example.com');
  assert.ok(String(parsed[0].trek_name || '').startsWith("'="), 'Formula neutralized with leading apostrophe');

  // Check Full Reviews workbook cell contents & UTF-8 directly inside ZIP worksheet XML
  const rawXml = new TextDecoder('utf-8').decode(bytes);
  assert.match(rawXml, /('=|&apos;=)CMD/i);
  assert.match(rawXml, /Mountain|Shola|🏔️/);
  assert.match(rawXml, /G\. Sunil Kumar/);
  assert.match(rawXml, /Needs clarification/);
  assert.match(rawXml, /Identity-verified/);
  assert.match(rawXml, />N\/A</);

  const certWb = buildCertificatesWorkbook([
    { review_id: 'c1', trek_name: 'Kudremukh', certificate_full_name: 'Meera Nair', certificate_email: 'meera@example.com' },
    { review_id: 'c1', trek_name: 'Kudremukh', certificate_full_name: 'Duplicate', certificate_email: 'dup@example.com' },
    { review_id: 'c2', trek_name: 'Kyatanamakki', certificate_full_name: 'Rohan Rao', certificate_email: 'rohan@example.com' }
  ]);
  assert.equal(certWb.rows.length, 2, 'Certificate workbook deduplicates duplicate review IDs');
  const certBytes = buildXlsxBytes(certWb);
  assert.equal(certBytes[0], 0x50);
  assert.equal(certBytes[1], 0x4b);
});

await test('Privacy notice is verbatim & open review validator enforces core constraints', () => {
  const expectedNotice =
    'Your information is collected only for review management, service improvement and the purposes explained in our privacy policy. Your personal information will not be sold or shared for marketing purposes. We protect your information using appropriate security controls.';
  assert.equal(REVIEW_PRIVACY_NOTICE, expectedNotice);

  // Guest submission requires valid email and date, not a booking ID
  assert.match(validateOpenReviewPayload({ customer_name: 'A', trek_id: 'kudremukh', participation_date: '2026-12-10', rating: 5, email: 'a@b.com', is_guest: true }), /full name/i);
  assert.match(validateOpenReviewPayload({ customer_name: 'Aarav', trek_id: 'kudremukh', participation_date: '2026-12-10', rating: 5, email: '', is_guest: true }), /email/i);
  assert.match(validateOpenReviewPayload({ customer_name: 'Aarav', trek_id: 'kudremukh', participation_date: '', rating: 5, email: 'a@b.com', is_guest: true }), /date/i);
  assert.match(validateOpenReviewPayload({ customer_name: 'Aarav', trek_id: 'kudremukh', participation_date: '2026-12-10', rating: 0, email: 'a@b.com', is_guest: true }), /Overall rating/i);
  assert.match(validateOpenReviewPayload({ customer_name: 'Aarav', trek_id: 'kudremukh', participation_date: '2026-12-10', rating: 5, email: 'a@b.com', certificate_full_name: 'X', is_guest: true }), /Certificate display name/i);
  assert.equal(
    validateOpenReviewPayload({
      customer_name: 'Aarav Sharma',
      trek_id: 'kudremukh',
      participation_date: '2026-12-10',
      rating: 5,
      email: 'aarav@example.com',
      certificate_full_name: 'Aarav Sharma',
      is_guest: true
    }),
    null,
    'Open guest review without booking_id passes validation cleanly'
  );
});

await test('Verification tiers & extended moderation statuses return expected labels', () => {
  assert.deepEqual(
    describeReviewVerificationTiers({ customer_submitted: true }),
    ['Customer-submitted']
  );
  assert.deepEqual(
    describeReviewVerificationTiers({
      customer_submitted: true,
      identity_verified: true,
      participation_verified: true,
      moderation_status: 'approved'
    }),
    ['Customer-submitted', 'Identity-verified', 'Participation-verified', 'Admin-approved']
  );
  assert.equal(describeModerationResult({ moderation_status: 'needs_clarification' }, 'Needs clarification').kind, 'success');
  assert.match(describeModerationResult({ moderation_status: 'needs_clarification' }, 'Needs clarification').message, /not public/);
  assert.equal(describeModerationResult({ moderation_status: 'archived' }, 'Archive').kind, 'success');
  assert.match(describeModerationResult({ moderation_status: 'archived' }, 'Archive').message, /not public/);
});

await test('SQL 98, 98V, 98R satisfy Staging-only, audit_log schema, security definer, and open/toggle enforcement', () => {
  const sql98 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/98_REVIEW_SETTINGS_AND_OPEN_SUBMISSION.sql');
  const sql98v = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/98V_REVIEW_SETTINGS_AND_OPEN_SUBMISSION_VERIFICATION.sql');
  const sql98r = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/98R_REVIEW_SETTINGS_AND_OPEN_SUBMISSION_ROLLBACK.sql');

  assert.match(sql98, /STAGING ONLY/i);
  assert.match(sql98, /begin;[\s\S]*commit;/i);
  assert.doesNotMatch(sql98, /nyeuhreixmpajemmhhwb/, 'Never targets production project');
  assert.match(sql98, /insert into public\.audit_log \(actor, action, entity, entity_id, meta\)/);
  assert.doesNotMatch(sql98, /insert into public\.audit_log\s*\([^)]*(actor_id|entity_type|metadata)/i, 'Uses exact audit_log column names');
  assert.match(sql98, /require_customer_login_for_reviews boolean not null default false/);
  assert.match(sql98, /CUSTOMER_LOGIN_REQUIRED/);
  assert.match(sql98, /security definer\s+set search_path = pg_catalog, pg_temp/i);
  assert.match(sql98, /admin_mfa_satisfied\(\)/);
  assert.match(sql98, /'needs_clarification', 'archived'/);
  assert.match(sql98, /marketing_consent boolean not null default false/);
  assert.match(sql98, /overall_review text/);
  assert.match(sql98, /certificate_approval_status/);

  assert.doesNotMatch(sql98v, /^\s*(insert|update|delete|drop|alter|create)\b/im, '98V is read-only');
  assert.match(sql98r, /drop function if exists public\.submit_open_trek_review/i);
  assert.match(sql98r, /Preserves all submitted/i);
});

await test('Review UI, Moderation Dashboard, Export Panel & Public Review Entrypoints wire open workflow & controls', () => {
  const reviewPage = read('src/modules/reviews/ReviewPage.jsx');
  const modView = read('src/admin/editors/ReviewModerationView.jsx');
  const qrPanel = read('src/admin/editors/ReviewQrAndExportPanel.jsx');
  const trekReviews = read('src/components/reviews/TrekReviews.jsx');
  const testimonials = read('src/components/Testimonials.jsx');

  assert.doesNotMatch(reviewPage, /DEFAULT_TREK_LEADERS\.map\(\(name/);
  assert.doesNotMatch(reviewPage, /No completed verified bookings found yet/);
  assert.match(reviewPage, /fetchReviewSubmissionPolicy/);
  assert.match(reviewPage, /submitOpenReview/);
  assert.match(reviewPage, /REVIEW_PRIVACY_NOTICE/);
  assert.match(reviewPage, /formatPublicReviewRef\(submittedResult\??\.review_id\)/, 'Hides raw database UUID behind 6-digit reference number');
  assert.doesNotMatch(reviewPage, />\{submittedResult\??\.review_id\}</, 'Must not print raw review UUID directly in confirmation text');
  assert.match(reviewPage, /marketing-consent-checkbox/);
  assert.match(reviewPage, /anth\.review_draft\.v1/);
  assert.match(reviewPage, /window\.history\.replaceState/);
  assert.match(reviewPage, /#F6E6B8/);

  assert.match(modView, /adminSetReviewLoginRequirement/);
  assert.match(modView, /adminVerifyReviewStatus/);
  assert.match(modView, /adminUpdateReviewCertificateDetails/);
  assert.match(modView, /buildFullReviewsWorkbook/);
  assert.match(modView, /triggerXlsxDownload/);
  assert.match(modView, /needs_clarification/);
  assert.match(modView, /archived/);

  assert.match(qrPanel, /buildCertificatesWorkbook/);
  assert.match(qrPanel, /triggerXlsxDownload/);
  assert.match(trekReviews, /to=\{.*\/review/);
  assert.match(testimonials, /to="\/review"/);
});

console.log(`\nPHASE 4 RESULTS: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
