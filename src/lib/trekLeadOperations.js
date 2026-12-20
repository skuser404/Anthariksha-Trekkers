/**
 * Enterprise Trek Lead Operations domain helpers:
 *  - Role-Based Access Control (RBAC) permissions matrix
 *  - Participant Sheet (.xlsx / .xls / .csv) validation & non-silent error export
 *  - Interactive & batch attendance calculation with contradiction checks
 *  - Immutable collection ledger validation & running balance calculation
 *  - Versioned Trek Completion Report snapshot builders
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const OPS_ROLES = Object.freeze(['super_admin', 'admin', 'operations_manager', 'trek_lead']);

export const OPS_PERMISSIONS_MATRIX = Object.freeze({
  super_admin: {
    label: 'Super Admin',
    accounts_manage: true,
    plans_manage: true,
    sheet_upload: true,
    send_assignment: true,
    guides_manage: true,
    participants_view_all: true,
    attendance_manage: true,
    collections_verify: true,
    collections_submit: true,
    reports_review: true,
    reports_submit: true,
    photos_view_all: true,
    photos_upload: true
  },
  admin: {
    label: 'Admin',
    accounts_manage: true,
    plans_manage: true,
    sheet_upload: true,
    send_assignment: true,
    guides_manage: true,
    participants_view_all: true,
    attendance_manage: true,
    collections_verify: true,
    collections_submit: true,
    reports_review: true,
    reports_submit: true,
    photos_view_all: true,
    photos_upload: true
  },
  operations_manager: {
    label: 'Operations Manager',
    accounts_manage: true,
    plans_manage: true,
    sheet_upload: true,
    send_assignment: true,
    guides_manage: true,
    participants_view_all: true,
    attendance_manage: true,
    collections_verify: false, // Finance/Admin verifies authoritative settlements
    collections_submit: true,
    reports_review: true,
    reports_submit: true,
    photos_view_all: true,
    photos_upload: true
  },
  trek_lead: {
    label: 'Trek Lead (Least Privilege)',
    accounts_manage: false,
    plans_manage: false,
    sheet_upload: false,
    send_assignment: false,
    guides_manage: false,
    participants_view_all: false, // Assigned plans/departures only
    attendance_manage: true,
    collections_verify: false, // Cannot mark own field collections verified or alter booking totals
    collections_submit: true,
    reports_review: false,
    reports_submit: true,
    photos_view_all: false, // Assigned plan evidence only via signed URLs
    photos_upload: true
  }
});

export function canPerformOpsAction(roleTier, permissionKey) {
  const tier = OPS_PERMISSIONS_MATRIX[String(roleTier || '').toLowerCase()];
  if (!tier) return false;
  return Boolean(tier[permissionKey]);
}

export function resolveOpsRoleTier(adminRoleKey = '', hasLeadProfile = false) {
  if (adminRoleKey === 'super_admin') return 'super_admin';
  if (adminRoleKey === 'admin') return 'admin';
  if (['booking_admin', 'support_admin', 'operations_manager'].includes(adminRoleKey)) return 'operations_manager';
  if (hasLeadProfile) return 'trek_lead';
  return 'unassigned';
}

export const TREK_LOCATION_OPTIONS = Object.freeze([
  'Kudremukh',
  'Kyatanamakki',
  'Gokarna Beach',
  'Coorg / Pushpagiri',
  'Chikmagalur / Mullayanagiri',
  'Kodachadri',
  'Kumara Parvatha',
  'Bengaluru Hub Pickup',
  'Mysuru Pickup',
  'Other Assigned Location'
]);

export const PHOTO_EVIDENCE_CATEGORIES = Object.freeze([
  { value: 'group_photo', label: 'Group / Summit Photo' },
  { value: 'payment_proof', label: 'UPI / Cash Payment Proof' },
  { value: 'receipt', label: 'Transport / Fuel / Vendor Receipt' },
  { value: 'trail_condition', label: 'Trail / Weather Condition' },
  { value: 'attendance_sheet', label: 'Signed Attendance Sheet' },
  { value: 'safety_incident', label: 'Safety / First-Aid Note Photo' }
]);

function parseMoneyInr(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const cleaned = String(raw).replace(/[₹,\s]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Validates Admin-uploaded Trek Participant Sheet rows without silent skips.
 * Collects exact row numbers and human-readable errors for every invalid record.
 */
