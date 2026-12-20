import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { experienceModalLinkState } from '../app/experienceNav.js';
import { Quote, BadgeCheck, MessageSquareText } from 'lucide-react';
import { useCms } from '../lib/cms.js';
import { useCatalog, findExperience } from '../lib/catalog.js';
import { resolvePublicReviewerName } from '../lib/reviewCompliance.js';
import { StarDisplay } from './reviews/StarRating.jsx';

/*
 * Only reviews returned by get_public_trek_reviews() are shown: published,
 * approved by a moderator AND with the reviewer's explicit publication
 * permission. There is no static fallback — the former hard-coded stories had
 * no recorded permission and are archived in docs/legacy/.
 */
const TABS = ['All Reviews', 'Western Ghats', 'Sunrise / Night', 'Beach / Falls'];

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
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

export default function Testimonials() {
  const location = useLocation();
  const modalState = experienceModalLinkState(location);
  const { approvedReviews, hasLiveReviews, ready } = useCms();
  const { experiences } = useCatalog();
  const [activeTab, setActiveTab] = useState('All Reviews');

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

  return (
    <section aria-label="Traveller stories" className="bg-sand-50 text-charcoal py-section-sm lg:py-section overflow-hidden border-y border-line">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 mb-12 lg:mb-16">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <span className="eyebrow-brand">Stories · Traveller feedback</span>
            <h2 className="serif mt-4 text-5xl md:text-6xl lg:text-7xl tracking-tight font-medium">
              What our trekkers <em className="italic">say.</em>
            </h2>
          </div>
          <div className="max-w-sm space-y-3 text-sm text-muted leading-relaxed">
            <p>
              Genuine trekker stories reviewed by moderators before publishing — with full privacy and name-display control.
            </p>
            <Link
              to="/review"
              data-testid="review-completed-trek-cta"
              className="btn btn-primary btn-sm inline-flex items-center gap-2"
            >
              Review Your Trek
            </Link>
          </div>
        </div>

        {hasLiveReviews && (
          <div role="group" aria-label="Filter reviews by trail type" className="mt-10 flex flex-wrap gap-2">
            {TABS.map((t) => {
              const on = activeTab === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setActiveTab(t)}
                  className={`px-4 py-1.5 rounded-full text-xs uppercase tracking-[0.18em] border transition outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    on ? 'bg-forest-900 text-white border-forest-900' : 'border-line-field text-muted-strong hover:border-forest-700'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!ready ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10 text-sm text-muted" role="status">Loading reviews…</div>
      ) : !hasLiveReviews ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
          <div className="rounded-card border border-dashed border-line-field/70 bg-white p-8 sm:p-10 text-center">
            <MessageSquareText size={26} className="mx-auto text-mountain-600" aria-hidden />
            <h3 className="serif mt-3 text-[22px] font-medium text-forest-900">Verified reviews are on their way</h3>
            <p className="mt-2 mx-auto max-w-lg text-small text-muted">
              We only publish reviews from trekkers with a completed, confirmed booking who have given permission to share them.
              Trekked with us? You can review your trip from My Bookings.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Link to="/review" className="btn btn-primary btn-sm">Review Your Completed Trek</Link>
              <Link to="/my-bookings" className="btn btn-secondary btn-sm">View My Bookings</Link>
            </div>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10 text-sm text-muted">No reviews in this category yet.</div>
      ) : (
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-6">
            {items.map((r, i) => (
              <motion.li
                key={r.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1], delay: (i % 3) * 0.06 }}
                className="glass-card flex flex-col rounded-card p-6 lg:p-8 hover:bg-surface-green/70 transition-colors"
              >
                <figure className="flex flex-col flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <StarDisplay value={r.rating} size={14} />
                    <Quote size={20} className="text-mountain-600/70 shrink-0" strokeWidth={1.4} aria-hidden />
                  </div>
                  {r.body ? (
                    <blockquote className="mt-5 text-[15px] leading-relaxed text-charcoal flex-1">"{r.body}"</blockquote>
                  ) : (
                    <p className="mt-5 text-sm italic text-muted flex-1">Verified rating submitted.</p>
                  )}
                  {r.serviceRatings.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Service category ratings">
                      {r.serviceRatings.map((sr) => (
                        <span
                          key={sr.label}
                          className="inline-flex items-center gap-1 rounded-full bg-mist-50 border border-line px-2.5 py-0.5 text-[11px] font-medium text-forest-900"
                        >
                          {sr.label}: {sr.value}/5
                        </span>
                      ))}
                    </div>
                  )}
                  {r.photos.length > 0 && (
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {r.photos.slice(0, 3).map((src, idx) => (
                        <img
                          key={`${r.id}-p-${idx}`}
                          src={src}
                          alt={`Trek photo shared with ${r.trek}`}
                          loading="lazy"
                          className="h-16 w-full rounded-field object-cover border border-line"
                        />
                      ))}
                    </div>
                  )}
                  <figcaption className="mt-6 pt-4 border-t border-line flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm flex flex-wrap items-center gap-1.5 text-forest-900">
                        <span>{r.name}</span>
                        {r.verified && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-mountain-700">
                            <BadgeCheck size={13} aria-hidden /> Verified trekker
                          </span>
                        )}
                      </div>
                      <Link
                        to={r.trekId ? `/experiences/${r.trekId}` : '/experiences'}
                        state={r.trekId ? modalState : undefined}
                        className="eyebrow text-mountain-700 hover:underline mt-1 block truncate"
                      >
                        {r.trek}
                      </Link>
                    </div>
                    <span className="text-xs text-muted shrink-0">{r.date}</span>
                  </figcaption>
                </figure>
              </motion.li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
