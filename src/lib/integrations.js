/**
 * Clean external connector architecture & explicit disabled/coming-soon contracts.
 * Ensures zero fake payment capture, zero fake automated WhatsApp delivery,
 * and gated Google Sheets synchronization until configured & verified.
 */

export const PAYMENT_GATEWAY_STATUS = Object.freeze({
  enabled: false,
  provider: null,
  statusLabel: 'Online Payment Coming Soon',
  manualModeActive: true,
  supportedProviders: ['razorpay', 'stripe'],
});

export const WHATSAPP_API_STATUS = Object.freeze({
  enabled: false,
  provider: 'whatsapp_business_api',
  statusLabel: 'Automated WhatsApp Coming Soon',
  clickToChatFallback: true,
});

export const GOOGLE_SHEETS_SYNC_STATUS = Object.freeze({
  enabled: false,
  statusLabel: 'Google Sheets Sync Disabled Until Configured',
  supportedTargets: ['enquiries', 'confirmed_bookings', 'payments', 'invoices', 'cancellations', 'refunds'],
});

/**
 * PaymentGateway interface — disabled in Stage 1 manual mode.
 */
export function createPaymentIntentPlaceholder() {
  return {
    ok: false,
    enabled: false,
    error: 'ONLINE_PAYMENT_COMING_SOON',
    message: 'Online payment gateway is coming soon. Bookings are confirmed manually after admin verification.',
  };
}

/**
 * Official WhatsApp click-to-chat URL builder (does NOT assert delivery).
 */
export function buildWhatsAppEnquiryUrl(phoneNumber, details = {}) {
  const digits = String(phoneNumber || '').replace(/[^\d]/g, '') || '919902704361';
  const lines = [
    'Hello Anthariksha Trekkers,',
    'I submitted a trek booking enquiry and would like to continue coordination:',
    details.enquiryRef ? `Enquiry Ref: ${details.enquiryRef}` : null,
    details.customerName ? `Name: ${details.customerName}` : null,
    details.trekName ? `Trek / Package: ${details.trekName}` : null,
    details.departureDate ? `Departure Date: ${details.departureDate}` : null,
    details.travellerCount ? `Travellers: ${details.travellerCount}` : null,
    details.contactPhone ? `Contact Phone: ${details.contactPhone}` : null,
    details.customerEmail ? `Email: ${details.customerEmail}` : null,
  ].filter(Boolean);

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Queues a structured sync envelope in `spreadsheet_sync_jobs` only when an admin records it;
 * stays `disabled` unless `GOOGLE_SHEETS_SYNC_STATUS.enabled` is activated via server secrets.
 */
export async function queueGoogleSheetSyncPrep(supabase, { bookingId, sheetRowKey, payloadSummary = {} }) {
  if (!supabase || !bookingId || !sheetRowKey) {
    return { ok: false, skipped: true, reason: 'missing_parameters' };
  }
  const syncStatus = GOOGLE_SHEETS_SYNC_STATUS.enabled ? 'pending' : 'disabled_unconfigured';
  const { data, error } = await supabase
    .from('spreadsheet_sync_jobs')
    .upsert(
      {
        booking_id: bookingId,
        sheet_row_key: String(sheetRowKey),
        action: 'upsert_row',
        status: syncStatus,
        payload: {
          ...payloadSummary,
          connector_enabled: GOOGLE_SHEETS_SYNC_STATUS.enabled,
        },
      },
      { onConflict: 'sheet_row_key' }
    )
    .select('id, status, created_at')
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, job: data, syncStatus };
}
