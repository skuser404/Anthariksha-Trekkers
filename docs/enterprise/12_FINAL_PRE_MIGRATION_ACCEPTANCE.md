# Final Pre-Migration Acceptance & Staging Verification Report

**Audit Date:** 2026-11-26  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Live Production Project Inspected (Read-Only):** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, Postgres `17.11.0.003`, `ACTIVE_HEALTHY`)  
**Decision Verdict:** **SAFE TO PROCEED TO DEDICATED STAGING ONLY — DO NOT PROCEED TO PRODUCTION MIGRATION YET**

---

## Executive Acceptance Verdict

The project is **ready for isolated Staging deployment** once a dedicated Staging Supabase project (or Postgres instance) is provisioned, **but NOT yet ready for direct Production migration on `nyeuhreixmpajemmhhwb`**:

1. **Why Staging Is Unverified Today (Environment Check):**
   - `supabase_mcp:list_projects` shows only **2** projects in organization `ijktcjjmsiffrciekiha`: production `nyeuhreixmpajemmhhwb` (*"Anthariksha Trekkers's Project"*, `ap-southeast-2`) and an unrelated ticketing database `flvnsahhclwqkonvmplu` (*"Anthariksha Trekkers's TK"*, `ap-northeast-1`, containing `tickets`, `payments`, `ledger_entries`, `otp_codes` with 0 rows).
   - `supabase_mcp:list_branches` on `nyeuhreixmpajemmhhwb` returned `[]` (no Supabase branching active).
   - Local CLI check confirmed `supabase`, `docker`, and `psql` are **not installed** on the workstation (`PATH` check exit `0`: `not installed`).
   - Per strict isolation rules (*"Never use production as a substitute for staging"*), **zero** SQL migrations were executed, **zero** Edge Functions were deployed, and **zero** authenticated admin write/E2E mutations could run against a live Postgres Stage 3–6 schema.
2. **Critical Defects Caught & Fixed During Independent Verification (Before Creating This Report):**
   Independent cross-verification between Stage 6 SQL, live Postgres schemas on `nyeuhreixmpajemmhhwb`, `supabase/functions/admin-secure-ops/index.ts`, and `src/admin/modules/*` caught **5 runtime-breaking/security bugs** that would have caused SQL/Edge failures or authorization bypasses on first run:
   - **Deactivated Admin Escalation (`has_admin_role`):** Stage 6 previously ran `left join public.admin_role_assignments ara on ara.user_id = p.id and ara.is_active = true` paired with `coalesce(ara.role_key, 'super_admin')`, which silently promoted an explicit `is_active = false` admin row back into `'super_admin'`. **Fixed:** Joined on `ara.user_id = p.id` and enforced `coalesce(ara.is_active, true) = true`.
   - **Stage 3–5 Cross-Role Write Leakage:** Policies in Stages 3–5 (`site_settings`, `trek_pricing`, `compliance_settings`, `coupons`, `terms_documents`, `treks`) checked `public.is_admin()` (`profiles.role = 'admin'`), letting `booking_admin`, `content_admin`, `read_only_auditor`, or deactivated admins bypass module boundaries over direct PostgREST REST calls. **Fixed:** Added Section 7 in Stage 6 replacing those policies with explicit role-scoped `public.has_admin_role(...)` checks.
   - **Edge Function <-> `backup_records` Check Constraint Failure (`23514`):** `admin-secure-ops` inserted `export_format: 'json_aes256_gcm'`, which was rejected by Stage 6's `check (export_format in ('json', 'csv', 'pg_dump_plan', 'storage_manifest'))`. **Fixed:** Added `'json_aes256_gcm'` to Stage 6 `backup_records`.
   - **Edge Function <-> `email_delivery_logs` & `user_marketing_preferences` & `audit_log` Schema Mismatches (`42703` / `23514`):**
     - Added missing `provider_message_id text` column and expanded `status` check constraint (`'suppressed'`, `'rejected_missing_config'`, `'rejected_no_consent'`) in Stage 6 `email_delivery_logs`.
     - Updated `admin-secure-ops` to resolve `profiles.id` by email and inspect `promotional_emails, trekking_offers, travel_updates, newsletters, unsubscribed` in `user_marketing_preferences` (instead of nonexistent `email` / `marketing_opt_in` columns).
     - Updated `admin-secure-ops` `audit_log` insert from `(actor_id, target_table, details)` to live column names `(actor, entity, meta)`.
   - **Visual Page Builder `"Save Draft"` Live Overwrite:** `saveDraftAndSubmit(false)` previously upserted `draft` directly into published `visual_pages`. **Fixed** in `EnterpriseCmsViews.jsx` so `"Save Draft"` saves exclusively into `content_revisions` until queued through `"Submit for Approval"`.

