# Round 5 Review: RLS Enforcement, Sequences, Non-Regression Guards & Extensions (`H1`, `H2`, `M1`, `L5`, `8A–8D`)

**Document ID:** `60_RLS_SEQUENCE_AND_EXTENSION_SECURITY_REVIEW.md`  
**Date:** 2026-11-27  
**Target Staging:** `uygidabjpzbcmmgwnrku` | **Production (`Untouched`):** `nyeuhreixmpajemmhhwb`  

---

## 1. Repository Non-Regression Guards (`8A`, `8B`)

Prior to Round 5, re-running `supabase/SETUP_ALL.sql` or `supabase/UPGRADE_PLATFORM.sql` after Stages 3–6 could silently resurrect Stage 1 `is_admin()` (`GRANT EXECUTE ... TO anon`, missing RBAC), Stage 1 `handle_new_user()`, permissive `bookings_anon_insert` (`WITH CHECK (true)`), or broad Stage 1/2 `*_admin_all` / `*_admin_write` policies.

| Guarded Object(s) | File | Exact Non-Regression Guard Added |
|---|---|---|
| `public.is_admin()` + `GRANT EXECUTE` | `supabase/SETUP_ALL.sql` | Guarded on `to_regclass('public.admin_role_assignments') is null` AND absence of Stage 3 `profiles.account_status`; retains `search_path = public, pg_catalog, pg_temp` and revokes `PUBLIC`/`anon` on fresh runs. |
| `public.handle_new_user()` | `supabase/SETUP_ALL.sql` | Guarded on absence of Stage 3 `profiles.auth_provider`; revokes `PUBLIC, anon, authenticated`. |
| `bookings_anon_insert` | `supabase/SETUP_ALL.sql` | Guarded on `to_regclass('public.coupons') is null` AND absence of `public.submit_booking_with_coupon`. |
| `treks_public_read`, `testimonials_public_read` | `supabase/SETUP_ALL.sql` | Guarded on absence of Stage 5 `treks.publication_status` / `testimonials.moderation_status`. |
| All 16 Stage 1 admin policies + 3 Storage admin policies | `supabase/SETUP_ALL.sql` | Guarded on `to_regclass('public.admin_role_assignments') is null`. |
| `cats_admin_all`, `plan_admin_all`, `contact_admin_all` | `supabase/UPGRADE_PLATFORM.sql` | Guarded on `to_regclass('public.admin_role_assignments') is null`. |

Verified that [`scripts/test_p0_remediation.mjs`](../../scripts/test_p0_remediation.mjs) preserves `public.profiles` creation order prior to `public.is_admin()` and `profiles_admin_read` while enforcing all guards.

---

## 2. Legacy Broad Policy Elimination (`H1`) & RLS-Before-Write (`H2`)

- **H1:** Remediation Section 0 fails before making any change if any of the **31 legacy broad Stage 1–5 admin policies** replaced by Stage 6 (`bookings_admin_all`, `coupons_admin_all`, `coupon_redemptions_admin_all`, `treks_admin_all`, `plan_admin_all`, `contact_admin_all`, etc.) remain present. `bookings_anon_insert` is explicitly dropped in Section 2B (`DROP POLICY IF EXISTS bookings_anon_insert ON public.bookings;`) and asserted absent in Section 6; Verification Query 7 asserts all **32** legacy policies show `PASS: ABSENT`.
- **H2:** Remediation Section 0 asserts `c.relrowsecurity = true` AND `policy_count > 0` across **all 49 tables** before modifying privileges, preventing least-privilege grants from exposing any unprotected table.

---

## 3. Sequence Security (`M1`, `8D`)

Repository inventory across all 6 migrations confirmed exactly **one** sequence in `public`: `public.audit_log_id_seq` (`SETUP_ALL.sql:151`, `id bigserial primary key`).
- **Existing Sequence (`Section 3B`):** Revokes all privileges on `public.audit_log_id_seq` from `PUBLIC, anon, authenticated`; grants **`USAGE` only** (no `SELECT` or `UPDATE`, preventing `setval` tampering or sequence state snooping) to `authenticated` (required for `audit_log` inserts by admins under `SECURITY INVOKER` RLS); grants `ALL` to `postgres, service_role`.
- **Future Sequences (`Section 4C`–`4D`):** Cleans `defaclobjtype = 'S'` both globally (if present) and `IN SCHEMA public` for `postgres` (and `supabase_admin` when permitted).
- **Verification:** Query 2C and Query 9 check `24_audit_log_sequence_least_privilege` plus Section 6.5 pre-commit assertion verify exact `USAGE` boundaries.

---

## 4. Lead Submission Column Scoping (`L5`)

Inspected actual client callers [`src/components/PlanTrip.jsx`](../../src/components/PlanTrip.jsx#L61-L82) (`planning_requests`) and [`src/components/ContactSection.jsx`](../../src/components/ContactSection.jsx#L34-L40) (`contact_messages`): neither inserts `id`, `status`, or `created_at`, and neither appends `.select()`.
- Remediation Section 3 now scopes `anon` `INSERT` exclusively to user submission columns (`excluding id, status, created_at`), preventing anonymous callers from forging `status = 'closed'` or explicit primary keys via direct PostgREST `INSERT` while keeping `PlanTrip.jsx` and `ContactSection.jsx` operational without API changes.

---

## 5. Extension & Dependency Review (`M2`)

Repository SQL uses exactly **one** extension: `pgcrypto` (`SETUP_ALL.sql:22`, `gen_random_uuid()` / `digest()` in PG 17). None of the 17 application functions invoke unqualified extension functions inside their `pg_catalog, pg_temp` search path. Any planned future extension installation (e.g., PostGIS) must follow the post-install `M2` SOP in [`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md#L218-L229).
