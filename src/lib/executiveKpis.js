/**
 * Executive Management Dashboard KPI Registry.
 * Every KPI explicitly declares its calculation, database source, period semantics,
 * and required permission scope so no fabricated or ambiguous values are rendered.
 */

export const EXECUTIVE_KPI_DEFS = Object.freeze([
  { key: 'total_bookings', group: 'bookings', label: 'Total Bookings', source: 'public.bookings', formula: 'COUNT(*) in trek_date range & trek filter', perm: 'bookings.view' },
  { key: 'confirmed_bookings', group: 'bookings', label: 'Confirmed Bookings', source: 'public.bookings', formula: "COUNT(*) WHERE status = 'confirmed'", perm: 'bookings.view' },
  { key: 'pending_payment_bookings', group: 'bookings', label: 'Pending Payments', source: 'public.bookings', formula: "COUNT(*) WHERE status <> 'cancelled' AND outstanding_paise > 0", perm: 'bookings.view' },
  { key: 'cancelled_bookings', group: 'bookings', label: 'Cancelled Bookings', source: 'public.bookings', formula: "COUNT(*) WHERE status = 'cancelled'", perm: 'bookings.view' },
  { key: 'participants', group: 'bookings', label: 'Participants', source: 'public.bookings', formula: "SUM(party_size) WHERE status <> 'cancelled'", perm: 'bookings.view' },
  { key: 'enquiries', group: 'bookings', label: 'Customer Enquiries', source: 'public.booking_enquiries', formula: 'COUNT(*) in created_at date range & trek filter', perm: 'bookings.view' },
  { key: 'enquiry_conversion_pct', group: 'bookings', label: 'Enquiry Conversion %', source: 'bookings / booking_enquiries', formula: '(confirmed + completed) * 100 / enquiries; null if 0 enquiries', perm: 'bookings.view' },
  { key: 'collected_cash_paise', group: 'finance', label: 'Cash Collected', source: 'public.booking_payments', formula: "SUM(amount_paise) WHERE verification_status = 'verified'", perm: 'finance.view', money: true },
  { key: 'outstanding_paise', group: 'finance', label: 'Outstanding Collections', source: 'public.bookings', formula: "SUM(outstanding_paise) WHERE status <> 'cancelled'", perm: 'finance.view', money: true },
  { key: 'refund_exposure_paise', group: 'finance', label: 'Refund Exposure', source: 'public.refunds', formula: "SUM(refund_amount_paise) WHERE status IN ('requested','under_review','approved','refund_processing')", perm: 'finance.view', money: true },
  { key: 'approved_expenses_paise', group: 'finance', label: 'Approved Expenses', source: 'public.trek_expenses', formula: "SUM(amount_paise) WHERE approval_status = 'approved'", perm: 'finance.view', money: true },
  { key: 'payment_failures', group: 'finance', label: 'Payment Failures / Flags', source: 'public.payment_gateway_events', formula: "COUNT(*) WHERE outcome IN ('failed_recorded','amount_mismatch','needs_review','rejected_signature')", perm: 'finance.view' },
  { key: 'upcoming_departures', group: 'ops', label: 'Upcoming Departures', source: 'public.trek_departures', formula: "COUNT(*) WHERE departure_date >= current_date AND status IN ('scheduled','active')", perm: 'bookings.view' },
  { key: 'permits_verified', group: 'ops', label: 'Permits Verified', source: 'public.departure_permit_checks', formula: "COUNT(*) WHERE status = 'verified'", perm: 'bookings.view' },
  { key: 'permits_pending', group: 'ops', label: 'Permits Pending / Rejected', source: 'public.departure_permit_checks', formula: "COUNT(*) WHERE status IN ('not_started','applied','rejected')", perm: 'bookings.view' },
  { key: 'open_incidents', group: 'ops', label: 'Open Incidents', source: 'public.departure_incidents', formula: "COUNT(*) WHERE status IN ('open','in_progress')", perm: 'bookings.view' },
  { key: 'open_grievances', group: 'support', label: 'Open Support / Grievances', source: 'public.customer_grievances', formula: "COUNT(*) WHERE status NOT IN ('resolved','closed')", perm: 'bookings.view' },
]);

/** Validates executive dashboard date range inputs (no silent swapped ranges). */
export function validateDateRange(fromDate, toDate) {
  if (fromDate && toDate && String(fromDate) > String(toDate)) {
    return { ok: false, error: 'From date cannot be after To date.' };
  }
  return { ok: true, error: '' };
}

/** Formats KPI value safely with explicit empty/unauthorized states (zero fake 0s). */
export function formatKpiValue(def, rawValue, formatPaiseFn) {
  if (rawValue === undefined || rawValue === null) return '—';
  if (def?.money) return formatPaiseFn(Number(rawValue));
  if (def?.key === 'enquiry_conversion_pct') return `${Number(rawValue).toFixed(2)}%`;
  return Number(rawValue).toLocaleString('en-IN');
}
