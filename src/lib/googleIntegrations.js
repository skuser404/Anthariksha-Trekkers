/**
 * Google OAuth 2.0 Integration Contract & Multi-Group Recipient Helpers.
 * Keeps OAuth credentials cleanly out of frontend bundles and browser storage;
 * live Gmail/Drive/Sheets tokens must reside exclusively in Edge Function secrets.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const GOOGLE_REQUIRED_EDGE_SECRETS = Object.freeze([
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REFRESH_TOKEN'
]);

export const GOOGLE_OAUTH_SCOPES = Object.freeze([
  { id: 'https://www.googleapis.com/auth/gmail.send', label: 'Gmail Dispatch (gmail.send)' },
  { id: 'https://www.googleapis.com/auth/drive.file', label: 'Google Drive Batch Folders (drive.file)' },
  { id: 'https://www.googleapis.com/auth/spreadsheets', label: 'Google Sheets Sync (spreadsheets)' }
]);

const FORBIDDEN_SECRET_KEYS = new Set([
  'client_secret',
  'oauth_client_secret',
  'refresh_token',
  'oauth_refresh_token',
  'access_token',
  'password',
  'app_password',
  'private_key',
  'api_key'
]);

/**
 * Validates non-secret Google Workspace / OAuth metadata before persistence.
 */
export function validateGoogleIntegrationMetadata(payload = {}) {
  for (const key of Object.keys(payload || {})) {
    if (FORBIDDEN_SECRET_KEYS.has(String(key).toLowerCase())) {
      return {
        ok: false,
        error: `Secret field "${key}" must never be uploaded from the browser; configure it in Supabase Edge Secrets.`
      };
    }
  }

  const clientId = String(payload.oauth_client_id || '').trim();
  const domain = String(payload.google_workspace_domain || '').trim().toLowerCase();
  const senderEmail = String(payload.gmail_sender_email || '').trim().toLowerCase();
  const folderId = String(payload.drive_root_folder_id || '').trim();
  const scopes = Array.isArray(payload.enabled_scopes) ? payload.enabled_scopes.filter(Boolean) : [];

  if (clientId && !/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
    return { ok: false, error: 'Google OAuth Client ID must end with .apps.googleusercontent.com.' };
  }
  if (senderEmail && !EMAIL_RE.test(senderEmail)) {
    return { ok: false, error: 'Gmail sender address must be a valid email address.' };
  }
  if (folderId && !/^[a-zA-Z0-9_-]{8,120}$/.test(folderId)) {
    return { ok: false, error: 'Drive Folder ID contains invalid characters.' };
  }
  if (domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    return { ok: false, error: 'Google Workspace domain must look like company.com.' };
  }
  if (domain && senderEmail) {
    const emailDomain = senderEmail.split('@')[1] || '';
    if (emailDomain !== domain && !emailDomain.endsWith(`.${domain}`)) {
      return { ok: false, error: `Authorized Gmail sender (${senderEmail}) must match Workspace domain ${domain}.` };
    }
  }

  return {
    ok: true,
    error: null,
    clean: {
      oauth_client_id: clientId || null,
      google_workspace_domain: domain || null,
      gmail_sender_email: senderEmail || null,
      drive_root_folder_id: folderId || null,
      enabled_scopes: scopes.length ? scopes : [GOOGLE_OAUTH_SCOPES[0].id]
    }
  };
}

/**
 * Merges recipients across multiple Trek Leads, multiple Treks/Departures,
 * Trek Plan sheets, and manually uploaded rows with email deduplication.
 */
export function mergeMultiGroupRecipients({
  leads = [],
  selectedLeadIds = [],
  bookings = [],
  planParticipants = [],
  selectedTrekIds = [],
  uploadedRows = []
} = {}) {
  const leadSet = new Set((selectedLeadIds || []).map(String));
  const trekSet = new Set((selectedTrekIds || []).map(String));
  const seenEmails = new Set();
  const merged = [];

  const pushUnique = (row) => {
    const email = String(row.email || '').trim().toLowerCase();
    const key = email || `invalid-${merged.length}`;
    if (email && seenEmails.has(email)) return;
    if (email) seenEmails.add(email);
    merged.push({
      rowNumber: merged.length + 1,
      customer_name: String(row.customer_name || '').trim(),
      email,
      phone: String(row.phone || '').trim(),
      trek_name: String(row.trek_name || '').trim(),
      departure_date: String(row.departure_date || '').trim(),
      booking_id: String(row.booking_id || '').trim(),
      traveller_count: Math.max(1, Number(row.traveller_count || 1) || 1),
      recipient_role: row.recipient_role || 'participant',
      source_label: row.source_label || 'Multi-Select'
    });
  };

  for (const lead of leads) {
    if (!leadSet.has(String(lead.id))) continue;
    pushUnique({
      customer_name: lead.lead_name,
      email: lead.lead_email,
      phone: lead.lead_phone || '',
      trek_name: 'Trek Lead Coordination',
      booking_id: `LEAD-${String(lead.id).slice(0, 6).toUpperCase()}`,
      recipient_role: 'trek_lead',
      source_label: 'Assigned Trek Lead'
    });
  }

  for (const bk of bookings) {
    if (!trekSet.has(String(bk.trek_id)) || bk.status === 'cancelled') continue;
    pushUnique({
      customer_name: bk.full_name,
      email: bk.customer_email,
      phone: bk.phone || '',
      trek_name: bk.trek_name || bk.trek_id,
      departure_date: String(bk.trek_date || '').slice(0, 10),
      booking_id: bk.booking_code || bk.booking_ref || bk.id,
      traveller_count: bk.party_size || 1,
      recipient_role: 'participant',
      source_label: `Booking (${bk.trek_name || bk.trek_id})`
    });
  }

  for (const px of planParticipants) {
    if (trekSet.size > 0 && !trekSet.has(String(px.trek_id || ''))) continue;
    pushUnique({
      customer_name: px.participant_name,
      email: px.email,
      phone: px.phone || '',
      trek_name: px.trek_name || 'Assigned Trek Plan',
      departure_date: String(px.departure_date || '').slice(0, 10),
      booking_id: px.booking_ref || '',
      recipient_role: 'participant',
      source_label: 'Uploaded Trek Plan Roster'
    });
  }

  for (const row of uploadedRows || []) {
    pushUnique({ ...row, source_label: row.source_label || 'Spreadsheet Import' });
  }

  return merged;
}

/**
 * Returns truthful Invoice vs Receipt document labelling (never fabricates GST registration).
 */
export function resolveInvoiceDocumentLabel({ booking = {}, business = {} } = {}) {
  const paid = Number(booking?.total_paid_paise || 0);
  const taxActive = Boolean(business?.tax_enabled && business?.tax_registration_no && Number(booking?.tax_amount_paise || 0) > 0);
  if (taxActive) return 'Download Tax Invoice PDF';
  if (paid > 0) return 'Download Payment Receipt PDF';
  return 'Download Booking Summary PDF';
}
