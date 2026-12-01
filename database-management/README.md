# Anthariksha Trekkers — Database Management Workspace

**Target Environment:** Anthariksha Trekkers **STAGING ONLY** (`uygidabjpzbcmmgwnrku`)  
**Strictly Prohibited Here:** Anthariksha Trekkers **Production** (`nyeuhreixmpajemmhhwb`)  
**Current Staging State:** Stage 1–3 complete (`21` tables, `6` functions, `28` treks, `44` public RLS policies). Stages 4–6 (`28` tables, `11` functions) are not yet applied.

---

## Simple 7-Step Process (No Database Engineering Background Needed)

Follow these exact steps every time you are asked to run a SQL file on Staging:

1. **Open the SQL file** instructed by your verification checklist (never use any `ORIGINAL_SOURCE__*` file).
2. **Copy ALL SQL** in that file (`Ctrl+A`, then `Ctrl+C`).
3. **Open Supabase Dashboard → Project `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`) → SQL Editor**.
   - Double-check the project ID in the browser URL (`https://supabase.com/dashboard/project/uygidabjpzbcmmgwnrku/...`).
   - **STOP immediately if the URL shows `nyeuhreixmpajemmhhwb` (Production).**
4. **Paste the SQL** into a new SQL Editor tab (`Ctrl+V`).
5. **Click `Run`**.
6. **Save the output** (download JSON/CSV or copy the full result text) inside the matching subfolder of `07_EXECUTION_RESULTS/` (`BASELINE/`, `STAGE1_3/`, `STAGE4/`, `STAGE5/`, or `STAGE6/`).
7. **Send the saved output** back for verification before moving to the next script.

> **Important:** Do **not** run Stage 4, Stage 5, Stage 6, or `LEAST_PRIVILEGE_REMEDIATION.sql` until all prerequisite `READ_ONLY` checks have passed and you receive explicit sign-off to proceed.

---

## Folder Purpose Guide

| Folder | Purpose |
|---|---|
| [`00_DOCUMENTATION/`](./00_DOCUMENTATION/) | Execution instructions, environment IDs, migration order map, complete SQL register, and Stage 1–6 / app integration audits. |
| [`01_BASELINE/`](./01_BASELINE/) | Safe `READ_ONLY` scripts to inspect current Staging tables, columns, privileges, RPC compatibility, and Stage 5 readiness, plus the baseline summary report. |
| [`02_STAGE_MIGRATIONS/`](./02_STAGE_MIGRATIONS/) | Organized by `STAGE1/` through `STAGE6/`. Holds clearly labelled `ORIGINAL_SOURCE__*` reference copies (untouched copies from `supabase/`) alongside reviewed Staging-ready migration scripts (`STAGE4`–`STAGE6`). |
| [`03_STAGE_VERIFICATION/`](./03_STAGE_VERIFICATION/) | Six `READ_ONLY` verification scripts (`01` through `06`), one per stage, to confirm every expected table, index, function, policy, and seed exists. |
| [`04_INTEGRATION_TESTS/`](./04_INTEGRATION_TESTS/) | Safe `TEST` script (`CROSS_STAGE_INTEGRATION_TESTS.sql`) wrapped in `BEGIN; ... ROLLBACK;` so test rows leave zero trace. |
| [`05_SECURITY_AUDIT/`](./05_SECURITY_AUDIT/) | Permission/RLS inspection (`RLS_SECURITY_AUDIT.sql`, `PRIVILEGE_VERIFICATION_SUITE.sql`), security findings (`SECURITY_AUDIT.md`), and the post-Stage-6 `REMEDIATION` hardening script (`LEAST_PRIVILEGE_REMEDIATION.sql`). |
| [`06_FINAL_REPORTS/`](./06_FINAL_REPORTS/) | Final 10-check `READ_ONLY` acceptance script (`FINAL_STAGING_ACCEPTANCE_TEST.sql`) and final sign-off checklist (`FINAL_ACCEPTANCE_REPORT.md`). |
| [`07_EXECUTION_RESULTS/`](./07_EXECUTION_RESULTS/) | Saved outputs from manual runs in Supabase SQL Editor (`BASELINE/`, `STAGE1_3/`, `STAGE4/`, `STAGE5/`, `STAGE6/`). |

---

## Quick Links to Core Guides

- [Staging Execution Guide](./00_DOCUMENTATION/STAGING_EXECUTION_GUIDE.md)
- [Environment Reference (Staging vs Production)](./00_DOCUMENTATION/STAGING_ENVIRONMENT_REFERENCE.md)
- [Migration Dependency Map](./00_DOCUMENTATION/MIGRATION_DEPENDENCY_MAP.md)
- [Complete SQL File Register](./00_DOCUMENTATION/SQL_FILE_REGISTER.md)
- **Next Pending Step:** Run [`01_BASELINE/02_STAGE1_STAGE3_DEEP_VERIFICATION.sql`](./01_BASELINE/02_STAGE1_STAGE3_DEEP_VERIFICATION.sql) (`READ_ONLY`) in Staging and save output into [`07_EXECUTION_RESULTS/STAGE1_3/`](./07_EXECUTION_RESULTS/STAGE1_3/).
