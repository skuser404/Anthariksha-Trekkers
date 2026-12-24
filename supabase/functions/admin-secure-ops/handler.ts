/**
 * Core HTTP handler for Supabase Edge Function `admin-secure-ops`.
 * Extracted cleanly so both Deno runtime (`index.ts`) and local Node tests execute
 * the exact same request parsing, validation, authorization, SMTP guardrails, and backup logic.
 */
import { authorizeEdgeAdminAction, decodeJwtPayload } from './authz.ts';
import { IAM_ACTIONS, handleIamAction } from './iam.ts';
import {
  CUSTOMER_BOOKING_ACTIONS,
  ADMIN_BOOKING_ACTIONS,
  handleCustomerBookingAction,
  handleAdminBookingAction
} from './bookingOps.ts';
import {
  ADMIN_OPS_ACTIONS,
  LEAD_OPS_ACTIONS,
  handleAdminOpsAction,
  handleLeadOpsAction
} from './operationsOps.ts';

export const CORS = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin'
};

export const JSON_HEADERS = { 'Content-Type': 'application/json' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IPV4_LITERAL_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const HEADER_INJECTION_RE = /[\r\n\0]/;
const ALLOWED_SMTP_PORTS = new Set([25, 465, 587, 2525]);
const PAGE_SIZE = 1000;
const MAX_TABLE_ROWS = 50000;

export const ANTHARIKSHA_BACKUP_TABLES = [
  'treks',
  'batches',
  'trek_pricing',
  'trek_images',
  'trek_itinerary_days',
  'destinations',
  'homepage_sections',
  'promotional_banners',
  'faqs',
  'testimonials',
  'site_settings',
  'site_themes',
  'visual_pages',
  'homepage_settings',
  'announcements',
  'gallery_images',
  'nearby_places',
  'social_links',
  'terms_documents',
  'trek_guidelines',
  'trip_categories',
  'coupons',
  'profiles',
  'bookings',
  'coupon_redemptions',
  'planning_requests',
  'contact_messages'
];

export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

export function maskEmail(email) {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

export function hasCrLfOrNull(value) {
  return HEADER_INJECTION_RE.test(String(value || ''));
}

export function validateTrustedSmtpConfig({ smtpRow, smtpSecret, approvedHostsRaw, enforceAllowlistRaw }) {
  if (!smtpRow || typeof smtpRow !== 'object') {
    return { ok: false, error: 'SMTP configuration missing in email_settings.' };
  }

  const providerType = String(smtpRow.provider_type || 'custom_smtp').trim();
  const smtpHost = String(smtpRow.smtp_host || '').trim().toLowerCase();
  const smtpPort = Number(smtpRow.smtp_port ?? 587);
  const encryption = String(smtpRow.encryption || 'starttls').trim().toLowerCase();
  const senderName = String(smtpRow.sender_name || 'Anthariksha Trekkers').trim();
  const senderEmail = String(smtpRow.sender_email || '').trim().toLowerCase();
  const smtpUsername = String(smtpRow.smtp_username || '').trim();

  if (!smtpSecret) {
    return { ok: false, error: 'Server SMTP secret is not configured.' };
  }
  if (!EMAIL_RE.test(senderEmail) || hasCrLfOrNull(senderEmail)) {
    return { ok: false, error: 'Configured sender email is invalid.' };
  }
  if (hasCrLfOrNull(senderName)) {
    return { ok: false, error: 'Configured sender display name contains prohibited control characters.' };
  }

  if (providerType !== 'resend') {
    if (!smtpHost) {
      return { ok: false, error: 'Configured SMTP host is missing.' };
    }
    if (
      smtpHost === 'localhost' ||
      smtpHost.endsWith('.local') ||
      smtpHost.endsWith('.internal') ||
      smtpHost.endsWith('.localhost') ||
      smtpHost === 'metadata.google.internal' ||
      IPV4_LITERAL_RE.test(smtpHost) ||
      smtpHost.includes(':') ||
      !smtpHost.includes('.') ||
      !/^[a-z0-9.-]+$/.test(smtpHost)
    ) {
      return { ok: false, error: 'Configured SMTP host failed network safety validation.' };
    }
    if (!ALLOWED_SMTP_PORTS.has(smtpPort)) {
      return { ok: false, error: 'Configured SMTP port is not permitted.' };
    }
    if (encryption !== 'tls' && encryption !== 'starttls') {
      return { ok: false, error: 'Unencrypted SMTP mode is prohibited.' };
    }
    const approvedHosts = String(approvedHostsRaw || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (approvedHosts.length > 0 && !approvedHosts.includes(smtpHost)) {
      return { ok: false, error: 'Configured SMTP host is not in APPROVED_SMTP_HOSTS allowlist.' };
    }
    const enforceVal = enforceAllowlistRaw !== undefined ? enforceAllowlistRaw : globalThis?.Deno?.env?.get?.('ENFORCE_SMTP_ALLOWLIST');
    const runtimeEnv = String(
      globalThis?.Deno?.env?.get?.('ENVIRONMENT') ||
      globalThis?.Deno?.env?.get?.('APP_ENV') ||
      ''
    ).toLowerCase();
    const allowlistRequired =
      String(enforceVal || '').toLowerCase() === 'true' ||
      (enforceVal === undefined && runtimeEnv === 'production');
    if (approvedHosts.length === 0 && allowlistRequired) {
      return { ok: false, error: 'APPROVED_SMTP_HOSTS allowlist is required when ENFORCE_SMTP_ALLOWLIST=true or in production.' };
    }
  }

  return {
    ok: true,
    config: { providerType, smtpHost, smtpPort, encryption, senderName, senderEmail, smtpUsername }
  };
}

/**
 * Best-effort security notification through the trusted server SMTP routing
 * (email_settings row + SMTP_SECRET). Never throws; never logs content.
 */
export async function sendSecurityNotification({ deps, adminClient, to, subject, text }) {
  try {
    const recipient = String(to || '').trim().toLowerCase();
    if (!EMAIL_RE.test(recipient) || hasCrLfOrNull(recipient) || hasCrLfOrNull(subject)) return { sent: false, reason: 'invalid_recipient' };
    const { data: smtpRow, error } = await adminClient.from('email_settings').select('*').eq('id', 1).maybeSingle();
    if (error || !smtpRow) return { sent: false, reason: 'smtp_not_configured' };
    const smtpSecret = deps.getEnv('SMTP_SECRET') || '';
    const validated = validateTrustedSmtpConfig({ smtpRow, smtpSecret, approvedHostsRaw: deps.getEnv('APPROVED_SMTP_HOSTS'), enforceAllowlistRaw: deps.getEnv('ENFORCE_SMTP_ALLOWLIST') });
    if (!validated.ok) return { sent: false, reason: 'smtp_invalid' };
    const cfg = validated.config;
    const from = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
    const body = `${text}

Time: ${new Date().toISOString()}
— Anthariksha Trekkers security`;
    if (cfg.providerType === 'resend') {
      await deps.sendViaResend({ apiKey: smtpSecret, from, to: recipient, subject, text: body });
    } else {
      await deps.sendViaSmtp({ host: cfg.smtpHost, port: cfg.smtpPort, encryption: cfg.encryption, username: cfg.smtpUsername,
        password: smtpSecret, from, to: recipient, subject, text: body });
    }
    await adminClient.from('email_delivery_logs').insert({
      template_key: 'security_notification', recipient_masked: maskEmail(recipient), category: 'transactional', status: 'sent'
    });
    return { sent: true };
  } catch {
    return { sent: false, reason: 'send_failed' };
  }
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

const BACKUP_AAD = new TextEncoder().encode('anthariksha-backup-v2');

function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function encryptAes256Gcm(plaintext, rawSecret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(rawSecret),
    { name: 'HKDF' },
    false,
    ['deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: BACKUP_AAD },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: BACKUP_AAD }, key, plaintext)
  );
  return {
    version: 2,
    kdf: 'HKDF-SHA256',
    saltHex: bytesToHex(salt),
    ivHex: bytesToHex(iv),
    ciphertextBase64: toBase64(encrypted)
  };
}

function normalizeOrigin(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw || raw === '*') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    if (parsed.pathname && parsed.pathname !== '/') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function parseAllowedOrigins(allowedRaw) {
  const entries = String(allowedRaw || '')
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter(Boolean);
  return new Set(entries);
}

/**
 * Fail-closed CORS allowlist validation:
 * - Wildcard '*' is never emitted (even when ALLOWED_ORIGINS is unset or contains '*').
 * - Browser requests carrying an Origin header are accepted only when the normalized
 *   Origin exactly matches an entry in ALLOWED_ORIGINS.
 * - Unapproved origins (or browser requests when ALLOWED_ORIGINS is unset) omit
 *   Access-Control-Allow-Origin and are rejected with HTTP 403 by the handler.
 * - Missing Origin (non-browser / server-to-server requests) proceeds to bearer-token
 *   authentication without emitting Access-Control-Allow-Origin.
 * - Authentication is bearer-token based (no cookies), so Access-Control-Allow-Credentials
 *   is intentionally omitted.
 */
export function corsHeadersFor(origin, allowedRaw) {
  const base = { ...CORS };
  if (!origin) return base;
  const normalizedOrigin = normalizeOrigin(origin);
  if (!normalizedOrigin) return base;
  const allowed = parseAllowedOrigins(allowedRaw);
  if (allowed.has(normalizedOrigin)) {
    return { ...base, 'Access-Control-Allow-Origin': normalizedOrigin };
  }
  return base;
}

export async function handleAdminSecureOpsRequest(req, deps) {
  const allowedRaw = deps.getEnv('ALLOWED_ORIGINS');
  const origin = req.headers.get('Origin');
  const cors = corsHeadersFor(origin, allowedRaw);
  if (origin && !cors['Access-Control-Allow-Origin']) {
    return new Response(JSON.stringify({ error: 'Origin not allowed.' }), {
      status: 403,
      headers: { ...cors, 'Content-Type': 'application/json' }
    });
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const rawCorr = String(req.headers.get('X-Correlation-ID') || '').trim();
  const corrId = /^[A-Za-z0-9._-]{1,64}$/.test(rawCorr)
    ? rawCorr
    : (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `corr-${Date.now()}`);
  const contentLen = Number(req.headers.get('Content-Length') || 0);
  if (Number.isFinite(contentLen) && contentLen > 4_000_000) {
    return new Response(JSON.stringify({ error: 'Payload too large.', correlationId: corrId }), {
      status: 413,
      headers: { ...cors, 'Content-Type': 'application/json', 'X-Correlation-ID': corrId }
    });
  }
  const res = await handleCore(req, deps, corrId);
  const headers = new Headers(res.headers);
  headers.delete('Access-Control-Allow-Origin');
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  headers.set('X-Correlation-ID', corrId);
  return new Response(res.body, { status: res.status, headers });
}

async function handleCore(req, deps, corrId = '') {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed: POST required.' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    let body;
    try {
      const rawText = await req.text();
      if (new TextEncoder().encode(rawText).byteLength > 4_000_000) {
        return jsonResponse({ error: 'Payload too large.' }, 413);
      }
      body = JSON.parse(rawText);
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'JSON object request body required.' }, 400);
    }

    const supabaseUrl = deps.getEnv('SUPABASE_URL') ?? '';
    const anonKey = deps.getEnv('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = deps.getEnv('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const accessToken = authHeader.slice('Bearer '.length).trim();
    if (!accessToken) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const userClient = deps.createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    // A server-side client has no stored session: the token MUST be passed
    // explicitly, otherwise auth-js reports "session missing" (or, for AAL,
    // never sees the aal2 claim). getUser(token) verifies it with Auth.
    const { data: userData, error: userErr } = await userClient.auth.getUser(accessToken);
    if (userErr || !userData?.user?.id) {
      return jsonResponse({ error: 'Invalid session' }, 401);
    }

    const actorId = userData.user.id;
    // Safe to decode now: the token was verified by getUser(token) above.
    const claims = decodeJwtPayload(accessToken) || {};
    if (claims.sub && claims.sub !== actorId) {
      return jsonResponse({ error: 'Invalid session' }, 401);
    }
    const currentSessionId = typeof claims.session_id === 'string' ? claims.session_id : null;
    const adminClient = deps.createClient(supabaseUrl, serviceKey);
    const privilegedSessionId = String(body.privileged_session_id || '').trim();
    const action = String(body.action || '');

    // Admin IAM actions: the database RPCs (called with the caller's JWT) are the
    // authority; this function only performs the service-role Auth operations.
    if (IAM_ACTIONS.has(action)) {
      if (!deps.checkRateLimit(actorId)) {
        return jsonResponse({ error: 'Rate limit exceeded (max 10 requests/minute).' }, 429);
      }
      return handleIamAction({
        action,
        body,
        actorId,
        actorEmail: userData.user.email || null,
        userClient,
        adminClient,
        deps,
        json: jsonResponse,
        notify: (to, subject, text) => sendSecurityNotification({ deps, adminClient, to, subject, text })
      });
    }

    // Authenticated customer lifecycle actions (sign-in profile bootstrap + email, enquiry ack, cancellation notice)
    if (CUSTOMER_BOOKING_ACTIONS.has(action)) {
      if (!deps.checkRateLimit(actorId)) {
        return jsonResponse({ error: 'Rate limit exceeded (max 10 requests/minute).' }, 429);
      }
      return handleCustomerBookingAction({
        action,
        body,
        actorId,
        actorUser: userData.user,
        adminClient,
        deps,
        validateTrustedSmtpConfig,
        json: jsonResponse
      });
    }

    // Authenticated Trek Lead operations (e.g. admin-only collection submission alerts)
    if (LEAD_OPS_ACTIONS.has(action)) {
      if (!deps.checkRateLimit(actorId)) {
        return jsonResponse({ error: 'Rate limit exceeded (max 10 requests/minute).' }, 429);
      }
      return handleLeadOpsAction({
        action,
        body,
        actorId,
        adminClient,
        deps,
        validateTrustedSmtpConfig,
        json: jsonResponse
      });
    }

    const [
      { data: profile, error: profileErr },
      { data: assignment, error: assignmentErr },
      { data: privSession, error: privSessionErr }
    ] = await Promise.all([
      adminClient.from('profiles').select('role, account_status').eq('id', actorId).maybeSingle(),
      adminClient
        .from('admin_role_assignments')
        .select('role_key, is_active, require_mfa')
        .eq('user_id', actorId)
        .maybeSingle(),
      privilegedSessionId
        ? adminClient
            .from('privileged_sessions')
            .select('id, user_id, aal_level, expires_at, revoked_at, auth_session_id')
            .eq('id', privilegedSessionId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null })
    ]);

    // AAL comes from the verified token's `aal` claim; verified factors from the
    // verified user record. Unknown → treated as aal1 / factor present (fail closed).
    const { data: aalData } = await userClient.auth.mfa
      .getAuthenticatorAssuranceLevel(accessToken)
      .catch(() => ({ data: null }));
    const factors = Array.isArray(userData.user.factors) ? userData.user.factors : null;
    const hasVerifiedMfa = factors ? factors.some((f) => f.status === 'verified') : true;
    const currentAal = aalData?.currentLevel || claims.aal || 'aal1';

    const authDecision = authorizeEdgeAdminAction({
      actorId,
      profile,
      profileError: profileErr,
      assignment,
      assignmentError: assignmentErr,
      hasVerifiedMfa,
      currentAal,
      currentSessionId,
      action,
      privilegedSessionId,
      privilegedSession: privSession,
      privilegedSessionError: privSessionErr,
      nowMs: deps.nowMs ? deps.nowMs() : Date.now()
    });

    if (!authDecision.allowed) {
      return jsonResponse({ error: authDecision.error }, authDecision.status);
    }

    // Server-enforced admin session (idle / max lifetime / revocation, step 15).
    const { data: sessionValid, error: sessionErr } = await userClient.rpc('admin_session_valid');
    if (sessionErr || sessionValid !== true) {
      return jsonResponse({ error: 'Admin session expired or revoked. Sign in again.' }, 401);
    }

    if (!deps.checkRateLimit(actorId)) {
      return jsonResponse({ error: 'Rate limit exceeded (max 10 requests/minute).' }, 429);
    }

    if (action === 'health') {
      return jsonResponse({
        ok: true,
        runtime: 'supabase-edge-deno',
        actor: actorId,
        aal: currentAal,
        smtpSecretPresent: Boolean(deps.getEnv('SMTP_SECRET')),
        backupKeyPresent: Boolean(deps.getEnv('BACKUP_ENCRYPTION_KEY'))
      });
    }

    if (ADMIN_BOOKING_ACTIONS.has(action)) {
      return handleAdminBookingAction({
        action,
        body,
        actorId,
        adminClient,
        deps,
        validateTrustedSmtpConfig,
        json: jsonResponse
      });
    }

    if (ADMIN_OPS_ACTIONS.has(action)) {
      return handleAdminOpsAction({
        action,
        body,
        actorId,
        adminClient,
        userClient,
        deps,
        validateTrustedSmtpConfig,
        json: jsonResponse
      });
    }

    if (action === 'test_smtp' || action === 'send_test_email') {
      // Never accept SMTP host, port, provider, username, or encryption from client request body
      const untrustedKeys = ['smtp_host', 'smtp_port', 'provider_type', 'encryption', 'smtp_username', 'sender_email', 'sender_name'];
      const suppliedOverrides = untrustedKeys.filter((k) => body[k] !== undefined);
      if (suppliedOverrides.length > 0) {
        return jsonResponse(
          {
            ok: false,
            error: `Client-supplied SMTP routing overrides (${suppliedOverrides.join(', ')}) are prohibited. Save trusted settings in DB first.`
          },
          400
        );
      }

      const { data: smtpRow, error: smtpErr } = await adminClient.from('email_settings').select('*').eq('id', 1).maybeSingle();
      if (smtpErr) {
        return jsonResponse({ ok: false, error: 'Could not load server email configuration.' }, 500);
      }

      const smtpSecret = deps.getEnv('SMTP_SECRET') || '';
      const validated = validateTrustedSmtpConfig({
        smtpRow,
        smtpSecret,
        approvedHostsRaw: deps.getEnv('APPROVED_SMTP_HOSTS')
      });

      if (action === 'test_smtp') {
        const { error: updErr } = await adminClient
          .from('email_settings')
          .update({
            last_test_status: validated.ok ? 'server_secret_present' : 'secret_or_routing_invalid',
            last_tested_at: new Date().toISOString(),
            has_credential_configured: Boolean(smtpSecret)
          })
          .eq('id', 1);

        if (updErr) {
          return jsonResponse({ ok: false, error: 'Failed to update SMTP test status.' }, 500);
        }

        return jsonResponse({
          ok: validated.ok,
          message: validated.ok
            ? `Trusted DB routing (${validated.config.providerType}) & Edge SMTP_SECRET verified.`
            : validated.error
        });
      }

      // action === 'send_test_email'
      const rawRecipient = String(body.recipient_email || '');
      const recipientEmail = rawRecipient.trim().toLowerCase();
      const category = body.category === 'marketing' ? 'marketing' : 'transactional';
      const templateKey = String(body.template_key || 'admin_smtp_test').slice(0, 80);

      if (hasCrLfOrNull(rawRecipient) || !EMAIL_RE.test(recipientEmail)) {
        return jsonResponse({ ok: false, error: 'Valid recipient_email is required.' }, 400);
      }

      const rawSubject = String(body.subject || 'Anthariksha Trekkers — SMTP Delivery Verification');
      if (hasCrLfOrNull(rawSubject) || hasCrLfOrNull(templateKey)) {
        return jsonResponse({ ok: false, error: 'Prohibited CR/LF control characters in email headers.' }, 400);
      }

      if (!validated.ok) {
        await adminClient.from('email_delivery_logs').insert({
          template_key: templateKey,
          recipient_masked: maskEmail(recipientEmail),
          category,
          status: 'rejected_missing_config',
          error_message: 'SMTP config or server secret validation failed.'
        });
        return jsonResponse({ ok: false, error: validated.error }, 400);
      }

      const cfg = validated.config;

      if (category === 'marketing') {
        const { data: suppressed, error: supErr } = await adminClient
          .from('marketing_suppression_list')
          .select('email')
          .eq('email', recipientEmail)
          .maybeSingle();
        if (supErr) {
          return jsonResponse({ ok: false, error: 'Failed to verify marketing suppression status.' }, 500);
        }
        if (suppressed) {
          await adminClient.from('email_delivery_logs').insert({
            template_key: templateKey,
            recipient_masked: maskEmail(recipientEmail),
            category,
            status: 'suppressed',
            error_message: 'Recipient exists on marketing_suppression_list.'
          });
          return jsonResponse({ ok: false, error: 'Recipient is suppressed from marketing email.' }, 409);
        }

        const { data: targetProfile, error: tpErr } = await adminClient
          .from('profiles')
          .select('id')
          .eq('email', recipientEmail)
          .maybeSingle();
        if (tpErr) {
          return jsonResponse({ ok: false, error: 'Failed to verify marketing consent profile.' }, 500);
        }

        const { data: pref, error: prefErr } = targetProfile?.id
          ? await adminClient
              .from('user_marketing_preferences')
              .select('promotional_emails, trekking_offers, travel_updates, newsletters, unsubscribed')
              .eq('user_id', targetProfile.id)
              .maybeSingle()
          : { data: null, error: null };
        if (prefErr) {
          return jsonResponse({ ok: false, error: 'Failed to verify marketing consent preferences.' }, 500);
        }

        const hasOptIn = Boolean(
          pref &&
            !pref.unsubscribed &&
            (pref.promotional_emails || pref.trekking_offers || pref.travel_updates || pref.newsletters)
        );
        if (!hasOptIn) {
          await adminClient.from('email_delivery_logs').insert({
            template_key: templateKey,
            recipient_masked: maskEmail(recipientEmail),
            category,
            status: 'rejected_no_consent',
            error_message: 'No active marketing opt-in consent record for recipient.'
          });
          return jsonResponse({ ok: false, error: 'Marketing email blocked: recipient has not opted in.' }, 403);
        }
      }

      const fromHeader = cfg.senderName ? `${cfg.senderName} <${cfg.senderEmail}>` : cfg.senderEmail;
      const text = String(
        body.text ||
          `Hello,\n\nThis transactional verification email was dispatched server-side from Anthariksha Trekkers via ${cfg.providerType}.\nTimestamp: ${new Date().toISOString()}\n`
      );

      try {
        const dispatch =
          cfg.providerType === 'resend'
            ? await deps.sendViaResend({ apiKey: smtpSecret, from: fromHeader, to: recipientEmail, subject: rawSubject, text })
            : await deps.sendViaSmtp({
                host: cfg.smtpHost,
                port: cfg.smtpPort,
                encryption: cfg.encryption,
                username: cfg.smtpUsername,
                password: smtpSecret,
                from: fromHeader,
                to: recipientEmail,
                subject: rawSubject,
                text
              });

        const { error: logErr } = await adminClient.from('email_delivery_logs').insert({
          template_key: templateKey,
          recipient_masked: maskEmail(recipientEmail),
          category,
          provider_message_id: dispatch.providerMessageId,
          status: 'sent'
        });
        const { error: settingsUpdErr } = await adminClient
          .from('email_settings')
          .update({
            last_test_status: 'live_test_sent',
            last_tested_at: new Date().toISOString(),
            has_credential_configured: true
          })
          .eq('id', 1);

        if (logErr || settingsUpdErr) {
          return jsonResponse({ ok: false, error: 'Mail sent, but failed to persist delivery audit log.' }, 500);
        }

        return jsonResponse({
          ok: true,
          providerType: cfg.providerType,
          providerMessageId: dispatch.providerMessageId,
          message: `Live test email dispatched via ${cfg.providerType} to ${maskEmail(recipientEmail)}.`
        });
      } catch {
        // Never leak raw SMTP transport host/username/credentials on provider errors
        await adminClient.from('email_delivery_logs').insert({
          template_key: templateKey,
          recipient_masked: maskEmail(recipientEmail),
          category,
          status: 'failed',
          error_message: 'Provider transport rejected dispatch (details redacted from browser).'
        });
        return jsonResponse({ ok: false, error: 'Mail dispatch rejected by configured provider.' }, 502);
      }
    }

    if (action === 'generate_encrypted_backup_manifest') {
      const backupSecret = deps.getEnv('BACKUP_ENCRYPTION_KEY') || '';
      if (!backupSecret || backupSecret.length < 16) {
        return jsonResponse(
          {
            ok: false,
            incomplete: true,
            error: 'Configure BACKUP_ENCRYPTION_KEY (min 16 chars) in Edge Function secrets before encrypted exports.'
          },
          400
        );
      }

      const bundle = {};
      const rowCounts = {};
      for (const table of ANTHARIKSHA_BACKUP_TABLES) {
        const collected = [];
        let offset = 0;
        while (true) {
          const query = adminClient.from(table).select('*').range(offset, offset + PAGE_SIZE - 1);
          const { data: pageRows, error: pageErr } = await query;
          if (pageErr) {
            return jsonResponse(
              {
                ok: false,
                incomplete: true,
                failedTable: table,
                error: `Backup aborted: export failed while reading table "${table}".`
              },
              502
            );
          }
          const chunk = Array.isArray(pageRows) ? pageRows : [];
          collected.push(...chunk);
          if (collected.length > MAX_TABLE_ROWS) {
            return jsonResponse(
              {
                ok: false,
                incomplete: true,
                truncatedTable: table,
                error: `Backup aborted: table "${table}" exceeded ${MAX_TABLE_ROWS} row single-archive limit (use pg_dump).`
              },
              500
            );
          }
          if (chunk.length < PAGE_SIZE) break;
          offset += PAGE_SIZE;
        }
        bundle[table] = collected;
        rowCounts[table] = collected.length;
      }

      const plaintextStr = JSON.stringify({
        exportedAt: new Date().toISOString(),
        scope: 'anthariksha_tables_only',
        restorable_verified: false,
        rowCounts,
        data: bundle
      });
      const plaintextBytes = new TextEncoder().encode(plaintextStr);
      const sha256Checksum = await sha256Hex(plaintextBytes);
      const encrypted = await encryptAes256Gcm(plaintextBytes, backupSecret);

      const { error: brErr } = await adminClient.from('backup_records').insert({
        export_format: 'json_aes256_gcm',
        scope: 'anthariksha_tables',
        row_counts: rowCounts,
        sha256_checksum: sha256Checksum,
        size_bytes: plaintextBytes.byteLength,
        created_by: actorId
      });
      if (brErr) {
        return jsonResponse(
          { ok: false, incomplete: true, error: 'Backup aborted: failed to record manifest in backup_records.' },
          500
        );
      }

      const { error: auditErr } = await adminClient.from('audit_log').insert({
        actor: actorId,
        action: 'backup.encrypted_manifest_generated',
        entity: 'backup_records',
        meta: { sha256Checksum, tableCount: ANTHARIKSHA_BACKUP_TABLES.length, restorable_verified: false }
      });
      if (auditErr) {
        return jsonResponse(
          { ok: false, incomplete: true, error: 'Backup aborted: failed to write immutable audit_log entry.' },
          500
        );
      }

      return jsonResponse({
        ok: true,
        incomplete: false,
        algorithm: 'AES-256-GCM',
        kdf: encrypted.kdf,
        encryptionVersion: encrypted.version,
        saltHex: encrypted.saltHex,
        scope: 'anthariksha_tables',
        restorable_verified: false,
        sha256Checksum,
        ivHex: encrypted.ivHex,
        sizeBytes: plaintextBytes.byteLength,
        rowCounts,
        encryptedPayloadBase64: encrypted.ciphertextBase64
      });
    }

    return jsonResponse({ error: `Unsupported action: ${action}` }, 400);
  } catch {
    return jsonResponse({ error: 'Internal server error inside admin-secure-ops.', correlationId: corrId || undefined }, 500);
  }
}
