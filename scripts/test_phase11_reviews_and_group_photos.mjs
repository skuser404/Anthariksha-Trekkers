/**
 * Phase 11 — Complete Review System (22 scenarios) & Group Photos Management Tests.
 * Runs locally in Node (zero network, zero mutation of hosted databases).
 * Executed automatically by `npm run quality:gate`.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeCategoryAverage,
  resolvePublicReviewerName,
  validateOpenReviewPayload
} from '../src/lib/reviewCompliance.js';
import { describeModerationResult } from '../src/lib/reviewModeration.js';
import { detectImageFormat, validateImageFile, ImageValidationError } from '../src/lib/imageValidation.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${err?.message || err}`);
  }
}

const REVIEWS_LIB = read('src/lib/reviews.js');
const CMS_LIB = read('src/lib/cms.js');
const REVIEW_PAGE = read('src/modules/reviews/ReviewPage.jsx');
const REVIEW_MOD = read('src/admin/editors/ReviewModerationView.jsx');
const ADMIN_DIALOG = read('src/admin/editors/AdminDialog.jsx');
const TESTIMONIALS = read('src/components/Testimonials.jsx');
const TREK_REVIEWS = read('src/components/reviews/TrekReviews.jsx');
const GP_LIB = read('src/lib/groupPictures.js');
const GP_RECENT = read('src/components/RecentGroupPhotos.jsx');
const GP_GALLERY = read('src/components/GroupPicturesGallery.jsx');
const GP_MGR = read('src/admin/editors/GroupPicturesManager.jsx');
const HOME_PAGE = read('src/modules/design_team/pages/HomePage.jsx');
const INFO_PAGES = read('src/modules/design_team/pages/InfoPages.jsx');
const SQL_13 = read('ANTHARIKSHA_STAGING_SQL/13_GROUP_PICTURES_STORAGE_MIGRATION.sql');
const SQL_92 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql');
const SQL_104 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql');
const SQL_110 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110_REVIEW_SOFT_DELETE_AND_AUDIT.sql');
const SQL_114 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql');
const SQL_AUDIT = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql');

// Minimal in-memory simulation mirroring SQL 104/110/114 rules
function createReviewBackendSim() {
  const rows = [];
  let listeners = [];
  const notify = () => listeners.forEach((fn) => fn());

  const makePath = (uid, i) => `reviews/${uid}/11111111-1111-4111-8111-00000000000${i}.jpg`;

  function submitOpen(payload, { uid = null } = {}) {
    const err = validateOpenReviewPayload(payload);
    if (err) throw new Error(err);
    const photos = payload.photo_paths || [];
    if (!Array.isArray(photos)) throw new Error('Invalid photo_paths format.');
    if (photos.length > 5) throw new Error('A maximum of 5 photos may be attached to a review.');
    if (photos.length > 0 && !uid) throw new Error('Sign in to attach review photos.');
    for (const p of photos) {
      if (!p.startsWith(`reviews/${uid}/`)) throw new Error('Invalid or unauthorized photo path.');
    }
    const existing = rows.find((r) => r.idempotency_key && r.idempotency_key === payload.idempotency_key);
    if (existing) return { ok: true, duplicate: true, review_id: existing.id };
    const row = {
      id: `rev-${rows.length + 1}`,
      user_id: uid,
      source: uid ? 'customer' : 'guest',
      trek_id: payload.trek_id,
      rating: Number(payload.rating),
      body: payload.body || '',
      reviewer_name: payload.public_name_consent ? payload.customer_name : 'Anonymous',
      public_name_consent: Boolean(payload.public_name_consent),
      permission_granted: Boolean(payload.permission_granted),
      photo_paths: [...photos],
      photo_permission_granted: Boolean(payload.photo_permission_granted),
      photo_moderation_status: photos.length ? 'pending' : null,
      moderation_status: 'pending',
      is_published: false,
      deleted_at: null,
      idempotency_key: payload.idempotency_key || null
    };
    rows.push(row);
    notify();
    return { ok: true, review_id: row.id, moderation_status: 'pending', is_published: false };
  }

  function moderate(reviewId, decision, { role = 'customer', mfa = false, reason = '' } = {}) {
    if (role !== 'super_admin' && role !== 'content_admin') {
      throw new Error('Permission denied: reviews.moderate is required.');
    }
    if (!mfa) throw new Error('MFA verification (aal2) is required.');
    const row = rows.find((r) => r.id === reviewId);
    if (!row || row.deleted_at) throw new Error('Review not found.');
    if (decision === 'approve') {
      row.moderation_status = 'approved';
      row.is_published = Boolean(row.permission_granted);
    } else if (decision === 'reject') {
      if (reason.trim().length < 5) throw new Error('Reason required.');
      row.moderation_status = 'rejected';
      row.is_published = false;
    } else if (decision === 'approve_photos') {
      row.photo_moderation_status = 'approved';
    } else {
      throw new Error('Unknown moderation decision.');
    }
    notify();
    return {
      ok: true,
      review_id: row.id,
      moderation_status: row.moderation_status,
      is_published: row.is_published,
      is_public: row.is_published && row.moderation_status === 'approved' && row.permission_granted
    };
  }

  function listPublic(trekId = null) {
    return rows
      .filter((r) => r.is_published && r.moderation_status === 'approved' && r.permission_granted && !r.deleted_at)
      .filter((r) => (trekId === null ? true : r.trek_id === trekId))
      .map((r) => ({
        id: r.id,
        trek_id: r.trek_id,
        rating: r.rating,
        body: r.body,
        reviewer_name: r.public_name_consent ? r.reviewer_name : 'Anonymous',
        public_name_consent: r.public_name_consent,
        photo_paths: r.photo_permission_granted && r.photo_moderation_status === 'approved' ? r.photo_paths : []
      }));
  }

  function ratingSummary(trekId) {
    const verified = rows.filter(
      (r) => r.trek_id === trekId && r.source === 'customer' && r.is_published && r.moderation_status === 'approved' && r.permission_granted && !r.deleted_at
    );
    if (!verified.length) return null;
    const avg = verified.reduce((s, r) => s + r.rating, 0) / verified.length;
    return { trek_id: trekId, average_rating: Number(avg.toFixed(1)), review_count: verified.length };
  }

  return { rows, makePath, submitOpen, moderate, listPublic, ratingSummary, subscribe: (fn) => listeners.push(fn) };
}

// ── Review System Scenarios (22/22 coverage) ─────────────────────────────────
const sim = createReviewBackendSim();
const uidA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

await test('R01-R04: valid submission starts pending & private; invalid input & duplicates rejected', () => {
  const bad = validateOpenReviewPayload({ customer_name: 'A', trek_id: '', participation_date: 'bad', rating: 0 });
  assert.ok(bad, 'Invalid payload rejected');

  const ok = sim.submitOpen({
    idempotency_key: 'idem-001',
    customer_name: 'Asha Rao',
    trek_id: 'kudremukh',
    participation_date: '2026-11-20',
    rating: 5,
    body: 'Fantastic misty ridgeline trek!',
    permission_granted: true,
    public_name_consent: true
  }, { uid: uidA });
  assert.equal(ok.ok, true);
  assert.equal(ok.moderation_status, 'pending');
  assert.equal(ok.is_published, false);

  const dup = sim.submitOpen({
    idempotency_key: 'idem-001',
    customer_name: 'Asha Rao',
    trek_id: 'kudremukh',
    participation_date: '2026-11-20',
    rating: 5,
    body: 'Duplicate retry',
    permission_granted: true
  }, { uid: uidA });
  assert.equal(dup.duplicate, true);
  assert.equal(sim.rows.length, 1);
});

await test('R05-R07: 5-image upload accepted, 6-image upload rejected on frontend & backend, invalid magic bytes rejected', async () => {
  assert.match(REVIEWS_LIB, /export const MAX_REVIEW_PHOTOS = 5;/);
  assert.match(REVIEWS_LIB, /validateReviewPhotoCount\(payload\.photo_paths\.length\)/);
  assert.match(SQL_104, /jsonb_array_length\(p_payload->'photo_paths'\) > 5/);
  assert.match(REVIEW_PAGE, /MAX_REVIEW_PHOTOS/);
  assert.doesNotMatch(REVIEW_PAGE, /photoFiles\.length >= 4/);
  assert.doesNotMatch(REVIEW_PAGE, /Up to 4 JPG/);

  // Backend simulation rejects 6 photos
  assert.throws(() => sim.submitOpen({
    idempotency_key: 'idem-6',
    customer_name: 'Six Photo User',
    trek_id: 'kudremukh',
    participation_date: '2026-11-21',
    rating: 4,
    photo_paths: [1, 2, 3, 4, 5, 6].map((i) => sim.makePath(uidA, i)),
    permission_granted: true
  }, { uid: uidA }), /maximum of 5 photos/i);

  // Backend simulation accepts exactly 5 photos
  const five = sim.submitOpen({
    idempotency_key: 'idem-5',
    customer_name: 'Five Photo User',
    trek_id: 'kudremukh',
    participation_date: '2026-11-22',
    rating: 4,
    photo_paths: [1, 2, 3, 4, 5].map((i) => sim.makePath(uidA, i)),
    photo_permission_granted: true,
    permission_granted: true,
    public_name_consent: false
  }, { uid: uidA });
  assert.equal(five.ok, true);

  // Magic-byte sniffing accepts JPEG/PNG/WebP and rejects fake SVG/HTML renamed to .jpg
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.equal(detectImageFormat(jpegBytes), 'jpeg');
  const fakeHtml = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  assert.equal(detectImageFormat(fakeHtml), null);
  const badFile = new Blob([fakeHtml], { type: 'image/jpeg' });
  badFile.name = 'evil.jpg';
  await assert.rejects(() => validateImageFile(badFile), ImageValidationError);
});

await test('R08-R10: pending & rejected reviews NEVER appear publicly; guest photos blocked', () => {
  assert.equal(sim.listPublic().length, 0, 'Pending reviews must stay invisible');
  assert.throws(() => sim.submitOpen({
    idempotency_key: 'idem-guest-photo',
    is_guest: true,
    email: 'guest@example.com',
    customer_name: 'Guest User',
    trek_id: 'kudremukh',
    participation_date: '2026-11-23',
    rating: 5,
    photo_paths: [sim.makePath(uidA, 1)]
  }, { uid: null }), /Sign in to attach review photos/i);

  const rReject = sim.submitOpen({
    idempotency_key: 'idem-rej',
    customer_name: 'Rejected Review',
    trek_id: 'kudremukh',
    participation_date: '2026-11-23',
    rating: 2,
    permission_granted: true
  }, { uid: uidA });
  sim.moderate(rReject.review_id, 'reject', { role: 'content_admin', mfa: true, reason: 'Off-topic test submission' });
  assert.equal(sim.listPublic().length, 0, 'Rejected review must stay invisible');
});

await test('R11-R15: unauthorized self-approval denied; MFA required; approval publishes to homepage + exact trek + updates count & avg', () => {
  let invalidations = 0;
  sim.subscribe(() => { invalidations += 1; });

  assert.throws(() => sim.moderate('rev-1', 'approve', { role: 'customer', mfa: true }), /Permission denied/);
  assert.throws(() => sim.moderate('rev-1', 'approve', { role: 'content_admin', mfa: false }), /MFA/);

  sim.moderate('rev-1', 'approve', { role: 'content_admin', mfa: true });
  sim.moderate('rev-2', 'approve', { role: 'content_admin', mfa: true });
  // Photos stay hidden until photo moderation explicitly approves them
  assert.equal(sim.listPublic('kudremukh').find((r) => r.id === 'rev-2').photo_paths.length, 0);
  sim.moderate('rev-2', 'approve_photos', { role: 'content_admin', mfa: true });
  assert.equal(sim.listPublic('kudremukh').find((r) => r.id === 'rev-2').photo_paths.length, 5);

  const allPublic = sim.listPublic();
  assert.equal(allPublic.length, 2);
  assert.equal(sim.listPublic('kudremukh').length, 2);
  assert.equal(sim.listPublic('kudremukh-trek').length, 0, 'Must use exact trek_id match, never fuzzy');
  assert.deepEqual(sim.ratingSummary('kudremukh'), { trek_id: 'kudremukh', average_rating: 4.5, review_count: 2 });
  assert.ok(invalidations >= 3, 'Live subscribers notified on moderation changes');
  assert.equal(resolvePublicReviewerName({ public_name_consent: false, reviewer_name: 'Private' }), 'Anonymous');
  assert.equal(computeCategoryAverage([{ rating: 5 }, { rating: null }, { rating: 'not_applicable' }, { rating: 4 }], 'rating').average, 4.5);
  assert.equal(describeModerationResult({ ok: true, is_public: true, moderation_status: 'approved', trek_name: 'Kudremukh' }, 'Approve').kind, 'success');
});

await test('R16-R18: ReviewPage previews/removal/progress/guest notice & Admin moderation filters/sort/mobile dialog', () => {
  assert.match(REVIEW_PAGE, /URL\.createObjectURL/);
  assert.match(REVIEW_PAGE, /URL\.revokeObjectURL/);
  assert.match(REVIEW_PAGE, /Uploading photo \$\{i \+ 1\} of \$\{photoFiles\.length\}/);
  assert.match(REVIEW_PAGE, /review-photo-previews/);
  assert.match(REVIEW_PAGE, /review-photo-error/);
  assert.match(REVIEW_PAGE, /Sign in to upload photos/);

  assert.match(REVIEW_MOD, /RATING_OPTIONS/);
  assert.match(REVIEW_MOD, /SORT_OPTIONS/);
  assert.match(REVIEW_MOD, /Reconsider & Approve/);
  assert.match(REVIEW_MOD, /ImageLightbox/);
  assert.match(REVIEW_MOD, /Quick status filters/);
  assert.match(ADMIN_DIALOG, /max-h-\[92dvh\]/);
  assert.match(ADMIN_DIALOG, /aria-label="Close dialog"/);
});

await test('R19-R22: Testimonials carousel (seamless loop, hover/touch/focus pause, resume, reduced-motion, live count) & TrekReviews exact match', () => {
  assert.match(TESTIMONIALS, /data-testid="approved-reviews-count"/);
  assert.match(TESTIMONIALS, /data-testid="testimonials-carousel-track"/);
  assert.match(TESTIMONIALS, /data-testid="testimonials-pause-toggle"/);
  assert.match(TESTIMONIALS, /useReducedMotion/);
  assert.match(TESTIMONIALS, /onMouseEnter=\{holdInteraction\}/);
  assert.match(TESTIMONIALS, /onTouchStart=\{holdInteraction\}/);
  assert.match(TESTIMONIALS, /onPointerDown=\{holdInteraction\}/);
  assert.match(TESTIMONIALS, /onFocusCapture=\{holdInteraction\}/);
  assert.match(TESTIMONIALS, /aria-hidden="true"/);
  assert.match(TESTIMONIALS, /requestAnimationFrame/);
  assert.doesNotMatch(TESTIMONIALS.replace(/\/\*[\s\S]*?\*\//g, ''), /hard-coded stories|Sample trekker/i);
  // Repeating premium image composition: 1 circular → 2 square → repeat + fallback + lightbox
  assert.match(TESTIMONIALS, /data-testid="review-photo-rhythm-strip"/);
  assert.match(TESTIMONIALS, /idx % 3 === 0/);
  assert.match(TESTIMONIALS, /data-rhythm-slot=\{isCircle \? 'circle' : 'square'\}/);
  assert.match(TESTIMONIALS, /cardIndex % 2 === 0/);
  assert.match(TESTIMONIALS, /rounded-full/);
  assert.match(TESTIMONIALS, /aspect-square/);
  assert.match(TESTIMONIALS, /object-cover/);
  assert.match(TESTIMONIALS, /ImageOff/);
  assert.match(TESTIMONIALS, /ImageLightbox/);
  assert.match(CMS_LIB, /fetchAllPublicReviews/);
  assert.match(TREK_REVIEWS, /r\?\.trek_id === trekId/);
  assert.match(TREK_REVIEWS, /ImageLightbox/);
  assert.match(REVIEWS_LIB, /BroadcastChannel/);
  assert.match(REVIEWS_LIB, /subscribeReviewsRealtime/);
  const ciYml = read('.github/workflows/ci.yml');
  assert.match(ciYml, /concurrency:/);
  assert.match(ciYml, /npm run build:staging/);
  assert.match(ciYml, /npm run quality:gate/);
  assert.match(ciYml, /npm run build:production/);
  assert.match(ciYml, /actions\/checkout@v7/);
  assert.match(ciYml, /actions\/setup-node@v7/);
});

// ── Group Photos Management Checks ───────────────────────────────────────────
await test('GP01-GP04: Homepage Recent Group Photos wired before reviews with prominent batch badge & View More -> /about#group-photos', () => {
  assert.match(HOME_PAGE, /'group_photos'/);
  assert.match(HOME_PAGE, /RecentGroupPhotos/);
  assert.match(HOME_PAGE, /insertBeforeKey\('group_photos'/);
  assert.match(GP_RECENT, /to="\/about#group-photos"/);
  assert.match(GP_RECENT, /View More/);
  assert.match(GP_RECENT, /data-testid="group-photo-batch-badge"/);
  assert.match(GP_RECENT, /sortNewestFirst/);
  assert.match(GP_RECENT, /aspect-\[4\/3\]/);
  assert.match(GP_RECENT, /ImageLightbox/);
});

await test('GP05-GP08: About Us #group-photos shows ALL published entries grouped by batch; realtime sync & mandatory batch check in admin', () => {
  assert.match(INFO_PAGES, /id="group-photos"/);
  assert.match(INFO_PAGES, /scroll-mt-header-gap/);
  assert.match(INFO_PAGES, /variant="page"/);
  assert.match(INFO_PAGES, /groupByBatch/);
  assert.doesNotMatch(INFO_PAGES, /featuredOnly/);
  assert.match(GP_GALLERY, /data-testid="group-photo-batch-badge"/);
  assert.match(GP_GALLERY, /subscribeGroupPicturesRealtime/);
  assert.match(GP_GALLERY, /subscribeGroupPicturesInvalidation/);
  assert.match(GP_LIB, /invalidatePublicGroupPictures/);
  assert.match(GP_MGR, /Search batch #, trek or caption/);
  assert.match(GP_MGR, /Newest first/);
  assert.match(GP_MGR, /Oldest first/);
  assert.match(GP_MGR, /A batch number is mandatory before publishing/);
  assert.match(GP_MGR, /resolveGroupPictureBatchLabel/);
});

await test('DB01-DB03: SQL security invariants (private buckets, RLS, 5-photo cap, soft delete, read-only cleanup audit)', () => {
  assert.match(SQL_13, /'group-pictures', 'group-pictures', false, 5242880/);
  assert.match(SQL_13, /trek_group_pictures_publish_gate_chk/);
  assert.match(SQL_13, /alter table public\.trek_group_pictures enable row level security/);
  assert.match(SQL_92, /batches_batch_code_uq/);
  assert.match(SQL_104, /A maximum of 5 photos may be attached to a review/);
  assert.match(SQL_104, /revoke all on function public\.moderate_trek_review/);
  assert.match(SQL_110, /and t\.deleted_at is null/);
  assert.match(SQL_114, /not_public_reasons/);

  const auditCode = SQL_AUDIT.replace(/--[^\n]*/g, '');
  assert.doesNotMatch(auditCode, /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke)\b/i, 'Cleanup audit SQL must be strictly read-only');
  assert.match(auditCode, /07_published_group_pictures_missing_batch/);
  assert.match(auditCode, /02_reviews_invalid_photo_arrays/);
  assert.match(auditCode, /11_private_bucket_posture/);
});

console.log(`\nPHASE 11 SUMMARY: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
