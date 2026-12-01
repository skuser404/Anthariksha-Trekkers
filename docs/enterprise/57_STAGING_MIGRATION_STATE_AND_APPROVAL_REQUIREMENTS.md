# Staging Migration State & Approval Requirements — Anthariksha Trekkers

**Audit Date:** 2026-11-27  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`, PostgreSQL `17.12`)  
**Production Project (`DENYLISTED / Out of Scope`):** `nyeuhreixmpajemmhhwb`

---

## 1. Staging Migration State Summary (API Evidence vs. Catalog Verification)

Per Round 4 read-only PostgREST `limit=0` probe (`docs/enterprise/55_ROUND4_INDEPENDENT_REVIEW.md` §2):
- **Present (`21` of `49` expected tables, HTTP `200` via PostgREST schema cache):** All tables from **Stage 1 (`16`)**, **Stage 2 (`3`)**, and **Stage 3 (`2`)**.
- **Missing (`28` of `49` expected tables, HTTP `404 / PGRST205`):** All tables from **Stage 4 (`7`)**, **Stage 5 (`8`)**, and **Stage 6 (`13`)**.
- **Critical Evidentiary Limitation:** A PostgREST schema-cache probe does **NOT** prove PostgreSQL catalog completeness. PostgREST returned `401 Secret API key required` on `/` so functions, triggers, `pg_default_acl`, `relacl` grantors, sequences (`audit_log_id_seq`), `relrowsecurity`, and legacy policies remain **catalog-unverified** until [`52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql) and [`55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql`](../../supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql) run in Staging SQL Editor or `psql` (`BEGIN TRANSACTION READ ONLY ... ROLLBACK`).

---

## 2. Complete 49-Table Stage Ownership & Presence Matrix

