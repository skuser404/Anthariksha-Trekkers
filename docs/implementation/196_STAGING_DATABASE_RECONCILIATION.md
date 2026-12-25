# 196 — Staging Database Reconciliation (`uygidabjpzbcmmgwnrku`)

- **Method:** Strictly **read-only** via existing terminal Supabase CLI `3.7.0` (`--remote=uygidabjpzbcmmgwnrku --read-only`) — **zero** hosted writes, **zero** link changes, **zero** plugin usage, **zero** customer PII exposed.
- **Git HEAD:** `4ba4fa3` (`release/anthariksha-dec-2026`) — commit order verified: `e7431fb` → `8713cbf` → `909a947` → `6d9b086` → `a6c046f` → `4ba4fa3`.
- **Target Identity Confirmed:** *Anthariksha Trekkers Staging* (`uygidabjpzbcmmgwnrku`), `ap-southeast-2`, PostgreSQL `17.12`, **`prod_marker_count = 0`**, `public_tables_total = 164`, **RLS enabled on 164/164 tables** (`0` tables with RLS off), `extensions.digest(bytea,text)` present.
- **Snapshot Timestamp:** `2026-12-25T08:58:50Z`

## 1. Non-PII Row & Bucket Baseline (Staging)
- **Counts:** `treks=236`, `testimonials=1` (`approved=0`, `pending=1`), `trek_group_pictures=0`, `announcements=0`, `bookings=0`, `booking_enquiries=0`, `coupons=3`.
- **Storage Buckets (`7`):**
  - Private (`4`): `booking-documents` (10 MB, PDF), `group-pictures` (5 MB, jpeg/png/webp), `ops-evidence` (5 MB, jpeg/png/webp/pdf), `review-photos` (5 MB, jpeg/png/webp).
  - Public (`3`): `gallery-images`, `hero-images`, `trek-images` (all 5 MB, jpeg/png/webp).
- **Local `supabase/migrations/` vs remote:** `supabase migration list --linked` shows 4 `20261126` Stage 3–6 files with empty `remote` entries (migrations were applied via numbered SQL files, not `supabase db push`).

## 2. Exact Verification Evidence (`102A → 116`)

