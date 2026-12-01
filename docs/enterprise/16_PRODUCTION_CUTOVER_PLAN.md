# Production Cutover Plan (`nyeuhreixmpajemmhhwb`)

**Prepared:** 2026-11-26  
**Target Production Project:** `nyeuhreixmpajemmhhwb` (*Anthariksha Trekkers's Project*, `ap-southeast-2`, Postgres `17.11.0.003`)  
**Current Gate Status:** **HOLD / NO-GO — Blocked Until Staging Environment Provisioned & Suites Complete**

---

## 1. Mandatory Pre-Conditions Before Production Cutover Is Unlocked

1. **Staging Sign-Off Complete:** Reports [`13_STAGING_ENVIRONMENT_REPORT.md`](./13_STAGING_ENVIRONMENT_REPORT.md), [`14_STAGING_MIGRATION_TEST_REPORT.md`](./14_STAGING_MIGRATION_TEST_REPORT.md), and [`15_STAGING_SECURITY_ACCEPTANCE.md`](./15_STAGING_SECURITY_ACCEPTANCE.md) must all show **PASS** across all SQL migrations (`SETUP_ALL` -> `UPGRADE_PLATFORM` -> `Stages 3–6`), all 6 RBAC roles, dual approval, MFA `aal2` gate, revision restore across logout/login, public CMS reflection, live SMTP delivery, and AES-256-GCM backup decryption + restore drill.
2. **Pre-Flight Production Backup Verified:** Custom-format `pg_dump` snapshot taken and locally verified readable (`pg_restore --list`), PLUS existing `26` public tables (19 Anthariksha + 7 unrelated clinical rotation/attendance tables) baseline-checked.
3. **Unrelated Clinical App Protection Verified:** Confirm zero touches to `attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`, `fn_attendance_audit()`, and `trg_attendance_audit`.
4. **Explicit Owner Approvals Logged:** Written approval from the project owner covering: (a) Production SQL execution, (b) Edge Function `admin-secure-ops` deploy + secrets, (c) Git commit/push & Vercel Production deploy.

---

## 2. Production Cutover Sequence (Strict Execution Order)

### Phase 1 — Backup & Maintenance Guard
1. Take pre-migration full backup of `nyeuhreixmpajemmhhwb`:
   ```bash
   pg_dump --format=custom --no-owner --no-privileges "$PROD_DB_URL" \
     -f "backup_nyeuhreixmpajemmhhwb_pre_cutover_$(date +%Y%m%d_%H%M%S).dump"
   ```
2. Record current row counts of core tables (`profiles`, `treks`, `bookings`, `testimonials`, `gallery_images`, `terms_documents`) and confirm unrelated clinical triggers (`trg_attendance_audit`).

### Phase 2 — Sequential SQL Migrations (`nyeuhreixmpajemmhhwb`)
Execute one script at a time cleanly with `ON_ERROR_STOP=1`:
1. `20261126_stage3_profiles_bookings_coupons.sql` -> check tables, triggers, `preview_booking_pricing`, `submit_booking_with_coupon`.
2. `20261126_stage4_privacy_consent_compliance.sql` -> check `7` privacy tables + `export_my_data` + advisors.
3. `20261126_stage5_public_cms_architecture.sql` -> check `8` CMS tables + `treks` / `testimonials` columns + `supabase_realtime`.
   - **Immediate Post-Stage-5 Moderation Check:** Seed/sync `treks` rows cleanly and promote approved existing `testimonials` (`moderation_status = 'approved'`) if public reviews should remain visible at cutover.
4. `20261126_stage6_enterprise_admin_control_centre.sql` -> check `13` enterprise tables, `has_admin_role`, `fn_publish_requests_guard`, `fn_apply_revision_payload`, `restore_content_revision`, `open_privileged_session`.

### Phase 3 — Production Edge Function, Auth & Secret Hardening
1. Deploy Edge Function strictly to `nyeuhreixmpajemmhhwb`:
   ```bash
   supabase functions deploy admin-secure-ops --project-ref nyeuhreixmpajemmhhwb
   supabase secrets set --project-ref nyeuhreixmpajemmhhwb \
     SMTP_SECRET="<PRODUCTION_SMTP_OR_RESEND_KEY>" \
     BACKUP_ENCRYPTION_KEY="<UNIQUE_PRODUCTION_32_CHAR_AES256_KEY>"
   ```
2. In Supabase Auth (`nyeuhreixmpajemmhhwb`):
   - Enable **Leaked Password Protection** (`HaveIBeenPwned` — clears `auth_leaked_password_protection: WARN`).
   - Verify Google OAuth Client ID/Secret, consent branding, and production redirect URLs.
3. Enroll primary admin TOTP authenticator + verify backup recovery access; only **after** verifying TOTP sign-in works cleanly, set `MFA_REQUIRED = true` in [`src/admin/AdminRouter.jsx`](../../src/admin/AdminRouter.jsx).

### Phase 4 — Frontend Build, Smoke Check & Deployment
1. Run `npm run build` cleanly with production env vars; verify `0` `.map` files in `dist/`.
2. With owner approval, push to Git and deploy Production (`main`) on Vercel / static host.
3. Run read-only public & admin health smoke checks (`/`, `/experiences`, `/pricing`, `/privacy-policy`, `/control-room`, Supabase `get_advisors`).

---

## 3. Production Rollback Plan

1. **Frontend Rollback (< 2 min):** Revert Vercel Production deployment to prior verified deployment artifact, preserving existing public static fallbacks (`TREKS`, `complianceConfig.js`, default CSS variables).
2. **Edge Function Rollback:** Delete or redeploy prior stable Edge bundle (`supabase functions delete admin-secure-ops --project-ref nyeuhreixmpajemmhhwb`) or rotate compromised `SMTP_SECRET` / `BACKUP_ENCRYPTION_KEY`.
3. **Database Rollback (Before Live Customer Transactions):** Restore cleanly from the Phase 1 `pg_dump` archive (`pg_restore --clean --if-exists -d "$PROD_DB_URL" ...`), verifying clinical tables/triggers remain completely intact. (After live bookings/redemptions accrue post-cutover, fix-forward SQL hotfixes are preferred over destructive table drops.)

---

## 4. Final Production Go / No-Go Decision

**CURRENT DECISION: NO-GO FOR PRODUCTION MIGRATION**

- **Reasons:**
  1. Isolated Staging environment has not yet been provisioned.
  2. Migrations `Stages 3–6` and Edge Function `admin-secure-ops` have `0` live execution passes.
  3. Cross-role security acceptance tests, revision persistence E2E tests, live SMTP email tests, encrypted backup restore tests, and production Auth settings (`HaveIBeenPwned`, TOTP `MFA_REQUIRED`) are incomplete.
- **Next Gate:** Owner creates the isolated Staging project per [`13_STAGING_ENVIRONMENT_REPORT.md`](./13_STAGING_ENVIRONMENT_REPORT.md), supplies `<STAGING_REF>` + test config, and grants approval to execute Staging validation (`Reports 14 & 15`).
