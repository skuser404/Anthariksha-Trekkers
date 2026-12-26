# 07 — Ordered Migration Manifest (`uygidabjpzbcmmgwnrku` STAGING ONLY)

| Order | SQL File | Purpose | Env | Dependencies | Mode | Expected Output | Rollback | Risk |
| --- | --- | --- | --- | --- | :---: | --- | --- | :---: |
| 1 | `docs/owner-execution-package/01_STAGING_PRECHECK.sql` | Identity + phone + Skandagiri + Kaiwara pre-check | Staging | None | READ-ONLY | `safe_is_staging = true` + current rows | N/A | Zero |
| 2 | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql` | Diagnose review publication/consent/RPCs | Staging | Steps 12–114 | READ-ONLY | 5 result sets, zero PII | N/A | Zero |
| 3 | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql` | Confirm Steps 43/50/76/99/100/social/google | Staging | None | READ-ONLY | 12-row `PASS`/`MISSING` table | N/A | Zero |
| 4 | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | Verify Step 80 policy tightening | Staging | Step 80 | READ-ONLY | All `PASS`/`INFO` | `80R` | Zero |
| 5 | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/83_COUPON_WRITE_PATHS_VERIFICATION.sql` | Verify Step 82 coupon write lockdown | Staging | Step 82 | READ-ONLY | All `PASS`/`INFO` | `82R` | Zero |
| 6 | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` | Verify corrected `113A` | Staging | `113A` | READ-ONLY | **7/7 `ok = true`** | `113AR` | Zero |
| 7 | `docs/owner-execution-package/02_CONTACT_NUMBER_UPDATE.sql` | Update old business phone → `+91 91878 76375` | Staging | #1 | MUTATES DATA | Rows updated cleanly | `03_CONTACT_NUMBER_ROLLBACK.sql` | Low |
| 8 | `docs/owner-execution-package/04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` | Lock Skandagiri `coming_soon` in DB | Staging | #1 | MUTATES DATA | `availability_status='coming_soon'`, `price=null` | `06_SKANDAGIRI_ROLLBACK.sql` | Low |
| 9 (if #1 shows trigger missing) | `114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql` + `114V_*` | Defense-in-depth `fn_block_unbookable_trek_enquiries` (`id OR slug`) + review approval fix | Staging | Steps 12–112 | DDL+DATA | `114V` all `PASS` | `ROLLBACKS/114R_*` | Low |
| 10 (optional) | `119_REGIONAL_FESTIVAL_ENGINE.sql` + `119V_*` | DB persistence for `RegionalFestivalPanel` (7-marker abort added) | Staging | Step 41 | DDL | `119V` 6/6 `ok = true` | `ROLLBACKS/119R_*` (7-marker guarded) | Low |
| 11 (optional) | `120_STATE_ITINERARY_APPROVAL_WORKFLOW.sql` + `120V_*` | Operational approval for `public.itineraries` (`'tentative'` default) | Staging | Step 23, 32 | DDL | `120V` 5/5 `ok = true` | `ROLLBACKS/120R_*` (7-marker guarded) | Low |
| 12 | `docs/owner-execution-package/05_POST_EXECUTION_VERIFICATION.sql` | Complete post-execution check (all 6 phone tables + `offer_price IS NULL` + Step 114 trigger) | Staging | #7–#11 | READ-ONLY | All `ok = true` | N/A | Zero |

**Never run `113` original (superseded by `113A`). Never run any file in this Staging manifest on Production (`nyeuhreixmpajemmhhwb`) — see separate `docs/production-execution-package/`.**
