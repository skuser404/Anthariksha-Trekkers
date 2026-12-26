import { supabase, supabaseEnabled } from './supabase.js';
import { BUSINESS_IDENTITY, POLICY_VERSIONS } from '../config/complianceConfig.js';
import { buildBookingRequest, isMissingRpc, toE164, WHATSAPP_CONSENT_VERSION } from './bookingRequest.js';
import { assertClientBookingAllowed } from './protectionState.js';
import { isCampaignVariantTrek } from './transportOptions.js';
import { isLockedComingSoonTrek } from './pricingRules.js';
import { safeInternalPath } from './safeRedirect.js';
import { logWarn } from './logger.js';

export const PENDING_TREK_KEY = 'anth.pending_booking_trek.v1';
const SIGNIN_NOTIFY_KEY = 'anth.signin_notified_user_hour.v1';

export function savePendingBookingTrek(trek, returnPath = null) {
  if (typeof window === 'undefined' || !trek) return;
  try {
    const payload = {
      id: trek.id || null,
      slug: trek.slug || null,
      name: trek.name || trek.title || 'Anthariksha Trek',
      region: trek.region || null,
      state: trek.state || null,
      priceInr: trek.priceInr ?? null,
      originalPriceInr: trek.originalPriceInr ?? null,
      packageVariant: trek.packageVariant || null,
      variantLabel: trek.variantLabel || null,
      variantPricing: trek.variantPricing || null,
      isCampaignVariant: Boolean(trek.isCampaignVariant),
      serverPackages: Array.isArray(trek.serverPackages) ? trek.serverPackages : null,
      pricing: trek.pricing || null,
      pricingTier: trek.pricingTier || null,
      packageOptionBookable: typeof trek.packageOptionBookable === 'boolean' ? trek.packageOptionBookable : null,
      transportDetails: trek.transportDetails || null,
      selfArrivalReportingPoint: trek.selfArrivalReportingPoint || null,
      supportsTransportVariants: Boolean(trek.supportsTransportVariants),
      prefilledCoupon: trek.prefilledCoupon || '',
      durationDays: trek.durationDays ?? null,
      departures: Array.isArray(trek.departures) ? trek.departures.slice(0, 6) : [],
      // Kept so a resumed enquiry still respects "closed" / "coming soon" trips.
      availabilityStatus: typeof trek.availabilityStatus === 'string' ? trek.availabilityStatus : null,
      bookingAllowed: typeof trek.bookingAllowed === 'boolean' ? trek.bookingAllowed : null,
      returnPath: safeInternalPath(returnPath || `${window.location.pathname}${window.location.search}`, '/experiences'),
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(PENDING_TREK_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage failures
  }
}

export function readPendingBookingTrek() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_TREK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - Number(parsed.savedAt || 0) > 45 * 60 * 1000) {
      window.sessionStorage.removeItem(PENDING_TREK_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingBookingTrek() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_TREK_KEY);
  } catch {
    // ignore
  }
}

/**
 * Triggers deduplicated customer profile bootstrap + branded "Welcome to Anthariksha Trekkers"
 * notification through the Edge Function without blocking UI sign-in.
 */
export async function triggerCustomerSignInNotification(user) {
  if (!supabaseEnabled || !supabase || !user?.id || !user?.email) return { skipped: true };
  if (typeof window !== 'undefined') {
    const hourWindow = new Date().toISOString().slice(0, 13);
    const guardKey = `${user.id}:${hourWindow}`;
    try {
      if (window.sessionStorage.getItem(SIGNIN_NOTIFY_KEY) === guardKey) {
        return { skipped: true, reason: 'already_notified_this_window' };
      }
    } catch {
      // ignore storage errors
    }
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'customer_signin_notify' },
      });
      if (error) return { ok: false, error: error.message };
      if (data?.ok !== false) {
        try { window.sessionStorage.setItem(SIGNIN_NOTIFY_KEY, guardKey); } catch { /* ignore */ }
      }
      return data || { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Sign-in notification unavailable' };
    }
  }
  try {
    const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
      body: { action: 'customer_signin_notify' },
    });
    if (error) return { ok: false, error: error.message };
    return data || { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Sign-in notification unavailable' };
  }
}

export async function triggerCustomerPasswordChangedNotification(user) {
  if (!supabaseEnabled || !supabase || !user?.id || !user?.email) return { skipped: true };
  try {
    const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
      body: { action: 'customer_password_changed_notify' },
    });
    if (error) return { ok: false, error: error.message };
    return data || { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Security notification unavailable' };
  }
}

