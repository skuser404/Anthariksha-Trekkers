/**
 * Pure review compliance, validation, rating math, and Excel-safe export helpers.
 * Zero React or Supabase SDK dependencies so Node tests and UI share one source.
 */

export const REVIEW_CONSENT_VERSION = 'dpdp-2025-v1';

export const DEFAULT_TREK_LEADERS = [
  { id: 'leader-manoj', slug: 'manoj', display_name: 'Manoj', is_active: true, display_order: 10 },
  { id: 'leader-harsh', slug: 'harsh', display_name: 'Harsh', is_active: true, display_order: 20 },
  { id: 'leader-hari-krishna', slug: 'hari-krishna', display_name: 'Hari Krishna', is_active: true, display_order: 30 },
  { id: 'leader-sunil', slug: 'sunil', display_name: 'Sunil', is_active: true, display_order: 40 },
  { id: 'leader-devaraju', slug: 'devaraju', display_name: 'Devaraju', is_active: true, display_order: 50 }
];

export const RATING_CATEGORIES = [
  {
    key: 'overall',
    label: 'Overall Trek Experience',
    required: true,
    allowNA: false,
    subratings: [],
    commentLabel: 'Written overall review (optional)'
  },
  {
    key: 'bus',
    label: 'Bus / Tempo Traveller',
    required: false,
    allowNA: true,
    subratings: [
      { key: 'cleanliness', label: 'Vehicle cleanliness' },
      { key: 'comfort', label: 'Seating comfort' },
      { key: 'punctuality', label: 'Punctuality' },
      { key: 'driver_behaviour', label: 'Driver behaviour' }
    ],
    commentLabel: 'Bus / Tempo Traveller feedback (optional)'
  },
  {
    key: 'homestay',
    label: 'Homestay / Accommodation',
    required: false,
    allowNA: true,
    subratings: [
      { key: 'cleanliness', label: 'Room cleanliness' },
      { key: 'washroom_hygiene', label: 'Washroom hygiene' },
      { key: 'hospitality', label: 'Hospitality' },
      { key: 'facilities', label: 'Facilities' },
      { key: 'food', label: 'Food' },
      { key: 'overall', label: 'Overall accommodation experience' }
    ],
    commentLabel: 'Would you like to share a comment about this homestay?'
  },
  {
    key: 'jeep',
    label: 'Jeep / Local Transportation',
    required: false,
    allowNA: true,
    subratings: [
      { key: 'safety', label: 'Safety' },
      { key: 'comfort', label: 'Comfort' },
      { key: 'driver_behaviour', label: 'Driver behaviour' },
      { key: 'punctuality', label: 'Punctuality' }
    ],
    commentLabel: 'Jeep / local transport feedback (optional)'
  },
  {
    key: 'trek_leader',
    label: 'Trek Leader / Guide',
    required: false,
    allowNA: true,
    subratings: [
      { key: 'coordination', label: 'Coordination' },
      { key: 'safety_guidance', label: 'Safety guidance' },
      { key: 'knowledge', label: 'Knowledge' },
      { key: 'communication', label: 'Communication' },
      { key: 'support_behaviour', label: 'Support and behaviour' }
    ],
    commentLabel: 'Trek Leader / Guide feedback (optional)'
  },
  {
    key: 'food',
    label: 'Food & Refreshments',
    required: false,
    allowNA: true,
    subratings: [
      { key: 'taste', label: 'Taste' },
      { key: 'hygiene', label: 'Hygiene' },
      { key: 'quantity', label: 'Quantity' },
      { key: 'timeliness', label: 'Timeliness' }
    ],
    commentLabel: 'Food and refreshments feedback (optional)'
  }
];

