import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Star, PenLine, Trash2, Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react';
import Modal from '../../design/Modal.jsx';
import { Badge, Button } from '../../design/primitives.jsx';
import { findExperience } from '../../lib/catalog.js';
import {
  MODERATION_LABELS,
  deleteMyReview,
  fetchMyReviewEligibility,
  fetchMyReviews,
  invalidateRatingSummaries,
  setMyReviewPermission
} from '../../lib/reviews.js';
import { StarDisplay } from './StarRating.jsx';
import ReviewFormModal from './ReviewFormModal.jsx';

const fmtDate = (iso) => {
  if (!iso) return '';
  try {
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
};

/**
 * "Review your completed treks" — eligibility comes from the server
 * (confirmed booking, owned by the user, trek date passed). One review per booking.
 */
export default function MyTrekReviews({ user, experiences }) {
  const [rows, setRows] = useState([]);
  const [reviewsById, setReviewsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null); // { mode, booking?, review?, trekTitle }
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError(null);
    try {
      const [eligible, mine] = await Promise.all([fetchMyReviewEligibility(), fetchMyReviews(user.id)]);
      setRows(eligible);
      setReviewsById(Object.fromEntries(mine.map((r) => [r.id, r])));
    } catch (e) {
      setError(e?.message || 'Could not load your reviews.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  async function togglePermission(review) {
    setBusyId(review.id);
    setNotice(null);
    try {
      const next = !review.permission_granted;
      await setMyReviewPermission(review.id, next);
      invalidateRatingSummaries();
      setNotice(next
        ? 'Permission granted. Your review can be published once a moderator approves it.'
        : 'Permission withdrawn. Your review is no longer shown on the website.');
      await load();
    } catch (e) {
      setNotice(e?.message || 'Could not change permission.');
    } finally {
      setBusyId(null);
    }
  }

  async function doDelete() {
    const review = confirmDelete;
    if (!review) return;
    setBusyId(review.id);
    try {
      await deleteMyReview(review.id);
      invalidateRatingSummaries();
      setConfirmDelete(null);
      setNotice('Your review was deleted.');
      await load();
    } catch (e) {
      setNotice(e?.message || 'Could not delete the review.');
      setConfirmDelete(null);
    } finally {
      setBusyId(null);
    }
  }

  if (!loading && !error && rows.length === 0) return null; // nothing eligible yet

  return (
    <section className="mb-10" aria-labelledby="my-reviews-title">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 id="my-reviews-title" className="serif text-[26px] font-medium text-forest-900 flex items-center gap-2">
            <Star size={20} className="text-[#E2A62A]" aria-hidden /> Review your completed treks
          </h2>
          <p className="text-small text-muted mt-1">
            One review per completed booking (with a 24-hour account cooldown between submissions). Reviews are moderated before appearing publicly.
          </p>
        </div>
      </div>

      {notice && (
        <div role="status" className="mb-4 rounded-field border border-line bg-surface-green px-4 py-3 text-small text-forest-900">{notice}</div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-small text-muted py-6" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden /> Checking your completed treks…
        </div>
      ) : error ? (
        <div role="alert" className="rounded-card border border-error/30 bg-error-50 p-5 text-small flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={load} className="btn btn-secondary btn-sm"><RefreshCw size={14} aria-hidden /> Retry</button>
        </div>
      ) : (
        <ul className="grid md:grid-cols-2 gap-4">
          {rows.map((row) => {
            const trek = findExperience(experiences, row.trek_id);
            const title = trek?.title || row.trek_id;
            const review = row.review_id ? reviewsById[row.review_id] : null;
            const status = review ? MODERATION_LABELS[review.moderation_status] || { label: review.moderation_status, tone: 'neutral' } : null;
            return (
              <li key={row.booking_id} className="surface-card p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-forest-900 truncate">{title}</h3>
                    <div className="text-xs text-muted mt-0.5">
                      Trek date {fmtDate(row.trek_date)}{row.booking_ref ? ` · Ref ${row.booking_ref}` : ''}
                    </div>
                  </div>
                  {status && <Badge tone={status.tone}>{status.label}</Badge>}
                </div>

                {!review ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-small text-muted">You haven't reviewed this trek yet.</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/review?booking=${encodeURIComponent(row.booking_id)}`}
                        className="btn btn-primary btn-sm"
                      >
                        <PenLine size={14} aria-hidden /> Detailed review & certificate
                      </Link>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setForm({ mode: 'create', booking: row, trekTitle: title })}
                      >
                        Quick modal
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <StarDisplay value={review.rating} size={13} />
                      {review.body ? (
                        <p className="mt-2 text-small text-charcoal line-clamp-3">"{review.body}"</p>
                      ) : (
                        <p className="mt-2 text-small italic text-muted">Rating submitted (no written comment).</p>
                      )}
                    </div>
                    {review.moderation_reason && ['changes_requested', 'rejected'].includes(review.moderation_status) && (
                      <p className="rounded-field bg-mist-50 border border-line px-3 py-2 text-xs text-muted-strong">
                        Moderator note: {review.moderation_reason}
                      </p>
                    )}
                    <div className="text-xs text-muted">
                      {review.is_published
                        ? 'Published on the website.'
                        : review.permission_granted
                          ? 'Not published yet — awaiting or pending moderation.'
                          : 'Not published — you have not given publication permission.'}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {review.moderation_status !== 'rejected' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setForm({ mode: 'edit', review, trekTitle: title })}
                          disabled={busyId === review.id}
                        >
                          <PenLine size={14} aria-hidden /> Edit
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() => togglePermission(review)}
                        loading={busyId === review.id && !confirmDelete}
                        aria-pressed={review.permission_granted}
                      >
                        {review.permission_granted ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
                        {review.permission_granted ? 'Withdraw publication permission' : 'Allow publishing'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmDelete(review)}
                        disabled={busyId === review.id}
                        className="text-error"
                      >
                        <Trash2 size={14} aria-hidden /> Delete
                      </Button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <AnimatePresence>
        {form && (
          <ReviewFormModal
            key="review-form"
            mode={form.mode}
            booking={form.booking}
            review={form.review}
            trekTitle={form.trekTitle}
            onClose={() => setForm(null)}
            onSaved={async () => {
              setForm(null);
              setNotice(form.mode === 'edit'
                ? 'Changes saved. Your review is back in moderation.'
                : 'Thank you! Your review was submitted for moderation.');
              await load();
            }}
          />
        )}
        {confirmDelete && (
          <ConfirmDeleteDialog
            key="confirm-delete"
            busy={busyId === confirmDelete.id}
            onCancel={() => setConfirmDelete(null)}
            onConfirm={doDelete}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function ConfirmDeleteDialog({ busy, onCancel, onConfirm }) {
  const titleId = useId();
  return (
    <Modal onClose={busy ? () => {} : onCancel} labelledBy={titleId} size="sm" dismissible={!busy}>
      <div className="p-6 sm:p-7">
        <h2 id={titleId} className="serif text-[22px] font-medium text-forest-900">Delete your review?</h2>
        <p className="mt-2 text-small text-muted">
          This permanently removes your review and its rating. You can write a new one afterwards for the same booking.
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Keep review</Button>
          <Button onClick={onConfirm} loading={busy} className="!bg-error !border-error">Delete review</Button>
        </div>
      </div>
    </Modal>
  );
}