export function validateParticipantSheetRows(rawRows = [], { defaultPickup = '' } = {}) {
  const validRows = [];
  const invalidRows = [];
  const seenEmails = new Set();

  for (let i = 0; i < (Array.isArray(rawRows) ? rawRows : []).length; i += 1) {
    const r = rawRows[i] || {};
    const rowNumber = Number(r.rowNumber || i + 2);
    const errors = [];

    const name = String(r.customer_name || r.participant_name || r.full_name || '').trim();
    const email = String(r.email || '').trim().toLowerCase();
    const phone = String(r.phone || '').replace(/[^\d+]/g, '').trim();
    const pickup = String(r.pickup_location || r.pickup_point || defaultPickup || 'Main Pickup').trim();
    const bookingRef = String(r.booking_id || r.booking_code || r.booking_ref || '').trim() || null;
    const emergencyContact = String(r.emergency_contact || '').trim() || null;
    const notes = String(r.notes || '').trim() || null;

    if (name.length < 2) errors.push('Participant name missing or < 2 characters');
    if (!EMAIL_RE.test(email)) errors.push('Invalid email address');
    if (seenEmails.has(email) && EMAIL_RE.test(email)) errors.push('Duplicate participant email in sheet');
    if (phone && phone.replace(/\D/g, '').length < 7) errors.push('Phone number appears shorter than 7 digits');

    const expRaw = parseMoneyInr(r.expected_amount_inr ?? r.expected_inr ?? r.total_inr ?? r.expected_amount);
    const paidRaw = parseMoneyInr(r.paid_amount_inr ?? r.paid_inr ?? r.paid_amount);
    const pendRaw = parseMoneyInr(r.pending_amount_inr ?? r.pending_inr ?? r.pending_amount ?? r.balance_inr);

    if (Number.isNaN(expRaw)) errors.push('Expected amount is not a valid number');
    if (Number.isNaN(paidRaw)) errors.push('Paid amount is not a valid number');
    if (Number.isNaN(pendRaw)) errors.push('Pending amount is not a valid number');

    const expectedInr = Number.isFinite(expRaw) ? expRaw : 0;
    const paidInr = Number.isFinite(paidRaw) ? paidRaw : 0;
    const pendingInr = Number.isFinite(pendRaw) ? pendRaw : Math.max(0, expectedInr - paidInr);

    if (expectedInr < 0 || paidInr < 0 || pendingInr < 0) {
      errors.push('Negative amounts are not allowed');
    }
    if (Number.isFinite(expRaw) && Number.isFinite(paidRaw) && Number.isFinite(pendRaw)) {
      if (Math.abs((paidInr + pendingInr) - expectedInr) > 1) {
        errors.push(`Contradictory amounts: Paid (${paidInr}) + Pending (${pendingInr}) != Expected (${expectedInr})`);
      }
    }

    if (EMAIL_RE.test(email)) seenEmails.add(email);

    if (errors.length > 0) {
      invalidRows.push({
        rowNumber,
        participant_name: name,
        email,
        phone,
        pickup_location: pickup,
        booking_ref: bookingRef,
        expected_amount_inr: Number.isFinite(expectedInr) ? expectedInr : 0,
        paid_amount_inr: Number.isFinite(paidInr) ? paidInr : 0,
        pending_amount_inr: Number.isFinite(pendingInr) ? pendingInr : 0,
        errors
      });
    } else {
      validRows.push({
        rowNumber,
        participant_name: name,
        email,
        phone,
        pickup_location: pickup,
        booking_ref: bookingRef,
        emergency_contact: emergencyContact,
        notes,
        expected_amount_inr: expectedInr,
        paid_amount_inr: paidInr,
        pending_amount_inr: pendingInr,
        expected_amount_paise: Math.round(expectedInr * 100),
        paid_before_trek_paise: Math.round(paidInr * 100),
        pending_amount_paise: Math.round(pendingInr * 100),
        attendance_status: 'pending'
      });
    }
  }

  const expectedTotalInr = validRows.reduce((s, r) => s + r.expected_amount_inr, 0);
  const paidTotalInr = validRows.reduce((s, r) => s + r.paid_amount_inr, 0);
  const pendingTotalInr = validRows.reduce((s, r) => s + r.pending_amount_inr, 0);

  return {
    validRows,
    invalidRows,
    summary: {
      total: validRows.length + invalidRows.length,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
      expectedTotalInr,
      paidTotalInr,
      pendingTotalInr
    }
  };
}

export function buildParticipantSheetErrorWorkbook(invalidRows = []) {
  return {
    sheetName: 'Import Errors',
    headers: ['Row #', 'Participant Name', 'Email', 'Phone', 'Pickup Location', 'Validation Errors'],
    rows: (Array.isArray(invalidRows) ? invalidRows : []).map((r) => [
      r.rowNumber,
      r.participant_name || '',
      r.email || '',
      r.phone || '',
      r.pickup_location || '',
      (r.errors || []).join('; ')
    ])
  };
}

/**
 * Computes attendance percentage cleanly and rejects contradictory counts.
 * Supports either per-participant statuses OR explicit total/present/absent inputs.
 */
