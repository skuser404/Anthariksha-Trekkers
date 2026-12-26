import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  MessageCircle,
  Minus,
  Plus,
  Info,
  Tag,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  FileDown,
  ShieldCheck,
  Calendar,
  ExternalLink,
  Mail,
} from 'lucide-react';
import { formatINR } from '../lib/treks.js';
import { useSession, displayName } from '../lib/auth.js';
import { fetchCustomerProfile } from '../lib/customer.js';
import { inrToPaise, formatPaise, validateCouponServer } from '../lib/pricing.js';
import { isLockedComingSoonTrek } from '../lib/pricingRules.js';
import { resolveTrekTransportOptions, calculateTransportVariantQuote, isTransportOptionBookable } from '../lib/transportOptions.js';
import {
  clearPendingBookingTrek,
  fetchBusinessBillingConfig,
  readPendingBookingTrek,
  savePendingBookingTrek,
  submitCustomerEnquiry,
} from '../lib/bookingService.js';
import { buildWhatsAppEnquiryUrl, WHATSAPP_API_STATUS, PAYMENT_GATEWAY_STATUS } from '../lib/integrations.js';
import { buildTemplateWhatsAppHandoffUrl } from '../lib/whatsappTemplates.js';
import { toE164, contactChoiceErrors } from '../lib/bookingRequest.js';
import { openCustomerAuthModal } from './CustomerAuthModal.jsx';
import Modal from '../design/Modal.jsx';
import { FormField, FormInput, FormTextarea } from '../design/forms.jsx';
import { useContactChannels } from '../lib/cms.js';
import { POLICY_VERSIONS } from '../config/complianceConfig.js';
import { recordLegalAcceptances, saveMarketingPreferences } from '../lib/privacy.js';
import { TrekGuidelinesSummary } from './TrekGuidelines.jsx';
import BookingDegradedBanner from './BookingDegradedBanner.jsx';
import {
  checkActionRateLimit,
  getProtectionSnapshot,
  subscribeProtectionState,
} from '../lib/protectionState.js';

