# 84 — Database, Security, RLS, Storage & Edge Function Audit

**Date:** `2026-12-24` · **Scope:** `supabase/config.toml`, all files under `supabase/functions/`, `ANTHARIKSHA_STAGING_SQL/` (`100`–`111` + referenced baselines `05, 11, 12, 15, 17, 33, 35, 39, 43, 45, 47, 50, 60, 66, 68, 70, 80, 82, 90, 92, 96, 98, 99`), and `src/lib/` client security.

---

## 1. Verified Strong / Mitigated Controls
- **No leaked secrets or `service_role` keys in client code:** `npm.cmd run scan:secrets` scanned `1,508` files → **`0` blocking findings** (`1` INFO publishable key).
- **CORS:** `admin-secure-ops` & `payment-gateway` enforce normalized `ALLOWED_ORIGINS` (zero `*`, 403 on disallowed origin, `OPTIONS` 204, no `Allow-Credentials`).
- **Auth & Webhooks:** `admin-secure-ops` verifies JWT + `auth.getUser()` + `claims.sub === actorId`; `payment-gateway` verifies customer JWT + Razorpay HMAC-SHA256 + server-to-server `captured` status before `svc_payment_record_event`; `whatsapp-messaging` verifies Meta `X-Hub-Signature-256` & `WHATSAPP_DISPATCH_TOKEN` constant-time.
- **Backup Crypto:** HKDF-SHA256 + AES-256-GCM with random salt/IV/AAD.
- **Private Storage Buckets:** `ops-evidence` (`102`/`102A`, `chr(0)`-free), `review-photos` (`104`), `group-pictures`, and `booking-documents` (`33`) all keep `public = false` with strict MIME/size/path rules.
- **Public vs Private Reviews:** `get_public_trek_reviews()` & `get_trek_rating_summary()` enforce `approved` + `permission_granted` + `is_published` + `deleted_at IS NULL` and expose zero email/user_id/booking_id/moderation/deletion notes.
- **Customer Isolation:** Customer tables scope `SELECT` to `auth.uid()`; `payment_gateway_*` tables grant zero `anon`/`authenticated` access.
- **Frontend XSS/Redirects/PDF:** Zero DOM XSS sinks in `src/lib/`, `src/admin/`, `src/trekLead/`; `safeRedirect.js` blocks open redirects; `pdfDocument.js` escapes PDF text & filenames; `markdown.jsx:44` (fixed `/i`), `auth.js:251` (`https://` or relative `/`), `emailTemplates.ts:73` (blocked `//`), and `bookingService.js:39` (`safeInternalPath`) hardened in 79.

---

## 2. Security & RLS Findings — Fixed vs Open Backlog

### Fixed Locally in This Directive (79)
| ID | Severity | Finding & Location | Fix |
|---|---|---|---|
| **SEC-F1** | **P1** | `operationsOps.ts:439-477` — Fail-open marketing consent (unregistered spreadsheet recipient emailed without consent; `null` flags treated as opted in) | Requires `profId` + explicit `=== true` opt-in across all 4 flags (incl. `travel_updates`) |
| **SEC-F2** | **P1** | `105` — `certificate_batch_items` unguarded post-approval, missing `email_status='queued'` transition, `service_role` blocked from marking `'dispatched'` | Added item guard trigger, restored queueing + `queued_count`, exempted `service_role`, blocked re-approving `'dispatched'` (**PGlite PASS**) |
| **SEC-F3** | **P1** | `104:91-109` — `fn_testimonials_guard()` dropped Step-96 immutability guards on category ratings, `private_traveller_name`, photos, consent & cert PII | Restored full immutability checks (**PGlite PASS**) |
| **SEC-F4** | **P2** | `104` — `moderate_trek_review` allowed overwriting `'deleted'`; `admin_export_certificate_reviews` & `get_my_reviews` included `'deleted'`; `submit_open_trek_review` skipped 24h cooldown & caps | All patched in `104` |
| **SEC-F5** | **P2** | `operationsOps.ts:614,1064,1088,1120,1238-1253` & `bookingOps.ts:690` | Fixed `resolveMailTransport` crash, date parse crash, error surfacing, `HEADER_INJECTION_RE` + atomic claim on cert batch dispatch, safe token rotation order |
| **SEC-F6** | **P2** | `emailTemplates.ts:73`, `markdown.jsx:44`, `auth.js:251`, `bookingService.js:39`, `AnnouncementBanner.jsx`, `TrendingSeasonalTreks.jsx`, `App.jsx` | Blocked `//`, `http://`, `javascript:`/`data:` URLs & portal-prefix overmatch |
| **SEC-F7** | **P3** | `111` missing `REVOKE ALL` on `fn_bookings_variant_from_enquiry()` + missing `BEGIN/COMMIT` & `notify pgrst` in `107`–`109` | Added |

