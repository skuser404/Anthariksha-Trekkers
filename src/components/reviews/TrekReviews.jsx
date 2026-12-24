import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Loader2, MessageSquareText, RefreshCw } from 'lucide-react';
import { fetchPublicReviews, subscribePublicReviewInvalidation, subscribeReviewsRealtime, useTrekRatingSummaries } from '../../lib/reviews.js';
import { resolvePublicReviewerName } from '../../lib/reviewCompliance.js';
import { platformClient } from '../../services/platform/platformClient.js';
import { StarDisplay } from './StarRating.jsx';

const PAGE = 6;

function fmtMonth(iso) {
  if (!iso) return '';
  try {
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

/**
 * Ratings + approved, consented reviews for one trek (trek detail view).
 * Summary comes from get_trek_rating_summary(); the list from
 * get_public_trek_reviews() — both enforce consent on the server.
 */
export default function TrekReviews({ trekId, trekName }) {
  const summaries = useTrekRatingSummaries();
  const summary = summaries?.[trekId] || null;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const configured = platformClient.isConfigured();

  const load = useCallback(async () => {
    if (!configured || !trekId) { setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const list = await fetchPublicReviews({ trekId, limit: PAGE, offset: 0 });
      setRows(list);
      setHasMore(list.length === PAGE);
    } catch (e) {
      setError(e?.message || 'Could not load reviews.');
    } finally {
      setLoading(false);
    }
  }, [configured, trekId]);

  useEffect(() => {
    load();
    const unsub = subscribeReviewsRealtime(`trek-reviews-${trekId}`, () => { load(); });
    const unsubLocal = subscribePublicReviewInvalidation(() => { load(); });
    return () => { unsub?.(); unsubLocal?.(); };
  }, [load]);

  async function more() {
    setLoadingMore(true);
    try {
      const list = await fetchPublicReviews({ trekId, limit: PAGE, offset: rows.length });
      setRows((prev) => [...prev, ...list.filter((r) => !prev.some((p) => p.id === r.id))]);
      setHasMore(list.length === PAGE);
    } catch (e) {
      setError(e?.message || 'Could not load more reviews.');
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="mt-12 pt-10 border-t border-line" aria-labelledby={`reviews-${trekId}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow text-muted">Verified reviews</span>
          <h3 id={`reviews-${trekId}`} className="serif text-2xl mt-1 text-forest-900">What trekkers said</h3>
        </div>
        {summary ? (
          <div className="flex items-center gap-3">
            <span className="serif text-4xl text-forest-900 leading-none">{summary.average.toFixed(1)}</span>
            <div>
              <StarDisplay value={summary.average} size={15} />
              <div className="text-xs text-muted mt-0.5">
                {summary.count} verified review{summary.count === 1 ? '' : 's'}
              </div>
            </div>
          </div>
        ) : (
          !loading && !error && <div className="text-xs text-muted">No ratings yet</div>
        )}
      </div>

      {loading ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-muted" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden /> Loading reviews…
        </div>
      ) : error ? (
        <div role="alert" className="mt-6 rounded-card border border-error/30 bg-error-50 p-4 text-sm text-charcoal flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={load} className="btn btn-secondary btn-sm"><RefreshCw size={14} aria-hidden /> Retry</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-6 rounded-card border border-dashed border-line-field/70 bg-mist-50 p-6 text-sm text-muted flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <MessageSquareText size={16} className="text-mountain-600" aria-hidden />
            No published reviews for {trekName || 'this trek'} yet.
          </span>
          <Link to={`/review?trek=${encodeURIComponent(trekId || '')}`} className="text-sm font-semibold text-sky-700 hover:underline">Write a review</Link>
        </div>
      ) : (
        <>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {rows.map((r) => {
              const serviceRatings = [
                r.homestay_rating ? { label: 'Homestay', value: Number(r.homestay_rating) } : null,
                r.bus_rating ? { label: 'Bus', value: Number(r.bus_rating) } : null,
                r.jeep_rating ? { label: 'Jeep', value: Number(r.jeep_rating) } : null,
                r.trek_leader_rating ? { label: 'Leader', value: Number(r.trek_leader_rating) } : null,
                r.food_rating ? { label: 'Food', value: Number(r.food_rating) } : null
              ].filter(Boolean);
              const bodyText = String(r.overall_review || r.body || '').trim();
              const photos = Array.isArray(r.signed_photos) ? r.signed_photos : [];
              return (
                <li key={r.id} className="glass-card rounded-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <StarDisplay value={r.rating} size={13} />
                    <span className="text-xs text-muted">{fmtMonth(r.review_date || r.created_at)}</span>
                  </div>
                  {bodyText ? (
                    <p className="mt-3 text-[14.5px] leading-relaxed text-charcoal">"{bodyText}"</p>
                  ) : (
                    <p className="mt-3 text-xs italic text-muted">Verified rating submitted.</p>
                  )}
                  {serviceRatings.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {serviceRatings.map((sr) => (
                        <span key={sr.label} className="inline-flex items-center rounded-full bg-mist-50 border border-line px-2 py-0.5 text-[11px] text-forest-900">
                          {sr.label}: {sr.value}/5
                        </span>
                      ))}
                    </div>
                  )}
                  {photos.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {photos.slice(0, 3).map((src, idx) => (
                        <img key={`${r.id}-p-${idx}`} src={src} alt="Approved trekker photo" loading="lazy" className="h-16 w-full rounded-field object-cover border border-line" />
                      ))}
                    </div>
                  )}
                  <div className="mt-4 text-sm font-medium text-forest-900 flex items-center gap-1.5">
                    {resolvePublicReviewerName(r)}
                    {r.is_verified && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-mountain-700">
                        <BadgeCheck size={13} aria-hidden /> Verified booking
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            {hasMore ? (
              <button type="button" onClick={more} disabled={loadingMore} className="btn btn-secondary btn-sm">
                {loadingMore ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null} Show more reviews
              </button>
            ) : <span />}
            <Link to={`/review?trek=${encodeURIComponent(trekId || '')}`} className="text-sm font-semibold text-sky-700 hover:underline">Write a review</Link>
          </div>
        </>
      )}
    </section>
  );
}
