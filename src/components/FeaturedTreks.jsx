import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useIsPresent } from 'framer-motion';
import { X, MapPin, Clock, Mountain, TrendingUp, Calendar, Check, ArrowRight, Sun, Navigation, Tag } from 'lucide-react';
import { TREK_PRICES, useLiveTreks, formatINR } from '../lib/treks.js';
import { computeDisplayPricing, formatPaise } from '../lib/pricing.js';
import { openBooking } from './BookingModal.jsx';
import { toDriveImageURL } from '../lib/drive.js';
import { optimizedSrc, screenPhotoWidth } from '../lib/media.js';
import DriveImage from './DriveImage.jsx';
import TrekSlideshow from './TrekSlideshow.jsx';
import TrekGuidelines from './TrekGuidelines.jsx';
import NearbyExplore from './NearbyExplore.jsx';
import TrekReviews from './reviews/TrekReviews.jsx';
import GroupPicturesGallery from './GroupPicturesGallery.jsx';
import { useTripExtras, describeTripExtra } from '../lib/tripExtras.js';

import { TREKS as treks } from '../data/trekCatalog.js';
import { useContactChannels } from '../lib/cms.js';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../design/scrollLock.js';

const smoothScrollTo = (target, offset = -80) => {
  if (!target) return;
  if (window.__lenis?.scrollTo) {
    window.__lenis.scrollTo(target, { offset, duration: 1.2, easing: (t) => 1 - Math.pow(1 - t, 3) });
  } else {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
};



// Priority treks — shown first everywhere (featured grid + View More list).
const PRIORITY_IDS = ['kudremukh', 'netravati', 'bandaje', 'kurinjal', 'gangadikal', 'kodachadri'];
const FEATURED_IDS = PRIORITY_IDS;

const priorityRank = (id) => {
  const i = PRIORITY_IDS.indexOf(id);
  return i === -1 ? PRIORITY_IDS.length : i;
};

export default function FeaturedTreks() {
  const [active, setActive] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const { treks: liveTreks } = useLiveTreks(treks);

  const merged = liveTreks
    .map((t) => ({
      ...t,
      price: t.price ?? TREK_PRICES[t.id] ?? null
    }))
    .sort((a, b) => priorityRank(a.id) - priorityRank(b.id));

  const featured = FEATURED_IDS
    .map((id) => merged.find((t) => t.id === id))
    .filter(Boolean);

  const handleOpen = (trek, cardEl) => {
    smoothScrollTo(cardEl, -120);
    window.setTimeout(() => setActive(trek), 380);
  };

  const handleClose = () => setActive(null);

  const openFromList = (trek) => {
    setShowAll(false);
    window.setTimeout(() => setActive(trek), 250);
  };

  return (
    <section id="treks" className="bg-cream text-ink py-24 lg:py-32">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.9, ease: [0.7, 0, 0.2, 1] }}
          className="mb-14 lg:mb-20 text-center"
        >
          <span className="eyebrow text-muted tracking-[0.3em]">— Featured Treks —</span>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {featured.map((t, i) => (
            <TrekCard key={t.id} trek={t} index={i} onOpen={handleOpen} />
          ))}
        </div>

        <div className="mt-14 lg:mt-20 flex justify-center">
          <button type="button" onClick={() => setShowAll(true)} className="btn-pill border-ink text-ink">
            View More Trips <span className="arrow">→</span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {active && <TrekModal trek={active} onClose={handleClose} />}
        {showAll && <AllTreksModal treks={merged} onClose={() => setShowAll(false)} onSelect={openFromList} />}
      </AnimatePresence>
    </section>
  );
}

const TREK_FILTERS = [
  { id: 'all',       label: 'All',         match: () => true },
  { id: 'easy',      label: 'Easy',        match: (t) => /easy/i.test(t.difficulty || '') },
  { id: 'moderate',  label: 'Moderate',    match: (t) => /moderate/i.test(t.difficulty || '') && !/hard|tough|diffi/i.test(t.difficulty || '') },
  { id: 'tough',     label: 'Tough',       match: (t) => /tough|hard|diffi/i.test(t.difficulty || '') },
  { id: 'sunrise',   label: 'Sunrise',     match: (t) => /sunrise|night/i.test(`${t.name} ${t.tag || ''}`) },
  { id: 'waterfall', label: 'Waterfalls',  match: (t) => /falls|waterfall|cascade/i.test(`${t.name} ${t.tag || ''}`) },
  { id: 'beach',     label: 'Beach',       match: (t) => /beach|coast|gokarna/i.test(`${t.name} ${t.tag || ''}`) },
  { id: 'multi',     label: 'Multi-Day',   match: (t) => /3 Days|4 Days|5 Days|6 Days|7 Days|10 Days|expedition/i.test(`${t.duration || ''} ${t.name}`) }
];

