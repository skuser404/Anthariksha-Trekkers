/**
 * Post-login / post-reset return paths come from the address bar (`?next=`) or router
 * state, so they are attacker-controlled. Only same-site paths are allowed back out.
 *
 * Rejected (the fallback is returned instead):
 *  - anything not starting with a single "/"           ("https://x", "x", "")
 *  - protocol-relative paths                          ("//evil.example")
 *  - backslashes anywhere                             ("/\\evil.example": browsers read "\" as "/")
 *  - control characters, including tab / CR / LF      ("/\t/evil.example": browsers strip them, giving "//")
 *  - anything that resolves to another origin, and paths longer than 2048 characters
 *
 * Pure function (no DOM access), so it can be unit-tested in Node.
 */
const PROBE_ORIGIN = 'https://same-site.invalid';

export function safeInternalPath(raw, fallback = '/') {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048) return fallback;
  if (raw[0] !== '/' || raw.startsWith('//')) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, PROBE_ORIGIN);
    if (url.origin !== PROBE_ORIGIN) return fallback;
    const path = url.pathname + url.search + url.hash;
    return path.startsWith('//') ? fallback : path;
  } catch {
    return fallback;
  }
}
