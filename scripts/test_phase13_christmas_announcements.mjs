/**
 * Phase 13 — Christmas Homepage Theme, Announcement Popup, Right-Side Alerts,
 * Itinerary Advisory & Admin Announcement Manager verification suite.
 * Runs locally in Node (zero network, zero hosted DB mutations).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANNOUNCEMENT_TYPES,
  DEFAULT_CHRISTMAS_CONFIG,
  DEFAULT_ITINERARY_ADVISORY,
  ITINERARY_STATUS_OPTIONS,
  getAnnouncementScheduleState,
  isAnnouncementLive,
  isChristmasWindowActive,
  isDismissedForDuration,
  isSafeAnnouncementUrl,
  normalizeItineraryStatus,
  shouldShowAnnouncementBannerOnPath,
  shouldShowAnnouncementPopupOnPath,
  validateAnnouncementDraft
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
    console.log(`FAIL  ${name}\n      ${err?.message || err}`);
  }
}

test('Christmas window is active on 2026-12-25, auto-expires on 2026-12-27+, and supports manual disable', () => {
  assert.equal(isChristmasWindowActive(Date.parse('2026-12-25T10:00:00+05:30')), true);
  assert.equal(isChristmasWindowActive(Date.parse('2026-12-23T23:59:59+05:30')), false);
  assert.equal(isChristmasWindowActive(Date.parse('2026-12-27T00:00:00+05:30')), false);
  assert.equal(isChristmasWindowActive(Date.parse('2026-12-25T10:00:00+05:30'), { disabled: true }), false);
  assert.ok(DEFAULT_CHRISTMAS_CONFIG.ends_at, 'Christmas config must carry an explicit expiry');
});

test('Announcement scheduling and expiry checks work accurately', () => {
  const now = Date.parse('2026-12-25T12:00:00+05:30');
  assert.equal(isAnnouncementLive({ is_active: true, starts_at: '2026-12-24T00:00:00+05:30', ends_at: '2026-12-26T00:00:00+05:30' }, now), true);
  assert.equal(getAnnouncementScheduleState({ is_active: true, starts_at: '2026-12-26T00:00:00+05:30' }, now), 'scheduled');
  assert.equal(getAnnouncementScheduleState({ is_active: true, ends_at: '2026-12-25T00:00:00+05:30' }, now), 'expired');
  assert.equal(getAnnouncementScheduleState({ is_active: false }, now), 'hidden');
  assert.equal(isAnnouncementLive({ is_active: true, ends_at: '2026-12-24T00:00:00+05:30' }, now), false);
});

test('Popup shows on homepage only and is STRICTLY suppressed on /review and inner protected flows', () => {
  const hpPopup = { display_as: 'popup', show_popup: true, homepage_only: true, display_location: 'homepage' };
  const allPublicPopup = { display_as: 'popup', show_popup: true, homepage_only: false, display_location: 'all_public' };
  assert.equal(shouldShowAnnouncementPopupOnPath(hpPopup, '/'), true);
  assert.equal(shouldShowAnnouncementPopupOnPath(hpPopup, '/review'), false);
  assert.equal(shouldShowAnnouncementPopupOnPath(hpPopup, '/review/submit'), false);
  assert.equal(shouldShowAnnouncementPopupOnPath(hpPopup, '/experiences/kudremukh'), false);
  assert.equal(shouldShowAnnouncementPopupOnPath(allPublicPopup, '/review'), false);
  assert.equal(shouldShowAnnouncementPopupOnPath(allPublicPopup, '/login'), false);
  assert.equal(shouldShowAnnouncementPopupOnPath(allPublicPopup, '/control-room'), false);
  assert.equal(shouldShowAnnouncementPopupOnPath(allPublicPopup, '/about'), true);
  assert.equal(shouldShowAnnouncementBannerOnPath({ display_as: 'banner', homepage_only: true }, '/about'), false);
  assert.equal(shouldShowAnnouncementBannerOnPath({ display_as: 'banner', homepage_only: true }, '/'), true);
});

test('Dismissal duration expires after configured hours instead of locking out permanently', () => {
  const t0 = Date.parse('2026-12-25T08:00:00+05:30');
  const map = { 'ann-1': t0 };
  assert.equal(isDismissedForDuration(map, 'ann-1', 24, t0 + 23 * 3600 * 1000), true);
  assert.equal(isDismissedForDuration(map, 'ann-1', 24, t0 + 25 * 3600 * 1000), false);
});

test('Draft validation enforces title, safe URL, date ordering, and dismissal hours', () => {
  assert.ok(validateAnnouncementDraft({ title: '' }));
  assert.ok(validateAnnouncementDraft({ title: 'Test', link_url: 'javascript:alert(1)' }));
  assert.equal(isSafeAnnouncementUrl('/offers'), true);
  assert.equal(isSafeAnnouncementUrl('https://antharikshatrekkers.com'), true);
  assert.equal(isSafeAnnouncementUrl('//evil.example'), false);
  assert.ok(validateAnnouncementDraft({
    title: 'Bad Window',
    starts_at: '2026-12-27T00:00',
    ends_at: '2026-12-26T00:00'
  }));
  assert.ok(validateAnnouncementDraft({ title: 'Bad Hours', dismiss_hours: 9999 }));
  assert.equal(validateAnnouncementDraft({
    title: 'Merry Christmas!',
    body: 'Valid festive greeting.',
    link_url: '/offers',
    starts_at: '2026-12-24T00:00',
    ends_at: '2026-12-27T00:00',
    dismiss_hours: 24
  }), null);
});

test('Itinerary status defaults honestly to Tentative and supports all 4 ops statuses', () => {
  assert.deepEqual(ITINERARY_STATUS_OPTIONS.map((o) => o.value), ['tentative', 'under_review', 'confirmed', 'updated']);
  assert.equal(normalizeItineraryStatus(undefined), 'tentative');
  assert.equal(normalizeItineraryStatus('unknown'), 'tentative');
  assert.equal(normalizeItineraryStatus('confirmed'), 'confirmed');
  assert.equal(normalizeItineraryStatus('UNDER_REVIEW'), 'under_review');
  assert.equal(normalizeItineraryStatus('updated'), 'updated');
  assert.match(DEFAULT_ITINERARY_ADVISORY.shortMessage, /tentative and may change/i);
  assert.equal(ANNOUNCEMENT_TYPES.length, 4);
});

test('UI components wire Christmas theme, right-side alert, itinerary advisory, and admin manager cleanly', () => {
  const banner = read('src/components/AnnouncementBanner.jsx');
  const xmas = read('src/components/ChristmasHomepageAccent.jsx');
  const home = read('src/modules/design_team/pages/HomePage.jsx');
  const itin = read('src/modules/design_team/pages/TrekItineraryPage.jsx');
  const mgr = read('src/admin/editors/AnnouncementManager.jsx');
  const campaignPopup = read('src/components/CampaignPopup.jsx');

  assert.match(banner, /useLayoutEffect/);
  assert.match(banner, /ResizeObserver/);
  assert.match(banner, /\}, \[bannerId\]\);/);
  assert.match(banner, /data-testid="homepage-announcement-popup"/);
  assert.match(banner, /data-testid="right-alert-trigger"/);
  assert.match(banner, /data-testid="right-alert-drawer"/);
  assert.match(banner, /data-testid="drawer-itinerary-advisory"/);
  assert.match(xmas, /data-testid="christmas-homepage-accent"/);
  assert.match(xmas, /useReducedMotion/);
  assert.match(home, /ChristmasHomepageAccent/);
  assert.match(itin, /data-testid="trek-itinerary-status-badge"/);
  assert.match(itin, /data-testid="trek-itinerary-advisory"/);
  assert.match(campaignPopup, /HOMEPAGE_POPUP_ACTIVE_EVENT/);
  assert.match(mgr, /validateAnnouncementDraft/);
  assert.match(mgr, /ANNOUNCEMENT_TYPES/);
  assert.match(mgr, /DISPLAY_LOCATIONS/);
  assert.match(mgr, /Announcement Preview/);
  assert.match(mgr, /togglePublish/);
  assert.doesNotMatch(mgr, /\bconfirm\(/, 'Must use AdminDialog instead of browser confirm()');
});

test('SQL 115 migration reuses existing tables with Staging guard, MFA RPC, and read-only 115V', () => {
  const m115 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/115_ANNOUNCEMENTS_ALERTS_AND_ITINERARY_STATUS.sql');
  const v115 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/115V_ANNOUNCEMENTS_ALERTS_VERIFICATION.sql');
  const r115 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/115R_ANNOUNCEMENTS_ALERTS_ROLLBACK.sql');
  assert.doesNotMatch(m115, /create table\s+(if not exists\s+)?public\.announcements/i, 'Must reuse existing announcements table');
  assert.match(m115, /alter table public\.announcements/);
  assert.match(m115, /alter table public\.treks/);
  assert.match(m115, /admin_set_trek_itinerary_status/);
  assert.match(m115, /admin_mfa_satisfied\(\)/);
  assert.match(m115, /2026-12-27T00:00:00\+05:30/);
  assert.doesNotMatch(v115.replace(/--[^\n]*/g, ''), /\b(insert|update|delete|alter|create|drop|truncate|grant|revoke)\b/i);
  assert.match(r115, /drop function if exists public\.admin_set_trek_itinerary_status/);
});

console.log(`\nPHASE 13 SUMMARY: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
