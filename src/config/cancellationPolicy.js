/**
 * Cancellation fee structure — PROPOSAL, NOT APPROVED.
 *
 * No cancellation percentages were found as approved company policy. Two
 * conflicting drafts exist (seed text in terms_documents and the earlier
 * /refund-policy page), so neither is used here.
 *
 * The owner must fill in `chargePercent` for every tier (a number from 0 to
 * 100, the share of the TREK FEE retained) and set `approved: true` after
 * legal review. Until then the website shows "[CONFIGURABLE FEE]" and never
 * calculates a refund from an invented number.
 */

export const CANCELLATION_POLICY = {
  approved: false,
  // Notice is counted in calendar days before the scheduled departure date and
  // time from Bangalore, using the time the request reaches an official channel (IST).
  tiers: [
    { key: 'gt7', label: 'More than 7 days before the trek', chargePercent: null },
    { key: '4to7', label: '4–7 days before the trek', chargePercent: null },
    { key: '2to3', label: '2–3 days before the trek', chargePercent: null },
    { key: 'lt48h', label: 'Less than 48 hours before the trek', chargePercent: null },
    { key: 'noshow', label: 'No-show (did not report at the pickup point)', chargePercent: null }
  ],
  // Minutes the group waits at a pickup point before a participant counts as a no-show.
  lateArrivalWaitMinutes: null,
  // Working days to send an approved refund back to the original payment method.
  refundProcessingWorkingDays: null,
  // Latest notice (hours before departure) for transferring a seat to another person.
  transferCutoffHours: null
};

export const CONFIGURABLE = '[CONFIGURABLE FEE]';
export const CONFIGURABLE_VALUE = '[CONFIGURABLE — owner to set]';

export function isValidPercent(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
}

export function chargeLabel(tier) {
  return isValidPercent(tier?.chargePercent) ? `${tier.chargePercent}% of the trek fee` : CONFIGURABLE;
}

export function refundLabel(tier) {
  return isValidPercent(tier?.chargePercent) ? `${100 - tier.chargePercent}% of the trek fee` : '[100% minus the configured fee]';
}

export function valueOr(v, suffix = '') {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? `${v}${suffix}` : CONFIGURABLE_VALUE;
}

/**
 * Refund for one participant, in paise. Returns null while the tier is not
 * configured, so nothing is ever computed from a placeholder.
 *   refund = amountPaid − round(trekFee × charge%) − documented non-recoverable third-party costs
 * The result never goes below zero and never exceeds the amount paid.
 */
export function computeRefundPaise({ amountPaidPaise, trekFeePaise, tierKey, nonRecoverablePaise = 0 }, policy = CANCELLATION_POLICY) {
  const tier = policy.tiers.find((t) => t.key === tierKey);
  if (!tier || !isValidPercent(tier.chargePercent)) return null;
  const paid = Math.max(0, Math.round(Number(amountPaidPaise) || 0));
  const fee = Math.max(0, Math.round(Number(trekFeePaise) || 0));
  const charge = Math.round((fee * tier.chargePercent) / 100);
  const thirdParty = Math.max(0, Math.round(Number(nonRecoverablePaise) || 0));
  return Math.min(paid, Math.max(0, paid - charge - thirdParty));
}
