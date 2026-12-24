#!/usr/bin/env node
/**
 * Local full-stack remediation verification (Step 114 + frontend fixes).
 * Pure Node tests — zero network, zero database mutations.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const supabaseStub = `data:text/javascript,export const supabase = null; export const supabaseEnabled = false;`;
const platformStub = `data:text/javascript,export const platformClient = { isConfigured: () => false, repository: {}, storage: {}, realtime: { subscribeTable: () => () => {} } };`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/supabase.js') || specifier === './supabase.js') return { url: supabaseStub, shortCircuit: true };
    if (specifier.includes('platformClient.js')) return { url: platformStub, shortCircuit: true };
    return nextResolve(specifier, context);
  }
});

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('1. Review invalidation broadcasts cross-tab and includes deleted label + photo/verify refresh', async () => {
  const { MODERATION_LABELS, invalidatePublicReviews, subscribePublicReviewInvalidation } = await import('../src/lib/reviews.js');
  assert.equal(MODERATION_LABELS.deleted?.label, 'Deleted');

  let hits = 0;
  const unsub = subscribePublicReviewInvalidation(() => { hits += 1; });
  invalidatePublicReviews();
  assert.equal(hits, 1);
  unsub();
  invalidatePublicReviews();
  assert.equal(hits, 1);

  const src = read('src/lib/reviews.js');
  assert.match(src, /REVIEW_SYNC_CHANNEL = 'anth-reviews-sync'/);
  assert.match(src, /REVIEW_SYNC_STORAGE_KEY = 'anth:reviews:updated_at'/);
  assert.match(src, /moderateReviewPhotos[\s\S]*?invalidatePublicReviews\(\)/);
  assert.match(src, /adminVerifyReviewStatus[\s\S]*?invalidatePublicReviews\(\)/);
});

test('2. ReviewModerationView distinguishes guest, customer, editorial, publish_permission_missing, and surfaces audit errors', () => {
  const src = read('src/admin/editors/ReviewModerationView.jsx');
  assert.match(src, /const canPublish = MODERATOR_ROLES\.includes\(roleKey\) \|\| Boolean\(can\?\.\('reviews\.publish'\)\)/);
  assert.match(src, /r\.source === 'guest'/);
  assert.match(src, /guest reviews cannot receive offline admin permission/);
  assert.match(src, /NOT_PUBLIC_REASONS\.publish_permission_missing/);
  assert.match(src, /deletedAuditError/);
});

test('3. Skandagiri is Coming Soon & non-bookable in catalog, BookingModal, bookingService, and SQL 114', async () => {
  const { TREKS } = await import('../src/data/trekCatalog.js');
  const sk = TREKS.find((t) => t.id === 'skandagiri');
  assert.ok(sk, 'Skandagiri remains listed in catalogue');
  assert.equal(sk.availabilityStatus, 'coming_soon');
  assert.equal(sk.isOpen, false);
  assert.equal(sk.bookable, false);

  const { computeDisplayPricing } = await import('../src/lib/pricing.js');
  const p = computeDisplayPricing({ priceInr: sk.priceInr, trekRow: sk });
  assert.equal(p.availabilityStatus, 'coming_soon');
  assert.equal(p.bookingAllowed, false);

  const modalSrc = read('src/components/BookingModal.jsx');
  assert.match(modalSrc, /const isTrekUnavailable =/);
  assert.match(modalSrc, /const inFlightRef = useRef\(false\)/);
  assert.match(modalSrc, /if \(inFlightRef\.current \|\| submitBusy\) return;/);

  const svcSrc = read('src/lib/bookingService.js');
  assert.match(svcSrc, /marked Coming Soon; bookings and payments are currently disabled/);

  const sql114 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql');
  assert.match(sql114, /where id in \('skandagiri', 'skandagiri-trek-bangalore'\)/);
  assert.match(sql114, /trg_block_unbookable_trek_enquiries/);
  assert.match(sql114, /'trek_not_bookable'/);
});

test('4. Gokarna removes cliff-jumping wording, preserves itinerary, and uses verified contact phone', async () => {
  const { TREKS } = await import('../src/data/trekCatalog.js');
  const { GOKARNA_NY27_CAMPAIGN } = await import('../src/data/seasonalCampaignCatalog.js');
  const gok = TREKS.find((t) => t.id === 'gokarna');
  assert.ok(gok);
  assert.equal(gok.itinerary.length, 3);
  assert.doesNotMatch(JSON.stringify(gok), /cliff jump/i);
  assert.match(gok.highlights.join(' '), /coastal safety/i);
  assert.equal(GOKARNA_NY27_CAMPAIGN.contactPhone, '9902704361');
  assert.equal(GOKARNA_NY27_CAMPAIGN.contactTel, 'tel:+919902704361');
});

test('5. LinkedIn URL normalized to clean public company URL across socialLinks, complianceConfig, and index.html', async () => {
  const { FALLBACK_SOCIAL_LINKS } = await import('../src/lib/socialLinks.js');
  const { BUSINESS_IDENTITY } = await import('../src/config/complianceConfig.js');
  const li = FALLBACK_SOCIAL_LINKS.find((s) => s.platform === 'linkedin');
  assert.equal(li?.url, 'https://www.linkedin.com/company/anthariksha-trekkers/');
  assert.equal(BUSINESS_IDENTITY.linkedinUrl, 'https://www.linkedin.com/company/anthariksha-trekkers/');
  const html = read('index.html');
  assert.match(html, /"https:\/\/www\.linkedin\.com\/company\/anthariksha-trekkers\/"/);
  assert.doesNotMatch(html + read('src/lib/socialLinks.js') + read('src/config/complianceConfig.js'), /viewAsMember=true/);
});

test('6. Kathmandu ambiguity was NOT silently overwritten onto Kyatanamakki or Manali', async () => {
  const { TREK_PRICES } = await import('../src/lib/pricingRules.js');
  assert.equal(TREK_PRICES.kyatanamakki, 3299);
  assert.equal(TREK_PRICES.manali, 18999);
});

test('7. TicketCreationForm tax preview matches server ledger & CollectionMonitoringView reports mail errors', () => {
  const ticketSrc = read('src/admin/modules/TicketCreationForm.jsx');
  assert.match(ticketSrc, /const taxRateBps = taxConfigured \? Number\(businessConfig\.tax_rate_bps \|\| 0\) : 0;/);
  assert.match(ticketSrc, /Applied automatically by ledger/);
  assert.match(ticketSrc, /data\.tax_amount_paise != null/);

  const colSrc = read('src/admin/modules/CollectionMonitoringView.jsx');
  assert.match(colSrc, /Collection verified, but receipt email failed/);
});

test('8. SEC-O7 bookingOps loads cancellation/refund email fields from DB & soft-delete/email-toast/Gokarna guide hardened', () => {
  const bkOps = read('supabase/functions/admin-secure-ops/bookingOps.ts');
  assert.doesNotMatch(bkOps, /body\.refund_amount_paise|body\.refund_reference|body\.refund_status|body\.cancellation_status/);
  assert.match(bkOps, /\.from\('cancellations'\)/);
  assert.match(bkOps, /\.from\('refunds'\)/);
  assert.match(bkOps, /authoritativeRefundPaise/);

  const revSrc = read('src/lib/reviews.js');
  assert.match(revSrc, /r\.moderation_status !== 'deleted' && !r\.deleted_at/);

  const tkSrc = read('src/admin/modules/TicketCreationForm.jsx');
  assert.match(tkSrc, /Ticket created, but confirmation email failed/);

  const guideSrc = read('src/data/destinationGuides.js');
  assert.match(guideSrc, /Stay back from cliff edges, avoid swimming in strong currents or after dark/);
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}\n  ->`, err.message);
    process.exitCode = 1;
  }
}
console.log(`\ntest_phase_final_local: ${passed}/${tests.length} PASS`);
