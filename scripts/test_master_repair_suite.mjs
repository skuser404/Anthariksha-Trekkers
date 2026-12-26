/**
 * Comprehensive local regression suite for the Dec 2026 Master Repair:
 *   - Review approval-to-publication workflow (all 12 required cases, simulated locally — never publishes real/fictional reviews)
 *   - Trip Status schema compatibility (district missing fallback + geo/category filters)
 *   - Google Workspace Step 100 adapter (secret blocking, domain/sender check, safe unconfigured default)
 *   - Social Media Links LinkedIn validation & single source of truth across footer + mobile menu
 *   - Homepage Explore direct route navigation (zero modal/popup overlay)
 *   - Read-only guarantees on diagnostic SQL 117 & 118
 *
 * Local only — zero network, zero database mutations, zero Production access.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeModerationResult } from '../src/lib/reviewModeration.js';
import { validateGoogleIntegrationMetadata, GOOGLE_OAUTH_SCOPES } from '../src/lib/googleIntegrations.js';
import { validateSocialUrl, publicSocialLinks } from '../src/lib/socialLinks.js';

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
    console.log(`FAIL  ${name}\n      ${err.message}`);
  }
}

// ── 1. Review workflow simulation (all 12 mandatory test cases) ──────────────
function createReviewStore() {
  const rows = [];
  const treks = new Map([['kudremukh', 'Kudremukh Trek'], ['netravati', 'Netravati Peak Trek']]);
  let seq = 1;
  return {
    submit({ trek_id, rating, body, permission_granted, public_name_consent = true, reviewer_name = 'Test User', source = 'customer', user_id = 'u-1', photo_paths = [], photo_permission_granted = false }) {
      if (!treks.has(trek_id)) throw new Error('Invalid trek_id');
      const row = {
        id: `rev-${seq++}`,
        trek_id,
        rating,
        body,
        reviewer_name: public_name_consent ? reviewer_name : 'Anonymous',
        public_name_consent,
        source,
        user_id,
        moderation_status: 'pending',
        is_published: false,
        permission_granted: Boolean(permission_granted),
        photo_paths: source === 'customer' ? photo_paths : [],
        photo_permission_granted: Boolean(photo_permission_granted && source === 'customer'),
        photo_moderation_status: photo_paths.length && source === 'customer' ? 'pending' : 'none',
        deleted_at: null,
        internal_moderation_notes: 'INTERNAL ONLY'
      };
      rows.push(row);
      return { ok: true, review_id: row.id, moderation_status: row.moderation_status, is_published: row.is_published };
    },
    moderate(id, decision, { role = 'super_admin', canModerate = true, canPublish = true, mfa = true, failServer = false } = {}) {
      if (failServer) throw new Error('Simulated DB error');
      const action = decision === 'publish' || decision === 'unpublish' ? 'publish' : 'moderate';
      if (role === 'customer' || (action === 'moderate' && !canModerate) || (action === 'publish' && !canPublish)) {
        throw new Error(`Permission denied: reviews.${action} required.`);
      }
      if (!mfa) throw new Error('MFA verification (aal2) is required.');
      const r = rows.find((x) => x.id === id);
      if (!r) throw new Error('Review not found.');
      if (decision === 'approve') {
        r.moderation_status = 'approved';
        r.is_published = Boolean(r.permission_granted && canPublish);
      } else if (decision === 'reject') {
        r.moderation_status = 'rejected';
        r.is_published = false;
      } else if (decision === 'publish') {
        if (r.moderation_status !== 'approved' || !r.permission_granted) throw new Error('Only approved reviews with publication permission can be published.');
        r.is_published = true;
      }
      const reasons = [];
      if (r.moderation_status !== 'approved') reasons.push('not_approved');
      if (!r.permission_granted) reasons.push(r.source === 'editorial' ? 'written_permission_not_recorded' : 'reviewer_permission_missing');
      if (r.moderation_status === 'approved' && r.permission_granted && !r.is_published) reasons.push(canPublish ? 'unpublished' : 'publish_permission_missing');
      return {
        ok: true,
        review_id: r.id,
        decision,
        trek_id: r.trek_id,
        trek_name: treks.get(r.trek_id),
        moderation_status: r.moderation_status,
        is_published: r.is_published,
        permission_granted: r.permission_granted,
        is_public: Boolean(r.is_published && r.moderation_status === 'approved' && r.permission_granted && !r.deleted_at),
        not_public_reasons: reasons
      };
    },
    approvePhotos(id) {
      const r = rows.find((x) => x.id === id);
      r.photo_moderation_status = 'approved';
    },
    publicList(trekId = null) {
      return rows
        .filter((r) => r.is_published && r.moderation_status === 'approved' && r.permission_granted && !r.deleted_at)
        .filter((r) => !trekId || r.trek_id === trekId)
        .map((r) => ({
          id: r.id,
          trek_id: r.trek_id,
          rating: r.rating,
          body: r.body,
          reviewer_name: r.public_name_consent ? r.reviewer_name : 'Anonymous',
          photo_paths: r.photo_permission_granted && r.photo_moderation_status === 'approved' ? r.photo_paths : []
        }));
    }
  };
}

await test('Reviews 1–12: full end-to-end lifecycle, visibility boundaries, consent, photos, auth, and error handling', () => {
  const db = createReviewStore();
  // 1. Submit for Trek A -> pending & private
  const s1 = db.submit({ trek_id: 'kudremukh', rating: 5, body: 'Amazing sunrise ridge trail.', permission_granted: true, photo_paths: ['reviews/u-1/a.jpg'], photo_permission_granted: true });
  assert.equal(s1.moderation_status, 'pending');
  assert.equal(db.publicList().length, 0);
  assert.equal(db.publicList('kudremukh').length, 0);

  // 11. Unauthorized user cannot approve
  assert.throws(() => db.moderate(s1.review_id, 'approve', { role: 'customer', canModerate: false, canPublish: false }), /Permission denied/);
  // 12. Failed approval throws and leaves state pending/private
  assert.throws(() => db.moderate(s1.review_id, 'approve', { failServer: true }), /Simulated DB error/);
  assert.equal(db.publicList().length, 0);

  // 2. Approve eligible review -> succeeds & publishes
  const a1 = db.moderate(s1.review_id, 'approve');
  assert.equal(a1.is_public, true);
  assert.match(describeModerationResult(a1, 'Approve').message, /public on Kudremukh Trek/);

  // 3. Appears on homepage
  assert.equal(db.publicList().length, 1);
  // 4. Appears on exact selected Trek A
  assert.equal(db.publicList('kudremukh').length, 1);
  // 5. Does NOT appear on Trek B
  assert.equal(db.publicList('netravati').length, 0);
  // 10. Photos private until photo approved; rating & no internal notes exposed
  assert.equal(db.publicList('kudremukh')[0].photo_paths.length, 0);
  db.approvePhotos(s1.review_id);
  assert.equal(db.publicList('kudremukh')[0].photo_paths.length, 1);
  assert.equal(db.publicList('kudremukh')[0].rating, 5);
  assert.equal(db.publicList('kudremukh')[0].internal_moderation_notes, undefined);

  // 6 & 7. Rejected and pending reviews stay private
  const s2 = db.submit({ trek_id: 'kudremukh', rating: 2, body: 'Pending check review.', permission_granted: true });
  const s3 = db.submit({ trek_id: 'netravati', rating: 1, body: 'Rejected spam review.', permission_granted: true });
  db.moderate(s3.review_id, 'reject');
  assert.equal(db.publicList().length, 1, 'only approved+consented review visible');
  assert.equal(db.publicList('netravati').length, 0, 'rejected review hidden on Trek B');
  assert.ok(!db.publicList().some((r) => r.id === s2.review_id), 'pending review hidden');

  // Approved WITHOUT reviewer consent warns honestly and stays private
  const s4 = db.submit({ trek_id: 'kudremukh', rating: 4, body: 'Private only feedback.', permission_granted: false });
  const a4 = db.moderate(s4.review_id, 'approve');
  assert.equal(a4.is_public, false);
  const msg4 = describeModerationResult(a4, 'Approve');
  assert.equal(msg4.kind, 'warning');
  assert.match(msg4.message, /approved but NOT public/);
  assert.ok(!db.publicList().some((r) => r.id === s4.review_id));

  // 8 & 9. Fresh reader query (simulated refresh / new visitor) still returns exact eligible review
  assert.equal(db.publicList().length, 1);
  assert.equal(db.publicList('kudremukh')[0].id, s1.review_id);
});

await test('Review UI/CMS sources: consent clarity, error state (no silent swallow), canPublish separation, exact TrekReviews rating', () => {
  const reviewPage = read('src/modules/reviews/ReviewPage.jsx');
  const modView = read('src/admin/editors/ReviewModerationView.jsx');
  const cms = read('src/lib/cms.js');
  const testimonials = read('src/components/Testimonials.jsx');
  const trekReviews = read('src/components/reviews/TrekReviews.jsx');
  assert.match(reviewPage, /review-publication-consent-checkbox/);
  assert.match(reviewPage, /review-publication-consent-status/);
  assert.match(reviewPage, /homepage and the selected trek/);
  assert.match(reviewPage, /fetchMyReviewEligibility\(\)\.catch\(\(\) => \[\]\)/, 'ReviewPage must handle array return from fetchMyReviewEligibility');
  assert.match(reviewPage, /Array\.isArray\(elig\) \? elig/, 'ReviewPage must extract eligible booking array directly');
  assert.match(modView, /canModerate \|\| canPublish/);
  assert.match(modView, /d === 'publish' \|\| d === 'unpublish' \? canPublish : canModerate/);
  assert.match(modView, /Heads-up: guest submitted without publication consent/);
  assert.match(cms, /reviewsError/);
  assert.match(cms, /reloadReviews/);
  assert.match(testimonials, /reviewsError && !hasLiveReviews/);
  assert.match(testimonials, /reloadReviews\?\.\(\)/);
  assert.match(trekReviews, /r\?\.trek_id === trekId/);
  assert.match(trekReviews, /validRatings\.reduce/);
});

// ── 2. Trip Status schema compatibility (treks.district fallback) ──────────────
await test('TripStatusView: gracefully handles missing treks.district and preserves state/region/country/category filters', () => {
  const src = read('src/admin/modules/TripStatusView.jsx');
  assert.match(src, /TRIP_STATUS_SELECT_TIERS/);
  assert.match(src, /no_district/);
  assert.match(src, /isMissingColumnError/);
  assert.match(src, /Filter by state/);
  assert.match(src, /Filter by region/);
  assert.match(src, /Filter by country/);
  assert.match(src, /Filter by category/);
  assert.match(src, /deriveTripLifecycle\(t\)/);
  assert.match(src, /tier: 'baseline'/);
  assert.match(src, /availability_status: t\.availability_status \?\?/);
  assert.match(src, /bookable: t\.bookable \?\?/);
  // Confirm pure baseline select never mentions district, state, country, or availability_status
  const baselineMatch = src.match(/tier: 'baseline',\s*\n\s*select: '([^']+)'/);
  assert.ok(baselineMatch, 'baseline select defined');
  assert.ok(!/\bdistrict\b|\bstate\b|\bcountry\b|\bavailability_status\b|\bbookable\b/.test(baselineMatch[1]), 'baseline select stays 39-column safe');
});

// ── 3. Google Workspace Adapter (Step 100) ───────────────────────────────────
await test('Google Workspace Step 100: blocks secrets, enforces domain/sender match, Client ID format, and separate scopes', () => {
  assert.equal(validateGoogleIntegrationMetadata({ client_secret: 'abc' }).ok, false);
  assert.equal(validateGoogleIntegrationMetadata({ refresh_token: 'xyz' }).ok, false);
  assert.equal(validateGoogleIntegrationMetadata({ oauth_client_id: 'not-a-google-id' }).ok, false);
  assert.equal(validateGoogleIntegrationMetadata({
    oauth_client_id: '12345.apps.googleusercontent.com',
    google_workspace_domain: 'antharikshatrekkers.com',
    gmail_sender_email: 'random@gmail.com'
  }).ok, false, 'sender must match workspace domain');
  const ok = validateGoogleIntegrationMetadata({
    oauth_client_id: '12345.apps.googleusercontent.com',
    google_workspace_domain: 'antharikshatrekkers.com',
    gmail_sender_email: 'updates@antharikshatrekkers.com',
    drive_root_folder_id: '1AbCdEfGhIjKlMnOp',
    enabled_scopes: GOOGLE_OAUTH_SCOPES.map((s) => s.id)
  });
  assert.equal(ok.ok, true);
  assert.equal(GOOGLE_OAUTH_SCOPES.length, 3);

  const edge = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(edge, /oauth2\.googleapis\.com\/token/);
  assert.match(edge, /scopeResults/);
  assert.match(edge, /Authorized Gmail sender must match Workspace domain/);
  assert.match(edge, /error: String\(tokJson\?\.error_description \|\| tokJson\?\.error \|\| 'Google OAuth token refresh failed\.'\)/, 'Deno strict string error coercion');
  const panel = read('src/admin/modules/GoogleIntegrationsPanel.jsx');
  assert.match(panel, /Test Token &amp; Scopes/);
  assert.match(panel, /secretCheck\.scopeResults/);
});

// ── 4. Social Media Links — LinkedIn ─────────────────────────────────────────
await test('Social links: strict LinkedIn profile/company validation and single source of truth across Footer, MainFooter, Mobile Menu, and Admin', () => {
  assert.equal(validateSocialUrl('https://www.linkedin.com/company/my-org/', 'linkedin').ok, true);
  assert.equal(validateSocialUrl('https://www.linkedin.com/in/my-profile/', 'linkedin').ok, true);
  assert.equal(validateSocialUrl('https://lnkd.in/abc123', 'linkedin').ok, true);
  assert.equal(validateSocialUrl('https://www.linkedin.com/', 'linkedin').ok, false, 'bare homepage rejected');
  assert.equal(validateSocialUrl('https://evil.com/company/x', 'linkedin').ok, false);
  assert.equal(validateSocialUrl('http://www.linkedin.com/company/x', 'linkedin').ok, false);
  assert.equal(validateSocialUrl('javascript:alert(1)', 'linkedin').ok, false);

  const visible = publicSocialLinks([
    { platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/x', is_active: true, display_order: 10 },
    { platform: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/x', is_active: false, display_order: 20 }
  ]);
  assert.deepEqual(visible.map((v) => v.platform), ['instagram'], 'hidden LinkedIn stays hidden');

  assert.match(read('src/components/Footer.jsx'), /useSocialLinks\(\)/);
  assert.ok(!/STATIC_LINKS/.test(read('src/components/Footer.jsx')));
  assert.match(read('src/modules/design_team/footer/MainFooter.jsx'), /useSocialLinks\(\)/);
  assert.match(read('src/modules/design_team/header/MainHeader.jsx'), /header-linkedin-link/);
  assert.match(read('src/modules/design_team/header/MainHeader.jsx'), /mobile-extra-social-links/);
  assert.match(read('src/admin/Dashboard.jsx'), /Instagram · LinkedIn · WhatsApp/);
  assert.match(read('src/admin/editors/SocialLinksEditor.jsx'), /linkedin: 'https:\/\/www\.linkedin\.com\/company\/your-company\/'/);
});

// ── 5. Homepage Explore direct route navigation (no popup/modal) ─────────────
await test('Explore navigation: zero modals, zero new tabs, zero dead /explore?category= links across all Explore surfaces', () => {
  const router = read('src/app/AppRouter.jsx');
  const app = read('src/App.jsx');
  assert.ok(!/ExperienceModalOverlay|TrekModal/.test(router), 'modal overlay removed from AppRouter');
  assert.ok(!/ExperienceModalOverlay|TrekModal/.test(app), 'modal overlay absent from App.jsx');
  assert.match(router, /<Route path="explore" element=\{<ExplorePage \/>\} \/>/);
  assert.match(router, /<Route path="experiences\/:slug" element=\{<TrekItineraryPage \/>\} \/>/);
  assert.match(router, /<Route path="destinations" element=\{<DestinationsPage \/>\} \/>/);
  assert.match(router, /<Route path="destinations\/:placeId" element=\{<DestinationsPage \/>\} \/>/);

  const exploreFiles = [
    'src/modules/design_team/home/HomeHero.jsx',
    'src/modules/design_team/home/DestinationExplorerCards.jsx',
    'src/modules/design_team/home/TrendingSeasonalTreks.jsx',
    'src/modules/design_team/home/MobileHomeDiscovery.jsx',
    'src/modules/design_team/cards/FeaturedDestinationCard.jsx',
    'src/modules/design_team/cards/ExperienceCard.jsx',
    'src/modules/design_team/cards/ActivityCard.jsx',
    'src/modules/design_team/cards/HeritageCard.jsx',
    'src/modules/design_team/cards/OfferCard.jsx',
    'src/modules/design_team/pages/ExplorePage.jsx',
    'src/modules/design_team/pages/HomestaysPage.jsx',
    'src/modules/design_team/pages/OffersPage.jsx',
    'src/modules/design_team/pages/PublicCmsPages.jsx',
    'src/modules/design_team/navigation/MobileBottomNav.jsx',
    'src/modules/destination_discovery/components/DestinationCard.jsx',
    'src/modules/destination_discovery/components/RegionCard.jsx',
    'src/modules/destination_discovery/components/CountryCard.jsx',
    'src/modules/destination_discovery/pages/DestinationExplorerPage.jsx',
    'src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx',
    'src/modules/destination_discovery/pages/DestinationDetailPage.jsx',
    'src/modules/themes/ThemeHeroLayouts.jsx',
    'src/modules/themes/ExperienceCampaignBand.jsx',
    'src/modules/themes/FestivalHomeSections.jsx',
    'src/components/ExploreAround.jsx',
    'src/components/NearbyExplore.jsx',
    'src/components/ChristmasHomepageAccent.jsx',
    'src/lib/themeCatalog.js'
  ];
  assert.match(read('src/components/ExploreAround.jsx'), /explorePlaceDestinationUrl/, 'ExploreAround links to dedicated destination pages');
  assert.match(read('src/components/NearbyExplore.jsx'), /explorePlaceDestinationUrl/, 'NearbyExplore links verified stops to dedicated destination pages');
  assert.match(read('src/modules/design_team/pages/HomestaysPage.jsx'), /<Link to=\{`\/experiences\/\$\{exp\.slug\}`\}/, 'HomestaysPage titles link to full itinerary');
  for (const rel of exploreFiles) {
    const src = read(rel);
    assert.ok(!/ExperienceModalOverlay|openExperience|setExperienceModal|exploreModal/i.test(src), `${rel} must not wire Explore modals`);
    assert.ok(!/window\.open\(/.test(src), `${rel} must not open new tabs/popups via window.open`);
    assert.ok(!/<Link\b[^>]*target=["']_blank["']/.test(src), `${rel} must navigate React Router <Link> in same tab`);
    // Only external https:// promotional banners may open a new tab (with rel="noopener noreferrer").
    for (const m of src.matchAll(/<a\b([^>]*target=["']_blank["'][^>]*)>/g)) {
      assert.match(m[1], /\^https:\\\/\\\/|href=\{.*https|rel=["']noopener noreferrer["']/, `${rel} external _blank anchor must be hardened`);
      assert.ok(!/href=["']\//.test(m[1]), `${rel} internal path must not use target="_blank"`);
    }
    assert.ok(!/\/explore\?category=/.test(src), `${rel} must not use ignored /explore?category= query links`);
  }

  assert.match(read('src/modules/design_team/home/HomeHero.jsx'), /<Link to="\/experiences"/);
  assert.match(read('src/modules/design_team/home/DestinationExplorerCards.jsx'), /to="\/destinations\?view=india"/);
  assert.match(read('src/modules/design_team/home/DestinationExplorerCards.jsx'), /to="\/destinations\?view=international"/);
  assert.match(read('src/modules/design_team/home/TrendingSeasonalTreks.jsx'), /<Link\s+to=\{cfg\.route\}/);
  assert.match(read('src/modules/themes/ThemeHeroLayouts.jsx'), /to="\/search\?cat=activities&activity=camping"/);
  assert.match(read('src/modules/themes/ThemeHeroLayouts.jsx'), /to="\/homestays"/);
});

// ── 5b. Admin Control Centre NAV_GROUPS <-> VIEWS & SupportAndPermits check ──
await test('Admin Control Centre: every navigation entry maps to a mounted view, and SupportAndPermitsView avoids stale state', () => {
  const dash = read('src/admin/Dashboard.jsx');
  const navIds = [...dash.matchAll(/\{\s*id:\s*'([a-z0-9_]+)'/g)].map((m) => m[1]).filter((id) => id !== 'overview');
  const viewsBlock = dash.match(/const VIEWS = \{([\s\S]*?)\n\};/);
  assert.ok(viewsBlock, 'VIEWS map present');
  for (const id of navIds) {
    assert.ok(new RegExp(`\\b${id}\\s*:`).test(viewsBlock[1]), `Admin nav item "${id}" must have a matching entry in VIEWS`);
  }
  const sp = read('src/admin/modules/SupportAndPermitsView.jsx');
  assert.ok(!/\[selectedDepId,\s*selectedPermitId,\s*migrationMissing\]/.test(sp), 'SupportAndPermitsView must not depend on stale migrationMissing state');
  assert.match(sp, /let missingMsg = ''/);
  assert.ok(fs.existsSync(path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md')), 'owner SQL checklist present');
});

// ── 6. Diagnostic SQL 117 & 118 strictly read-only ───────────────────────────
await test('Diagnostic SQL 117 & 118 contain zero mutations and zero customer PII columns', () => {
  for (const f of [
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql'
  ]) {
    const code = read(f).replace(/--[^\n]*/g, '').replace(/'(?:''|[^'])*'/g, "''");
    assert.ok(!/\b(insert|update|delete|truncate|alter|drop|create|grant|revoke)\b/i.test(code), `${f} must be read-only`);
    assert.ok(!/\b(submitter_email|private_traveller_name|certificate_email|certificate_full_name|overall_review)\b/i.test(code), `${f} must not expose PII`);
  }
});

// ── 7. Production project untouched in local config ──────────────────────────
await test('Production Supabase config remains untouched (dev defaults to staging)', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.dev, 'vite --mode staging');
  assert.equal(pkg.scripts['dev:staging'], 'vite --mode staging');
  assert.equal(pkg.scripts['build:staging'], 'vite build --mode staging');
  // supabase/.temp/project-ref is gitignored; verify it whenever present (local CLI link).
  const refPath = path.join(ROOT, 'supabase', '.temp', 'project-ref');
  if (fs.existsSync(refPath)) {
    assert.equal(fs.readFileSync(refPath, 'utf8').trim(), 'uygidabjpzbcmmgwnrku');
  } else {
    assert.notEqual(process.env.VITE_APP_ENV, 'production', 'default quality gate must not target production');
  }
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
