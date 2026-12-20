# 03 — Pending Supabase SQL Manifest

Evidence sources inspected (no live SQL or database queries were executed by this task):
- `docs/completion/DATABASE_MIGRATION_STATUS.md` (2026-12-15)
- `docs/audit/CONSOLIDATED_REMEDIATION/06_STAGING_MANUAL_SQL_REVIEW.md` (2026-12-15)
- `docs/audit/CONSOLIDATED_REMEDIATION/00_MASTER_AUDIT_REPORT.md` (2026-12-15)
- `docs/completion/new_year_2027/02_SQL_RUN_ORDER_AND_ROLLBACK.md`
- `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`

**Important:** No migration has been marked `Executed` without concrete execution records in the repository reports above. Steps lacking a probe marker are marked `Unknown`. **All Rollback files (`*R_*.sql`) live in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/` and must NEVER be placed in any forward run sequence.**

---

## 1. Historical / Installed / Unknown / Superseded Steps (Remain in `ANTHARIKSHA_STAGING_SQL/`)

| Step(s) | Filename Pattern | Staging Status | Production Status | Notes |
|---|---|---|---|---|
| `01`–`21` | `01_...` – `21_...` | **Executed** (markers present) | Executed (`01`–`20`; `18` bootstrap never re-run) | Do not re-run `01`–`21` |
| `22` | `22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql` | **Unknown** (no marker) | Unknown | Kept in root until probed/confirmed |
| `23`–`31` | `23_...` – `31_...` | **Executed** (`23` marker present) | Executed (`23` marker) | Seed completeness per state not individually probed |
| `32` | `32_SECURITY_HARDENING_LEAD_FORMS_AND_TOURISM_PUBLISH.sql` | **Unknown** (not probed) | Unknown | Check before relying on Step `32` triggers |
| `33`–`42` | `33_...` – `42_...` | **Executed** (markers present) | Executed (`33`, `35`, `37`, `39`, `41`) | Last common production baseline |
| `43`–`44` | `43_...` – `44_...` | **Executed** on Staging | **Not installed** (`partial`/missing) | Root cause of Production schema divergence |
| `45`–`48` | `45_...`, `45R`, `46`, `47_...`, `47R`, `48` | **Executed** (2026-12-15) | **Not installed** | Staging only |
| `49` | `49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql` | **Read-only audit** | Safe read-only | Compare staging vs production posture |
| `50`–`51` | `50_...`, `50R`, `51` | **Executed** | **Not installed** | Catalogue states, coupons, Gokarna NY27 |
| `52` | `52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql` | **Executed** (re-runnable) | **Not installed** | `52R` remains in root alongside `52` |
| `55`–`56` | `55_...`, `55R`, `56` | **Executed** (installed on Staging) | **Not installed** (Do not deploy as-is) | Exposed unverified research rows; fixed by Pending Step `65` |
| `62`, `66`, `67`, `68`, `70`, `72`, `74`, `76` | Base migrations (`66`–`76`, `62`) | **Executed** (reported by owner; `67` PASS/INFO) | **Not installed** | Verifications `63`, `69`, `71`, `73`, `75`, `77` remain **Pending**; if `S01` shows `74 = OLDER VERSION`, re-run `74` |
| `84`, `84R`, `85` | `84_NY27_...`, `84R_NY27_...`, `85_NY27_...` | **Superseded — DO NOT RUN** | **DO NOT RUN** | Double-coupon bug & incomplete rollback (`01_STEP84_REVIEW.md`); replaced by Steps `90`–`95` |
| `p2_research_seed/*` | Held research seeds | **On Hold — DO NOT RUN** | **DO NOT RUN** | Route candidates through Step `58` instead |

---

## 2. Genuinely Pending Staging SQL Manifest (`ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`)

| Migration # | Filename | Purpose | Prerequisites | Staging Status | Verification File | Rollback File (`ROLLBACKS/`) | Production Status | Owner Action |
|---|---|---|---|---|---|---|---|---|
| `S00` | `S00_STAGING_STEP_STATUS_READ_ONLY.sql` | Read-only preflight check for Steps `66`–`76` + `62` | None (read-only SELECT) | **Pending** (run anytime) | Self | N/A | **Not for Production** | Run in Staging SQL Editor first |
| `S01` | `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` | Read-only status check for `74` (CD-13) & `78`, `80`, `82` | None (read-only SELECT) | **Pending** (run anytime) | Self | N/A | **Not for Production** | Run before `78`–`83` |
| `S02` | `S02_NEW_YEAR_2027_STATUS_READ_ONLY.sql` | Read-only check verifying `84` absent & `90`–`95` readiness | None (read-only SELECT) | **Pending** (run anytime) | Self | N/A | **Not for Production** | Run before `90`–`95` |
| `65` | `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` | Restricts public RLS on `accommodations` to verified/approved rows | `55` (installed) | **Pending** (**Run Now**) | Built-in / check `59` | `65R_RESEARCH_DATA_PUBLIC_ACCESS_FIX_ROLLBACK.sql` | Only if `55` ever exists | Review & execute on Staging immediately |
| `63` | `63_OPERATIONS_REPORTING_VERIFICATION.sql` | Read-only verification of Step `62` | `62` (installed) | **Pending** | Self (`63`) | N/A (`62R` in root) | **Not installed** | Run & save output before `78` |
| `69` | `69_COMMUNICATIONS_AND_WHATSAPP_VERIFICATION.sql` | Read-only verification of Step `68` | `68` (installed) | **Pending** | Self (`69`) | N/A (`68R` in root) | **Not installed** | Run & save output before `78` |
| `71` | `71_BOOKING_REQUESTS_STAGES_AND_TICKETS_VERIFICATION.sql` | Read-only verification of Step `70` (checks ticket retry fix) | `70` (installed) | **Pending** | Self (`71`) | N/A (`70R` in root) | **Not installed** | Run & save output before `78` |
| `73` | `73_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_VERIFICATION.sql` | Read-only verification of Step `72` | `72` (installed) | **Pending** | Self (`73`) | N/A (`72R` in root) | **Not installed** | Run & save output before `78` & `92` |
| `75` | `75_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_VERIFICATION.sql` | Read-only verification of Step `74` (CD-13) | `74` (re-run `../74` if `S01` says older) | **Pending** | Self (`75`) | N/A (`74R` in root) | **Not installed** | Run & save output before `78` |
| `77` | `77_REPORTS_DASHBOARD_AND_EXPORTS_VERIFICATION.sql` | Read-only verification of Step `76` | `62`, `66`–`76` | **Pending** | Self (`77`) | N/A (`76R` in root) | **Not installed** | Run & save output before `78` |
| `53` | `53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` | Read-only check of trip lifecycle statuses (`V-13` priority trips) | `52` (installed) | **Pending** | Self (`53`) | N/A (`52R` in root) | **Not installed** | Run before and after Step `54` |
| `54` | `54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` | Sets Bandaje/Kurinjal/Gangadikal/KP/Manali Coming Soon + Merthi Gudda draft | `50`, `52`, `53` | **Pending** (**Owner approval**) | `53_..._VERIFICATION.sql` | `54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql` | **Not installed** | Approve & execute after `53`, then re-run `53` |
| `58` | `58_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_MIGRATION.sql` | Staff-only research review & candidate approval tables/RPCs | `15`–`17`, `43`, `52` | **Pending** | `59_..._VERIFICATION.sql` | `58R_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_ROLLBACK.sql` | **Not installed** | Run `58 -> 59` when ready for research workflow |
| `64` | `64_STAGING_PRICE_RECONCILIATION.sql` | Optional Kudremukh/Coorg staging price fix (`audit_log` check first) | Audit log verification | **Pending** (**Owner approval**) | Built-in snapshot check | `64R_STAGING_PRICE_RECONCILIATION_ROLLBACK.sql` | **NEVER on Production** | Query `audit_log` first; Staging-only |
| `78` | `78_CUSTOM_TRIP_TICKETS_MIGRATION.sql` | Custom-trip nullable `trek_id` FK-safe ticketing & guard trigger | `33`, `62`, `63`, `70`, `71` | **Pending** (**O-12 approval**) | `79_..._VERIFICATION.sql` | `78R_CUSTOM_TRIP_TICKETS_ROLLBACK.sql` | **Not installed** | Confirm `O-12` & run `78 -> 79` |
| `80` | `80_ADMIN_READ_BOUNDARIES_MIGRATION.sql` | Restricts `audit_log` to `audit.view` & customer profiles to `bookings.view` | `05`, `15`, `17` (`O-06` decision) | **Pending** (**O-06 decision**) | `81_..._VERIFICATION.sql` | `80R_ADMIN_READ_BOUNDARIES_ROLLBACK.sql` | **Not installed** | Decide `O-06`, then run `80 -> 81` |
| `82` | `82_COUPON_WRITE_PATHS_MIGRATION.sql` | Drops legacy direct REST write policies on `coupons`/`coupon_redemptions` | `50`, `66` | **Pending** | `83_..._VERIFICATION.sql` | `82R_COUPON_WRITE_PATHS_ROLLBACK.sql` | **Not installed** | Run `82 -> 83` |
| `90` | `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql` | Creates `campaign_trek_packages`, `campaign_review_items`, variant quote RPCs | `50`, `52`, `66`, `68`, `70`, `72` (`84` absent) | **Pending** | `91_..._VERIFICATION.sql` | `90R_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_ROLLBACK.sql` | **Not installed** | Run `S02` first, then `90 -> 91` |
| `92` | `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` | Per-participant trek-only completion certificates & batch gallery codes | `13`, `17`, `33`, `72`, `73` (`84` absent) | **Pending** | `93_..._VERIFICATION.sql` | `92R_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_ROLLBACK.sql` | **Not installed** | Run `92 -> 93` |
| `94` | `94_NEW_YEAR_2027_CAMPAIGN_SEED.sql` | Draft seed for `new-year-2027`, Kudremukh & Kyatanamakki NY27 + 19 review items | `90`, `ATNEWYEAR2027` coupon, `kudremukh` itinerary | **Pending** | `95_..._VERIFICATION.sql` | `94R_NEW_YEAR_2027_CAMPAIGN_SEED_ROLLBACK.sql` | **Not installed** | Run `94 -> 95`, then configure in Admin |
| `96` | `96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql` | `trek_leaders`, hashed `review_qr_tokens`, 24h cooldown, provider ratings, `review-photos` | `03`, `11`, `12`, `15`, `17`, `33`, `35`, `45`, `47`, `50`, `92` | **Pending** | `97_..._VERIFICATION.sql` | `96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql` | **Not installed** | Run `96 -> 97` after Step `92` |
| `60` | `60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` | Online payment gateway schema (`online_payments_enabled = false`) | Provider agreement (`47` compatible) | **Pending** (**Deferred**) | `61_..._VERIFICATION.sql` | `60R_ONLINE_PAYMENT_GATEWAY_ROLLBACK.sql` | **Not installed** | Keep deferred until payment gateway onboarding |

*(Verification files `59`, `61`, `79`, `81`, `83`, `91`, `93`, `95`, `97` sit alongside their migrations in `PENDING_EXECUTION/`.)*