/** Strips HTML angle brackets and control characters to keep stored text plain and safe. */
export function sanitizeReviewText(value, maxLen = 600) {
  return String(value ?? '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/** Normalizes a star rating; returns null strictly for Not Applicable (never coerces N/A to 0). */
export function normalizeStarOrNull(val) {
  if (val === null || val === undefined || val === '' || val === 'not_applicable') return null;
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1 || n > 5) return null;
  return n;
}

/** Normalizes certificate display name: preserves capitalization/characters while trimming outer/redundant whitespace. */
export function normalizeCertificateName(raw) {
  return String(raw ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function isValidEmailFormat(email) {
  const clean = String(email ?? '').trim();
  if (!clean || clean.length > 254) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(clean);
}

/** Validates complete detailed review submission prior to RPC invocation. */
export function validateDetailedReviewPayload(payload = {}) {
  if (!payload.booking_id) return 'Please select your verified trek booking.';
  const overall = normalizeStarOrNull(payload.rating);
  if (!overall) return 'Select an Overall Trek Experience rating from 1 to 5 stars.';

  if (payload.bus_used === true && !normalizeStarOrNull(payload.bus_rating)) {
    return 'Rate the Bus / Tempo Traveller service or mark it Not Applicable.';
  }
  if (payload.homestay_used === true && !normalizeStarOrNull(payload.homestay_rating)) {
    return 'Rate the Homestay / Accommodation or mark it Not Applicable.';
  }
  if (payload.jeep_used === true && !normalizeStarOrNull(payload.jeep_rating)) {
    return 'Rate Jeep / Local Transportation or mark it Not Applicable.';
  }
  if (payload.food_used === true && !normalizeStarOrNull(payload.food_rating)) {
    return 'Rate Food & Refreshments or mark it Not Applicable.';
  }

  const certName = normalizeCertificateName(payload.certificate_full_name);
  const certEmail = String(payload.certificate_email ?? '').trim();
  if (certName && certName.length < 2) {
    return 'Certificate full name must be at least 2 characters.';
  }
  if (certEmail && !isValidEmailFormat(certEmail)) {
    return 'Enter a valid email address for certificate delivery.';
  }
  if (certName && !certEmail) {
    return 'Enter an email address if you want certificate delivery details recorded.';
  }
  return null;
}

/**
 * Computes average rating from a list of reviews and a field extractor,
 * explicitly excluding null / undefined / "Not Applicable" entries (never averaging zeros).
 */
export function computeCategoryAverage(reviews = [], fieldName = 'rating') {
  let sum = 0;
  let count = 0;
  for (const r of Array.isArray(reviews) ? reviews : []) {
    const val = normalizeStarOrNull(r?.[fieldName]);
    if (val !== null) {
      sum += val;
      count += 1;
    }
  }
  return count > 0 ? { average: Number((sum / count).toFixed(2)), count } : { average: null, count: 0 };
}

/** Resolves public display name strictly honoring explicit public_name_consent. */
export function resolvePublicReviewerName(row) {
  if (!row || !row.public_name_consent) return 'Anonymous';
  const clean = sanitizeReviewText(row.reviewer_name, 60);
  return clean && clean.toLowerCase() !== 'anonymous' ? clean : 'Verified trekker';
}

function escapeCsvCell(val) {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  // Neutralize Excel formula injection even after leading whitespace (=, +, -, @, tab, cr)
  if (/^(?:\s*[=+\-@]|[\t\r])/.test(str)) str = `'${str}`;
  if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

/** Builds UTF-8 BOM Excel-compatible CSV for admin certificate delivery exports (deduplicated). */
export function buildCertificateExcelCsv(rows = []) {
  const headers = [
    'Booking Reference',
    'Trek Name',
    'Batch / Date',
    'Certificate Full Name',
    'Certificate Email',
    'Moderation Status',
    'Submitted At'
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  const seen = new Set();
  for (const r of Array.isArray(rows) ? rows : []) {
    const dedupeKey = r?.review_id || (r?.booking_ref ? `ref:${r.booking_ref}` : null);
    if (dedupeKey) {
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
    }
    lines.push(
      [
        r.booking_ref || '',
        r.trek_name || r.trek_id || '',
        r.batch_label || r.trek_date || '',
        r.certificate_full_name || '',
        r.certificate_email || '',
        r.moderation_status || '',
        r.submitted_at ? String(r.submitted_at).slice(0, 19).replace('T', ' ') : ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

const NON_TREK_CERT_CATEGORIES = new Set(['state_tourism', 'homestays', 'sightseeing', 'other']);
const NON_TREK_CERT_IDS = new Set(['chikmagalur-backpacking']);

/**
 * Completion certificates are restricted strictly to completed trekking departures.
 * Sightseeing tours, homestay-only stays, and non-trek custom bookings are excluded.
 */
export const REVIEW_PRIVACY_NOTICE =
  'Your information is collected only for review management, service improvement and the purposes explained in our privacy policy. Your personal information will not be sold or shared for marketing purposes. We protect your information using appropriate security controls.';

export const REVIEW_STATUS_LABELS = Object.freeze({
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  needs_clarification: 'Needs clarification',
  changes_requested: 'Needs clarification',
  archived: 'Archived'
});

/** Derives explicit verification tiers without ever claiming unverified rows are verified. */
export function describeReviewVerificationTiers(row = {}) {
  const tiers = ['Customer-submitted'];
  if (row.identity_verified === true) tiers.push('Identity-verified');
  if (row.participation_verified === true || (row.source === 'customer' && row.is_verified === true && row.participation_verified !== false)) {
    tiers.push('Participation-verified');
  }
  if (row.moderation_status === 'approved') tiers.push('Admin-approved');
  return tiers;
}

/** Validates the open 16-field review submission (with optional login/guest support). */
export function validateOpenReviewPayload(payload = {}) {
  const customerName = sanitizeReviewText(payload.customer_name || payload.display_name, 120);
  if (customerName.length < 2) return 'Enter your full name (at least 2 characters).';

  const trekId = sanitizeReviewText(payload.trek_id, 120);
  const trekName = sanitizeReviewText(payload.trek_name, 160);
  if (!trekId && !trekName) return 'Choose a trek or destination from the list.';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(payload.participation_date || '').trim())) {
    return 'Select your trek participation date.';
  }

  const overall = normalizeStarOrNull(payload.rating);
  if (!overall) return 'Select an Overall rating from 1 to 5 stars.';

  const email = String(payload.email ?? '').trim();
  if (email && !isValidEmailFormat(email)) {
    return 'Enter a valid email address.';
  }

  const certName = normalizeCertificateName(payload.certificate_full_name);
  const certEmail = String(payload.certificate_email ?? email).trim();
  if (certName && certName.length < 2) {
    return 'Certificate display name must be at least 2 characters.';
  }
  if (certName && !isValidEmailFormat(certEmail)) {
    return 'Enter a valid email address to receive your participation certificate.';
  }
  if (payload.is_guest && !email) {
    return 'Enter your email address so our team can verify participation or follow up if needed.';
  }
  return null;
}

/** Builds structured workbook matrix `{ headers, rows, sheetName }` for full review `.xlsx` export. */
export function buildFullReviewsWorkbook(rows = [], { trekNames = {}, includeEmail = false } = {}) {
  const headers = [
    'Review ID',
    'Customer Name',
    ...(includeEmail ? ['Email'] : []),
    'Trek',
    'Participation Date',
    'Overall Rating',
    'Trek Experience Rating',
    'Trek Lead',
    'Trek Lead Rating',
    'Transportation Rating',
    'Coordination Rating',
    'Safety Rating',
    'What Did You Enjoy Most',
    'What Could Be Improved',
    'Review Text',
    'Submission Date',
    'Moderation Status',
    'Verification Status',
    'Certificate Display Name',
    'Certificate Approval Status'
  ];

  const matrixRows = (Array.isArray(rows) ? rows : []).map((r) => {
    const verificationText = describeReviewVerificationTiers(r).join(' · ');
    const statusLabel = REVIEW_STATUS_LABELS[r.moderation_status] || r.moderation_status || 'Pending';
    const trekTitle = r.trek_name || (r.trek_id ? trekNames[r.trek_id] || r.trek_id : 'General');
    const score = (v) => {
      const n = normalizeStarOrNull(v);
      return n !== null ? n : 'N/A';
    };
    return [
      r.id || r.review_id || '',
      r.private_traveller_name || r.reviewer_name || '',
      ...(includeEmail ? [r.submitter_email || r.certificate_email || ''] : []),
      trekTitle,
      r.participation_date || r.review_date || r.trek_date || '',
      score(r.rating),
      score(r.trek_experience_rating ?? r.rating),
      r.trek_leader_name || 'N/A',
      score(r.trek_leader_rating),
      score(r.transportation_rating ?? r.bus_rating ?? r.jeep_rating),
      score(r.coordination_rating),
      score(r.safety_rating),
      r.enjoyed_most || '',
      r.could_improve || r.general_suggestion || '',
      r.overall_review || r.body || '',
      r.submitted_at || r.created_at ? String(r.submitted_at || r.created_at).slice(0, 19).replace('T', ' ') : '',
      statusLabel,
      verificationText,
      r.certificate_full_name || '',
      r.certificate_approval_status || (r.certificate_full_name ? 'pending' : 'not_requested')
    ];
  });

  return { headers, rows: matrixRows, sheetName: 'Trek Reviews' };
}

/** Builds structured workbook matrix for approved/requested certificates `.xlsx` export. */
export function buildCertificatesWorkbook(rows = [], { includeEmail = true } = {}) {
  const headers = [
    'Review / Record ID',
    'Booking Reference',
    'Trek Name',
    'Batch / Date',
    'Certificate Display Name',
    ...(includeEmail ? ['Certificate Email'] : []),
    'Moderation Status',
    'Verification Status',
    'Certificate Approval Status',
    'Submitted At'
  ];
  const seen = new Set();
  const matrixRows = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const key = r?.review_id || r?.id || (r?.booking_ref ? `ref:${r.booking_ref}` : null);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    matrixRows.push([
      r.review_id || r.id || '',
      r.booking_ref || 'Direct / Offline',
      r.trek_name || r.trek_id || '',
      r.batch_label || r.participation_date || r.trek_date || '',
      r.certificate_full_name || '',
      ...(includeEmail ? [r.certificate_email || ''] : []),
      REVIEW_STATUS_LABELS[r.moderation_status] || r.moderation_status || '',
      describeReviewVerificationTiers(r).join(' · '),
      r.certificate_approval_status || 'pending',
      r.submitted_at ? String(r.submitted_at).slice(0, 19).replace('T', ' ') : ''
    ]);
  }
  return { headers, rows: matrixRows, sheetName: 'Certificates' };
}

export function isTrekBookingEligibleForCertificate(booking, trekRow = null) {
  if (!booking || booking.status !== 'completed') return false;
  const trekId = String(booking.trek_id || '').trim();
  if (!trekId) return false;
  if (NON_TREK_CERT_IDS.has(trekId)) return false;
  const cat = String(
    trekRow?.experience_category || trekRow?.experienceCategory || booking.experience_category || ''
  )
    .trim()
    .toLowerCase();
  if (cat && NON_TREK_CERT_CATEGORIES.has(cat)) return false;
  return true;
}