---

## 1. Master Acceptance Verification Matrix

| Category | Verification Item | Status | Method & Concrete Evidence |
|---|---|---|---|
| **1. SQL Files** | Execution order & additive safety | **PASS (Static)** | Verified strictly ordered additive sequence: Stage 3 (`28,048 B`) -> Stage 4 (`13,710 B`) -> Stage 5 (`17,413 B`) -> Stage 6 (`38,404 B`). Zero unguarded `CREATE TABLE`, zero active `DROP TABLE` / `TRUNCATE` statements. |
| **1. SQL Files** | Zero unrelated clinical modifications | **PASS (Static + Live)** | Static scan confirms `touchesClinicalFn: false` and `touchesClinicalTables: false` across all 4 files (`fn_attendance_audit` removed completely). Live REST probe `POST rpc/fn_attendance_audit` -> `HTTP 404 PGRST202`, `GET attendance_logs` -> `200 []`. |
| **1. SQL Files** | Dual-approval trigger, MFA gate, write-back & RLS | **PASS (Static)** | Verified `fn_publish_requests_guard` trigger (`trg_publish_requests_guard`), `fn_apply_revision_payload` allowlist (`visual_page`, `site_settings`, `site_theme`, `treks`), `restore_content_revision`, `open_privileged_session` (`aal2`), `missingRls: []` across all `30` new tables (`2 + 7 + 8 + 13`). |
| **2. Staging DB** | Apply Stages 3–6 on isolated staging DB | **UNVERIFIED (No Staging Env)** | Confirmed via `list_projects`, `list_branches = []`, and missing local CLI (`supabase`/`docker`/`psql` not installed). Exact staging commands prepared below. |
| **3. Security** | Anonymous negative REST / RLS probes | **PASS (Live DB)** | Verified on `nyeuhreixmpajemmhhwb`: `POST treks` -> `401`, `POST gallery_images` -> `401`, `PATCH profiles` -> `200 []`, `GET audit_log` -> `200 []`, `POST rpc/is_admin` -> `200 false`, `POST rpc/handle_new_user` -> `404 PGRST202`. |
| **3. Security** | Cross-role admin & bypass API tests (`content_admin`, `booking_admin`, normal admin, self-approve, expired/revoked sessions) | **UNVERIFIED (No Staging Env)** | Policies & SQL guards verified in code (`has_admin_role`, `fn_publish_requests_guard`, `validate_privileged_session`, `revoke_privileged_session`); live multi-account JWT API test matrix cannot execute until Stage 3–6 SQL runs on staging. |
| **4. Revisions** | Draft -> Submit -> 2nd Admin Approve -> Write-Back -> Restore -> Logout/Login -> Audit check | **UNVERIFIED (No Staging Env)** | UI (`VisualPageBuilderView`, `RevisionsApprovalsView`) + SQL (`approve_publish_request`, `restore_content_revision`) verified statically; live DB state-persistence round-trip unexecuted. |
| **5. SMTP/Backup** | Live email delivery, secret masking, AES-256-GCM export, SHA-256 & restore drill | **UNVERIFIED (Edge Not Deployed)** | Code & schema alignment fixed (`provider_message_id`, `json_aes256_gcm`, `audit_log` columns), browser bundle builds cleanly; `admin-secure-ops` is not deployed and `SMTP_SECRET` / `BACKUP_ENCRYPTION_KEY` are unset. Client/server restore execution never run end-to-end. |
| **6. Public CMS** | Fallback rendering, CSS vars, desktop/mobile responsive checks & draft filter logic | **PASS (Code & Built Preview)** | `npm run build` (`1993 modules`, `0` `.map` files) + headless Edge preview across `/`, `/experiences`, `/privacy-policy`, `/terms-and-conditions`, `/control-room` passed (`--anth-forest-900: #14251E`, `--anth-mountain-600: #2E6B4F`, `0px` desktop/mobile overflow, `0` console/page errors). Live DB CMS update reflection remains **UNVERIFIED** without staging DB. |
| **7. Cloud Drivers** | Adapter capabilities (`Supabase`, `AWS`, `GCP`, `Azure`) | **PASS (Audited Honestly)** | See Section 7 below: **only Supabase** is operational; AWS/GCP/Azure HTTP BFF adapters have no deployed backend gateways and are explicitly documented as **Not Operational**. |