### Open Security Backlog (Requires Dedicated Migration / Edge PR + Approval)
| ID | Severity | Finding & Exact Location | Recommended Remediation |
|---|---|---|---|
| **SEC-O1** | **P1** | `99:35-58` — `fn_can_manage_trek_operations()` allows active `operations_manager` without `admin_mfa_satisfied()` / `admin_session_valid()` | Require MFA/session or restrict `operations_manager` away from `google_integration_configs`, `certificate_batches*`, `admin_retry_failed_campaign_emails`, and cross-plan `ops-evidence` delete/update |
| **SEC-O2** | **P1** | `operationsOps.ts:296-361` & `authz.ts:25-46` — `ops_send_test_campaign_email` allows `booking_admin`/`support_admin` arbitrary relay without step-up or `audit_log` actor | Add to `STEP_UP_REQUIRED_ACTIONS` (alongside updating UI callers to send `privileged_session_id`), restrict recipient or check suppression, and write `audit_log` |
| **SEC-O3** | **P2** | `authz.ts:25-46` — 6 other sensitive `ops_*` actions lack `STEP_UP_REQUIRED_ACTIONS` (`ops_save_google_integration`, `ops_invite_trek_lead`, `ops_send_lead_plan_assignment`, `ops_send_certificate_batch_emails`, `ops_process_campaign_batch`, `ops_send_test_campaign_email`) | Add step-up requirement together with UI `requestStepUp()` wiring in one coordinated PR |
| **SEC-O4** | **P2** | `35:371-489` — 7 baseline `FOR ALL USING (view) WITH CHECK (manage)` policies let read-only staff `DELETE` operations rows | Split into separate `SELECT` / `INSERT` / `UPDATE` / `DELETE` policies in next security SQL step |
| **SEC-O5** | **P2** | `98:119-133` & `12:229-231` — `anon` direct `SELECT (photo_paths)` on `testimonials`; `authenticated` table-level `SELECT` exposes moderation/deletion columns on own rows | Revoke `SELECT (photo_paths)` from `anon`; drop `testimonials_self_read` once all callers use `get_my_reviews()` |
| **SEC-O6** | **P2** | `100:42-48` & `101:76-134` — `public.is_admin()` OR-branches bypass granular RBAC deny overrides | Replace with explicit `has_admin_permission(...)` |
| **SEC-O7** | **P2** | `bookingOps.ts:592-630` — `send_booking_email` accepts caller `idempotency_key` and financial/refund notice fields | Derive idempotency key and load cancellation/refund amounts from DB |
| **SEC-O8** | **P2** | `handler.ts:132` — SMTP allowlist uses `Deno.env.get` instead of `deps.getEnv`, fails open without `ENFORCE_SMTP_ALLOWLIST`, lacks DNS resolution block for RFC1918/metadata IPs | Pass env via `deps.getEnv`, fail closed in prod, validate resolved IPs |
| **SEC-O9** | **P2** | `104:299-310` — Guest review rate limit hashes `uid\|email` only (no IP/CAPTCHA); no purge job on `review_submission_rate_limits` | Add Turnstile/IP proxy + scheduled purge |
| **SEC-O10** | **P2** | `npm audit` — `2` runtime (`react-router` high, `react-router-dom` moderate) / `4` total (`vite` critical, `esbuild` moderate) | Dedicated SemVer-major upgrade PR (`react-router-dom@7.18.8`, `vite@8.4.5`) with full regression QA |
| **SEC-O11** | **P3** | In-memory rate limits (`admin-secure-ops`, `payment-gateway`), pre-size-check `req.text()`, `post_trek_thankyou` template ignores `certificate_ref`, `testimonials_admin_write` direct `DELETE` policy, `ANTHARIKSHA_BACKUP_TABLES` missing newer ops tables, `payment-gateway/handler.ts:148` outer `try/catch`, `102`/`96`/`98`/`100`/`101`/`103` missing 7-marker prod gate (add if ever recreated) | Track in hardening sprint |

---

## 3. Exact Staging Migration Sequence (Owner Approval Required)
**Target ONLY:** Staging `uygidabjpzbcmmgwnrku` · **NEVER run on Production `nyeuhreixmpajemmhhwb`.**  
Hold until Staging backup/PITR recovery point is confirmed (previously `pitr_enabled: false`, `backups: []`).

1. `102A_FIX_CHR0_RUNTIME_BUG.sql` → `102V`
2. `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` → `104V`
3. `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` → `105V`
4. `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` → `106V`
5. `107_SECURITY_ADVISOR_HARDENING.sql` → `107V`
6. `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` → `108V`
7. `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` → `109V`
8. **Read-only pre-check:** `SELECT pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure);` (must equal `TABLE(trek_id text, average_rating numeric, review_count integer)`)
9. `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql` → `110V` (expect `6/6`)
10. `111_TREK_TRANSPORT_VARIANT_PRICING.sql` → `111V` (expect `7/7`)

*(Rollback order if needed: `111R` → `110R` → `109R` → `108R` → `107R` → `106R` → `105R` → `104R` → `102R`.)*
