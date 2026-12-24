#!/usr/bin/env node
/**
 * Targeted regression suite for:
 *   1. Dedicated full-page trek itineraries (/experiences/:slug) — zero popup/modal interception
 *   2. Suppression of CampaignPopup on itinerary routes
 *   3. Removal of experienceModalLinkState from all active link callers
 *   4. Responsive 4-column trek grid classes on desktop
 *   5. Coupon validation, quote breakdown, stale-discount reset, and admin bounds
 *   6. Prepared Staging SQL 108/108V/108R structural invariants & Production gate
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// Stub src/lib/supabase.js so Vite-targeted modules run cleanly in plain Node
// with controllable mocked RPC responses (zero network / zero credentials).
let mockRpcHandler = async () => ({ data: null, error: null });
globalThis.__atMockSupabase = {
  rpc: (...args) => mockRpcHandler(...args),
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/supabase.js') || specifier === './supabase.js') {
      return { url: 'data:text/javascript,export const supabaseEnabled = true; export const supabase = globalThis.__atMockSupabase; export default supabase;', shortCircuit: true };
    }
    if (specifier.endsWith('/platformClient.js')) {
      return { url: 'data:text/javascript,export const platformClient = { isConfigured: () => true, repository: { rpc: (...args) => globalThis.__atMockSupabase.rpc(...args) } };', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
});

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

// 1. Static trek catalogue coverage (all 25 treks)
const catalogMod = await import(pathToFileURL(path.join(ROOT, 'src/data/trekCatalog.js')).href);
const treks = catalogMod.TREKS || catalogMod.default || [];

await test('Catalogue exposes 25 unique static trek slugs', () => {
  assert.ok(Array.isArray(treks) && treks.length >= 25, `expected >= 25 treks, got ${treks.length}`);
  const ids = treks.map((t) => String(t.id || t.slug || '').trim()).filter(Boolean);
  assert.equal(ids.length, treks.length, 'every trek must have an id/slug');
  assert.equal(new Set(ids).size, ids.length, 'all trek ids/slugs must be unique');
  for (const required of ['kudremukh', 'kyatanamakki', 'gokarna', 'kodachadri', 'tadiandamol']) {
    assert.ok(ids.includes(required), `missing required trek slug: ${required}`);
  }
});

// 2. AppRouter routes /experiences/:slug directly to TrekItineraryPage and drops modal overlay
const routerSrc = read('src/app/AppRouter.jsx');

await test('AppRouter mounts TrekItineraryPage directly with zero ExperienceModalOverlay', () => {
  assert.match(routerSrc, /const TrekItineraryPage = lazy\(/, 'must lazy-load TrekItineraryPage');
  assert.match(routerSrc, /path="experiences\/:slug"\s+element=\{<TrekItineraryPage\s*\/>\}/, 'route must render TrekItineraryPage');
  assert.doesNotMatch(routerSrc, /ExperienceModalOverlay/, 'must not mount ExperienceModalOverlay');
  assert.doesNotMatch(routerSrc, /isBackgroundModalActive/, 'must not intercept with backgroundLocation modal state');
});

await test('AppRouter suppresses CampaignPopup on /experiences/:slug', () => {
  assert.match(routerSrc, /isItineraryRoute\s*=\s*\/\^\\\/experiences\\\/\[\^\/\]\+\\\/\?\$\/\.test\(rawPath\)/);
  assert.match(routerSrc, /\{!isItineraryRoute\s*&&\s*<CampaignPopup\s*\/>\}/);
});

// 3. Zero active callers pass experienceModalLinkState in src/
await test('No active component in src/ imports or calls experienceModalLinkState', () => {
  const offenders = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(js|jsx|mjs|ts|tsx)$/.test(ent.name)) {
        const rel = path.relative(ROOT, full).replace(/\\/g, '/');
        if (rel === 'src/app/experienceNav.js') continue;
        const text = fs.readFileSync(full, 'utf8');
        if (text.includes('experienceModalLinkState')) offenders.push(rel);
      }
    }
  }
  walk(path.join(ROOT, 'src'));
  assert.deepEqual(offenders, [], `Found lingering experienceModalLinkState callers: ${offenders.join(', ')}`);
});

// 4. TrekItineraryPage contains all required sections & fixes hook signature
const itinSrc = read('src/modules/design_team/pages/TrekItineraryPage.jsx');

await test('TrekItineraryPage uses destructured useTripExtras and valid DriveImage props', () => {
  assert.match(itinSrc, /const\s*\{\s*extras\s*\}\s*=\s*useTripExtras\(trek\?\.id\)/);
  assert.doesNotMatch(itinSrc, /^\s*const\s+extras\s*=\s*useTripExtras/m);
  assert.doesNotMatch(itinSrc, /<DriveImage[^>]*\bpriority\b/);
  assert.match(itinSrc, /data-testid="trek-itinerary-page"/);
});

await test('TrekItineraryPage renders lightbox, itinerary, pricing, coupon, reviews, policies, and CTAs', () => {
  for (const needle of [
    'ImageLightbox',
    'Complete Itinerary',
    'Inclusions &amp; Exclusions',
    'Pickup Points',
    'Things to Carry',
    'Requirements &amp; Permits',
    'Cancellation &amp; Refund Policy',
    'Frequently Asked Questions',
    '<TrekReviews',
    'GroupPicturesGallery',
    'NearbyExplore',
    'validateCouponServer',
    'coupon_not_needed',
    'openBooking(',
  ]) {
    assert.ok(itinSrc.includes(needle), `TrekItineraryPage missing required piece: ${needle}`);
  }
});

// 5. Responsive 4-column desktop trek grids
await test('Homepage trek grids use responsive 4-column desktop layout', () => {
  const trending = read('src/modules/design_team/home/TrendingSeasonalTreks.jsx');
  const sections = read('src/modules/design_team/home/HomepageSections.jsx');
  const experiencesPage = read('src/modules/design_team/pages/ExperiencesPage.jsx');
  assert.match(trending, /xl:grid-cols-4/);
  assert.match(sections, /cols="sm:grid-cols-2 lg:grid-cols-4"/);
  assert.match(experiencesPage, /lg:grid-cols-4/);
});

// 6. Coupon admin validation matches SQL >= 1 bounds
const couponAdmin = await import(pathToFileURL(path.join(ROOT, 'src/lib/couponAdmin.js')).href);

await test('validateCouponForm rejects 0 for max_discount_inr, usage_limit, per_user_limit while allowing min_booking_inr = 0', () => {
  const base = {
    id: null,
    code: 'TREK10',
    title: 'Weekend Trail Offer',
    description: '',
    discount_type: 'percentage',
    discount_value: '10',
    min_booking_inr: '0',
    max_discount_inr: '',
    starts_at: '',
    expires_at: '',
    usage_limit: '',
    per_user_limit: '1',
  };
  assert.equal(couponAdmin.validateCouponForm(base), null, 'valid base form must pass');
  assert.match(String(couponAdmin.validateCouponForm({ ...base, max_discount_inr: '0' })), /at least 1/i);
  assert.match(String(couponAdmin.validateCouponForm({ ...base, usage_limit: '0' })), /at least 1/i);
  assert.match(String(couponAdmin.validateCouponForm({ ...base, per_user_limit: '0' })), /at least 1/i);
  assert.match(String(couponAdmin.validateCouponForm({ ...base, min_booking_inr: '-1' })), /negative/i);
  assert.match(String(couponAdmin.validateCouponForm({ ...base, code: 'BAD CODE' })), /Coupon code/i);
  assert.match(String(couponAdmin.validateCouponForm({ ...base, discount_value: '150' })), /exceed 100/i);
  assert.match(
    String(couponAdmin.validateCouponForm({ ...base, starts_at: '2027-01-10T10:00', expires_at: '2027-01-05T10:00' })),
    /after the start/i
  );
});

await test('couponStatus computes active, scheduled, paused, expired, used_up, archived accurately', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  assert.equal(couponAdmin.couponStatus({ is_active: true }, now), 'active');
  assert.equal(couponAdmin.couponStatus({ is_active: false }, now), 'paused');
  assert.equal(couponAdmin.couponStatus({ is_active: true, archived_at: '2026-12-01T00:00:00Z' }, now), 'archived');
  assert.equal(couponAdmin.couponStatus({ is_active: true, starts_at: '2027-01-01T00:00:00Z' }, now), 'scheduled');
  assert.equal(couponAdmin.couponStatus({ is_active: true, expires_at: '2026-12-01T00:00:00Z' }, now), 'expired');
  assert.equal(couponAdmin.couponStatus({ is_active: true, usage_limit: 5, usage_count: 5 }, now), 'used_up');
});

// 7. pricing.js validateCouponServer syntax & offline guards
const pricingMod = await import(pathToFileURL(path.join(ROOT, 'src/lib/pricing.js')).href);

await test('validateCouponServer rejects empty and malformed codes before network', async () => {
  let called = false;
  mockRpcHandler = async () => { called = true; return { data: { valid: true }, error: null }; };

  const emptyRes = await pricingMod.validateCouponServer({ trekId: 'kudremukh', partySize: 1, couponCode: '   ' });
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.reason, 'empty');

  const spaceRes = await pricingMod.validateCouponServer({ trekId: 'kudremukh', partySize: 1, couponCode: 'BAD CODE' });
  assert.equal(spaceRes.valid, false);
  assert.equal(spaceRes.reason, 'invalid_format');

  const shortRes = await pricingMod.validateCouponServer({ trekId: 'kudremukh', partySize: 1, couponCode: 'A' });
  assert.equal(shortRes.valid, false);
  assert.equal(shortRes.reason, 'invalid_format');
  assert.equal(called, false, 'invalid syntax must fail fast before hitting RPC');
});

await test('validateCouponServer handles mocked valid, expired, coupon_not_needed, and preserves nulls', async () => {
  mockRpcHandler = async (fn, args) => {
    assert.equal(fn, 'preview_booking_pricing_variant');
    assert.equal(args.p_coupon_code, 'TREK10');
    return {
      data: {
        valid: true,
        coupon_code: 'TREK10',
        subtotal_paise: 400000,
        discount_paise: 40000,
        additional_charges_paise: null,
        tax_paise: null,
        final_amount_paise: 360000,
      },
      error: null,
    };
  };
  const ok = await pricingMod.validateCouponServer({ trekId: 'kudremukh', partySize: 1, couponCode: ' trek10 ' });
  assert.equal(ok.valid, true);
  assert.equal(ok.subtotal_paise, 400000);
  assert.equal(ok.discount_paise, 40000);
  assert.equal(ok.final_amount_paise, 360000);
  assert.equal(ok.additional_charges_paise, null, 'null must not be coerced to 0');
  assert.equal(ok.tax_paise, null, 'null must not be coerced to 0');

  mockRpcHandler = async () => ({
    data: { valid: false, reason: 'expired', message: 'This coupon has expired.' },
    error: null,
  });
  const exp = await pricingMod.validateCouponServer({ trekId: 'kudremukh', partySize: 1, couponCode: 'OLD10' });
  assert.equal(exp.valid, false);
  assert.equal(exp.reason, 'expired');

  mockRpcHandler = async () => ({
    data: { valid: true, reason: 'coupon_not_needed', coupon_code: null, discount_paise: 0, message: 'The campaign price already applies; no coupon is needed.' },
    error: null,
  });
  const cnn = await pricingMod.validateCouponServer({ trekId: 'kudremukh-new-year-2027', partySize: 1, couponCode: 'ATNEWYEAR2027' });
  assert.equal(cnn.valid, true);
  assert.equal(cnn.reason, 'coupon_not_needed');
});

await test('computeDisplayPricing keeps selling <= original and never produces negative discount', () => {
  const p1 = pricingMod.computeDisplayPricing({ priceInr: 4000, offerPriceInr: 3200 });
  assert.equal(p1.originalPaise, 400000);
  assert.equal(p1.sellingPaise, 320000);
  assert.equal(p1.discountPaise, 80000);
  assert.equal(p1.discountPercent, 20);

  const p2 = pricingMod.computeDisplayPricing({ priceInr: 4000, offerPriceInr: 5000 });
  assert.equal(p2.sellingPaise, 400000);
  assert.equal(p2.discountPaise, 0);
  assert.equal(p2.hasDiscount, false);
});

// 8. BookingModal coupon UX & stale-discount resets
const modalSrc = read('src/components/BookingModal.jsx');

await test('BookingModal resets coupon on variant, party size, and departureDate changes', () => {
  assert.match(modalSrc, /if \(key === 'departureDate'\)\s*\{[\s\S]*?setCouponState/);
  assert.match(modalSrc, /if \(form\.departureDate !== d\)\s*\{[\s\S]*?setCouponState/);
  assert.match(modalSrc, /Party size changed — re-apply coupon to recalculate/);
  assert.match(modalSrc, /packageVariant: opt\.key,[\s\S]*?setCouponState/);
});

await test('BookingModal + transportOptions handle coupon_not_needed, Enter key, error clearing, and server quote fields', () => {
  const quoteSrc = read('src/lib/transportOptions.js');
  assert.match(modalSrc, /res\.reason === 'coupon_not_needed'/);
  assert.match(quoteSrc, /couponResult\?\.subtotal_paise/);
  assert.match(quoteSrc, /couponResult\?\.additional_charges_paise/);
  assert.match(quoteSrc, /couponResult\?\.tax_paise/);
  assert.match(quoteSrc, /couponResult\?\.final_amount_paise/);
  assert.match(modalSrc, /e\.key === 'Enter'[\s\S]*?e\.preventDefault\(\)/);
  assert.match(modalSrc, /setCouponInput\(''\);\s*setCouponState\(/);
});

// 9. Prepared Staging SQL 108/108V/108R invariants
await test('SQL 108/108V/108R exist, include Production abort gate, and avoid destructive DDL', () => {
  const mig = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108_COUPON_DIAGNOSTICS_AND_GUARDS.sql');
  const ver = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108V_COUPON_DIAGNOSTICS_VERIFICATION.sql');
  const rb = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/108R_COUPON_DIAGNOSTICS_ROLLBACK.sql');

  for (const [label, sql] of [['108', mig], ['108R', rb]]) {
    assert.match(sql, /attendance_audit/, `${label} must include Production marker gate`);
    assert.match(sql, /rotation_schedule_imports/, `${label} must check all 7 markers`);
    assert.match(sql, /raise exception 'ABORTED/i, `${label} must abort on Production`);
  }
  assert.match(mig, /coupon_redemptions_discount_le_subtotal_chk/);
  assert.match(mig, /coupon_redemptions_final_math_chk/);
  assert.match(mig, /idx_coupon_redemptions_coupon_user_active/);
  assert.match(mig, /admin_diagnose_coupon/);
  assert.match(mig, /revoke all on function public\.admin_diagnose_coupon\(text\) from public, anon;/);
  assert.match(mig, /set search_path = pg_catalog, pg_temp/);
  assert.doesNotMatch(mig, /\bdrop table\b|\btruncate\b|\bdelete from\b/i);
  assert.match(ver, /01_discount_le_subtotal_chk/);
  assert.match(ver, /04_admin_diagnose_coupon_security/);
  assert.match(rb, /drop function if exists public\.admin_diagnose_coupon/);
});

console.log(`\nSummary: ${passed} passed, ${failures.length} failed.`);
if (failures.length > 0) process.exit(1);
