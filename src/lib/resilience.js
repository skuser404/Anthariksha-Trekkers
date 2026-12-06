/**
 * Shared Failure-Resilience, Safe Error Sanitization & Bounded Retry Utilities.
 * Never exposes raw Postgres/SQL stack traces, table names, or tokens to end users.
 */

const SQL_OR_INTERNAL_LEAK_RE = /sqlstate|pg_catalog|relation\s+"|constraint\s+"|column\s+"|schema\s+cache|permission\s+denied\s+for\s+table|traceback|stack\s+trace|postgresql|syntax\s+error\s+at/i;

export function makeCorrelationId(prefix = 'ath') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function sanitizeUserErrorMessage(
  err,
  fallback = 'Service temporarily unavailable. Please try again in a moment.',
  corrId = null
) {
  const raw = String(err?.message || err || '').trim();
  const refSuffix = corrId ? ` (Ref: ${corrId})` : '';
  if (!raw || SQL_OR_INTERNAL_LEAK_RE.test(raw)) {
    return `${fallback}${refSuffix}`;
  }
  if (/network|failed to fetch|timeout|aborted|offline/i.test(raw)) {
    return `Connection interrupted while contacting our servers. Please retry.${refSuffix}`;
  }
  if (/rate limit|too many requests|429/i.test(raw)) {
    return `Too many requests in a short window. Please wait a moment and try again.${refSuffix}`;
  }
  if (/jwt|expired|session.*expired|invalid session/i.test(raw)) {
    return `Your session expired. Please sign in again.${refSuffix}`;
  }
  return raw.slice(0, 220);
}

export async function withBoundedRetry(fn, { maxAttempts = 3, baseDelayMs = 200, shouldRetry } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      const retryable = typeof shouldRetry === 'function'
        ? shouldRetry(err)
        : /network|failed to fetch|timeout|502|503|504/i.test(String(err?.message || err || ''));
      if (!retryable || attempt >= maxAttempts) break;
      await new Promise((r) => setTimeout(r, baseDelayMs * (2 ** (attempt - 1))));
    }
  }
  throw lastErr;
}