| Stage | Table Count | Expected Tables | API Probe State | Dependency & App Impact |
|---|---:|---|---|---|
| **Stage 1 (`SETUP_ALL.sql`)** | `16` | `profiles`, `treks`, `bookings`, `audit_log`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines` | `16 / 16` Present *(API-visible only)* | Core site catalogue, bookings, admin auth gate, audit log (`audit_log_id_seq`). Note: Staging also showed `anon` `SELECT` (`200`) on `profiles` & `bookings`. |
| **Stage 2 (`UPGRADE_PLATFORM.sql`)** | `3` | `trip_categories`, `planning_requests`, `contact_messages` | `3 / 3` Present *(API-visible only)* | Search tabs, Dream Trip Planner, Contact inbox. Depends on Stage 1 `treks` & `is_admin()`. |
| **Stage 3 (`20261126_stage3_...`)** | `2` | `coupons`, `coupon_redemptions` *(plus `profiles` & `bookings` cols, `preview_booking_pricing`, `submit_booking_with_coupon`, guards)* | `2 / 2` Tables Present *(Functions catalog-unverified)* | Customer profile editing (`ProfilePage`), `/my-bookings`, Coupons Manager, atomic RPC booking/coupon redemption. Depends on Stage 1 `profiles`, `bookings`, `treks`. |
| **Stage 4 (`20261126_stage4_...`)** | `7` | `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings` | **`0 / 7` Present (MISSING)** | Privacy Dashboard (`/privacy`), Cookie Consent persistence, Legal acceptance tracking, Unsubscribe (`/unsubscribe`), `export_my_data()`. Depends on `auth.users`, `public.is_admin()`, Stage 3 `profiles`/`bookings`. |
| **Stage 5 (`20261126_stage5_...`)** | `8` | `site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners` | **`0 / 8` Present (MISSING)** | Public CMS (`src/lib/cms.js`), structured tariffs, trek itineraries, moderated testimonials, FAQ/About/Offers CMS. Depends on Stage 1 `treks`, `testimonials`, `gallery_images`, `is_admin()`. |
| **Stage 6 (`20261126_stage6_...`)** | `13` | `admin_role_assignments`, `visual_pages`, `content_revisions`, `publish_requests`, `site_themes`, `privileged_sessions`, `security_incidents`, `email_settings`, `email_templates`, `email_delivery_logs`, `cloud_migration_plans`, `backup_policies`, `backup_records` | **`0 / 13` Present (MISSING)** | Multi-role admin RBAC (`has_admin_role`), Theme Studio, Revisions & Dual-Approval workflows, MFA Step-Up sessions, SMTP metadata/logs, Backup manifests, AND drops legacy broad `*_admin_all` policies on Stage 1–5 tables! Depends strictly on **Stages 1–5** (`site_settings`, `destinations`, `compliance_settings`, `coupons`, `treks`, `profiles`). |

---

## 3. Risks of Applying Each Missing Stage (Why Separate Explicit Authorization Is Mandatory)

1. **Stage 4 Risk (`Privacy & Compliance`):** Creates 7 compliance tables and 2 `SECURITY DEFINER` RPCs (`unsubscribe_marketing_email`, `export_my_data`). Low schema disruption (additive only), but creates PII-bearing tables inheriting Staging's current broad `pg_default_acl` (`anon=arwdDxtm`, `authenticated=arwdDxtm`) until least-privilege remediation executes immediately afterward.
2. **Stage 5 Risk (`Public CMS Architecture`):**
   - Extends `public.treks` (`publication_status`, `slug`, `featured`) and `public.testimonials` (`moderation_status` defaulting to `'pending'`).
   - **Important Policy Behavioral Change:** `testimonials_public_read` (`Stage 5:264`) replaces Stage 1's policy and filters **`is_published = true AND moderation_status = 'approved'`**! Existing Staging testimonials default to `moderation_status = 'pending'`, so public reviews will stop displaying on `/` until approved (`moderation_status = 'approved'`).
3. **Stage 6 Risk (`Enterprise RBAC & Admin Control Centre`):**
   - **Admin Access Cutover:** Replaces `is_admin()` (`Stage 6:74-91`) to require an active row in `admin_role_assignments` (`ara.is_active = true AND ara.role_key <> 'read_only_auditor'`). It auto-bootstraps active `profiles.role = 'admin'` rows as `'super_admin'` (`Stage 6:41-45`), **but any admin user with `require_mfa = true` (default) will be required to hold an `aal2` MFA session for step-up actions** (`open_privileged_session`).
   - **Drops Legacy Broad Policies:** Removes `*_admin_all` across Stage 1–5 tables and splits read (`has_admin_role(null)`) vs. write policies (`has_admin_role(array[...])`). Note: `Stage 6:1289-1321` updates `storage.buckets` and `storage.objects` policies (tolerating `insufficient_privilege` via notice if SQL Editor lacks storage ownership).
   - **Sequence Sensitivity:** Must apply strictly in order: **`Stage 4` -> `Stage 5` -> `Stage 6`**, then run **Read-Only Inventory (`52` + `55`)** -> **Pre-Change Baseline Snapshots** -> **Least-Privilege Remediation** -> **Verification**.

---

## 4. Required Explicit Owner Approvals (No Self-Authorization Permitted)

Executing this workflow against Staging `uygidabjpzbcmmgwnrku` requires **two separate explicit authorizations**:
1. **Authorization A — Read-Only Staging Inventory (Current Unblocker):** Written approval to run `52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql` + `55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql` on `uygidabjpzbcmmgwnrku` (one query at a time in SQL Editor or inside `BEGIN TRANSACTION READ ONLY; ... ROLLBACK;` in `psql`) and export CSVs.
2. **Authorization B — Apply Missing Stages 4 → 5 → 6:** Separate explicit written approval to execute `20261126_stage4_privacy_consent_compliance.sql`, `20261126_stage5_public_cms_architecture.sql`, and `20261126_stage6_enterprise_admin_control_centre.sql` on Staging `uygidabjpzbcmmgwnrku` (and verify admin bootstrap + testimonial moderation state), followed by fresh `52` + `55` baseline export before least-privilege remediation can be reviewed for execution authorization.