| Migration | Status (Staging) | Live Evidence (Read-Only) |
|---|---|---|
| `102` / `102A` (`ops-evidence` + `chr(0)` fix) | **`INSTALLED`** | Private `ops-evidence` bucket exists (5 MB, jpeg/png/webp/pdf); `4` `ops_evidence*` storage policies present; `fn_ops_evidence_plan_id(text)` verified via `pg_get_functiondef` — `chr(0)` call removed (comment-only mention), `IMMUTABLE`, `INVOKER`, `search_path=pg_catalog, pg_temp`, `anon=false`, `auth=true`. *(Note: `102V` returned `42501` only because CLI read-only role lacks `EXECUTE`.)* |
| `103` (review hardening + policy RPC) | **`INSTALLED`** | `get_review_submission_policy()` returns `'schema_version': 'step-103'`; `review_system_settings` row `id=1` exists (`2026-12-20T06:38:40Z`, `require_customer_login_for_reviews=false`); 3 unique indexes (`testimonials_booking_uidx`, `testimonials_user_idempotency_uidx`, `testimonials_guest_idempotency_uidx`) present; `extensions.digest` present; `submit_open_trek_review(jsonb)` exists (`md5=43174458`, `anon=true`, `auth=true`, `secdef=true`, safe `search_path`). **Note:** photo count cap expression (`> 5`) did not match the live function text (`caps_5_photos=false`) — inspect full function body before live 6-photo test. |
| `104` (review guard + body check fix) | **`MISSING`** | Leftover `testimonials_body_check` (`10..600` chars) is **still present** alongside `testimonials_body_len_chk` (`2..1200`). `fn_testimonials_guard()` lacks `permission_revoked_at` tracking and moderator revoke logic (`guard_has_perm_revoked_ts=false`, `guard_revoke_allowed=false`). `moderate_trek_review` exists without `not_public_reasons`. |
| `105` (certificate batch lockdown) | **`PARTIAL`** | `105V`: **`1/6` PASS**. Fails: `02_status_update_revoked` (authenticated still has column UPDATE on `status`/`approved_by`/`approved_at`/`dispatched_at`), `03_approval_guard_trigger` missing, `04_review_id_fk_present` missing, `05_approve_rpc_validates_email` (`rpc_flag=false`), `06_items_guard_blocks_move_to_approved` missing. |
| `106` (variant enquiry contact consent) | **`INSTALLED`** | `106V`: **`4/4` PASS (`OK_TRUE=4`)**; `customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text,boolean)` present (`md5=55570c4e`). |
| `107` (security advisor hardening) | **`MISSING`** | `107V`: **`0/2` PASS** (`mask_email` safe `search_path` missing; `0 of 7` high-traffic FK indexes present). |
| `108` (coupon diagnostics & guards) | **`MISSING`** | `108V`: **`0/4` PASS** (`discount<=subtotal` check, final math check, active partial index, and `admin_diagnose_coupon` all missing). |
| `109` (Phase 2 backend schema fixes) | **`MISSING`** | `109V`: **`0/6` PASS** (`email_campaign_recipients` `processing` check & claim cols, `group_communication_campaigns` marketing cols, `email_events.payment_id` & status check, `trg_refunds_no_overrefund` all missing). |
| `110` (review soft delete & audit) | **`MISSING`** | `testimonials.deleted_at` column does **not** exist. |
| `111` (trek transport variant pricing) | **`MISSING`** | `111V` fails: `public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)` does not exist; `treks` has no `without_transport` column. |
| `112` (booking lifecycle & MFA hardening) | **`PARTIAL`** | `112V`: **`1/7` PASS** (`booking_status_history` exists, but `fn_can_manage_trek_operations` lacks `admin_mfa_satisfied`+`aal2`, `svc_payment_record_event` lacks closed-order guard, `admin_process_cancellation` lacks finalized/history guards, `bookings` transition trigger missing, `trek_lead_plan_tokens.used_at` missing, `resolve_lead_plan_token` is `STABLE` not `VOLATILE` single-use). |
| `113` (Phase 3B finance/ops & exec KPIs) | **`MISSING`** | `113V` fails: `public.expense_categories`, `public.notification_jobs`, `public.finance_ledger_entries` do not exist. |
| `114` (Skandagiri coming soon + review fix) | **`PARTIAL`** | `114V`: **`1/5` PASS**. `skandagiri-trek-bangalore` is `coming_soon` (`open=f, bookable=f`), **but** `skandagiri` is still `available` (`open=t, bookable=t`); `moderate_trek_review` lacks `not_public_reasons`; `trg_block_unbookable_trek_enquiries` missing; `svc_payment_prepare_order` lacks `trek_not_bookable`. |
| `115` (announcements + itinerary status) | **`MISSING`** | `announcements` lacks Step 115 columns (`announcement_type`, `display_location`, `show_popup`, `show_right_alert`, `homepage_only`, `dismiss_hours`); `treks` lacks `itinerary_status`; `admin_set_trek_itinerary_status` missing. |
| `116` (operational alerts dedup + health RPC) | **`MISSING`** | `116V`: **`0/5` PASS** (`staff_notifications.dedup_key`, unique index, `_notify_staff_dedup`, `admin_system_health_snapshot`, and 3 triggers all missing). |

## 3. Critical Schema Defect Caught During Reconciliation
> [!WARNING]
> **`trek_group_pictures` uses `publication_status` (`'private'` | `'published'`), NOT `is_published`.**
> Verified directly via `information_schema.columns` & `pg_constraint` (`trek_group_pictures_publication_chk`).
> Phase 14 files [116_OPERATIONAL_ALERTS_AND_HEALTH.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116_OPERATIONAL_ALERTS_AND_HEALTH.sql), [Dashboard.jsx](../../src/admin/Dashboard.jsx), and [adminAlerts.js](../../src/lib/adminAlerts.js) reference `is_published` — **they MUST be patched to `publication_status` (`= 'published'`) before executing Step `116`!**

## 4. Review & Group Photo Workflow Database Readiness (Staging)
- **Customer review submission:** Ready at table/RPC level (`testimonials` 80+ cols, `review_system_settings`, `review_submission_rate_limits`, `review_account_cooldowns`, `trek_leaders`, `review_qr_tokens`, `submit_open_trek_review`, `get_review_submission_policy`), **blocked on Step `104`** (leftover `body` 10..600 CHECK + missing revoke timestamp logic), **Step `110`** (soft-delete audit), and **Step `114`** (`not_public_reasons` diagnostics).
- **Private review storage:** Private `review-photos` bucket (5 MB, jpeg/png/webp) + `review_photos_author_upload` (`INSERT`) & `review_photos_authorized_read` (`SELECT`) active.
- **Group photos:** `trek_group_pictures` table + private `group-pictures` bucket + `can_view_group_picture` + `list_visible_group_pictures` + 5 triggers + publish gate CHECK (`publication_status = 'published'` requires approval + consent) installed.