function AllTreksModal({ treks, onClose, onSelect }) {
  const [filter, setFilter] = useState('all');
  const panelRef = useRef(null);
  const closeBtnRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const activeFilter = TREK_FILTERS.find((f) => f.id === filter) || TREK_FILTERS[0];
  const filtered = treks.filter(activeFilter.match);

  useEffect(() => {
    const prev = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef,
      dismissible: true,
      trapTab: true,
      onEscape: () => onCloseRef.current?.()
    });
    requestAnimationFrame(() => closeBtnRef.current?.focus?.());
    return () => {
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(prev, panelRef.current);
    };
  }, []);

  return (
    <motion.div
      ref={panelRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="fixed inset-0 z-[110] flex flex-col bg-base/95 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label="All trips"
    >
      <header className="sticky top-0 z-10 px-6 lg:px-10 py-5 bg-base/70 backdrop-blur border-b border-cream/10">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="eyebrow text-ember">All Expeditions</div>
            <div className="serif text-2xl text-cream mt-1">{filtered.length} of {treks.length} trails</div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close all trips"
            className="h-11 w-11 rounded-full bg-cream/10 text-cream hover:bg-ember grid place-items-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cream"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {TREK_FILTERS.map((f) => {
            const isActive = filter === f.id;
            const count = treks.filter(f.match).length;
            if (count === 0 && f.id !== 'all') return null;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-300 border ${
                  isActive
                    ? 'bg-ember text-cream border-ember shadow-[0_0_20px_rgba(210,119,46,0.4)]'
                    : 'bg-cream/[0.05] text-cream/75 border-cream/15 hover:border-cream/40 hover:bg-cream/10'
                }`}
              >
                <span>{f.label}</span>
                <span className={`text-[10px] tracking-widest ${isActive ? 'text-cream/75' : 'text-cream/40'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div
        data-lenis-prevent
        className="flex-1 overflow-y-auto modal-scroll modal-scroll-dark px-6 lg:px-10 py-10"
      >
        {filtered.length === 0 ? (
          <div className="max-w-md mx-auto text-center text-cream/55 py-20">
            <div className="serif text-2xl text-cream mb-2">Nothing matches</div>
            <p className="text-sm">Try a different filter — every trail is a click away.</p>
          </div>
        ) : (
        <div className="max-w-[1400px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 lg:gap-6">
          {filtered.map((t, i) => (
            <motion.button
              key={t.id}
              type="button"
              onClick={() => onSelect(t)}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.7, 0, 0.2, 1], delay: (i % 4) * 0.04 + 0.05 }}
              whileHover={{ y: -4 }}
              className="group text-left rounded-2xl overflow-hidden bg-cream/[0.04] border border-cream/10 hover:border-ember/40 transition-colors duration-500 focus:outline-none"
            >
              <div className="image-hover relative aspect-[5/4] overflow-hidden">
                <DriveImage src={t.image} alt={t.name} className="absolute inset-0 w-full h-full object-cover" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" />
                <div className="absolute inset-0 bg-gradient-to-t from-base/90 to-transparent" />
                <div className="absolute top-3 left-3 flex gap-1.5">
                  <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-[0.15em] bg-cream/15 text-cream/90 backdrop-blur">
                    {t.duration}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-[0.15em] bg-cream/15 text-cream/90 backdrop-blur">
                    {t.difficulty}
                  </span>
                </div>
                {t.price != null && (
                  t.offerPrice != null && t.offerPrice < t.price ? (
                    <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-ember text-cream text-[11px] font-medium shadow-[0_0_18px_rgba(210,119,46,0.55)]">
                      <span>{formatINR(t.offerPrice)}</span>
                      <span className="line-through text-cream/60 text-[10px]">{formatINR(t.price)}</span>
                    </div>
                  ) : (
                    <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-ember text-cream text-[11px] font-medium">
                      {formatINR(t.price)}
                    </div>
                  )
                )}
                <div className="absolute bottom-3 left-3 right-3">
                  <div className="serif text-lg text-cream leading-tight">{t.name}</div>
                  <div className="eyebrow text-cream/70 mt-1">{t.region}</div>
                </div>
              </div>
            </motion.button>
          ))}
        </div>
        )}
      </div>
    </motion.div>
  );
}

function TrekCard({ trek, index, onOpen }) {
  const ref = useRef(null);
  return (
    <motion.article
      ref={ref}
      initial={{ opacity: 0, y: 60 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.8, ease: [0.7, 0, 0.2, 1], delay: (index % 3) * 0.08 }}
      whileHover={{ y: -6 }}
      className="group relative flex flex-col rounded-2xl bg-white/60 backdrop-blur border border-ink/5 overflow-hidden shadow-[0_1px_0_rgba(0,0,0,0.04)] hover:shadow-[0_30px_60px_-20px_rgba(20,25,26,0.25)] transition-shadow duration-500"
    >
      <div className="image-hover relative aspect-[5/4] overflow-hidden">
        <DriveImage src={trek.image} alt={trek.name} className="absolute inset-0 w-full h-full object-cover" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
        <div className="absolute top-4 left-4 flex flex-col items-start gap-2">
          {trek.badge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ember text-cream px-3 py-1 text-[11px] font-semibold uppercase tracking-wider shadow-lg shadow-ember/30 -rotate-1">
              ★ {trek.badge}
            </span>
          )}
          <div className="flex gap-2">
            <Pill>{trek.duration}</Pill>
            <Pill>{trek.difficulty}</Pill>
          </div>
        </div>
        <div className="absolute top-4 right-4">
          <Pill tone="ember">{trek.bestSeason}</Pill>
        </div>
        <div className="absolute bottom-4 left-4 right-4 text-cream">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="eyebrow text-cream/80 flex items-center gap-2">
                <MapPin size={12} /> {trek.region}
              </div>
              <h3 className="serif text-2xl lg:text-3xl tracking-tight mt-1 font-medium leading-tight">{trek.name}</h3>
            </div>
            {trek.price != null && (
              <div className="text-right shrink-0">
                <div className="eyebrow text-cream/70">From</div>
                {trek.offerPrice != null && trek.offerPrice < trek.price ? (
                  <>
                    <div className="serif text-2xl text-cream font-medium leading-none mt-1">{formatINR(trek.offerPrice)}</div>
                    <div className="text-xs text-cream/55 line-through mt-1">{formatINR(trek.price)}</div>
                  </>
                ) : (
                  <div className="serif text-2xl text-cream font-medium leading-none mt-1">{formatINR(trek.price)}</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col flex-1 p-5 lg:p-6">
        <p className="text-ink/75 text-[15px] leading-relaxed">{trek.tag}</p>

        <div className="mt-5 grid grid-cols-3 gap-3 text-xs">
          <Meta icon={Clock} label="Duration" value={trek.duration} />
          <Meta icon={Mountain} label="Altitude" value={trek.altitude} />
          <Meta icon={Navigation} label="From BLR" value={trek.fromBangalore} />
        </div>

        <div className="mt-auto pt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpen(trek, ref.current)}
            className="inline-flex items-center gap-2 text-sm font-medium link-underline"
          >
            Read More <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
          </button>
          <button
            type="button"
            onClick={() => onOpen(trek, ref.current)}
            aria-label={`Review itinerary then book ${trek.name}`}
            className="inline-flex items-center gap-2 rounded-full bg-ink text-cream px-4 py-2 text-xs font-medium hover:bg-ember transition-colors"
          >
            Book →
          </button>
        </div>
      </div>

      <motion.div
        aria-hidden
        initial={{ opacity: 0 }}
        whileHover={{ opacity: 1 }}
        className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-ember/0 group-hover:ring-ember/40 transition"
      />
    </motion.article>
  );
}

function Pill({ children, tone = 'default' }) {
  const classes =
    tone === 'ember'
      ? 'bg-ember text-cream'
      : 'bg-white/90 text-ink/85';
  return (
    <span className={`${classes} px-2.5 py-1 rounded-full text-[10px] uppercase tracking-[0.15em] backdrop-blur font-medium`}>
      {children}
    </span>
  );
}

function Meta({ icon: Icon, label, value }) {
  if (value == null || String(value).trim() === '') return null;
  return (
    <div>
      <div className="flex items-center gap-1.5 text-muted">
        <Icon size={12} strokeWidth={1.6} />
        <span className="eyebrow text-[10px]">{label}</span>
      </div>
      <div className="mt-1 text-forest-900 font-medium text-[13px]">{value}</div>
    </div>
  );
}

export function TrekModal({ trek, onClose }) {
  const { phoneHref } = useContactChannels();
  const { extras } = useTripExtras(trek?.id);
  const isPresent = useIsPresent();
  const dialogRef = useRef(null);
  const scrollBodyRef = useRef(null);
  const sectionNavRef = useRef(null);
  const closeBtnRef = useRef(null);
  const closedOnceRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const [activeSection, setActiveSection] = useState('itinerary');
  onCloseRef.current = onClose;

  useEffect(() => {
    closedOnceRef.current = false;
  }, [trek?.slug, trek?.id]);

  const requestClose = () => {
    if (!isPresent || closedOnceRef.current) return;
    closedOnceRef.current = true;
    onCloseRef.current?.();
  };

  const jumpToSection = (sectionId) => {
    setActiveSection(sectionId);
    const scroller = scrollBodyRef.current;
    const target = dialogRef.current?.querySelector(`#trek-sec-${sectionId}`);
    if (!scroller || !target) return;
    const navOffset = (sectionNavRef.current?.offsetHeight || 56) + 16;
    const scrollerRect = scroller.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const top = Math.max(0, scroller.scrollTop + (targetRect.top - scrollerRect.top) - navOffset);
    scroller.scrollTo({ top, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!isPresent) return undefined;
    const prevFocused = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef: dialogRef,
      dismissible: true,
      trapTab: true,
      onEscape: () => requestClose()
    });
    closeBtnRef.current?.focus();

    return () => {
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(prevFocused, dialogRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: isPresent ? 0.35 : 0.2 }}
      className={`fixed inset-0 z-[100] flex items-stretch justify-center ${isPresent ? '' : 'pointer-events-none'}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${trek.name} itinerary`}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-forest-950/60"
        onClick={(e) => {
          e.stopPropagation();
          requestClose();
        }}
      />

      <motion.div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0, scale: 0.98 }}
        transition={{ duration: isPresent ? 0.45 : 0.2, ease: [0.7, 0, 0.2, 1] }}
        className="relative z-10 w-full lg:my-10 lg:mx-6 lg:max-w-5xl bg-white text-charcoal rounded-none lg:rounded-panel overflow-hidden flex flex-col max-h-[100vh] lg:max-h-[90vh]"
      >
        <div className="relative h-56 sm:h-72 lg:h-80 overflow-hidden group/slideshow">
          {(() => {
            const heroImages = Array.isArray(trek.gallery) && trek.gallery.filter(Boolean).length > 0
              ? trek.gallery.filter(Boolean)
              : [trek.image].filter(Boolean);
            return heroImages.length > 1 ? (
              <TrekSlideshow images={heroImages} />
            ) : (
              <motion.img
                initial={{ scale: 1.15 }}
                animate={{ scale: 1 }}
                transition={{ duration: 1.4, ease: [0.7, 0, 0.2, 1] }}
                src={optimizedSrc(toDriveImageURL(trek.image, screenPhotoWidth()), screenPhotoWidth())}
                alt={trek.name}
                referrerPolicy="no-referrer"
                onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/images/ridge-peak.jpg'; }}
                className="absolute inset-0 w-full h-full object-cover"
              />
            );
          })()}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-black/30 pointer-events-none" />

          <button
            ref={closeBtnRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              requestClose();
            }}
            aria-label="Close itinerary"
            className="pointer-events-auto absolute top-4 right-4 z-20 h-10 w-10 cursor-pointer rounded-full bg-white/90 text-charcoal hover:bg-forest-900 hover:text-white transition-colors grid place-items-center outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <X size={18} className="pointer-events-none" aria-hidden />
          </button>

          <div className="pointer-events-none absolute bottom-5 left-5 right-5 z-10 text-white">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.6 }}
              className="eyebrow text-white/85 flex items-center gap-2"
            >
              <MapPin size={12} /> {trek.region}
            </motion.div>
            <motion.h3
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.7 }}
              className="serif text-3xl sm:text-4xl lg:text-5xl tracking-tight font-medium mt-1 leading-tight"
            >
              {trek.name}
            </motion.h3>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="mt-2 text-white/90 max-w-xl"
            >
              {trek.tag}
            </motion.p>
          </div>
        </div>

        <div
          ref={scrollBodyRef}
          data-lenis-prevent
          onScroll={() => {
            const scroller = scrollBodyRef.current;
            if (!scroller) return;
            const navOffset = (sectionNavRef.current?.offsetHeight || 56) + 28;
            const scrollerTop = scroller.getBoundingClientRect().top;
            const ids = ['price', 'itinerary', 'carry', 'requirements', 'dos-donts'];
            let current = activeSection;
            let bestDist = Infinity;
            for (const id of ids) {
              const el = dialogRef.current?.querySelector(`#trek-sec-${id}`);
              if (!el) continue;
              const delta = el.getBoundingClientRect().top - scrollerTop - navOffset;
              if (delta <= 40 && Math.abs(delta) < bestDist) {
                bestDist = Math.abs(delta);
                current = id;
              }
            }
            if (current !== activeSection) setActiveSection(current);
          }}
          className="flex-1 overflow-y-auto modal-scroll px-5 sm:px-8 lg:px-10 pb-8 lg:pb-10"
        >
          {/* Sticky Liquid Glass Trek Section Navigation right under Overview hero */}
          <nav
            ref={sectionNavRef}
            aria-label="Trek sections"
            data-testid="trek-overview-nav"
            className="sticky top-0 z-20 -mx-5 sm:-mx-8 lg:-mx-10 mb-8 px-5 sm:px-8 lg:px-10 py-3 glass-header border-b border-line"
          >
            <ul className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none">
              {[
                { id: 'itinerary', label: 'Itinerary' },
                { id: 'price', label: 'Price' },
                { id: 'requirements', label: 'Requirements' },
                { id: 'carry', label: 'Things to Carry' },
                { id: 'dos-donts', label: "Do's and Don'ts" }
              ].map((tab) => {
                const isActive = activeSection === tab.id;
                return (
                  <li key={tab.id} className="shrink-0">
                    <a
                      href={`#trek-sec-${tab.id}`}
                      aria-current={isActive ? 'location' : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        jumpToSection(tab.id);
                      }}
                      className={`inline-flex items-center rounded-full px-3.5 py-2 text-[12.5px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                        isActive
                          ? 'bg-forest-900 text-white shadow-sm'
                          : 'bg-white/85 text-forest-900 border border-line hover:bg-surface-green'
                      }`}
                    >
                      {tab.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          {(() => {
            const storyList = Array.isArray(trek.story)
              ? trek.story.filter(Boolean)
              : typeof trek.story === 'string' && trek.story.trim()
                ? [trek.story.trim()]
                : [];
            if (!storyList.length) return null;
            return (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.7, ease: [0.7, 0, 0.2, 1] }}
                className="mb-10 max-w-2xl space-y-5"
              >
                {storyList.map((para, i) => (
                  <motion.p
                    key={i}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35 + i * 0.15, duration: 0.7 }}
                    className={`serif leading-relaxed tracking-tight ${
                      i === 0
                        ? 'text-2xl lg:text-[1.65rem] text-charcoal font-medium'
                        : 'text-lg lg:text-[1.15rem] text-muted'
                    }`}
                  >
                    {para}
                  </motion.p>
                ))}
                <div className="h-px w-12 bg-mountain-600 mt-8" />
              </motion.div>
            );
          })()}

          <div id="trek-sec-price" className="scroll-mt-20">
          {(() => {
            const p = trek.pricing || computeDisplayPricing({ priceInr: trek.price, offerPriceInr: trek.offerPrice, pricingTier: trek.pricingTier, trekRow: trek });
            const fmtP = (paise) => (p.currency && p.currency !== 'INR' ? `${p.currency} ${Math.round(paise / 100).toLocaleString('en-IN')}` : formatPaise(paise));
            if (p.availabilityStatus === 'closed') {
              return (
                <div className="mb-8 p-5 rounded-card bg-mist-50 border border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="eyebrow text-charcoal">Availability</div>
                    <div className="serif text-2xl mt-1 text-charcoal">Bookings Currently Closed</div>
                  </div>
                  <p className="text-xs text-muted max-w-xs">This route is currently closed for bookings. Contact our team for upcoming seasonal reopening dates.</p>
                </div>
              );
            }
            if (p.availabilityStatus === 'coming_soon' && !p.hasPrice) {
              return (
                <div className="mb-8 p-5 rounded-card bg-surface-green border border-mountain-600/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="eyebrow text-mountain-600">Upcoming Launch</div>
                    <div className="serif text-2xl mt-1 text-forest-900">Coming Soon · Pricing TBA</div>
                  </div>
                  <p className="text-xs text-muted max-w-xs">Pricing and departure batches are being finalised. Call our trek leads to register early interest.</p>
                </div>
              );
            }
            if (!p.hasPrice) {
              return (
                <div className="mb-8 p-5 rounded-card bg-surface-green border border-mountain-600/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="eyebrow text-mountain-600">Pricing</div>
                    <div className="serif text-2xl mt-1 text-forest-900">Price on Request</div>
                  </div>
                  <p className="text-xs text-muted max-w-xs">Custom batch tariff shared by our coordinators on enquiry.</p>
                </div>
              );
            }
            return (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, duration: 0.6 }}
                className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 p-5 rounded-card bg-surface-green border border-mountain-600/20"
              >
                <div className="flex items-center gap-3">
                  <Tag size={18} className="text-mountain-600" />
                  <div>
                    <div className="eyebrow text-mountain-600">
                      {p.availabilityStatus === 'coming_soon' ? 'Expected Starting Price (Coming Soon)' : 'Listed Trip Price'}
                    </div>
                    {p.hasDiscount ? (
                      <div className="mt-1 leading-none flex items-baseline gap-3 flex-wrap">
                        <span className="serif text-3xl lg:text-4xl text-mountain-600">{fmtP(p.sellingPaise)}</span>
                        <span className="serif text-xl text-muted line-through">{fmtP(p.originalPaise)}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-widest bg-forest-900 text-white font-sans animate-pulse">
                          Save {p.discountPercent}%
                        </span>
                        <span className="text-muted text-base font-sans">/ {p.priceUnit === 'per_group' ? 'group' : 'person'}</span>
                      </div>
                    ) : (
                      <div className="serif text-3xl lg:text-4xl mt-1 leading-none">{fmtP(p.sellingPaise)} <span className="text-muted text-base font-sans">/ {p.priceUnit === 'per_group' ? 'group' : 'person'}</span></div>
                    )}
                  </div>
                </div>
                <div className="text-xs text-muted max-w-xs">
                  {p.additionalChargesPaise > 0 && (
                    <span className="block font-semibold text-forest-900">Additional charges: {fmtP(p.additionalChargesPaise)}. </span>
                  )}
                  See the itinerary and highlights below for pickup, stay, meals, and permit scope on this trip.
                </div>
              </motion.div>
            );
          })()}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 lg:gap-6 pb-8 border-b border-line">
            <Stat icon={Clock} label="Duration" value={trek.duration} />
            <Stat icon={TrendingUp} label="Difficulty" value={trek.difficulty} />
            <Stat icon={Mountain} label="Altitude" value={trek.altitude} />
            <Stat icon={MapPin} label="Trail" value={trek.distance} />
            <Stat icon={Sun} label="Best Season" value={trek.bestSeason} />
            <Stat icon={Navigation} label="From BLR" value={trek.fromBangalore} />
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <span className="eyebrow text-muted">Trek Highlights</span>
              {Array.isArray(trek.highlights) && trek.highlights.length > 0 ? (
                <ul className="mt-5 space-y-3.5">
                  {trek.highlights.map((h, i) => (
                    <motion.li
                      key={`${h}-${i}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.45 + i * 0.08, duration: 0.5 }}
                      className="flex gap-3 text-[15px]"
                    >
                      <span className="mt-1 h-5 w-5 rounded-full bg-surface-green text-mountain-600 grid place-items-center flex-shrink-0">
                        <Check size={12} strokeWidth={2.4} />
                      </span>
                      <span className="text-charcoal">{h}</span>
                    </motion.li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-muted leading-relaxed">
                  Verified trail highlights for this expedition are shared by our coordinators upon enquiry.
                </p>
              )}

              <div className="mt-10 p-5 rounded-card bg-mist-50 border border-line space-y-3">
                <div className="eyebrow text-muted">Trip Scope</div>
                <p className="text-sm text-charcoal leading-relaxed">
                  Exact inclusions (pickup points, stay type, meals, and permit requirements) vary by departure and are confirmed by our coordinators before booking.
                </p>
                {Array.isArray(trek.campaignCelebrationNotes) && trek.campaignCelebrationNotes.length > 0 && (
                  <div className="rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                    <div className="font-bold uppercase tracking-wider text-[10.5px]">New Year 2027 Campaign Note</div>
                    {trek.campaignCelebrationNotes.map((n) => <p key={n}>{n}</p>)}
                  </div>
                )}
                {/* reviewPendingItems is an internal checklist: unverified stops are never named to visitors. */}
                {Array.isArray(trek.reviewPendingItems) && trek.reviewPendingItems.length > 0 && (
                  <div className="rounded-lg border border-sky-300/70 bg-sky-50 p-3 text-xs text-sky-950 space-y-1">
                    <div className="font-bold uppercase tracking-wider text-[10.5px]">Details being confirmed</div>
                    <p>
                      Some details of this trip are still being confirmed by our team. Only what is listed here is part of
                      the trip, and bookings open once everything is confirmed.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div id="trek-sec-itinerary" className="lg:col-span-7 scroll-mt-20">
              <span className="eyebrow text-muted flex items-center gap-2">
                <Calendar size={12} /> Itinerary
              </span>
              {Array.isArray(trek.itinerary) && trek.itinerary.length > 0 ? (
                <ol className="mt-6 relative">
                  <span className="absolute left-[7px] top-2 bottom-2 w-px bg-surface-stone" aria-hidden />
                  {trek.itinerary.map((d, i) => (
                    <motion.li
                      key={d?.day || `day-${i}`}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.5 + i * 0.12, duration: 0.6, ease: [0.7, 0, 0.2, 1] }}
                      className="relative pl-8 pb-8 last:pb-0"
                    >
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.55 + i * 0.12, duration: 0.4 }}
                        className="absolute left-0 top-1 h-4 w-4 rounded-full bg-mountain-600 ring-4 ring-white"
                      />
                      <div className="eyebrow text-mountain-600">{d?.day || `Day ${i + 1}`}</div>
                      <div className="serif text-2xl mt-1 tracking-tight font-medium">{d?.title || ''}</div>
                      {d?.description && <p className="mt-2 text-[14px] text-muted leading-relaxed">{d.description}</p>}
                      {(d?.travelDistance || d?.estimatedDuration || d?.elevationInfo || d?.meals || d?.accommodation) && (
                        <div className="mt-2.5 flex flex-wrap gap-2 text-[11.5px] font-semibold text-forest-900">
                          {d.startLocation && d.endLocation && <span className="rounded-full bg-surface-green px-2.5 py-0.5">{d.startLocation} → {d.endLocation}</span>}
                          {d.travelDistance && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">{d.travelDistance}</span>}
                          {d.estimatedDuration && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">{d.estimatedDuration}</span>}
                          {d.elevationInfo && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">{d.elevationInfo}</span>}
                          {d.meals && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">Meals: {d.meals}</span>}
                          {d.accommodation && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">Stay: {d.accommodation}</span>}
                        </div>
                      )}
                      {Array.isArray(d?.items) && d.items.length > 0 && (
                        <ul className="mt-3 space-y-1.5 text-[14.5px] text-charcoal leading-relaxed">
                          {d.items.map((it, itemIdx) => (
                            <li key={`${it}-${itemIdx}`} className="flex gap-2.5">
                              <span className="mt-2 h-1 w-1 rounded-full bg-forest-950/45 flex-shrink-0" />
                              <span>{it}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </motion.li>
                  ))}
                </ol>
              ) : (
                <div className="mt-5 rounded-card border border-line bg-mist-50 p-4 text-sm text-muted leading-relaxed">
                  Day-wise itinerary for this expedition is shared by our planners on enquiry so batch timings match your travel window.
                </div>
              )}
            </div>
          </div>

          {Array.isArray(trek.gallery) && trek.gallery.filter(Boolean).length > 1 && (
            <TrekGalleryStrip images={trek.gallery.filter(Boolean)} />
          )}
          {(trek.inclusions || trek.included) && <IncludedRow items={trek.inclusions || trek.included} />}
          {extras?.length > 0 && (
            <section className="mt-10 pt-8 border-t border-line" aria-label="Optional extras and add-ons">
              <span className="eyebrow text-muted">Optional Extras &amp; Add-ons</span>
              <ul className="mt-4 grid sm:grid-cols-2 gap-3">
                {extras.map((ex) => (
                  <li key={ex.id || ex.title} className="glass-card rounded-card px-4 py-3 text-[13.5px]">
                    <div className="font-bold text-forest-900">{ex.title}</div>
                    {ex.description && <p className="text-[12.5px] text-muted mt-0.5">{ex.description}</p>}
                    <div className="mt-1 text-[12px] font-semibold text-mountain-700">{describeTripExtra(ex)}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {trek.exclusions?.length > 0 && <KnowBefore title="What's Excluded" items={trek.exclusions} />}
          {trek.pickupPoints && <PickupPoints points={trek.pickupPoints} />}
          <div id="trek-sec-carry" className="scroll-mt-20">
            {trek.thingsToCarry && <ThingsToCarry items={trek.thingsToCarry} />}
          </div>
          <div id="trek-sec-requirements" className="scroll-mt-20">
            {(trek.importantInfo || trek.knowBeforeYouGo) ? (
              <KnowBefore title="Requirements & Know Before You Go" items={trek.importantInfo || trek.knowBeforeYouGo} />
            ) : (
              <section className="mt-12 pt-10 border-t border-line">
                <span className="eyebrow text-muted">Requirements</span>
                <p className="mt-3 text-[14.5px] text-charcoal leading-relaxed">
                  Carry a valid original Government photo ID, sturdy broken-in trekking shoes, 2–3L water, and a reusable lunchbox where forest plastic restrictions apply. Difficulty grade: <strong>{trek.difficulty}</strong>.
                </p>
              </section>
            )}
          </div>
          {trek.faqs && <FaqList faqs={trek.faqs} />}
          {trek.policies && <Policies data={trek.policies} />}

          <TrekReviews trekId={trek.id} trekName={trek.name} />
          <GroupPicturesGallery trekId={trek.id} trekNames={{ [trek.id]: trek.name }} title={`Group pictures · ${trek.name}`} />
          {/* Trip-specific opt-out (catalogue flag); every other trip keeps Explore Nearby. */}
          {trek.hideExploreNearby !== true && <NearbyExplore trekId={trek.id} trek={trek} />}
          <div id="trek-sec-dos-donts" className="scroll-mt-20">
            <TrekGuidelines trekId={trek.id} trekName={trek.name} />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7, duration: 0.6 }}
            className="mt-12 pt-8 border-t border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          >
            <div>
              <div className="eyebrow-brand">Ready when you are</div>
              <div className="serif text-2xl mt-1 text-forest-900">Reserve your slot</div>
            </div>
            <div className="flex flex-wrap gap-3">
              {(() => {
                const p = trek.pricing || computeDisplayPricing({ priceInr: trek.price, offerPriceInr: trek.offerPrice, pricingTier: trek.pricingTier, trekRow: trek });
                const bookingOpen = p.bookingAllowed !== false && trek.isOpen !== false;
                const ctaText = p.availabilityStatus === 'closed'
                  ? 'Bookings Closed'
                  : p.availabilityStatus === 'coming_soon'
                    ? 'Opening Soon'
                    : 'Book Now';
                return bookingOpen ? (
                  <button
                    type="button"
                    onClick={() => openBooking({
                      id: trek.id,
                      slug: trek.slug || trek.id,
                      name: trek.name,
                      priceInr: (trek.offerPrice != null && trek.offerPrice < trek.price) ? trek.offerPrice : trek.price,
                      originalPriceInr: trek.price,
                      supportsTransportVariants: Boolean(trek.supportsTransportVariants),
                      prefilledCoupon: trek.campaignCode || '',
                      availabilityStatus: p.availabilityStatus,
                      bookingAllowed: true
                    })}
                    className="btn btn-primary btn-lg"
                  >
                    Book Now <span className="arrow">→</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="btn btn-secondary btn-lg opacity-60 cursor-not-allowed"
                    title={ctaText}
                  >
                    {ctaText}
                  </button>
                );
              })()}
              <a
                href={phoneHref || "/contact"}
                className="btn btn-secondary btn-lg"
              >
                Call Team
              </a>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Stat({ icon: Icon, label, value }) {
  if (value == null || String(value).trim() === '') return null;
  return (
    <div>
      <div className="flex items-center gap-2 text-muted">
        <Icon size={14} strokeWidth={1.6} />
        <span className="eyebrow">{label}</span>
      </div>
      <div className="mt-2 serif text-lg lg:text-xl text-charcoal leading-tight">{value}</div>
    </div>
  );
}

function TrekGalleryStrip({ images }) {
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted">From the Trail</span>
      <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {images.slice(0, 5).map((src, i) => (
          <motion.figure
            key={src + i}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i, duration: 0.6, ease: [0.7, 0, 0.2, 1] }}
            className="image-hover relative overflow-hidden rounded-xl aspect-[4/5] bg-mist-50"
          >
            <DriveImage
              src={src}
              alt=""
              width={800}
              sizes="(max-width: 640px) 50vw, 20vw"
              className="absolute inset-0 w-full h-full object-cover"
            />
          </motion.figure>
        ))}
      </div>
    </section>
  );
}

function IncludedRow({ items }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return null;
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted">What's Included</span>
      <ul className="mt-5 flex flex-wrap gap-2">
        {list.map((it) => (
          <li
            key={it}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-surface-green border border-mountain-600/25 text-charcoal text-sm"
          >
            <Check size={13} strokeWidth={2.4} className="text-mountain-600" /> {it}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PickupPoints({ points }) {
  const list = Array.isArray(points) ? points.filter(Boolean) : [];
  if (!list.length) return null;
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted">Friday-Night Pickup Points</span>
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {list.map((p, idx) => (
          <div
            key={`${p?.name || 'pickup'}-${p?.time || idx}`}
            className="flex items-center gap-4 rounded-card border border-line bg-mist-50 px-4 py-3"
          >
            <div className="h-9 w-9 rounded-full bg-surface-green text-mountain-600 grid place-items-center flex-shrink-0">
              <MapPin size={15} strokeWidth={1.8} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium text-sm text-charcoal">{p?.name || ''}</div>
              <div className="text-xs text-muted">{p?.detail || ''}</div>
            </div>
            <div className="text-xs font-medium text-mountain-600 whitespace-nowrap">{p?.time || ''}</div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Final confirmed pickup time is shared on WhatsApp 4–6 hours before departure.
      </p>
    </section>
  );
}

function ThingsToCarry({ items }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!list.length) return null;
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted">Things To Carry</span>
      <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {list.map((it) => (
          <li
            key={it}
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-mist-50 border border-line text-[13.5px] text-charcoal"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-forest-900 flex-shrink-0" /> {it}
          </li>
        ))}
      </ul>
    </section>
  );
}

function KnowBefore({ items, title = 'Know Before You Go' }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : typeof items === 'string' && items.trim() ? [items.trim()] : [];
  if (!list.length) return null;
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <details className="group">
        <summary className="flex items-center justify-between cursor-pointer list-none">
          <span className="eyebrow text-muted">{title}</span>
          <span className="text-xs text-mountain-600 group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <ul className="mt-5 space-y-3">
          {list.map((it, i) => (
            <li key={i} className="flex gap-3 text-[14.5px] text-charcoal leading-relaxed">
              <span className="mt-2 h-1 w-1 rounded-full bg-forest-950/45 flex-shrink-0" />
              <span>{it}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function FaqList({ faqs }) {
  const list = Array.isArray(faqs) ? faqs.filter((f) => f && f.q) : [];
  const [openIdx, setOpenIdx] = useState(0);
  if (!list.length) return null;
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted">Frequently Asked</span>
      <div className="mt-5 space-y-3">
        {list.map((f, i) => {
          const isOpen = openIdx === i;
          return (
            <div
              key={f.q}
              className={`rounded-card border transition-colors duration-300 ${
                isOpen ? 'border-mountain-600/30 bg-surface-green' : 'border-line bg-mist-50 hover:border-line-field'
              }`}
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? -1 : i)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="serif text-lg text-charcoal leading-snug">{f.q}</span>
                <span className={`text-mountain-600 text-xl flex-shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`}>+</span>
              </button>
              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="px-5 pb-5 text-[14.5px] text-charcoal leading-relaxed"
                >
                  {f.a}
                </motion.div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Policies({ data }) {
  const confirmation = Array.isArray(data?.confirmation) ? data.confirmation : [];
  const cancellation = Array.isArray(data?.cancellation) ? data.cancellation : [];
  if (!confirmation.length && !cancellation.length) return null;
  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted">Booking Policies</span>
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        {confirmation.length > 0 && <PolicyCard title="Confirmation" items={confirmation} />}
        {cancellation.length > 0 && <PolicyCard title="Cancellation" items={cancellation} tone="ember" />}
      </div>
    </section>
  );
}

function PolicyCard({ title, items, tone }) {
  const list = Array.isArray(items) ? items : [];
  const accent = tone === 'ember' ? 'text-mountain-600' : 'text-charcoal';
  return (
    <div className="rounded-card border border-line bg-mist-50 p-5 lg:p-6">
      <h4 className={`serif text-xl mb-4 ${accent}`}>{title} Policy</h4>
      <ul className="space-y-2.5">
        {list.map((it, i) => (
          <li key={i} className="flex gap-3 text-[13.5px] text-charcoal leading-relaxed">
            <span className="mt-2 h-1 w-1 rounded-full bg-forest-950/45 flex-shrink-0" />
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
