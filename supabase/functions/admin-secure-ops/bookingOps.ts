/**
 * Transactional Booking, Enquiry, Customer Sign-In, Payment Receipt, Cancellation & Retry Email Handlers
 * for Supabase Edge Function `admin-secure-ops`.
 * - Enforces idempotency_key deduplication via `public.email_events`
 * - Uses trusted server SMTP / Resend configuration (`email_settings` + `SMTP_SECRET`)
 * - Never embeds passwords, OAuth tokens, or secrets in email bodies
 * - Never fakes email delivery when provider credentials are unconfigured (`pending_provider_config`)
 */

import { buildBrandedEmail } from './emailTemplates.ts';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEADER_INJECTION_RE = /[\r\n\0]/;
const MAX_ATTACHMENT_BASE64_LEN = 2_800_000; // ~2MB PDF binary ceiling

export const CUSTOMER_BOOKING_ACTIONS = new Set([
  'customer_signin_notify',
  'customer_password_changed_notify',
  'customer_enquiry_notify',
  'customer_cancellation_notify'
]);

export const ADMIN_BOOKING_ACTIONS = new Set([
  'send_booking_email',
  'retry_booking_email',
  'ops_record_email_status_event'
]);

export function formatPaiseText(paise: number, currency = 'INR') {
  const num = Number(paise || 0) / 100;
  return `${currency || 'INR'} ${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
}

export function maskEmailAddress(email: string) {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

function validatePdfAttachment(rawAttachment: any) {
  if (!rawAttachment || typeof rawAttachment !== 'object') return null;
  const filename = String(rawAttachment.filename || 'anthariksha-document.pdf')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const contentBase64 = String(rawAttachment.contentBase64 || '').trim();
  if (!contentBase64 || contentBase64.length > MAX_ATTACHMENT_BASE64_LEN) return null;
  // `%PDF-` in base64 always starts with `JVBERi0` and payload must be valid base64
  if (!contentBase64.startsWith('JVBERi0') || !/^[A-Za-z0-9+/]+={0,2}$/.test(contentBase64)) return null;
  return {
    filename: filename.endsWith('.pdf') ? filename : `${filename}.pdf`,
    contentBase64,
    contentType: 'application/pdf'
  };
}

async function safeMaybeSingle(promiseLike) {
  try {
    return await promiseLike;
  } catch {
    return { data: null, error: null };
  }
}

async function resolveMailTransport({ adminClient, deps, validateTrustedSmtpConfig }: any) {
  const { data: smtpRow, error } = await adminClient.from('email_settings').select('*').eq('id', 1).maybeSingle();
  const [bizRes, senderRes] = await Promise.all([
    safeMaybeSingle(adminClient.from('business_invoice_settings').select('sender_name, website_url, support_phone, support_email').eq('id', 1).maybeSingle()),
    safeMaybeSingle(adminClient.from('email_sender_identities').select('sender_name, sender_email, reply_to_email').eq('is_default', true).maybeSingle())
  ]);
  const bizRow = bizRes?.data || null;
  const senderRow = senderRes?.data || null;
  const brand = {
    brandName: bizRow?.sender_name || smtpRow?.sender_name || 'Anthariksha Trekkers',
    websiteUrl: bizRow?.website_url || 'https://antharikshatrekkers.com',
    supportPhone: bizRow?.support_phone || '+91 99027 04361',
    supportEmail: bizRow?.support_email || senderRow?.reply_to_email || smtpRow?.sender_email || ''
  };
  const smtpSecret = deps.getEnv('SMTP_SECRET') || '';
  if (error || !smtpRow || !smtpSecret) {
    return { ready: false, reason: 'smtp_or_secret_not_configured', brand, replyTo: senderRow?.reply_to_email || undefined };
  }
  const validated = validateTrustedSmtpConfig({
    smtpRow,
    smtpSecret,
    approvedHostsRaw: deps.getEnv('APPROVED_SMTP_HOSTS')
  });
  if (!validated.ok) {
    return { ready: false, reason: validated.error || 'smtp_invalid', brand, replyTo: senderRow?.reply_to_email || undefined };
  }
  return {
    ready: true,
    config: validated.config,
    smtpSecret,
    brand,
    replyTo: senderRow?.reply_to_email || undefined
  };
}

async function sendWithBoundedBackoff(fn: () => Promise<any>, maxAttempts = 3, baseDelayMs = 150) {
  let lastErr: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && baseDelayMs > 0) {
        await new Promise((r) => setTimeout(r, baseDelayMs * (2 ** (attempt - 1))));
      }
    }
  }
  throw lastErr;
}

async function dispatchRecordedEmail({
  adminClient,
  deps,
  validateTrustedSmtpConfig,
  templateKey,
  recipientEmail,
  recipientUserId = null,
  bookingId = null,
  enquiryId = null,
  invoiceId = null,
  paymentId = null,
  idempotencyKey,
  vars = {},
  attachment = null,
  existingEventId = null,
  retryCount = 0
}: any) {
  const cleanRecipient = String(recipientEmail || '').trim().toLowerCase();
  if (!EMAIL_RE.test(cleanRecipient) || HEADER_INJECTION_RE.test(cleanRecipient)) {
    return { ok: false, status: 400, error: 'Invalid recipient email address.' };
  }

  // Duplicate prevention check via email_events.idempotency_key
  if (!existingEventId && idempotencyKey) {
    const { data: existing } = await adminClient
      .from('email_events')
      .select('id, status, provider_message_id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (existing && (existing.status === 'sent' || existing.status === 'delivered' || existing.status === 'pending_provider_config')) {
      return {
        ok: true,
        duplicatePrevented: true,
        deliveryStatus: existing.status,
        emailEventId: existing.id,
        providerMessageId: existing.provider_message_id || null
      };
    }
  }

  const [{ data: tmplRow }, transport] = await Promise.all([
    adminClient.from('email_templates').select('subject, body_text, is_active').eq('template_key', templateKey).maybeSingle(),
    resolveMailTransport({ adminClient, deps, validateTrustedSmtpConfig })
  ]);

  const rendered = buildBrandedEmail({
    templateKey,
    vars: { ...vars, website_url: vars.website_url || transport.brand.websiteUrl, support_phone: vars.support_phone || transport.brand.supportPhone },
    customSubject: tmplRow?.subject || null,
    customBody: tmplRow?.body_text || null,
    brand: transport.brand
  });
  const subject = rendered.subject;
  const text = rendered.text;
  const html = rendered.html;

  if (HEADER_INJECTION_RE.test(subject)) {
    return { ok: false, status: 400, error: 'Subject contains prohibited characters.' };
  }

  const eventPayload = {
    template_key: templateKey,
    event_type: templateKey,
    recipient_masked: maskEmailAddress(cleanRecipient),
    user_id: recipientUserId,
    booking_id: bookingId,
    enquiry_id: enquiryId,
    invoice_id: invoiceId,
    subject,
    idempotency_key: idempotencyKey,
    status: 'queued',
    attempt_count: retryCount
  };

  let eventId = existingEventId;
  if (!eventId) {
    const { data: insertedEvent, error: insErr } = await adminClient
      .from('email_events')
      .insert(eventPayload)
      .select('id')
      .single();
    if (insErr) {
      if (insErr.code === '23505' && idempotencyKey) {
        const { data: raced } = await adminClient
          .from('email_events')
          .select('id, status, provider_message_id')
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle();
        if (raced) {
          return {
            ok: true,
            duplicatePrevented: true,
            deliveryStatus: raced.status,
            emailEventId: raced.id,
            providerMessageId: raced.provider_message_id || null
          };
        }
      }
      return { ok: false, status: 500, error: 'Failed to record email event.' };
    }
    eventId = insertedEvent.id;
  }

  if (!transport.ready) {
    await adminClient
      .from('email_events')
      .update({
        status: 'pending_provider_config',
        last_error: `Email provider not configured (${transport.reason}); recorded safely without fake send.`,
        attempt_count: retryCount
      })
      .eq('id', eventId);

    await adminClient.from('email_delivery_logs').insert({
      template_key: templateKey,
      recipient_masked: maskEmailAddress(cleanRecipient),
      category: 'transactional',
      status: 'pending_provider_config',
      error_message: 'SMTP/Resend provider credentials not active on this environment.'
    });

    return {
      ok: true,
      deliveryStatus: 'pending_provider_config',
      emailEventId: eventId,
      message: 'Email queued safely (pending_provider_config); configure SMTP/Resend secrets to send live mail.'
    };
  }

  const cfg = transport.config;
  const fromHeader = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
  const backoffBaseMs = Number.isFinite(Number(deps.retryDelayMs)) ? Number(deps.retryDelayMs) : 150;
  try {
    const attachments = attachment ? [attachment] : undefined;
    const dispatch = await sendWithBoundedBackoff(
      () =>
        cfg.providerType === 'resend'
          ? deps.sendViaResend({
              apiKey: transport.smtpSecret,
              from: fromHeader,
              replyTo: transport.replyTo,
              to: cleanRecipient,
              subject,
              text,
              html,
              attachments
            })
          : deps.sendViaSmtp({
              host: cfg.smtpHost,
              port: cfg.smtpPort,
              encryption: cfg.encryption,
              username: cfg.smtpUsername,
              password: transport.smtpSecret,
              from: fromHeader,
              replyTo: transport.replyTo,
              to: cleanRecipient,
              subject,
              text,
              html,
              attachments
            }),
      3,
      backoffBaseMs
    );

    // Note: provider accepted dispatch -> status='sent' (distinct from 'delivered'/'bounced' webhook states)
    await adminClient
      .from('email_events')
      .update({
        status: 'sent',
        provider_message_id: dispatch.providerMessageId || null,
        sent_at: new Date().toISOString(),
        last_error: null,
        attempt_count: retryCount + 1
      })
      .eq('id', eventId);

    await adminClient.from('email_delivery_logs').insert({
      template_key: templateKey,
      recipient_masked: maskEmailAddress(cleanRecipient),
      category: 'transactional',
      provider_message_id: dispatch.providerMessageId || null,
      status: 'sent'
    });

    return {
      ok: true,
      deliveryStatus: 'sent',
      emailEventId: eventId,
      providerMessageId: dispatch.providerMessageId || null
    };
  } catch {
    await adminClient
      .from('email_events')
      .update({
        status: 'failed',
        last_error: 'Provider transport rejected dispatch after bounded retries (details redacted).',
        attempt_count: retryCount + 1
      })
      .eq('id', eventId);

    await adminClient.from('email_delivery_logs').insert({
      template_key: templateKey,
      recipient_masked: maskEmailAddress(cleanRecipient),
      category: 'transactional',
      status: 'failed',
      error_message: 'Provider transport rejected dispatch.'
    });

    return { ok: false, status: 502, error: 'Email provider rejected dispatch.', emailEventId: eventId };
  }
}

export async function handleCustomerBookingAction({
  action,
  body,
  actorId,
  actorUser,
  adminClient,
  deps,
  validateTrustedSmtpConfig,
  json
}: any) {
  const actorEmail = String(actorUser?.email || '').trim().toLowerCase();

  if (action === 'customer_signin_notify') {
    if (!actorEmail || !EMAIL_RE.test(actorEmail)) {
      return json({ ok: false, error: 'Verified customer email is unavailable on account.' }, 400);
    }

    const meta = actorUser?.user_metadata || {};
    const displayName = String(meta.full_name || meta.name || actorEmail.split('@')[0] || 'Explorer').trim().slice(0, 120);
    const avatarUrl = typeof meta.avatar_url === 'string' ? meta.avatar_url.slice(0, 500) : null;
    const provider = String(actorUser?.app_metadata?.provider || 'google');

    // Safely bootstrap/update customer profile WITHOUT touching elevated admin roles
    const { data: existingProfile } = await adminClient
      .from('profiles')
      .select('id, role, full_name, avatar_url')
      .eq('id', actorId)
      .maybeSingle();

    if (!existingProfile) {
      await adminClient.from('profiles').insert({
        id: actorId,
        full_name: displayName,
        role: 'user',
        email: actorEmail,
        email_verified: Boolean(actorUser?.email_confirmed_at),
        auth_provider: provider,
        avatar_url: avatarUrl,
        last_sign_in_at: new Date().toISOString()
      });
    } else {
      await adminClient
        .from('profiles')
        .update({
          full_name: existingProfile.full_name || displayName,
          email: actorEmail,
          email_verified: Boolean(actorUser?.email_confirmed_at),
          auth_provider: provider,
          avatar_url: existingProfile.avatar_url || avatarUrl,
          last_sign_in_at: new Date().toISOString()
        })
        .eq('id', actorId);
    }

    const sessionWindow = new Date().toISOString().slice(0, 13); // 1 welcome/sign-in notice per hour window
    // Server-derived idempotency key (never caller-controlled, prevents email flood via rotating keys)
    const idempotencyKey = `signin:${actorId}:${sessionWindow}`;

    const result = await dispatchRecordedEmail({
      adminClient,
      deps,
      validateTrustedSmtpConfig,
      templateKey: 'signin_notification',
      recipientEmail: actorEmail,
      recipientUserId: actorId,
      idempotencyKey,
      vars: {
        customer_name: existingProfile?.full_name || displayName,
        customer_email: actorEmail,
        account_email: actorEmail,
        website_url: 'https://antharikshatrekkers.com',
        support_phone: '+91 99027 04361'
      }
    });

    return json(result, result.ok ? 200 : result.status || 500);
  }

  if (action === 'customer_password_changed_notify') {
    if (!actorEmail || !EMAIL_RE.test(actorEmail)) {
      return json({ ok: false, error: 'Verified email unavailable.' }, 400);
    }
    const meta = actorUser?.user_metadata || {};
    const displayName = String(meta.full_name || meta.name || actorEmail.split('@')[0] || 'Explorer').trim().slice(0, 120);
    const changedAtIst = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
    const minuteWindow = new Date().toISOString().slice(0, 16);
    const result = await dispatchRecordedEmail({
      adminClient,
      deps,
      validateTrustedSmtpConfig,
      templateKey: 'password_changed',
      recipientEmail: actorEmail,
      recipientUserId: actorId,
      idempotencyKey: `pw_changed:${actorId}:${minuteWindow}`,
      vars: {
        customer_name: displayName,
        customer_email: actorEmail,
        changed_at_ist: changedAtIst
      }
    });
    return json(result, result.ok ? 200 : result.status || 500);
  }

  if (action === 'customer_enquiry_notify') {
    const enquiryId = String(body.enquiry_id || '').trim();
    if (!enquiryId) {
      return json({ ok: false, error: 'enquiry_id is required.' }, 400);
    }
    const { data: enquiry, error: enqErr } = await adminClient
      .from('booking_enquiries')
      .select('*')
      .eq('id', enquiryId)
      .eq('user_id', actorId)
      .maybeSingle();
    if (enqErr || !enquiry) {
      return json({ ok: false, error: 'Booking enquiry not found for signed-in user.' }, 404);
    }

    // Only attach caller-supplied PDF when sending to the verified signed-in user's own email (prevents relay phishing).
    const sameAsActor = String(enquiry.customer_email || '').trim().toLowerCase() === String(actorEmail || '').trim().toLowerCase();
    const attachment = sameAsActor ? validatePdfAttachment(body.attachment) : null;
    const recipientEmail = sameAsActor ? enquiry.customer_email : actorEmail;
    const vars = {
      enquiry_ref: enquiry.enquiry_ref,
      customer_name: enquiry.customer_name,
      customer_email: enquiry.customer_email,
      contact_phone: enquiry.contact_phone,
      trek_name: enquiry.trek_name,
      departure_date: String(enquiry.departure_date || ''),
      traveller_count: String(enquiry.traveller_count || 1),
      website_url: 'https://antharikshatrekkers.com',
      support_phone: '+91 99027 04361'
    };

    const customerRes = await dispatchRecordedEmail({
      adminClient,
      deps,
      validateTrustedSmtpConfig,
      templateKey: 'enquiry_acknowledgement',
      recipientEmail,
      recipientUserId: actorId,
      enquiryId: enquiry.id,
      idempotencyKey: `enq_ack:${enquiry.id}`,
      vars,
      attachment
    });

    // Notify admin inbox (best-effort) using configured sender_email
    const { data: smtpRow } = await adminClient.from('email_settings').select('sender_email').eq('id', 1).maybeSingle();
    if (smtpRow?.sender_email && EMAIL_RE.test(smtpRow.sender_email)) {
      await dispatchRecordedEmail({
        adminClient,
        deps,
        validateTrustedSmtpConfig,
        templateKey: 'admin_new_enquiry_alert',
        recipientEmail: smtpRow.sender_email,
        enquiryId: enquiry.id,
        idempotencyKey: `enq_admin:${enquiry.id}`,
        vars
      });
    }

    return json({ ok: customerRes.ok, customerEmail: customerRes }, customerRes.ok ? 200 : customerRes.status || 500);
  }

  if (action === 'customer_cancellation_notify') {
    const cancellationId = String(body.cancellation_id || '').trim();
    if (!cancellationId) {
      return json({ ok: false, error: 'cancellation_id is required.' }, 400);
    }
    const { data: canc } = await adminClient
      .from('cancellations')
      .select('id, booking_id, reason, status')
      .eq('id', cancellationId)
      .eq('user_id', actorId)
      .maybeSingle();
    if (!canc) {
      return json({ ok: false, error: 'Cancellation request not found for user.' }, 404);
    }
    const { data: bk } = await adminClient
      .from('bookings')
      .select('id, booking_code, trek_name, full_name, customer_email')
      .eq('id', canc.booking_id)
      .maybeSingle();

    const targetEmail = bk?.customer_email || actorEmail;
    const res = await dispatchRecordedEmail({
      adminClient,
      deps,
      validateTrustedSmtpConfig,
      templateKey: 'cancellation_request_ack',
      recipientEmail: targetEmail,
      recipientUserId: actorId,
      bookingId: bk?.id || null,
      idempotencyKey: `canc_ack:${canc.id}`,
      vars: {
        booking_code: bk?.booking_code || String(canc.booking_id).slice(0, 8).toUpperCase(),
        trek_name: bk?.trek_name || '',
        customer_name: bk?.full_name || 'Traveller',
        support_phone: '+91 99027 04361'
      }
    });
    return json(res, res.ok ? 200 : res.status || 500);
  }

  return json({ error: `Unsupported customer action: ${action}` }, 400);
}

export async function handleAdminBookingAction({
  action,
  body,
  actorId,
  adminClient,
  deps,
  validateTrustedSmtpConfig,
  json
}: any) {
  if (action === 'send_booking_email') {
    const bookingId = String(body.booking_id || '').trim();
    const templateKey = String(body.template_key || 'booking_confirmation').trim();
    const ALLOWED_BOOKING_TEMPLATES = new Set([
      'booking_confirmation',
      'payment_receipt', 'payment_update',
      'advance_payment_receipt', 'payment_advance_receipt',
      'additional_payment_receipt',
      'final_payment_receipt', 'payment_final_receipt',
      'invoice_issued', 'ticket_issued',
      'cancellation_update', 'cancellation_acknowledgement', 'cancellation_request_ack',
      'cancellation_status', 'cancellation_status_update',
      'refund_update', 'refund_status', 'refund_processed',
      'enquiry_acknowledgement', 'booking_status_update',
      'departure_reminder', 'post_trek_thankyou',
      'trip_completed', 'trek_completed_thank_you'
    ]);
    if (!ALLOWED_BOOKING_TEMPLATES.has(templateKey)) {
      return json({ ok: false, error: 'Unsupported booking email template.' }, 400);
    }
    if (!bookingId) {
      return json({ ok: false, error: 'booking_id is required.' }, 400);
    }

    const { data: bk, error: bkErr } = await adminClient
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .maybeSingle();
    if (bkErr || !bk) {
      return json({ ok: false, error: 'Booking record not found.' }, 404);
    }

    const recipientEmail = String(bk.customer_email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(recipientEmail)) {
      return json({ ok: false, error: 'Booking record has no valid customer_email.' }, 400);
    }

    const invoiceId = body.invoice_id ? String(body.invoice_id) : null;
    const paymentId = body.payment_id ? String(body.payment_id) : null;

    const [{ data: inv }, { data: pay }, { data: cancelRow }, { data: refundRow }] = await Promise.all([
      invoiceId ? adminClient.from('invoices').select('*').eq('id', invoiceId).eq('booking_id', bookingId).maybeSingle() : Promise.resolve({ data: null }),
      paymentId ? adminClient.from('booking_payments').select('*').eq('id', paymentId).eq('booking_id', bookingId).maybeSingle() : Promise.resolve({ data: null }),
      adminClient
        .from('cancellations')
        .select('status, proposed_refund_paise, updated_at')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      adminClient
        .from('refunds')
        .select('refund_status, refund_amount_paise, refund_reference, updated_at')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
    ]);

    const currency = bk.currency || 'INR';
    const totalPaise = Number(bk.total_amount_paise ?? bk.final_amount_paise ?? 0);
    const totalPaidPaise = Number(bk.total_paid_paise ?? bk.amount_paid_paise ?? 0);
    const outstandingPaise = Number(bk.outstanding_paise ?? Math.max(0, totalPaise + Number(bk.tax_amount_paise || 0) - totalPaidPaise));
    const newPayPaise = Number(pay?.amount_paise || 0);
    const prevPaidPaise = Math.max(0, totalPaidPaise - newPayPaise);
    // SEC-O7: Never trust client-supplied cancellation/refund statuses, amounts, or references in emails.
    const authoritativeRefundPaise = refundRow?.refund_amount_paise ?? cancelRow?.proposed_refund_paise ?? null;

    const idempotencyKey = String(
      body.idempotency_key || `${templateKey}:${bookingId}:${paymentId || invoiceId || bk.updated_at || ''}`
    ).slice(0, 140);

    const attachment = validatePdfAttachment(body.attachment);
    const result = await dispatchRecordedEmail({
      adminClient,
      deps,
      validateTrustedSmtpConfig,
      templateKey,
      recipientEmail,
      recipientUserId: bk.user_id || null,
      bookingId: bk.id,
      invoiceId,
      paymentId,
      idempotencyKey,
      attachment,
      vars: {
        booking_code: bk.booking_code || String(bk.id).slice(0, 8).toUpperCase(),
        invoice_number: inv?.invoice_number || String(body.invoice_number || 'Pending'),
        customer_name: bk.full_name || 'Traveller',
        customer_email: recipientEmail,
        trek_name: bk.trek_name || '',
        departure_date: String(bk.trek_date || ''),
        return_date: String(bk.return_date || ''),
        traveller_count: String(bk.party_size || 1),
        booking_status: String(bk.status || 'confirmed').toUpperCase(),
        payment_status: String(bk.payment_status || 'unpaid').replace(/_/g, ' ').toUpperCase(),
        total_amount: formatPaiseText(totalPaise, currency),
        new_payment_amount: newPayPaise > 0 ? formatPaiseText(newPayPaise, currency) : '',
        payment_amount: newPayPaise > 0 ? formatPaiseText(newPayPaise, currency) : '',
        previous_paid_amount: formatPaiseText(prevPaidPaise, currency),
        total_paid: formatPaiseText(totalPaidPaise, currency),
        paid_amount: formatPaiseText(totalPaidPaise, currency),
        outstanding_amount: formatPaiseText(outstandingPaise, currency),
        cancellation_status: String(cancelRow?.status || '').replace(/_/g, ' ').toUpperCase(),
        refund_status: String(refundRow?.refund_status || '').replace(/_/g, ' ').toUpperCase(),
        refund_amount: authoritativeRefundPaise != null ? formatPaiseText(Number(authoritativeRefundPaise), currency) : '',
        refund_reference: String(refundRow?.refund_reference || ''),
        support_phone: '+91 99027 04361'
      }
    });

    await adminClient.from('audit_log').insert({
      actor: actorId,
      action: `booking.email_${templateKey}`,
      entity: 'bookings',
      meta: { booking_id: bookingId, delivery_status: result.deliveryStatus || 'failed' }
    });

    return json(result, result.ok ? 200 : result.status || 500);
  }

  if (action === 'retry_booking_email') {
    const emailEventId = String(body.email_event_id || '').trim();
    if (!emailEventId) {
      return json({ ok: false, error: 'email_event_id is required.' }, 400);
    }
    const { data: ev, error: evErr } = await adminClient
      .from('email_events')
      .select('*')
      .eq('id', emailEventId)
      .maybeSingle();
    if (evErr || !ev) {
      return json({ ok: false, error: 'email_events record not found.' }, 404);
    }
    if (ev.status === 'sent' || ev.status === 'delivered') {
      return json({ ok: false, error: `Email event is already ${ev.status}; refusing duplicate send.` }, 409);
    }
    if (Number(ev.attempt_count || 0) >= 5) {
      return json({ ok: false, error: 'Maximum retry limit (5) reached for this email event.' }, 400);
    }

    let targetEmail = '';
    let vars: Record<string, string> = {};
    if (ev.booking_id) {
      const { data: bk } = await adminClient.from('bookings').select('*').eq('id', ev.booking_id).maybeSingle();
      if (bk) {
        targetEmail = String(bk.customer_email || '').trim().toLowerCase();
        vars = {
          booking_code: bk.booking_code || bk.booking_ref || '',
          customer_name: bk.full_name || 'Traveller',
          customer_email: targetEmail,
          trek_name: bk.trek_name || '',
          departure_date: String(bk.trek_date || ''),
          return_date: String(bk.return_date || ''),
          traveller_count: String(bk.party_size || 1),
          booking_status: bk.status || '',
          payment_status: bk.payment_status || '',
          total_amount: formatPaiseText(Number(bk.total_amount_paise || 0), bk.currency || 'INR'),
          total_paid: formatPaiseText(Number(bk.total_paid_paise || 0), bk.currency || 'INR'),
          outstanding_amount: formatPaiseText(Number(bk.outstanding_paise || 0), bk.currency || 'INR')
        };
      }
    } else if (ev.enquiry_id) {
      const { data: enq } = await adminClient.from('booking_enquiries').select('*').eq('id', ev.enquiry_id).maybeSingle();
      if (enq) {
        if (ev.template_key === 'admin_new_enquiry_alert') {
          const transport = await resolveMailTransport({ adminClient, deps, validateTrustedSmtpConfig });
          if (!transport?.ready) {
            try {
              await adminClient.from('email_events').update({ status: 'pending_provider_config' }).eq('id', ev.id);
            } catch { /* ignore best-effort status stamp */ }
            return json({ ok: true, status: 'pending_provider_config', message: 'Mail provider is not configured; alert remains queued.' });
          }
          targetEmail = String(transport?.config?.senderEmail || '').trim().toLowerCase();
        } else {
          targetEmail = String(enq.customer_email || '').trim().toLowerCase();
        }
        vars = {
          enquiry_ref: enq.enquiry_ref || '',
          customer_name: enq.customer_name || 'Traveller',
          customer_email: String(enq.customer_email || '').trim().toLowerCase(),
          trek_name: enq.trek_name || '',
          departure_date: String(enq.departure_date || ''),
          traveller_count: String(enq.traveller_count || 1)
        };
      }
    } else if (ev.user_id) {
      const { data: prof } = await adminClient.from('profiles').select('email, full_name').eq('id', ev.user_id).maybeSingle();
      targetEmail = String(prof?.email || '').trim().toLowerCase();
      vars = { customer_name: prof?.full_name || 'Explorer', customer_email: targetEmail };
    }

    const result = await dispatchRecordedEmail({
      adminClient,
      deps,
      validateTrustedSmtpConfig,
      templateKey: ev.template_key,
      recipientEmail: targetEmail,
      recipientUserId: ev.user_id,
      bookingId: ev.booking_id,
      enquiryId: ev.enquiry_id,
      invoiceId: ev.invoice_id,
      idempotencyKey: ev.idempotency_key,
      vars,
      attachment: validatePdfAttachment(body.attachment),
      existingEventId: ev.id,
      retryCount: Number(ev.attempt_count || 0)
    });

    return json(result, result.ok ? 200 : result.status || 500);
  }

  if (action === 'ops_record_email_status_event') {
    const providerMessageId = String(body.provider_message_id || '').trim();
    const emailEventId = String(body.email_event_id || '').trim();
    const nextStatus = String(body.status || '').trim().toLowerCase();
    const allowedStatuses = new Set(['delivered', 'bounced', 'failed', 'sent', 'queued']);
    if (!allowedStatuses.has(nextStatus) || (!emailEventId && !providerMessageId)) {
      return json({ ok: false, error: 'Valid target event ID/provider message ID and status required.' }, 400);
    }
    let q = adminClient.from('email_events').update({
      status: nextStatus,
      last_error: nextStatus === 'bounced' || nextStatus === 'failed' ? String(body.reason || `Provider reported ${nextStatus}`).slice(0, 240) : null
    });
    q = emailEventId ? q.eq('id', emailEventId) : q.eq('provider_message_id', providerMessageId);
    const { data: updated, error: updErr } = await q.select('id, status').maybeSingle();
    if (updErr || !updated) {
      return json({ ok: false, error: 'Matching email event not found.' }, 404);
    }
    await adminClient.from('audit_log').insert({
      actor: actorId,
      action: `email.status_${nextStatus}`,
      entity: 'email_events',
      entity_id: updated.id,
      meta: { status: nextStatus }
    });
    return json({ ok: true, emailEventId: updated.id, status: updated.status });
  }

  return json({ error: `Unsupported admin booking action: ${action}` }, 400);
}
