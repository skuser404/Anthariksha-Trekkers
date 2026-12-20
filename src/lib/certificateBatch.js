/**
 * Dedicated Certificate Batch Workflow Helpers.
 * Enforces idempotent deduplication per (trek, participant), explicit Admin batch approval
 * before bulk certificate emailing, name spelling cleanup, and Colab automation exports.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeCertificateName(rawName) {
  const clean = String(rawName || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 2 || clean.length > 120) {
    return { ok: false, error: 'Participant name must be between 2 and 120 characters without angle brackets.', value: clean };
  }
  return { ok: true, error: null, value: clean };
}

/**
 * Stages candidate rows from completed bookings, issued certificates, and verified review certificate requests
 * while preventing duplicate issuance/emailing per (trek_id, participant/email).
 */
export function buildCertificateBatchCandidates({
  trekId = '',
  trekName = '',
  departureDate = '',
  bookings = [],
  existingCertificates = [],
  reviewRequests = []
} = {}) {
  const targetTrek = String(trekId || '').trim();
  const targetDate = String(departureDate || '').slice(0, 10);

  const issuedMap = new Map();
  for (const cert of existingCertificates || []) {
    if (cert.status !== 'issued') continue;
    const keyByBooking = `${cert.booking_id}::${cert.participant_key || 'lead'}`;
    issuedMap.set(keyByBooking, cert);
    if (cert.trek_id && cert.participant_name) {
      issuedMap.set(`name::${cert.trek_id}::${String(cert.participant_name).toLowerCase()}`, cert);
    }
  }

  const seenIdempotency = new Set();
  const candidates = [];

  for (const b of bookings || []) {
    if (targetTrek && String(b.trek_id || '') !== targetTrek) continue;
    if (targetDate && String(b.trek_date || '').slice(0, 10) !== targetDate) continue;
    if (b.status !== 'completed') continue;

    const email = String(b.customer_email || '').trim().toLowerCase();
    const nameCheck = normalizeCertificateName(b.full_name || b.customer_name);
    const cert = issuedMap.get(`${b.id}::lead`) || issuedMap.get(`name::${b.trek_id}::${nameCheck.value.toLowerCase()}`) || null;
    const idem = `cert:${b.trek_id}:${email || b.id}:lead`;
    if (seenIdempotency.has(idem)) continue;
    seenIdempotency.add(idem);

    const eligible = nameCheck.ok;
    candidates.push({
      idempotency_key: idem,
      source: 'booking',
      booking_id: b.id,
      booking_code: b.booking_code || b.booking_ref || String(b.id).slice(0, 8).toUpperCase(),
      review_id: null,
      trek_id: b.trek_id || targetTrek || 'trek',
      trek_name: b.trek_name || trekName || b.trek_id,
      trek_date: String(b.trek_date || '').slice(0, 10) || targetDate || null,
      participant_key: 'lead',
      participant_name: nameCheck.value || 'Unnamed Participant',
      recipient_email: EMAIL_RE.test(email) ? email : null,
      certificate_id: cert?.id || null,
      certificate_ref: cert?.certificate_ref || null,
      eligibility_status: !eligible ? 'ineligible' : cert ? 'skipped_duplicate' : 'eligible',
      approval_selected: Boolean(eligible && EMAIL_RE.test(email))
    });
  }

  for (const r of reviewRequests || []) {
    if (targetTrek && String(r.trek_id || '') !== targetTrek) continue;
    if (!r.wants_certificate && !r.certificate_eligible) continue;
    if (r.moderation_status && !['approved', 'published'].includes(String(r.moderation_status))) continue;

    const email = String(r.certificate_email || r.email || '').trim().toLowerCase();
    const rawName = r.certificate_display_name || r.reviewer_name || r.author_name;
    const nameCheck = normalizeCertificateName(rawName);
    const trkId = r.trek_id || targetTrek || 'trek';
    const idem = `cert:${trkId}:${email || r.id}:review`;
    if (seenIdempotency.has(idem)) continue;
    seenIdempotency.add(idem);

    const dupCert = issuedMap.get(`name::${trkId}::${nameCheck.value.toLowerCase()}`) || null;
    const eligible = nameCheck.ok;
    candidates.push({
      idempotency_key: idem,
      source: 'review_request',
      booking_id: r.booking_id || null,
      booking_code: r.booking_code || 'REVIEW-CERT',
      review_id: r.id,
      trek_id: trkId,
      trek_name: r.trek_name || trekName || trkId,
      trek_date: String(r.trek_date || '').slice(0, 10) || targetDate || null,
      participant_key: `review:${r.id}`,
      participant_name: nameCheck.value || 'Unnamed Participant',
      recipient_email: EMAIL_RE.test(email) ? email : null,
      certificate_id: dupCert?.id || null,
      certificate_ref: dupCert?.certificate_ref || null,
      eligibility_status: !eligible ? 'ineligible' : dupCert ? 'skipped_duplicate' : 'eligible',
      approval_selected: Boolean(eligible && EMAIL_RE.test(email))
    });
  }

  return candidates;
}

/**
 * Hard safety gate preventing bulk certificate email delivery before explicit Admin approval.
 */
export function assertBatchCanDispatch({ batch, items = [] } = {}) {
  if (!batch) {
    return { ok: false, error: 'Select a saved Certificate Batch first.' };
  }
  if (batch.status !== 'approved') {
    return {
      ok: false,
      error: `Explicit Admin Batch Approval is required before dispatching emails (current status: ${batch.status}).`
    };
  }
  const sendable = (items || []).filter(
    (it) => it.approval_selected && it.eligibility_status !== 'ineligible' && EMAIL_RE.test(String(it.recipient_email || ''))
  );
  if (sendable.length === 0) {
    return { ok: false, error: 'No approved recipients with valid email addresses found in this batch.' };
  }
  return { ok: true, error: null, sendable };
}

/**
 * Builds Colab-compatible normalized export sheet payload (`triggerXlsxDownload` & CSV compatible).
 */
export function buildColabCertificateWorkbook({ batch = {}, items = [], siteOrigin = 'https://antharikshatrekkers.com' } = {}) {
  const origin = String(siteOrigin || 'https://antharikshatrekkers.com').replace(/\/+$/, '');
  return {
    sheetName: 'Colab Certificates',
    headers: [
      'Certificate Ref',
      'Participant Name',
      'Recipient Email',
      'Trek ID',
      'Trek Name',
      'Trek Date',
      'Batch Code',
      'Eligibility Status',
      'Approval Selected',
      'Email Delivery Status',
      'Verify URL'
    ],
    rows: (items || []).map((item) => [
      item.certificate_ref || 'PENDING_ISSUE',
      item.participant_name || '',
      item.recipient_email || '',
      item.trek_id || batch.trek_id || '',
      item.trek_name || batch.trek_name || '',
      item.trek_date || batch.departure_date || '',
      batch.batch_code || '',
      item.eligibility_status || 'eligible',
      item.approval_selected ? 'APPROVED' : 'EXCLUDED',
      item.email_status || 'pending_approval',
      item.certificate_ref ? `${origin}/verify-certificate?ref=${encodeURIComponent(item.certificate_ref)}` : ''
    ])
  };
}
