# Owner Manual SQL Execution Checklist — Anthariksha Trekkers Staging

> **TARGET PROJECT:** `uygidabjpzbcmmgwnrku` (Anthariksha Trekkers **STAGING ONLY**)
> **PRODUCTION (`nyeuhreixmpajemmhhwb`):** **STRICTLY EXCLUDED — DO NOT RUN ANY FILE BELOW ON PRODUCTION.**
> **EXECUTION METHOD:** Owner executes **one file at a time** in Supabase Dashboard → SQL Editor. Do **not** bundle migrations. Do **not** use `supabase db push` or the ChatGPT Supabase plugin.

---

## A. Read-Only Diagnostics (Execute First — Zero Mutations, Zero PII)

Run these **before** deciding whether any migration is required. Do **not** rerun migrations until inspecting these outputs.

| Order | File | Target | Purpose | Prerequisites | Mode | Expected Output | Owner Approval Required? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | `117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql` | `uygidabjpzbcmmgwnrku` | Diagnose exact `visibility_diagnosis` for every review row (`testimonials`), active review RPC signatures, `reviews.*` grants, RLS policies, `review-photos` privacy, and anon `get_public_trek_reviews()` count | Steps 12, 45, 96, 98, 110, 114 | READ-ONLY | 5 result sets (1+ row per review; `is_public = false` for `review-photos`) | No (safe read-only inspection) |
| A2 | `118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql` | `uygidabjpzbcmmgwnrku` | Verify Steps `43`, `50`, `76`, `99`, `100`, `social_links` rows (LinkedIn presence), and `google_integration_configs` (`id = 1`, non-secret) | None (`social_links` / `google_integration_configs` expected) | READ-ONLY | 12-row `PASS`/`MISSING`/`MISSING_OR_PUBLIC` table + `social_links` + `google_integration_configs` | No (safe read-only inspection) |
| A3 | `S00_STAGING_STEP_STATUS_READ_ONLY.sql` | `uygidabjpzbcmmgwnrku` | Cross-check step status for Steps `50`–`76` | None | READ-ONLY | Installed / missing step summary | No (safe read-only inspection) |
| A4 | `P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql` | `uygidabjpzbcmmgwnrku` | Audit cleanup candidates and schema hygiene before backup/cutover | None | READ-ONLY | Non-mutating inventory rows | No (safe read-only inspection) |

---

## B. Required Migrations Only (Conditional — Do NOT Blindly Rerun)

> Current baseline (`reconcile_staging.json` @ `2026-12-25T08:58:50Z` + owner-reported executions):
> - `104`–`112`: Owner-reported **PASS**
> - `113` (original): **FAILED** (`42703: column "is_sensitive"` — **DO NOT RERUN**; superseded by `113A`)
> - `113A`: Owner-reported **PASS** (7/7 via `113AV`) — creates `expense_categories`, `trek_expenses`, `departure_permit_checks`, `notification_jobs`
> - `114`–`116`: Owner-reported **PASS**
> - `65`, `80`, `82`: Owner-reported executed (verify with Section C below)
> - Steps `43`, `50`, `76`, `99`, `100` core tables & private `ops-evidence` bucket: **PRESENT** in snapshot

Execute a file below **ONLY IF** Step `118` reports `MISSING` for that specific step, strictly in this dependency order:

| Order | File (under `ANTHARIKSHA_STAGING_SQL/` or `PENDING_EXECUTION/`) | Target | Purpose | Prerequisites | Mode | Expected Output | Owner Approval Required? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | Step `43` (`43_*` — **only if `118` marks `43-01..43-03` MISSING**) | `uygidabjpzbcmmgwnrku` | Unified catalogue columns (`treks.district`, etc.), `trek_pricing_history`, `admin_save_trek_pricing` | Base catalogue steps | MODIFIES SCHEMA | `NOTICE` / commit without error | **YES — explicit owner approval** |
| B2 | Step `50` (`50_*` — **only if `118` marks `50-01..50-03` MISSING**) | `uygidabjpzbcmmgwnrku` | `catalogue_states`, `seasonal_campaigns`, `campaign_treks`, `homestays`, `trek_add_ons`, coupon RPCs | Step `43` | MODIFIES SCHEMA | `NOTICE` / commit without error | **YES — explicit owner approval** |
| B3 | Steps `62, 66, 68, 70, 72, 74` (**only if `118` marks `76-01` MISSING**) | `uygidabjpzbcmmgwnrku` | Reporting/operations dependencies | Step `50` | MODIFIES SCHEMA | Per-step commit | **YES — explicit owner approval** |
| B4 | Step `76` (`76_*` — **only if `118` marks `76-02` MISSING**) | `uygidabjpzbcmmgwnrku` | `admin_operations_report`, `admin_export_report`, `admin_report_catalogue`, `admin_dashboard_operations_summary` | Steps `62, 66, 68, 70, 72, 74` | MODIFIES SCHEMA | Commit without error | **YES — explicit owner approval** |
| B5 | `99_TREK_LEAD_OPERATIONS_SUITE.sql` (**only if `118` marks `99-01..99-03` MISSING**) | `uygidabjpzbcmmgwnrku` | 9 `trek_lead_*` tables, private `ops-evidence` bucket, Trek Lead RPCs | Steps `15, 33, 35, 55, 68, 72` | MODIFIES SCHEMA | Commit without error | **YES — explicit owner approval** |
| B6 | `100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql` (**only if `118` marks `100-01..100-02` MISSING**) | `uygidabjpzbcmmgwnrku` | `google_integration_configs` (non-secret) & Step 100 RPCs | Step `99` | MODIFIES SCHEMA | Commit without error | **YES — explicit owner approval** |
| B7 | `113A_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS_FIXED.sql` (**only if `113AV` fails**) | `uygidabjpzbcmmgwnrku` | Fixed Phase 3B/4 migration (`super_admin_grant_only` instead of `is_sensitive`) creating `expense_categories`, `trek_expenses`, `departure_permit_checks`, `notification_jobs` | Steps `15, 33, 35, 55, 60, 68, 72, 74, 99, 112` | MODIFIES SCHEMA | Commit without error | **YES — explicit owner approval** |

