/**
 * Phase 3B & Phase 4 regression suite:
 * - Financial calculations, expense validation, separation of duties & CSV sanitization
 * - Executive Dashboard KPI registry & date validation
 * - Consent-aware Analytics foundation (14 events, zero PII, dedup, UTM, zero live IDs)
 * - Controlled Notification Automation (8 triggers, idempotency, retries, consent/suppression, mock adapter)
 * - UI & SQL 113 package contracts
 * Synthetic non-PII fixtures only. Zero network calls, zero external sends.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

await check('01_finance_profitability_separates_cash_flow_from_contribution', async () => {
  const { computeDepartureProfitability } = await import('../src/lib/finance.js');
  const res = computeDepartureProfitability({
    grossBookingValuePaise: 1800000,
    discountsPaise: 100000,
    collectedCashPaise: 1000000,
    pendingCollectionsPaise: 700000,
    refundsPaise: 50000,
    expenses: [
      { amount_paise: 300000, approval_status: 'approved', category_code: 'transport', is_allocated: false },
      { amount_paise: 25000, approval_status: 'approved', category_code: 'gateway_fee', is_allocated: false },
      { amount_paise: 75000, approval_status: 'approved', category_code: 'misc_operations', is_allocated: true },
      { amount_paise: 99999, approval_status: 'submitted', category_code: 'food_catering', is_allocated: false },
      { amount_paise: 50000, approval_status: 'approved', payment_status: 'voided', category_code: 'transport' },
    ],
  });
  assert.equal(res.netRevenuePaise, 1650000);
  assert.equal(res.directExpensesPaise, 300000);
  assert.equal(res.gatewayFeesPaise, 25000);
  assert.equal(res.allocatedExpensesPaise, 75000);
  assert.equal(res.unapprovedExpensesPaise, 99999);
  assert.equal(res.netOperatingContributionPaise, 1250000);
  assert.equal(res.netCashFlowPaise, 550000);
  assert.equal(res.profitMarginPct, 75.76);

  const zero = computeDepartureProfitability({});
  assert.equal(zero.profitMarginPct, null);
});

await check('02_finance_expense_validation_sod_and_csv', async () => {
  const { validateExpenseInput, canApproveExpense, sanitizeCsvCell } = await import('../src/lib/finance.js');
  const cat = { label: 'Transport', requires_receipt: true };
  assert.equal(validateExpenseInput({
    category_id: '11111111-1111-1111-1111-111111111111',
    description: 'Bus hire',
    amount_paise: 250000,
    approval_status: 'submitted',
    receipt_document_ref: 'https://public.example/bill.pdf',
  }, cat).ok, false);
  assert.equal(validateExpenseInput({
    category_id: '11111111-1111-1111-1111-111111111111',
    description: 'Bus hire',
    amount_paise: 250000,
    approval_status: 'approved',
  }, cat).ok, false);
  assert.equal(validateExpenseInput({
    category_id: '11111111-1111-1111-1111-111111111111',
    description: 'Bus hire',
    amount_paise: 250000,
    approval_status: 'submitted',
    receipt_document_ref: 'ops-evidence/dep-1/bill.pdf',
  }, cat).ok, true);

  assert.equal(canApproveExpense({ actorId: 'u1', roleKey: 'finance_admin', permissions: ['finance.approve'], expense: { approval_status: 'submitted', recorded_by: 'u1' } }).allowed, false);
  assert.equal(canApproveExpense({ actorId: 'u2', roleKey: 'finance_admin', permissions: ['finance.approve'], expense: { approval_status: 'submitted', recorded_by: 'u1' } }).allowed, true);
  assert.equal(canApproveExpense({ actorId: 'u1', roleKey: 'read_only_auditor', permissions: ['finance.view'], expense: { approval_status: 'submitted', recorded_by: 'u2' } }).allowed, false);
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
});

await check('03_executive_kpi_registry_and_date_validation', async () => {
  const { EXECUTIVE_KPI_DEFS, validateDateRange, formatKpiValue } = await import('../src/lib/executiveKpis.js');
  assert.ok(EXECUTIVE_KPI_DEFS.length >= 16);
  for (const def of EXECUTIVE_KPI_DEFS) {
    assert.ok(def.key && def.source && def.formula && def.perm);
  }
  assert.equal(validateDateRange('2026-12-20', '2026-12-10').ok, false);
  assert.equal(validateDateRange('2026-12-10', '2026-12-20').ok, true);
  assert.equal(formatKpiValue({ key: 'enquiry_conversion_pct' }, null, (p) => `₹${p}`), '—');
  assert.equal(formatKpiValue({ key: 'enquiry_conversion_pct' }, 50, (p) => `₹${p}`), '50.00%');
});

await check('04_analytics_consent_pii_scrubbing_dedup_and_utm', async () => {
  const {
    ANALYTICS_EVENTS,
    extractUtmAttribution,
    sanitizeAnalyticsPayload,
    trackEvent,
    getAnalyticsDebugBuffer,
    resetAnalyticsStateForTests,
  } = await import('../src/lib/analytics.js');

  assert.equal(ANALYTICS_EVENTS.length, 14);
  resetAnalyticsStateForTests();

  const denied = trackEvent('booking_initiated', { trek_slug: 'kudremukh' }, { consentGranted: false });
  assert.equal(denied.tracked, false);
  assert.equal(denied.reason, 'consent_not_granted');

  const scrubbed = sanitizeAnalyticsPayload('booking_initiated', {
    trek_slug: 'kudremukh',
    customer_email: 'demo@example.com',
    pan: 'ABCDE1234F',
    phone: '9876543210',
    source_surface: 'ABCDE1234F',
    traveller_count: 3,
  });
  assert.equal(scrubbed.ok, true);
  assert.deepEqual(scrubbed.props, { trek_slug: 'kudremukh', traveller_count: 3 });
  assert.ok(scrubbed.rejected.includes('customer_email'));
  assert.ok(scrubbed.rejected.includes('pan'));
  assert.ok(scrubbed.rejected.includes('source_surface'));

  const first = trackEvent('trek_detail_view', { trek_slug: 'kudremukh' }, { consentGranted: true, nowMs: 1000 });
  const dup = trackEvent('trek_detail_view', { trek_slug: 'kudremukh' }, { consentGranted: true, nowMs: 2000 });
  assert.equal(first.tracked, true);
  assert.equal(dup.tracked, false);
  assert.equal(dup.reason, 'duplicate_suppressed');
  assert.equal(getAnalyticsDebugBuffer().length, 1);

  const utm = extractUtmAttribution('?utm_source=instagram&utm_campaign=ny27&utm_term=user@example.com');
  assert.deepEqual(utm, { utm_source: 'instagram', utm_campaign: 'ny27' });

  // Zero live GA4 / GTM / Meta Pixel scripts installed
  const indexHtml = read('index.html');
  assert.doesNotMatch(indexHtml, /googletagmanager|gtag\(|fbq\(|fbevents/i);
});

await check('05_notification_automation_8_triggers_retry_and_suppression', async () => {
  const {
    NOTIFICATION_TRIGGERS,
    buildNotificationIdempotencyKey,
    renderSafeTemplateText,
    computeNextRetryDelayMs,
    createMockNotificationDispatcher,
  } = await import('../src/lib/notificationWorkflows.js');

  assert.equal(Object.keys(NOTIFICATION_TRIGGERS).length, 8);
  assert.equal(renderSafeTemplateText('Hi {{name}}', { name: 'Demo<script>\r\n' }), 'Hi Demo script');
  assert.equal(computeNextRetryDelayMs({ attempts: 0, maxAttempts: 3 }), 30000);
  assert.equal(computeNextRetryDelayMs({ attempts: 2, maxAttempts: 3 }), null);

  const dispatcher = createMockNotificationDispatcher({ failFirstNAttempts: 1 });
  const job = {
    eventType: 'booking_confirmation',
    channel: 'email',
    recipientRole: 'customer',
    entityId: 'bk-syn-1',
    idempotencyKey: buildNotificationIdempotencyKey({ eventType: 'booking_confirmation', entityId: 'bk-syn-1', channel: 'email' }),
  };
  assert.equal(dispatcher.dispatch(job).status, 'failed');
  assert.equal(dispatcher.dispatch(job).status, 'sent');
  assert.equal(dispatcher.dispatch(job).status, 'deduped');

  const sup = dispatcher.dispatch({ eventType: 'post_trek_feedback', channel: 'email', recipientRole: 'customer', entityId: 'bk-syn-2', suppressed: true, marketingConsent: true });
  assert.equal(sup.status, 'suppressed');
  const noWa = dispatcher.dispatch({ eventType: 'payment_reminder', channel: 'whatsapp', recipientRole: 'customer', entityId: 'bk-syn-3', whatsappConsent: false });
  assert.equal(noWa.status, 'suppressed');
  const badRole = dispatcher.dispatch({ eventType: 'refund_status', channel: 'email', recipientRole: 'trek_lead', entityId: 'bk-syn-4' });
  assert.equal(badRole.status, 'cancelled');
});

await check('06_ui_and_sql_113_contracts', () => {
  const bf = read('src/admin/modules/BusinessFinanceView.jsx');
  assert.match(bf, /Quoted Booking Value \(Not Cash\)/);
  assert.match(bf, /ExpenseRegisterPanel/);
  assert.match(bf, /DepartureProfitabilityPanel/);

  const dash = read('src/admin/Dashboard.jsx');
  assert.match(dash, /admin_executive_dashboard_kpis/);
  assert.match(read('src/admin/modules/TrekLeadManagementView.jsx'), /SupportAndPermitsView/);

  const sp = read('src/admin/modules/SupportAndPermitsView.jsx');
  assert.match(sp, /departure_permit_checks/);
  assert.match(sp, /customer_grievances/);
  assert.match(sp, /never a public URL/i);

  const s113 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql');
  const s113R = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/113R_PHASE3B_FINANCE_OPS_ROLLBACK.sql');
  assert.match(s113, /attendance_audit/);
  assert.match(s113, /Separation of duties/);
  assert.match(s113, /admin_departure_profitability/);
  assert.match(s113, /admin_executive_dashboard_kpis/);
  assert.match(s113, /notification_jobs/);
  assert.match(s113R, /drop table if exists public\.trek_expenses/);
});

console.log(`\nPHASE3B_PHASE4_SUITE SUMMARY: ${passed}/6 PASS`);
