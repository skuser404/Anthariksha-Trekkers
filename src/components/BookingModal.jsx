import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { MessageCircle, Minus, Plus, Info, Tag, CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';
import { formatINR } from '../lib/treks.js';
import { useSession, displayName } from '../lib/auth.js';
import { fetchCustomerProfile } from '../lib/customer.js';
import { inrToPaise, formatPaise, validateCouponServer, submitBookingRequest } from '../lib/pricing.js';
import { TREK_LOCATIONS } from '../data/trekLocations.js';
import Modal from '../design/Modal.jsx';
import { FormField, FormInput, FormTextarea } from '../design/forms.jsx';
import { useContactChannels } from '../lib/cms.js';
import { POLICY_VERSIONS } from '../config/complianceConfig.js';
import { recordLegalAcceptances } from '../lib/privacy.js';
import { TrekGuidelinesSummary } from './TrekGuidelines.jsx';

// WhatsApp number comes from Website CMS → Site settings (useContactChannels).
const OPEN_EVENT = 'anth:open-booking';
const MIN_PEOPLE = 1;
const MAX_PEOPLE = 60;

/**
 * Open the booking popup from anywhere:
 *   openBooking({ id: 'kudremukh', name: 'Kudremukh Trek', price: 4499 })
 */
export function openBooking(trek) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: trek }));
}

const EMPTY = { name: '', phone: '', date: '', people: '2', pickup: '', notes: '' };
const today = () => new Date().toISOString().slice(0, 10);

function makeRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return '00000000-0000-4000-8000-000000000000'.replace(/0/g, () => Math.floor(Math.random() * 16).toString(16));
}

/**
 * Booking request + live integer-paise summary + server-validated coupon discount
 * + WhatsApp enquiry hand-off. Preserves enquiry status cleanly without simulating payment.
 */
