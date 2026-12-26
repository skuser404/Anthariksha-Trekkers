# 197 — Production Database Reconciliation (`nyeuhreixmpajemmhhwb`)

- **Method:** Strictly **read-only** via existing terminal Supabase CLI `3.7.0` (`--remote=nyeuhreixmpajemmhhwb --read-only`) — **zero** hosted writes, **zero** link changes, **zero** Production modifications, **zero** customer PII exposed.
- **Target Identity Confirmed:** *Anthariksha Trekkers's Project* (`nyeuhreixmpajemmhhwb`), `ap-southeast-2`, PostgreSQL `17.11`, **shared database (`prod_marker_count = 7`: `attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`)**, `public_tables_total = 110`, **RLS enabled on 110/110 tables**, `extensions.digest(bytea,text)` present.
- **Snapshot Timestamp:** `2026-12-25T08:58:54Z`

## 1. Non-PII Row & Bucket Baseline (Production)
- **Counts:** `treks=29`, `testimonials=4` (`approved=3`, `pending=1`), `trek_group_pictures=0`, `announcements=0`, `bookings=1`, `booking_enquiries=1`, `coupons=1`, `trek_leaders=5`, `review_qr_tokens=0`.
- **Storage Buckets (`6` — no `ops-evidence`):**
  - Private (`3`): `booking-documents` (10 MB, PDF), `group-pictures` (5 MB, jpeg/png/webp), `review-photos` (5 MB, jpeg/png/webp).
  - Public (`3`): `gallery-images`, `hero-images`, `trek-images` (all 5 MB, jpeg/png/webp).
- **Schema Delta vs Staging:** `61` Staging tables are **absent** from Production (including `booking_tickets`, `campaign_trek_packages`, `certificate_batches`, `communication_*`, `customer_grievances`, `departure_incidents`, `google_integration_configs`, `homestays`, `payment_gateway_*`, `research_*`, `seasonal_campaigns`, `staff_notifications`, `trek_lead_*`, `whatsapp_settings`).

## 2. Critical Finding — `REVIEW_ROLLOUT/01` Is Already Installed on Production
Live `pg_get_functiondef` and table checks prove Production **already has** the Revision 2 review submission rollout package:
- `get_review_submission_policy()` returns **`'schema_version': 'prod-review-103'`** (`md5=02fb129a`; Staging is `'step-103'`, `md5=96bfb9ab`).
- `review_system_settings` row `id=1` exists (`updated_at: 2026-12-21T04:36:10Z`, `require_customer_login_for_reviews=false`).
- `submit_open_trek_review(jsonb)` exists (`md5=3f0a79f6`, `anon=true`, `auth=true`, `secdef=true`, safe `search_path`, **`uses_ext_digest=true`, `has_photos=true`, `caps_5_photos=true`, `has_ratelimit=true`**).
- `testimonials_body_check` (`10..600`) was **already removed** on Production (only `testimonials_body_len_chk` `2..1200` remains).
- `fn_testimonials_guard()` **already includes** `permission_revoked_at` tracking (`guard_has_perm_revoked_ts=true`).
- All 3 idempotency unique indexes exist (`testimonials_booking_uidx`, `testimonials_user_idempotency_uidx`, `testimonials_guest_idempotency_uidx`).
- Private `review-photos` bucket exists with `review_photos_author_upload:INSERT` and `review_photos_authorized_read:SELECT`.
- **Remaining Production Review Hardening Gap:** `testimonials_admin_write:ALL` still exists (Staging replaced this with `testimonials_editorial_insert:INSERT`; optional `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` not applied); `deleted_at` (Step 110) and `moderate_trek_review` diagnostics (Step 114) are absent.

> [!IMPORTANT]
> **Do NOT blindly re-run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` on Production** without first checking why `01` was already applied on `2026-12-21` and verifying the deployed Production frontend (`main`) matches the RPC contract!

## 3. Production Migration Reconciliation (`102A → 116`)

| Migration | Status (Production) | Live Evidence (Read-Only) |
|---|---|---|
| `102` / `102A` (`ops-evidence`) | **`NOT APPLICABLE`** (Staging-only) | `ops-evidence` bucket absent (`0` policies); `fn_ops_evidence_plan_id` absent; Trek Lead ops suite (`trek_lead_*`) not installed on Prod. |
| `103` (review hardening + policy RPC) | **`DIVERGED`** (`prod-review-103`) | Equivalent capabilities installed via `REVIEW_ROLLOUT/01` (`schema_version='prod-review-103'`, `caps_5_photos=true`, `extensions.digest=true`). Different MD5 vs Staging (`02fb129a` vs `96bfb9ab`). |
| `104` (review guard + body fix) | **`DIVERGED`** (core fixes present) | Production already dropped `10..600` body check and has `permission_revoked_at=true` (ahead of Staging!), though `moderate_trek_review` differs from Staging Step 104 (`md5` not equal). |
| `105` (certificate batch lockdown) | **`MISSING`** | `public.certificate_batches` table does not exist. |
| `106` (variant enquiry contact consent) | **`MISSING`** | `customer_set_enquiry_contact_channel` and `customer_submit_booking_enquiry_variant` do not exist. |
| `107` (security advisor hardening) | **`MISSING`** | Staging-oriented advisor patch not deployed (no Prod equivalent recorded). |
| `108` (coupon diagnostics & guards) | **`MISSING`** | `public.coupon_redemptions` exists (Stage 3), but `admin_diagnose_coupon(text)` does not exist. |
| `109` (Phase 2 backend schema fixes) | **`MISSING`** | `email_campaign_recipients` exists (older schema), not verified with Step 109 columns; no Prod execution performed. |
| `110` (review soft delete & audit) | **`MISSING`** | `testimonials.deleted_at` does not exist. |
| `111` (trek transport variant pricing) | **`MISSING`** | `fn_resolve_trek_variant_price` & `campaign_trek_packages` do not exist; `treks` has no `availability_status` column. |
| `112` (booking lifecycle & MFA hardening) | **`MISSING`** | `booking_status_history` exists, but `svc_payment_record_event` and `customer_submit_booking_request` do not exist. |
| `113` (Phase 3B finance/ops & exec KPIs) | **`MISSING`** | `expense_categories`, `notification_jobs`, `finance_ledger_entries`, and `admin_executive_dashboard_kpis` do not exist. |
| `114` (Skandagiri coming soon + review fix) | **`MISSING`** | `skandagiri` has `is_active=true, is_open=true` (`availability_status` column missing); `moderate_trek_review` lacks `not_public_reasons`. |
| `115` (announcements + itinerary status) | **`MISSING`** | `announcements` lacks Step 115 columns; `treks` lacks `itinerary_status`. |
| `116` (operational alerts dedup + health RPC) | **`MISSING`** | `public.staff_notifications` (Step 68) does **not** exist on Production. |

## 4. Review & Group Photo Workflow Database Readiness (Production)
- **Customer reviews:** Live schema supports submission, 5-photo cap, rate limiting, SHA-256 hashing (`extensions.digest`), 3 approved + 1 pending reviews preserved, private `review-photos` bucket with RLS policies.
- **Group photos:** `trek_group_pictures` table (0 rows), private `group-pictures` bucket, `can_view_group_picture`, `list_visible_group_pictures`, and publish-gate CHECK (`publication_status = 'published'`) all exist.
- **Booking/Payment baseline:** `customer_submit_booking_enquiry` (16-arg) and `customer_request_cancellation` exist; `quoted`, `variant`, `request`, and `payment-gateway` DB tables/RPCs do **not** exist yet.