export async function fetchBusinessBillingConfig() {
  const fallback = {
    brand_name: 'Anthariksha Trekkers',
    legal_entity_name: BUSINESS_IDENTITY.legalEntityName,
    registered_address: BUSINESS_IDENTITY.registeredAddress,
    support_phone: BUSINESS_IDENTITY.supportPhone,
    support_email: BUSINESS_IDENTITY.supportEmail,
    website_url: BUSINESS_IDENTITY.websiteUrl,
    tax_enabled: false,
    tax_label: null,
    tax_rate_bps: 0,
    tax_registration_no: null,
  };
  if (!supabaseEnabled || !supabase) return fallback;
  try {
    const { data } = await supabase
      .from('business_invoice_settings')
      .select('company_legal_name, operating_city, company_address, support_email, support_phone, website_url, gst_number, tax_enabled, tax_label, tax_rate_bps, sender_name')
      .eq('id', 1)
      .maybeSingle();
    if (!data) return fallback;
    return {
      ...fallback,
      ...data,
      brand_name: data.sender_name || fallback.brand_name,
      legal_entity_name: data.company_legal_name || fallback.legal_entity_name,
      registered_address: data.company_address || fallback.registered_address,
      tax_registration_no: data.gst_number || fallback.tax_registration_no,
    };
  } catch {
    return fallback;
  }
}

/**
 * Uploads a generated PDF into private Supabase Storage (`booking-documents`) when permitted.
 */
export async function uploadPrivateBookingPdf({ storagePath, pdfBytes }) {
  if (!supabaseEnabled || !supabase || !storagePath || !pdfBytes) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    const { error } = await supabase.storage
      .from('booking-documents')
      .upload(storagePath, pdfBytes, {
        contentType: 'application/pdf',
        upsert: true,
      });
    if (error) return { ok: false, error: error.message };
    return { ok: true, storagePath };
  } catch (err) {
    return { ok: false, error: err?.message || 'upload_failed' };
  }
}

