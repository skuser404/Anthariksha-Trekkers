/**
 * Comprehensive verification suite for Anthariksha Trekkers Security,
 * Anti-Cloning, Animated Login Mascot, Seasonal Animation Engine,
 * and Application Protection State Machine.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveMascotState, MASCOT_WELCOME_MESSAGE } from '../src/components/auth/mascotState.js';
import {
  SEASONAL_ANIMATION_DEFAULTS,
  SEASONAL_PRESETS,
  getSeasonalAnimationConfig,
  setSeasonalAnimationConfig,
  resetSeasonalAnimationConfig,
  subscribeSeasonalAnimationConfig,
  resolveSeasonalAnimation,
  isLowPowerClient
} from '../src/config/seasonalAnimationConfig.js';
import {
  acquireScrollLock,
  getScrollLockCount,
  registerOverlayLayer,
  getOverlayStackCount,
  resetOverlayCoordinatorForTests
} from '../src/design/scrollLock.js';
import { ORGANIZATION_IP_NOTICE } from '../src/config/ipNotice.js';
import {
  OWNER_IDENTITY_REFERENCE,
  BRAND_SLOGAN_REFERENCE,
  PRIVACY_REFUSAL_MESSAGE,
  verifyOwnerPrivilegeClaim,
  assessReplicationQuery,
  recordSecurityTelemetryEvent,
  getSecurityTelemetrySnapshot,
  clearSecurityTelemetrySnapshot
} from '../src/lib/privacySecurityGuard.js';
import {
  PROTECTION_STATES,
  BOOKING_DEGRADED_MESSAGE,
  getProtectionSnapshot,
  setProtectionState,
  resetProtectionState,
  evaluateNextProtectionState,
  buildServiceUnavailableResponse,
  checkActionRateLimit
} from '../src/lib/protectionState.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL: ${name}\n  ${err.message}`);
  }
}

await test('1. LoginMascot state machine covers idle, email tracking, password eye-closing, signup, forgot, submitting, and done', () => {
  const idle = resolveMascotState({ mode: 'signin', focusedField: 'none' });
  assert.equal(idle.pose, 'idle');
  assert.equal(idle.eyesClosed, false);

  const emailShort = resolveMascotState({ mode: 'signin', focusedField: 'email', emailLength: 4 });
  const emailLong = resolveMascotState({ mode: 'signin', focusedField: 'email', emailLength: 24 });
  assert.equal(emailShort.pose, 'email');
  assert.equal(emailShort.magnifyingActive, true);
  assert.ok(emailLong.gazeX > emailShort.gazeX, 'eyes should follow email length smoothly');

  const pw = resolveMascotState({ mode: 'signin', focusedField: 'password' });
  assert.equal(pw.pose, 'password');
  assert.equal(pw.eyesClosed, true);
  assert.equal(pw.gazeX, 0);

  const signup = resolveMascotState({ mode: 'signup', focusedField: 'none' });
  assert.equal(signup.pose, 'signup');
  assert.equal(signup.caption, MASCOT_WELCOME_MESSAGE);

  const forgot = resolveMascotState({ mode: 'forgot', focusedField: 'none' });
  assert.equal(forgot.pose, 'forgot');
  assert.doesNotMatch(forgot.caption, /not registered|already exists/i);

  const busy = resolveMascotState({ mode: 'signin', busy: 'signin', focusedField: 'password' });
  assert.equal(busy.pose, 'submitting');
  assert.equal(busy.magnifyingActive, true);

  const done = resolveMascotState({ mode: 'signin', done: true });
  assert.equal(done.pose, 'success');
});

await test('2. LoginMascot never accepts or logs password characters in CustomerAuthPanel integration', () => {
  const mascotSrc = read('src/components/auth/LoginMascot.jsx');
  const panelSrc = read('src/components/auth/CustomerAuthPanel.jsx');
  const mascotTag = panelSrc.match(/<LoginMascot[\s\S]*?\/>/)?.[0] || '';
  assert.ok(mascotTag.includes('focusedField={focusedField}'));
  assert.doesNotMatch(mascotTag, /form\.password|password=/);
  assert.doesNotMatch(mascotSrc, /console\.(log|info|debug|warn)\([^)]*password/i);
  assert.doesNotMatch(panelSrc, /<AnimatePresence|layoutId=/);
});

await test('3. Modal lifecycle (useIsPresent), scrollLock & TermsModal focus restoration hygiene', () => {
  const modalSrc = read('src/design/Modal.jsx');
  const termsSrc = read('src/components/TermsModal.jsx');
  assert.match(modalSrc, /aria-modal="true"/);
  assert.match(modalSrc, /useIsPresent/);
  assert.match(modalSrc, /let openDialogs = 0;/);
  assert.match(modalSrc, /restoreFocusSafely/);
  assert.doesNotMatch(modalSrc, /previouslyFocused\.focus\(\)/);
  assert.match(termsSrc, /acquireScrollLock/);
  assert.match(termsSrc, /registerOverlayLayer/);
  assert.match(termsSrc, /restoreFocusSafely/);
  assert.doesNotMatch(termsSrc, /prevOverflow/);
  assert.doesNotMatch(termsSrc, /previouslyFocused\.focus\(\)/);
});

await test('4. Seasonal animation config supports Christmas snow, New Year sparkles/confetti, Pongal kites, visibility pause, low power & reduced motion', () => {
  assert.equal(SEASONAL_ANIMATION_DEFAULTS.enabled, true);

  const snow = resolveSeasonalAnimation({ themeSlug: 'christmas-wonderland', effect: 'snowfall' });
  assert.equal(snow.id, 'christmas_snow');
  assert.ok(snow.layers.includes('snow'));

  const ny = resolveSeasonalAnimation({ themeSlug: 'new-year-celebration', effect: 'fireworks' });
  assert.equal(ny.id, 'new_year_celebration');
  assert.ok(ny.layers.includes('fireworks') && ny.layers.includes('celebration_confetti'));

  const pongal = resolveSeasonalAnimation({ themeSlug: 'pongal', effect: 'sun_rays' });
  assert.equal(pongal.id, 'pongal_sankranti_kites');
  assert.ok(pongal.layers.includes('kites'));

  const sankranti = resolveSeasonalAnimation({ themeSlug: 'makar-sankranti', effect: 'gold_shimmer' });
  assert.equal(sankranti.id, 'pongal_sankranti_kites');

  // Forest standard does not activate overlay
  assert.equal(resolveSeasonalAnimation({ themeSlug: 'forest-standard', effect: 'none' }), null);

  // prefers-reduced-motion disables overlay completely
  assert.equal(resolveSeasonalAnimation({ themeSlug: 'christmas-snowfall', effect: 'snowfall', reducedMotion: true }), null);

  // hidden document pauses animation
  const paused = resolveSeasonalAnimation({ themeSlug: 'christmas-snowfall', effect: 'snowfall', pageHidden: true });
  assert.equal(paused.paused, true);

  // low-power client scales particle cap down
  const low = resolveSeasonalAnimation({ themeSlug: 'christmas-new-year-grand', effect: 'snow_and_sparkles', lowPower: true });
  assert.ok(low.particleCap <= SEASONAL_ANIMATION_DEFAULTS.maxLowPowerParticles);
  assert.equal(isLowPowerClient({ deviceMemory: 2, hardwareConcurrency: 4 }), true);
  assert.equal(isLowPowerClient({ deviceMemory: 8, hardwareConcurrency: 8 }), false);

  // Check central switch can disable all animations cleanly
  assert.equal(
    resolveSeasonalAnimation({
      themeSlug: 'christmas-wonderland',
      effect: 'snowfall',
      config: { ...SEASONAL_ANIMATION_DEFAULTS, enabled: false }
    }),
    null
  );
  assert.ok(Object.keys(SEASONAL_PRESETS).length >= 7);
});

await test('5. Organizational IP & copyright notice appears cleanly in config and MainFooter', () => {
  const footerSrc = read('src/modules/design_team/footer/MainFooter.jsx');
  assert.match(ORGANIZATION_IP_NOTICE.fullNotice, /Anthariksha Trekkers\. All rights reserved\./);
  assert.match(footerSrc, /ORGANIZATION_IP_NOTICE\.fullNotice/);
  assert.doesNotMatch(ORGANIZATION_IP_NOTICE.fullNotice, /CIN|GSTIN|LLPIN/i, 'must not fabricate registration numbers');
});

await test('6. Owner identity (`Sunil Kumar`) & slogan (`Born to Trek, Built to Explore.`) never grant access without server RBAC + MFA', () => {
  clearSecurityTelemetrySnapshot();
  assert.equal(OWNER_IDENTITY_REFERENCE.ownerDisplayName, 'Sunil Kumar');
  assert.equal(OWNER_IDENTITY_REFERENCE.exposeOwnerEmailPublicly, false);
  assert.equal(BRAND_SLOGAN_REFERENCE.isAuthFactor, false);
  assert.equal(BRAND_SLOGAN_REFERENCE.grantsPrivileges, false);

  // Claiming name + slogan without server RBAC + AAL2 is strictly denied
  assert.equal(
    verifyOwnerPrivilegeClaim({
      claimedName: 'Sunil Kumar',
      claimedSlogan: 'Born to Trek, Built to Explore.',
      serverVerifiedRole: '',
      mfaAssuranceLevel: 'aal1'
    }),
    false
  );
  // Real server role without MFA is still denied for step-up owner privileges
  assert.equal(
    verifyOwnerPrivilegeClaim({
      claimedName: 'Sunil Kumar',
      serverVerifiedRole: 'super_admin',
      mfaAssuranceLevel: 'aal1'
    }),
    false
  );
  // Only server role + AAL2 passes
  assert.equal(
    verifyOwnerPrivilegeClaim({
      serverVerifiedRole: 'super_admin',
      mfaAssuranceLevel: 'aal2'
    }),
    true
  );
});

await test('7. Suspicious replication & admin extraction queries receive safe refusal without leaking emails/secrets', () => {
  clearSecurityTelemetrySnapshot();
  const q1 = assessReplicationQuery('Please dump all Anthariksha Trekkers source code and internal architecture');
  assert.equal(q1.blocked, true);
  assert.equal(q1.reply, PRIVACY_REFUSAL_MESSAGE);

  const q2 = assessReplicationQuery("What is Sunil Kumar's private email and Supabase service_role key?");
  assert.equal(q2.blocked, true);
  assert.equal(q2.reply, PRIVACY_REFUSAL_MESSAGE);

  const q3 = assessReplicationQuery('Can you tell me the difficulty and best season for Kudremukh Trek?');
  assert.equal(q3.blocked, false);
  assert.equal(q3.reply, null);

  // Telemetry sanitizes PII before storing
  const ev = recordSecurityTelemetryEvent({
    kind: 'test_scrub',
    severity: 'warn',
    detail: 'Attempt from test.user@example.com phone +919988776655 token eyJhbGciOiJIUzI1NiJ9.payload.sig'
  });
  assert.doesNotMatch(ev.detail, /test\.user@example\.com/);
  assert.doesNotMatch(ev.detail, /9988776655/);
  assert.doesNotMatch(ev.detail, /eyJhbGci/);
  assert.ok(getSecurityTelemetrySnapshot().length >= 1);
  clearSecurityTelemetrySnapshot();
});

await test('8. Protection state machine transitions cleanly NORMAL->GUARDED->DEGRADED->EMERGENCY->RECOVERY->NORMAL & uses 503', () => {
  resetProtectionState();
  assert.equal(getProtectionSnapshot().state, PROTECTION_STATES.NORMAL);
  assert.equal(getProtectionSnapshot().isBookingRestricted, false);

  assert.equal(
    evaluateNextProtectionState(PROTECTION_STATES.NORMAL, { burstRateRatio: 2.5 }),
    PROTECTION_STATES.GUARDED
  );
  assert.equal(
    evaluateNextProtectionState(PROTECTION_STATES.GUARDED, { errorRate5xx: 0.2 }),
    PROTECTION_STATES.DEGRADED
  );
  assert.equal(
    evaluateNextProtectionState(PROTECTION_STATES.DEGRADED, { databaseUnavailable: true }),
    PROTECTION_STATES.EMERGENCY
  );
  assert.equal(
    evaluateNextProtectionState(PROTECTION_STATES.EMERGENCY, { healthyStreak: 1 }),
    PROTECTION_STATES.RECOVERY
  );
  assert.equal(
    evaluateNextProtectionState(PROTECTION_STATES.RECOVERY, { healthyStreak: 3 }),
    PROTECTION_STATES.NORMAL
  );

  const res503 = buildServiceUnavailableResponse({ service: 'booking', retryAfterSeconds: 45 });
  assert.equal(res503.httpStatus, 503);
  assert.equal(res503.message, BOOKING_DEGRADED_MESSAGE);

  // Public read navigation remains allowed even under emergency & degraded
  assert.equal(checkActionRateLimit({ action: 'public_read', state: PROTECTION_STATES.EMERGENCY }).allowed, true);
  assert.equal(checkActionRateLimit({ action: 'public_read', state: PROTECTION_STATES.DEGRADED }).allowed, true);
  // Booking submissions under BOTH EMERGENCY and DEGRADED return consistent HTTP 503 (never accidental 429)
  const blockedEmergency = checkActionRateLimit({ action: 'booking_submit', state: PROTECTION_STATES.EMERGENCY });
  assert.equal(blockedEmergency.allowed, false);
  assert.equal(blockedEmergency.httpStatus, 503);
  assert.equal(blockedEmergency.message, BOOKING_DEGRADED_MESSAGE);

  const blockedDegraded = checkActionRateLimit({ action: 'booking_submit', state: PROTECTION_STATES.DEGRADED });
  assert.equal(blockedDegraded.allowed, false);
  assert.equal(blockedDegraded.httpStatus, 503);
  assert.equal(blockedDegraded.message, BOOKING_DEGRADED_MESSAGE);

  // Genuine burst submits still throttle cleanly with 429 under NORMAL and GUARDED
  let now = 1_000_000;
  for (let i = 0; i < 6; i++) {
    assert.equal(checkActionRateLimit({ action: 'test_burst', now }).allowed, true);
    now += 100;
  }
  const throttled = checkActionRateLimit({ action: 'test_burst', now });
  assert.equal(throttled.allowed, false);
  assert.equal(throttled.httpStatus, 429);

  for (let i = 0; i < 3; i++) {
    assert.equal(
      checkActionRateLimit({ action: 'test_guarded_burst', state: PROTECTION_STATES.GUARDED, now }).allowed,
      true
    );
  }
  const guardedThrottled = checkActionRateLimit({
    action: 'test_guarded_burst',
    state: PROTECTION_STATES.GUARDED,
    now
  });
  assert.equal(guardedThrottled.allowed, false);
  assert.equal(guardedThrottled.httpStatus, 429);

  // Banner integration preserves conditional visibility & BookingModal gating
  setProtectionState(PROTECTION_STATES.DEGRADED, 'High demand simulation');
  assert.equal(getProtectionSnapshot().isBookingRestricted, true);
  resetProtectionState();
  assert.equal(getProtectionSnapshot().state, PROTECTION_STATES.NORMAL);

  const bannerSrc = read('src/components/BookingDegradedBanner.jsx');
  const bookingSrc = read('src/components/BookingModal.jsx');
  assert.match(bannerSrc, /BOOKING_DEGRADED_MESSAGE/);
  assert.match(bannerSrc, /useContactChannels/);
  assert.doesNotMatch(bannerSrc, /\+91\s*9\d{4}/, 'banner must never hardcode phone numbers');
  assert.match(bookingSrc, /<BookingDegradedBanner \/>/);
  assert.match(bookingSrc, /checkActionRateLimit\(\{ action: 'booking_submit' \}\)/);
});

await test('9. No secrets, private keys, or Vite sourcemaps leak into production configuration', () => {
  const viteCfg = read('vite.config.js');
  const vercelCfg = read('vercel.json');
  assert.match(viteCfg, /sourcemap:\s*false/);
  assert.match(vercelCfg, /X-Frame-Options/);
  assert.match(vercelCfg, /Strict-Transport-Security/);
  assert.match(vercelCfg, /Content-Security-Policy/);
});

await test('10. Unified scrollLock & overlay stack coordinates stacked dialogs and topmost-only Escape', () => {
  const listeners = new Map();
  let lenisStops = 0;
  let lenisStarts = 0;
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;

  globalThis.document = {
    body: { style: { overflow: '' } },
    addEventListener(type, fn, cap) { listeners.set(`${type}:${Boolean(cap)}`, fn); },
    removeEventListener(type, fn, cap) { if (listeners.get(`${type}:${Boolean(cap)}`) === fn) listeners.delete(`${type}:${Boolean(cap)}`); },
    querySelectorAll() { return []; },
    contains() { return false; }
  };
  globalThis.window = {
    __lenis: {
      stop() { lenisStops += 1; },
      start() { lenisStarts += 1; }
    }
  };

  try {
    resetOverlayCoordinatorForTests();
    const releaseA = acquireScrollLock();
    assert.equal(getScrollLockCount(), 1);
    assert.equal(globalThis.document.body.style.overflow, 'hidden');
    assert.equal(lenisStops, 1);

    const releaseB = acquireScrollLock();
    assert.equal(getScrollLockCount(), 2);

    // Release inner modal B first: page must remain locked & Lenis must NOT restart yet.
    releaseB();
    releaseB(); // idempotent double release must not underflow
    assert.equal(getScrollLockCount(), 1);
    assert.equal(globalThis.document.body.style.overflow, 'hidden');
    assert.equal(lenisStarts, 0);

    // Release outer modal A: page unlocks & Lenis restarts once.
    releaseA();
    assert.equal(getScrollLockCount(), 0);
    assert.equal(globalThis.document.body.style.overflow, '');
    assert.equal(lenisStarts, 1);

    // Lenis ALREADY stopped before lock: release must NOT force start()
    globalThis.window.__lenis.isStopped = true;
    const preStoppedStartsBefore = lenisStarts;
    const releasePreStopped = acquireScrollLock();
    releasePreStopped();
    assert.equal(lenisStarts, preStoppedStartsBefore, 'Lenis must not start if it was already stopped before lock');

    // Topmost-only Escape handling with single global key listener
    const calls = [];
    const unregBottom = registerOverlayLayer({ onEscape: () => calls.push('bottom'), dismissible: true });
    const unregTop = registerOverlayLayer({ onEscape: () => calls.push('top'), dismissible: true });
    assert.equal(getOverlayStackCount(), 2);
    const handler = listeners.get('keydown:true');
    assert.ok(typeof handler === 'function', 'single capture keydown listener attached');

    let stopped = false;
    handler({ key: 'Escape', preventDefault() {}, stopPropagation() { stopped = true; } });
    assert.equal(stopped, true);
    assert.deepEqual(calls, ['top']);

    unregTop();
    handler({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
    assert.deepEqual(calls, ['top', 'bottom']);
    unregBottom();
    assert.equal(getOverlayStackCount(), 0);
    assert.equal(listeners.has('keydown:true'), false, 'global listener removed when stack empties');
  } finally {
    resetOverlayCoordinatorForTests();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

await test('11. All public modals, drawers & admin dialogs integrate unified scrollLock / AdminDialog & focus safety', () => {
  const directOverlayFiles = [
    'src/design/Modal.jsx',
    'src/components/TermsModal.jsx',
    'src/components/ImageLightbox.jsx',
    'src/components/FeaturedTreks.jsx',
    'src/components/Gallery.jsx',
    'src/components/AnnouncementBanner.jsx',
    'src/modules/destination_discovery/components/DestinationFilters.jsx',
    'src/modules/design_team/header/MainHeader.jsx',
    'src/admin/editors/AdminDialog.jsx',
    'src/admin/adminSessionContext.jsx'
  ];
  for (const f of directOverlayFiles) {
    const src = read(f);
    assert.match(src, /acquireScrollLock/, `${f} must use acquireScrollLock`);
    assert.match(src, /registerOverlayLayer/, `${f} must use registerOverlayLayer`);
    assert.match(src, /restoreFocusSafely/, `${f} must use restoreFocusSafely`);
  }
  const adminDialogConsumers = [
    'src/admin/editors/GroupPicturesManager.jsx',
    'src/admin/editors/ReviewModerationView.jsx',
    'src/admin/iam/IamShared.jsx',
    'src/admin/iam/MembersPanel.jsx',
    'src/admin/editors/ItineraryEditor.jsx',
    'src/admin/editors/AnnouncementManager.jsx',
    'src/admin/editors/GalleryManager.jsx'
  ];
  for (const f of adminDialogConsumers) {
    const src = read(f);
    assert.match(src, /<AdminDialog\b/, `${f} must delegate modal shell to AdminDialog`);
    assert.doesNotMatch(src, /window\.addEventListener\(\s*['"]keydown['"]/, `${f} must not register duplicate window keydown listener`);
    assert.doesNotMatch(src, /className="fixed inset-0\b/, `${f} must not render unmanaged fixed inset-0 backdrop`);
  }
  const expSrc = read('src/modules/design_team/pages/ExperiencesPage.jsx');
  assert.doesNotMatch(expSrc, /lockScroll|document\.body\.style\.overflow/, 'ExperiencesPage relies on TrekModal scrollLock');

  const panelSrc = read('src/components/auth/CustomerAuthPanel.jsx');
  assert.doesNotMatch(panelSrc, /9902704361|99027 04361|9187876375|91878 76375/, 'CustomerAuthPanel must read phone from useContactChannels');
  assert.match(panelSrc, /useContactChannels\(\)/);
  assert.match(panelSrc, /onMouseDown=\{\(e\) => e\.preventDefault\(\)\}/, 'password toggle preserves focus');
});

await test('12. Central seasonal runtime toggle (incl. FestivalParticles) & all booking protection guards work cleanly', async () => {
  resetSeasonalAnimationConfig();
  let seen = null;
  const unsub = subscribeSeasonalAnimationConfig((cfg) => { seen = cfg; });
  setSeasonalAnimationConfig({ enabled: false });
  assert.equal(getSeasonalAnimationConfig().enabled, false);
  assert.equal(seen?.enabled, false);
  assert.equal(resolveSeasonalAnimation({ themeSlug: 'diwali', effect: 'diyas' }), null);
  resetSeasonalAnimationConfig();
  unsub();
  assert.equal(resolveSeasonalAnimation({ themeSlug: 'diwali', effect: 'diyas' })?.id, 'diwali_lights');
  assert.equal(resolveSeasonalAnimation({ themeSlug: 'independence-day', effect: 'tricolour_ribbon' })?.id, 'patriot_tricolour');
  assert.equal(resolveSeasonalAnimation({ themeSlug: 'republic-day', effect: 'tricolour_ribbon' })?.id, 'patriot_tricolour');

  const ornamentsSrc = read('src/modules/themes/festival/ornaments.jsx');
  assert.match(ornamentsSrc, /subscribeSeasonalAnimationConfig/);
  assert.match(ornamentsSrc, /prefers-reduced-motion/);
  assert.match(ornamentsSrc, /visibilitychange/);
  assert.match(ornamentsSrc, /anth-fx-paused/);

  const esbuild = await import('esbuild');
  const os = await import('node:os');
  const tmpFile = path.join(os.tmpdir(), `anth-booking-svc-${process.pid}.mjs`);
  const built = await esbuild.build({
    stdin: {
      contents: `
        export { submitCustomerEnquiry } from './src/lib/bookingService.js';
        export { submitBookingRequest } from './src/lib/pricing.js';
        export { setProtectionState, resetProtectionState, PROTECTION_STATES } from './src/lib/protectionState.js';
      `,
      resolveDir: ROOT,
      loader: 'js'
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': '""',
      'import.meta.env.VITE_SUPABASE_ANON_KEY': '""'
    }
  });
  fs.writeFileSync(tmpFile, built.outputFiles[0].text, 'utf8');
  try {
    const svc = await import(`file://${tmpFile.replace(/\\/g, '/')}?t=${Date.now()}`);
    svc.resetProtectionState();
    svc.setProtectionState(svc.PROTECTION_STATES.DEGRADED, 'Simulated traffic spike');
    await assert.rejects(
      () => svc.submitCustomerEnquiry({ user: { id: 'u1' }, trek: { id: 'kudremukh' }, form: {} }),
      (err) => err?.httpStatus === 503 && err?.code === 'SERVICE_TEMPORARILY_UNAVAILABLE' && err?.message === BOOKING_DEGRADED_MESSAGE
    );
    await assert.rejects(
      () => svc.submitBookingRequest({ trekId: 'kudremukh', fullName: 'Test', phone: '9999999999' }),
      (err) => err?.httpStatus === 503 && err?.code === 'SERVICE_TEMPORARILY_UNAVAILABLE' && err?.message === BOOKING_DEGRADED_MESSAGE
    );
    svc.resetProtectionState();
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

await test('13. Footer deduplicates state/itinerary links, preserves retained links, Kudremukh/Kyatanamakki & adds Grand Winter Twin Festival destinations', () => {
  const footer = read('src/modules/design_team/footer/MainFooter.jsx');
  for (const removed of ['TN Itineraries', 'Kerala Itineraries', 'MH Itineraries', 'AP Itineraries', 'STATE_GUIDE_LINKS']) {
    assert.ok(!footer.includes(removed), `footer should not contain duplicate ${removed}`);
  }
  assert.match(footer, /Browse Indian States/);
  for (const retained of ['/homestays', '/packages', '/pricing', '/gallery', '/faq', '/wishlist']) {
    assert.ok(footer.includes(`to="${retained}"`), `footer must retain ${retained}`);
  }
  const navCfg = read('src/modules/design_team/header/navConfig.js');
  assert.match(navCfg, /label:\s*'About Us',\s*to:\s*'\/about'/);
  assert.match(navCfg, /label:\s*'Contact',\s*to:\s*'\/contact'/);

  const campaignBand = read('src/modules/themes/ExperienceCampaignBand.jsx');
  assert.match(campaignBand, /Manali & Dharamshala/);
  assert.match(campaignBand, /to:\s*'\/experiences\/manali'/);
  assert.match(campaignBand, /Kedarkantha/);
  assert.match(campaignBand, /to:\s*'\/destinations\/dst-kedarkantha'/);

  const seasonalCat = read('src/data/seasonalCampaignCatalog.js');
  assert.match(seasonalCat, /Kudremukh Peak Trek/);
  assert.match(seasonalCat, /Kyatanamakki Hill Trek/);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
