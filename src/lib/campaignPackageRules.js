// Campaign packages (with / without transport) — rules shared by the admin panel and the tests.
// Pure functions only (no network). The server (admin_save_campaign_package, staging step 90)
// applies the same rules again; the browser never decides what a customer pays.

export const PACKAGE_KEYS = ['with_transport', 'without_transport'];
export const PACKAGE_DEFAULT_LABELS = {
  with_transport: 'With transport',
  without_transport: 'Without transport (own travel)'
};

const MISSING_RPC = /could not find the function|PGRST202|function .* does not exist|schema cache/i;

export function isPackagesBackendMissing(err) {
  return Boolean(err) && (err.code === 'PGRST202' || err.code === '42883' || MISSING_RPC.test(String(err.message || '')));
}

function wholeRupees(raw, label, { min = 1, max = 10000000 } = {}) {
  const s = String(raw ?? '').trim();
  if (s === '') return { value: null };
  if (!/^\d+$/.test(s)) return { error: `${label}: whole rupees only.` };
  const n = Number(s);
  if (n < min || n > max) return { error: `${label}: between ${min} and ${max}.` };
  return { value: n };
}

function lines(raw, label, max = 30, len = 200) {
  const list = String(raw ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (list.length > max) return { error: `${label}: at most ${max} lines.` };
  if (list.some((x) => x.length > len || /[<>]/.test(x))) return { error: `${label}: each line up to ${len} characters, no < or >.` };
  return { value: list };
}

/** Form (strings) -> payload for admin_save_campaign_package. Mirrors the server rules. */
export function packagePayloadFromForm(form, { campaignSlug, trekId, packageKey, id = null }) {
  if (!PACKAGE_KEYS.includes(packageKey)) return { error: 'Unknown package.' };
  const list = wholeRupees(form.list_price_inr, 'Original price');
  if (list.error) return list;
  const camp = wholeRupees(form.campaign_price_inr, 'Campaign price');
  if (camp.error) return camp;
  const seats = wholeRupees(form.seat_limit, 'Seat limit', { min: 1, max: 500 });
  if (seats.error) return seats;
  const inc = lines(form.inclusions, 'Inclusions');
  if (inc.error) return inc;
  const exc = lines(form.exclusions, 'Exclusions');
  if (exc.error) return exc;
  const label = String(form.label ?? '').trim() || PACKAGE_DEFAULT_LABELS[packageKey];
  if (label.length < 3 || label.length > 80 || /[<>]/.test(label)) return { error: 'Label: 3 to 80 characters, no < or >.' };
  if (camp.value != null && list.value == null) return { error: 'Enter the original price before the campaign price.' };
  if (camp.value != null && camp.value >= list.value) return { error: 'The campaign price must be lower than the original price.' };
  const requiresCoupon = form.campaign_price_requires_coupon !== false;
  const couponEligible = Boolean(form.coupon_eligible);
  if (camp.value != null && requiresCoupon && !couponEligible) {
    return { error: 'This campaign price needs the coupon: allow the coupon on this package, or make the campaign price apply to everyone.' };
  }
  const enabled = Boolean(form.is_enabled);
  const open = Boolean(form.booking_open);
  if (open && (!enabled || list.value == null)) return { error: 'A package can open for booking only when it is shown and has an original price.' };
  const value = {
    package_key: packageKey, label, list_price_inr: list.value, campaign_price_inr: camp.value,
    coupon_eligible: couponEligible, campaign_price_requires_coupon: requiresCoupon, seat_limit: seats.value,
    booking_open: open, is_enabled: enabled, inclusions: inc.value, exclusions: exc.value
  };
  if (id) value.id = id; else { value.campaign_slug = campaignSlug; value.trek_id = trekId; }
  return { value };
}

/** Package row (from admin_get_campaign_packages) -> editable form strings. */
export function formFromPackage(pkg, packageKey) {
  return {
    label: pkg?.label ?? PACKAGE_DEFAULT_LABELS[packageKey],
    list_price_inr: pkg?.list_price_inr != null ? String(pkg.list_price_inr) : '',
    campaign_price_inr: pkg?.campaign_price_inr != null ? String(pkg.campaign_price_inr) : '',
    coupon_eligible: pkg ? Boolean(pkg.coupon_eligible) : true,
    campaign_price_requires_coupon: pkg ? pkg.campaign_price_requires_coupon !== false : true,
    seat_limit: pkg?.seat_limit != null ? String(pkg.seat_limit) : '',
    is_enabled: Boolean(pkg?.is_enabled),
    booking_open: Boolean(pkg?.booking_open),
    inclusions: Array.isArray(pkg?.inclusions) ? pkg.inclusions.join('\n') : '',
    exclusions: Array.isArray(pkg?.exclusions) ? pkg.exclusions.join('\n') : ''
  };
}

/** What a customer would pay per person, as the server computes it (for the admin preview only). */
export function describePackagePrice(form, couponCode) {
  const list = Number(form.list_price_inr) || null;
  const camp = Number(form.campaign_price_inr) || null;
  if (!list) return 'No price yet — the package cannot open.';
  if (!camp) return `Everyone pays ₹${list.toLocaleString('en-IN')} per person.`;
  if (form.campaign_price_requires_coupon !== false) {
    return `₹${list.toLocaleString('en-IN')} per person; ₹${camp.toLocaleString('en-IN')} with ${couponCode || 'the campaign coupon'} while the campaign runs.`;
  }
  return `Everyone pays ₹${camp.toLocaleString('en-IN')} per person while the campaign runs (original ₹${list.toLocaleString('en-IN')}).`;
}
