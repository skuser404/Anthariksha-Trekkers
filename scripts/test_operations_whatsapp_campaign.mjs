/**
 * Regression Tests: WhatsApp Business Templates & Booking Channel Choice,
 * Reusable Server-Driven Campaign Popup, Unified Step 62 Admin Dashboard &
 * Operations CSV Reports, Customer 360 View, Non-PII Ticket QR & Grievance Disclosures.
 *
 * Run: node scripts/test_operations_whatsapp_campaign.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
  }
}

const {
  WHATSAPP_BUSINESS_CONFIG,
  WHATSAPP_TEMPLATE_CATALOGUE,
  allWhatsAppTemplates,
  sanitizeTemplateValue,
  normalizeWhatsAppNumber,
  renderWhatsAppTemplate,
  buildTemplateWhatsAppHandoffUrl,
} = await import('../src/lib/whatsappTemplates.js');

await test('1. WhatsApp Business config keeps Cloud API safely disabled until credentials arrive', () => {
  assert.equal(WHATSAPP_BUSINESS_CONFIG.apiEnabled, false);
  assert.match(WHATSAPP_BUSINESS_CONFIG.statusNotice, /disabled/i);
  assert.equal(WHATSAPP_TEMPLATE_CATALOGUE.customer.length, 15);
  assert.equal(WHATSAPP_TEMPLATE_CATALOGUE.admin.length, 11);
  assert.equal(WHATSAPP_TEMPLATE_CATALOGUE.trek_lead.length, 6);
  assert.equal(allWhatsAppTemplates().length, 32);
});

await test('2. WhatsApp template rendering sanitizes placeholders & validates numbers', () => {
  assert.equal(sanitizeTemplateValue('<b>Asha</b>\n\x00{test}'), 'bAsha/btest');
  const validIn = normalizeWhatsAppNumber('98765 43210', '+91');
  assert.equal(validIn.valid, true);
  assert.equal(validIn.normalized, '+919876543210');

  const validIntl = normalizeWhatsAppNumber('+1 415 555 0199', '+91');
  assert.equal(validIntl.valid, true);
  assert.equal(validIntl.normalized, '+14155550199');

  const invalid = normalizeWhatsAppNumber('12345', '+91');
  assert.equal(invalid.valid, false);

  const rendered = renderWhatsAppTemplate('cust_new_enquiry_ack', {
    customer_name: 'Asha',
    booking_reference: 'ENQ-2026-001',
    trek_name: 'Kudremukh Peak Trek',
    departure_date: '2026-12-27',
    participant_count: 2,
    booking_status: 'pending_review',
    support_number: 'support',
  });
  assert.ok(rendered.includes('ENQ-2026-001'));
  assert.ok(rendered.includes('Kudremukh Peak Trek'));

  assert.equal(buildTemplateWhatsAppHandoffUrl('', 'cust_new_enquiry_ack', {}), '');
  const waUrl = buildTemplateWhatsAppHandoffUrl('+91 90000 00001', 'cust_new_enquiry_ack', {
    customer_name: 'Asha',
  });
  assert.ok(waUrl.startsWith('https://wa.me/919000000001?text='));
});

await test('3. BookingModal implements Email vs WhatsApp follow-up selection and non-mandatory promotional opt-in', () => {
  const modal = read('src/components/BookingModal.jsx');
  assert.match(modal, /Continue via WhatsApp/);
  assert.match(modal, /Continue via Email/);
  // WhatsApp numbers are validated with the server's rule (bookingRequest.js toE164 /
  // contactChoiceErrors), which replaced normalizeWhatsAppNumber in the form (remediation CD-05).
  assert.match(modal, /contactChoiceErrors|toE164/);
  assert.match(modal, /buildTemplateWhatsAppHandoffUrl/);
  assert.match(modal, /const \[whatsappOptIn, setWhatsappOptIn\] = useState\(false\)/);
  assert.match(modal, /not required to complete booking/);
  assert.ok(!modal.includes('validateForm().*whatsappOptIn'));
});

await test('4. CampaignPopup is mounted cleanly in PublicLayout and driven by server campaigns without hardcoding or auto-consumption', () => {
  const router = read('src/app/AppRouter.jsx');
  assert.match(router, /<CampaignPopup \/>/);

  const popup = read('src/components/CampaignPopup.jsx');
  assert.match(popup, /get_campaign_popup/);
  assert.match(popup, /useLiveCampaigns/);
  assert.match(popup, /useCms/);
  assert.match(popup, /openCustomerAuthModal/);
  assert.match(popup, /anth\.campaign_popup_dismissed\.v1/);
  assert.match(popup, /Redeem Offer/);
  assert.ok(!popup.includes('Christmas'), 'CampaignPopup must not hardcode Christmas');
  assert.ok(!popup.includes('countdown'), 'CampaignPopup must not contain fake countdown timers');
  assert.ok(!popup.includes('redeemCoupon('), 'Opening/logging in via popup must not consume coupon');
});

await test('5. Dashboard & OperationsReportsView wire Step 62 RPCs cleanly with sanitized CSV export', () => {
  const dash = read('src/admin/Dashboard.jsx');
  assert.match(dash, /admin_dashboard_summary/);
  assert.match(dash, /whatsapp_comms/);
  assert.match(dash, /ops_reports/);
  assert.match(dash, /audit_log/);

  // Remediation SF-06: reports and CSV exports are produced by the server (step 76
  // admin_operations_report / admin_export_report: permission-checked, masked, formula-sanitised by
  // _csv_cell and audited), with the step 62 admin_report as the fallback for its nine reports.
  // The browser no longer builds CSV files from rows it read itself.
  const ops = read('src/admin/modules/OperationsReportsView.jsx');
  const opsLib = read('src/lib/operationsReports.js');
  assert.match(ops, /fetchReport\(supabase/);
  assert.match(ops, /exportReport\(supabase/);
  assert.match(ops, /triggerCsvDownload/);
  assert.ok(!/buildSanitizedCsv/.test(ops), 'no client-built CSV export');
  assert.match(opsLib, /rpc\('admin_report'/);
  assert.match(opsLib, /rpc\('admin_export_report'/);
  assert.match(opsLib, /62_OPERATIONS_REPORTING_MIGRATION/);

  const waHub = read('src/admin/modules/WhatsAppCommunicationView.jsx');
  assert.match(waHub, /WHATSAPP_BUSINESS_CONFIG/);
  assert.match(waHub, /WHATSAPP_TEMPLATE_CATALOGUE/);
});

await test('6. BusinessFinanceView provides Customer 360 and TicketBookingManagementView displays filters + non-PII QR payload', () => {
  const crm = read('src/admin/modules/BusinessFinanceView.jsx');
  assert.match(crm, /booking_enquiries/);
  assert.match(crm, /user_legal_acceptances/);
  assert.match(crm, /user_marketing_preferences/);
  assert.match(crm, /email_events/);
  assert.match(crm, /Follow-up channel/);

  const tickets = read('src/admin/modules/TicketBookingManagementView.jsx');
  assert.match(tickets, /export function buildTicketQrPayload/);
  assert.match(tickets, /AT-TKT\|/);
  assert.match(tickets, /statusFilter/);
  assert.match(tickets, /trekFilter/);
  assert.match(tickets, /dateFilter/);
});

await test('7. Legal & Grievance disclosure preserves verified compliance posture without fabricating entity details', () => {
  const info = read('src/modules/design_team/pages/InfoPages.jsx');
  const cfg = read('src/config/complianceConfig.js');
  assert.match(info, /id="grievance"/);
  assert.match(info, /BUSINESS_IDENTITY\.grievanceOfficerName/);
  assert.match(cfg, /\[PENDING BUSINESS CONFIRMATION/);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
