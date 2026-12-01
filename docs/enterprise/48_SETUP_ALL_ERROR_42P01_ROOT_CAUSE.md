# Root Cause & Remediation Report: `SETUP_ALL.sql` Error `42P01` — Anthariksha Trekkers

**Investigation Date:** 2026-11-27  
**Target Staging Project (`Verified Read-Only`):** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`, `ap-southeast-2`)  
**Production Project (`Strictly Untouched / Never Queried`):** `nyeuhreixmpajemmhhwb`  
**Mode Enforced:** Read-only remote inspection + minimal local SQL fix & regression test only (`0` remote DDL/DML or retries executed)

---

## 1. Exact Failing Statement & Line Numbers

When running the prior version of `supabase/SETUP_ALL.sql` in the Supabase SQL Editor on empty Staging `uygidabjpzbcmmgwnrku`:

- **Postgres Error:** `ERROR: 42P01: relation "public.profiles" does not exist`
- **Failing Statement (Prior `supabase/SETUP_ALL.sql`, lines `27–36`):**
  ```sql
  27: create or replace function public.is_admin()
  28: returns boolean
  29: language sql stable security definer
  30: set search_path = public
  31: as $$
  32:   select exists (
  33:     select 1 from public.profiles
  34:     where id = auth.uid() and role = 'admin'
  35:   );
  36: $$;
  ```
- **Target Table Creation (Prior `supabase/SETUP_ALL.sql`, lines `44–51`):**
  `create table if not exists public.profiles (...)` appeared **after** `public.is_admin()` (line `44` vs line `33`).

---

## 2. Root Cause Analysis

- **Confirmed Root Cause: Function-Before-Table Dependency Inversion on an Empty Schema**
  - `public.is_admin()` is written in **`language sql`** (prior line `29`), NOT `language plpgsql`.
  - Under PostgreSQL's default `check_function_bodies = on`, `CREATE OR REPLACE FUNCTION ... LANGUAGE sql` parses and resolves every referenced table/relation in its SQL body **at function-creation time** (`CREATE FUNCTION`), unlike `LANGUAGE plpgsql` functions (e.g., `handle_new_user()`), which defer relation lookup until runtime execution.
  - Because `SETUP_ALL.sql` defined `public.is_admin()` on lines `27–36` **before** `create table if not exists public.profiles` on lines `44–49`, executing `SETUP_ALL.sql` on a brand-new empty schema (`uygidabjpzbcmmgwnrku`) failed immediately at line `33` (`public.profiles` did not exist yet). *(Earlier environments where `profiles` already existed from legacy `schema.sql` masked this ordering bug.)*
- **Cross-Script Check (`All 6 SQL Files`):** Verified every other `language sql` function across all 6 scripts (`Stage 3:144`, `Stage 6:49, 76, 671`). All other `language sql` functions are already defined **after** the tables they reference (`profiles` / `admin_role_assignments` / `privileged_sessions`).

---

## 3. Current Staging Database State & Partial-Execution Determination

Verified directly via read-only `get_project`, `list_migrations`, and `execute_sql` against `uygidabjpzbcmmgwnrku`:

| Check | Observed Live State (`2026-11-27`) |
|---|---|
| `public.profiles` exists (`to_regclass`) | **`false`** |
| `public_table_count` | **`0`** (`[]`) |
| `public_functions` | **`[]`** (`0` functions; `is_admin` & `handle_new_user` absent) |
| `public_triggers` & `auth_triggers` | **`[]`** / **`[]`** |
| `public_policies` & `storage_policies` | **`[]`** / **`[]`** |
| `list_migrations` | **`[]`** |
| `pgcrypto_installed` | `true` *(was already installed in pre-execution baseline before SQL Editor run)* |

**Partial Execution Outcome:** **No partial changes occurred.** The SQL Editor batch failed on statement 2 (`public.is_admin()`) and rolled back cleanly; zero `SETUP_ALL.sql` objects were left behind on `uygidabjpzbcmmgwnrku`.

---

## 4. Minimal Safe Correction & Regression Test (Local Only)

1. **Ordered Table-Before-Function DDL (`supabase/SETUP_ALL.sql`, lines `24–74`):**
   - Placed `create table if not exists public.profiles (...)` (`lines 28–33`) and `alter table public.profiles enable row level security;` (`line 35`) **above** `create or replace function public.is_admin()` (`lines 40–49`).
   - Kept `handle_new_user()`, `on_auth_user_created`, `profiles_self_read`, and `profiles_admin_read` (`lines 55–74`) **after** `public.is_admin()`, satisfying both directions (`is_admin()` resolves `public.profiles`, and `profiles_admin_read` resolves `public.is_admin()`).
   - **Zero RLS weakening, zero removed constraints or checks.**
2. **Regression Test Added (`scripts/test_p0_remediation.mjs`):**
   - Asserts `public.profiles` `CREATE TABLE` precedes `public.is_admin()` `CREATE FUNCTION`, which precedes `profiles_admin_read` `CREATE POLICY`.
   - **`npm run test:p0` Result:** **`20 / 20` PASSED** after the fix.

---

## 5. Updated Checksums (After Fix)

| Step | File Path | Size (Bytes) | Verified SHA-256 Checksum | Changed vs Report 46? |
|---:|---|---:|---|---|
| **1** | `supabase/SETUP_ALL.sql` | **`51,055`** | **`8D4AC458F126FED41C4E5ABAB1885A2423743DAA1464C20ABECF4EBF10ADBF81`** | **YES (Updated in E4/Root-Cause Fix)** |
| **2** | `supabase/UPGRADE_PLATFORM.sql` | `7,116` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` | Unchanged |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `29,175` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` | Unchanged |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `14,094` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | Unchanged |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `17,970` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | Unchanged |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `63,892` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | Unchanged |

---

## 6. Exact Next Execution Instructions for Owner (Staging Only)

1. Confirm the active Supabase Dashboard project is **`Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`)** — never `nyeuhreixmpajemmhhwb`.
2. Open the **updated** local file [`supabase/SETUP_ALL.sql`](../../supabase/SETUP_ALL.sql) (`SHA-256: 8D4AC458F126FED41C4E5ABAB1885A2423743DAA1464C20ABECF4EBF10ADBF81`) and paste its full contents cleanly into a new SQL Editor query, then run **Step 1**.
3. Verify Step 1 returns success (`16` public tables created, `28` treks, `6` batches, `3` terms documents; note any storage notice if SQL Editor lacks `storage.objects` ownership).
4. Proceed sequentially one file at a time with **Steps 2 → 3 → 4 → 5 → 6** using the checksums in Section 5 above, then reply so post-migration read-only verification (`tables`, `RLS`, `triggers`, `storage.objects`, and Security Advisor) can be executed.
