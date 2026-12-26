/**
 * Shared pure logic for Anthariksha Trekkers Announcements, temporary Christmas
 * celebration window, duration-based dismissal, and per-trek itinerary status.
 * Zero React or Supabase SDK dependencies so Node tests and UI share one source.
 */

export const ANNOUNCEMENT_TYPES = Object.freeze([
  { value: 'festival', label: 'Festival / Seasonal' },
  { value: 'general', label: 'General Announcement' },
  { value: 'itinerary_advisory', label: 'Itinerary Advisory' },
  { value: 'operational', label: 'Important Operational Notice' }
]);

export const DISPLAY_LOCATIONS = Object.freeze([
  { value: 'homepage', label: 'Homepage only' },
  { value: 'all_public', label: 'All public pages (excluding review form)' }
]);

export const ITINERARY_STATUS_OPTIONS = Object.freeze([
  { value: 'tentative', label: 'Tentative' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'updated', label: 'Updated' }
]);

export const ITINERARY_STATUS_META = Object.freeze({
  tentative: {
    label: 'Tentative',
    tone: 'amber',
    note: 'Important: Itinerary details are tentative and may change. Final confirmation will be communicated by our team.'
  },
  under_review: {
    label: 'Under Review',
    tone: 'sky',
    note: 'This itinerary is currently under operations review. Final confirmation will be communicated by our team.'
  },
  confirmed: {
    label: 'Confirmed',
    tone: 'emerald',
    note: 'Itinerary confirmed by our operations team. Weather, safety, or local permissions may still require adjustments.'
  },
  updated: {
    label: 'Updated',
    tone: 'indigo',
    note: 'Itinerary details were recently updated. Final briefing will be shared by our team prior to departure.'
  }
});

export const DEFAULT_ITINERARY_ADVISORY = Object.freeze({
  id: 'default:itinerary-advisory',
  announcement_type: 'itinerary_advisory',
  title: 'Important Itinerary Notice',
  shortMessage: 'Important: Itinerary details are tentative and may change. Final confirmation will be communicated by our team.',
  body:
    'Please note that the itinerary displayed on this website is provided for planning purposes and may be subject to changes based on weather conditions, local permissions, safety requirements and operational arrangements. Final itinerary details will be communicated and confirmed by the Anthariksha Trekkers team before the trek.',
  link_url: '/experiences',
  link_label: 'Browse All Treks'
});

/**
 * Temporary Christmas 2026 celebration window (IST).
 * Automatically disables right after 2026-12-27 00:00 +05:30 so festive
 * decorations and greetings never remain permanently on the site.
 */
export const DEFAULT_CHRISTMAS_CONFIG = Object.freeze({
  id: 'seasonal:christmas-2026',
  announcement_type: 'festival',
  title: 'Merry Christmas!',
  eyebrow: 'Happy Christmas from Anthariksha Trekkers',
  body:
    'Wishing our trekking family joyful trails, misty mornings, starry campfires, and safe adventures through the new year.',
  starts_at: '2026-12-24T00:00:00+05:30',
  ends_at: '2026-12-27T00:00:00+05:30',
  link_url: '/offers',
  link_label: 'View Seasonal Treks',
  tone: 'success',
  display_location: 'homepage',
  homepage_only: true,
  show_popup: true,
  show_right_alert: true,
  dismiss_hours: 24
});

export const POPUP_SUPPRESSED_PREFIXES = Object.freeze([
  '/review',
  '/control-room',
  '/antariksha-control-panel',
  '/login',
  '/register',
  '/profile',
  '/my-bookings',
  '/trek-lead',
  '/lead-portal',
  '/account',
  '/wishlist',
  '/unsubscribe',
  '/verify-certificate'
]);

export const RIGHT_ALERT_HIDDEN_PREFIXES = Object.freeze([
  '/review',
  '/control-room',
  '/antariksha-control-panel',
  '/login',
  '/register',
  '/trek-lead',
  '/lead-portal'
]);

export function normalizeAnnouncementType(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (ANNOUNCEMENT_TYPES.some((t) => t.value === val)) return val;
  return 'general';
}

export const ITINERARY_APPROVAL_NOTICE = Object.freeze({
  title: 'Important Notice — Itinerary Not Yet Confirmed',
  body: 'This itinerary is currently under review and has not yet received final approval. The details shown are provisional and may be revised.'
});

const UNAPPROVED_PUBLICATION_STATES = new Set(['draft', 'pending', 'rejected', 'unpublished', 'archived', 'under_review']);

/**
 * Returns true ONLY when an authorized administrator explicitly approved the
 * itinerary (`itinerary_status = 'confirmed'`) and publication status is not
 * draft/pending/rejected/unpublished/archived. Never infers approval from
 * website visibility alone.
 */
export function isItineraryApproved(itineraryStatus, publicationStatus = 'published') {
  const pub = String(publicationStatus ?? 'published').trim().toLowerCase();
  if (pub && UNAPPROVED_PUBLICATION_STATES.has(pub)) return false;
  return normalizeItineraryStatus(itineraryStatus) === 'confirmed';
}

export function shouldShowItineraryApprovalAlert(itineraryStatus, publicationStatus = 'published') {
  return !isItineraryApproved(itineraryStatus, publicationStatus);
}

export function normalizeItineraryStatus(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (ITINERARY_STATUS_META[val]) return val;
  // Never claim an itinerary is confirmed unless explicitly marked confirmed by operations.
  return 'tentative';
}

