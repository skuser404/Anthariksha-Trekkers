import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import {
  Quote,
  BadgeCheck,
  MessageSquareText,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Maximize2
} from 'lucide-react';
import { useCms } from '../lib/cms.js';
import { useCatalog, findExperience } from '../lib/catalog.js';
import { resolvePublicReviewerName } from '../lib/reviewCompliance.js';
import ImageLightbox from './ImageLightbox.jsx';
import { StarDisplay } from './reviews/StarRating.jsx';

/*
 * Only reviews returned by get_public_trek_reviews() are shown: published,
 * approved by a moderator AND with the reviewer's explicit publication
 * permission. Zero hardcoded reviews or counts.
 */
const TABS = ['All Reviews', 'Western Ghats', 'Sunrise / Night', 'Beach / Falls'];
const AUTO_SCROLL_PX_PER_SEC = 34;

function matchReviewCategory(r, tab) {
  if (tab === 'All Reviews') return true;
  if (r.category) return r.category === tab;
  const t = `${r.trekId || ''} ${r.trek || ''} ${r.body || ''}`.toLowerCase();
  if (tab === 'Sunrise / Night') return /skandagiri|kunti|sunrise|night/.test(t);
  if (tab === 'Beach / Falls') return /gokarna|dudhsagar|beach|falls|bandaje/.test(t);
  return !/skandagiri|kunti|gokarna|dudhsagar/.test(t);
}

function fmtMonth(iso) {
  if (!iso) return '';
  try {
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return '';
  }
}

