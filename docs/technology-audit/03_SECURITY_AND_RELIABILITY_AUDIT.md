# 03 — Security and Reliability Audit (Anthariksha Trekkers)

**Audit Date:** 2026-12-22
**Scope:** OWASP Top 10, authentication/authorisation, Edge Functions, RLS/SQL, storage/uploads, dependencies (`npm audit`), CSP/security headers, reliability, backup/DR.
**Secrets Policy:** Zero credentials, tokens, `.env.local`/`.env.staging.local` contents, or private keys were read or printed.

---

## 1. Confirmed Positive Security Controls

- **Zero unsafe dynamic code / DOM sinks:** `0` occurrences of `eval()`, `new Function()`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` in `src/` or `supabase/functions/`.
- **Fail-closed CORS & JWT:** `admin-secure-ops/handler.ts:233-243` and `payment-gateway/handler.ts:81-95` enforce explicit origin allowlists (no `*` wildcard, no `Access-Control-Allow-Credentials`).
- **Defense-in-depth Admin AuthZ:** `admin-secure-ops/authz.ts:75-196` verifies `auth.getUser(token)` before decoding JWT claims, enforces `aal2` MFA, binds `privileged_sessions` to `auth_session_id`, and validates `admin_session_valid()`.
- **Safe redirect & auth error handling:** `src/lib/safeRedirect.js:16-29` blocks `//`, `\`, control chars, and cross-origin URLs; `src/lib/authFlow.js:7-9` uses fixed wording (prevents phishing via `?error_description=`).
- **Webhook HMAC integrity:** Constant-time HMAC-SHA256 verification in `payment-gateway/razorpay.ts:25-46` and `whatsapp-messaging/handler.ts:59-72`; unsigned events refused without consuming idempotency keys.
- **Strong static SQL baseline (96 forward files):** `145` tables all enable RLS (`0` missing), `0` `SECURITY DEFINER` missing `search_path`, `0` `auth.role()`, `0` `user_metadata` authZ checks, `0` `WITH CHECK (true)`, `0` views missing `security_invoker`.
- **Upload & export protections:** `imageValidation.js` enforces magic bytes, MIME/ext agreement, markup rejection, dimensions, and 5 MB cap; `xlsxExport.js:40-46` & `spreadsheetImport.js:10-14` neutralize formula injection; `pdfDocument.js:52-64` escapes PDF control chars; `themeCore.js:433-530` allowlists CSS properties/selectors.
- **Security headers (`vercel.json:58-94`):** HSTS (`preload`, 2 yrs), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` (`no-referrer` on `/review`), `Permissions-Policy`, `COOP: same-origin`, `CORP: same-origin`, `no-store` + `noindex` on admin/lead portals.
- **Secret scan (`npm.cmd run scan:secrets`):** Scanned `1,293` files → **`0` CRITICAL/HIGH blocking findings** (`1` `INFO` publishable key `fp=97428b2529`). *Caveat: skips files `> 5 MB` and git-ignored paths (`ANTHARIKSHA_PRODUCTION_SQL/`, `docs/security/`).*
- **Console logging hygiene:** Only `16` `console.*` calls in `src/`; none log passwords, emails, or tokens (`AppRouter.jsx:83` / `AdminRouter.jsx:341` log React `componentStack` only).
- **Cross-env isolation (`scripts/envGuard.mjs`):** Hard-blocks staging→prod and prod→staging targeting at build time and runtime (`src/lib/environment.js:56-59`).

---

## 2. Dependency Vulnerability Audit (`npm audit --json`, Read-Only)

**Summary:** `4` total vulnerabilities — **`1` Critical, `1` High, `2` Moderate, `0` Low** (`npm audit` executed live on 2026-12-22; no `--fix` run).

| Severity | Package | Direct? | Vulnerable Range | Advisories (Exact GHSAs from `npm audit`) | Fixed In | Real Exposure Assessment |
| --- | --- | --- | --- | --- | --- | --- |
| **CRITICAL** | `vite` | **Yes** (`^5.3.1`) | `<=6.4.5` | `GHSA-p4f5-76q4-ffq7` (**Critical**: network-exposed dev server RCE), `GHSA-587h-7wmj-h5pm` (High: Windows `existsSync` bypass), `GHSA-4w7w-66w2-5vf9`, `GHSA-v6wh-96g9-6wx3`, `GHSA-698v-4r3x-3vcv`, `GHSA-r825-w8mm-5pxw`, `GHSA-rq7h-c2jc-7f22`, `GHSA-fx2h-pf6j-xcff`, `GHSA-9jrq-w75r-8gcw` | `vite@8.4.5` (check v6/v7 compat) | Mitigated locally by `host: '127.0.0.1'` (`vite.config.js:31`), **high risk** if `--host` is ever used or on Windows dev machines with malicious links. Build-time only (not shipped in `dist/`). |
| **HIGH** | `react-router` | No (via `react-router-dom`) | `6.0.0 - 7.18.2` | `GHSA-x8j4-g9rr-8j87` (**High**: ReDoS in `matchPath`/`matchRoutes` trailing-slash handling), `GHSA-wrjc-x8rr-h8h6` (open redirect via `\`), `GHSA-7m2v-44vx-v55w` (open redirect via tab), `GHSA-337j-9hxr-rhxg` (SSR `deserializeErrors` — N/A for SPA) | `react-router-dom@7.18.8` | **Runtime impact** in browser (`ReDoS`, client `<Link>`/`useNavigate` open-redirect classes). Note: `package.json` specifies loose `^6.28.0` (resolved `6.30.6` locally). |
| **MODERATE** | `react-router-dom` | **Yes** (`^6.28.0`) | `6.0.0-alpha.0 - 7.17.0` | Transitive via `react-router` above | `react-router-dom@7.18.8` | Requires planned v6→v7 router upgrade & full route QA. |
| **MODERATE** | `esbuild` | No (via `vite`) | `<=0.24.2` | `GHSA-67mh-4wv8-2f99` (any website can send requests to dev server & read response) | `vite@8.4.5` | Dev-server only. |

**Out-of-lockfile / Unaudited Dependencies:**
- `supabase/functions/admin-secure-ops/index.ts:5`: **`npm:nodemailer@6.9.15`** (outside `package-lock.json` / `npm audit`; `6.9.15` falls in affected ranges for `addressparser` recipient-interpretation conflicts — upgrade to current patched `nodemailer`!).
- `package.json:28`: `@studio-freight/lenis@^1.0.42` is **deprecated** (renamed to `lenis`).
- `package.json:31`: `lucide-react@^0.344.0` (2024 release).

---

## 3. OWASP Top 10 Engineering Matrix

| OWASP Category | Status | Verified Findings & Evidence |
| --- | --- | --- |
| **A01 — Broken Access Control** | **PARTIAL (Gaps)** | **Gaps:** `101_CERTIFICATE_BATCH_WORKFLOW.sql:71-72,91-103` allows direct `UPDATE` bypassing approval RPC; `ops_invite_trek_lead` trusts `body.user_id` (`operationsOps.ts:516-553`); `ops_notify_collection_submitted` skips `access_expires_at` (`L101-108`); `testimonials_admin_write` (Prod) bypasses MFA/reason; `testimonials_self_read` (Prod) leaks `internal_moderation_notes`; `testimonials_admin_select` uses `has_admin_role(null)`; `bookingOps.ts:551-554` omits `booking_id` check on invoice/payment lookup; `markdown.jsx:18-28` permits `//evil.example`; `operationsOps.ts:294,421` allows arbitrary `https://` `whatsapp_url`. **Controls:** Fail-closed IAM/MFA/RLS on core tables; zero `user_metadata` authZ. |
| **A02 — Cryptographic Failures** | **PARTIAL (Gaps)** | **Gaps:** Backup KDF uses single-pass unsalted `SHA-256(rawSecret)` (`handler.ts:188-197`) without HKDF/PBKDF2/AAD/key-version; raw Trek Lead plan token passed in URL query string (`operationsOps.ts:1122`, referrer/log exposure); non-CSPRNG `Math.random()` fallback IDs (`ticketPayload.js:40`, `reviews.js:337,423,433`). **Controls:** SHA-256 hashed QR/lead tokens at rest; constant-time HMAC compare; HSTS preload. |
| **A03 — Injection (XSS / SQLi / Header)** | **PARTIAL (Minor Gaps)** | **Gaps:** `GroupUpdatesView.jsx:834` uses `dangerouslySetInnerHTML` in admin DOM (currently escaped `&<>"`, missing `'`, should sandbox in `<iframe sandbox="">`); `operationsOps.ts:344-490` omits `HEADER_INJECTION_RE` on `camp.subject` & interpolates `leadProfile.lead_name` at `L135`; `ops_send_test_campaign_email` lacks suppression check. **Controls:** Zero SQL string concatenation in app/Edge; zero `eval`/`innerHTML`; HTML-escaped email templates. |
| **A04 — Insecure Design / Abuse** | **HIGH GAPS** | **Gaps:** Campaign batch double-send race + caller-controlled `body.is_marketing === true` suppression bypass (`operationsOps.ts:344-490`); `bookingService.js:235-258` drops WhatsApp consents on variants while returning `contactSaved: true`; `customer_signin_notify` accepts caller-supplied `idempotency_key` (`bookingOps.ts:369`); per-isolate `Map` rate limits `.clear()` at 5,000 entries (`index.ts:8-20`); unthrottled `whatsapp-messaging`; **no IP-based rate limit** on anonymous DB submissions (`submit_open_trek_review`, `contact_messages`, `cookie_consent_logs`); `ops_save_sender_identity` trusts client `verification_status`. |
| **A05 — Security Misconfiguration** | **HIGH GAPS** | **Gaps:** `npm audit` Critical/High CVEs (`vite`, `react-router`); `spreadsheetImport.js:76-86` unbounded zip-bomb decompression; CSP `style-src 'unsafe-inline'`, `img-src https:`, `connect-src *.supabase.co` (`vercel.json:91`); empty `APPROVED_SMTP_HOSTS` disables SMTP host allowlist (`handler.ts:129`); chunked requests bypass `Content-Length` cap (`handler.ts:258`, `payment-gateway/handler.ts:117`); hardcoded legacy `vercel.app` domain/email; `ProfilePage.jsx:144` weak password rule; Production schema drift (`0aabbc8` deployed ahead of `01_PROD`). |
| **A06 — Vulnerable Components** | **HIGH GAPS** | See Section 2 (`vite`, `react-router`, `react-router-dom`, `esbuild`, `npm:nodemailer@6.9.15`, deprecated `@studio-freight/lenis`). |
| **A07 — Auth & Session Failures** | **PARTIAL (Gaps)** | **Gaps:** `payment-gateway` `config` skips `auth.getUser()` (`handler.ts:129,139-142`); `AdminRouter.jsx:195` omits `anth-auth-*` PKCE cleanup; shared `anth-auth` `localStorage` key across customer/admin; no MFA gate on Trek Lead portal; `AccountPages.jsx:113` lacks `.catch()`. **Controls:** PKCE + server-side sign-out + AAL2 bound sessions + lockout + fixed non-enumerating errors. |
| **A08 — Data / Software Integrity** | **PARTIAL (Gaps)** | **Gaps:** Zero CI/CD integrity gates; `validate:sql` silently skips; `reviews.js:424-427` returns wrong storage path; `TrekLeadPortal` upload checks spoofable `file.type` instead of magic bytes; `bookingOps.ts:43-57` checks only `JVBERi0` prefix; `BookingModal.jsx:356` logs legal acceptances before submit succeeds. **Controls:** `imageValidation.js` magic-byte checks; write-once legal acceptances; HMAC webhooks. |
| **A09 — Logging & Monitoring** | **POOR** | **Gaps:** Zero Sentry/APM/error tracking, zero uptime/synthetic monitoring, zero alerting; raw SMTP/Postgres `err?.message` stored/returned (`operationsOps.ts:1025`, `bookingOps.ts:199`, `105` `src/` sites); `audit_log` bypassed on `101` direct updates & Prod `testimonials_admin_write`. |
| **A10 — SSRF** | **PARTIAL (Minor Gap)** | **Gap:** `validateTrustedSmtpConfig` (`handler.ts:102-132`) blocks localhost/IP literals/`.internal`, **but** skips host allowlist when `APPROVED_SMTP_HOSTS` is unset and does not defend against DNS rebinding (`127.0.0.1.nip.io`). |