---

## 2. Detailed Migration Audit (`Stages 3–6`)

1. **Dependencies & Strict Execution Order:**
   - **1st — `20261126_stage3_profiles_bookings_coupons.sql`:** Extends existing `profiles` and `bookings`, creates `coupons` + `coupon_redemptions` (`enable row level security`, `6` policies), installs `trg_profiles_guard` & `trg_bookings_guard`, creates `preview_booking_pricing` & `submit_booking_with_coupon` (`anon, authenticated`).
   - **2nd — `20261126_stage4_privacy_consent_compliance.sql`:** Creates `7` tables (`user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`), all RLS-enabled (`17` policies), plus `unsubscribe_marketing_email` and `export_my_data`.
   - **3rd — `20261126_stage5_public_cms_architecture.sql`:** Creates `8` tables (`site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`), alters `treks`, `gallery_images`, `testimonials`, all RLS-enabled (`18` policies), registers `supabase_realtime` idempotently. **Known Side-Effect:** Existing `testimonials` default `moderation_status = 'pending'`, hiding unapproved testimonials publicly until moderated in Admin.
   - **4th — `20261126_stage6_enterprise_admin_control_centre.sql`:** Hardens `public.handle_new_user()` ONLY (`fn_attendance_audit()` never touched), creates `13` tables (`admin_role_assignments`, `visual_pages`, `content_revisions`, `publish_requests`, `site_themes`, `privileged_sessions`, `security_incidents`, `email_settings`, `email_templates`, `email_delivery_logs`, `cloud_migration_plans`, `backup_policies`, `backup_records`), all RLS-enabled (`24` policies), adds `9` hardened functions, `trg_publish_requests_guard`, and Stage 3–5 role-scoped policy overrides.
2. **Idempotency & Rollback Limitations:**
   - All table creations (`IF NOT EXISTS`), column additions (`IF NOT EXISTS`), constraints (`do $$ if not exists ...`), policy replacements (`drop policy if exists`), function updates (`CREATE OR REPLACE`), and seed inserts (`ON CONFLICT DO NOTHING`) are re-runnable cleanly.
   - **Caveat:** Stage 3–6 changes are additive to `profiles`, `bookings`, `treks`, `gallery_images`, and `testimonials`. Rolling back tables (`DROP TABLE`) is safe ONLY before live customer/admin writes populate those tables; afterward, rollback requires restoring from the pre-migration `pg_dump` snapshot.
   - **Admin UI Caveat (`ThemeStudioView.jsx`):** While `fn_publish_requests_guard` enforces dual approval inside `publish_requests`, `ThemeStudioView.jsx` (`persistTheme(true)`) still permits a `super_admin` / `content_admin` holding Step-Up confirmation to write directly to `site_themes`. If strict two-person sign-off is required even for `ThemeStudioView`, route `persistTheme(true)` exclusively through `publish_requests` -> `approve_publish_request()` before enabling multi-editor content admins.

---

## 3. Staging Verification Commands (Blocked on Staging Environment Creation)