export function isSafeAnnouncementUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('#')) return true;
  return /^(\/(?!\/)|https:\/\/)/i.test(trimmed);
}

/** True when an announcement is active and inside its [starts_at, ends_at) window. */
export function isAnnouncementLive(ann, nowMs = Date.now()) {
  if (!ann || ann.is_active === false) return false;
  if (ann.starts_at) {
    const startMs = Date.parse(ann.starts_at);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (ann.ends_at) {
    const endMs = Date.parse(ann.ends_at);
    if (Number.isFinite(endMs) && nowMs >= endMs) return false;
  }
  return true;
}

/** Status badge label for the admin Announcement Manager. */
export function getAnnouncementScheduleState(ann, nowMs = Date.now()) {
  if (!ann || ann.is_active === false) return 'hidden';
  if (ann.ends_at) {
    const endMs = Date.parse(ann.ends_at);
    if (Number.isFinite(endMs) && nowMs >= endMs) return 'expired';
  }
  if (ann.starts_at) {
    const startMs = Date.parse(ann.starts_at);
    if (Number.isFinite(startMs) && nowMs < startMs) return 'scheduled';
  }
  return 'live';
}

/** True only during the temporary Christmas window and when not disabled by admin. */
export function isChristmasWindowActive(nowMs = Date.now(), { disabled = false, startsAt, endsAt } = {}) {
  if (disabled) return false;
  const startMs = Date.parse(startsAt || DEFAULT_CHRISTMAS_CONFIG.starts_at);
  const endMs = Date.parse(endsAt || DEFAULT_CHRISTMAS_CONFIG.ends_at);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return nowMs >= startMs && nowMs < endMs;
}

export function isHomepagePath(pathname) {
  const p = String(pathname || '/').replace(/\/+$/, '') || '/';
  return p === '/';
}

export function isPopupSuppressedPath(pathname) {
  const p = String(pathname || '/').toLowerCase();
  return POPUP_SUPPRESSED_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

export function shouldShowAnnouncementBannerOnPath(ann, pathname) {
  if (!ann) return false;
  const homepageOnly = ann.homepage_only === true || ann.display_location === 'homepage';
  if (homepageOnly && !isHomepagePath(pathname)) return false;
  const displayAs = String(ann.display_as || 'banner').toLowerCase();
  return displayAs === 'banner' || displayAs === 'both';
}

export function shouldShowAnnouncementPopupOnPath(ann, pathname) {
  if (!ann) return false;
  if (isPopupSuppressedPath(pathname)) return false;
  const wantsPopup =
    ann.show_popup === true ||
    (ann.show_popup !== false && (ann.display_as === 'popup' || ann.display_as === 'both'));
  if (!wantsPopup) return false;
  // Default safe behavior for Phase 13: announcement popups show on the homepage only
  // unless explicitly configured otherwise (and NEVER on /review, admin, or auth pages).
  const homepageOnly = ann.homepage_only !== false && ann.display_location !== 'all_public';
  if (homepageOnly && !isHomepagePath(pathname)) return false;
  return true;
}

export function shouldShowInRightAlert(ann) {
  if (!ann) return false;
  if (ann.show_right_alert === false) return false;
  return true;
}

/** Checks duration-based dismissal map `{ [id]: dismissedAtMs }`. */
export function isDismissedForDuration(map, id, dismissHours = 24, nowMs = Date.now()) {
  if (!id || !map || typeof map !== 'object') return false;
  const at = Number(map[id] || 0);
  if (!Number.isFinite(at) || at <= 0) return false;
  const hours = Math.max(1, Number(dismissHours) || 24);
  return nowMs - at < hours * 60 * 60 * 1000;
}

export function isChristmasAnnouncementRecord(ann) {
  if (!ann) return false;
  const text = `${ann.announcement_type || ''} ${ann.title || ''} ${ann.body || ''}`.toLowerCase();
  return text.includes('christmas');
}

/** Validates admin announcement draft before insert/update. */
export function validateAnnouncementDraft(draft = {}) {
  const title = String(draft.title || '').trim();
  if (!title) return 'Title is required.';
  if (title.length > 140) return 'Keep the title under 140 characters.';

  const body = String(draft.body || '').trim();
  if (body.length > 1200) return 'Keep the message under 1200 characters.';

  if (!isSafeAnnouncementUrl(draft.link_url)) {
    return 'Link URL must start with "/", "#", or "https://".';
  }

  const startMs = draft.starts_at ? Date.parse(draft.starts_at) : NaN;
  const endMs = draft.ends_at ? Date.parse(draft.ends_at) : NaN;
  if (draft.starts_at && !Number.isFinite(startMs)) return 'Start date is invalid.';
  if (draft.ends_at && !Number.isFinite(endMs)) return 'Expiry date is invalid.';
  if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs <= startMs) {
    return 'Expiry date must be after the start date.';
  }

  const hours = Number(draft.dismiss_hours);
  if (draft.dismiss_hours !== '' && draft.dismiss_hours != null && (!Number.isFinite(hours) || hours < 1 || hours > 720)) {
    return 'Dismissal duration must be between 1 and 720 hours.';
  }
  return null;
}

/** Event name used to avoid double-stacking CampaignPopup with an active homepage Announcement popup. */
export const HOMEPAGE_POPUP_ACTIVE_EVENT = 'anth:homepage-announcement-popup';
export const PROMO_MODAL_VISIBILITY_EVENT = 'anth:promo-modal-visibility';
export const PROMO_MODAL_SHOWN_SESSION_KEY = 'anth-promo-modal-shown-v1';
