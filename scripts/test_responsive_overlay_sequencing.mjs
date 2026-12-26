/**
 * Local regression checks for mobile floating Contact FAB clearance,
 * single-session promotional modal sequencing, CookieConsent coordination,
 * and Admin Enquiry RBAC guards.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PROMO_MODAL_SHOWN_SESSION_KEY,
  PROMO_MODAL_VISIBILITY_EVENT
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

test('1. ContactUsFloat uses compact circular icon-only FAB on mobile (<768px) with safe-area offset', () => {
  const src = read('src/components/ContactUsFloat.jsx');
  assert.match(src, /data-testid="contact-us-float"/);
  assert.match(src, /bottom-\[calc\(4\.75rem\+env\(safe-area-inset-bottom,0px\)\)\]/);
  assert.match(src, /h-11 w-11 md:h-auto md:w-auto/);
  assert.match(src, /aria-label=\{open \? 'Close contact options' : 'Contact us'\}/);
  assert.match(src, /<span className="hidden md:inline">/);
});

test('2. FestivalSceneHero CountdownPill stacks compactly on small screens to stay clear of FAB', () => {
  const src = read('src/modules/themes/FestivalSceneHero.jsx');
  assert.match(src, /flex-col sm:flex-row/);
  assert.match(src, /max-w-\[calc\(100%-3\.5rem\)\] sm:max-w-none/);
  assert.match(src, /pb-28 sm:pb-28 xl:pb-40/);
});

test('3. Shared overlay sequencing prevents stacked Announcement + Campaign + Cookie overlays', () => {
  assert.equal(PROMO_MODAL_SHOWN_SESSION_KEY, 'anth-promo-modal-shown-v1');
  assert.equal(PROMO_MODAL_VISIBILITY_EVENT, 'anth:promo-modal-visibility');

  const ann = read('src/components/AnnouncementBanner.jsx');
  assert.match(ann, /PROMO_MODAL_SHOWN_SESSION_KEY/);
  assert.match(ann, /PROMO_MODAL_VISIBILITY_EVENT/);
  assert.match(ann, /HOMEPAGE_POPUP_ACTIVE_EVENT/);

  const camp = read('src/components/CampaignPopup.jsx');
  assert.match(camp, /PROMO_MODAL_SHOWN_SESSION_KEY/);
  assert.match(camp, /PROMO_MODAL_VISIBILITY_EVENT/);
  assert.match(camp, /window\.__anthHomepagePopupActive/);
  assert.match(camp, /isHomepagePath\(pathname\) \? 2600 : 1600/);
  assert.match(camp, /\[loading, activeOffer, pathname, annPopupActive\]/);

  const cookie = read('src/components/CookieConsent.jsx');
  assert.match(cookie, /PROMO_MODAL_VISIBILITY_EVENT/);
  assert.match(cookie, /!decided && !showPrefs && !promoModalOpen/);
});

test('4. PlanningRequestsView and MessagesView enforce scoped bookings.update RBAC guard', () => {
  for (const file of ['src/admin/editors/PlanningRequestsView.jsx', 'src/admin/editors/MessagesView.jsx']) {
    const src = read(file);
    assert.match(src, /useAdminControl/);
    assert.match(src, /const canEdit = canMutate\('bookings', 'update'\)/);
    assert.match(src, /disabled=\{!canEdit\}/);
  }
});

console.log(`\nRESPONSIVE OVERLAY SEQUENCING: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
