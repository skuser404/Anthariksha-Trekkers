# 21 — Security Execution Report (Phase 1)

**Date:** 2026-12-22 · **Mode:** Executed local security audits, git-history secret scan, and **live read-only** Supabase Security/Performance Advisors on **Staging (`uygidabjpzbcmmgwnrku`)**. **Production (`nyeuhreixmpajemmhhwb`) was NOT modified.**

## 1. Execution Findings Summary

### A. Live MCP & Hosted Environment Verification (`supabase_mcp` `list_projects`)
- **Production (`nyeuhreixmpajemmhhwb`):** `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.003` (`ap-southeast-2`), shared DB w/ 7 other-app marker tables.
- **Staging (`uygidabjpzbcmmgwnrku`):** `ACTIVE_HEALTHY`, PostgreSQL `17.12.0.002` (`ap-southeast-2`), dedicated Anthariksha environment.

### B. Git History Secret Scan (`scratch/git_history_secret_scan.mjs` — zero values printed)

| Pattern | Result | Detail |
| --- | :---: | --- |
| `supabase_secret_sbp` | **CLEAN** | `0` hits across full git history |
| `github_pat` (`ghp`/`gho`/`ghu`/`ghs`/`github_pat`) | **CLEAN** | `0` hits across full git history |
| `razorpay_live_key` (`rzp_live_`) | **CLEAN** | `0` hits across full git history |
| `aws_access_key` (`AKIA...`) | **CLEAN** | `0` hits across full git history |
| `postgres_uri_creds` | **CLEAN** | `0` hits across full git history |
| `jwt_blob` | **CLEAN** | `0` hits across full git history |
| `private_key_pem` | **FALSE POSITIVE** | Literal grep-rule text in `docs/PROJECT_AUDIT_REPORT.md:43` |
| `resend_key` (`re_...`) | **FALSE POSITIVE** | Verified `0` real keys via `\bre_[A-Za-z0-9]{24,}\b` (prior matches were underscored identifiers like `require_`/`review_`/`restore_`) |

### C. Live Staging Supabase Advisors (`get_advisors` on `uygidabjpzbcmmgwnrku`)

**Security Advisor (5 categories):**
1. **`[WARN] auth_leaked_password_protection` (`1`):** HaveIBeenPwned leaked-password protection is **disabled** on Staging Auth. *Owner Dashboard action required.* ([docs](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection))
2. **`[WARN] function_search_path_mutable` (`1`):** `public._mask_email_safe(text)` lacked `search_path`. **Remediated in prepared Staging SQL `107`.** ([docs](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable))
3. **`[WARN] anon_security_definer_function_executable` (`23`):** Intentional public RPCs (`get_public_*`, `preview_*`, `submit_open_trek_review`, `verify_trek_certificate`, `resolve_review_qr_token`, `unsubscribe_marketing_email`, `is_admin`, `can_view_*`). Documented for least-privilege review. ([docs](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable))
4. **`[WARN] authenticated_security_definer_function_executable` (`225`):** Standard Supabase RPC design (RBAC enforced internally); verify systematically before any privilege broadening. ([docs](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable))
5. **`[INFO] rls_enabled_no_policy` (`17`):** Fail-closed server-only tables (e.g., `admin_mfa_recovery_codes`, `payment_gateway_events`, `review_submission_rate_limits`). ([docs](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy))

**Performance Advisor (4 categories):**
- **`[WARN] auth_rls_initplan` (`6`):** `profiles_self_read`, `communication_consent_events_read`, `customer_contact_preferences_read`, `staff_notifications_read`, `staff_notification_reads_own`, `customer_notifications_own` — wrap `auth.uid()` in `(select auth.uid())` in a future reviewed SQL batch.
- **`[WARN] multiple_permissive_policies` (`143`)** · **`[INFO] unindexed_foreign_keys` (`227`)** *(top 7 high-traffic FKs indexed in prepared SQL `107`)* · **`[INFO] unused_index` (`76`)**.

### D. New Vulnerabilities Identified & Triaged in Code
1. **`/trek-lead` & `/lead-portal` missing `Referrer-Policy: no-referrer`** (`vercel.json`) — plan tokens in `?plan=...&token=...` could leak on outbound links. **FIXED.**
2. **Backup encryption KDF** (`admin-secure-ops/handler.ts`) — single-pass unsalted `SHA-256(rawSecret)` lacked HKDF/salt/AAD/versioning. **FIXED (`HKDF-SHA256` + 16-byte random salt + AAD + `encryptionVersion: 2`).**
3. **Chunked body & `Number(null)` payment guards** (`payment-gateway/handler.ts`, `razorpay.ts`, `whatsapp-messaging/handler.ts`) — `handleCustomer` parsed JSON before UTF-8 byte cap; `fetchPayment` converted `null` amount to `0`; `handleDispatch` lacked UTF-8 byte cap. **FIXED.**
