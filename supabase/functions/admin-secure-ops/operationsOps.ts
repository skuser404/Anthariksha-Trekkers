/**
 * Operations Extension Handlers for Edge Function `admin-secure-ops`:
 * - Owner-level Sender Identity management (blocks passwords/secrets in payload)
 * - Group Communication test email & chunked batch email processing with duplicate prevention
 * - Lead Collection Report alert to admin inbox (strictly NEVER triggers customer payment receipt)
 */

import { buildBrandedEmail } from './emailTemplates.ts';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEADER_INJECTION_RE = /[\r\n\0]/;
const PROHIBITED_SECRET_FIELDS = new Set([
  'password',
  'gmail_password',
  'app_password',
  'smtp_password',
  'oauth_token',
  'oauth_refresh_token',
  'client_secret',
  'oauth_client_secret',
  'refresh_token',
  'access_token',
  'private_key',
  'api_key',
]);

export const ADMIN_OPS_ACTIONS = new Set([
  'ops_save_sender_identity',
  'ops_send_test_campaign_email',
  'ops_process_campaign_batch',
  'ops_retry_failed_campaign_emails',
  'ops_save_google_integration',
  'ops_check_google_integration',
  'ops_send_certificate_batch_emails',
  'ops_invite_trek_lead',
  'ops_save_lead_assignment',
  'ops_process_lead_outbox',
  'ops_expire_lead_assignments',
  'ops_notify_lead_lifecycle',
  'ops_send_lead_plan_assignment',
]);

function resolveCampaignBrandedKey(rawKey: unknown): string {
  const key = String(rawKey || '').trim().toLowerCase();
  const map: Record<string, string> = {
    ops_trek_welcome_confirmation: 'trek_welcome',
    ops_pre_trek_instructions: 'pre_trek_instructions',
    ops_things_to_carry: 'things_to_carry',
    ops_dos_and_donts: 'dos_and_donts',
    ops_pickup_point_timing: 'pickup_details',
    ops_bus_transport_info: 'transport_information',
    ops_whatsapp_group_invite: 'trek_welcome',
    ops_weather_safety_update: 'weather_and_safety_update',
    ops_last_minute_update: 'pre_trek_instructions',
    ops_trek_postponement: 'postponement',
    ops_cancellation_notice: 'cancellation_acknowledgement',
    ops_post_trek_thank_you: 'post_trek_thankyou',
  };
  return map[key] || (key && !key.startsWith('ops_') ? key : 'trek_updates');
}

export const LEAD_OPS_ACTIONS = new Set(['ops_notify_collection_submitted']);

const CANONICAL_SITE_URL = 'https://antharikshatrekkers.com';
const ALLOWED_PROVIDER_TYPES = new Set(['resend', 'smtp', 'google_oauth_gmail']);
const WHATSAPP_URL_RE = /^https:\/\/(chat\.whatsapp\.com|wa\.me)\/[A-Za-z0-9_/?=&%-]+$/;

function safeWhatsappUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  return WHATSAPP_URL_RE.test(s) ? s : '';
}

function sanitizeHeaderText(raw: unknown, maxLen = 120): string {
  return String(raw || '').replace(/[\r\n\0]+/g, ' ').trim().slice(0, maxLen);
}

/**
 * PostgrestBuilder in @supabase/postgrest-js@2.x does NOT implement `.catch()`.
 * Always wrap non-critical audit/event writes in try/await instead of `.catch()`.
 */
async function safeAwait<T = any>(promiseLike: PromiseLike<T>): Promise<T | { data: null; error: unknown }> {
  try {
    return await promiseLike;
  } catch (err) {
    return { data: null, error: err };
  }
}

function maskEmail(email: string) {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

async function resolveTransport({ adminClient, deps, validateTrustedSmtpConfig }: any) {
  const { data: smtpRow, error } = await adminClient.from('email_settings').select('*').eq('id', 1).maybeSingle();
  const smtpSecret = deps.getEnv('SMTP_SECRET') || '';
  if (error || !smtpRow || !smtpSecret) {
    return { ready: false, reason: 'smtp_or_secret_not_configured' };
  }
  const v = validateTrustedSmtpConfig({
    smtpRow,
    smtpSecret,
    approvedHostsRaw: deps.getEnv('APPROVED_SMTP_HOSTS'),
  });
  if (!v.ok) return { ready: false, reason: v.error || 'smtp_invalid' };
  return { ready: true, config: v.config, smtpSecret };
}

export async function handleLeadOpsAction({
  action,
  body,
  actorId,
  adminClient,
  deps,
  validateTrustedSmtpConfig,
  json,
}: any) {
  if (action !== 'ops_notify_collection_submitted') {
    return json({ error: `Unsupported lead ops action: ${action}` }, 400);
  }

  const reportId = String(body.report_id || '').trim();
  if (!reportId) return json({ ok: false, error: 'report_id is required.' }, 400);

  const { data: leadProfile } = await adminClient
    .from('trek_lead_profiles')
    .select('id, lead_name, is_active, access_expires_at')
    .eq('user_id', actorId)
    .maybeSingle();
  if (!leadProfile || !leadProfile.is_active) {
    return json({ ok: false, error: 'Forbidden: active trek lead required.' }, 403);
  }
  if (leadProfile.access_expires_at && new Date(leadProfile.access_expires_at).getTime() <= Date.now()) {
    return json({ ok: false, error: 'Forbidden: trek lead access has expired.' }, 403);
  }

  const { data: report } = await adminClient
    .from('collection_reports')
    .select('id, booking_id, lead_id, amount_paise, collection_method, verification_status')
    .eq('id', reportId)
    .eq('lead_id', leadProfile.id)
    .maybeSingle();
  if (!report) {
    return json({ ok: false, error: 'Collection report not found for authenticated lead.' }, 404);
  }

  // Strictly admin alert ONLY — never sends a payment receipt to customer before verification!
  const { data: smtpRow } = await adminClient.from('email_settings').select('sender_email').eq('id', 1).maybeSingle();
  const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
  const idempKey = `lead_col_alert:${report.id}`;

  const { data: existing } = await adminClient
    .from('email_events')
    .select('id, status')
    .eq('idempotency_key', idempKey)
    .maybeSingle();
  if (existing) {
    return json({ ok: true, duplicatePrevented: true, deliveryStatus: existing.status, customerReceiptSent: false });
  }

  const adminEmail = smtpRow?.sender_email && EMAIL_RE.test(smtpRow.sender_email) ? smtpRow.sender_email : 'admin-inbox@pending.local';
  const safeLeadName = sanitizeHeaderText(leadProfile.lead_name, 80);
  const subject = `[Collection Awaiting Verification] Lead ${safeLeadName} reported INR ${(Number(report.amount_paise) / 100).toFixed(2)}`;
  const bodyText = [
    `Trek Lead ${safeLeadName} submitted a ${String(report.collection_method || 'unknown').toUpperCase()} collection report.`,
    `Report ID: ${report.id}`,
    `Booking ID: ${report.booking_id}`,
    `Amount Reported: INR ${(Number(report.amount_paise) / 100).toFixed(2)}`,
    'Status: Awaiting Admin Verification (Authoritative booking balance has NOT changed; no customer receipt sent).',
  ].join('\n');

  let status = 'pending_provider_config';
  let msgId: string | null = null;
  if (transport.ready && EMAIL_RE.test(adminEmail) && !adminEmail.endsWith('.local')) {
    try {
      const cfg = transport.config;
      const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
      const res =
        cfg.providerType === 'resend'
          ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: adminEmail, subject, text: bodyText })
          : await deps.sendViaSmtp({
              host: cfg.smtpHost,
              port: cfg.smtpPort,
              encryption: cfg.encryption,
              username: cfg.smtpUsername,
              password: transport.smtpSecret,
              from,
              to: adminEmail,
              subject,
              text: bodyText,
            });
      status = 'sent';
      msgId = res?.providerMessageId || null;
    } catch {
      status = 'failed';
    }
  }

  await adminClient.from('email_events').insert({
    idempotency_key: idempKey,
    event_type: 'lead_collection_admin_alert',
    booking_id: report.booking_id,
    recipient_masked: maskEmail(adminEmail),
    template_key: 'lead_collection_admin_alert',
    subject,
    status,
    provider_message_id: msgId,
  });

  return json({ ok: true, deliveryStatus: status, customerReceiptSent: false });
}

