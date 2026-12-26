import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ArrowRight, Calendar, Tag, TicketCheck } from 'lucide-react';
import Modal from '../design/Modal.jsx';
import DriveImage from './DriveImage.jsx';
import { openCustomerAuthModal } from './CustomerAuthModal.jsx';
import { useLiveCampaigns, paiseToRupees } from '../lib/campaigns.js';
import { platformClient } from '../services/platform/platformClient.js';
import { useCms } from '../lib/cms.js';
import { useSession } from '../lib/auth.js';
import { safeInternalPath } from '../lib/safeRedirect.js';
import {
  HOMEPAGE_POPUP_ACTIVE_EVENT,
  PROMO_MODAL_SHOWN_SESSION_KEY,
  PROMO_MODAL_VISIBILITY_EVENT,
  isHomepagePath
} from '../lib/announcements.js';

const DISMISS_STORAGE_KEY = 'anth.campaign_popup_dismissed.v1';
const PENDING_REDEEM_KEY = 'anth.pending_campaign_redeem.v1';
const COOLDOWN_BY_FREQ = {
  once_per_session: 0,
  once_per_day: 24 * 60 * 60 * 1000,
  once_per_week: 7 * 24 * 60 * 60 * 1000,
  once_per_campaign: 365 * 24 * 60 * 60 * 1000,
};
const SUPPRESSED_PREFIXES = ['/control-room', '/antariksha-control-panel', '/login', '/register', '/profile', '/my-bookings', '/trek-lead', '/lead-portal', '/account', '/wishlist', '/unsubscribe', '/verify-certificate', '/review'];

