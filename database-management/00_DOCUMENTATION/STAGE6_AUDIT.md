# Stage 6 Audit — Enterprise Administration, RBAC & Security Controls

**Stage Source:** [`supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`](../supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql)  
**Migration Wrapper:** [`sql/06_STAGE6_MIGRATION.sql`](./sql/06_STAGE6_MIGRATION.sql) (`MIGRATION — manual approval required`)  
**Verification Script:** [`sql/06_STAGE6_VERIFICATION.sql`](./sql/06_STAGE6_VERIFICATION.sql) (`READ ONLY`)  
**Current Staging Status:** **`BLOCKED` / `REQUIRES MANUAL APPROVAL` (All 13 tables, 9 new functions, 1 trigger, and RBAC policy split currently missing on Staging)**

---

## 1. Expected Inventory (13 New Tables, 9 New Functions + Upgraded `is_admin()`, 1 Trigger, 31 Split Policies)

- **Tables (`13`):** `admin_role_assignments`, `visual_pages` (`4` seeded pages), `content_revisions`, `publish_requests`, `site_themes`, `privileged_sessions`, `security_incidents`, `email_settings` (singleton `id=1`, `secret_manager_ref`), `email_templates` (`4` seeded templates), `email_delivery_logs`, `cloud_migration_plans`, `backup_policies` (singleton `id=1`), `backup_records`.
- **Functions (`10` active in Stage 6 scope):** `has_admin_role(text[])`, upgraded `is_admin()`, `fn_publish_requests_guard()`, `fn_apply_revision_payload(text, text, jsonb)` (internal only), `approve_publish_request(uuid, text, text)`, `restore_content_revision(uuid)`, `open_privileged_session(text)`, `validate_privileged_session(uuid)`, `revoke_privileged_session(uuid)`, `inspect_database_readiness()`, plus revoking `PUBLIC, anon, authenticated` on Stage 1/3 `handle_new_user()`.
- **Trigger:** `trg_publish_requests_guard` (`BEFORE INSERT OR UPDATE ON public.publish_requests`) forcing dual approval on high-risk entities and rejecting status tampering (`SQLSTATE 42501`) outside `approve_publish_request()`.

---

## 2. Critical Dependencies & Operational Safeguards

1. **Strict Prerequisite Order:** Stage 6 drops and splits policies across Stage 1, 2, 3, **Stage 4**, AND **Stage 5** tables. **`06_STAGE6_MIGRATION.sql` enforces a preflight `DO` check and aborts cleanly if ANY Stage 1–5 table is missing.**
2. **Administrator Bootstrap Rule (Zero Invented Admins):** Stage 6 inserts into `admin_role_assignments` ONLY from existing active rows in `public.profiles where role = 'admin' and coalesce(account_status, 'active') = 'active'`. Because Staging currently has `profiles_admin_count = 0`, `admin_role_assignments` starts empty. **Do not invent fake admins in SQL.** When onboarding a legitimate Staging administrator later, follow the explicit operator procedure (create user via Supabase Auth -> set `public.profiles (id, email, role = 'admin', account_status = 'active')` -> insert `public.admin_role_assignments (user_id, role_key = 'super_admin', is_active = true, require_mfa = true)` with verified MFA).
3. **Storage Ownership Boundary:** `storage.objects` is owned by `supabase_storage_admin`, so `06_STAGE6_MIGRATION.sql` lines updating `storage.buckets`/`storage.objects` safely emit a `NOTICE` if `postgres` lacks ownership. The 3 public image buckets already have 5 MB + JPEG/PNG/WebP limits; tightening `"Admin images *"` policies strictly to `content_admin`/`super_admin` on `storage.objects` should be verified in Supabase Storage UI or via privileged migration if needed.
4. **Privilege Hardening Dependency:** Because `pg_default_acl` grants `anon` `EXECUTE` on newly created functions (`fn_publish_requests_guard()`, `has_admin_role()`, etc.) and full table rights on the 13 new tables, **Remediation `09` MUST follow Stage 6 immediately**.