export async function handleAdminOpsAction({
  action,
  body,
  actorId,
  adminClient,
  userClient = null,
  deps,
  validateTrustedSmtpConfig,
  json,
}: any) {
  if (action === 'ops_save_sender_identity') {
    // Reject any plaintext password/secret fields explicitly
    const forbidden = Object.keys(body).filter((k) => PROHIBITED_SECRET_FIELDS.has(k.toLowerCase()) && body[k]);
    if (forbidden.length > 0) {
      return json(
        {
          ok: false,
          error: `Storing plaintext credentials/tokens (${forbidden.join(', ')}) is prohibited. Use Google OAuth or server SMTP_SECRET.`,
        },
        400
      );
    }

    const senderName = String(body.sender_name || '').trim();
    const senderEmail = String(body.sender_email || '').trim().toLowerCase();
    const replyTo = body.reply_to_email ? String(body.reply_to_email).trim().toLowerCase() : null;
    const providerType = String(body.provider_type || 'resend').trim().toLowerCase();
    if (!ALLOWED_PROVIDER_TYPES.has(providerType)) {
      return json({ ok: false, error: 'Unsupported email provider type.' }, 400);
    }
    const isDefault = Boolean(body.is_default);

    if (senderName.length < 2 || HEADER_INJECTION_RE.test(senderName)) {
      return json({ ok: false, error: 'Valid sender display name is required.' }, 400);
    }
    if (!EMAIL_RE.test(senderEmail) || HEADER_INJECTION_RE.test(senderEmail)) {
      return json({ ok: false, error: 'Valid verified sender email address is required.' }, 400);
    }
    if (replyTo && (!EMAIL_RE.test(replyTo) || HEADER_INJECTION_RE.test(replyTo))) {
      return json({ ok: false, error: 'Reply-to email address is invalid.' }, 400);
    }

    const { data: saved, error: saveErr } = await adminClient
      .from('email_sender_identities')
      .upsert(
        {
          sender_name: senderName,
          sender_email: senderEmail,
          reply_to_email: replyTo,
          provider_type: providerType,
          // Verification status must be proven by provider DNS/API check — never self-marked by client
          verification_status: 'pending_verification',
          is_default: isDefault,
          oauth_scopes: body.oauth_scopes || null,
          oauth_consent_status: providerType === 'google_oauth_gmail' ? 'pending_oauth' : 'not_applicable',
          updated_by: actorId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'sender_email,provider_type' }
      )
      .select('*')
      .single();

    if (!saveErr && saved?.id && isDefault) {
      await adminClient.from('email_sender_identities').update({ is_default: false }).neq('id', saved.id);
    }

    if (saveErr) {
      return json({ ok: false, error: 'Failed to save sender identity.' }, 500);
    }

    await adminClient.from('audit_log').insert({
      actor: actorId,
      action: 'ops.sender_identity_saved',
      entity: 'email_sender_identities',
      entity_id: saved.id,
      meta: { sender_email: maskEmail(senderEmail), provider_type: providerType, is_default: isDefault },
    });

    return json({ ok: true, identity: saved });
  }

  if (action === 'ops_send_test_campaign_email') {
    const testEmail = String(body.test_email || '').trim().toLowerCase();
    const subject = `[TEST] ${String(body.subject || 'Anthariksha Pre-Trek Update').trim()}`.slice(0, 180);
    const text = String(body.text || '').trim();
    if (!EMAIL_RE.test(testEmail) || HEADER_INJECTION_RE.test(testEmail) || HEADER_INJECTION_RE.test(subject)) {
      return json({ ok: false, error: 'Valid test email and clean subject are required.' }, 400);
    }

    // SEC-O2: Honor marketing_suppression_list even on admin test dispatches so
    // unsubscribed recipients never receive campaign previews.
    const { data: suppressedRow, error: suppressErr } = await adminClient
      .from('marketing_suppression_list')
      .select('email')
      .eq('email', testEmail)
      .maybeSingle();
    if (!suppressErr && suppressedRow?.email) {
      await safeAwait(adminClient.from('audit_log').insert({
        actor: actorId,
        action: 'ops.send_test_campaign_email_suppressed',
        entity: 'marketing_suppression_list',
        meta: { template_key: sanitizeHeaderText(body.template_key || 'group_ops_test', 80), recipient_masked: maskEmail(testEmail) },
      }));
      return json({ ok: false, error: 'Recipient is on the email suppression/unsubscribe list.' }, 409);
    }

    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    if (!transport.ready) {
      await adminClient.from('email_delivery_logs').insert({
        template_key: String(body.template_key || 'group_ops_test'),
        recipient_masked: maskEmail(testEmail),
        category: 'transactional',
        status: 'pending_provider_config',
        error_message: 'SMTP/Resend secret inactive on this environment.',
      });
      await safeAwait(adminClient.from('audit_log').insert({
        actor: actorId,
        action: 'ops.send_test_campaign_email',
        entity: 'email_delivery_logs',
        meta: { template_key: sanitizeHeaderText(body.template_key || 'group_ops_test', 80), recipient_masked: maskEmail(testEmail), delivery_status: 'pending_provider_config' },
      }));
      return json({
        ok: true,
        deliveryStatus: 'pending_provider_config',
        message: 'Test preview logged safely (provider secret not active on this environment).',
      });
    }

    const rendered = buildBrandedEmail({
      templateKey: resolveCampaignBrandedKey(body.template_key),
      customSubject: subject,
      customBody: text,
      vars: {
        customer_name: 'Preview Explorer',
        trek_name: String(body.trek_name || ''),
        departure_date: String(body.departure_date || ''),
        whatsapp_url: safeWhatsappUrl(body.whatsapp_url)
      }
    });

    const cfg = transport.config;
    const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
    try {
      const res =
        cfg.providerType === 'resend'
          ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: testEmail, subject: rendered.subject, text: rendered.text, html: rendered.html })
          : await deps.sendViaSmtp({
              host: cfg.smtpHost,
              port: cfg.smtpPort,
              encryption: cfg.encryption,
              username: cfg.smtpUsername,
              password: transport.smtpSecret,
              from,
              to: testEmail,
              subject: rendered.subject,
              text: rendered.text,
              html: rendered.html,
            });
      await adminClient.from('email_delivery_logs').insert({
        template_key: String(body.template_key || 'group_ops_test'),
        recipient_masked: maskEmail(testEmail),
        category: 'transactional',
        provider_message_id: res?.providerMessageId || null,
        status: 'sent',
      });
      await safeAwait(adminClient.from('audit_log').insert({
        actor: actorId,
        action: 'ops.send_test_campaign_email',
        entity: 'email_delivery_logs',
        meta: { template_key: sanitizeHeaderText(body.template_key || 'group_ops_test', 80), recipient_masked: maskEmail(testEmail), delivery_status: 'sent' },
      }));
      return json({ ok: true, deliveryStatus: 'sent', providerMessageId: res?.providerMessageId || null });
    } catch {
      return json({ ok: false, error: 'Provider rejected test email.' }, 502);
    }
  }

  if (action === 'ops_process_campaign_batch') {
    const campaignId = String(body.campaign_id || '').trim();
    const batchSize = Math.min(25, Math.max(1, Number(body.batch_size || 20)));
    if (!campaignId) return json({ ok: false, error: 'campaign_id is required.' }, 400);

    const { data: camp, error: campErr } = await adminClient
      .from('group_communication_campaigns')
      .select('*')
      .eq('id', campaignId)
      .maybeSingle();
    if (campErr || !camp) return json({ ok: false, error: 'Campaign not found.' }, 404);
    if (!camp.confirmed_at) {
      return json({ ok: false, error: 'Explicit bulk-send confirmation is required before processing.' }, 400);
    }

    if (HEADER_INJECTION_RE.test(String(camp.subject || ''))) {
      return json({ ok: false, error: 'Campaign subject contains prohibited header characters.' }, 400);
    }

    const { data: queueRows, error: queueErr } = await adminClient
      .from('email_campaign_recipients')
      .select('*')
      .eq('campaign_id', campaignId)
      .in('delivery_status', ['queued', 'failed'])
      .lt('attempt_count', 5)
      .limit(batchSize);
    if (queueErr) {
      return json({ ok: false, error: 'Failed to read campaign recipient queue.' }, 500);
    }

    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    // Read marketing flag strictly from persisted campaign row (never trust caller body.is_marketing)
    const isMarketingCampaign = camp.is_marketing === true || String(camp.category || '').toLowerCase() === 'marketing';
    let batchSent = 0;
    let batchPendingConfig = 0;
    let batchSkippedInvalid = 0;
    let batchFailed = 0;
    let batchClaimed = 0;

    for (const r of queueRows || []) {
      // Atomic claim: prevent concurrent batch workers from double-sending the same row
      const { data: claimed, error: claimErr } = await adminClient
        .from('email_campaign_recipients')
        .update({ delivery_status: 'processing', updated_at: new Date().toISOString() })
        .eq('id', r.id)
        .in('delivery_status', ['queued', 'failed'])
        .select('id')
        .maybeSingle();
      if (claimErr) {
        return json({ ok: false, error: 'Campaign claim failed; apply pending Staging SQL 109 to allow recipient processing status.' }, 500);
      }
      if (!claimed) continue;
      batchClaimed += 1;

      if (r.validation_status !== 'valid' || !EMAIL_RE.test(String(r.recipient_email || ''))) {
        await adminClient
          .from('email_campaign_recipients')
          .update({ delivery_status: 'skipped_invalid', last_error: r.validation_error || 'Invalid recipient row skipped' })
          .eq('id', r.id);
        batchSkippedInvalid += 1;
        continue;
      }

      // Check idempotency in email_events before dispatching
      const { data: dupEv } = await adminClient
        .from('email_events')
        .select('id, status')
        .eq('idempotency_key', r.idempotency_key)
        .maybeSingle();
      if (dupEv && (dupEv.status === 'sent' || dupEv.status === 'delivered')) {
        await adminClient.from('email_campaign_recipients').update({ delivery_status: dupEv.status }).eq('id', r.id);
        batchSent += 1;
        continue;
      }

      // Check unified suppression / marketing consent boundary for marketing campaigns (fail-closed)
      if (isMarketingCampaign) {
        const cleanAddr = String(r.recipient_email || '').trim().toLowerCase();
        const suppRes = await safeAwait(
          adminClient.from('marketing_suppression_list').select('email').eq('email', cleanAddr).maybeSingle()
        );
        const profRes = await safeAwait(
          adminClient.from('profiles').select('id').eq('email', cleanAddr).maybeSingle()
        );
        if ((suppRes as any)?.error || (profRes as any)?.error) {
          await safeAwait(adminClient
            .from('email_campaign_recipients')
            .update({ delivery_status: 'failed', last_error: 'Could not verify marketing suppression status (fail-closed).' })
            .eq('id', r.id));
          batchFailed += 1;
          continue;
        }
        let optedOut = Boolean((suppRes as any)?.data?.email);
        const profId = (profRes as any)?.data?.id;
        // Fail-closed: marketing emails require a verified profile with explicit opt-in === true.
        if (!optedOut && !profId) {
          optedOut = true;
        } else if (!optedOut && profId) {
          const prefRes = await safeAwait(
            adminClient
              .from('user_marketing_preferences')
              .select('unsubscribed, promotional_emails, trekking_offers, travel_updates, newsletters')
              .eq('user_id', profId)
              .maybeSingle()
          );
          if ((prefRes as any)?.error) {
            await safeAwait(adminClient
              .from('email_campaign_recipients')
              .update({ delivery_status: 'failed', last_error: 'Could not verify marketing preferences (fail-closed).' })
              .eq('id', r.id));
            batchFailed += 1;
            continue;
          }
          const pref = (prefRes as any)?.data;
          const hasExplicitOptIn = Boolean(
            pref &&
            pref.unsubscribed !== true &&
            (
              pref.promotional_emails === true ||
              pref.trekking_offers === true ||
              pref.travel_updates === true ||
              pref.newsletters === true
            )
          );
          if (!hasExplicitOptIn) {
            optedOut = true;
          }
        }
        if (optedOut) {
          await adminClient
            .from('email_campaign_recipients')
            .update({ delivery_status: 'unsubscribed', last_error: 'Recipient suppressed or missing explicit marketing opt-in.' })
            .eq('id', r.id);
          batchSkippedInvalid += 1;
          continue;
        }
      }

      if (!transport.ready) {
        await adminClient
          .from('email_campaign_recipients')
          .update({ delivery_status: 'pending_provider_config', last_error: 'Mail provider credentials inactive.' })
          .eq('id', r.id);
        batchPendingConfig += 1;
        continue;
      }

      try {
        const cfg = transport.config;
        const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
        const personalizedBody = String(camp.body_text || '')
          .replace(/\{\{\s*customer_name\s*\}\}/g, () => String(r.customer_name || ''))
          .replace(/\{\{\s*trek_name\s*\}\}/g, () => String(camp.trek_name || ''))
          .replace(/\{\{\s*departure_date\s*\}\}/g, () => String(camp.departure_date || ''));

        const rendered = buildBrandedEmail({
          templateKey: resolveCampaignBrandedKey(camp.template_key),
          customSubject: sanitizeHeaderText(camp.subject, 180),
          customBody: personalizedBody,
          vars: {
            customer_name: r.customer_name,
            trek_name: camp.trek_name,
            departure_date: String(camp.departure_date || ''),
            whatsapp_url: safeWhatsappUrl(camp.whatsapp_group_link || camp.whatsapp_invite_url),
          },
        });

        const res =
          cfg.providerType === 'resend'
            ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: r.recipient_email, subject: rendered.subject, text: rendered.text, html: rendered.html })
            : await deps.sendViaSmtp({
                host: cfg.smtpHost,
                port: cfg.smtpPort,
                encryption: cfg.encryption,
                username: cfg.smtpUsername,
                password: transport.smtpSecret,
                from,
                to: r.recipient_email,
                subject: rendered.subject,
                text: rendered.text,
                html: rendered.html,
              });

        const { error: recErr } = await adminClient
          .from('email_campaign_recipients')
          .update({
            delivery_status: 'sent',
            provider_message_id: res?.providerMessageId || null,
            attempt_count: Number(r.attempt_count || 0) + 1,
            sent_at: new Date().toISOString(),
            last_error: null,
          })
          .eq('id', r.id);

        if (!recErr) {
          await safeAwait(adminClient.from('email_events').insert({
            idempotency_key: r.idempotency_key,
            event_type: camp.template_key || 'group_update',
            booking_id: r.booking_id,
            recipient_masked: r.recipient_masked,
            template_key: camp.template_key || 'group_update',
            subject: sanitizeHeaderText(rendered.subject, 180),
            status: 'sent',
            provider_message_id: res?.providerMessageId || null,
            sent_at: new Date().toISOString(),
          }));
          batchSent += 1;
        } else {
          batchFailed += 1;
        }
      } catch {
        await safeAwait(adminClient
          .from('email_campaign_recipients')
          .update({
            delivery_status: 'failed',
            attempt_count: Number(r.attempt_count || 0) + 1,
            last_error: 'Provider transport rejected dispatch.',
          })
          .eq('id', r.id));
        batchFailed += 1;
      }
    }

    const { data: remainingRows, error: remErr } = await adminClient
      .from('email_campaign_recipients')
      .select('id')
      .eq('campaign_id', campaignId)
      .in('delivery_status', ['queued', 'processing'])
      .limit(1);
    const hasMoreQueued = Boolean(remErr) || (Array.isArray(remainingRows) && remainingRows.length > 0);
    const finalStatus = hasMoreQueued
      ? 'processing'
      : batchPendingConfig > 0 || batchFailed > 0
        ? 'completed_with_errors'
        : 'completed';

    await safeAwait(adminClient
      .from('group_communication_campaigns')
      .update({
        status: finalStatus,
        sent_count: Number(camp.sent_count || 0) + batchSent,
        failed_count: Number(camp.failed_count || 0) + batchFailed,
        pending_count: Math.max(0, Number(camp.pending_count || 0) - batchSent - batchSkippedInvalid - batchPendingConfig),
        updated_at: new Date().toISOString(),
      })
      .eq('id', campaignId));

    return json({
      ok: true,
      campaignId,
      processed: batchClaimed,
      batchSent,
      batchPendingConfig,
      batchSkippedInvalid,
      batchFailed,
      hasMoreQueued,
      campaignStatus: finalStatus,
    });
  }

  if (action === 'ops_invite_trek_lead') {
    const leadEmail = String(body.lead_email || '').trim().toLowerCase();
    const leadName = String(body.lead_name || '').trim();
    const leadPhone = String(body.lead_phone || '').trim() || null;
    let accessExpiresAt: string | null = null;
    if (body.access_expires_at) {
      const parsedExp = new Date(String(body.access_expires_at));
      if (Number.isNaN(parsedExp.getTime())) {
        return json({ ok: false, error: 'Invalid access_expires_at date.' }, 400);
      }
      accessExpiresAt = parsedExp.toISOString();
    }
    if (!EMAIL_RE.test(leadEmail) || HEADER_INJECTION_RE.test(leadEmail) || leadName.length < 2) {
      return json({ ok: false, error: 'Valid trek lead name and email are required.' }, 400);
    }

    const portalBase = String(deps.getEnv('PUBLIC_SITE_URL') || CANONICAL_SITE_URL).replace(/\/+$/, '');
    const portalRedirect = `${portalBase}/trek-lead`;

    let userId = String(body.user_id || '').trim() || null;
    let inviteStatus = 'existing_user_linked';
    if (userId && adminClient.auth?.admin?.getUserById) {
      // Never trust client-supplied user_id without confirming it matches leadEmail in Auth
      const { data: verifiedUser, error: vuErr } = await adminClient.auth.admin.getUserById(userId);
      const authEmail = String(verifiedUser?.user?.email || '').trim().toLowerCase();
      if (vuErr || !authEmail || authEmail !== leadEmail) {
        return json({ ok: false, error: 'Provided user_id does not match the supplied Trek Lead email.' }, 400);
      }
    }
    if (!userId && adminClient.auth?.admin) {
      // Short-lived single-use invite via Supabase Auth Admin API — NEVER emails a password!
      const { data: invited, error: invErr } = await adminClient.auth.admin.inviteUserByEmail(leadEmail, {
        data: { full_name: leadName, portal_role: 'trek_lead' },
        redirectTo: portalRedirect,
      });
      if (!invErr && invited?.user?.id) {
        userId = invited.user.id;
        inviteStatus = 'auth_invite_sent';
      } else {
        // Fallback: lookup existing user by email via paginated list or fail clearly
        const { data: prof } = await adminClient.from('profiles').select('id').eq('email', leadEmail).maybeSingle();
        if (prof?.id) userId = prof.id;
      }
    }

    if (!userId) {
      return json({ ok: false, error: 'Could not resolve or invite Auth account for this Trek Lead email.' }, 400);
    }

    const { data: leadProfile, error: upsertErr } = await adminClient
      .from('trek_lead_profiles')
      .upsert(
        {
          user_id: userId,
          lead_name: leadName,
          lead_email: leadEmail,
          lead_phone: leadPhone,
          access_expires_at: accessExpiresAt,
          is_active: true,
          created_by: actorId,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (upsertErr || !leadProfile) {
      return json({ ok: false, error: 'Failed to save Trek Lead profile.' }, 500);
    }

    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    const rendered = buildBrandedEmail({
      templateKey: 'lead_invited',
      vars: {
        lead_name: leadName,
        action_url: portalRedirect,
        website_url: portalBase,
      },
    });
    const idempKey = `lead_invited:${leadProfile.id}:${new Date().toISOString().slice(0, 13)}`;
    let deliveryStatus = 'pending_provider_config';
    let msgId: string | null = null;
    if (transport.ready) {
      try {
        const cfg = transport.config;
        const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
        const res =
          cfg.providerType === 'resend'
            ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: leadEmail, subject: rendered.subject, text: rendered.text, html: rendered.html })
            : await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername, password: transport.smtpSecret, from, to: leadEmail, subject: rendered.subject, text: rendered.text, html: rendered.html });
        deliveryStatus = 'sent';
        msgId = res?.providerMessageId || null;
      } catch {
        deliveryStatus = 'failed';
      }
    }

    await safeAwait(adminClient.from('email_events').insert({
      idempotency_key: idempKey,
      event_type: 'lead_invited',
      recipient_masked: maskEmail(leadEmail),
      user_id: userId,
      template_key: 'lead_invited',
      subject: rendered.subject,
      status: deliveryStatus,
      provider_message_id: msgId,
    }));

    await safeAwait(adminClient.from('audit_log').insert({
      actor: actorId,
      action: 'ops.trek_lead_invited',
      entity: 'trek_lead_profiles',
      entity_id: leadProfile.id,
      meta: { lead_email: maskEmail(leadEmail), inviteStatus, deliveryStatus },
    }));

    return json({ ok: true, leadProfile, inviteStatus, deliveryStatus });
  }

  if (action === 'ops_save_lead_assignment') {
    const departureId = String(body.departure_id || '').trim();
    const leadId = String(body.lead_id || '').trim();
    const isCancel = body.is_active === false || body.cancel === true;
    const replaceLeadId = String(body.replace_lead_id || '').trim() || null;
    if (!departureId || !leadId) {
      return json({ ok: false, error: 'departure_id and lead_id are required.' }, 400);
    }

    const [{ data: existingAssign }, { data: leadProfile }, { data: dep }, { data: pks }] = await Promise.all([
      adminClient.from('trek_lead_assignments').select('id, is_active').eq('departure_id', departureId).eq('lead_id', leadId).maybeSingle(),
      adminClient.from('trek_lead_profiles').select('*').eq('id', leadId).maybeSingle(),
      adminClient.from('trek_departures').select('*').eq('id', departureId).maybeSingle(),
      adminClient.from('departure_pickup_points').select('id, location_name, reporting_time').eq('departure_id', departureId),
    ]);
    if (!leadProfile || !dep) {
      return json({ ok: false, error: 'Departure or Trek Lead not found.' }, 404);
    }

    let assignmentRow = null;
    if (isCancel) {
      const { data: cancelledRow, error: cancelErr } = await adminClient
        .from('trek_lead_assignments')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('departure_id', departureId)
        .eq('lead_id', leadId)
        .select('*')
        .maybeSingle();
      if (cancelErr) return json({ ok: false, error: 'Failed to cancel assignment.' }, 500);
      assignmentRow = cancelledRow;
    } else {
      const permittedIds = Array.isArray(body.assigned_pickup_ids) ? body.assigned_pickup_ids : [];
      let expiresIso = null;
      if (body.access_expires_at) {
        const expDate = new Date(String(body.access_expires_at));
        if (!Number.isFinite(expDate.getTime())) {
          return json({ ok: false, error: 'access_expires_at must be a valid date.' }, 400);
        }
        expiresIso = expDate.toISOString();
      }
      const { data: savedRow, error: upErr } = await adminClient
        .from('trek_lead_assignments')
        .upsert(
          {
            departure_id: departureId,
            lead_id: leadId,
            role_type: body.role_type === 'assistant' ? 'assistant' : 'primary',
            bus_id: body.bus_id || null,
            assigned_pickup_ids: permittedIds,
            can_modify_other_pickups: Boolean(body.can_modify_other_pickups),
            responsibility_notes: body.responsibility_notes ? String(body.responsibility_notes).trim() : null,
            access_expires_at: expiresIso,
            is_active: true,
            assigned_by: actorId,
          },
          { onConflict: 'departure_id,lead_id' }
        )
        .select('*')
        .single();
      if (upErr || !savedRow) return json({ ok: false, error: 'Failed to save assignment.' }, 500);
      assignmentRow = savedRow;

      // Immediately revoke previous lead when reassigning on the backend
      if (replaceLeadId && replaceLeadId !== leadId) {
        const { error: revErr } = await adminClient
          .from('trek_lead_assignments')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('departure_id', departureId)
          .eq('lead_id', replaceLeadId);
        if (revErr) {
          return json({ ok: false, error: 'New lead assigned, but revoking the previous lead failed. Refresh and verify assignments.' }, 500);
        }
      }
    }

    const portalBase = String(deps.getEnv('PUBLIC_SITE_URL') || CANONICAL_SITE_URL).replace(/\/+$/, '');
    const { data: tr } = await adminClient.from('treks').select('name').eq('id', dep.trek_id).maybeSingle();
    const trekName = tr?.name || dep.trek_id || '';
    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    const notifyEvent = isCancel
      ? 'lead_assignment_cancelled'
      : existingAssign?.is_active
        ? 'lead_assignment_modified'
        : 'lead_departure_assigned';

    const matchedPickups = (Array.isArray(pks) ? pks : []).filter((p: any) =>
      !Array.isArray(body.assigned_pickup_ids) || !body.assigned_pickup_ids.length || body.assigned_pickup_ids.includes(p.id)
    );
    const pickupSummary = matchedPickups.map((p: any) => `${p.location_name} (${p.reporting_time || ''})`).join(', ') || 'All departure pickups';

    async function sendAndLogLeadMail(targetLead: any, tplKey: string) {
      if (!targetLead || !EMAIL_RE.test(String(targetLead.lead_email || ''))) return 'skipped_invalid';
      const rendered = buildBrandedEmail({
        templateKey: tplKey,
        vars: {
          lead_name: targetLead.lead_name,
          trek_name: trekName,
          departure_date: String(dep.departure_date || ''),
          departure_label: `${trekName} — ${dep.departure_date || ''}`,
          reporting_time: String(dep.reporting_time || ''),
          assigned_role: String(body.role_type || 'primary').toUpperCase(),
          permitted_pickups: pickupSummary,
          bus_info: String(body.bus_info || 'See Field Portal'),
          access_expires_at: String(body.access_expires_at || targetLead.access_expires_at || 'End of departure window'),
          coordinator_contact: String(dep.emergency_contact || '+91 91878 76375'),
          portal_url: `${portalBase}/trek-lead`,
          website_url: portalBase,
        },
      });
      let status = 'pending_provider_config';
      let msgId: string | null = null;
      if (transport.ready) {
        try {
          const cfg = transport.config;
          const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
          const res =
            cfg.providerType === 'resend'
              ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: targetLead.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html })
              : await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername, password: transport.smtpSecret, from, to: targetLead.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html });
          status = 'sent';
          msgId = res?.providerMessageId || null;
        } catch {
          status = 'failed';
        }
      }
      await safeAwait(adminClient.from('email_events').insert({
        idempotency_key: `${tplKey}:${targetLead.id}:${departureId}:${new Date().toISOString().slice(0, 16)}`,
        event_type: tplKey,
        recipient_masked: maskEmail(targetLead.lead_email),
        user_id: targetLead.user_id,
        template_key: tplKey,
        subject: rendered.subject,
        status,
        provider_message_id: msgId,
      }));
      return status;
    }

    const deliveryStatus = await sendAndLogLeadMail(leadProfile, notifyEvent);
    let previousLeadStatus: string | null = null;
    if (replaceLeadId && replaceLeadId !== leadId && !isCancel) {
      const { data: oldLead } = await adminClient.from('trek_lead_profiles').select('*').eq('id', replaceLeadId).maybeSingle();
      if (oldLead) previousLeadStatus = await sendAndLogLeadMail(oldLead, 'lead_assignment_cancelled');
    }

    await safeAwait(adminClient.from('audit_log').insert({
      actor: actorId,
      action: `ops.${notifyEvent}`,
      entity: 'trek_lead_assignments',
      entity_id: assignmentRow?.id || leadId,
      meta: { departure_id: departureId, lead_id: leadId, replace_lead_id: replaceLeadId, deliveryStatus, previousLeadStatus },
    }));

    return json({ ok: true, assignment: assignmentRow, eventType: notifyEvent, deliveryStatus, previousLeadStatus });
  }

  if (action === 'ops_expire_lead_assignments' || action === 'ops_process_lead_outbox') {
    let revokeResult = null;
    let revokeError: string | null = null;
    if (action === 'ops_expire_lead_assignments' && typeof adminClient.rpc === 'function') {
      const res: any = await safeAwait(adminClient.rpc('revoke_expired_trek_lead_assignments', { p_now: new Date().toISOString() }));
      revokeResult = res?.data ?? null;
      if (res?.error) revokeError = String(res.error.message || 'Revoke RPC failed.');
    }
    const { data: queuedRows, error: queueErr } = await adminClient
      .from('email_events')
      .select('id, event_type, template_key, user_id, subject')
      .eq('status', 'queued')
      .in('event_type', [
        'lead_invited',
        'lead_departure_assigned',
        'lead_assignment_modified',
        'lead_assignment_cancelled',
        'lead_departure_changed',
        'lead_access_revoked',
      ])
      .limit(25);
    if (queueErr) return json({ ok: false, error: 'Failed to load queued trek lead emails.' }, 500);

    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    const portalBase = String(deps.getEnv('PUBLIC_SITE_URL') || CANONICAL_SITE_URL).replace(/\/+$/, '');
    let processed = 0;
    let sent = 0;
    let pendingConfig = 0;
    let failed = 0;

    for (const q of queuedRows || []) {
      const { data: claimed } = await adminClient
        .from('email_events')
        .update({ status: 'processing' })
        .eq('id', q.id)
        .eq('status', 'queued')
        .select('id')
        .maybeSingle();
      if (!claimed) continue;
      processed += 1;
      const { data: lp } = await adminClient.from('trek_lead_profiles').select('*').eq('user_id', q.user_id).maybeSingle();
      if (!lp || !EMAIL_RE.test(String(lp.lead_email || ''))) {
        await safeAwait(adminClient.from('email_events').update({ status: 'skipped_invalid', last_error: 'Lead email unavailable.' }).eq('id', q.id));
        failed += 1;
        continue;
      }
      if (!transport.ready) {
        await safeAwait(adminClient.from('email_events').update({ status: 'pending_provider_config' }).eq('id', q.id));
        pendingConfig += 1;
        continue;
      }
      try {
        const rendered = buildBrandedEmail({
          templateKey: q.template_key || q.event_type,
          customSubject: q.subject || undefined,
          vars: { lead_name: lp.lead_name, portal_url: `${portalBase}/trek-lead`, website_url: portalBase },
        });
        const cfg = transport.config;
        const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
        const res =
          cfg.providerType === 'resend'
            ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: lp.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html })
            : await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername, password: transport.smtpSecret, from, to: lp.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html });
        const { error: sentUpdErr } = await adminClient.from('email_events').update({ status: 'sent', provider_message_id: res?.providerMessageId || null, sent_at: new Date().toISOString() }).eq('id', q.id);
        if (sentUpdErr) failed += 1;
        else sent += 1;
      } catch {
        failed += 1;
        await safeAwait(adminClient.from('email_events').update({ status: 'failed', last_error: 'Outbox transport failure.' }).eq('id', q.id));
      }
    }

    return json({ ok: !revokeError, action, revokeResult, revokeError, processed, sent, pendingConfig, failed });
  }

  if (action === 'ops_notify_lead_lifecycle') {
    const eventType = String(body.event_type || '').trim();
    const validLeadEvents = new Set([
      'lead_departure_assigned',
      'lead_assignment_modified',
      'lead_assignment_cancelled',
      'lead_departure_changed',
      'lead_access_revoked',
    ]);
    if (!validLeadEvents.has(eventType)) {
      return json({ ok: false, error: `Unsupported lead notification event: ${eventType}` }, 400);
    }
    const leadId = String(body.lead_id || '').trim();
    if (!leadId) return json({ ok: false, error: 'lead_id is required.' }, 400);

    const { data: leadProfile } = await adminClient.from('trek_lead_profiles').select('*').eq('id', leadId).maybeSingle();
    if (!leadProfile || !EMAIL_RE.test(String(leadProfile.lead_email || ''))) {
      return json({ ok: false, error: 'Target Trek Lead email unavailable.' }, 404);
    }

    let trekName = String(body.trek_name || '');
    let depDate = String(body.departure_date || '');
    let reportingTime = String(body.reporting_time || '');
    let coordContact = String(body.coordinator_contact || '+91 91878 76375');
    const departureId = body.departure_id ? String(body.departure_id).trim() : null;
    let pickupListText = String(body.permitted_pickups || '');

    if (departureId) {
      const [{ data: dep }, { data: pks }] = await Promise.all([
        adminClient.from('trek_departures').select('*').eq('id', departureId).maybeSingle(),
        adminClient.from('departure_pickup_points').select('id, location_name, reporting_time').eq('departure_id', departureId),
      ]);
      if (dep) {
        if (!trekName) {
          const { data: tr } = await adminClient.from('treks').select('name').eq('id', dep.trek_id).maybeSingle();
          trekName = tr?.name || dep.trek_id || '';
        }
        depDate = dep.departure_date || depDate;
        reportingTime = dep.reporting_time || reportingTime;
        coordContact = dep.emergency_contact || coordContact;
      }
      if (!pickupListText && Array.isArray(pks)) {
        const permittedIds = Array.isArray(body.assigned_pickup_ids) ? body.assigned_pickup_ids : [];
        const matched = permittedIds.length > 0 ? pks.filter((p: any) => permittedIds.includes(p.id)) : pks;
        pickupListText = matched.map((p: any) => `${p.location_name} (${p.reporting_time || ''})`).join(', ') || 'All departure pickups';
      }
    }

    const portalBase = String(deps.getEnv('PUBLIC_SITE_URL') || CANONICAL_SITE_URL).replace(/\/+$/, '');
    const rendered = buildBrandedEmail({
      templateKey: eventType,
      vars: {
        lead_name: leadProfile.lead_name,
        trek_name: trekName,
        departure_date: depDate,
        departure_label: `${trekName} — ${depDate}`,
        reporting_time: reportingTime,
        assigned_role: String(body.role_type || 'lead').toUpperCase(),
        permitted_pickups: pickupListText || 'All departure pickups',
        bus_info: String(body.bus_info || 'See Field Portal'),
        access_expires_at: String(body.access_expires_at || leadProfile.access_expires_at || 'End of departure window'),
        coordinator_contact: coordContact,
        portal_url: `${portalBase}/trek-lead`,
        website_url: portalBase,
      },
    });

    const idempKey = String(body.idempotency_key || `${eventType}:${leadId}:${departureId || 'global'}:${new Date().toISOString().slice(0, 16)}`).slice(0, 140);
    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    let deliveryStatus = 'pending_provider_config';
    let msgId: string | null = null;
    if (transport.ready) {
      try {
        const cfg = transport.config;
        const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
        const res =
          cfg.providerType === 'resend'
            ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: leadProfile.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html })
            : await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername, password: transport.smtpSecret, from, to: leadProfile.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html });
        deliveryStatus = 'sent';
        msgId = res?.providerMessageId || null;
      } catch {
        deliveryStatus = 'failed';
      }
    }

    await safeAwait(adminClient.from('email_events').insert({
      idempotency_key: idempKey,
      event_type: eventType,
      recipient_masked: maskEmail(leadProfile.lead_email),
      user_id: leadProfile.user_id,
      template_key: eventType,
      subject: sanitizeHeaderText(rendered.subject, 180),
      status: deliveryStatus,
      provider_message_id: msgId,
    }));

    await safeAwait(adminClient.from('audit_log').insert({
      actor: actorId,
      action: `ops.${eventType}`,
      entity: 'trek_lead_assignments',
      entity_id: leadProfile.id,
      meta: { departure_id: departureId, deliveryStatus },
    }));

    return json({ ok: true, eventType, deliveryStatus, recipientMasked: maskEmail(leadProfile.lead_email) });
  }

  if (action === 'ops_save_google_integration') {
    for (const k of Object.keys(body || {})) {
      if (PROHIBITED_SECRET_FIELDS.has(k.toLowerCase())) {
        return json({ ok: false, error: `Secret key "${k}" is forbidden from client payloads; set it in Edge Secrets.` }, 400);
      }
    }
    const clientId = String(body.oauth_client_id || '').trim();
    const wsDomain = String(body.google_workspace_domain || '').trim().toLowerCase();
    const senderEmail = String(body.gmail_sender_email || '').trim().toLowerCase();
    if (clientId && !/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
      return json({ ok: false, error: 'Google OAuth Client ID must end with .apps.googleusercontent.com.' }, 400);
    }
    if (wsDomain && senderEmail) {
      const emailDomain = senderEmail.split('@')[1] || '';
      if (emailDomain !== wsDomain && !emailDomain.endsWith(`.${wsDomain}`)) {
        return json({ ok: false, error: `Authorized Gmail sender must match Workspace domain ${wsDomain}.` }, 400);
      }
    }
    if (!userClient) {
      return json({ ok: false, error: 'Authenticated user session required.' }, 401);
    }
    const { data, error } = await userClient.rpc('admin_save_google_integration_metadata', {
      p_payload: {
        oauth_client_id: clientId || null,
        google_workspace_domain: wsDomain || null,
        gmail_sender_email: senderEmail || null,
        drive_root_folder_id: body.drive_root_folder_id || null,
        enabled_scopes: Array.isArray(body.enabled_scopes) ? body.enabled_scopes : [],
      },
    });
    if (error) {
      const status = error.code === '42501' ? 403 : 400;
      return json({ ok: false, code: error.code || 'rpc_error', error: error.message || 'Could not save Google integration metadata.' }, status);
    }
    return json({ ok: true, ...(data || {}) });
  }

  if (action === 'ops_check_google_integration') {
    const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'];
    const targetScopes = [
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/spreadsheets',
    ];
    const missingSecrets = required.filter((k) => !String(deps.getEnv(k) || '').trim());
    const scopeResults = Object.fromEntries(targetScopes.map((s) => [s, missingSecrets.length ? 'unconfigured' : 'not_verified']));

    const fetchFn = typeof deps.fetchImpl === 'function' ? deps.fetchImpl : (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
    if (missingSecrets.length === 0 && body?.verify_live === true && fetchFn) {
      try {
        const form = new URLSearchParams({
          client_id: String(deps.getEnv('GOOGLE_CLIENT_ID')).trim(),
          client_secret: String(deps.getEnv('GOOGLE_CLIENT_SECRET')).trim(),
          refresh_token: String(deps.getEnv('GOOGLE_REFRESH_TOKEN')).trim(),
          grant_type: 'refresh_token',
        });
        const tokRes = await fetchFn('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        let tokJson: Record<string, unknown> = {};
        try {
          const parsed = await tokRes.json();
          if (parsed && typeof parsed === 'object') tokJson = parsed as Record<string, unknown>;
        } catch {
          tokJson = {};
        }
        if (!tokRes.ok || !tokJson?.access_token) {
          return json({
            ok: true,
            ready: false,
            tokenRefreshed: false,
            missingSecrets: [],
            scopeResults: Object.fromEntries(targetScopes.map((s) => [s, 'token_error'])),
            error: String(tokJson?.error_description || tokJson?.error || 'Google OAuth token refresh failed.'),
            checkedAt: new Date().toISOString(),
          });
        }
        const granted = new Set(String(tokJson.scope || '').split(/\s+/).filter(Boolean));
        for (const s of targetScopes) {
          scopeResults[s] = granted.has(s) ? 'verified' : 'missing_scope';
        }
        const allVerified = targetScopes.every((s) => scopeResults[s] === 'verified');
        return json({
          ok: true,
          ready: allVerified,
          tokenRefreshed: true,
          missingSecrets: [],
          scopeResults,
          checkedAt: new Date().toISOString(),
        });
      } catch (err) {
        return json({
          ok: true,
          ready: false,
          tokenRefreshed: false,
          missingSecrets: [],
          scopeResults: Object.fromEntries(targetScopes.map((s) => [s, 'error'])),
          error: err instanceof Error ? err.message : 'Unable to reach Google OAuth token endpoint.',
          checkedAt: new Date().toISOString(),
        });
      }
    }

    return json({
      ok: true,
      ready: false,
      secretsPresent: missingSecrets.length === 0,
      missingSecrets,
      scopeResults,
      checkedAt: new Date().toISOString(),
    });
  }

  if (action === 'ops_retry_failed_campaign_emails') {
    const campaignId = String(body.campaign_id || '').trim();
    if (!campaignId) return json({ ok: false, error: 'campaign_id is required.' }, 400);
    if (!userClient) {
      return json({ ok: false, error: 'Authenticated user session required.' }, 401);
    }
    const { data: retryData, error: retryErr } = await userClient.rpc('admin_retry_failed_campaign_emails', {
      p_campaign_id: campaignId,
    });
    if (retryErr) {
      const status = retryErr.code === '42501' ? 403 : 400;
      return json({ ok: false, code: retryErr.code || 'rpc_error', error: retryErr.message || 'Could not retry failed campaign emails.' }, status);
    }
    return json({ ok: true, ...(retryData || {}) });
  }

  if (action === 'ops_send_certificate_batch_emails') {
    const batchId = String(body.batch_id || '').trim();
    if (!batchId) return json({ ok: false, error: 'batch_id is required.' }, 400);

    const { data: batch } = await adminClient.from('certificate_batches').select('*').eq('id', batchId).maybeSingle();
    if (!batch) return json({ ok: false, error: 'Certificate batch not found.' }, 404);
    if (batch.status !== 'approved') {
      return json({ ok: false, error: `Batch must be explicitly approved prior to dispatch (status: ${batch.status}).` }, 403);
    }

    const { data: items } = await adminClient
      .from('certificate_batch_items')
      .select('*')
      .eq('batch_id', batchId)
      .eq('approval_selected', true)
      .eq('email_status', 'queued')
      .limit(50);

    const list = items || [];
    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    const siteBase = String(deps.getEnv('PUBLIC_SITE_URL') || 'https://antharikshatrekkers.com').replace(/\/+$/, '');

    let sent = 0;
    let pendingConfig = 0;
    let failedCount = 0;

    for (const item of list) {
      const toEmail = String(item.recipient_email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(toEmail) || HEADER_INJECTION_RE.test(toEmail)) {
        failedCount += 1;
        await safeAwait(adminClient
          .from('certificate_batch_items')
          .update({ email_status: 'skipped_invalid', updated_at: new Date().toISOString() })
          .eq('id', item.id)
          .eq('email_status', 'queued'));
        continue;
      }

      // Atomically claim queued item to prevent duplicate emails on concurrent dispatch calls
      const { data: claimed } = await adminClient
        .from('certificate_batch_items')
        .update({ email_status: 'processing', updated_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('email_status', 'queued')
        .select('id')
        .maybeSingle();
      if (!claimed) continue;

      const verifyUrl = item.certificate_ref
        ? `${siteBase}/verify-certificate?ref=${encodeURIComponent(item.certificate_ref)}`
        : `${siteBase}/verify-certificate`;

      const rendered = buildBrandedEmail({
        templateKey: 'post_trek_thankyou',
        vars: {
          customer_name: item.participant_name,
          trek_name: item.trek_name || batch.trek_name,
          departure_date: item.trek_date || batch.departure_date || '',
          certificate_ref: item.certificate_ref || 'Confirmed Completion',
          portal_url: verifyUrl,
          website_url: siteBase,
        },
      });

      let deliveryStatus = 'pending_provider_config';
      let errText: string | null = null;
      let msgId: string | null = null;

      if (transport.ready) {
        try {
          const cfg = transport.config;
          const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
          const certSubject = sanitizeHeaderText(`Completion Certificate Ready: ${item.trek_name} — ${item.certificate_ref || 'Verified'}`, 180);
          const res =
            cfg.providerType === 'resend'
              ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: toEmail, subject: certSubject, text: rendered.text, html: rendered.html })
              : await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername, password: transport.smtpSecret, from, to: toEmail, subject: certSubject, text: rendered.text, html: rendered.html });
          deliveryStatus = 'sent';
          msgId = res?.providerMessageId || null;
          sent += 1;
        } catch {
          deliveryStatus = 'failed';
          errText = 'Mail provider rejected dispatch.';
          failedCount += 1;
        }
      } else {
        pendingConfig += 1;
      }

      await adminClient
        .from('certificate_batch_items')
        .update({
          email_status: deliveryStatus,
          email_error: errText,
          sent_at: deliveryStatus === 'sent' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      await safeAwait(adminClient.from('email_events').insert({
        idempotency_key: item.idempotency_key || `certbatch:${batchId}:${item.id}`,
        event_type: 'certificate_issued_notification',
        recipient_masked: maskEmail(toEmail),
        template_key: 'post_trek_thankyou',
        subject: sanitizeHeaderText(`Completion Certificate: ${item.trek_name}`, 180),
        status: deliveryStatus,
        provider_message_id: msgId,
      }));
    }

    const { data: remainingUnsent, error: remCertErr } = await adminClient
      .from('certificate_batch_items')
      .select('id')
      .eq('batch_id', batchId)
      .eq('approval_selected', true)
      .not('email_status', 'in', '(sent,delivered)')
      .limit(1);
    if (!remCertErr && sent > 0 && failedCount === 0 && pendingConfig === 0 && (!remainingUnsent || remainingUnsent.length === 0)) {
      await adminClient
        .from('certificate_batches')
        .update({ status: 'dispatched', dispatched_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', batchId);
    }

    await safeAwait(adminClient.from('audit_log').insert({
      actor: actorId,
      action: 'certificates.batch_dispatched',
      entity: 'certificate_batches',
      entity_id: batchId,
      meta: { sent, pendingConfig, failedCount },
    }));

    return json({ ok: true, batch_id: batchId, sent, pendingConfig, failedCount, hasMoreQueued: Boolean(remainingUnsent?.length) });
  }

  if (action === 'ops_send_lead_plan_assignment') {
    const planId = String(body.plan_id || '').trim();
    const leadId = String(body.lead_id || '').trim();
    const rawHours = Number(body.expires_in_hours);
    const ttlHours = Number.isFinite(rawHours) ? Math.max(1, Math.min(720, rawHours)) : 168;
    if (!planId || !leadId) {
      return json({ ok: false, error: 'plan_id and lead_id are required.' }, 400);
    }

    const [{ data: plan }, { data: leadProfile }] = await Promise.all([
      adminClient.from('trek_lead_plans').select('*').eq('id', planId).maybeSingle(),
      adminClient.from('trek_lead_profiles').select('*').eq('id', leadId).maybeSingle(),
    ]);
    if (!plan) return json({ ok: false, error: 'Trek Plan not found.' }, 404);
    if (!leadProfile || !EMAIL_RE.test(String(leadProfile.lead_email || ''))) {
      return json({ ok: false, error: 'Assigned Trek Lead email unavailable.' }, 404);
    }
    if (!leadProfile.is_active) {
      return json({ ok: false, error: 'Assigned Trek Lead profile is suspended/inactive.' }, 403);
    }

    // Issue single-use expiring portal verification token (SHA-256 hashed at rest; never stored raw)
    const rawBytes = new Uint8Array(24);
    crypto.getRandomValues(rawBytes);
    const rawToken = Array.from(rawBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawToken));
    const tokenHash = Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, '0')).join('');
    const expiresAt = new Date(Date.now() + ttlHours * 3600_000).toISOString();

    // Insert the new active token BEFORE revoking prior tokens so an insert error never locks out the lead.
    const { data: insertedTok, error: tokErr } = await adminClient
      .from('trek_lead_plan_tokens')
      .insert({
        plan_id: planId,
        lead_id: leadId,
        token_hash: tokenHash,
        token_prefix: rawToken.slice(0, 8),
        expires_at: expiresAt,
        created_by: actorId,
      })
      .select('id')
      .maybeSingle();
    if (tokErr || !insertedTok?.id) return json({ ok: false, error: 'Failed to store plan verification token.' }, 500);

    const portalBase = String(deps.getEnv('PUBLIC_SITE_URL') || CANONICAL_SITE_URL).replace(/\/+$/, '');
    const portalUrl = `${portalBase}/trek-lead?plan=${encodeURIComponent(planId)}&token=${encodeURIComponent(rawToken)}`;

    const rendered = buildBrandedEmail({
      templateKey: 'lead_departure_assigned',
      vars: {
        lead_name: leadProfile.lead_name,
        trek_name: plan.trek_name,
        departure_date: plan.departure_date,
        departure_label: `${plan.trek_name} (${plan.location}) — ${plan.departure_date}`,
        reporting_time: plan.reporting_time || 'Check plan notes',
        assigned_role: 'TREK LEAD',
        permitted_pickups: plan.location || 'Assigned Plan Roster',
        bus_info: `Plan Code ${plan.plan_code} · ${plan.participant_count || 0} participants`,
        access_expires_at: expiresAt.slice(0, 10),
        coordinator_contact: '+91 91878 76375',
        portal_url: portalUrl,
        website_url: portalBase,
      },
    });

    const idempKey = `lead_plan_assignment:${planId}:${leadId}:${tokenHash.slice(0, 12)}`;
    const transport = await resolveTransport({ adminClient, deps, validateTrustedSmtpConfig });
    let deliveryStatus = 'pending_provider_config';
    let msgId: string | null = null;
    if (transport.ready) {
      try {
        const cfg = transport.config;
        const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
        const res =
          cfg.providerType === 'resend'
            ? await deps.sendViaResend({ apiKey: transport.smtpSecret, from, to: leadProfile.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html })
            : await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername, password: transport.smtpSecret, from, to: leadProfile.lead_email, subject: rendered.subject, text: rendered.text, html: rendered.html });
        deliveryStatus = 'sent';
        msgId = res?.providerMessageId || null;
      } catch {
        deliveryStatus = 'failed';
      }
    }

    if (deliveryStatus === 'sent') {
      // Revoke prior active tokens only AFTER the new token email is confirmed sent so a failed send never locks out the lead.
      await safeAwait(adminClient
        .from('trek_lead_plan_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('plan_id', planId)
        .eq('lead_id', leadId)
        .is('revoked_at', null)
        .neq('id', insertedTok.id));
      await safeAwait(adminClient
        .from('trek_lead_plans')
        .update({ assignment_sent_at: new Date().toISOString(), assigned_lead_id: leadId })
        .eq('id', planId));
    }

    await safeAwait(adminClient.from('email_events').insert({
      idempotency_key: idempKey,
      event_type: 'lead_departure_assigned',
      recipient_masked: maskEmail(leadProfile.lead_email),
      user_id: leadProfile.user_id,
      template_key: 'lead_departure_assigned',
      subject: sanitizeHeaderText(rendered.subject, 180),
      status: deliveryStatus,
      provider_message_id: msgId,
    }));

    await safeAwait(adminClient.from('audit_log').insert({
      actor: actorId,
      action: 'ops.send_lead_plan_assignment',
      entity: 'trek_lead_plans',
      entity_id: planId,
      meta: { lead_id: leadId, expires_at: expiresAt, deliveryStatus },
    }));

    return json({
      ok: true,
      plan_id: planId,
      token_prefix: rawToken.slice(0, 8),
      expires_at: expiresAt,
      deliveryStatus,
      recipientMasked: maskEmail(leadProfile.lead_email),
    });
  }

  return json({ error: `Unsupported ops action: ${action}` }, 400);
}
