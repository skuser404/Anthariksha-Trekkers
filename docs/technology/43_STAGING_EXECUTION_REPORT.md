# 43 — Staging Execution Report (Preflight & Owner Approval Gate)

**Date / Timestamp:** `2026-12-22T19:34:01Z` (`2026-12-23T01:04+05:30` IST)
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, PG `17.12.0.002`, `ap-southeast-2`, `ACTIVE_HEALTHY`, locally linked)
**Production Project (UNTOUCHED):** `nyeuhreixmpajemmhhwb` (PG `17.11.0.003`, shared DB w/ 7 other-app marker tables)

> [!IMPORTANT]
> **EXECUTION GATE STATUS: `BLOCKED` (Awaiting Explicit Owner Approval — §3).**
> Zero hosted SQL statements and zero Edge Function or Vercel Preview deployments were executed in this run. All starting conditions, read-only Staging schema fingerprints, and preflight checks below are **real live tool outputs**.

---

## 1. Pre-Execution Live Read-Only Staging Fingerprint (`2026-12-22 19:34:01 UTC`)

| Fingerprint Check | Live Staging Value | Interpretation |
|---|---|---|
| `prod_markers` (must be `0`) | **`0`** | Confirmed Staging DB (`uygidabjpzbcmmgwnrku`) |
| `public_table_count` / `public_rls_enabled_count` | **`164` / `164`** | **100% RLS enabled** across all 164 public tables |
| `public_function_count` | **`402`** | Baseline confirmed |
| `step68_7arg_exists` | **`true`** | Canonical Step `68` 7-arg RPC installed |
| `draft106_6arg_exists` | **`false`** | Broken 6-arg overload was never installed |
| `consent_events_exists` / `whatsapp_consents_exists` | **`true` / `false`** | Real ledger is `communication_consent_events`; `whatsapp_consents` absent |
| `step103_idx_exists` | **`true`** | Step `103` baseline installed |
| **`s102a_still_has_chr0`** | **`true`** | **`fn_ops_evidence_plan_id` STILL crashes w/ `ERROR 54000` until `102A` runs!** |
| `s104_get_my_reviews_exists` | **`false`** | `104` pending |
| `s105_cert_guard_exists` | **`false`** | `105` pending |
| `s107_mask_email_cfg` | **`null`** | `107` pending (Advisor `0011`) |
| `s108_diag_rpc_exists` | **`false`** | `108` pending |
| `s109_payment_id_col` / `is_marketing_col` / `claimed_at_col` / `refund_trig` / `rec_processing_ok` | **`0 / 0 / 0 / false / false`** | `109` pending |
| Live Staging Edge Functions (`list_edge_functions`) | `admin-secure-ops` (`v2`, `verify_jwt: true`, `ACTIVE`) | **`payment-gateway` & `whatsapp-messaging` NOT yet deployed** |
| Local `.env.staging` file | `NOT_PRESENT` | Vercel Preview env vars must be verified in Vercel Dashboard (`VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`) |

---

## 2. §3 Owner Approval Gate Package (Staging ONLY — `uygidabjpzbcmmgwnrku`)

| Order | Exact Migration Filename | Affected Tables / Functions | RLS & Grant Changes | Verification Script | Rollback & Limitations |
|---:|---|---|---|---|---|
| 1 | `102A_FIX_CHR0_RUNTIME_BUG.sql` | `fn_ops_evidence_plan_id(text)` | Preserves `anon=false, auth=true` | `102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql` | Replaces pure helper only (note: no inline 7-marker block; Staging-only) |
| 2 | `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | `testimonials`, `fn_testimonials_guard`, `submit_open_trek_review`, `moderate_trek_review`, `get_my_reviews`, `review_photos` storage policies | Hardens storage policies & moderator revoke | `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` | `104R` restores Step `103` guard (cannot recreate legacy CHECK names) |
| 3 | `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` | `certificate_batches`, `certificate_batch_items`, `admin_approve_certificate_batch` | Revokes broad `UPDATE` on `certificate_batches`; adds column grants + guard trigger + `review_id` FK | `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql` | `105R` restores broad `UPDATE` & drops trigger/FK (preserves rows) |
| 4 | `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` *(reconciled)* | Canonical Step `68` 7-arg `customer_set_enquiry_contact_channel` | Pins `search_path`; `anon=false, auth=true`; drops 6-arg overload if present | `106V_VARIANT_ENQUIRY_CONTACT_CONSENT_VERIFICATION.sql` | `106R` is non-destructive (keeps Step `68` RPC & consents) |
| 5 | `107_SECURITY_ADVISOR_HARDENING.sql` | `_mask_email_safe(text)` + 7 high-traffic FK indexes | Pins `search_path`; preserves `service_role` grant | `107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql` | `107R` drops 7 indexes & resets function config |
| 6 | `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` | `coupon_redemptions` (2 CHECKs + partial idx), `admin_diagnose_coupon(text)` | `anon=false, auth=true` (internal `_can_manage_coupons()` guard) | `108V_COUPON_DIAGNOSTICS_VERIFICATION.sql` | `108R` drops RPC, idx, 2 CHECKs only |
| 7 | `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` | `email_campaign_recipients`, `group_communication_campaigns`, `email_events`, `refunds` (`trg_refunds_no_overrefund`) | `fn_refunds_guard_cumulative_total` revoked from `public, anon, authenticated` | `109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql` | `109R` drops new columns/index/trigger (**snapshot before rolling back**) |

**Backup status before execution:** Confirm Supabase Staging PITR/snapshot timestamp in Dashboard before running Step 1. No Production SQL will be executed.