export async function getSignedBookingDocumentUrl(storagePath, expiresSec = 180) {
  if (!supabaseEnabled || !supabase || !storagePath) return null;
  const { data, error } = await supabase.storage
    .from('booking-documents')
    .createSignedUrl(storagePath, expiresSec);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Customer Enquiry Submission:
 * - Requires authenticated session
 * - Calls transactional SQL RPC `customer_submit_booking_enquiry`
 * - Builds Enquiry Acknowledgement PDF (`enquiry_ack`)
 * - Uploads to private bucket (best effort) & fires Edge `customer_enquiry_notify`
 * - Never confirms a ticket or processes online payments
 * - With staging step 50: calls `customer_submit_booking_enquiry_quoted`, which
 *   prices the trip (and the optional coupon) on the server and stores that
 *   quote on the enquiry. The browser never sends an amount. If step 50 is not
 *   installed and no coupon was used, it falls back to the original RPC.
 */
export async function submitCustomerEnquiry({ user, trek, form, business, clientRequestId: providedRequestId = null, couponCode = null, contact = null }) {
  assertClientBookingAllowed('booking');
  if (
    isLockedComingSoonTrek(trek?.id) ||
    isLockedComingSoonTrek(trek?.slug) ||
    trek?.availabilityStatus === 'coming_soon' ||
    trek?.availability_status === 'coming_soon' ||
    trek?.availabilityStatus === 'closed' ||
    trek?.availability_status === 'closed' ||
    trek?.bookable === false ||
    trek?.bookingAllowed === false ||
    trek?.isOpen === false ||
    trek?.is_open === false
  ) {
    throw new Error(
      isLockedComingSoonTrek(trek?.id) || isLockedComingSoonTrek(trek?.slug) || trek?.availabilityStatus === 'coming_soon' || trek?.availability_status === 'coming_soon'
        ? 'This trek is marked Coming Soon; bookings and payments are currently disabled.'
        : 'Bookings are currently closed or unavailable for this trek.'
    );
  }
  if (!supabaseEnabled || !supabase || !user?.id) {
    throw new Error('Please sign in before submitting a trek booking enquiry.');
  }

  const clientRequestId =
    providedRequestId ||
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${user.id}-${Date.now()}`);

  const travellerDetails = Array.isArray(form.travellers)
    ? form.travellers.map((t, i) => {
        const cleanName = String(t.full_name || '').trim() || (i === 0 ? form.customerName.trim() : `Traveller ${i + 1}`);
        return {
          name: cleanName,
          full_name: cleanName,
          age: t.age ? Number(t.age) : null,
          gender: String(t.gender || '').trim() || null,
          notes: String(t.notes || '').trim() || null,
        };
      })
    : [];

  const enquiryParams = {
    p_trek_id: trek?.id || null,
    p_trek_name: String(trek?.name || trek?.title || form.trekName || 'Anthariksha Trek').trim(),
    p_customer_name: form.customerName.trim(),
    p_customer_email: form.customerEmail.trim().toLowerCase(),
    p_contact_phone: form.contactPhone.trim(),
    p_departure_date: form.departureDate,
    p_traveller_count: Number(form.travellerCount || 1),
    p_traveller_details: travellerDetails,
    p_pickup_location: form.pickupLocation.trim() || null,
    p_accommodation_pref: form.accommodationPref || 'standard',
    p_transport_pref: form.transportPref || 'group_coach',
    p_emergency_contact: form.emergencyContact.trim() || null,
    p_special_requests: form.specialRequests.trim() || null,
    p_terms_version: POLICY_VERSIONS.terms,
    p_privacy_version: POLICY_VERSIONS.privacy,
    p_client_request_id: clientRequestId,
  };
  const cleanCoupon = String(couponCode || '').trim().toUpperCase() || null;

  let data = null;
  let error = null;
  let submitted = false;
  let structured = false;
  const rawVariant = form.packageVariant == null || form.packageVariant === '' ? null : String(form.packageVariant).trim().toLowerCase();
  if (rawVariant && rawVariant !== 'with_transport' && rawVariant !== 'without_transport') {
    throw new Error('Invalid package transport option selected.');
  }
  const variantKey = rawVariant;
  const variantLabel = variantKey === 'without_transport' ? 'Without Transport' : variantKey === 'with_transport' ? 'With Transport' : null;
  const isCampaign = isCampaignVariantTrek(trek);

  // Guard: never allow checkout/enquiry submission for an unconfigured or unavailable option.
  if (variantKey && trek?.packageOptionBookable === false) {
    throw new Error(
      variantKey === 'without_transport'
        ? 'Without Transport pricing is not configured for this trek yet (On enquiry). Please select With Transport or contact our team.'
        : 'This package transport option is currently unavailable or not configured.'
    );
  }
  if (variantKey === 'without_transport' && !isCampaign) {
    const wtPrice = trek?.variantPricing?.without_transport?.offerInr
      ?? trek?.variantPricing?.without_transport?.originalInr
      ?? trek?.pricingTier?.without_transport_price_paise
      ?? trek?.withoutTransportPricePaise
      ?? null;
    if (wtPrice == null || Number(wtPrice) <= 0) {
      throw new Error('Without Transport pricing is not configured for this trek yet (On enquiry). Please select With Transport or contact our team.');
    }
  }

  // Enforce consistent transport preference for Without Transport selections.
  if (variantKey === 'without_transport') {
    enquiryParams.p_transport_pref = 'self_arrival';
  }

  // Step 84/90 campaign-package RPC ONLY for real campaign treks explicitly backed by campaign_trek_packages.
  // Regular catalogue treks MUST NOT call customer_submit_booking_enquiry_variant directly
  // because Step 90 raises SQLSTATE 22023 when no campaign_trek_packages row exists.
  // We never catch 22023 to silently fall back to an unvalidated legacy path.
  if (isCampaign && variantKey && trek?.id) {
    ({ data, error } = await supabase.rpc('customer_submit_booking_enquiry_variant', {
      ...enquiryParams,
      p_coupon_code: cleanCoupon,
      p_package_variant: variantKey,
    }));
    if (error && isMissingRpc(error)) {
      if (variantKey === 'without_transport') {
        throw new Error('Without Transport campaign booking requires database migration 90/111. Please contact our team to complete this booking.');
      }
      error = null;
      data = null;
    } else if (!error && data) {
      submitted = true;
      // Variant RPC (18-arg) does not accept contact channel or DPDP WhatsApp consents.
      // Persist them via Step 106 RPC and set structured=true ONLY when actually persisted.
      if (contact && data.enquiry_id) {
        const wa = toE164(
          String(form.whatsappNumber || '').trim() || String(form.contactPhone || '').trim(),
          form.whatsappCountryCode || '+91'
        );
        const wantWhatsapp = form.preferredChannel === 'whatsapp';
        const { data: chData, error: chErr } = await supabase.rpc('customer_set_enquiry_contact_channel', {
          p_enquiry_id: data.enquiry_id,
          p_channel: wantWhatsapp ? 'whatsapp' : 'email',
          p_whatsapp_number: (wantWhatsapp || contact.marketingConsent) && wa.valid ? wa.e164 : null,
          p_service_consent: Boolean(wantWhatsapp && contact.serviceConsent),
          p_marketing_consent: Boolean(contact.marketingConsent && wa.valid),
          p_consent_version: WHATSAPP_CONSENT_VERSION,
          p_notify_staff: true,
        });
        structured = Boolean(!chErr && chData?.ok);
        if (chErr) logWarn('bookingService', 'contact_channel_save_failed', { code: chErr.code || 'unknown' });
      }
    }
  }

  // Regular trek Without Transport: MUST verify Step 111 server-side resolver BEFORE submitting,
  // so a pre-111 Step-70 database can NEVER silently accept Without Transport and charge With Transport.
  if (!submitted && !error && !isCampaign && variantKey === 'without_transport' && trek?.id) {
    const { data: resolvedVariant, error: resolveErr } = await supabase.rpc('fn_resolve_trek_variant_price', {
      p_trek_id: trek.id,
      p_variant: 'without_transport',
      p_party_size: Number(form.travellerCount || 1),
    });
    if (resolveErr) {
      if (isMissingRpc(resolveErr)) {
        throw new Error('Without Transport server pricing is not available yet on this environment (migration 111 pending). Please select With Transport or contact our team.');
      }
      throw new Error(resolveErr.message || 'Without Transport pricing is currently unavailable for this trek.');
    }
    if (!resolvedVariant?.ok || resolvedVariant?.package_variant !== 'without_transport' || !(Number(resolvedVariant?.unit_price_paise) > 0)) {
      throw new Error('Could not verify Without Transport pricing on the server. Please try again or contact our team.');
    }
    if (!contact) {
      throw new Error('Choose your preferred follow-up channel (WhatsApp or email) before submitting a Without Transport booking request.');
    }
  }

  if (!submitted && !error && contact && trek?.id) {
    ({ data, error } = await supabase.rpc('customer_submit_booking_request', {
      p_request: buildBookingRequest({
        trek, form, travellerDetails, clientRequestId, couponCode: cleanCoupon,
        serviceConsent: contact.serviceConsent, marketingConsent: contact.marketingConsent,
      }),
    }));
    submitted = !error;
    structured = !error;
    if (error && isMissingRpc(error)) {
      if (variantKey === 'without_transport') {
        throw new Error('Without Transport booking requires database migration 111. Please contact our team or select With Transport.');
      }
      error = null;
    }
  }
  if (!submitted && !error) {
    if (variantKey === 'without_transport') {
      throw new Error('Without Transport booking requires server-side variant pricing (migration 111).');
    }
    ({ data, error } = await supabase.rpc('customer_submit_booking_enquiry_quoted', {
      ...enquiryParams,
      p_coupon_code: cleanCoupon,
    }));
  }
  const quotedMissing = !structured && isMissingRpc(error);
  if (quotedMissing) {
    if (variantKey === 'without_transport') {
      throw new Error('Without Transport booking requires server-side variant pricing (migration 111).');
    }
    if (cleanCoupon) {
      throw new Error('Coupons cannot be applied to enquiries yet. Remove the coupon to send your enquiry, or contact us.');
    }
    ({ data, error } = await supabase.rpc('customer_submit_booking_enquiry', enquiryParams));
  }

  if (error) {
    throw new Error(error.message || 'Could not submit your booking enquiry.');
  }
  if (!data?.ok) {
    throw new Error(data?.error || 'Enquiry submission failed.');
  }

  // Final fail-closed check: for regular-trek Without Transport, confirm the server
  // persisted and quoted `without_transport` (guards against pre-111 Step 70 silent ignore).
  if (!isCampaign && variantKey === 'without_transport') {
    const persistedVariant = data.package_variant || data.quote?.package_variant || null;
    if (persistedVariant !== 'without_transport') {
      throw new Error('Server did not confirm the Without Transport variant (migration 111 required). Please contact our team before paying.');
    }
  }

  // Detect stale displayed price vs authoritative server quote (read-only comparison;
  // client price is NEVER sent to the RPC).
  const displayedUnitPaise = trek?.displayedUnitPricePaise != null && Number.isFinite(Number(trek.displayedUnitPricePaise))
    ? Math.round(Number(trek.displayedUnitPricePaise))
    : null;
  const authoritativeUnitPaise = data?.quote?.unit_price_paise != null && Number.isFinite(Number(data.quote.unit_price_paise))
    ? Math.round(Number(data.quote.unit_price_paise))
    : null;
  const priceChanged = Boolean(
    displayedUnitPaise != null &&
    authoritativeUnitPaise != null &&
    displayedUnitPaise !== authoritativeUnitPaise
  );

  const { generateBookingPdfDocument } = await import('./pdfDocument.js');
  const pdfResult = generateBookingPdfDocument({
    documentKind: 'enquiry_ack',
    enquiryRef: data.enquiry_ref,
    customerName: form.customerName.trim(),
    customerEmail: form.customerEmail.trim().toLowerCase(),
    contactPhone: form.contactPhone.trim(),
    trekName: String(trek?.name || trek?.title || form.trekName || 'Anthariksha Trek').trim(),
    packageVariantLabel: variantLabel,
    departureDate: form.departureDate,
    travellerCount: Number(form.travellerCount || 1),
    pickupLocation: form.pickupLocation.trim(),
    accommodationPref: form.accommodationPref,
    // Always prefer authoritative server quote; otherwise ONLY the selected option's verified price.
    transportPref: enquiryParams.p_transport_pref,
    totalAmountPaise: data?.quote?.final_amount_paise != null
      ? Number(data.quote.final_amount_paise)
      : variantKey === 'without_transport'
        ? (() => {
            const wt = trek?.variantPricing?.without_transport?.offerInr
              ?? trek?.variantPricing?.without_transport?.originalInr
              ?? (trek?.pricingTier?.without_transport_price_paise != null ? Number(trek.pricingTier.without_transport_price_paise) / 100 : null);
            return wt != null && Number(wt) > 0 ? Math.round(Number(wt) * 100) * Number(form.travellerCount || 1) : 0;
          })()
        : (trek?.priceInr ? Math.round(Number(trek.priceInr) * 100) * Number(form.travellerCount || 1) : 0),
    totalPaidPaise: 0,
    paymentStatus: 'unpaid',
    business,
  });

  const storagePath = `${user.id}/enquiries/${data.enquiry_id}.pdf`;
  const uploadRes = await uploadPrivateBookingPdf({ storagePath, pdfBytes: pdfResult.bytes });

  let emailStatus = { ok: false, deliveryStatus: 'pending_provider_config' };
  try {
    const { data: emailData, error: emailErr } = await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'customer_enquiry_notify',
        enquiry_id: data.enquiry_id,
        attachment: pdfResult.base64
          ? { filename: pdfResult.fileName, contentBase64: pdfResult.base64 }
          : undefined,
      },
    });
    if (emailErr) {
      emailStatus = { ok: false, deliveryStatus: 'failed', error: emailErr.message || 'Email notification failed' };
    } else if (emailData) {
      emailStatus = emailData.customerEmail || emailData;
    }
  } catch {
    emailStatus = { ok: false, deliveryStatus: 'failed', error: 'Email notification unavailable' };
  }

  return {
    ...data,
    package_variant: data.package_variant || data.quote?.package_variant || variantKey || null,
    priceChanged,
    previousUnitPricePaise: displayedUnitPaise,
    authoritativeUnitPricePaise: authoritativeUnitPaise,
    // true ONLY when the contact channel and consents were actually persisted server-side
    contactSaved: structured,
    pdfResult,
    storageUploaded: Boolean(uploadRes.ok),
    storagePath: uploadRes.ok ? storagePath : null,
    emailStatus,
  };
}

export async function submitCustomerCancellationRequest({ bookingId, reason, notes = '' }) {
  if (!supabaseEnabled || !supabase) throw new Error('Backend unavailable.');
  const { data, error } = await supabase.rpc('customer_request_cancellation', {
    p_booking_id: bookingId,
    p_reason: reason.trim(),
    p_notes: notes.trim() || null,
  });
  if (error) throw new Error(error.message || 'Could not submit cancellation request.');
  if (!data?.ok) throw new Error(data?.error || 'Cancellation request rejected.');

  try {
    const { error: notifyErr } = await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'customer_cancellation_notify',
        cancellation_id: data.cancellation_id,
      },
    });
    if (notifyErr) logWarn('bookingService', 'cancellation_notify_failed', { reason: notifyErr.code || 'edge_error' });
  } catch {
    // non-fatal: cancellation request is already saved in DB
  }
  return data;
}
