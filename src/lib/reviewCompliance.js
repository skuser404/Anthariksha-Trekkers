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