const OPEN_EVENT = 'anth:open-booking';
const MIN_PEOPLE = 1;
const MAX_PEOPLE = 60;
const todayIso = () => new Date().toISOString().slice(0, 10);
const makeRequestId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `enq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function openBooking(trek) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: trek }));
}

const EMPTY_FORM = {
  customerName: '',
  customerEmail: '',
  contactPhone: '',
  departureDate: '',
  travellerCount: 2,
  pickupLocation: '',
  accommodationPref: 'standard_tent',
  transportPref: 'group_coach',
  packageVariant: 'with_transport',
  emergencyContact: '',
  preferredChannel: 'whatsapp',
  whatsappCountryCode: '+91',
  whatsappNumber: '',
  specialRequests: '',
  travellers: [
    { full_name: '', age: '', gender: '' },
    { full_name: '', age: '', gender: '' },
  ],
};

function resizeTravellers(list, count, primaryName = '') {
  const next = Array.isArray(list) ? list.slice(0, count) : [];
  while (next.length < count) {
    next.push({
      full_name: next.length === 0 && primaryName ? primaryName : '',
      age: '',
      gender: '',
    });
  }
  return next;
}

export default function BookingModal() {
  const { user, ready } = useSession();
  const { waNumber: WA_PHONE } = useContactChannels();

  const [trek, setTrek] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [authBanner, setAuthBanner] = useState('');
  const [business, setBusiness] = useState(null);

  const [couponInput, setCouponInput] = useState('');
  const [couponState, setCouponState] = useState({ busy: false, applied: null, message: null, error: null });

  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [protection, setProtection] = useState(() => getProtectionSnapshot());

  useEffect(() => subscribeProtectionState(setProtection), []);
  const [requestId, setRequestId] = useState(makeRequestId);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  // Essential booking messages on WhatsApp: separate from offers (whatsappOptIn), never pre-ticked.
  const [whatsappServiceConsent, setWhatsappServiceConsent] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const seededForRef = useRef('');
  const inFlightRef = useRef(false);
  const [submitted, setSubmitted] = useState(null);

  const nameRef = useRef(null);
  const userRef = useRef(user);
  userRef.current = user;

  const isTrekUnavailable = (candidate) =>
    Boolean(
      isLockedComingSoonTrek(candidate?.id) ||
      isLockedComingSoonTrek(candidate?.slug) ||
      candidate?.availabilityStatus === 'coming_soon' ||
      candidate?.availability_status === 'coming_soon' ||
      candidate?.availabilityStatus === 'closed' ||
      candidate?.availability_status === 'closed' ||
      candidate?.bookable === false ||
      candidate?.bookingAllowed === false ||
      candidate?.isOpen === false ||
      candidate?.is_open === false
    );

  const hydrateAndOpenForTrek = (selectedTrek, justAuthenticated = false) => {
    if (isTrekUnavailable(selectedTrek)) {
      clearPendingBookingTrek();
      return;
    }
    setTrek(selectedTrek);
    setSubmitted(null);
    setSubmitError('');
    setErrors({});
    setCouponInput(selectedTrek?.prefilledCoupon || '');
    setCouponState({ busy: false, applied: null, message: null, error: null });
    setPolicyAccepted(false);
    setRequestId(makeRequestId());
    setPrivacyAccepted(false);
    setWhatsappOptIn(false);
    setWhatsappServiceConsent(false);
    const defaultVar = selectedTrek?.packageVariant === 'without_transport' ? 'without_transport' : 'with_transport';
    setForm((prev) => ({
      ...prev,
      packageVariant: defaultVar,
      transportPref: defaultVar === 'without_transport' ? 'self_arrival' : 'group_coach',
    }));
    setAuthBanner(
      justAuthenticated
        ? `Signed in successfully${userRef.current?.email ? ` as ${userRef.current.email}` : ''}. Complete your enquiry details below.`
        : ''
    );
    clearPendingBookingTrek();
  };

  // Gate unauthenticated clicks -> CustomerAuthModal while preserving trek selection
  useEffect(() => {
    const onOpen = (e) => {
      const detail = e.detail || {};
      if (isTrekUnavailable(detail)) {
        clearPendingBookingTrek();
        return;
      }
      const currentUser = userRef.current;
      if (!currentUser || currentUser.is_anonymous) {
        savePendingBookingTrek(detail);
        openCustomerAuthModal({ trek: detail });
        return;
      }
      hydrateAndOpenForTrek(detail, Boolean(detail.authenticatedJustNow));
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // Auto-resume intended trek enquiry after Google OAuth redirect back to the trek page
  useEffect(() => {
    if (!ready || !user || user.is_anonymous || trek) return;
    const pending = readPendingBookingTrek();
    if (pending) {
      hydrateAndOpenForTrek(pending, true);
    }
  }, [ready, user, trek]);

  // Prefill signed-in customer profile + load business config
  useEffect(() => {
    if (!trek || !user) return undefined;
    let alive = true;
    const defaultDate =
      Array.isArray(trek.departures) && trek.departures[0]?.date
        ? String(trek.departures[0].date).slice(0, 10)
        : '';

    const seedName = displayName(user) || '';
    const seedEmail = user.email || '';

    const intendedVar = trek?.packageVariant === 'without_transport' ? 'without_transport' : 'with_transport';
    const seedKey = `${trek.id || ''}:${trek.packageVariant || ''}:${user.id || ''}`;
    const shouldReset = seededForRef.current !== seedKey;
    seededForRef.current = seedKey;
    if (shouldReset) {
      setForm(() => ({
        ...EMPTY_FORM,
        customerName: seedName,
        customerEmail: seedEmail,
        departureDate: defaultDate,
        packageVariant: intendedVar,
        transportPref: intendedVar === 'without_transport' ? 'self_arrival' : 'group_coach',
        travellers: resizeTravellers(EMPTY_FORM.travellers, EMPTY_FORM.travellerCount, seedName),
      }));
    }

    Promise.all([fetchCustomerProfile(user).catch(() => null), fetchBusinessBillingConfig()]).then(
      ([prof, biz]) => {
        if (!alive) return;
        if (biz) setBusiness(biz);
        const fullName = prof?.full_name || seedName;
        const phone = prof?.phone ? String(prof.phone).replace(/^\+91/, '') : '';
        const emergency = prof?.emergency_contact || '';
        setForm((prev) => ({
          ...prev,
          customerName: prev.customerName || fullName,
          customerEmail: prev.customerEmail || prof?.email || seedEmail,
          contactPhone: prev.contactPhone || phone,
          emergencyContact: prev.emergencyContact || emergency,
          travellers: resizeTravellers(prev.travellers, prev.travellerCount, prev.customerName || fullName),
        }));
      }
    );
    return () => {
      alive = false;
    };
  }, [trek, user?.id]);

  const setField = (key) => (e) => {
    const val = e.target.value;
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'customerName' && prev.travellers?.[0] && !prev.travellers[0].full_name) {
        const list = [...prev.travellers];
        list[0] = { ...list[0], full_name: val };
        next.travellers = list;
      }
      return next;
    });
    setErrors((er) => ({ ...er, [key]: undefined }));
    if (key === 'departureDate') {
      setCouponState((prev) => (prev.applied ? { busy: false, applied: null, message: 'Departure date changed — re-apply coupon to recalculate.', error: null } : prev));
    }
  };

  const setPeopleCount = (n) => {
    const count = Math.max(MIN_PEOPLE, Math.min(MAX_PEOPLE, Number(n) || 1));
    setForm((prev) => ({
      ...prev,
      travellerCount: count,
      travellers: resizeTravellers(prev.travellers, count, prev.customerName),
    }));
    // Reset any stale coupon discount when party size changes so customer re-verifies with server
    setCouponState((prev) => (prev.applied ? { busy: false, applied: null, message: 'Party size changed — re-apply coupon to recalculate.', error: null } : prev));
  };

  const updateTraveller = (idx, field, val) => {
    setForm((prev) => {
      const next = [...(prev.travellers || [])];
      next[idx] = { ...(next[idx] || {}), [field]: val };
      return { ...prev, travellers: next };
    });
  };

  // Universal With Transport vs Without Transport options across EVERY active trek.
  // Never invents a rupee: unconfigured Without-Transport fare remains null ("Confirmed on enquiry").
  const supportsVariants = true;
  const transportOptions = useMemo(
    () => (trek ? resolveTrekTransportOptions(trek, trek?.pricing || null) : null),
    [trek]
  );
  const activeOptionKey = form.packageVariant === 'without_transport' ? 'without_transport' : 'with_transport';
  const activeOption = transportOptions?.[activeOptionKey] || null;
  const activeOptionBookable = isTransportOptionBookable(activeOption);
  const variantUnitInr = activeOption?.priceConfigured && activeOption?.available !== false
    ? Math.round(activeOption.pricePaise / 100)
    : null;
  const quote = useMemo(() => {
    const q = calculateTransportVariantQuote({
      option: activeOption,
      travellerCount: form.travellerCount,
      additionalPaise: Number(trek?.pricing?.additionalChargesPaise || 0),
      taxRateBps: Number(trek?.pricing?.taxRateBps || 0),
      couponResult: couponState.applied
    });
    return { ...q, hasPrice: q.priceConfigured };
  }, [activeOption, form.travellerCount, trek?.pricing?.additionalChargesPaise, trek?.pricing?.taxRateBps, couponState.applied]);

  async function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponState({ busy: false, applied: null, message: null, error: 'Enter a coupon code.' });
      return;
    }
    setCouponState({ busy: true, applied: null, message: null, error: null });
    const res = await validateCouponServer({
      couponCode: code,
      trekId: trek?.id,
      partySize: form.travellerCount,
      category: trek?.experienceCategory || 'trekking',
      variant: supportsVariants ? form.packageVariant : null,
      departureDate: form.departureDate || null,
    });
    if (!res.valid) {
      setCouponState({
        busy: false,
        applied: null,
        message: null,
        error: res.message || res.error || 'Coupon code is not valid or has expired.',
      });
      return;
    }
    if (res.reason === 'coupon_not_needed') {
      setCouponState({
        busy: false,
        applied: null,
        message: res.message || 'The campaign price already applies; no coupon is needed.',
        error: null,
      });
      return;
    }
    const discountDisplay = res.discount_paise != null ? formatPaise(res.discount_paise) : '₹0';
    setCouponState({
      busy: false,
      applied: res,
      message: `${res.coupon_code || code} applied to indicative quote (−${discountDisplay})`,
      error: null,
    });
  }

  function validateForm() {
    const next = {};
    if (form.customerName.trim().length < 2) next.customerName = 'Enter the lead customer name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim())) {
      next.customerEmail = 'Verified email address is required.';
    }
    const digits = form.contactPhone.replace(/[^\d]/g, '');
    if (digits.length < 10) next.contactPhone = 'Enter a valid 10-digit mobile number.';
    // Same phone rule as the server (+91 and 10 digits starting 6–9 for India).
    Object.assign(next, contactChoiceErrors(form, { serviceConsent: whatsappServiceConsent }));
    if (form.preferredChannel !== 'whatsapp' && form.whatsappNumber.trim()) {
      const waCheck = toE164(form.whatsappNumber.trim(), form.whatsappCountryCode || '+91');
      if (!waCheck.valid) next.whatsappNumber = waCheck.error;
    }
    if (!form.departureDate) next.departureDate = 'Select your preferred departure date.';
    else if (form.departureDate < todayIso()) next.departureDate = 'Choose today or an upcoming departure date.';
    if (Array.isArray(form.travellers)) {
      const missingName = form.travellers.some((tr) => String(tr?.full_name || '').trim().length < 2);
      const badAge = form.travellers.some((tr) => {
        if (tr?.age === '' || tr?.age == null) return false;
        const n = Number(tr.age);
        return !Number.isFinite(n) || n < 5 || n > 90;
      });
      if (missingName) next.travellers = 'Enter the full name for each listed traveller.';
      else if (badAge) next.travellers = 'Traveller age must be between 5 and 90 years.';
    }
    if (!form.pickupLocation.trim()) next.pickupLocation = 'Enter your preferred pickup location.';
    if (!form.emergencyContact.trim()) next.emergencyContact = 'Emergency contact name & phone is required.';
    if (!policyAccepted) next.policy = 'Please agree to Terms & Conditions and Cancellation Policy.';
    if (!privacyAccepted) next.privacyAccepted = 'Please acknowledge the Privacy Notice.';

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    if (trek?.availabilityStatus === 'closed' || trek?.availabilityStatus === 'coming_soon' || trek?.bookingAllowed === false) {
      setSubmitError(
        trek?.availabilityStatus === 'closed'
          ? 'Bookings are currently closed for this trip.'
          : 'This trip is marked Coming Soon; bookings are not open yet.'
      );
      return;
    }
    if (!activeOptionBookable) {
      setSubmitError(
        activeOption?.available === false
          ? `${activeOption?.label || 'This package option'} is currently unavailable.`
          : `${activeOption?.label || 'This package option'} pricing is not configured yet (On enquiry). Please select With Transport or contact our team.`
      );
      return;
    }
    if (inFlightRef.current || submitBusy) return;
    const rateGate = checkActionRateLimit({ action: 'booking_submit' });
    if (!rateGate.allowed) {
      setSubmitError(rateGate.message || 'Online booking is temporarily busy. Please try again shortly.');
      return;
    }
    if (!validateForm()) return;
    inFlightRef.current = true;
    setSubmitBusy(true);
    setSubmitError('');
    try {
      const waCheck =
        form.preferredChannel === 'whatsapp'
          ? toE164(form.whatsappNumber.trim() || form.contactPhone.trim(), form.whatsappCountryCode || '+91')
          : null;
      // Channel, WhatsApp number and consents travel as separate fields (bookingRequest.js);
      // special requests keep only what the customer typed.

      // Record legal acceptances prior to submitting enquiry (required by test:site contract;
      // long-term improvement: move into a single atomic server RPC transaction).
      await recordLegalAcceptances(user, [
        { document_type: 'terms', document_version: POLICY_VERSIONS.terms, source: 'booking' },
        { document_type: 'refund', document_version: POLICY_VERSIONS.refund, source: 'booking' },
        { document_type: 'privacy', document_version: POLICY_VERSIONS.privacy, source: 'booking' },
      ]);
      const res = await submitCustomerEnquiry({
        user,
        trek: {
          ...trek,
          // Always pass the verified unit price for the SELECTED option only (never leak With-Transport onto Without-Transport).
          priceInr: activeOption?.priceConfigured ? Math.round(activeOption.pricePaise / 100) : null,
          // Read-only reference used strictly after server response to notify user if price changed mid-checkout.
          displayedUnitPricePaise: activeOption?.priceConfigured ? Math.round(activeOption.pricePaise) : null,
          packageOptionBookable: activeOptionBookable,
        },
        form,
        business,
        clientRequestId: requestId,
        contact: { serviceConsent: whatsappServiceConsent, marketingConsent: whatsappOptIn },
        // Only the code is sent; the server re-checks it and calculates the price itself.
        couponCode: couponState.applied ? (couponState.applied.coupon_code || couponInput.trim().toUpperCase()) : null,
      });
      if (whatsappOptIn) {
        saveMarketingPreferences(user, {
          travel_updates: true,
          trekking_offers: true,
          source: 'booking_whatsapp_optin',
        }).catch(() => {});
      }
      setSubmitted({
        ...res,
        preferredChannel: form.preferredChannel,
        packageVariant: supportsVariants ? form.packageVariant : null,
        resolvedWhatsApp: waCheck?.e164 || null,
      });
    } catch (err) {
      setSubmitError(err?.message || 'Unable to submit enquiry. Please review your details.');
    } finally {
      inFlightRef.current = false;
      setSubmitBusy(false);
    }
  }

  const closeAll = () => {
    if (submitBusy) return;
    clearPendingBookingTrek();
    setTrek(null);
    setSubmitted(null);
  };

  const whatsappUrl = submitted
    ? buildTemplateWhatsAppHandoffUrl(WA_PHONE, 'cust_new_enquiry_ack', {
        customer_name: form.customerName.trim(),
        booking_reference: submitted.enquiry_ref,
        trek_name: trek?.name || trek?.title,
        departure_date: form.departureDate,
        participant_count: form.travellerCount,
        booking_status: 'enquiry_pending_review',
        support_number: WA_PHONE || '',
      }) || buildWhatsAppEnquiryUrl(WA_PHONE, {
        enquiryRef: submitted.enquiry_ref,
        customerName: form.customerName.trim(),
        trekName: trek?.name || trek?.title,
        departureDate: form.departureDate,
        travellerCount: form.travellerCount,
        contactPhone: form.contactPhone.trim(),
        customerEmail: form.customerEmail.trim(),
      })
    : '';

  return (
    <AnimatePresence>
      {trek && (
        <Modal onClose={closeAll} labelledBy="bk-title" initialFocusRef={nameRef} size="lg">
          <header className="px-5 sm:px-7 pt-6 pb-4 border-b border-line bg-white flex items-start justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                {submitted ? 'Enquiry Acknowledgement' : 'Customer Trek Booking Enquiry'}
              </div>
              <h2 id="bk-title" className="text-[20px] sm:text-[22px] font-extrabold text-forest-900 mt-0.5">
                {trek.name || trek.title}
              </h2>
              <p className="text-[12.5px] text-muted mt-0.5">
                {variantUnitInr != null
                  ? `${formatINR(variantUnitInr)} per person (${activeOptionKey === 'without_transport' ? 'Without Transport' : 'With Transport'})`
                  : `${activeOptionKey === 'without_transport' ? 'Without Transport — ' : ''}Price confirmed upon admin review`}
              </p>
            </div>
            <button
              type="button"
              onClick={closeAll}
              aria-label="Close booking enquiry modal"
              className="h-9 w-9 grid place-items-center rounded-full text-muted hover:bg-mist-50 hover:text-charcoal"
            >
              <X size={18} aria-hidden />
            </button>
          </header>

          {submitted ? (
            <div className="p-5 sm:px-7 sm:py-6 space-y-5 bg-white text-charcoal">
              <div className="rounded-card border border-emerald-500/35 bg-emerald-50 p-4 space-y-2">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-2 text-[14px] font-extrabold text-emerald-950">
                    <CheckCircle2 size={18} className="text-emerald-700" aria-hidden />
                    Enquiry Submitted — Pending Admin Review
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-500/30 text-[12px] font-mono font-bold text-forest-900">
                    {submitted.enquiry_ref}
                  </span>
                </div>
                <p className="text-[13px] text-emerald-900 leading-relaxed">
                  Your enquiry has been safely saved. <strong>This is NOT a confirmed ticket and no payment has been charged.</strong>{' '}
                  Our coordinator will review seat availability and issue a Booking ID &amp; invoice manually after approval.
                </p>
                <p className="text-[12px] text-emerald-800">
                  Preferred follow-up channel:{' '}
                  <strong>
                    {submitted.preferredChannel === 'whatsapp'
                      ? `WhatsApp (${submitted.resolvedWhatsApp || form.contactPhone})`
                      : `Email (${form.customerEmail})`}
                  </strong>{' '}
                  {submitted.packageVariant && (
                    <>
                      · Package Option:{' '}
                      <strong>{submitted.packageVariant === 'without_transport' ? 'Without Transport' : 'With Transport'}</strong>{' '}
                    </>
                  )}
                  {submitted.quote?.final_amount_paise != null && (
                    <>
                      · Server-Verified Quote:{' '}
                      <strong>{formatPaise(submitted.quote.final_amount_paise)}</strong>{' '}
                    </>
                  )}
                  · Email log:{' '}
                  <strong>
                    {submitted.emailStatus?.deliveryStatus === 'sent'
                      ? `Sent to ${form.customerEmail}`
                      : submitted.emailStatus?.deliveryStatus === 'failed'
                        ? 'Delivery temporarily unavailable (enquiry saved safely)'
                        : 'Logged safely in Email Queue (awaiting live mail provider setup)'}
                  </strong>
                </p>
                {submitted.priceChanged && submitted.authoritativeUnitPricePaise != null && (
                  <p role="status" className="text-[12px] font-semibold text-sky-950 bg-sky-50 border border-sky-300/70 rounded-lg px-3 py-2">
                    Price notice: The latest server tariff ({formatPaise(submitted.authoritativeUnitPricePaise)} per person) replaced the previously displayed fare ({formatPaise(submitted.previousUnitPricePaise)}). Your acknowledgement PDF reflects the authoritative server quote.
                  </p>
                )}
                {submitted.contactSaved === false && (
                  <p role="status" className="text-[12px] font-semibold text-amber-900 bg-amber-50 border border-amber-300/70 rounded-lg px-3 py-2">
                    Note: Your enquiry is saved, but your follow-up channel preference could not be recorded automatically. Please mention your preferred channel if our team contacts you.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const { triggerPdfDownload } = await import('../lib/pdfDocument.js');
                    triggerPdfDownload(submitted.pdfResult);
                  }}
                  className="h-11 px-4 rounded-field border border-line-field bg-white font-bold text-[13.5px] text-forest-900 hover:bg-mist-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileDown size={16} aria-hidden />
                  Download Enquiry PDF Acknowledgement
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary h-11 inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle size={17} aria-hidden />
                  <span>Continue on WhatsApp</span>
                  <ExternalLink size={14} aria-hidden />
                </a>
              </div>

              <div className="rounded-card border border-line bg-mist-50 p-3.5 text-[12px] text-muted space-y-1">
                <p>
                  <strong>WhatsApp Notice:</strong> Clicking Continue on WhatsApp opens an official WhatsApp chat draft in a new tab.
                  Opening WhatsApp does not confirm automatic delivery. ({WHATSAPP_API_STATUS.statusLabel}.)
                </p>
                <p>
                  <strong>Payment Notice:</strong> {PAYMENT_GATEWAY_STATUS.statusLabel}. Do not transfer funds to unverified numbers.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-line">
                <Link
                  to="/my-bookings"
                  onClick={closeAll}
                  className="text-[13px] font-bold text-mountain-700 hover:underline"
                >
                  Track this enquiry in My Bookings →
                </Link>
                <button
                  type="button"
                  onClick={closeAll}
                  className="px-4 py-2 rounded-field bg-forest-900 text-white text-[13px] font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="bg-white text-charcoal">
              <div className="p-5 sm:px-7 sm:py-6 space-y-5 max-h-[min(68dvh,calc(100dvh-13rem))] overflow-y-auto">
                {authBanner && (
                  <div role="status" className="rounded-card border border-emerald-500/35 bg-emerald-50 px-4 py-3 text-[12.5px] font-medium text-emerald-950 flex items-center gap-2">
                    <ShieldCheck size={16} className="text-emerald-700 shrink-0" aria-hidden />
                    <span>{authBanner}</span>
                  </div>
                )}

                <BookingDegradedBanner />

                <div className="rounded-card border border-sky-500/25 bg-sky-50 px-4 py-3 text-[12.5px] text-sky-950 flex items-start gap-2.5">
                  <Info size={16} className="text-sky-700 shrink-0 mt-0.5" aria-hidden />
                  <span>
                    Enquiry submissions do <strong>not</strong> reserve confirmed tickets or charge payments online. Final confirmation &amp; Booking ID are issued after coordinator review.
                  </span>
                </div>

                {/* Primary Customer & Contact */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField id="bk-name" label="Customer Name" required error={errors.customerName}>
                    <FormInput
                      ref={nameRef}
                      id="bk-name"
                      value={form.customerName}
                      onChange={setField('customerName')}
                      placeholder="Full name"
                    />
                  </FormField>

                  <FormField id="bk-email" label="Registered Email Address" required error={errors.customerEmail}>
                    <FormInput
                      id="bk-email"
                      type="email"
                      value={form.customerEmail}
                      onChange={setField('customerEmail')}
                      readOnly={Boolean(user?.email)}
                      className={user?.email ? 'bg-mist-50 text-muted' : ''}
                    />
                  </FormField>

                  <FormField id="bk-phone" label="Contact / WhatsApp Number" required error={errors.contactPhone}>
                    <FormInput
                      id="bk-phone"
                      type="tel"
                      value={form.contactPhone}
                      onChange={setField('contactPhone')}
                      placeholder="+91 98XXXXXXXX"
                    />
                  </FormField>

                  <FormField id="bk-emergency" label="Emergency Contact (Name & Phone)" required error={errors.emergencyContact}>
                    <FormInput
                      id="bk-emergency"
                      value={form.emergencyContact}
                      onChange={setField('emergencyContact')}
                      placeholder="e.g. Priya Rao (+91 98...)"
                    />
                  </FormField>
                </div>

                {/* Departure & Travellers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-line">
                  <FormField id="bk-date" label="Selected Departure Date" required error={errors.departureDate}>
                    <div className="space-y-2">
                      {Array.isArray(trek.departures) && trek.departures.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {trek.departures.slice(0, 4).map((dep) => {
                            const d = String(dep.date || dep).slice(0, 10);
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => {
                                  setForm((p) => ({ ...p, departureDate: d }));
                                  setErrors((er) => ({ ...er, departureDate: undefined }));
                                  if (form.departureDate !== d) {
                                    setCouponState((prev) => (prev.applied ? { busy: false, applied: null, message: 'Departure date changed — re-apply coupon to recalculate.', error: null } : prev));
                                  }
                                }}
                                className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border cursor-pointer ${
                                  form.departureDate === d
                                    ? 'bg-forest-900 text-white border-forest-900'
                                    : 'bg-mist-50 text-forest-900 border-line hover:border-mountain-600'
                                }`}
                              >
                                <Calendar size={11} className="inline mr-1" />
                                {d}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <FormInput
                        id="bk-date"
                        type="date"
                        min={todayIso()}
                        value={form.departureDate}
                        onChange={setField('departureDate')}
                      />
                    </div>
                  </FormField>

                  <div>
                    <span className="field-label">Number of Travellers *</span>
                    <div className="flex h-11 items-center justify-between rounded-field border border-line-field bg-white px-2">
                      <button
                        type="button"
                        onClick={() => setPeopleCount(form.travellerCount - 1)}
                        disabled={form.travellerCount <= MIN_PEOPLE}
                        aria-label="Decrease travellers"
                        className="h-8 w-8 grid place-items-center rounded-full text-forest-900 hover:bg-mist-50 disabled:opacity-35"
                      >
                        <Minus size={15} />
                      </button>
                      <span className="font-bold text-[15px] text-forest-900 tabular-nums">
                        {form.travellerCount} {form.travellerCount === 1 ? 'Traveller' : 'Travellers'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPeopleCount(form.travellerCount + 1)}
                        disabled={form.travellerCount >= MAX_PEOPLE}
                        aria-label="Increase travellers"
                        className="h-8 w-8 grid place-items-center rounded-full text-forest-900 hover:bg-mist-50 disabled:opacity-35"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Traveller Roster */}
                <div className="rounded-card border border-line bg-mist-50 p-3.5 space-y-2.5">
                  <div className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-forest-900">
                    Traveller Details (Age &amp; Roster for Activity Eligibility)
                  </div>
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {form.travellers.map((tr, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder={`Traveller ${idx + 1} Full Name`}
                          value={tr.full_name}
                          onChange={(e) => updateTraveller(idx, 'full_name', e.target.value)}
                          className="col-span-6 h-9 px-2.5 rounded-field border border-line-field bg-white text-[13px]"
                        />
                        <input
                          type="number"
                          min={5}
                          max={90}
                          placeholder="Age"
                          value={tr.age}
                          onChange={(e) => updateTraveller(idx, 'age', e.target.value)}
                          className="col-span-3 h-9 px-2.5 rounded-field border border-line-field bg-white text-[13px]"
                        />
                        <select
                          value={tr.gender}
                          onChange={(e) => updateTraveller(idx, 'gender', e.target.value)}
                          className="col-span-3 h-9 px-2 rounded-field border border-line-field bg-white text-[13px]"
                        >
                          <option value="">Gender</option>
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="Non-binary">Other</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Universal Package Variant Selector (With Transport vs Without Transport) */}
                {supportsVariants && transportOptions && (
                  <div className="rounded-card border border-line bg-mist-50 p-4 space-y-2.5" data-testid="booking-package-variant-selector">
                    <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-forest-900">
                      Choose Your Package · Package Transport Variant *
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[transportOptions.with_transport, transportOptions.without_transport].map((opt) => {
                        const active = activeOptionKey === opt.key;
                        const disabled = opt.available === false;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            disabled={disabled}
                            aria-pressed={active}
                            data-testid={`booking-variant-${opt.key}`}
                            onClick={() => {
                              setForm((prev) => ({
                                ...prev,
                                packageVariant: opt.key,
                                transportPref: opt.transportPref,
                              }));
                              setCouponState({ busy: false, applied: null, message: null, error: null });
                            }}
                            className={`p-3 rounded-field border text-left transition-colors ${
                              disabled
                                ? 'bg-mist-50 text-muted border-line opacity-60 cursor-not-allowed'
                                : active
                                  ? 'bg-forest-900 text-white border-forest-900 shadow-sm'
                                  : 'bg-white text-charcoal border-line-field hover:border-forest-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-extrabold">{opt.label}</span>
                              <span className={`text-[12.5px] font-bold tabular-nums ${active ? 'text-sand-100' : 'text-forest-900'}`}>
                                {disabled ? 'Unavailable' : opt.priceConfigured ? formatPaise(opt.pricePaise) : 'On enquiry'}
                              </span>
                            </div>
                            <div className={`text-[11px] mt-0.5 ${active ? 'text-sand-100/80' : 'text-muted'}`}>{opt.shortDesc}</div>
                          </button>
                        );
                      })}
                    </div>
                    {activeOption && (
                      <p className="text-[11.5px] text-muted leading-snug">
                        {activeOption.details}
                      </p>
                    )}
                  </div>
                )}

                {/* Pickup, Accommodation & Transport Preferences */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <FormField
                    id="bk-pickup"
                    label={activeOptionKey === 'without_transport' ? 'Reporting / Base Arrival Point' : 'Pickup Location'}
                    required
                    error={errors.pickupLocation}
                  >
                    <FormInput
                      id="bk-pickup"
                      value={form.pickupLocation}
                      onChange={setField('pickupLocation')}
                      placeholder={activeOptionKey === 'without_transport' ? 'e.g. Base Camp / Trailhead (self-arrival)' : 'e.g. Majestic / Mysore Rd'}
                    />
                  </FormField>

                  <FormField id="bk-accom" label="Accommodation Preference">
                    <select
                      id="bk-accom"
                      value={form.accommodationPref}
                      onChange={setField('accommodationPref')}
                      className="w-full h-11 px-3 rounded-field border border-line-field bg-white text-[13.5px] text-charcoal"
                    >
                      <option value="standard_tent">Shared Camping / Base Camp</option>
                      <option value="homestay_dorm">Homestay Dormitory</option>
                      <option value="private_room">Private Room (If Available)</option>
                      <option value="no_preference">No Preference</option>
                    </select>
                  </FormField>

                  <FormField id="bk-transport" label="Transport Preference">
                    <select
                      id="bk-transport"
                      value={activeOptionKey === 'without_transport' ? 'self_arrival' : form.transportPref}
                      disabled={activeOptionKey === 'without_transport'}
                      onChange={setField('transportPref')}
                      className="w-full h-11 px-3 rounded-field border border-line-field bg-white text-[13.5px] text-charcoal disabled:bg-mist-50 disabled:text-muted"
                    >
                      <option value="group_coach">Group Tempo / Coach</option>
                      <option value="self_arrival">Own Vehicle / Base Arrival</option>
                      <option value="train_flight_assist">Need Rail/Air Transfer Info</option>
                    </select>
                  </FormField>
                </div>

                <FormField id="bk-notes" label="Special Requests / Dietary / Medical Notes">
                  <FormTextarea
                    id="bk-notes"
                    rows={2}
                    value={form.specialRequests}
                    onChange={setField('specialRequests')}
                    placeholder="Jain/vegetarian meals, altitude notes, pickup timing questions…"
                  />
                </FormField>

                {/* Follow-up Channel Selector: WhatsApp vs Email */}
                <div className="rounded-card border border-line bg-mist-50 p-4 space-y-3">
                  <div>
                    <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-forest-900">
                      Preferred Follow-Up Channel *
                    </div>
                    <p className="text-[12px] text-muted mt-0.5">
                      Choose how our coordinator should follow up on availability, pickup timings, and confirmation.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, preferredChannel: 'whatsapp' }))}
                      aria-pressed={form.preferredChannel === 'whatsapp'}
                      className={`h-11 px-3.5 rounded-field border text-[13px] font-bold flex items-center justify-center gap-2 transition-colors ${
                        form.preferredChannel === 'whatsapp'
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                          : 'bg-white text-charcoal border-line-field hover:bg-mist-50'
                      }`}
                    >
                      <MessageCircle size={16} aria-hidden />
                      <span>Continue via WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, preferredChannel: 'email' }))}
                      aria-pressed={form.preferredChannel === 'email'}
                      className={`h-11 px-3.5 rounded-field border text-[13px] font-bold flex items-center justify-center gap-2 transition-colors ${
                        form.preferredChannel === 'email'
                          ? 'bg-forest-900 text-white border-forest-900 shadow-sm'
                          : 'bg-white text-charcoal border-line-field hover:bg-mist-50'
                      }`}
                    >
                      <Mail size={16} aria-hidden />
                      <span>Continue via Email</span>
                    </button>
                  </div>

                  {form.preferredChannel === 'whatsapp' ? (
                    <div className="space-y-1.5">
                      <label htmlFor="bk-wa-number" className="block text-[12px] font-semibold text-forest-900">
                        WhatsApp Number (leave blank to reuse mobile number above)
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="WhatsApp country code"
                          value={form.whatsappCountryCode}
                          onChange={setField('whatsappCountryCode')}
                          className="h-10 px-2.5 rounded-field border border-line-field bg-white text-[13px] font-semibold text-charcoal"
                        >
                          <option value="+91">+91 (IN)</option>
                          <option value="+1">+1 (US/CA)</option>
                          <option value="+44">+44 (UK)</option>
                          <option value="+65">+65 (SG)</option>
                          <option value="+971">+971 (AE)</option>
                        </select>
                        <FormInput
                          id="bk-wa-number"
                          type="tel"
                          value={form.whatsappNumber}
                          onChange={setField('whatsappNumber')}
                          placeholder="WhatsApp number (optional if same as mobile)"
                        />
                      </div>
                      {errors.whatsappNumber && (
                        <p className="text-[12px] font-semibold text-error">{errors.whatsappNumber}</p>
                      )}
                      <label className="flex items-start gap-2.5 text-[12.5px] text-charcoal cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={whatsappServiceConsent}
                          onChange={(e) => { setWhatsappServiceConsent(e.target.checked); setErrors((er) => ({ ...er, whatsappServiceConsent: undefined })); }}
                          className="mt-0.5 h-4 w-4 rounded border-line-field accent-forest-900 shrink-0"
                        />
                        <span>
                          Send me messages about this booking on WhatsApp (enquiry, confirmation, payment and trip updates). Offers are separate and optional below. *
                        </span>
                      </label>
                      {errors.whatsappServiceConsent && (
                        <p className="text-[12px] font-semibold text-error">{errors.whatsappServiceConsent}</p>
                      )}
                      <p className="text-[11.5px] text-muted leading-snug">
                        Your enquiry is saved securely before opening a manual WhatsApp chat handoff. ({WHATSAPP_API_STATUS.statusLabel}.)
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11.5px] text-muted leading-snug">
                      Coordinator updates and enquiry acknowledgement are prepared for{' '}
                      <strong className="text-forest-900">{form.customerEmail || 'your email address'}</strong>.
                    </p>
                  )}
                </div>

                {/* Indicative Pricing & Guidelines */}
                {quote.hasPrice && (
                  <div className="glass-surface rounded-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600 flex items-center gap-1.5">
                        <Tag size={13} /> Indicative Catalogue Quote (Unconfirmed)
                      </span>
                      <div className="text-right">
                        {quote.discountPaise > 0 && (
                          <span className="mr-2 text-[12px] text-muted line-through tabular-nums">
                            {formatPaise(quote.subtotalPaise)}
                          </span>
                        )}
                        <span className="text-[15px] font-extrabold text-forest-900 tabular-nums">
                          {formatPaise(quote.finalPaise)}
                        </span>
                      </div>
                    </div>
                    {(quote.discountPaise > 0 || quote.additionalPaise > 0 || quote.taxPaise > 0) && (
                      <dl className="space-y-1 text-[12px] border-t border-line pt-2 text-muted">
                        <div className="flex justify-between gap-2">
                          <dt>Subtotal ({form.travellerCount} {form.travellerCount === 1 ? 'traveller' : 'travellers'})</dt>
                          <dd className="tabular-nums font-semibold text-charcoal">{formatPaise(quote.subtotalPaise)}</dd>
                        </div>
                        {quote.additionalPaise > 0 && (
                          <div className="flex justify-between gap-2">
                            <dt>Additional charges</dt>
                            <dd className="tabular-nums font-semibold text-charcoal">{formatPaise(quote.additionalPaise)}</dd>
                          </div>
                        )}
                        {quote.taxPaise > 0 && (
                          <div className="flex justify-between gap-2">
                            <dt>Taxes</dt>
                            <dd className="tabular-nums font-semibold text-charcoal">{formatPaise(quote.taxPaise)}</dd>
                          </div>
                        )}
                        {quote.discountPaise > 0 && (
                          <div className="flex justify-between gap-2 text-mountain-700 font-semibold">
                            <dt>Coupon discount ({couponState.applied?.coupon_code})</dt>
                            <dd className="tabular-nums">−{formatPaise(quote.discountPaise)}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          if (couponState.error || (!couponState.applied && couponState.message)) {
                            setCouponState((prev) => ({ ...prev, error: null, message: null }));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!couponState.applied && !couponState.busy) applyCoupon();
                          }
                        }}
                        placeholder="Promo coupon code (optional)"
                        disabled={Boolean(couponState.applied) || couponState.busy}
                        className="flex-1 h-9 rounded-field border border-line-field bg-white px-3 text-[12.5px] uppercase font-mono"
                      />
                      {couponState.applied ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCouponInput('');
                            setCouponState({ busy: false, applied: null, message: null, error: null });
                          }}
                          className="h-9 px-3 rounded-field border border-line-field bg-white text-[12.5px] font-bold text-error"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={applyCoupon}
                          disabled={couponState.busy}
                          className="h-9 px-3 rounded-field bg-forest-900 text-white text-[12.5px] font-bold"
                        >
                          {couponState.busy ? 'Checking…' : 'Apply'}
                        </button>
                      )}
                    </div>
                    {couponState.message && <p role="status" className="text-[12px] font-semibold text-mountain-700">{couponState.message}</p>}
                    {couponState.error && <p role="alert" className="text-[12px] font-semibold text-error">{couponState.error}</p>}
                  </div>
                )}

                <TrekGuidelinesSummary trekId={trek.id} trekName={trek.name} />
              </div>

              <footer className="sticky bottom-0 px-5 sm:px-7 pt-4 pb-5 border-t border-line bg-white space-y-3">
                <label className="flex items-start gap-2.5 text-[12.5px] text-charcoal cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policyAccepted}
                    onChange={(e) => { setPolicyAccepted(e.target.checked); setErrors((er) => ({ ...er, policy: undefined })); }}
                    className="mt-0.5 h-4 w-4 rounded border-line-field accent-forest-900 shrink-0"
                  />
                  <span>
                    I accept the{' '}
                    <Link to="/terms-and-conditions" target="_blank" rel="noopener" className="font-semibold text-sky-700 hover:underline">Terms &amp; Conditions</Link>{' '}
                    and{' '}
                    <Link to="/cancellation-refund-policy" target="_blank" rel="noopener" className="font-semibold text-sky-700 hover:underline">Cancellation &amp; Refund Policy</Link>. *
                  </span>
                </label>
                {errors.policy && <p className="text-[12px] font-semibold text-error">{errors.policy}</p>}

                <label className="flex items-start gap-2.5 text-[12.5px] text-charcoal cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyAccepted}
                    onChange={(e) => { setPrivacyAccepted(e.target.checked); setErrors((er) => ({ ...er, privacyAccepted: undefined })); }}
                    className="mt-0.5 h-4 w-4 rounded border-line-field accent-forest-900 shrink-0"
                  />
                  <span>
                    I consent to the{' '}
                    <Link to="/privacy-policy" target="_blank" rel="noopener" className="font-semibold text-sky-700 hover:underline">Privacy Notice</Link>{' '}
                    for processing my booking enquiry and sharing summary details via WhatsApp if I choose to continue on WhatsApp. *
                  </span>
                </label>
                {errors.privacyAccepted && <p className="text-[12px] font-semibold text-error">{errors.privacyAccepted}</p>}

                <label className="flex items-start gap-2.5 text-[12px] text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-line-field accent-emerald-700 shrink-0"
                  />
                  <span>
                    Optional: Send me seasonal trekking offers and departure alerts via WhatsApp or email (not required to complete booking; withdrawable anytime).
                  </span>
                </label>

                {submitError && (
                  <p role="alert" className="rounded-field border border-error/30 bg-error-50 px-3 py-2 text-[12.5px] font-semibold text-error flex items-center gap-2">
                    <AlertCircle size={15} aria-hidden /> {submitError}
                  </p>
                )}

                <button type="submit" disabled={submitBusy || protection.isBookingRestricted || !activeOptionBookable} className="btn btn-primary btn-lg w-full">
                  {submitBusy ? <Loader2 size={18} className="animate-spin" /> : null}
                  <span>
                    {protection.isBookingRestricted
                      ? 'Online Booking Temporarily Restricted'
                      : !activeOptionBookable
                        ? 'On enquiry — Price Not Configured'
                        : submitBusy
                          ? 'Saving Enquiry…'
                          : 'Submit Booking Enquiry'}
                  </span>
                </button>
              </footer>
            </form>
          )}
        </Modal>
      )}
    </AnimatePresence>
  );
}
