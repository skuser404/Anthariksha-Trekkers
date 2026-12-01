# Staging Database Baseline & Migration Execution Report (E5) — Anthariksha Trekkers

**Updated:** 2026-11-27T08:49+05:30  
**Verified Staging Target:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, `https://uygidabjpzbcmmgwnrku.supabase.co`, region `ap-southeast-2`, Postgres `17.12.0.002`)  
**Production Reference (`Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  
**Execution Status:** **HALTED AT STEP 1 (`MCP CONFIRMATION CANCELLED`) — `0` MIGRATIONS EXECUTED**  

---

## 1. Pre-Execution Checks Before Migration 1 (`2026-11-27T08:46+05:30`)

| Check | Outcome | Observed Evidence |
|---|---|---|
| `get_project(uygidabjpzbcmmgwnrku)` | **PASS** | `id/ref = uygidabjpzbcmmgwnrku`, name `Anthariksha Trekkers Staging`, org `ijktcjjmsiffrciekiha`, region `ap-southeast-2`, `ACTIVE_HEALTHY`. |
| `get_project_url(uygidabjpzbcmmgwnrku)` | **PASS** | `https://uygidabjpzbcmmgwnrku.supabase.co`. |
| `list_migrations(uygidabjpzbcmmgwnrku)` | **PASS** | `migrations: []` (not previously applied). |
| `SETUP_ALL.sql` SHA-256 checksum | **PASS** | `2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26` (exact match to Report `46`). |

---

## 2. Step 1 Attempt & Cancellation Result (`2026-11-27T08:48:24+05:30`)

- **Attempted Action:** `mcp_supabase_mcp_apply_migration(project_id="uygidabjpzbcmmgwnrku", name="stage1_setup_all", query=<supabase/SETUP_ALL.sql>)`
- **Exact Outcome:** `{"status":"cancelled","message":"The client cancelled this confirmation 0.2 s after it was sent. Nothing was run. If you didn't see a confirmation prompt, your client may have cancelled it automatically."}`
- **Rule Applied:** Stopped immediately per failure-handling rules (`0` retries, `0` skipped steps, Steps 2–6 not invoked).
- **Post-Cancellation Read-Only Verification (`08:48:55–08:49:01+05:30`):**
  - `list_migrations` = `[]`
  - `public_table_count = 0`, `public_functions = []`, `public_triggers = []`, `public_policies = []`, `storage_policies = []`, `clinical_table_count = 0`, `auth_users_count = 0`.
  - Staging database remains in an exact clean pre-migration state (`0` partial DDL/DML executed).

---

## 3. Exact Migrations & Checksums Ready for Staging SQL Editor (`uygidabjpzbcmmgwnrku`)

Open **Supabase Dashboard → Project `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`) → SQL Editor** (NEVER open `nyeuhreixmpajemmhhwb`) and paste/run **one file at a time in this exact order**, confirming zero SQL errors and checking counts after each file:

| Step | Local File Path | Verified SHA-256 Checksum | Status |
|---:|---|---|---|
| **1** | `supabase/SETUP_ALL.sql` | `2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26` | **Cancelled at MCP confirmation (`0` executed)** |
| **2** | `supabase/UPGRADE_PLATFORM.sql` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` | **Not started (halted at Step 1)** |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` | **Not started (halted at Step 1)** |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | **Not started (halted at Step 1)** |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | **Not started (halted at Step 1)** |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | **Not started (halted at Step 1)** |

See `docs/enterprise/47_STAGING_MIGRATION_EXECUTION_EVIDENCE.md` for complete execution timestamps, before/after counts, RLS/storage/clinical state checks, and post-Step SQL Editor verification queries.