export default function BookingModal() {
  const { user } = useSession();
  const { waNumber: WA_PHONE } = useContactChannels();
  const [trek, setTrek] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [requestId, setRequestId] = useState(null);

  const [couponInput, setCouponInput] = useState('');
  const [couponState, setCouponState] = useState({ busy: false, applied: null, message: null, error: null });
  const [submitBusy, setSubmitBusy] = useState(false);
  // Booking-time acceptance of the Terms and the Cancellation & Refund Policy. Always starts unticked.
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const policyRef = useRef(null);

  const nameRef = useRef(null);
  const phoneRef = useRef(null);

  useEffect(() => {
    const onOpen = (e) => {
      setForm(EMPTY);
      setErrors({});
      setCouponInput('');
      setCouponState({ busy: false, applied: null, message: null, error: null });
      setSubmitBusy(false);
      setPolicyAccepted(false);
      setRequestId(makeRequestId());
      setTrek(e.detail || null);

      if (user) {
        fetchCustomerProfile(user).then(({ profile }) => {
          setForm((prev) => ({
            ...prev,
            name: prev.name || displayName(user, profile),
            phone: prev.phone || profile?.phone || ''
          }));
        });
      }
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [user]);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const people = Math.min(MAX_PEOPLE, Math.max(MIN_PEOPLE, Number(form.people) || MIN_PEOPLE));
  const unitPriceInr = trek ? (trek.offerPrice != null && trek.price != null && trek.offerPrice < trek.price ? trek.offerPrice : trek.price) : null;
  const trekCategory = trek ? (TREK_LOCATIONS[trek.id]?.categories?.[0] || 'trekking') : 'trekking';

  const summary = useMemo(() => {
    if (unitPriceInr == null) {
      return { hasPrice: false, unitPaise: null, subtotalPaise: null, discountPaise: 0, finalPaise: null };
    }
    const unitPaise = inrToPaise(unitPriceInr);
    const subtotalPaise = unitPaise * people;
    const applied = couponState.applied;
    if (!applied || !applied.valid) {
      return { hasPrice: true, unitPaise, subtotalPaise, discountPaise: 0, finalPaise: subtotalPaise };
    }
    const discountPaise = applied.discount_paise || 0;
    const finalPaise = applied.final_amount_paise != null ? applied.final_amount_paise : Math.max(0, subtotalPaise - discountPaise);
    return { hasPrice: true, unitPaise, subtotalPaise, discountPaise, finalPaise };
  }, [unitPriceInr, people, couponState.applied]);

  // Re-validate active coupon on server whenever participant count changes
  const activeAppliedCode = couponState.applied?.coupon_code || null;
  useEffect(() => {
    if (!trek || !activeAppliedCode) return;
    let cancelled = false;
    validateCouponServer({
      trekId: trek.id,
      partySize: people,
      couponCode: activeAppliedCode,
      category: trekCategory
    }).then((res) => {
      if (cancelled) return;
      if (res.valid) {
        setCouponState((s) => ({ ...s, applied: res, message: res.message || 'Coupon applied successfully.', error: null }));
      } else {
        setCouponState((s) => ({ ...s, applied: null, message: null, error: res.message || 'Coupon no longer qualifies.' }));
      }
    });
    return () => { cancelled = true; };
  }, [people, trek, trekCategory, activeAppliedCode]);

  const setPeople = (n) => setForm((f) => ({ ...f, people: String(Math.min(MAX_PEOPLE, Math.max(MIN_PEOPLE, n))) }));

  async function applyCoupon() {
    if (!trek) return;
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      return setCouponState({ busy: false, applied: null, message: null, error: 'Enter a coupon code.' });
    }
    setCouponState({ busy: true, applied: null, message: null, error: null });
    const res = await validateCouponServer({
      trekId: trek.id,
      partySize: people,
      couponCode: code,
      category: trekCategory
    });
    if (res.valid) {
      setCouponInput(res.coupon_code || code);
      setCouponState({ busy: false, applied: res, message: res.message || 'Coupon applied successfully.', error: null });
    } else {
      setCouponState({ busy: false, applied: null, message: null, error: res.message || 'Invalid coupon code.' });
    }
  }

  function removeCoupon() {
    setCouponInput('');
    setCouponState({ busy: false, applied: null, message: null, error: null });
  }

  function validate() {
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Please enter your name.';
    if (form.phone.replace(/\D/g, '').length < 7) next.phone = 'Please enter a valid phone number.';
    if (form.date && form.date < today()) next.date = 'Pick today or a future date.';
    if (!policyAccepted) next.policy = 'Please read and accept the Terms & Conditions and the Cancellation & Refund Policy.';
    return next;
  }

  function submit(e) {
    e.preventDefault();
    if (submitBusy) return;
    const next = validate();
    setErrors(next);
    if (next.name) return nameRef.current?.focus();
    if (next.phone) return phoneRef.current?.focus();
    if (next.date) return;
    if (next.policy) return policyRef.current?.focus();

    const name = form.name.trim();
    const phone = form.phone.trim();
    const appliedCode = couponState.applied?.coupon_code || null;

    setSubmitBusy(true);
    submitBookingRequest({
      trekId: trek.id,
      fullName: name,
      phone,
      trekDate: form.date || null,
      partySize: people,
      pickupLocation: form.pickup.trim() || null,
      notes: form.notes.trim() || null,
      couponCode: appliedCode,
      category: trekCategory,
      clientRequestId: requestId
    })
      .then(() => {
        window.dispatchEvent(new CustomEvent('anth:booking-created'));
      })
      .catch((err) => {
        console.warn('[booking] server save skipped or failed:', err?.message);
      });

    // Signed-in customers: record which versions were accepted (user_legal_acceptances).
    // Guests have no account to attach it to; the versions are included in the WhatsApp message instead.
    if (user) {
      recordLegalAcceptances(user, [
        { document_type: 'terms', document_version: POLICY_VERSIONS.terms, source: 'booking' },
        { document_type: 'refund', document_version: POLICY_VERSIONS.refund, source: 'booking' }
      ]).catch((err) => {
        console.warn('[booking] policy acceptance not recorded:', err?.message);
      });
    }

    const lines = [
      `Hey Anthariksha! I'd like to book the ${trek.name}.`,
      '',
      `Name: ${name}`,
      `Contact: ${phone}`,
      `Date: ${form.date || 'Flexible'}`,
      `People: ${people}`,
      `Pickup: ${form.pickup.trim() || 'To be decided'}`
    ];
    if (form.notes.trim()) lines.push(`Notes: ${form.notes.trim()}`);
    lines.push(`Accepted: Terms ${POLICY_VERSIONS.terms}, Cancellation & Refund Policy ${POLICY_VERSIONS.refund}`);
    if (summary.hasPrice) {
      lines.push('', `Price per person: ${formatPaise(summary.unitPaise)}`);
      lines.push(`Subtotal (${people}): ${formatPaise(summary.subtotalPaise)}`);
      if (appliedCode && summary.discountPaise > 0) {
        lines.push(`Coupon (${appliedCode}): -${formatPaise(summary.discountPaise)}`);
      }
      lines.push(`Final Amount: ${formatPaise(summary.finalPaise)}`);
    }

    window.open(
      `https://wa.me/${WA_PHONE || ''}?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener'
    );
    setSubmitBusy(false);
    setTrek(null);
  }

  const discountDesc = couponState.applied
    ? couponState.applied.discount_type === 'percentage'
      ? `${couponState.applied.discount_value}%`
      : 'Fixed'
    : '';

  return (
    <AnimatePresence>
      {trek && (
        <Modal
          onClose={() => setTrek(null)}
          labelledBy="booking-title"
          describedBy="booking-note"
          initialFocusRef={nameRef}
          closeLabel="Close booking form"
        >
          <form onSubmit={submit} noValidate>
            <header className="px-5 sm:px-7 pt-6 pb-5 pr-16 border-b border-line bg-mist-50">
              <div className="eyebrow-brand">Request a booking</div>
              <h2 id="booking-title" className="serif mt-1.5 text-[26px] leading-tight font-medium text-forest-900">
                {trek.name}
              </h2>
              {unitPriceInr != null ? (
                <p className="mt-1.5 text-small text-muted">
                  Listed price <span className="font-bold text-forest-900">{formatINR(unitPriceInr)}</span> per person
                </p>
              ) : (
                <p className="mt-1.5 text-small text-muted">Price shared on WhatsApp</p>
              )}
            </header>

            <div className="px-5 sm:px-7 py-6 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
              <FormField id="bk-name" label="Full name" required error={errors.name} className="sm:col-span-2">
                <FormInput
                  ref={nameRef}
                  id="bk-name"
                  value={form.name}
                  onChange={set('name')}
                  maxLength={80}
                  placeholder="Your name"
                  autoComplete="name"
                  error={errors.name}
                />
              </FormField>

              <FormField id="bk-phone" label="Phone / WhatsApp" required error={errors.phone} hint="We reply on this number" className="sm:col-span-2">
                <FormInput
                  ref={phoneRef}
                  id="bk-phone"
                  type="tel"
                  inputMode="tel"
                  value={form.phone}
                  onChange={set('phone')}
                  maxLength={20}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  error={errors.phone}
                  hint="We reply on this number"
                />
              </FormField>

              <FormField id="bk-date" label="Preferred date" error={errors.date} hint="Leave empty if flexible">
                <FormInput
                  id="bk-date"
                  type="date"
                  value={form.date}
                  onChange={set('date')}
                  min={today()}
                  className="[color-scheme:light]"
                  error={errors.date}
                  hint="Leave empty if flexible"
                />
              </FormField>

              <div>
                <span id="bk-people-label" className="field-label">People</span>
                <div role="group" aria-labelledby="bk-people-label" className="flex h-12 items-center justify-between rounded-field border border-line-field bg-white px-1.5">
                  <button
                    type="button"
                    onClick={() => setPeople(people - 1)}
                    disabled={people <= MIN_PEOPLE}
                    aria-label="Fewer people"
                    className="h-9 w-9 grid place-items-center rounded-full text-forest-900 hover:bg-surface-green disabled:opacity-35 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
                  >
                    <Minus size={16} aria-hidden />
                  </button>
                  <output aria-live="polite" className="text-[16px] font-bold text-forest-900 tabular-nums">
                    {people} {people === 1 ? 'person' : 'people'}
                  </output>
                  <button
                    type="button"
                    onClick={() => setPeople(people + 1)}
                    disabled={people >= MAX_PEOPLE}
                    aria-label="More people"
                    className="h-9 w-9 grid place-items-center rounded-full text-forest-900 hover:bg-surface-green disabled:opacity-35 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
                  >
                    <Plus size={16} aria-hidden />
                  </button>
                </div>
              </div>

              <FormField id="bk-pickup" label="Pickup point in Bangalore" className="sm:col-span-2">
                <FormInput id="bk-pickup" value={form.pickup} onChange={set('pickup')} maxLength={120} placeholder="e.g. Majestic, Silk Board…" />
              </FormField>

              <FormField id="bk-notes" label="Additional requests" hint="Optional — questions, group details, dietary needs" className="sm:col-span-2">
                <FormTextarea
                  id="bk-notes"
                  value={form.notes}
                  onChange={set('notes')}
                  rows={2}
                  maxLength={500}
                  placeholder="Anything we should know?"
                  hint="Optional — questions, group details, dietary needs"
                />
              </FormField>

              {/* Coupon input & Server-validated Price Breakdown */}
              {summary.hasPrice && (
                <div className="sm:col-span-2 space-y-4">
                  <div className="rounded-card border border-line bg-mist-50 p-4">
                    <label htmlFor="bk-coupon" className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-forest-900 mb-2">
                      <Tag size={13} className="text-mountain-600" aria-hidden /> Have a discount coupon?
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="bk-coupon"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="ENTER COUPON CODE"
                        maxLength={32}
                        disabled={Boolean(couponState.applied) || couponState.busy}
                        className="flex-1 h-10 rounded-field border border-line-field bg-white px-3 text-[13.5px] font-semibold uppercase tracking-[0.06em] text-charcoal outline-none focus:border-mountain-600 focus:ring-2 focus:ring-mountain-600/20 disabled:bg-surface-stone"
                      />
                      {couponState.applied ? (
                        <button
                          type="button"
                          onClick={removeCoupon}
                          className="h-10 px-4 rounded-field border border-line-field bg-white text-[13px] font-bold text-error hover:bg-error-50 inline-flex items-center gap-1.5"
                        >
                          <X size={14} aria-hidden /> Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={applyCoupon}
                          disabled={couponState.busy}
                          className="h-10 px-4 rounded-field bg-forest-900 text-white text-[13px] font-bold hover:bg-forest-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {couponState.busy && <Loader2 size={14} className="animate-spin" aria-hidden />}
                          Apply
                        </button>
                      )}
                    </div>
                    {couponState.message && (
                      <p role="status" className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-mountain-700">
                        <CheckCircle2 size={14} aria-hidden /> {couponState.message}
                      </p>
                    )}
                    {couponState.error && (
                      <p role="alert" className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-error">
                        <AlertCircle size={14} aria-hidden /> {couponState.error}
                      </p>
                    )}
                  </div>

                  <div className="rounded-card border border-line bg-white p-4 space-y-2 text-[13.5px]" aria-label="Booking summary">
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">Booking Summary</div>
                    <div className="flex justify-between">
                      <span className="text-muted">Trek</span>
                      <span className="font-semibold text-forest-900">{trek.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Price per person</span>
                      <span className="font-semibold text-charcoal">{formatPaise(summary.unitPaise)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Participants</span>
                      <span className="font-semibold text-charcoal">{people}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Subtotal</span>
                      <span className="font-semibold text-charcoal">{formatPaise(summary.subtotalPaise)}</span>
                    </div>
                    {couponState.applied && summary.discountPaise > 0 && (
                      <>
                        <div className="flex justify-between text-mountain-700">
                          <span className="font-semibold">Coupon</span>
                          <span className="font-bold">{couponState.applied.coupon_code}</span>
                        </div>
                        <div className="flex justify-between text-mountain-700">
                          <span className="font-semibold">Discount ({discountDesc})</span>
                          <span className="font-bold">−{formatPaise(summary.discountPaise)}</span>
                        </div>
                      </>
                    )}
                    <div className="pt-2.5 border-t border-line flex justify-between items-baseline text-[16px] font-extrabold text-forest-900">
                      <span>Final Amount</span>
                      <span className="tabular-nums">{formatPaise(summary.finalPaise)}</span>
                    </div>
                  </div>

                  <TrekGuidelinesSummary trekId={trek.id} trekName={trek.name} />
                </div>
              )}
            </div>

            <footer className="sticky bottom-0 px-5 sm:px-7 pt-4 pb-5 border-t border-line bg-white">
              <label className="mb-3 flex items-start gap-2.5 text-[13px] leading-snug text-charcoal cursor-pointer">
                <input
                  ref={policyRef}
                  id="bk-policy-accept"
                  type="checkbox"
                  checked={policyAccepted}
                  onChange={(e) => { setPolicyAccepted(e.target.checked); setErrors((er) => ({ ...er, policy: undefined })); }}
                  aria-invalid={errors.policy ? 'true' : undefined}
                  aria-describedby={errors.policy ? 'bk-policy-error' : undefined}
                  className="mt-0.5 h-4 w-4 rounded border-line-field accent-forest-900 shrink-0"
                />
                <span>
                  I have read and agree to the{' '}
                  <Link to="/terms-and-conditions" target="_blank" rel="noopener" className="font-semibold text-sky-700 hover:underline">Terms &amp; Conditions</Link>{' '}
                  and the{' '}
                  <Link to="/cancellation-refund-policy" target="_blank" rel="noopener" className="font-semibold text-sky-700 hover:underline">Cancellation &amp; Refund Policy</Link>
                  . <span className="text-error">*</span>
                </span>
              </label>
              {errors.policy && <p id="bk-policy-error" role="alert" className="-mt-1 mb-3 text-[12.5px] font-semibold text-error">{errors.policy}</p>}
              <button type="submit" disabled={submitBusy} className="btn btn-primary btn-lg w-full">
                <MessageCircle size={18} aria-hidden /> Continue on WhatsApp
              </button>
              <p id="booking-note" className="mt-3 flex items-start gap-2 text-[12.5px] text-muted">
                <Info size={14} className="mt-[1px] shrink-0 text-sky-700" aria-hidden />
                This sends your request on WhatsApp. Nothing is paid or confirmed on this site — our team confirms availability with you on chat.
              </p>
            </footer>
          </form>
        </Modal>
      )}
    </AnimatePresence>
  );
}