---

## C. Verification SQL for Executed Migrations (Read-Only)

| Order | File | Target | Purpose | Prerequisites | Mode | Expected Output | Owner Approval Required? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | `81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm Step `80` (`audit_admin_read` dropped; `profiles_admin_read` tightened) | Step `80` | READ-ONLY | All checks PASS | No |
| C2 | `83_COUPON_WRITE_PATHS_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm Step `82` (direct REST write policies removed from `coupons` / `coupon_redemptions`) | Step `82` | READ-ONLY | All checks PASS | No |
| C3 | `99V_TREK_LEAD_OPERATIONS_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm Step `99` objects if B5 ran (or as audit) | Step `99` | READ-ONLY | All checks PASS | No |
| C4 | `100V_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm Step `100` objects if B6 ran (or as audit) | Step `100` | READ-ONLY | `has_save_fn = true`, both RPCs listed | No |
| C5 | `113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm `113A` (4 tables with RLS, 6 `finance.*` perms, 7 SECDEF RPCs, SoD) | Step `113A` | READ-ONLY | **7 of 7** rows `ok = true` | No |
| C6 | `114V_SKANDAGIRI_COMING_SOON_AND_REVIEW_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm review approval/publication RPC parity | Step `114` | READ-ONLY | All checks PASS | No |
| C7 | `115V_ANNOUNCEMENTS_ALERTS_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm announcements/alerts schema | Step `115` | READ-ONLY | All checks PASS | No |
| C8 | `116V_OPERATIONAL_ALERTS_AND_HEALTH_VERIFICATION.sql` | `uygidabjpzbcmmgwnrku` | Confirm health snapshot & staff notifications RPCs | Step `116` | READ-ONLY | All checks PASS | No |

> **Note on Step `65` verification:** Run a read-only `pg_policies` query on `public.accommodations` confirming `accommodations_public_read` contains `verification_status IN ('verified', 'approved_for_publication')`.

---

## D. Separately Reviewed Data Repairs & Optional Seeds (HELD — Do Not Run Without Explicit Approval)

| Order | File | Target | Purpose | Prerequisites | Mode | Expected Output | Owner Approval Required? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | `54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` | `uygidabjpzbcmmgwnrku` | Updates selected non-priority catalogue status rows to Coming Soon while protecting `gokarna`, `gokarna-beachside-new-year-2027`, `kudremukh`, `netravati` | Step `52` + complete script execution (requires temp relation `_s54_priority_ids` created inside the same run/session) | MODIFIES DATA | Notice with updated row counts | **YES — explicit owner approval** |
| D2 | `64_STAGING_PRICE_RECONCILIATION.sql` | `uygidabjpzbcmmgwnrku` | Reconciles `kudremukh` (`2000 → 4499`) and `coorg` (`7997 → 6999`) **only** if audit log confirms no authorized override | Step `43`, audit check of `kudremukh`/`coorg`, complete script session (`_s64_plan`) | MODIFIES DATA | Notice or no-op | **YES — explicit owner approval** |
| D3 | `94_NEW_YEAR_2027_CAMPAIGN_SEED.sql` | `uygidabjpzbcmmgwnrku` | Seeds hidden/draft `new-year-2027` campaign rows for Kudremukh & Kyatanamakki (no prices, closed) | Step `90` + approved `kudremukh` itinerary in DB | MODIFIES DATA | Draft/hidden rows created | **YES — explicit owner approval** |

> **Review consent notice:** Do **NOT** execute any SQL to flip `permission_granted = true` on existing customer or guest reviews. Missing consent must come from the reviewer (authenticated customers can toggle it in **My Bookings**; editorial testimonials require recorded written permission via **Approve & record written permission** in Admin).

---

## E. Post-Migration Verification (Read-Only)

After any approved migration/repair in Sections B or D, re-run:
1. `118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql` → expect **12/12 `PASS`**.
2. `117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql` → confirm review publication state matches actual consent & `reviews.publish`.
3. `113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` → expect **7/7 `ok = true`**.
4. Live authenticated Staging UI smoke check across `/review`, `/experiences/<slug>`, `/explore`, `/antariksha-control-panel` (Admin).

---

## F. Rollback Scripts (Emergency Only — Under `ROLLBACKS/`)

Use **only** if an approved forward migration causes a verified regression. Always capture an encrypted Staging backup before rolling back schema changes.

| Rollback File | Reverts | Safe / Data Notes | Owner Approval Required? |
| --- | --- | --- | --- |
| `ROLLBACKS/113AR_PHASE3B_FINANCE_OPS_ROLLBACK.sql` | `113A` | **Destructive** to `trek_expenses`, `expense_categories`, `departure_permit_checks`, `notification_jobs` | **YES** |
| `ROLLBACKS/100R_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_ROLLBACK.sql` | `100` | Drops Step `100` RPCs/config table | **YES** |
| `ROLLBACKS/99R_*` (check `ROLLBACKS/`) | `99` | Drops Trek Lead suite objects if present | **YES** |
| `65R` / `80R` / `82R` (in `ANTHARIKSHA_STAGING_SQL/` or `ROLLBACKS/`) | `65` / `80` / `82` | Policy-only restore (preserves all row data, widens access back to pre-hardening state) | **YES** |
| `54R` / `64R` | `54` / `64` | Restores rows from `catalogue_change_snapshots` | **YES** |
