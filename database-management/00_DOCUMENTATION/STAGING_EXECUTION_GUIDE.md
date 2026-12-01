# Staging Execution Guide (Manual SQL Editor Workflow)

**Audience:** Project Owner / Operator (no PostgreSQL experience required)  
**Target Project:** `uygidabjpzbcmmgwnrku` (**Anthariksha Trekkers Staging ONLY**)

---

## Before Every Single Run (30-Second Safety Check)

1. Look at the Supabase Dashboard URL in your browser:
   - **SAFE:** `https://supabase.com/dashboard/project/uygidabjpzbcmmgwnrku/...`
   - **DANGER (DO NOT RUN):** `https://supabase.com/dashboard/project/nyeuhreixmpajemmhhwb/...`
2. Check the **Classification** at line 2 of the `.sql` file you opened:
   - `READ_ONLY` / `SECURITY_AUDIT` → Safe inspection only (`SELECT` queries). Cannot alter data.
   - `TEST` → Runs inside `BEGIN; ... ROLLBACK;`. Creates temporary test rows and immediately rolls them back.
   - `MIGRATION` / `REMEDIATION` → **Changes database structure or permissions.** Only run after previous verification passes and you explicitly approve it.
   - **`ORIGINAL_SOURCE__*`** files inside `02_STAGE_MIGRATIONS/` → **DO NOT RUN.** Kept for source comparison only.

---

## Step-by-Step Execution Order

| Step | File to Open & Run | Classification | Save Output To | Status |
|---|---|---|---|---|
| **1** | `01_BASELINE/01_STAGING_BASELINE_READ_ONLY.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/BASELINE/` | Completed (Stage 1–3 confirmed) |
| **2** | `01_BASELINE/02_STAGE1_STAGE3_DEEP_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE1_3/` | **NEXT TO RUN** |
| **3** | `03_STAGE_VERIFICATION/01_STAGE1_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE1_3/` | Optional per-stage check |
| **4** | `03_STAGE_VERIFICATION/02_STAGE2_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE1_3/` | Optional per-stage check |
| **5** | `03_STAGE_VERIFICATION/03_STAGE3_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE1_3/` | Optional per-stage check |
| **6** | `02_STAGE_MIGRATIONS/STAGE4/STAGE4_PRIVACY_CONSENT_MIGRATION_STAGING.sql` | `MIGRATION` | `07_EXECUTION_RESULTS/STAGE4/` | **Wait for Step 2 verification + approval** |
| **7** | `03_STAGE_VERIFICATION/04_STAGE4_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE4/` | After Step 6 |
| **8** | `02_STAGE_MIGRATIONS/STAGE5/STAGE5_CMS_MIGRATION_STAGING.sql` | `MIGRATION` | `07_EXECUTION_RESULTS/STAGE5/` | **Wait for Step 7 pass + approval** |
| **9** | `03_STAGE_VERIFICATION/05_STAGE5_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE5/` | After Step 8 |
| **10** | `02_STAGE_MIGRATIONS/STAGE6/STAGE6_ADMIN_MIGRATION_STAGING.sql` | `MIGRATION` | `07_EXECUTION_RESULTS/STAGE6/` | **Wait for Step 9 pass + approval** |
| **11** | `03_STAGE_VERIFICATION/06_STAGE6_VERIFICATION.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE6/` | After Step 10 |
| **12** | `04_INTEGRATION_TESTS/CROSS_STAGE_INTEGRATION_TESTS.sql` | `TEST` | `07_EXECUTION_RESULTS/STAGE6/` | After Step 11 |
| **13** | `05_SECURITY_AUDIT/RLS_SECURITY_AUDIT.sql` | `SECURITY_AUDIT` | `07_EXECUTION_RESULTS/STAGE6/` | Mandatory pre-remediation snapshot |
| **14** | `05_SECURITY_AUDIT/LEAST_PRIVILEGE_REMEDIATION.sql` | `REMEDIATION` | `07_EXECUTION_RESULTS/STAGE6/` | **Requires Step 13 snapshot + approval** |
| **15** | `06_FINAL_REPORTS/FINAL_STAGING_ACCEPTANCE_TEST.sql` | `READ_ONLY` | `07_EXECUTION_RESULTS/STAGE6/` | Final sign-off check |

---

## How to Save Output from Supabase SQL Editor

- For single-JSON scripts (`01_STAGING_BASELINE_READ_ONLY.sql`, `02_STAGE1_STAGE3_DEEP_VERIFICATION.sql`, `RLS_SECURITY_AUDIT.sql`): click the cell value or **Export → Copy JSON / Download CSV**, save as `<script_name>_result.json` inside `07_EXECUTION_RESULTS/<STAGE>/`, and paste the output in chat for review.
- Note for `05_SECURITY_AUDIT/PRIVILEGE_VERIFICATION_SUITE.sql`: it contains multiple separate query blocks (`Query 1` .. `Query 13`). Run **one block at a time** in Supabase SQL Editor (otherwise Supabase only displays the last query's output).
