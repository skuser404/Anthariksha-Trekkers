/**
 * Controlled Notification Automation Foundation (Mock / Local Adapter Only).
 *
 * Covers all 8 lifecycle triggers with explicit idempotency keys, bounded
 * exponential retry planning, consent & suppression gates, role-based recipient
 * checks, safe template rendering, and audit-ready payloads.
 *
 * SAFETY RULE: Zero real emails, SMS, or WhatsApp messages are dispatched here.
 */

export const NOTIFICATION_TRIGGERS = Object.freeze({
  booking_confirmation: {
    templateKey: 'booking_confirmation',
    recipientRoles: ['customer'],
    transactional: true,
    channels: ['in_app', 'email'],
  },
  payment_reminder: {
    templateKey: 'payment_reminder',
    recipientRoles: ['customer'],
    transactional: true,
    channels: ['in_app', 'email', 'whatsapp'],
  },
  document_reminder: {
    templateKey: 'document_reminder',
    recipientRoles: ['customer'],
    transactional: true,
    channels: ['in_app', 'email', 'whatsapp'],
  },
  departure_reminder: {
    templateKey: 'departure_reminder',
    recipientRoles: ['customer', 'trek_lead'],
    transactional: true,
    channels: ['in_app', 'email', 'whatsapp'],
  },
  cancellation: {
    templateKey: 'cancellation_status',
    recipientRoles: ['customer', 'operations'],
    transactional: true,
    channels: ['in_app', 'email'],
  },
  refund_status: {
    templateKey: 'refund_status',
    recipientRoles: ['customer', 'finance'],
    transactional: true,
    channels: ['in_app', 'email'],
  },
  internal_ops_alert: {
    templateKey: 'internal_ops_alert',
    recipientRoles: ['admin', 'operations', 'finance', 'trek_lead'],
    transactional: true,
    channels: ['in_app', 'email'],
  },
  post_trek_feedback: {
    templateKey: 'post_trek_thankyou',
    recipientRoles: ['customer'],
    transactional: false,
    channels: ['email', 'in_app'],
  },
});

const TEMPLATE_SAFE_KEY_RE = /^[a-zA-Z0-9_]{1,40}$/;

/** Builds a deterministic idempotency key preventing duplicate notification dispatches. */
export function buildNotificationIdempotencyKey({ eventType, entityId, channel, bucket = 'once' }) {
  const cleanType = String(eventType || '').trim().toLowerCase();
  const cleanEntity = String(entityId || '').trim().slice(0, 64);
  const cleanChannel = String(channel || 'in_app').trim().toLowerCase();
  const cleanBucket = String(bucket || 'once').trim().slice(0, 32);
  return `ntf:${cleanType}:${cleanChannel}:${cleanEntity}:${cleanBucket}`;
}

/** Escapes template placeholder values to avoid HTML/header injection. */
export function renderSafeTemplateText(template, vars = {}) {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    if (!TEMPLATE_SAFE_KEY_RE.test(key)) return '';
    return String(vars?.[key] ?? '').replace(/[\r\n\0<>]/g, ' ').trim().slice(0, 200);
  });
}

/** Bounded exponential retry delay (returns null once maxAttempts exhausted). */
export function computeNextRetryDelayMs({ attempts = 0, maxAttempts = 3, baseDelayMs = 30000 }) {
  const nextAttempt = Number(attempts) + 1;
  if (nextAttempt >= Number(maxAttempts)) return null;
  return Math.min(baseDelayMs * (2 ** Math.max(0, Number(attempts))), 60 * 60 * 1000);
}

/**
 * Evaluates whether a notification job is allowed to enqueue & dispatch.
 * Enforces role restriction, channel validity, suppression list, and consent.
 */
export function evaluateNotificationPolicy({
  eventType,
  channel = 'in_app',
  recipientRole = 'customer',
  suppressed = false,
  marketingConsent = false,
  whatsappConsent = false,
}) {
  const def = NOTIFICATION_TRIGGERS[eventType];
  if (!def) return { allowed: false, status: 'cancelled', reason: 'unknown_event_type' };
  if (!def.recipientRoles.includes(recipientRole)) {
    return { allowed: false, status: 'cancelled', reason: 'recipient_role_not_permitted' };
  }
  if (!def.channels.includes(channel)) {
    return { allowed: false, status: 'cancelled', reason: 'channel_not_supported_for_event' };
  }
  if (suppressed && channel === 'email' && !def.transactional) {
    return { allowed: false, status: 'suppressed', reason: 'recipient_suppressed' };
  }
  if (suppressed && channel === 'email' && eventType === 'post_trek_feedback') {
    return { allowed: false, status: 'suppressed', reason: 'recipient_suppressed' };
  }
  if (!def.transactional && channel !== 'in_app' && !marketingConsent) {
    return { allowed: false, status: 'suppressed', reason: 'marketing_consent_required' };
  }
  if (channel === 'whatsapp' && recipientRole === 'customer' && !whatsappConsent) {
    return { allowed: false, status: 'suppressed', reason: 'whatsapp_consent_required' };
  }
  return { allowed: true, status: 'queued', templateKey: def.templateKey };
}

/**
 * Mock / local test adapter with idempotency tracking & retry simulation.
 * Never touches network, SMTP, Resend, SMS, or WhatsApp APIs.
 */
export function createMockNotificationDispatcher({ failFirstNAttempts = 0 } = {}) {
  const seenKeys = new Map();
  const audit = [];
  let failureBudget = failFirstNAttempts;

  return {
    seenKeys,
    audit,
    dispatch(job) {
      const policy = evaluateNotificationPolicy(job);
      if (!policy.allowed) {
        const entry = { idempotencyKey: job.idempotencyKey, status: policy.status, reason: policy.reason, mode: 'mock' };
        audit.push(entry);
        return entry;
      }
      const key = job.idempotencyKey || buildNotificationIdempotencyKey(job);
      const prev = seenKeys.get(key);
      if (prev?.status === 'sent') {
        const dup = { idempotencyKey: key, status: 'deduped', attempts: prev.attempts, mode: 'mock' };
        audit.push(dup);
        return dup;
      }
      const attempts = (prev?.attempts || 0) + 1;
      const maxAttempts = job.maxAttempts || 3;
      if (failureBudget > 0) {
        failureBudget -= 1;
        const retryInMs = computeNextRetryDelayMs({ attempts: attempts - 1, maxAttempts });
        const failRec = { idempotencyKey: key, status: 'failed', attempts, retryInMs, mode: 'mock', error: 'simulated_provider_error' };
        seenKeys.set(key, failRec);
        audit.push(failRec);
        return failRec;
      }
      const okRec = { idempotencyKey: key, status: 'sent', attempts, templateKey: policy.templateKey, mode: 'mock' };
      seenKeys.set(key, okRec);
      audit.push(okRec);
      return okRec;
    },
  };
}
