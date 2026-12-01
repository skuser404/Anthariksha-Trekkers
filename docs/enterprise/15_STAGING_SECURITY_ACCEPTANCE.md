# Staging Security, CMS, Revision & Edge Acceptance Report

**Prepared:** 2026-11-26  
**Execution Status:** **NOT EXECUTED — AWAITING STAGING PROJECT PROVISIONING & OWNER CREDENTIALS**  
**Strict Honesty Statement:** Zero fabricated results are reported below. Only verified local static/preview facts (`dist/` + `probe_rls.mjs` anonymous checks) are marked `PASS`; all authenticated role, revision, public-CMS DB, SMTP, and AES-256-GCM backup runtime checks remain `NOT EXECUTED`.

---

## 1. Test Administrator & RBAC Matrix (Pending Live Staging Run)

Create **six synthetic non-production test users** cleanly inside Staging (`profiles.role = 'admin'` + explicit `admin_role_assignments` rows) plus one deactivated admin (`is_active = false`):

| Test Account (`Staging Only`) | `role_key` | Required Authorized Scope | Unauthorized Actions That MUST Return `403` / `42501` / RPC Error | Staging Execution Result |
|---|---|---|---|---|
| `stg-super@test.local` | `super_admin` | Full CMS, RBAC, Security, Approvals, Infrastructure | Self-approval of `requires_dual_approval = true` (`publish_requests`), Step-Up without `aal2` when MFA verified | **NOT EXECUTED** |
| `stg-sec@test.local` | `security_admin` | Security Incidents, RBAC roles, Compliance (`compliance_settings`, `terms_documents`), Step-Up ops | Billing/Coupons write (`coupons`), SMTP infra (`email_settings`), Cloud dry-run writes | **NOT EXECUTED** |
| `stg-content@test.local` | `content_admin` | Visual Pages, `treks`, `site_settings`, `trek_pricing`, `terms_documents`, Draft/Submit revisions | **Infra write** (`email_settings`, `cloud_migration_plans`, `backup_*`), RBAC roles, `open_privileged_session()`, `coupons`, `compliance_settings` | **NOT EXECUTED** |
| `stg-booking@test.local` | `booking_admin` | `bookings`, `coupons`, `planning_requests`, `contact_messages` | **Security policy write** (`compliance_settings`, `admin_role_assignments`, `security_incidents`), `site_settings`, `terms_documents`, `open_privileged_session()` | **NOT EXECUTED** |
| `stg-finance@test.local` | `finance_admin` | `coupons`, `trek_pricing`, `treks`, financial reports, Step-Up approval (`<> submitter`) | `admin_role_assignments`, `email_settings`, `cloud_migration_plans`, `backup_*` | **NOT EXECUTED** |
| `stg-auditor@test.local` | `read_only_auditor` | `SELECT` audit logs, revisions, security incidents, CMS tables | **ALL `INSERT` / `UPDATE` / `DELETE` / `approve_publish_request` / `restore_content_revision` / `open_privileged_session()`** | **NOT EXECUTED** |
| `stg-deactivated@test.local` | `super_admin` (`is_active=false`) | None (access suspended) | **ALL admin tables & `has_admin_role()` MUST return `false`** | **NOT EXECUTED** |

---

## 2. Security, Revision, Edge & Public CMS Acceptance Test Protocol (Ready for Staging Execution)

### Suite A — Direct REST & RPC Bypass Tests
1. Spoof `POST /rest/v1/publish_requests` (`requires_dual_approval: false`, `status: 'published'`, `entity_type: 'site_theme'`) as `stg-content` -> verify `trg_publish_requests_guard` forces `status = 'pending_approval'` and `requires_dual_approval = true`.
2. Direct `PATCH /rest/v1/publish_requests?id=eq.<ID>` (`status: 'published'`) -> verify Postgres rejects with `42501` (`Permission denied: publish status transitions must go through approve_publish_request RPC`).
3. Self-approve: `stg-content` (or `stg-super` if submitter) calls `POST /rest/v1/rpc/approve_publish_request` on own `requires_dual_approval = true` request -> verify rejection (`Dual approval enforced`).
4. MFA assurance: with verified TOTP enrolled on `stg-super`, call `POST /rest/v1/rpc/open_privileged_session` using an `aal1` JWT -> verify Postgres rejects (`MFA verification required (aal2)`).
5. Session revocation & expiry: after `revoke_privileged_session()` (or past `expires_at`), call `restore_content_revision()` -> verify `Privileged step-up session required`.
6. **Note on `ThemeStudioView.jsx`:** Direct live theme activation (`persistTheme(true)`) still bypasses `publish_requests` dual approval if executed via UI by `content_admin`/`super_admin`; document owner decision whether to lock `site_themes` direct writes to `super_admin` or route via `publish_requests`.

### Suite B — Revision Write-Back, Persistence & Draft Isolation Tests
1. Create draft in `VisualPageBuilderView` (`Save Draft`) -> verify live `visual_pages` row unchanged and anonymous `GET /rest/v1/visual_pages` / `/` public homepage unaffected (`draft isolation`).
2. Submit for approval (`Submit for Approval`) -> approve & publish with **second** authorized admin (`approve_publish_request`) -> verify live DB write-back on `visual_pages` and immediate rendering on public `/`.
3. Create synthetic `treks`, `trek_pricing`, `trek_itinerary_days`, `terms_documents`, `site_themes`, `announcements` updates -> verify reflection across public routes (`/`, `/experiences/...`, `/pricing`, `/privacy-policy`, banners & theme `--anth-*` tokens).
4. Execute `restore_content_revision` -> **log out -> clear storage -> log back in** -> confirm restored version persists in both database and public site AND audit trail exists in `content_revisions` + `audit_log`.

### Suite C — Edge Function (`admin-secure-ops`), SMTP & AES-256-GCM Backup / Restore Tests
1. Without `SMTP_SECRET` / with unconfigured host -> verify `"Send Live Test Email"` fails honestly and logs `rejected_missing_config` in `email_delivery_logs`.
2. Send marketing category to un-opted / suppressed test address -> verify `403` (`rejected_no_consent`) / `409` (`suppressed`) and masked recipient in `email_delivery_logs` (`xx***@domain`), with **zero** secret returned in HTTP responses.
3. Configure Staging test `SMTP_SECRET` -> send transactional test mail -> verify real inbox delivery + `status = 'sent'`.
4. Send >10 rapid requests in 60s -> verify HTTP `429 Rate limit exceeded`.
5. Call `"Export AES-256-GCM Encrypted Archive (Edge)"` -> decrypt `encryptedPayloadBase64` locally using Node WebCrypto + `ivHex` + Staging `BACKUP_ENCRYPTION_KEY`, verify computed SHA-256 matches `backup_records.sha256_checksum` and verify clinical tables are absent.
6. Test end-to-end Staging **restore drill** cleanly from exported JSON snapshot.

---

## 3. Production Go / No-Go Decision

**NO-GO for Production Migration** — Suites A, B, and C have **0 live staging passes executed** yet because the Staging Supabase project has not been provisioned.