Because **no staging Supabase project or branch exists**, perform these exact steps once you provision a dedicated Staging Supabase project (`<STAGING_REF>`):

```powershell
# 1. Link an isolated STAGING Supabase project (NEVER production nyeuhreixmpajemmhhwb)
supabase login
supabase link --project-ref <STAGING_REF>

# 2. Apply migrations in exact chronological order
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage4_privacy_consent_compliance.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage5_public_cms_architecture.sql
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql

# 3. Deploy Edge Function & set test secrets cleanly on STAGING only
supabase functions deploy admin-secure-ops --project-ref <STAGING_REF>
supabase secrets set --project-ref <STAGING_REF> SMTP_SECRET="<STAGING_TEST_SMTP_OR_RESEND_KEY>" BACKUP_ENCRYPTION_KEY="<STAGING_32_CHAR_TEST_KEY>"
```

**Staging Smoke & Multi-Role Verification Checklist (Run After Step 3 Above):**
1. Inspect staging schema via SQL: confirm all 30 new tables exist with `relrowsecurity = true`, triggers `trg_profiles_guard`, `trg_bookings_guard`, `trg_publish_requests_guard`, `on_auth_user_created`, and check Supabase Advisors cleanly.
2. Create isolated test accounts (`content_admin`, `booking_admin`, `read_only_auditor`, second `super_admin` with TOTP verified, deactivated admin `is_active = false`) and test REST API denials:
   - `content_admin` `PATCH /rest/v1/email_settings` -> expect `403` / `42501`.
   - `booking_admin` `PATCH /rest/v1/compliance_settings` -> expect `403` / `42501`.
   - `content_admin` `POST /rest/v1/rpc/open_privileged_session` -> expect exception `Permission denied`.
   - Submitter calling `POST /rest/v1/rpc/approve_publish_request` on high-risk item -> expect `Dual approval enforced`.
   - Spoofed `POST /rest/v1/publish_requests` `{ "status": "published", "requires_dual_approval": false, "entity_type": "site_theme" }` -> verify trigger resets `status = 'pending_approval'` and `requires_dual_approval = true`.
   - Deactivated admin (`is_active = false`) calling `has_admin_role(null)` -> expect `false`.
   - Second `super_admin` (`aal1` with TOTP enrolled) calling `open_privileged_session` -> expect `MFA verification required (aal2)`.
   - After `revoke_privileged_session()`, calling `restore_content_revision()` -> expect `Privileged step-up session required`.
3. Verify draft -> approve -> write-back -> restore -> logout/login persistence on `/`, `/experiences`, `/pricing`, `/privacy-policy`, themes, and announcements.
4. Execute `"Send Live Test Email"` and `"Export AES-256-GCM Encrypted Archive (Edge)"`, decrypt the archive using `BACKUP_ENCRYPTION_KEY` + `ivHex` in Node `crypto`, verify its SHA-256 matches `backup_records.sha256_checksum`, and test restoring records cleanly into staging.

---

## 4. Cloud Portability Truth Matrix

| Provider | Adapter Code Exists? | Backend Deployed & Tested? | Operational Status | Notes / Requirements |
|---|---|---|---|---|
| **Supabase** | Yes (`supabaseAdapter.js`) | Existing Phase 1/2 Auth, Storage, & core REST live; Stages 3–6 SQL & Edge Function staged in repo | **Partially Live (Core Active; Stages 3–6 Staged)** | Only provider usable today. Requires owner SQL & Edge deploy approvals. |
| **AWS (`aws`)** | Yes (client HTTP stub `createGatewayAdapter`) | **No** | **NOT OPERATIONAL** | No API Gateway / Lambda BFF, Cognito auth bridge, RDS Postgres, S3 bucket, or SES handler exists or has been tested. |
| **Google Cloud (`gcp`)** | Yes (client HTTP stub `createGatewayAdapter`) | **No** | **NOT OPERATIONAL** | No Cloud Run BFF, Identity Platform bridge, Cloud SQL, or GCS bucket exists or has been tested. |
| **Microsoft Azure (`azure`)** | Yes (client HTTP stub `createGatewayAdapter`) | **No** | **NOT OPERATIONAL** | No Azure Functions BFF, Entra bridge, Azure Postgres, or Blob container exists or has been tested. |