function initialsOf(name) {
  const parts = String(name || 'A').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ReviewPhotoButton({ src, alt, shape = 'square', extra = 0, clone = false, onClick, className = '' }) {
  const [broken, setBroken] = useState(false);
  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';
  return (
    <button
      type="button"
      tabIndex={clone ? -1 : 0}
      onClick={onClick}
      aria-label={alt}
      className={`group/img relative overflow-hidden border border-[#E2DACB] bg-[#EFEAE0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B43] ${shapeClass} ${className}`}
    >
      {broken || !src ? (
        <span className="h-full w-full grid place-items-center text-[#7B847E]" aria-hidden>
          <ImageOff size={16} />
        </span>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover/img:scale-[1.06]"
        />
      )}
      {extra > 0 ? (
        shape === 'circle' ? (
          <span className="absolute bottom-0 right-0 rounded-full bg-[#0E241C] px-1.5 py-0.5 text-[10px] font-bold text-[#F0C75E] ring-1 ring-white shadow">
            +{extra}
          </span>
        ) : (
          <span className="absolute inset-0 grid place-items-center bg-black/55 text-xs font-bold text-white">
            +{extra}
          </span>
        )
      ) : (
        <span className="absolute inset-0 grid place-items-center bg-black/0 text-white opacity-0 transition-all duration-300 group-hover/img:bg-black/25 group-hover/img:opacity-100" aria-hidden>
          <Maximize2 size={14} />
        </span>
      )}
    </button>
  );
}

/**
 * Repeats strictly:
 *   index % 3 === 0 → 1 circular customer photograph
 *   index % 3 === 1 → square photograph
 *   index % 3 === 2 → square photograph
 * Associates every image strictly with its owning review (opens that review's lightbox).
 */
function PhotoRhythmStrip({ photos, onOpenPhoto }) {
  if (!photos.length) return null;
  return (
    <div
      data-testid="review-photo-rhythm-strip"
      className="max-w-[1400px] mx-auto px-6 lg:px-10 mb-10"
      aria-label="Approved customer trek photographs"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D4E15]">
          From Our Trekkers · Verified Gallery
        </span>
        <span className="text-[11.5px] text-muted">
          {photos.length} approved photo{photos.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="flex items-center gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
        {photos.map((item, idx) => {
          const isCircle = idx % 3 === 0;
          return (
            <div
              key={`${item.review.id}-strip-${item.photoIndex}`}
              data-testid={isCircle ? 'rhythm-photo-circle' : 'rhythm-photo-square'}
              data-rhythm-slot={isCircle ? 'circle' : 'square'}
              className={`shrink-0 ${
                isCircle
                  ? 'w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32'
                  : 'w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32'
              }`}
            >
              <ReviewPhotoButton
                src={item.src}
                alt={`Open photo from ${item.review.name}'s ${item.review.trek} review`}
                shape={isCircle ? 'circle' : 'square'}
                onClick={() => onOpenPhoto(item.review, item.photoIndex)}
                className={`h-full w-full ${
                  isCircle
                    ? 'ring-2 ring-[#C59B43]/55 ring-offset-2 ring-offset-sand-50 shadow-sm'
                    : 'shadow-sm'
                }`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReviewCard({ r, cardIndex, clone = false, onOpenPhoto }) {
  // Alternating card rhythm mirrors 1 circular spotlight → 2 square gallery photos → repeat
  const isCircleLayout = cardIndex % 2 === 0;
  const heroPhoto = r.photos[0] || null;
  const secondaryExtras = Math.max(0, r.photos.length - 1);
  const squarePhotos = r.photos.slice(0, 2);
  const squareExtras = Math.max(0, r.photos.length - 2);

  return (
    <article
      data-testid="review-card"
      data-photo-layout={isCircleLayout ? 'circle' : 'square-pair'}
      className="flex h-full flex-col rounded-3xl border border-[#E7E1D5] bg-white p-6 lg:p-7 shadow-[0_1px_2px_rgba(20,37,30,0.04),0_16px_38px_-24px_rgba(20,37,30,0.18)] hover:border-[#D4B46A]/80 hover:shadow-[0_2px_6px_rgba(20,37,30,0.05),0_20px_42px_-22px_rgba(20,37,30,0.24)] transition-all duration-300"
    >
      <figure className="flex flex-col flex-1">
        <div className="flex items-center justify-between gap-3">
          <StarDisplay value={r.rating} size={14} />
          <Quote size={19} className="text-[#B88F3B]/75 shrink-0" strokeWidth={1.5} aria-hidden />
        </div>

        {/* Repeating image composition per review card:
            Even card → 1 circular photograph spotlight (or clean monogram circle)
            Odd card  → 2 square photographs side-by-side (when available; never fabricated) */}
        {isCircleLayout && heroPhoto && (
          <div className="mt-4 flex items-center gap-3">
            <ReviewPhotoButton
              src={heroPhoto}
              alt={`Open photo 1 from ${r.trek}`}
              shape="circle"
              extra={secondaryExtras > 0 ? secondaryExtras : 0}
              clone={clone}
              onClick={() => onOpenPhoto(r, 0)}
              className="h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 ring-2 ring-[#C59B43]/45 ring-offset-2 ring-offset-white"
            />
            <div className="min-w-0 text-xs text-muted leading-snug">
              <div className="font-semibold text-forest-900 truncate">{r.trek}</div>
              <div>{r.photos.length} verified trek photo{r.photos.length === 1 ? '' : 's'}</div>
            </div>
          </div>
        )}

        {!isCircleLayout && squarePhotos.length > 0 && (
          <div className={`mt-4 grid gap-2.5 ${squarePhotos.length === 1 ? 'grid-cols-1 max-w-[140px]' : 'grid-cols-2'}`}>
            {squarePhotos.map((src, idx) => (
              <ReviewPhotoButton
                key={`${r.id}-sq-${idx}`}
                src={src}
                alt={`Open photo ${idx + 1} from ${r.trek}`}
                shape="square"
                extra={idx === 1 && squareExtras > 0 ? squareExtras : 0}
                clone={clone}
                onClick={() => onOpenPhoto(r, idx)}
                className="aspect-square w-full"
              />
            ))}
          </div>
        )}

        {r.body ? (
          <blockquote className="mt-4 text-[14.5px] leading-relaxed text-[#242D28] flex-1">
            "{r.body}"
          </blockquote>
        ) : (
          <p className="mt-4 text-sm italic text-muted flex-1">Verified rating submitted.</p>
        )}

        {r.serviceRatings.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Service category ratings">
            {r.serviceRatings.map((sr) => (
              <span
                key={sr.label}
                className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EC] border border-[#E7DCC2] px-2.5 py-0.5 text-[11px] font-medium text-[#5A4212]"
              >
                {sr.label}: {sr.value}/5
              </span>
            ))}
          </div>
        )}

        <figcaption className="mt-5 pt-4 border-t border-[#EFEAE0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden
              className="h-9 w-9 shrink-0 rounded-full bg-forest-900 text-[#F0C75E] grid place-items-center text-[11px] font-bold tracking-wider"
            >
              {initialsOf(r.name)}
            </span>
            <div className="min-w-0">
              <div className="font-semibold text-[13.5px] flex flex-wrap items-center gap-1.5 text-forest-900">
                <span className="truncate">{r.name}</span>
                {r.verified && (
                  <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-mountain-700 shrink-0">
                    <BadgeCheck size={12} aria-hidden /> Verified
                  </span>
                )}
              </div>
              <Link
                to={r.trekId ? `/experiences/${r.trekId}` : '/experiences'}
                tabIndex={clone ? -1 : undefined}
                className="eyebrow text-[#8E671F] hover:underline mt-0.5 block truncate"
              >
                {r.trek}
              </Link>
            </div>
          </div>
          <span className="text-[11.5px] text-muted shrink-0">{r.date}</span>
        </figcaption>
      </figure>
    </article>
  );
}

export default function Testimonials() {
  const { approvedReviews, hasLiveReviews, ready, reviewsError, reloadReviews } = useCms();
  const { experiences } = useCatalog();
  const prefersReduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState('All Reviews');
  const [manualPaused, setManualPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [lightbox, setLightbox] = useState(null); // { items, index }

  const trackRef = useRef(null);
  const firstGroupRef = useRef(null);
  const posRef = useRef(0);
  const resumeTimerRef = useRef(null);
  const pausedRef = useRef(false);

  const all = useMemo(
    () =>
      (approvedReviews || []).map((r) => {
        const trek = r.trek_id ? findExperience(experiences, r.trek_id) : null;
        const serviceRatings = [
          r.homestay_rating ? { label: 'Homestay', value: Number(r.homestay_rating) } : null,
          r.bus_rating ? { label: 'Bus', value: Number(r.bus_rating) } : null,
          r.jeep_rating ? { label: 'Jeep', value: Number(r.jeep_rating) } : null,
          r.trek_leader_rating ? { label: 'Leader', value: Number(r.trek_leader_rating) } : null,
          r.food_rating ? { label: 'Food', value: Number(r.food_rating) } : null
        ].filter(Boolean);
        return {
          id: r.id,
          name: resolvePublicReviewerName(r),
          trekId: r.trek_id,
          trek: trek?.title || r.trek_id || 'Anthariksha trek',
          date: fmtMonth(r.review_date || r.created_at),
          rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0))),
          body: String(r.overall_review || r.body || '').trim(),
          verified: Boolean(r.is_verified),
          category: r.category || null,
          serviceRatings,
          photos: Array.isArray(r.signed_photos) ? r.signed_photos : []
        };
      }),
    [approvedReviews, experiences]
  );

  const items = useMemo(() => all.filter((r) => matchReviewCategory(r, activeTab)), [all, activeTab]);

  // Flat approved photo gallery ordered strictly 1 circle → 2 square → repeat, bound to exact owning review.
  const rhythmPhotos = useMemo(() => {
    const out = [];
    for (const review of items) {
      review.photos.forEach((src, photoIndex) => {
        if (src) out.push({ src, review, photoIndex });
      });
    }
    return out;
  }, [items]);

  const shouldLoop = items.length >= 2 && !prefersReduced;
  const isEffectivelyPaused = manualPaused || interacting || Boolean(lightbox) || Boolean(prefersReduced);
  pausedRef.current = isEffectivelyPaused;

  const scheduleResume = useCallback((delayMs = 900) => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      setInteracting(false);
    }, delayMs);
  }, []);

  const holdInteraction = useCallback(() => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    setInteracting(true);
  }, []);

  useEffect(() => () => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
  }, []);

  useEffect(() => {
    posRef.current = 0;
    if (trackRef.current) trackRef.current.scrollLeft = 0;
  }, [activeTab, items.length]);

  useEffect(() => {
    if (!shouldLoop) return undefined;
    let rafId = 0;
    let lastTs = 0;
    const step = (ts) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.064, (ts - lastTs) / 1000);
      lastTs = ts;
      const track = trackRef.current;
      const group = firstGroupRef.current;
      if (track && group && !pausedRef.current) {
        const loopWidth = group.getBoundingClientRect().width;
        if (loopWidth > 1) {
          posRef.current += AUTO_SCROLL_PX_PER_SEC * dt;
          if (posRef.current >= loopWidth) posRef.current -= loopWidth;
          track.scrollLeft = posRef.current;
        }
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [shouldLoop]);

  const scrollStep = useCallback((dir) => {
    const track = trackRef.current;
    const group = firstGroupRef.current;
    if (!track) return;
    holdInteraction();
    const cardStep = Math.max(280, Math.min(440, track.clientWidth * 0.8));
    let next = track.scrollLeft + dir * cardStep;
    const loopWidth = group?.getBoundingClientRect().width || 0;
    if (loopWidth > 1) {
      if (next < 0) next += loopWidth;
      if (next >= loopWidth) next -= loopWidth;
    }
    posRef.current = next;
    track.scrollTo({ left: next, behavior: prefersReduced ? 'auto' : 'smooth' });
    scheduleResume(2400);
  }, [holdInteraction, scheduleResume, prefersReduced]);

  const openPhoto = useCallback((review, idx) => {
    const photoItems = review.photos.map((src, i) => ({
      src,
      alt: `Trek photo ${i + 1} from ${review.trek}`,
      caption: `${review.name} · ${review.trek} (${review.rating}/5)`,
      meta: review.date || ''
    }));
    setLightbox({ items: photoItems, index: idx });
  }, []);

  const averageRating = useMemo(() => {
    if (!all.length) return null;
    const sum = all.reduce((s, r) => s + r.rating, 0);
    return (sum / all.length).toFixed(1);
  }, [all]);

  return (
    <section
      aria-label="Traveller stories"
      data-testid="testimonials-section"
      className="bg-sand-50 text-charcoal py-section-sm lg:py-section overflow-hidden border-y border-line"
    >
      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 mb-8 lg:mb-12">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="eyebrow-brand">Stories · Traveller feedback</span>
              {ready && hasLiveReviews && (
                <span
                  data-testid="approved-reviews-count"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B46A]/60 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest-900 shadow-sm"
                >
                  {all.length} Approved Review{all.length === 1 ? '' : 's'}
                  {averageRating ? <span className="text-[#8E671F]">· {averageRating}★ avg</span> : null}
                </span>
              )}
            </div>
            <h2 className="serif mt-4 text-4xl sm:text-5xl md:text-6xl lg:text-7xl tracking-tight font-medium text-forest-900">
              What our trekkers <em className="italic text-[#8E671F]">say.</em>
            </h2>
          </div>

          <div className="max-w-sm space-y-3 text-sm text-muted leading-relaxed">
            <p>
              Genuine trekker stories reviewed by moderators before publishing — with full privacy and name-display control.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/review"
                data-testid="review-completed-trek-cta"
                className="btn btn-primary btn-sm inline-flex items-center gap-2"
              >
                Review Your Trek
              </Link>
              {shouldLoop && (
                <div className="inline-flex items-center gap-1.5" aria-label="Review carousel controls">
                  <button
                    type="button"
                    onClick={() => scrollStep(-1)}
                    aria-label="Previous reviews"
                    className="h-9 w-9 grid place-items-center rounded-full border border-[#D4CEC2] bg-white text-forest-900 hover:border-forest-900 focus-visible:ring-2 focus-visible:ring-[#C59B43]"
                  >
                    <ChevronLeft size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    data-testid="testimonials-pause-toggle"
                    aria-pressed={manualPaused}
                    aria-label={manualPaused ? 'Resume auto-scrolling reviews' : 'Pause auto-scrolling reviews'}
                    onClick={() => setManualPaused((p) => !p)}
                    className="h-9 w-9 grid place-items-center rounded-full border border-[#D4CEC2] bg-white text-forest-900 hover:border-forest-900 focus-visible:ring-2 focus-visible:ring-[#C59B43]"
                  >
                    {manualPaused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollStep(1)}
                    aria-label="Next reviews"
                    className="h-9 w-9 grid place-items-center rounded-full border border-[#D4CEC2] bg-white text-forest-900 hover:border-forest-900 focus-visible:ring-2 focus-visible:ring-[#C59B43]"
                  >
                    <ChevronRight size={16} aria-hidden />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {hasLiveReviews && (
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Filter reviews by trail type" className="flex flex-wrap gap-2">
              {TABS.map((t) => {
                const on = activeTab === t;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setActiveTab(t)}
                    className={`px-4 py-1.5 rounded-full text-xs uppercase tracking-[0.16em] border transition outline-none focus-visible:ring-2 focus-visible:ring-[#C59B43] ${
                      on
                        ? 'bg-forest-900 text-white border-forest-900'
                        : 'border-[#D4CEC2] bg-white/80 text-muted-strong hover:border-forest-900'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
            {activeTab !== 'All Reviews' && (
              <span className="text-xs text-muted">
                Showing {items.length} of {all.length} approved review{all.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Repeating visual rhythm: 1 circular photo → 2 square photos → repeat */}
      {ready && hasLiveReviews && rhythmPhotos.length > 0 && (
        <PhotoRhythmStrip photos={rhythmPhotos} onOpenPhoto={openPhoto} />
      )}

      {!ready ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10 text-sm text-muted" role="status">
          Loading reviews…
        </div>
      ) : reviewsError && !hasLiveReviews ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
          <div role="alert" className="rounded-3xl border border-error/30 bg-error-50 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4 text-sm text-charcoal">
            <span>Could not load verified reviews right now ({reviewsError}).</span>
            <button type="button" onClick={() => reloadReviews?.()} className="btn btn-secondary btn-sm">
              Retry
            </button>
          </div>
        </div>
      ) : !hasLiveReviews ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
          <div className="rounded-3xl border border-dashed border-[#D4CEC2] bg-white p-8 sm:p-10 text-center">
            <MessageSquareText size={26} className="mx-auto text-[#8E671F]" aria-hidden />
            <h3 className="serif mt-3 text-[22px] font-medium text-forest-900">Verified reviews are on their way</h3>
            <p className="mt-2 mx-auto max-w-lg text-small text-muted">
              We only publish reviews from trekkers with a completed, confirmed booking who have given permission to share them.
              Trekked with us? Share your experience anytime.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Link to="/review" className="btn btn-primary btn-sm">Review Your Completed Trek</Link>
              <Link to="/my-bookings" className="btn btn-secondary btn-sm">View My Bookings</Link>
            </div>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10 text-sm text-muted">
          No reviews in this category yet.
        </div>
      ) : items.length === 1 || prefersReduced ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
          <ul
            data-testid="testimonials-static-grid"
            className={items.length === 1 ? 'max-w-xl' : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-6'}
          >
            {items.map((r, idx) => (
              <li key={r.id}>
                <ReviewCard r={r} cardIndex={idx} onOpenPhoto={openPhoto} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div
          className="relative"
          onMouseEnter={holdInteraction}
          onMouseLeave={() => scheduleResume(250)}
          onTouchStart={holdInteraction}
          onTouchEnd={() => scheduleResume(1400)}
          onTouchCancel={() => scheduleResume(1400)}
          onPointerDown={holdInteraction}
          onPointerUp={() => scheduleResume(1400)}
          onPointerCancel={() => scheduleResume(1400)}
          onFocusCapture={holdInteraction}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) scheduleResume(300);
          }}
        >
          <div className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-sand-50 to-transparent" aria-hidden />
          <div className="pointer-events-none hidden sm:block absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-sand-50 to-transparent" aria-hidden />

          <div
            ref={trackRef}
            data-testid="testimonials-carousel-track"
            data-paused={isEffectivelyPaused ? 'true' : 'false'}
            onScroll={() => {
              if (trackRef.current && interacting) {
                posRef.current = trackRef.current.scrollLeft;
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { e.preventDefault(); scrollStep(1); }
              else if (e.key === 'ArrowLeft') { e.preventDefault(); scrollStep(-1); }
            }}
            className="flex overflow-x-auto no-scrollbar px-6 lg:px-10 pb-2 touch-pan-x focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B43]/50"
            role="region"
            aria-label="Scrolling list of approved traveller reviews"
            tabIndex={0}
          >
            <ul ref={firstGroupRef} className="flex shrink-0 gap-5 lg:gap-6 pr-5 lg:pr-6">
              {items.map((r, idx) => (
                <li key={r.id} className="w-[82vw] max-w-[390px] sm:w-[340px] lg:w-[380px] shrink-0">
                  <ReviewCard r={r} cardIndex={idx} onOpenPhoto={openPhoto} />
                </li>
              ))}
            </ul>
            {/* Visual clone track for seamless looping only (zero duplicate database records). */}
            <ul aria-hidden="true" className="flex shrink-0 gap-5 lg:gap-6 pr-5 lg:pr-6">
              {items.map((r, idx) => (
                <li key={`clone-${r.id}`} className="w-[82vw] max-w-[390px] sm:w-[340px] lg:w-[380px] shrink-0">
                  <ReviewCard r={r} cardIndex={idx} clone onOpenPhoto={openPhoto} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {lightbox && lightbox.items[lightbox.index] && (
        <ImageLightbox
          items={lightbox.items}
          index={lightbox.index}
          onIndex={(next) => setLightbox((prev) => (prev ? { ...prev, index: next } : null))}
          onClose={() => setLightbox(null)}
          labelId="testimonial-photo-lightbox"
        />
      )}
    </section>
  );
}
