# Anthariksha Trekkers — Authoritative Staging Execution Plan

> **Target Environment:** STAGING ONLY (`uygidabjpzbcmmgwnrku`)
> **Production Policy:** Never connect to or run any script below on Production (`<production-ref>`).
> **Prerequisite Baseline:** Assumes Stage 1 + IAM + Gallery (`13`, `17`), Ledger/Reporting (`33`, `43`, `62`), Campaign/Coupons/Lifecycle (`50`, `52`), Research Seed (`55`), Coupon/Booking/Departure flow (`66`, `68`, `70`, `72`). Missing items are flagged by `01_STAGING_PREFLIGHT.sql`.

---

## 1. Dependency Matrix & Execution Graph

| Order | Migration / Script | Reconciled Prerequisites | Required / Conditional | Primary Guard | Rollback |
|---|---|---|---|---|---|
| 1 | `01_STAGING_PREFLIGHT.sql` | None (read-only) | **Required** | Pure `SELECT` | N/A |
| — | `MANUAL_CLEANUP_COMMANDS.sql` (`[A1]`, `[C1]`, `[D1]`) | Only if `01_` flags Step 84 conflict = `true` | Conditional | Preserves Step 17 gallery rule | Backup snapshot |
| 2 | `02_STEP54_FIX.sql` | Steps `50`, `52` | **Required** | Single `DO $$` block; preserves frozen priority trips & `204` `research_import` drafts | `02R_STEP54_ROLLBACK.sql` |
| 2v | `53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` | Step 54 | **Required** | Read-only `V-01`..`V-13` | N/A |
| 3 | `03_STEP64_FIX.sql` | Steps `43`, `50`, `62` + `audit_log` owner sign-off | **Optional** | Reconciles `kudremukh` (`2000 -> 4499`) and `coorg` (`7997 -> 6999`) only when exact unmatched values exist | `03R_STEP64_ROLLBACK.sql` |
| 4 | `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` | Step `55` | Conditional (if `01_` shows `Step 65 = false`) | Locks anonymous read on `public.accommodations` | `65R_..._ROLLBACK.sql` |
| 5 | `04_STEP90_FIX.sql` | Steps `50`, `52`, `66`, `68`, `70`, `72`, `16`/`33`; Step 84 absent | **Required** | Persistent RLS-locked `90-coupon-guard` snapshot check; preserves `public.coupons` | `04R_STEP90_ROLLBACK.sql` |
| 5v | `91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql` | Step 90 | **Required** | Read-only `PASS`/`INFO` | N/A |
| 6 | `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` | Steps `13`, `17`, `33`, `50`, `72` | Conditional (if `01_` shows `Step 92 = false`) | Preserves Step 17 `gallery.view`; Step 84 absent | `92R_..._ROLLBACK.sql` |
| 6v | `93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql` | Step 92 | Conditional | Read-only `CE-01`..`CE-08`, `BA-01`, `GA-01`..`GA-03` | N/A |
| 7 | `05_KUDREMUKH_ITINERARY_PREFLIGHT.sql` | Step 90, `kudremukh` row, `ATNEWYEAR2027` | **Required** | Read-only inspection | N/A |
| 8 | `06_NEW_YEAR_CAMPAIGN_FIX.sql` | Step 90 (`04_`), `ATNEWYEAR2027`, `kudremukh` | **Required** | Backfills empty `kudremukh.itinerary` verbatim from `trekCatalog.js`; keeps NY27 `draft`/closed/unpriced & excludes unverified Kyatanamakki stops | `06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql` |
| 8v | `95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql` | Step 94 (`06_`) | **Required** | Read-only `NY-01`..`NY-08` MUST all read `PASS` | N/A |
| 9 | `96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql` | Steps `03`, `11`, `12`, `15`, `17`, `33`, `35`, `45`, `47`, `50`, `92` | **Required** | Scopes `testimonials_public_read` `to anon`; enforces `admin_mfa_satisfied()` + `audit_log` on certificate export | `96R_..._ROLLBACK.sql` |
| 9v | `97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql` | Step 96 | **Required** | Read-only PII/MFA/search_path check | N/A |
| 10 | `07_FINAL_STAGING_VERIFICATION.sql` | Steps `02`–`06` (+ `65`, `92`, `96`) | **Required** | Consolidated read-only `PASS`/`INFO` sign-off | N/A |

---

## 2. Hard Stop Rules

1. **Missing Prerequisite:** If `01_STAGING_PREFLIGHT.sql` flags any prerequisite `false`, install that exact prerequisite before continuing.
2. **Step 84 Conflict:** Do NOT execute `04_STEP90_FIX.sql` or `92_` if Step 84 columns/RPCs exist. Run `[A1]` and only execute `[C1]`/`[D1]` after inspecting live counts. Never run `84R` blindly because it reverts Step 17's `list_visible_group_pictures` rule.
3. **Price Override Protection:** Never run `03_STEP64_FIX.sql` if `audit_log` reveals an intentional Staging override or `t.offer_price is not null`.
4. **Campaign Safety Gate:** `new-year-2027` MUST stay `status = 'draft'`, `is_enabled = false`, with `4` unpriced closed packages until owner completes `19` `campaign_review_items` and pricing in Admin.
