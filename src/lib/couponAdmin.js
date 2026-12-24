/**
 * Admin coupon operations (staging step 50).
 *
 * Every write goes through a SECURITY DEFINER function that checks the admin
 * role and the privileged (step-up) session on the server. The browser never
 * writes the coupons table directly, and never decides a discount: it sends
 * the admin's form values and shows what the server answers.
 */
import { platformClient } from '../services/platform/platformClient.js';

export const COUPON_CODE_RE = /^[A-Z0-9_-]{3,32}$/;

/** Server functions added by step 50 are missing (the migration has not been run). */
export function isMissingCouponFunctions(err) {
  const msg = String(err?.message || '');
  return err?.code === 'PGRST202' || err?.code === '42883' || /could not find the function|function .* does not exist/i.test(msg);
}

/** Turns a server error into a sentence an admin can act on. */
export function describeCouponError(err) {
  if (isMissingCouponFunctions(err)) {
    return 'Coupon management needs staging step 50. Ask the owner to run 50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql.';
  }
  const msg = String(err?.message || '').trim();
  if (/step-up|privileged/i.test(msg)) return 'Verify your authenticator code (step-up) and try again.';
  if (/mfa|aal2/i.test(msg)) return 'Your authenticator code must be verified in this session first.';
  if (/permission denied/i.test(msg)) return msg.replace(/^.*?permission denied:?\s*/i, 'Permission denied: ');
  return msg || 'The server did not accept this change.';
}

