import { useId, useRef, useState } from 'react';
import Modal from '../../design/Modal.jsx';
import { Button } from '../../design/primitives.jsx';
import { StarInput } from './StarRating.jsx';
import {
  REVIEW_MAX_CHARS,
  submitReview,
  updateMyReview,
  validateReviewInput
} from '../../lib/reviews.js';

/**
 * Create or edit a booking-verified review.
 * Create: { mode: 'create', booking: { booking_id, trek_id, trek_date } }
 * Edit:   { mode: 'edit', review: { id, rating, body, moderation_status } }
 * The server re-checks ownership, eligibility, rating and length.
 */
export default function ReviewFormModal({ mode = 'create', booking, review, trekTitle, onClose, onSaved }) {
  const titleId = useId();
  const textId = useId();
  const permissionId = useId();
  const textRef = useRef(null);
  const [rating, setRating] = useState(review?.rating || 0);
  const [body, setBody] = useState(review?.body || '');
  const [displayName, setDisplayName] = useState('');
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const len = body.trim().length;
  const isEdit = mode === 'edit';

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const problem = validateReviewInput({ rating, body, requireBody: false });
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = isEdit
        ? await updateMyReview({ reviewId: review.id, rating, body })
        : await submitReview({ bookingId: booking.booking_id, rating, body, permissionGranted: permission, displayName });
      onSaved?.(res);
    } catch (err) {
      setError(err?.message || 'Your review could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={busy ? () => {} : onClose} labelledBy={titleId} size="lg" dismissible={!busy} initialFocusRef={textRef}>
      <form onSubmit={onSubmit} className="p-6 sm:p-8" noValidate>
        <div className="eyebrow-brand">{isEdit ? 'Edit your review' : 'Verified booking review'}</div>
        <h2 id={titleId} className="serif mt-2 text-[26px] font-medium text-forest-900 leading-tight">
          {trekTitle || 'Your trek'}
        </h2>
        {!isEdit && booking?.trek_date && (
          <p className="mt-1 text-small text-muted">Trek date: {new Date(`${booking.trek_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        )}
        {isEdit && (
          <p className="mt-2 text-small text-muted">
            Saving changes sends your review back for moderation; it is hidden from the website until approved again.
          </p>
        )}

        <div className="mt-6">
          <div className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted mb-2">Your rating</div>
          <StarInput value={rating} onChange={setRating} disabled={busy} />
        </div>

        <div className="mt-6">
          <label htmlFor={textId} className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
            Your review (optional)
          </label>
          <textarea
            id={textId}
            ref={textRef}
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, REVIEW_MAX_CHARS))}
            rows={6}
            maxLength={REVIEW_MAX_CHARS}
            disabled={busy}
            aria-describedby={`${textId}-count`}
            placeholder="How was the trail, the trek leaders, food and stay? What should others know?"
            className="mt-2 w-full rounded-field border border-line-field bg-white px-3.5 py-3 text-[15px] text-charcoal outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15"
          />
          <div id={`${textId}-count`} className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <a href={`/review${booking?.trek_id ? `?trek=${encodeURIComponent(booking.trek_id)}` : ''}`} className="underline hover:text-forest-900">
              Need to attach up to 5 trek photos? Use the full review form.
            </a>
            <span>{len}/{REVIEW_MAX_CHARS} characters · optional</span>
          </div>
        </div>

        {!isEdit && (
          <>
            <div className="mt-4">
              <label className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted" htmlFor={`${textId}-name`}>
                Name to show (optional)
              </label>
              <input
                id={`${textId}-name`}
                type="text"
                value={displayName}
                maxLength={60}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={busy}
                placeholder="Defaults to your profile name"
                className="mt-2 w-full rounded-field border border-line-field bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15"
              />
            </div>

            <div className="mt-5 rounded-field border border-line bg-mist-50 p-4">
              <label htmlFor={permissionId} className="flex items-start gap-3 cursor-pointer">
                <input
                  id={permissionId}
                  type="checkbox"
                  checked={permission}
                  onChange={(e) => setPermission(e.target.checked)}
                  disabled={busy}
                  className="mt-1 h-4 w-4 accent-mountain-600"
                />
                <span className="text-small text-charcoal leading-relaxed">
                  May Anthariksha Trekkers display your name alongside your review on its public website?
                  <span className="block mt-1 text-xs text-muted">
                    Optional and unchecked by default. Leave unchecked to display "Anonymous" publicly while keeping your identity private for moderation. You can change this any time from My Bookings.
                  </span>
                </span>
              </label>
            </div>
          </>
        )}

        {error && <p role="alert" className="mt-4 text-small font-semibold text-error">{error}</p>}

        <div className="mt-7 flex flex-wrap justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}>{isEdit ? 'Save & resubmit' : 'Submit review'}</Button>
        </div>
      </form>
    </Modal>
  );
}
