# 202 — Staging Migration Verification Report (`uygidabjpzbcmmgwnrku`)

- **Date:** `2026-12-25`
- **Scope:** Post-reconciliation baseline verification (read-only — no new migrations executed in Phase 15 due to backup gate in Report `201`).

## 1. Current Live Verification Results (Staging `uygidabjpzbcmmgwnrku`)

| Script | Result | Details |
|---|---|---|
| `102V` | `42501` under read-only CLI role | Verified via `pg_get_functiondef` + `storage.buckets` + `pg_policies`: **`INSTALLED`** (`chr(0)` removed, 4 `ops_evidence*` policies, private 5 MB bucket). |
| `103V` | `42501` under read-only CLI role | Verified via `pg_proc`/`pg_indexes`: **`INSTALLED`** (`schema_version='step-103'`, `extensions.digest=true`, 3 idempotency indexes). **Gap:** server-side `> 5` photo cap arrives with Step `104`. |
| `104V` | `42501` under read-only CLI role | Verified via `pg_constraint`/`pg_proc`: **`MISSING`** (leftover `testimonials_body_check` `10..600` present; `permission_revoked_at=false`). |
| `105V` | **`1/6` PASS** | **`PARTIAL`** — 5 column/trigger/FK/RPC guards missing. |
| `106V` | **`4/4` PASS** | **`INSTALLED`**. |
| `107V` | **`0/2` PASS** | **`MISSING`** (`mask_email` `search_path`, `0/7` FK indexes). |
| `108V` | **`0/4` PASS** | **`MISSING`** (coupon math CHECKs, index, `admin_diagnose_coupon`). |
| `109V` | **`0/6` PASS** | **`MISSING`** (`email_campaign_recipients`, `email_events`, refund guard trigger). |
| `110V` | `testimonials.deleted_at` absent | **`MISSING`**. |
| `111V` | `_booking_quote_variant` absent | **`MISSING`**. |
| `112V` | **`1/7` PASS** | **`PARTIAL`** (only `booking_status_history` present; AAL2 MFA gate & single-use lead tokens missing). |
| `113V` | `expense_categories` absent | **`MISSING`**. |
| `114V` | **`1/5` PASS** | **`PARTIAL`** (`skandagiri` still `available/open=t/bookable=t`). |
| `115V` | `admin_set_trek_itinerary_status` absent | **`MISSING`**. |
| `116V` | **`0/5` PASS** | **`MISSING`** (patched locally for `publication_status`!). |

## 2. Existing Data Preservation Check
- `treks=236`, `testimonials=1` (`pending=1`, `approved=0`), `bookings=0`, `booking_enquiries=0`, `coupons=3`, `trek_group_pictures=0`, `announcements=0`.
- **Zero customer rows modified or deleted.**
