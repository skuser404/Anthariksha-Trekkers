/**
 * Financial Management & Departure Profitability Engine (integer paise only).
 *
 * Rules:
 * - Never confuses booking value (quoted/contracted) with actual cash received.
 * - Clearly separates Net Operating Contribution (profitability) from Net Cash Flow.
 * - Does NOT invent GST/tax treatments or accounting assumptions.
 */

export const EXPENSE_PAYMENT_STATUSES = Object.freeze(['pending', 'paid', 'reimbursed', 'voided']);
export const EXPENSE_APPROVAL_STATUSES = Object.freeze(['draft', 'submitted', 'approved', 'rejected']);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toSafeInt(value) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/**
 * Computes departure-level financial metrics strictly in integer paise.
 * Only APPROVED expenses are included in operating contribution & cash flow;
 * draft/submitted expenses are tracked separately as `unapprovedExpensesPaise`.
 */
export function computeDepartureProfitability({
  grossBookingValuePaise = 0,
  discountsPaise = 0,
  collectedCashPaise = 0,
  pendingCollectionsPaise = 0,
  refundsPaise = 0,
  expenses = [],
} = {}) {
  const gross = Math.max(0, toSafeInt(grossBookingValuePaise));
  const discounts = Math.max(0, toSafeInt(discountsPaise));
  const collected = Math.max(0, toSafeInt(collectedCashPaise));
  const pending = Math.max(0, toSafeInt(pendingCollectionsPaise));
  const refunds = Math.max(0, toSafeInt(refundsPaise));

  let directExpensesPaise = 0;
  let gatewayFeesPaise = 0;
  let allocatedExpensesPaise = 0;
  let unapprovedExpensesPaise = 0;

  for (const exp of Array.isArray(expenses) ? expenses : []) {
    if (!exp || exp.payment_status === 'voided') continue;
    const amt = Math.max(0, toSafeInt(exp.amount_paise));
    if (exp.approval_status === 'approved') {
      if (exp.category_code === 'gateway_fee') gatewayFeesPaise += amt;
      else if (exp.is_allocated) allocatedExpensesPaise += amt;
      else directExpensesPaise += amt;
    } else if (exp.approval_status === 'draft' || exp.approval_status === 'submitted') {
      unapprovedExpensesPaise += amt;
    }
  }

  const totalApprovedExpensesPaise = directExpensesPaise + gatewayFeesPaise + allocatedExpensesPaise;
  const netRevenuePaise = gross - discounts - refunds;
  const netOperatingContributionPaise = netRevenuePaise - totalApprovedExpensesPaise;
  const netCashFlowPaise = collected - refunds - totalApprovedExpensesPaise;
  const profitMarginPct = netRevenuePaise > 0
    ? Number(((netOperatingContributionPaise * 100) / netRevenuePaise).toFixed(2))
    : null;

  return {
    grossBookingValuePaise: gross,
    discountsPaise: discounts,
    collectedCashPaise: collected,
    pendingCollectionsPaise: pending,
    refundsPaise: refunds,
    directExpensesPaise,
    gatewayFeesPaise,
    allocatedExpensesPaise,
    unapprovedExpensesPaise,
    totalApprovedExpensesPaise,
    netRevenuePaise,
    netOperatingContributionPaise,
    netCashFlowPaise,
    profitMarginPct,
  };
}

/** Validates an expense submission payload before calling admin_upsert_expense. */
export function validateExpenseInput(input = {}, category = null) {
  const errors = [];
  if (!input.category_id || !UUID_RE.test(String(input.category_id))) {
    errors.push('Select an active expense category.');
  }
  const desc = String(input.description || '').trim();
  if (desc.length < 3 || desc.length > 300) {
    errors.push('Description must be 3 to 300 characters.');
  }
  const amountPaise = toSafeInt(input.amount_paise);
  if (amountPaise <= 0 || amountPaise > 500000000) {
    errors.push('Enter a valid positive amount (up to ₹50,00,000).');
  }
  if (input.expense_date && !DATE_RE.test(String(input.expense_date))) {
    errors.push('Expense date must use YYYY-MM-DD format.');
  }
  if (input.departure_id && !UUID_RE.test(String(input.departure_id))) {
    errors.push('Departure ID must be a valid UUID.');
  }
  if (!EXPENSE_PAYMENT_STATUSES.includes(input.payment_status || 'pending')) {
    errors.push('Invalid expense payment status.');
  }
  const approvalStatus = input.approval_status || 'submitted';
  if (approvalStatus !== 'draft' && approvalStatus !== 'submitted') {
    errors.push('Expenses cannot be self-approved; save as draft or submitted.');
  }
  const receiptRef = String(input.receipt_document_ref || '').trim();
  if (receiptRef && /^https?:\/\//i.test(receiptRef)) {
    errors.push('Supporting document must be a private storage reference, not a public URL.');
  }
  if (category?.requires_receipt && approvalStatus === 'submitted' && !receiptRef) {
    errors.push(`Category "${category.label}" requires a private supporting document reference before submission.`);
  }
  return { ok: errors.length === 0, errors };
}

/** Enforces separation of duties before calling admin_decide_expense. */
export function canApproveExpense({ actorId, roleKey, expense, permissions = [] }) {
  if (!actorId || !expense) return { allowed: false, reason: 'Missing actor or expense.' };
  const hasPerm = roleKey === 'super_admin' || permissions.includes('finance.approve');
  if (!hasPerm) return { allowed: false, reason: 'finance.approve permission required.' };
  if (expense.approval_status !== 'submitted' && expense.approval_status !== 'draft') {
    return { allowed: false, reason: `Expense already finalized (${expense.approval_status}).` };
  }
  if (expense.recorded_by === actorId && roleKey !== 'super_admin') {
    return { allowed: false, reason: 'Separation of duties: creator cannot approve own expense.' };
  }
  return { allowed: true, selfOverride: expense.recorded_by === actorId };
}

/** Neutralizes formula injection prefixes for CSV exports. */
export function sanitizeCsvCell(value) {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r\n]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}
