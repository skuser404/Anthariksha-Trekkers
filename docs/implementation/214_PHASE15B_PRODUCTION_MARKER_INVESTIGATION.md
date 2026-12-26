# 214 — Phase 15B-1 Investigation of `prod_marker_count = 7`

- **Date:** `2026-12-25`
- **Target Inspected (Read-Only):** Production `nyeuhreixmpajemmhhwb` (`MARKERS_EXIT=0`)
- **Cross-Environment Connection?** **NO.**
- **Shared Data With Anthariksha?** **NO.**

## 1. Exact 7 Tables Counted by `prod_marker_count = 7`

| # | Table (`public.*`) | Columns | RLS Enabled? | Est. Rows (`reltuples`) | Cross-FKs to Anthariksha Tables |
|---|---|---|---|---|---|
| 1 | `attendance_audit` | `13` | **`true`** | `0` | **`0`** |
| 2 | `attendance_logs` | `13` | **`true`** | `0` | **`0`** |
| 3 | `extension_completion_logs` | `7` | **`true`** | `0` | **`0`** |
| 4 | `institution_holidays` | `7` | **`true`** | `0` | **`0`** |
| 5 | `rotation_extensions` | `16` | **`true`** | `0` | **`0`** |
| 6 | `rotation_schedule_import_rows` | `7` | **`true`** | `0` | **`0`** |
| 7 | `rotation_schedule_imports` | `10` | **`true`** | `0` | **`0`** |

- **`cross_fks_to_other_tables`:** **`[]` (zero foreign keys connecting these 7 tables to any Anthariksha Trekkers table)**.

## 2. What This Actually Means
- These 7 tables are **separate clinical/academic rotation-scheduling schema objects** residing inside the same PostgreSQL `public` schema on Production `nyeuhreixmpajemmhhwb` (hence the historical label "shared database").
- They are **NOT** a migration marker table, **NOT** Anthariksha data, and **NOT** a cross-environment connection to Staging (`uygidabjpzbcmmgwnrku`, which has `prod_marker_count = 0`).
- **Why the 7-marker abort gate exists:** Every Staging migration (`102A → 116`) deliberately checks `to_regclass('public.' || t)` for these exact 7 names and **aborts immediately with zero changes** if run against Production by mistake.
- **Safety Recommendation:** Leave all 7 tables completely untouched during Anthariksha operations and exclude them from Anthariksha backup exports (`ANTHARIKSHA_BACKUP_TABLES`).