---

## 4. Reliability, Disaster Recovery & Shared-Database Blast Radius

| Dimension | Current Reality | Risk Level |
| --- | --- | --- |
| **Shared Production DB (`nyeuhreixmpajemmhhwb`)** | Co-hosts **7 tables belonging to another application** (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`) + `other-app-bucket`. Platform PITR/restore affects **both** apps. | **HIGH** |
| **App-level backups** | `ANTHARIKSHA_BACKUP_TABLES` (`handler.ts:35-63`) covers only **27 of 145 tables** (misses ~100+ tables: certificates, tickets, payments extensions, consents, privacy, email/WhatsApp, IAM, reviews, departures, ops). Buffers up to `50,000` rows/table in Edge RAM (OOM risk). | **HIGH** |
| **Restore verification** | `restorable_verified: false` hardcoded (`handler.ts:719,746,760`). **Zero** restore drills executed (`docs/enterprise/43_CLOUD_PORTABILITY_AND_DISASTER_RECOVERY.md:28-32` lists RPO `1440m` / RTO `120m` as targets only). | **HIGH** |
| **Runtime crash resilience** | 11 `.catch()` calls crash 6 `admin-secure-ops` actions; 2 `adminClient.rpc()` calls always `42501`; `MyBookingsPage:567` null crash; `AccountPages:113` stuck spinner; `Dashboard:479` wildcard Realtime storm; `TicketBookingManagementView:111` 21-query mount. | **HIGH** |
| **Deploy skew & ErrorBoundaries** | No `vite:preloadError` listener; global providers/header/footer/modals sit outside `PublicErrorBoundary`. | **MEDIUM** |
| **External service timeouts & retries** | `auth.js` retries `/auth/v1/settings` 3× (6s AbortController); `whatsapp-messaging` has 10s timeout; `AdminRouter.jsx:55` health check lacks timeout/retry. | **LOW–MEDIUM** |
| **Transaction boundaries** | 16 of 28 non-stub Production SQL files use `BEGIN; ... COMMIT;` despite `CLAUDE.md:39` SQL Editor warning. | **MEDIUM** |
| **Security caveat** | Client-side validation, honeypots, and DB rate limits (`3/hr`) reduce casual abuse and enforce integrity, **not** network-layer DDoS protection (requires CDN/WAF rules at Vercel/edge). | **INFO** |
