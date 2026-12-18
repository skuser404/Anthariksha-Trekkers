// Operations reports for the admin panel. All data comes from server functions:
//   * admin_operations_report / admin_export_report (staging step 76): permission-checked, contact
//     details masked, exports audited (actor, time, report, row count, personal-data flag);
//   * admin_report (staging step 62): fallback for its nine reports when step 76 is not installed.
// No report reads customer tables from the browser, and nothing is exported without the server
// export function (bookings.export / analytics.export + MFA). Unit-tested in
// scripts/test_consolidated_remediation.mjs.

/** Report list. Keys and titles are the server's (step 76 _report_catalogue). */
export const REPORTS = [
  { key: 'bookings_daily', label: 'Bookings by day', group: 'Bookings' },
  { key: 'bookings_weekly', label: 'Bookings by week', group: 'Bookings' },
  { key: 'booking_stages', label: 'Enquiries and bookings by stage', group: 'Bookings' },
  { key: 'enquiry_funnel', label: 'Enquiry conversion by trip', group: 'Bookings', legacy: true },
  { key: 'cancellations', label: 'Cancellations', group: 'Bookings', legacy: true },
  { key: 'revenue_monthly', label: 'Revenue by month', group: 'Finance' },
  { key: 'revenue_by_trip', label: 'Revenue by trip', group: 'Finance', legacy: true },
  { key: 'payments', label: 'Payments received', group: 'Finance', legacy: true },
  { key: 'outstanding', label: 'Balances due', group: 'Finance', legacy: true, personal: true },
  { key: 'refunds', label: 'Refunds', group: 'Finance', legacy: true },
  { key: 'collections', label: 'Cash collections by Trek Leads', group: 'Finance', legacy: true },
  { key: 'customers', label: 'Customers (contact details masked)', group: 'Customers', personal: true },
  { key: 'departures', label: 'Departures', group: 'Operations', legacy: true },
  { key: 'pickup_transport', label: 'Pickups and transport', group: 'Operations' },
  { key: 'trek_leads', label: 'Trek Lead activity', group: 'Operations' },
  { key: 'incidents', label: 'Incidents', group: 'Operations' },
  { key: 'communications', label: 'WhatsApp messages (counts only)', group: 'Communications' },
  { key: 'coupons', label: 'Coupon redemptions', group: 'Campaigns', legacy: true },
  { key: 'campaign_performance', label: 'Campaigns and coupons', group: 'Campaigns' },
  { key: 'grievances', label: 'Grievances (redressal timelines)', group: 'Compliance' },
];

export const findReport = (key) => REPORTS.find((r) => r.key === key) || REPORTS[0];

/** True when the error means the server function is not installed in this database. */
export function isMissingFunction(err) {
  if (!err) return false;
  return err.code === '42883' || err.code === 'PGRST202' || /could not find the function/i.test(err.message || '');
}

const rowsOf = (data) => (Array.isArray(data?.rows) ? data.rows : Array.isArray(data) ? data : []);

/**
 * Loads one report. Returns { rows, source, columns?, missing?, error? }.
 * missing: 'step76' (report needs step 76) or 'step62' (no report functions at all).
 */
export async function fetchReport(client, key, from = null, to = null, limit = 500) {
  const def = findReport(key);
  const op = await client.rpc('admin_operations_report', { p_report: def.key, p_from: from, p_to: to, p_limit: limit });
  if (!op.error) return { rows: rowsOf(op.data), columns: op.data?.columns || null, source: 'admin_operations_report' };
  if (!isMissingFunction(op.error)) return { rows: [], error: op.error };
  if (!def.legacy) return { rows: [], missing: 'step76' };
  const legacy = await client.rpc('admin_report', { p_report: def.key, p_from: from, p_to: to, p_limit: limit });
  if (!legacy.error) return { rows: rowsOf(legacy.data), source: 'admin_report' };
  if (isMissingFunction(legacy.error)) return { rows: [], missing: 'step62' };
  return { rows: [], error: legacy.error };
}

/**
 * Server-side, audited CSV export. Returns { csv, filename, rowCount, truncated } or
 * { missing: 'step76' } or { error }.
 */
export async function exportReport(client, key, from = null, to = null) {
  const def = findReport(key);
  const { data, error } = await client.rpc('admin_export_report', { p_report: def.key, p_from: from, p_to: to });
  if (error) return isMissingFunction(error) ? { missing: 'step76' } : { error };
  return {
    csv: String(data?.csv || ''),
    filename: data?.filename || `anthariksha-${def.key}.csv`,
    rowCount: Number(data?.row_count || 0),
    truncated: Boolean(data?.truncated),
  };
}

/** Plain-language text for a report or export error. */
export function explainReportError(err) {
  if (!err) return '';
  if (err.code === '42501') return String(err.message || '').replace(/^Permission denied:\s*/i, '') || 'You do not have permission for this report.';
  return err.message || 'The report could not be loaded.';
}

export const MISSING_TEXT = {
  step76: 'This report and audited CSV exports need staging step 76 (76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql), which is not installed in this database.',
  step62: 'Server reports need staging step 62 (62_OPERATIONS_REPORTING_MIGRATION.sql), which is not installed in this database.',
};