export function calculateAttendanceSummary(participants = [], manualOverride = null) {
  if (manualOverride && typeof manualOverride === 'object') {
    const total = Number(manualOverride.total);
    const present = Number(manualOverride.present);
    const absent = Number(manualOverride.absent);
    if (!Number.isInteger(total) || total < 0 || !Number.isInteger(present) || present < 0 || !Number.isInteger(absent) || absent < 0) {
      return { ok: false, error: 'Total, present, and absent counts must be non-negative whole numbers.' };
    }
    if (total === 0) {
      return { ok: false, error: 'Total participant count must be at least 1 to record attendance.' };
    }
    if (present > total || absent > total) {
      return { ok: false, error: 'Present or absent count cannot exceed total assigned participants.' };
    }
    if (present + absent > total) {
      return { ok: false, error: `Contradictory counts: Present (${present}) + Absent (${absent}) exceeds Total (${total}).` };
    }
    const unmarked = total - present - absent;
    const percentage = Math.round((present / total) * 1000) / 10;
    const explicitAbsentNames = Array.isArray(manualOverride.absentNames)
      ? manualOverride.absentNames.map((n) => String(n || '').trim()).filter(Boolean)
      : [];
    return { ok: true, error: null, total, present, absent, unmarked, percentage, absentNames: explicitAbsentNames };
  }

  const list = Array.isArray(participants) ? participants : [];
  const total = list.length;
  if (total === 0) {
    return { ok: true, error: null, total: 0, present: 0, absent: 0, unmarked: 0, percentage: 0, absentNames: [] };
  }

  let present = 0;
  let absent = 0;
  const absentNames = [];
  for (const p of list) {
    const st = String(p?.attendance_status || p?.pickup_status || 'pending').toLowerCase();
    if (st === 'present' || st === 'arrived' || st === 'completed') {
      present += 1;
    } else if (st === 'absent' || st === 'no_show' || st === 'cancelled') {
      absent += 1;
      const nm = p?.participant_name || p?.full_name || p?.email || 'Unnamed participant';
      absentNames.push(nm);
    }
  }
  const unmarked = Math.max(0, total - present - absent);
  const percentage = Math.round((present / total) * 1000) / 10;
  return { ok: true, error: null, total, present, absent, unmarked, percentage, absentNames };
}

/**
 * Normalizes a collection ledger input and ensures authoritative gateway totals are never overwritten.
 */
export function validateFieldCollectionInput({ participant, amountInr, method, reference = '', location = '', remarks = '' }) {
  if (!participant) return { ok: false, error: 'Select an assigned participant from the searchable dropdown.' };
  const amountNum = Number(amountInr);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    return { ok: false, error: 'Collection amount must be a positive INR amount.' };
  }
  if (amountNum > 250000) {
    return { ok: false, error: 'Amount exceeds single field-collection entry safety cap (INR 2,50,000).' };
  }
  const cleanMethod = String(method || '').toLowerCase();
  if (!['cash', 'upi', 'card', 'other_authorised'].includes(cleanMethod)) {
    return { ok: false, error: 'Choose Cash, UPI, Card, or Authorized Transfer.' };
  }
  const refTrim = String(reference || '').trim();
  if (cleanMethod === 'upi' && refTrim.length < 4) {
    return { ok: false, error: 'Enter the UPI transaction reference ID (at least 4 characters).' };
  }
  if (!String(location || '').trim()) {
    return { ok: false, error: 'Select or enter the collection location.' };
  }
  return {
    ok: true,
    error: null,
    amountPaise: Math.round(amountNum * 100),
    method: cleanMethod === 'card' ? 'other_authorised' : cleanMethod,
    reference: refTrim || null,
    location: String(location).trim(),
    remarks: String(remarks || '').trim() || null
  };
}

/**
 * Builds an immutable version snapshot payload for Versioned Trek Completion Reports.
 */
export function buildReportVersionSnapshot({ existingVersions = [], form = {}, actorEmail = '' }) {
  const maxVersion = (Array.isArray(existingVersions) ? existingVersions : []).reduce(
    (max, v) => Math.max(max, Number(v?.version_no || 0)),
    0
  );
  const nextVersion = maxVersion + 1;
  const summary = String(form.summary || '').trim();
  if (summary.length < 15) {
    return { ok: false, error: 'Trek completion summary must be at least 15 characters.' };
  }
  return {
    ok: true,
    versionNo: nextVersion,
    snapshot: {
      version_no: nextVersion,
      summary,
      weather_trail_notes: String(form.weather_trail_notes || '').trim(),
      transport_punctuality: String(form.transport_punctuality || '').trim(),
      safety_incidents_notes: String(form.safety_incidents_notes || '').trim(),
      absentee_followup_notes: String(form.absentee_followup_notes || '').trim(),
      recommendations: String(form.recommendations || '').trim(),
      attendance_percentage: Number.isFinite(Number(form.attendance_percentage)) ? Number(form.attendance_percentage) : null,
      total_collected_inr: Number.isFinite(Number(form.total_collected_inr)) ? Number(form.total_collected_inr) : 0,
      submitted_by_email: actorEmail,
      created_at: new Date().toISOString()
    }
  };
}
