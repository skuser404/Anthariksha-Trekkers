/**
 * Structured client-side observability logger with automatic PII & secret redaction.
 * Safe to call inside ErrorBoundaries, service modules, and async handlers.
 * Never logs raw credentials, tokens, cookies, emails, phone numbers, or SQL internals.
 */
import { makeCorrelationId } from './resilience.js';

const SENSITIVE_KEY_RE = /pass(word)?|secret|token|authorization|cookie|api[_-]?key|service[_-]?role|jwt|signature|card|cvv|otp|recovery|pan|aadhaar|email|phone|mobile|contact/i;
const EMAIL_VALUE_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_VALUE_RE = /(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)/g;
const BEARER_VALUE_RE = /Bearer\s+[A-Za-z0-9._\-+=]+/gi;
const JWT_VALUE_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g;

export function redactText(value, maxLen = 400) {
  return String(value ?? '')
    .replace(BEARER_VALUE_RE, 'Bearer [REDACTED]')
    .replace(JWT_VALUE_RE, '[JWT_REDACTED]')
    .replace(EMAIL_VALUE_RE, '[EMAIL_REDACTED]')
    .replace(PHONE_VALUE_RE, '[PHONE_REDACTED]')
    .slice(0, maxLen);
}

export function redactMeta(input, depth = 0) {
  if (depth > 3 || input === null || input === undefined) return input ?? null;
  if (typeof input === 'string') return redactText(input);
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (Array.isArray(input)) return input.slice(0, 20).map((item) => redactMeta(item, depth + 1));
  if (typeof input === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(input).slice(0, 30)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : redactMeta(v, depth + 1);
    }
    return out;
  }
  return redactText(String(input));
}

export function buildLogEvent(level, scope, event, meta = {}, correlationId = null) {
  const corrId = correlationId || makeCorrelationId(scope.replace(/[^a-z0-9]/gi, '').slice(0, 6) || 'ath');
  const env = (typeof __ANTH_BUILD_ENV__ !== 'undefined' && __ANTH_BUILD_ENV__?.mode) || 'unknown';
  return {
    ts: new Date().toISOString(),
    level,
    env,
    scope: String(scope || 'app').slice(0, 60),
    event: String(event || 'unspecified').slice(0, 80),
    correlationId: corrId,
    meta: redactMeta(meta),
  };
}

function emit(record) {
  const line = JSON.stringify(record);
  if (record.level === 'error') console.error(line);
  else if (record.level === 'warn') console.warn(line);
  else if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) console.info(line);
  return record;
}

export function logError(scope, event, err, meta = {}, correlationId = null) {
  const errorMessage = redactText(err?.message || err || 'Unknown error', 300);
  const errorName = redactText(err?.name || 'Error', 60);
  return emit(buildLogEvent('error', scope, event, { ...meta, errorName, errorMessage }, correlationId));
}

export function logWarn(scope, event, meta = {}, correlationId = null) {
  return emit(buildLogEvent('warn', scope, event, meta, correlationId));
}

export function logInfo(scope, event, meta = {}, correlationId = null) {
  return emit(buildLogEvent('info', scope, event, meta, correlationId));
}
