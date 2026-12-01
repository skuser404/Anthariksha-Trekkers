# Staging Database Migration Preparation & Gate Report — Anthariksha Trekkers

**Preparation Date:** 2026-11-26  
**Phase:** Phase D — Migration Plan & Gate (`PREPARED — NOT YET EXECUTED`)  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, Postgres `17.12.0.002`)  
**Production Project (`STRICTLY UNTOUCHED`):** `nyeuhreixmpajemmhhwb`  
**Excluded Unrelated Project:** `flvnsahhclwqkonvmplu`

---

## 1. Gate Status

> **STOP GATE ACTIVE:** Zero DDL or DML statements have been executed on `uygidabjpzbcmmgwnrku` or `nyeuhreixmpajemmhhwb`. Per Part 17 Phase D rules, this report documents the validated execution sequence, pre-run safety checks, storage/seed caveats, and rollback plan prior to requesting explicit owner approval for **Phase E (Staging SQL Execution)**.

---

## 2. Safety & Clinical Isolation Scan (Observed Static Verification)

Scanning `supabase/SETUP_ALL.sql`, `supabase/UPGRADE_PLATFORM.sql`, and `supabase/migrations/20261126_stage3..stage6.sql`:
- **Clinical object isolation:** `0` references to `fn_attendance_audit`, clinical `attendance`, `patient`, or `clinic` objects.
- **Destructive DDL check:** `0` `DROP TABLE` or `TRUNCATE` statements across all 6 scripts (`DROP POLICY IF EXISTS` is used strictly before idempotent `CREATE POLICY` replacements on Anthariksha-owned tables).
- **Hardcoded project ref check:** Project ref `nyeuhreixmpajemmhhwb` appears **only** inside `--` header comments in Stage 3–6 files; `flvnsahhclwqkonvmplu` does not appear anywhere.
- **Phase B local SQL hardening:** Stage 6 Section 7 now overrides Stage 4 & Stage 5 shared `FOR ALL` admin policies (`marketing_suppression_list`, `guardian_consents`, `privacy_requests`, `destinations`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`) with split `SELECT` (`has_admin_role(null)`) and writer-only `FOR ALL` (`has_admin_role(array[...])`) policies, plus `has_admin_role(null)` on `user_legal_acceptances`, `user_marketing_preferences`, and `cookie_consent_logs` admin `SELECT` policies.
- **Automated validation (`npm run test:p0`):** `16 / 16` tests passed after the final Phase B edits (`npm run build:production` built cleanly with `0` `.map` files in `17.24s`).

---

## 3. Validated Sequential Execution Order (Phase E — Pending Approval)

Because `uygidabjpzbcmmgwnrku` is an empty database (`public_tables = 0`, `storage_policies = []`, `pgcrypto_installed = true`), scripts **must** execute in this strict dependency order:

| Step | Script | Role / Scope | Key Objects Created / Modified | Current Status |
|---|---|---|---|---|
| **1** | `supabase/SETUP_ALL.sql` | Base schema & 28 treks | `profiles`, `treks`, `bookings`, `audit_log`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines`; storage buckets (`trek-images`, `gallery-images`, `hero-images`) + 4 `storage.objects` policies; `is_admin()` helper; seed treks & terms. | **Prepared — Not Run** |
| **2** | `supabase/UPGRADE_PLATFORM.sql` | Phase 2 catalog & lead tables | `trip_categories`, `planning_requests`, `contact_messages`; `badge`, `rating` columns on `treks`. | **Prepared — Not Run** |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | Auth profiles, bookings & pricing | `handle_new_user()`, `fn_profiles_guard` + `trg_profiles_guard`, `coupons`, `coupon_redemptions`, `fn_bookings_guard` + `trg_bookings_guard`, `preview_booking_pricing()`, `submit_booking_with_coupon()`. | **Prepared — Not Run** |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | Privacy & consent architecture | `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `unsubscribe_marketing_email()`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`, user export/privacy RPCs. | **Prepared — Not Run** |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | Public CMS extensions | `site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`; `testimonials` moderation columns & public read policy. | **Prepared — Not Run** |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | Enterprise RBAC, revisions, dual approval, MFA sessions, backup & Stage 4/5 split RLS | `admin_role_assignments`, `has_admin_role()`, `visual_pages`, `content_revisions`, `publish_requests` (+ dual-approval trigger `fn_publish_requests_guard`), `fn_apply_revision_payload()`, `restore_content_revision()`, `site_themes`, `email_settings`, `email_delivery_logs`, `privileged_sessions`, `open_privileged_session()` (`aal2` enforced), `backup_policies`, `backup_records`, `inspect_database_readiness()`, Section 7 split RLS overrides. | **Prepared — Not Run** |

---

## 4. Known Operational Caveats Requiring Owner Action During Phase E

1. **Initial Super Admin Bootstrap:** `uygidabjpzbcmmgwnrku` currently has `0` auth users (`auth.users = 0`). Stage 6 bootstraps `super_admin` rows only for pre-existing `profiles.role = 'admin'` users. Therefore, during Phase E/G onboarding, create the initial Staging admin account via signup (with owner approval), set `profiles.role = 'admin'` (via service/SQL admin action, bypassing `trg_profiles_guard` safely as `postgres`), and ensure a matching `admin_role_assignments (role_key = 'super_admin', is_active = true)` row is inserted.
2. **Storage Policy Verification (`SETUP_ALL.sql:533-570`):** `SETUP_ALL.sql` wraps `storage.objects` policy creation in `exception when insufficient_privilege`. If MCP SQL execution lacks ownership of `storage.objects` in the new Staging project, those 4 policies (`Public images read`, `Admin images write`, `Admin images update`, `Admin images delete`) must be verified via `pg_policies` right after Step 1 and added via Storage UI / elevated migration if skipped.
3. **Seeded `terms_documents` Override (`GAP-07`, `SETUP_ALL.sql:694-698`):** Running `SETUP_ALL.sql` seeds 3 published rows (`terms`, `cancellation`, `privacy`) into `terms_documents`, which `LegalDocumentLayout.jsx` renders instead of `complianceConfig.js` structured drafts. Coordinate legal content review before Production promotion, and validate `terms_documents` vs `complianceConfig.js` explicitly during Phase G Staging testing.

---

## 5. Rollback & Recovery Strategy

1. **Pre-Migration Safety:** `uygidabjpzbcmmgwnrku` starts from zero user data (`0` tables, `0` users), so any syntax/dependency failure mid-Stage during initial Staging provisioning is cleanly recoverable without Production impact.
2. **Per-Stage Transaction Discipline:** Each Stage migration (`apply_migration` or single-transaction SQL execution) commits atomically; partial statement errors roll back the failing Stage cleanly.
3. **Emergency Staging Reset (Owner-Approved Only):** Because Staging is an isolated fresh project (`uygidabjpzbcmmgwnrku`), failed Stage experiments prior to Staging UAT sign-off can be recovered via forward-fix SQL migration or controlled Staging schema reset without touching `nyeuhreixmpajemmhhwb`.
4. **Content Publish Rollback:** Once Stage 6 is live, accidental CMS/Theme/Visual Page publishes roll back via `restore_content_revision(revision_id)` after re-authentication/MFA step-up.

---

## 6. Next Gate Verification (Unlocks Upon Approval)

Upon explicit owner approval for **Phase E**, this report will be updated in place with:
- Exact execution outcome (`PASS/FAIL`), duration, and error log (if any) per Stage 1–6
- Verified `pg_tables`, `pg_policies` (including `storage.objects`), `pg_proc`, and `pg_trigger` counts on `uygidabjpzbcmmgwnrku`
- `get_advisors(security)` post-migration scan result

Reports **`26_STAGING_EDGE_DEPLOYMENT_AND_SECRETS.md`** through **`31_FINAL_GO_NO_GO_SIGN_OFF.md`** remain intentionally uncreated / pending until Phases E, F, G, and Cutover planning execute with live verified evidence.