---

## 5. Migration Blockers & Required Owner Approvals

### Current Migration Blockers (Why Production Migration Must Wait)
1. **Blocker 1 — Zero Staging Execution:** Stages 3–6 have never executed against an actual Postgres database yet (`nyeuhreixmpajemmhhwb` untouched; no staging project/branch exists).
2. **Blocker 2 — Unverified Authenticated Multi-Role & Restore Round-Trips:** Dual-approval rejection, role isolation, deactivated-admin block, MFA `aal2` enforcement, logout/login revision persistence, live SMTP dispatch, and encrypted archive decryption have not run end-to-end against live backend state.
3. **Blocker 3 — Supabase Auth Live Settings:** Live `get_advisors(type='security')` shows `auth_leaked_password_protection` is still disabled (`WARN`), Google OAuth production consent/redirect review is pending owner configuration, and primary admin TOTP MFA must be enrolled before flipping `MFA_REQUIRED = true` in `src/admin/AdminRouter.jsx`.

### Required Owner Approvals (Strict Gate Order)
1. Provision or nominate a dedicated Staging Supabase project (`<STAGING_REF>`) — **do not run first-time migration verification directly on `nyeuhreixmpajemmhhwb`**.
2. Approve Stage 3–6 SQL + `admin-secure-ops` deployment & live test secrets on **Staging** first, and review the staging test pass results.
3. Take a full backup snapshot of production `nyeuhreixmpajemmhhwb` (`pg_dump` schema + data + Supabase storage manifest export).
4. Approve Production SQL execution (**Stage 3 -> Stage 4 -> Stage 5 -> Stage 6**), Edge deploy + production `SMTP_SECRET` / `BACKUP_ENCRYPTION_KEY`, `HaveIBeenPwned` enablement, Google OAuth finalization, and `MFA_REQUIRED = true` rollout.

---

## 6. Production Migration, Backup & Rollback Instructions (After Staging Passes)

```bash
# PRE-FLIGHT BACKUP (MANDATORY BEFORE ANY PRODUCTION DDL)
pg_dump --format=custom --no-owner --no-privileges "$PROD_DB_URL" -f "anthariksha_pre_stage3_to_6_$(date +%Y%m%d_%H%M%S).dump"

# PRODUCTION EXECUTION SEQUENCE (STRICT ORDER)
psql "$PROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql
psql "$PROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage4_privacy_consent_compliance.sql
psql "$PROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage5_public_cms_architecture.sql
psql "$PROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql

# POST-RUN CHECKS
# 1. Confirm unrelated clinical app triggers/table count untouched (`trg_attendance_audit` intact on `attendance_logs`).
# 2. Seed/verify `treks` catalog rows & approve desired `testimonials` (`moderation_status = 'approved'`).
# 3. Deploy Edge Function `admin-secure-ops` and set `SMTP_SECRET` + `BACKUP_ENCRYPTION_KEY`.
# 4. Enable Leaked Password Protection in Supabase Auth Dashboard, enroll admin TOTP MFA, then flip `MFA_REQUIRED = true` in `src/admin/AdminRouter.jsx`.
```

**Emergency Rollback Procedure:**
- **Application Rollback (Zero DB loss):** Re-deploy previous built `dist/` tag from Vercel/static host (`git revert` on frontend commits; set `MFA_REQUIRED = false` only if lockout occurs).
- **Database Rollback (Pre-Cutover Window Only):** Restore directly from the custom `pg_dump` archive taken in the Pre-Flight step (`pg_restore --clean --if-exists -d "$PROD_DB_URL" ...`) OR drop additive Stage 6 -> Stage 5 -> Stage 4 -> Stage 3 tables only if zero production customer/admin transactions have occurred since cutover.