function toInt(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

function toIso(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  return Number.isFinite(d.getTime()) ? d.toISOString() : 'invalid';
}

/** Converts an ISO timestamp to the value a datetime-local input expects (local time). */
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Form state for a new coupon, or for editing an existing row (amounts shown in rupees). */
export function couponToForm(row) {
  if (!row) {
    return {
      id: null,
      code: '',
      title: '',
      description: '',
      discount_type: 'percentage',
      discount_value: '10',
      discount_per_person: false,
      min_booking_inr: '0',
      max_discount_inr: '',
      starts_at: '',
      expires_at: '',
      usage_limit: '',
      per_user_limit: '1',
      eligible_trek_ids: [],
      is_active: false
    };
  }
  const fixed = row.discount_type === 'fixed';
  return {
    id: row.id,
    code: row.code || '',
    title: row.title || '',
    description: row.description || '',
    discount_type: row.discount_type || 'percentage',
    discount_value: String(fixed ? Math.round(Number(row.discount_value || 0) / 100) : Number(row.discount_value || 0)),
    discount_per_person: Boolean(row.discount_per_person),
    min_booking_inr: String(Math.round(Number(row.min_booking_paise || 0) / 100)),
    max_discount_inr: row.max_discount_paise != null ? String(Math.round(Number(row.max_discount_paise) / 100)) : '',
    starts_at: toLocalInput(row.starts_at),
    expires_at: toLocalInput(row.expires_at),
    usage_limit: row.usage_limit != null ? String(row.usage_limit) : '',
    per_user_limit: row.per_user_limit != null ? String(row.per_user_limit) : '',
    eligible_trek_ids: Array.isArray(row.eligible_destinations) ? row.eligible_destinations : [],
    is_active: Boolean(row.is_active)
  };
}

/** Checks the form before it is sent. Returns an error sentence, or null. The server repeats every check. */
export function validateCouponForm(form) {
  const code = String(form.code || '').trim().toUpperCase();
  if (!form.id && !COUPON_CODE_RE.test(code)) return 'Coupon code must be 3–32 letters, digits, hyphens or underscores.';
  const title = String(form.title || '').trim();
  if (title.length < 2 || title.length > 80) return 'Title must be 2–80 characters.';
  if (/[<>]/.test(title) || /[<>]/.test(String(form.description || ''))) return 'Title and description cannot contain < or >.';
  const value = toInt(form.discount_value);
  if (!Number.isFinite(value) || value < 1) return 'Discount value must be a whole number of at least 1.';
  if (form.discount_type === 'percentage' && value > 100) return 'A percentage discount cannot exceed 100.';
  for (const [key, label, min] of [
    ['min_booking_inr', 'Minimum booking amount', 0],
    ['max_discount_inr', 'Maximum discount', 1],
    ['usage_limit', 'Usage limit', 1],
    ['per_user_limit', 'Per-customer limit', 1]
  ]) {
    const n = toInt(form[key]);
    if (Number.isNaN(n)) return `${label} must be a whole number.`;
    if (n != null && n < min) return min === 0 ? `${label} cannot be negative.` : `${label} must be at least 1.`;
  }
  const starts = toIso(form.starts_at);
  const expires = toIso(form.expires_at);
  if (starts === 'invalid' || expires === 'invalid') return 'Enter valid start and expiry dates.';
  if (starts && expires && Date.parse(expires) <= Date.parse(starts)) return 'Expiry must be after the start date.';
  return null;
}

function payloadFromForm(form) {
  return {
    id: form.id || null,
    code: String(form.code || '').trim().toUpperCase(),
    title: String(form.title || '').trim(),
    description: String(form.description || '').trim() || null,
    discount_type: form.discount_type,
    discount_value: toInt(form.discount_value),
    discount_per_person: form.discount_type === 'fixed' && Boolean(form.discount_per_person),
    min_booking_inr: toInt(form.min_booking_inr) ?? 0,
    max_discount_inr: toInt(form.max_discount_inr),
    starts_at: toIso(form.starts_at),
    expires_at: toIso(form.expires_at),
    usage_limit: toInt(form.usage_limit),
    per_user_limit: toInt(form.per_user_limit),
    eligible_trek_ids: Array.isArray(form.eligible_trek_ids) ? form.eligible_trek_ids : [],
    is_active: Boolean(form.is_active)
  };
}

export async function saveCoupon(form) {
  return platformClient.repository.rpc('admin_save_coupon', { p_coupon: payloadFromForm(form) });
}

export async function setCouponActive(id, active) {
  return platformClient.repository.rpc('admin_set_coupon_active', { p_id: id, p_active: Boolean(active) });
}

/** Deletes an unused coupon; a used one is archived by the server. Returns the server's message. */
export async function deleteCoupon(id, confirmCode) {
  return platformClient.repository.rpc('admin_delete_coupon', { p_id: id, p_confirm_code: String(confirmCode || '') });
}

export async function couponUsage(id) {
  const rows = await platformClient.repository.rpc('admin_coupon_usage', { p_id: id });
  return Array.isArray(rows) ? rows : [];
}

export async function releaseCouponReservation(redemptionId, reason) {
  return platformClient.repository.rpc('admin_release_coupon_reservation', { p_redemption_id: redemptionId, p_reason: String(reason || '') });
}

/** active | scheduled | paused | expired | used_up | archived */
export function couponStatus(row, now = Date.now()) {
  if (!row) return 'paused';
  if (row.archived_at) return 'archived';
  if (row.expires_at && Date.parse(row.expires_at) <= now) return 'expired';
  if (row.usage_limit != null && Number(row.usage_count || 0) >= Number(row.usage_limit)) return 'used_up';
  if (!row.is_active) return 'paused';
  if (row.starts_at && Date.parse(row.starts_at) > now) return 'scheduled';
  return 'active';
}

export const COUPON_STATUS_LABELS = {
  active: 'Active',
  scheduled: 'Scheduled',
  paused: 'Paused',
  expired: 'Expired',
  used_up: 'Usage limit reached',
  archived: 'Archived'
};

/** Human summary of a coupon's discount, e.g. "Rs 1,501 off per person". */
export function describeDiscount(row) {
  if (!row) return '';
  if (row.discount_type === 'percentage') {
    const cap = row.max_discount_paise != null ? ` (up to ₹${Math.round(row.max_discount_paise / 100).toLocaleString('en-IN')})` : '';
    return `${row.discount_value}% off${cap}`;
  }
  const amount = `₹${Math.round(Number(row.discount_value || 0) / 100).toLocaleString('en-IN')}`;
  return row.discount_per_person ? `${amount} off per person` : `${amount} off per booking`;
}
