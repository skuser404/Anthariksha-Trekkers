# 05 — Cybersecurity Audit (OWASP ASVS & Top 10)

**Date:** 2026-12-22 · **Standards:** OWASP ASVS v4/v5 concepts & OWASP Top 10 (2021) / API Security Top 10 (2023).
**Disclaimer:** A clean secret scan or automated test suite does **not** prove the application is invulnerable. Client-side controls do **not** provide network-layer DDoS protection.

## 1. Threat Model Summary (Key Trust Boundaries)

| Actor / Boundary | Primary Threats | Controls Present | Residual Gaps |
| --- | --- | --- | --- |
| **Anonymous Visitor → Public SPA / RPCs** | Spam/bot flooding, XSS, open redirect, review abuse, enumeration | Fixed auth errors, `safeRedirect.js`, CSP, HSTS, `sanitizeUserErrorMessage()`, honeypot | No IP/WAF rate limit; `react-router` ReDoS CVE; CSP `unsafe-inline` |
| **Customer → PostgREST / Storage** | IDOR, reading other bookings/notes, upload spoofing, consent bypass | RLS 100%, `validateImageFile()` magic bytes, `uploadToPath`, `106` owner check | `03_PROD` notes lock pending; `localStorage` shared key |
| **Trek Lead → `/trek-lead` / `ops-evidence`** | Cross-plan evidence read/write, privilege escalation to Admin | `fn_ops_evidence_plan_id` + `fn_lead_can_access_plan`, least-privilege portal, `ops_invite_trek_lead` email check | No MFA gate on Trek Lead; token in URL query string |
| **Admin → `/control-room` / `admin-secure-ops`** | Compromised session, approval bypass, zip-bomb `.xlsx`, preview XSS, SSRF | `auth.getUser()`, AAL2 bound sessions, `iframe sandbox=""`, `inflateRawBytes` streaming cap, `105` lock | Edge deploy pending; `APPROVED_SMTP_HOSTS` opt-in; backup KDF |
| **External Webhooks → Edge Functions** | Forged callbacks, replay, oversized body DoS | Constant-time HMAC-SHA256, UTF-8 byte caps, idempotency | Per-isolate memory rate maps; disabled until approved |

## 2. OWASP Top 10 Status Matrix

| Category | Status | Verified Controls & Fixes | Remaining Open Items |
| --- | --- | --- | --- |
| **A01 Broken Access Control** | **PARTIAL** | `userClient.rpc()`, `ops_invite_trek_lead` email match, `booking_id` ownership, `105`/`106` SQL locks, `102` Storage policies | Deploy Edge + execute `105`/`106` & Prod `01`–`03`; migrate plan token out of query string |
| **A02 Cryptographic Failures** | **PARTIAL** | HSTS preload, constant-time HMAC, SHA-256 hashed QR/lead tokens | Upgrade backup KDF (SHA-256 → HKDF+version); remove URL query plan token |
| **A03 Injection** | **STRONG (Local)** | `0` `eval`/`innerHTML`/`document.write`, `iframe sandbox=""`, `markdown.jsx` `//` block, `&#39;` escaping, CRLF header checks, `safeLeadName`, formula neutralization | CSP `style-src 'unsafe-inline'` review; periodic static audit (`audit_platform_health.mjs`) |
| **A04 Insecure Design / Abuse** | **PARTIAL** | Atomic campaign claim, DB-sourced `is_marketing`, server-derived `customer_signin_notify` key, `useGuardedSubmit` ref lock | DB `consume_rate_limit` + WAF/Turnstile for anonymous endpoints |
| **A05 Security Misconfiguration** | **PARTIAL** | `vercel.json` headers (HSTS, `X-Frame-Options: DENY`, `nosniff`, COOP, CORP, `no-store` admin), `envGuard.mjs`, canonical URLs | Tight `connect-src`, mandatory `APPROVED_SMTP_HOSTS`, Prod schema sync |
| **A06 Vulnerable Components** | **OPEN (HIGH)** | `npm:nodemailer@6.10.1` patched on 6.x | **`vite` Critical (`GHSA-p4f5-76q4-ffq7`)**, **`react-router` High (`GHSA-x8j4-g9rr-8j87`)**, `esbuild` Mod (see Doc 15) |
| **A07 Auth & Session Failures** | **STRONG (Local)** | PKCE, `auth.getUser()` before `config`, `ProfilePage` password policy, `anth-auth-*` cleanup, `USER_UPDATED` fix | `SessionProvider`, separate admin/customer `localStorage` keys, Trek Lead MFA decision |
| **A08 Software/Data Integrity** | **PARTIAL** | `uploadToPath`, magic-byte upload checks, streaming zip-bomb cap, PDF base64 regex, read-only CI scaffold | Activate CI + `@libpg-query/parser` + `deno check` + SRI review |
| **A09 Logging & Monitoring** | **POOR** | Redacted SMTP/`upErr`/`insErr`, `sanitizeUserErrorMessage` on `CertificateVerifyPage`/`UnsubscribePage`, `audit_log` | Zero Sentry/APM/uptime alerts; `rawErrMessageSites` sweep remaining |
| **A10 SSRF** | **PARTIAL** | `validateTrustedSmtpConfig` blocks localhost/IP/`.internal`; opt-in `ENFORCE_SMTP_ALLOWLIST=true` | Populate `APPROVED_SMTP_HOSTS` & enable enforcement; DNS-rebinding defense |

## 3. Secret Exposure Assessment

- **`npm.cmd run scan:secrets`:** Run post-edit — `0` blocking (CRITICAL/HIGH) findings; `1` `INFO` (`supabase_publishable_key`, public anon key by design). Values are never printed.
- **Coverage caveat:** `scan_secrets.mjs` skips files `> 5 MB` and git-ignored paths (`ANTHARIKSHA_PRODUCTION_SQL/`, `docs/security/`).
- **If any secret is ever exposed:** Identify file/commit, do not paste value, assess git-history blast radius, and request owner-executed rotation/revocation.
