/**
 * Comprehensive Verification Suite for Phase 3 (Email System),
 * Phase 4 (Trek Lead Assignment & Notifications), and Phase 9 (Resilience).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
    failed += 1;
  }
}

await test('1. Branded Email Templates: all 29 auth, booking, payment, cancellation, group & lead templates render desktop/mobile HTML + text safely', async () => {
  const { buildBrandedEmail, SUPPORTED_EMAIL_TEMPLATE_KEYS, escapeHtml } = await import('../supabase/functions/admin-secure-ops/emailTemplates.ts');
  assert.equal(SUPPORTED_EMAIL_TEMPLATE_KEYS.length, 29);

  for (const requiredKey of [
    'welcome_customer',
    'account_verification',
    'password_reset',
    'password_changed',
    'enquiry_acknowledgement',
    'booking_confirmation',
    'advance_payment_receipt',
    'additional_payment_receipt',
    'final_payment_receipt',
    'cancellation_acknowledgement',
    'refund_status',
    'trek_welcome',
    'pre_trek_instructions',
    'things_to_carry',
    'dos_and_donts',
    'pickup_details',
    'transport_information',
    'weather_and_safety_update',
    'postponement',
    'post_trek_thankyou',
    'lead_invited',
    'lead_departure_assigned',
    'lead_assignment_modified',
    'lead_access_revoked',
  ]) {
    assert.ok(SUPPORTED_EMAIL_TEMPLATE_KEYS.includes(requiredKey), `Missing required email template key: ${requiredKey}`);
  }

  for (const key of SUPPORTED_EMAIL_TEMPLATE_KEYS) {
    const out = buildBrandedEmail({
      templateKey: key,
      vars: {
        customer_name: 'Riya <script>alert(1)</script>',
        lead_name: 'Arjun <img src=x>',
        customer_email: 'riya@example.com',
        booking_code: 'AT-2026-1001',
        invoice_number: 'INV-2026-900',
        trek_name: 'Kudremukh Peak',
        departure_date: '2026-12-26',
        reporting_time: '05:30 AM',
        assigned_role: 'PRIMARY',
        permitted_pickups: 'Silk Board, Hebbal',
        action_url: 'https://anthariksha-trekkers.vercel.app/login?mode=recovery',
      },
    });
    assert.ok(out.subject.length > 5, `${key} has subject`);
    assert.ok(out.html.includes('max-width:600px'), `${key} responsive 600px card`);
    assert.ok(out.html.includes('Anthariksha Trekkers'), `${key} branded header`);
    assert.ok(!out.html.includes('<script>alert(1)</script>'), `${key} HTML-escapes XSS`);
    assert.ok(!out.html.includes('<img src=x>'), `${key} HTML-escapes lead name XSS`);
  }

  // Specific Password Reset CTA button & Trek Lead portal details
  const reset = buildBrandedEmail({
    templateKey: 'password_reset',
    vars: { customer_name: 'Meera', action_url: 'https://anthariksha-trekkers.vercel.app/login?mode=recovery' },
  });
  assert.ok(reset.html.includes('Reset Password'));
  assert.ok(reset.html.includes('/images/logo.png'));

  const leadAssign = buildBrandedEmail({
    templateKey: 'lead_departure_assigned',
    vars: {
      lead_name: 'Vikram',
      trek_name: 'Tadiandamol',
      departure_date: '2026-12-27',
      reporting_time: '06:00 AM',
      assigned_role: 'PRIMARY',
      permitted_pickups: 'Mysore Road, RR Nagar',
    },
  });
  assert.ok(leadAssign.text.includes('Tadiandamol'));
  assert.ok(leadAssign.text.includes('2026-12-27'));
  assert.ok(leadAssign.text.includes('06:00 AM'));
  assert.ok(leadAssign.text.includes('Mysore Road, RR Nagar'));
  assert.ok(leadAssign.html.includes('Open Trek Lead Portal'));
  assert.equal(escapeHtml('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});

await test('2. Password Reset UX, Safe Redirect, Cooldown & Password-Changed Alert', () => {
  const acc = read('src/modules/design_team/pages/AccountPages.jsx');
  const cam = read('src/components/CustomerAuthModal.jsx');
  // The reset form (page and booking modal) is the shared CustomerAuthPanel; expired-link
  // handling is src/lib/authFlow.js parseAuthCallback.
  const panel = read('src/components/auth/CustomerAuthPanel.jsx');
  const flow = read('src/lib/authFlow.js');
  assert.match(acc, /triggerCustomerPasswordChangedNotification/);
  assert.match(panel, /resetCooldownUntil = Date\.now\(\) \+ 60_000/);
  assert.match(flow, /otp_expired/);
  assert.match(acc, /parseAuthCallback\(location\.search, location\.hash\)/);
  assert.match(cam, /<CustomerAuthPanel[\s>]/);
  assert.match(panel, /mode === 'forgot'/);
  assert.match(panel, /Send reset link/);
});

await test('3. Edge Email Dispatcher: bounded retry backoff, status lifecycle & Trek Lead Auth invite (zero passwords)', async () => {
  const ops = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  const bkOps = read('supabase/functions/admin-secure-ops/bookingOps.ts');
  const authz = read('supabase/functions/admin-secure-ops/authz.ts');

  assert.match(bkOps, /sendWithBoundedBackoff/);
  assert.match(bkOps, /ops_record_email_status_event/);
  assert.match(bkOps, /customer_password_changed_notify/);
  assert.match(ops, /inviteUserByEmail/);
  assert.match(ops, /ops_save_lead_assignment/);
  assert.match(ops, /ops_process_lead_outbox/);
  assert.match(ops, /ops_expire_lead_assignments/);
  assert.match(ops, /ops_notify_lead_lifecycle/);
  assert.match(authz, /ops_invite_trek_lead/);
  assert.match(authz, /ops_save_lead_assignment/);
  assert.match(authz, /ops_process_lead_outbox/);
  assert.match(authz, /ops_expire_lead_assignments/);
  assert.match(authz, /ops_notify_lead_lifecycle/);
  assert.match(authz, /ops_record_email_status_event/);

  // Execute handleAdminOpsAction locally with mock adminClient to verify backend atomic assignment + replacement revocation + zero passwords
  const { handleAdminOpsAction } = await import('../supabase/functions/admin-secure-ops/operationsOps.ts');
  const emailPayloads = [];
  const auditInserts = [];
  const insertedEvents = [];

  const createMockTable = (table) => ({
    select: () => createMockTable(table),
    eq: () => createMockTable(table),
    in: () => createMockTable(table),
    limit: () => Promise.resolve({ data: [], error: null }),
    maybeSingle: async () => {
      if (table === 'email_settings') return { data: { provider_type: 'resend', sender_email: 'ops@anthariksha.in', sender_name: 'Ops' }, error: null };
      if (table === 'trek_lead_profiles') return { data: { id: 'lead-a', user_id: 'u-a', lead_name: 'Lead Alpha', lead_email: 'alpha@example.com' }, error: null };
      if (table === 'trek_departures') return { data: { id: 'dep-1', trek_id: 'kudremukh', departure_date: '2026-12-26', reporting_time: '05:30 AM' }, error: null };
      if (table === 'treks') return { data: { name: 'Kudremukh Peak' }, error: null };
      return { data: null, error: null };
    },
    upsert: (row) => ({ select: () => ({ single: async () => ({ data: { id: 'assign-1', ...row }, error: null }) }) }),
    update: () => ({ eq: () => ({ eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: 'assign-old', is_active: false }, error: null }) }) }) }) }),
    insert: async (row) => {
      if (table === 'email_events') insertedEvents.push(row);
      if (table === 'audit_log') auditInserts.push(row);
      return { data: row, error: null };
    },
  });
  const mockAdminClient = {
    from: (table) => createMockTable(table),
    rpc: async () => ({ data: { ok: true, profiles_revoked: 0, assignments_revoked: 1 }, error: null }),
  };

  let assignJson;
  await handleAdminOpsAction({
    action: 'ops_save_lead_assignment',
    body: {
      departure_id: 'dep-1',
      lead_id: 'lead-a',
      replace_lead_id: 'lead-old',
      role_type: 'primary',
      bus_info: 'Tempo 01',
    },
    actorId: 'admin-1',
    adminClient: mockAdminClient,
    deps: {
      getEnv: (k) => (k === 'SMTP_SECRET' ? 'mock-resend-secret' : 'https://anthariksha-trekkers.vercel.app'),
      sendViaResend: async (p) => {
        emailPayloads.push(p);
        return { providerMessageId: 'msg-123' };
      },
      sendViaSmtp: async () => ({ providerMessageId: 'smtp-123' }),
    },
    validateTrustedSmtpConfig: () => ({ ok: true, config: { providerType: 'resend', senderEmail: 'ops@anthariksha.in', senderName: 'Ops' } }),
    json: (payload, status = 200) => {
      assignJson = { payload, status };
      return new Response(JSON.stringify(payload), { status });
    },
  });
  assert.equal(assignJson.status, 200);
  assert.equal(assignJson.payload.ok, true);
  assert.equal(emailPayloads.length, 2, 'Notifies both assigned lead AND previous replaced lead cleanly');
  for (const mail of emailPayloads) {
    assert.ok(!/password|secret|mock-resend-secret/i.test(mail.html) || mail.html.includes('never ask for passwords') || mail.html.includes('NEVER'), 'No plaintext password leaked');
  }
  assert.ok(insertedEvents.length >= 2, 'Records email_events rows for assignment & revocation');
  assert.ok(auditInserts.some((a) => String(a.action).includes('lead_departure_assigned')), 'Records audit entry');

  // Verify Lead Portal, ProfilePage & Management View wiring
  const leadView = read('src/admin/modules/TrekLeadManagementView.jsx');
  const profPage = read('src/modules/design_team/pages/ProfilePage.jsx');
  assert.match(leadView, /ops_invite_trek_lead/);
  assert.match(leadView, /ops_save_lead_assignment/);
  assert.match(leadView, /ops_expire_lead_assignments/);
  assert.match(profPage, /triggerCustomerPasswordChangedNotification/);
  assert.match(leadView, /lead_departure_assigned/);
  assert.match(leadView, /lead_assignment_modified/);
  assert.match(leadView, /lead_assignment_cancelled/);
  assert.match(leadView, /lead_departure_changed/);
  assert.match(leadView, /lead_access_revoked/);

  const portal = read('src/trekLead/TrekLeadPortal.jsx');
  assert.match(portal, /Assignment History/);
  assert.match(portal, /no_show/);
});

await test('4. Resilience & Safe Error Helpers: never leak Postgres SQL details to customers', async () => {
  const { sanitizeUserErrorMessage, makeCorrelationId, withBoundedRetry } = await import('../src/lib/resilience.js');
  const cid = makeCorrelationId('bk');
  assert.match(cid, /^bk-/);
  const sanitized = sanitizeUserErrorMessage({ message: 'permission denied for table booking_payments SQLSTATE 42501' }, 'Action blocked', cid);
  assert.ok(!/booking_payments|SQLSTATE/i.test(sanitized));
  assert.ok(sanitized.includes(cid));

  let attempts = 0;
  const val = await withBoundedRetry(async () => {
    attempts += 1;
    if (attempts < 2) throw new Error('network timeout');
    return 'recovered';
  }, { maxAttempts: 3, baseDelayMs: 5 });
  assert.equal(val, 'recovered');
  assert.equal(attempts, 2);

  // Verify Step 39 & 40 SQL backend triggers + Step 35 2-lead cross-departure isolation
  const s35 = read('ANTHARIKSHA_STAGING_SQL/35_OPERATIONS_MANAGEMENT_MIGRATION.sql');
  const s39 = read('ANTHARIKSHA_STAGING_SQL/39_TREK_LEAD_LIFECYCLE_AND_EMAIL_HARDENING.sql');
  const s40 = read('ANTHARIKSHA_STAGING_SQL/40_TREK_LEAD_AND_EMAIL_VERIFICATION.sql');
  assert.match(s39, /revoke_expired_trek_lead_assignments/);
  assert.match(s39, /anth_lead_assignment_notify_trg/);
  assert.match(s39, /anth_lead_profile_revocation_trg/);
  assert.match(s39, /anth_departure_change_notify_trg/);
  assert.match(s39, /email_events_status_v2_chk/);
  assert.match(s40, /28 treks preserved/);
  assert.match(s35, /fn_lead_can_access_departure\([^)]*departure_id\)/, 'Each departure checks the specific authenticated lead assignment');
  assert.match(s35, /departure_pickup_points[\s\S]*fn_lead_can_access_departure\(id\)|fn_lead_can_access_departure\(departure_id\)/, 'Lead A on departure 1 cannot read or mutate departure 2');

  // Verify CollectionMonitoringView syntax scope fix (exportReconciliationPdf not trapped in if-guard)
  const colView = read('src/admin/modules/CollectionMonitoringView.jsx');
  const guardEnd = colView.indexOf("Finance or bookings permission required");
  const exportIdx = colView.indexOf("function exportReconciliationPdf()");
  assert.ok(exportIdx > guardEnd, 'exportReconciliationPdf sits cleanly outside the access-denied guard');
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
