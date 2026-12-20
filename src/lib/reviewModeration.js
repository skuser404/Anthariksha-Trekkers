/**
 * Pure helpers for review moderation results (no React, no network), so the
 * admin screen and the Node test suite share one implementation.
 * Result shape: moderate_trek_review / admin_set_review_trek, staging step 45.
 */

/** Why an approved review is not on the public site (codes from moderate_trek_review, step 45). */
export const NOT_PUBLIC_REASONS = {
  not_approved: 'it is not approved',
  reviewer_permission_missing: 'the reviewer has not allowed publication yet (they can allow it in My Bookings)',
  written_permission_not_recorded: 'written permission from the reviewer has not been recorded',
  publish_permission_missing: 'your role can approve reviews but not publish them; ask an administrator with “Publish reviews” to publish it',
  unpublished: 'it is approved but unpublished; use Publish'
};

/**
 * Turns a moderation result into the message the admin sees.
 * Works with the step 45 result (is_public + not_public_reasons) and with the
 * older result shape (is_published only).
 */
export function describeModerationResult(res, decisionLabel = 'Done') {
  const isPublic = typeof res?.is_public === 'boolean' ? res.is_public : Boolean(res?.is_published);
  const where = res?.trek_name ? ` on ${res.trek_name}` : res?.trek_id ? ` on ${res.trek_id}` : '';
  const prefix = res?.unchanged ? `${decisionLabel}: already in effect` : `${decisionLabel}: done`;
  if (isPublic) return { kind: 'success', message: `${prefix} · public${where}` };
  if (
    res?.moderation_status === 'rejected' ||
    res?.moderation_status === 'archived' ||
    res?.moderation_status === 'needs_clarification' ||
    res?.decision === 'unpublish' ||
    res?.decision === 'revoke_permission'
  ) {
    return { kind: 'success', message: `${prefix} · not public` };
  }
  const reasons = Array.isArray(res?.not_public_reasons) ? res.not_public_reasons : [];
  const text = reasons.map((r) => NOT_PUBLIC_REASONS[r] || r).join('; ');
  if (res?.moderation_status === 'approved') {
    return { kind: 'warning', message: `${prefix} · approved but NOT public${text ? `: ${text}` : ''}.` };
  }
  return { kind: 'success', message: `${prefix} · not public${text ? `: ${text}` : ''}` };
}
