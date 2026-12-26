import { AlertTriangle } from 'lucide-react';
import {
  ITINERARY_APPROVAL_NOTICE,
  shouldShowItineraryApprovalAlert
} from '../lib/announcements.js';

/**
 * Non-intrusive, informational notice shown wherever an itinerary is displayed
 * if it has not yet received final administrator approval (`itinerary_status !== 'confirmed'`).
 *
 * Intentionally contains:
 *  - NO dismiss button (remains visible while reading the itinerary)
 *  - NO modal, popup, or forced interruption
 *  - NO enquiry/contact call-to-action buttons (purely informational)
 *  - NO decorative emojis (clean Lucide icon only)
 */
export default function ItineraryApprovalAlert({
  status = null,
  publicationStatus = 'published',
  className = '',
  testId = 'itinerary-approval-alert'
}) {
  if (!shouldShowItineraryApprovalAlert(status, publicationStatus)) {
    return null;
  }

  return (
    <div
      role="note"
      data-testid={testId}
      aria-label={ITINERARY_APPROVAL_NOTICE.title}
      className={`rounded-2xl border border-amber-300/90 bg-amber-50/95 px-4 py-3.5 sm:px-5 sm:py-4 text-amber-950 shadow-sm ${className}`}
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-200/75 text-amber-900"
          aria-hidden="true"
        >
          <AlertTriangle size={16} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-[13.5px] sm:text-[14px] font-bold leading-snug text-amber-950">
            {ITINERARY_APPROVAL_NOTICE.title}
          </p>
          <p className="text-[13px] sm:text-[13.5px] leading-relaxed text-amber-900/95">
            {ITINERARY_APPROVAL_NOTICE.body}
          </p>
        </div>
      </div>
    </div>
  );
}