function readDismissedMap(freq = 'once_per_day') {
  if (typeof window === 'undefined') return {};
  try {
    const store = freq === 'once_per_session' ? window.sessionStorage : window.localStorage;
    const raw = store.getItem(DISMISS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeDismissedSlug(slug, freq = 'once_per_day') {
  if (typeof window === 'undefined' || !slug) return;
  try {
    const store = freq === 'once_per_session' ? window.sessionStorage : window.localStorage;
    const current = readDismissedMap(freq);
    current[slug] = Date.now();
    store.setItem(DISMISS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage limits
  }
}

function isDismissedRecently(slug, freq = 'once_per_day', nowMs = Date.now()) {
  const map = readDismissedMap(freq);
  const at = Number(map?.[slug] || 0);
  if (!at) return false;
  if (freq === 'once_per_session') return true;
  const windowMs = COOLDOWN_BY_FREQ[freq] ?? COOLDOWN_BY_FREQ.once_per_day;
  return nowMs - at < windowMs;
}

function savePendingRedeem(payload) {
  if (typeof window === 'undefined' || !payload?.targetPath) return;
  try {
    window.sessionStorage.setItem(
      PENDING_REDEEM_KEY,
      JSON.stringify({ ...payload, savedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

function consumePendingRedeem() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_REDEEM_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_REDEEM_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - Number(parsed.savedAt || 0) > 30 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function formatOfferDate(iso) {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function resolveCampaignTarget(offer) {
  if (!offer) return '/offers';
  if (offer.ctaUrl) return safeInternalPath(offer.ctaUrl, '/offers');
  const firstTrip = Array.isArray(offer.treks) && offer.treks[0] ? offer.treks[0] : null;
  const basePath =
    offer.slug === 'gokarna-beachside-new-year-2027'
      ? '/new-year-gokarna-2027'
      : firstTrip?.slug
        ? `/experiences/${firstTrip.slug}`
        : firstTrip?.trek_id
          ? `/experiences/${firstTrip.trek_id}`
          : '/offers';
  if (offer.couponCode) {
    const sep = basePath.includes('?') ? '&' : '?';
    return `${basePath}${sep}redeemCoupon=${encodeURIComponent(offer.couponCode)}`;
  }
  return basePath;
}

export default function CampaignPopup() {
  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const { user, ready } = useSession();
  const { campaigns, available, loading } = useLiveCampaigns();
  const { promotionalBanners } = useCms();

  const [open, setOpen] = useState(false);
  const [annPopupActive, setAnnPopupActive] = useState(() => (typeof window !== 'undefined' ? Boolean(window.__anthHomepagePopupActive) : false));
  const [serverPopup, setServerPopup] = useState({ loaded: false, data: null });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onToggle = (e) => setAnnPopupActive(Boolean(e?.detail?.active));
    window.addEventListener(HOMEPAGE_POPUP_ACTIVE_EVENT, onToggle);
    return () => window.removeEventListener(HOMEPAGE_POPUP_ACTIVE_EVENT, onToggle);
  }, []);

  // Query Step 66 authoritative server popup RPC (get_campaign_popup) when available
  useEffect(() => {
    let alive = true;
    if (SUPPRESSED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return undefined;
    if (!platformClient.isConfigured?.()) {
      setServerPopup({ loaded: true, data: null });
      return undefined;
    }
    platformClient.repository
      .rpc('get_campaign_popup', { p_path: pathname || '/' })
      .then((res) => {
        if (alive) setServerPopup({ loaded: true, data: res && typeof res === 'object' ? res : null });
      })
      .catch(() => {
        if (alive) setServerPopup({ loaded: false, data: null });
      });
    return () => { alive = false; };
  }, [pathname, user?.id]);

  // Resume pending popup offer redemption cleanly right after sign-in/signup/Google OAuth
  useEffect(() => {
    if (!ready || !user || user.is_anonymous) return;
    const pending = consumePendingRedeem();
    if (!pending?.targetPath) return;
    const dest = safeInternalPath(pending.targetPath, '/offers');
    navigate(dest);
  }, [ready, user, navigate]);

  const activeOffer = useMemo(() => {
    const now = Date.now();

    // 0. Step 66 authoritative popup RPC payload
    if (serverPopup.data?.slug && serverPopup.data?.title) {
      const p = serverPopup.data;
      return {
        slug: `popup:${p.slug}`,
        rawSlug: p.slug,
        title: p.title,
        subtitle: p.subtitle || 'Seasonal Offer',
        description: p.body || '',
        imageUrl: p.image_url || null,
        couponCode: p.coupon?.code || null,
        startsAt: p.starts_at || null,
        endsAt: p.ends_at || null,
        treks: Array.isArray(p.treks) ? p.treks : [],
        offerPriceInr: null,
        regularPriceInr: null,
        savingsInr: null,
        eligibleCount: Array.isArray(p.treks) ? p.treks.length : 0,
        frequency: p.frequency || 'once_per_day',
        termsText: p.terms_text || p.coupon?.terms_text || '',
        ctaLabel: p.cta_label || 'Redeem Offer',
        ctaUrl: null,
      };
    }

    // 1. Live server seasonal campaigns with coupon/featured popup metadata (pre-Step 66 fallback)
    if (available && Array.isArray(campaigns)) {
      const liveMatch = campaigns.find((c) => {
        if (!c?.slug || !c?.title) return false;
        const startOk = !c.starts_at || Date.parse(c.starts_at) <= now;
        const endOk = !c.ends_at || Date.parse(c.ends_at) > now;
        const hasOffer = Boolean(c.coupon?.code || c.homepage_featured || (c.treks || []).length > 0);
        return startOk && endOk && hasOffer;
      });
      if (liveMatch) {
        const firstTrip = Array.isArray(liveMatch.treks) && liveMatch.treks[0] ? liveMatch.treks[0] : null;
        return {
          slug: `campaign:${liveMatch.slug}`,
          rawSlug: liveMatch.slug,
          title: liveMatch.title,
          subtitle: liveMatch.subtitle || 'Seasonal Expedition Offer',
          description: liveMatch.description || '',
          imageUrl: liveMatch.banner_image_url || firstTrip?.image_url || null,
          couponCode: liveMatch.coupon?.code || null,
          startsAt: liveMatch.starts_at || null,
          endsAt: liveMatch.ends_at || null,
          treks: liveMatch.treks || [],
          offerPriceInr: paiseToRupees(firstTrip?.coupon_price_paise ?? firstTrip?.campaign_price_paise),
          regularPriceInr: paiseToRupees(firstTrip?.list_price_paise),
          savingsInr: paiseToRupees(firstTrip?.coupon_savings_paise),
          eligibleCount: Array.isArray(liveMatch.treks) ? liveMatch.treks.length : 0,
          ctaLabel: liveMatch.cta_label || 'Redeem Offer',
          ctaUrl: null,
        };
      }
    }

    // 2. Otherwise inspect CMS promotional banners explicitly marked placement === 'popup'
    const cmsBanner = Array.isArray(promotionalBanners)
      ? promotionalBanners.find((b) => {
          if (!b || b.is_active === false || b.placement !== 'popup') return false;
          const startOk = !b.starts_at || Date.parse(b.starts_at) <= now;
          const endOk = !b.ends_at || Date.parse(b.ends_at) > now;
          return Boolean(b.title && startOk && endOk);
        })
      : null;

    if (cmsBanner) {
      return {
        slug: `banner:${cmsBanner.id || cmsBanner.title}`,
        rawSlug: cmsBanner.slug || cmsBanner.id || 'cms-popup',
        title: cmsBanner.title,
        subtitle: cmsBanner.badge || 'Seasonal Offer',
        description: cmsBanner.subtitle || cmsBanner.description || '',
        imageUrl: cmsBanner.image_url || null,
        couponCode: cmsBanner.coupon_code || null,
        startsAt: cmsBanner.starts_at || null,
        endsAt: cmsBanner.ends_at || null,
        treks: [],
        offerPriceInr: null,
        regularPriceInr: null,
        savingsInr: null,
        eligibleCount: 0,
        ctaLabel: cmsBanner.cta_label || 'Redeem Offer',
        ctaUrl: cmsBanner.cta_link || '/offers',
      };
    }

    return null;
  }, [serverPopup.data, available, campaigns, promotionalBanners]);

  useEffect(() => {
    if (loading || !activeOffer || annPopupActive) {
      if (annPopupActive) setOpen(false);
      return undefined;
    }
    if (SUPPRESSED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      setOpen(false);
      return undefined;
    }
    const freq = activeOffer.frequency || 'once_per_day';
    if (isDismissedRecently(activeOffer.slug, freq)) return undefined;

    // Respect single promotional modal per browser session so closing a holiday
    // popup never triggers a second interrupting campaign modal on inner routes.
    const alreadyShownInSession = () => {
      if (typeof window === 'undefined') return false;
      try { return Boolean(window.sessionStorage.getItem(PROMO_MODAL_SHOWN_SESSION_KEY)); } catch { return false; }
    };
    if (alreadyShownInSession()) return undefined;

    // Delay starts after page load; homepage waits longer (2600ms) so AnnouncementBanner (950ms) wins priority.
    const delayMs = isHomepagePath(pathname) ? 2600 : 1600;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (window.__anthHomepagePopupActive || alreadyShownInSession()) return;
        if (!isDismissedRecently(activeOffer.slug, freq)) {
          try { window.sessionStorage.setItem(PROMO_MODAL_SHOWN_SESSION_KEY, `campaign:${activeOffer.slug}`); } catch { /* ignore */ }
          setOpen(true);
        }
      }, delayMs);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });

    return () => {
      window.removeEventListener('load', schedule);
      window.clearTimeout(timer);
    };
  }, [loading, activeOffer, pathname, annPopupActive]);

  // Coordinate visibility with CookieConsent so floating bars never stack behind an open modal.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      window.dispatchEvent(new CustomEvent(PROMO_MODAL_VISIBILITY_EVENT, { detail: { open, source: 'campaign' } }));
    } catch { /* ignore */ }
    return () => {
      if (open) {
        try {
          window.dispatchEvent(new CustomEvent(PROMO_MODAL_VISIBILITY_EVENT, { detail: { open: false, source: 'campaign' } }));
        } catch { /* ignore */ }
      }
    };
  }, [open]);

  if (!activeOffer) return null;

  const dismiss = () => {
    writeDismissedSlug(activeOffer.slug, activeOffer.frequency || 'once_per_day');
    setOpen(false);
  };

  const handleRedeem = () => {
    writeDismissedSlug(activeOffer.slug, activeOffer.frequency || 'once_per_day');
    setOpen(false);
    const targetPath = resolveCampaignTarget({
      slug: activeOffer.rawSlug,
      treks: activeOffer.treks,
      couponCode: activeOffer.couponCode,
      ctaUrl: activeOffer.ctaUrl,
    });

    if (!user || user.is_anonymous) {
      savePendingRedeem({
        slug: activeOffer.rawSlug,
        couponCode: activeOffer.couponCode,
        targetPath,
      });
      openCustomerAuthModal({ returnTo: targetPath });
      return;
    }

    navigate(targetPath);
  };

  const expiryText = formatOfferDate(activeOffer.endsAt);

  return (
    <AnimatePresence>
      {open && (
        <Modal
          onClose={dismiss}
          labelledBy="cp-popup-title"
          describedBy="cp-popup-desc"
          size="md"
          preset="sheet"
          closeLabel="Dismiss campaign offer"
        >
          <div className="bg-white text-charcoal overflow-hidden rounded-t-[20px] sm:rounded-[18px]">
            {activeOffer.imageUrl && (
              <div className="relative h-44 sm:h-52 w-full bg-forest-900 overflow-hidden">
                <DriveImage
                  src={activeOffer.imageUrl}
                  alt={activeOffer.title}
                  width={800}
                  sizes="(max-width: 640px) 260px, 448px"
                  loading="eager"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-3 left-4 right-14">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.12em] text-forest-900 shadow-sm">
                    <Tag size={12} aria-hidden />
                    {activeOffer.subtitle}
                  </span>
                </div>
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-4">
              <div>
                {!activeOffer.imageUrl && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600 mb-1">
                    <Tag size={12} aria-hidden />
                    {activeOffer.subtitle}
                  </div>
                )}
                <h2 id="cp-popup-title" className="text-[20px] sm:text-[22px] font-extrabold text-forest-900 leading-tight">
                  {activeOffer.title}
                </h2>
                {activeOffer.description && (
                  <p id="cp-popup-desc" className="text-[13.5px] text-muted mt-1.5 leading-relaxed">
                    {activeOffer.description}
                  </p>
                )}
              </div>

              {(activeOffer.couponCode || activeOffer.offerPriceInr != null || expiryText) && (
                <div className="rounded-card border border-line bg-mist-50 p-3.5 space-y-2">
                  {activeOffer.couponCode && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                        <Tag size={13} aria-hidden /> Promotional Code
                      </span>
                      <span className="px-2.5 py-1 rounded-field bg-white border border-forest-900/20 font-mono text-[13px] font-extrabold tracking-wider text-forest-900">
                        {activeOffer.couponCode}
                      </span>
                    </div>
                  )}

                  {activeOffer.offerPriceInr != null && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <span className="text-muted">Offer rate (after coupon validation)</span>
                      <span className="font-extrabold text-forest-900 tabular-nums">
                        ₹{activeOffer.offerPriceInr.toLocaleString('en-IN')}
                        {activeOffer.regularPriceInr != null && activeOffer.regularPriceInr > activeOffer.offerPriceInr && (
                          <span className="ml-2 text-[12px] font-normal text-muted line-through">
                            ₹{activeOffer.regularPriceInr.toLocaleString('en-IN')}
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                    {activeOffer.eligibleCount > 0 && (
                      <span>Eligible treks: <strong className="text-charcoal">{activeOffer.eligibleCount}</strong></span>
                    )}
                    {expiryText && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={12} aria-hidden /> Valid through {expiryText}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleRedeem}
                  className="btn btn-primary h-11 sm:flex-1 inline-flex items-center justify-center gap-2 font-bold"
                >
                  <TicketCheck size={16} aria-hidden />
                  <span>{activeOffer.ctaLabel}</span>
                  <ArrowRight size={15} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  className="h-11 px-4 rounded-field border border-line-field bg-white text-[13px] font-semibold text-charcoal hover:bg-mist-50"
                >
                  Maybe Later
                </button>
              </div>

              <p className="text-[11px] text-muted leading-snug">
                {activeOffer.termsText ? `${activeOffer.termsText} ` : ''}
                Coupons are validated on the server only when explicitly applied in your booking enquiry and are never consumed merely by viewing this offer.{' '}
                <Link to="/terms-and-conditions" onClick={dismiss} className="underline hover:text-forest-900">
                  Terms &amp; Eligibility
                </Link>
                .
              </p>
            </div>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}
