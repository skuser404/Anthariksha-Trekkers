import { supabase, supabaseEnabled } from './supabase.js';
import { BUSINESS_IDENTITY, POLICY_VERSIONS } from '../config/complianceConfig.js';
import { generateBookingPdfDocument } from './pdfDocument.js';
import { buildBookingRequest, isMissingRpc } from './bookingRequest.js';
import { assertClientBookingAllowed } from './protectionState.js';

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
      supportsTransportVariants: Boolean(trek.supportsTransportVariants),
      prefilledCoupon: trek.prefilledCoupon || '',
      durationDays: trek.durationDays ?? null,
      departures: Array.isArray(trek.departures) ? trek.departures.slice(0, 6) : [],
      // Kept so a resumed enquiry still respects "closed" / "coming soon" trips.
      availabilityStatus: typeof trek.availabilityStatus === 'string' ? trek.availabilityStatus : null,
      bookingAllowed: typeof trek.bookingAllowed === 'boolean' ? trek.bookingAllowed : null,
      returnPath: returnPath || `${window.location.pathname}${window.location.search}`,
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
      window.sessionStorage.setItem(SIGNIN_NOTIFY_KEY, guardKey);
    } catch {
      // ignore storage errors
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
  let structured = false;
  const variantKey = form.packageVariant === 'without_transport' ? 'without_transport' : form.packageVariant === 'with_transport' ? 'with_transport' : null;
  const variantLabel = variantKey === 'without_transport' ? 'Without Transport' : variantKey === 'with_transport' ? 'With Transport' : null;

  // Step 84 variant-aware server pricing enquiry RPC (when variant selected & Step 84 installed)
  if (variantKey && trek?.id) {
    ({ data, error } = await supabase.rpc('customer_submit_booking_enquiry_variant', {
      ...enquiryParams,
      p_coupon_code: cleanCoupon,
      p_package_variant: variantKey,
    }));
    if (error && isMissingRpc(error)) {
      error = null;
      data = null;
    } else if (!error && data) {
      structured = true;
    }
  }

  if (!structured && !error && contact && trek?.id) {
    ({ data, error } = await supabase.rpc('customer_submit_booking_request', {
      p_request: buildBookingRequest({
        trek, form, travellerDetails, clientRequestId, couponCode: cleanCoupon,
        serviceConsent: contact.serviceConsent, marketingConsent: contact.marketingConsent,
      }),
    }));
    structured = !error;
    if (error && isMissingRpc(error)) error = null;
  }
  if (!structured && !error) {
    ({ data, error } = await supabase.rpc('customer_submit_booking_enquiry_quoted', {
      ...enquiryParams,
      p_coupon_code: cleanCoupon,
    }));
  }
  const quotedMissing = !structured && isMissingRpc(error);
  if (quotedMissing) {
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
    transportPref: form.transportPref,
    // Server quote when available (step 50); otherwise the listed price, as before.
    totalAmountPaise: data?.quote?.final_amount_paise != null
      ? Number(data.quote.final_amount_paise)
      : (trek?.priceInr ? Math.round(Number(trek.priceInr) * 100) * Number(form.travellerCount || 1) : 0),
    totalPaidPaise: 0,
    paymentStatus: 'unpaid',
    business,
  });

  const storagePath = `${user.id}/enquiries/${data.enquiry_id}.pdf`;
  const uploadRes = await uploadPrivateBookingPdf({ storagePath, pdfBytes: pdfResult.bytes });

  let emailStatus = { ok: false, deliveryStatus: 'pending_provider_config' };
  try {
    const { data: emailData } = await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'customer_enquiry_notify',
        enquiry_id: data.enquiry_id,
        attachment: pdfResult.base64
          ? { filename: pdfResult.fileName, contentBase64: pdfResult.base64 }
          : undefined,
      },
    });
    if (emailData) {
      emailStatus = emailData.customerEmail || emailData;
    }
  } catch {
    // non-fatal: enquiry row is already safely persisted in DB
  }

  return {
    ...data,
    // true when the contact channel and consents were stored as fields (steps 68 + 70)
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
    await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'customer_cancellation_notify',
        cancellation_id: data.cancellation_id,
      },
    });
  } catch {
    // non-fatal
  }
  return data;
}
