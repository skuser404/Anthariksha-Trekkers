# SQL Remediation & Re-Review Report (E4) — Anthariksha Trekkers

**Remediation Date:** 2026-11-27  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`, `ap-southeast-2`)  
**Production Project (`Untouched`):** `nyeuhreixmpajemmhhwb`  
**Post-Remediation E3 Verdict:** **`GO` for E5 Staging Migration Execution**  

---

## 1. Defects Fixed in E4

| Finding | Defect Summary | Minimal Safe Fix Implemented |
|---|---|---|
| **E3-01 (`P0`)** | `submit_booking_with_coupon` (`Stage 3`) replayed any matching `client_request_id` row across caller boundaries without verifying `user_id` ownership. | Updated `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` to compare `v_existing.user_id is distinct from v_user_id` and raise SQLSTATE `42501` (`Permission denied`) if another session supplies someone else's `client_request_id`. |
| **E3-02 (`P0`)** | `public.is_admin()` (`SETUP_ALL.sql`) checked only `role = 'admin'`, ignoring `account_status = 'suspended'`, deactivated `admin_role_assignments`, and `read_only_auditor` writes across Stage 1–3 tables and `storage.objects`. | 1) Updated `public.is_admin()` in **Stage 3** to enforce `coalesce(account_status, 'active') = 'active'`.<br>2) Upgraded `public.is_admin()` in **Stage 6** Section 1 to require `p.role = 'admin' and coalesce(p.account_status, 'active') = 'active' and ara.is_active = true and ara.role_key <> 'read_only_auditor'`.<br>3) Added explicit split `FOR SELECT` (`has_admin_role(null)`) and role-scoped writer `FOR ALL` policies in **Stage 6** Section 7 for `profiles`, `bookings`, `coupon_redemptions`, `planning_requests`, `contact_messages`, `trip_categories`, `batches`, `announcements`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `park_info`, `park_trails`, `park_wildlife`, `social_links`, and `trek_guidelines`. |
| **E3-03 (`P1`)** | `open_privileged_session()` did not check `admin_role_assignments.require_mfa`, and `restore_content_revision()` lacked per-entity role isolation and `aal2` validation on restored snapshots. | Updated `open_privileged_session()` to require `aal2` whenever `(coalesce(v_require_mfa, true) or v_has_verified_mfa)`. Updated `restore_content_revision()` to verify `ps.aal_level = 'aal2'` when `require_mfa` is true and enforce `'super_admin'` only on `site_theme` restores (`content_admin` / `root_infra_admin` / `finance_admin` scoped strictly by `entity_type`). |
| **E3-04 (`P1`)** | `fn_apply_revision_payload()` could not clear `treks.offer_price` back to `NULL` via `coalesce`, and `approve_publish_request()` permitted `'finance_admin'` on `'site_theme'` or re-approving terminal states. | Updated `'treks'` write-back (`case when p_payload ? 'offer_price' then v_offer else offer_price end` + negative offer price check), blocked terminal states (`not in ('pending_approval', 'approved', 'scheduled')`), and excluded `'finance_admin'` from `site_theme` approvals. |
| **E3-05 (`P1`)** | Storage bucket size/MIME enforcement and `storage.objects` admin write policies were not upgraded to Stage 6 RBAC roles. | Added `insufficient_privilege`-guarded Stage 6 Section 7 block enforcing `5242880`-byte limit & `image/jpeg`, `image/png`, `image/webp` on `trek-images`, `gallery-images`, `hero-images` and updating `Admin images write/update/delete` policies to `public.has_admin_role(array['super_admin', 'content_admin'])`. |

---

## 2. Final Re-Reviewed SQL Script SHA-256 Checksums

| Sequence | File | SHA-256 Checksum |
|---:|---|---|
| 1 | `supabase/SETUP_ALL.sql` | `2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26` |
| 2 | `supabase/UPGRADE_PLATFORM.sql` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` |
| 3 | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` |
| 4 | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` |
| 5 | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` |
| 6 | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` |

---

## 3. Regression Test & Re-Review Result

- **Regression Test Suite (`scripts/test_p0_remediation.mjs` via `npm run test:p0`):** **`18 / 18` PASSED** (includes dedicated E4 assertions checking `Stage 3`, `Stage 6`, `FOR ALL` non-`read_only_auditor` safety, `require_mfa`, `client_request_id` ownership isolation, `site_theme` restore locks, and `storage.objects` role policies).
- **Clinical Isolation & Destructive DDL Re-Check:** `0` clinical table/function edits; `0` `DROP TABLE` / `DROP SCHEMA` / `TRUNCATE` / `DROP COLUMN` statements.
- **Final E4 Gate Decision:** **`GO`** for sequential execution onto isolated Staging project `uygidabjpzbcmmgwnrku`.
