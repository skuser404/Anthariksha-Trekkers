# Staging Migration Execution Evidence Report — Anthariksha Trekkers

**Execution Attempt Date:** 2026-11-27  
**Target Project:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`)  
**Target URL:** `https://uygidabjpzbcmmgwnrku.supabase.co` (`ap-southeast-2`, Postgres `17.12.0.002`)  
**Production Reference (`Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  
**Excluded Unrelated Scope:** `flvnsahhclwqkonvmplu` and clinical attendance objects  

---

## 1. Execution Summary & Individual Checksums

- **Actual Migrations Executed:** **`0` of `6`**
- **Execution Stopped At:** Step 1 (`supabase/SETUP_ALL.sql`), because the interactive MCP client confirmation cancelled `apply_migration` automatically (`0.2 s` after dispatch). Per failure-handling rules, execution halted immediately without retrying or advancing to Steps 2–6.

| Seq | File | Report 46 Approved SHA-256 | Current Local SHA-256 (Verified Pre-Step) | Timestamp (`+05:30`) | Execution Result |
|---:|---|---|---|---|---|
| **1** | `supabase/SETUP_ALL.sql` | `2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26` | `2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26` *(MATCH)* | `2026-11-27T08:48:24` | **CANCELLED AT MCP CONFIRMATION (`0.2s` — Nothing run)** |
| **2** | `supabase/UPGRADE_PLATFORM.sql` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` *(MATCH)* | — | **Not executed (halted after Step 1)** |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` *(MATCH)* | — | **Not executed (halted after Step 1)** |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` *(MATCH)* | — | **Not executed (halted after Step 1)** |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` *(MATCH)* | — | **Not executed (halted after Step 1)** |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` *(MATCH)* | — | **Not executed (halted after Step 1)** |

---

## 2. Before / After Schema Counts on `uygidabjpzbcmmgwnrku`

| Metric | Before Attempt (`08:43:01+05:30`) | After Step 1 Cancellation (`08:49:01+05:30`) | Delta |
|---|---:|---:|---:|
| `public_table_count` | `0` (`[]`) | `0` (`[]`) | `0` |
| `public_functions` | `0` (`[]`) | `0` (`[]`) | `0` |
| `public_triggers` | `0` (`[]`) | `0` (`[]`) | `0` |
| `public_policies` | `0` (`[]`) | `0` (`[]`) | `0` |
| `storage_policies` (`storage.objects`) | `0` (`[]`) | `0` (`[]`) | `0` |
| `migrations` (`list_migrations`) | `[]` | `[]` | `0` |
| `clinical_table_count` | `0` | `0` | `0` |
| `auth_users_count` | `0` | `0` | `0` |

---

## 3. RLS, Storage Policy & Clinical Isolation Verification

- **RLS Verification:** No tables exist in `public` yet (`public_table_count = 0`, `public_policies = []`); RLS rules in `SETUP_ALL.sql` + `UPGRADE_PLATFORM.sql` + `Stages 3–6` remain unapplied remotely.
- **Storage Policy Verification:** Existing `3` buckets (`gallery-images`, `hero-images`, `trek-images`, all `public = true`, `5242880` bytes, `image/jpeg`, `image/png`, `image/webp`) remain intact, with `storage_policies = []` (`0` policies applied yet).
- **Clinical Isolation Verification:** `clinical_table_count = 0` on `uygidabjpzbcmmgwnrku`; Production `nyeuhreixmpajemmhhwb` and clinical `fn_attendance_audit()` were never queried or touched.

---

## 4. Exact Cancellation Error & Owner Recovery Steps (Staging SQL Editor)

- **Observed Tool Cancellation Message (`2026-11-27T08:48:38+05:30`):**
  `{"status":"cancelled","message":"The client cancelled this confirmation 0.2 s after it was sent. Nothing was run. If you didn't see a confirmation prompt, your client may have cancelled it automatically."}`
- **Recovery / Alternative Execution Action (Staging `uygidabjpzbcmmgwnrku` Only):**
  1. Open Supabase Dashboard → select **`Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`)** → **SQL Editor**.
  2. Execute **`supabase/SETUP_ALL.sql`** (`SHA-256: 2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26`). Confirm `16` public tables (`28` `treks`, `6` `batches`, `3` `terms_documents`) and verify `pg_policies` for `storage.objects` (`4` policies). Notice if SQL Editor shows notice `"Skipped storage buckets/policies"`, create the 4 policies directly in Storage UI → Policies before continuing.
  3. Execute **`supabase/UPGRADE_PLATFORM.sql`** (`SHA-256: AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6`). Confirm `19` public tables and `15` `trip_categories`.
  4. Execute **`supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`** (`SHA-256: C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D`). Confirm `21` public tables and `trg_profiles_guard`, `trg_bookings_guard`.
  5. Execute **`supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`** (`SHA-256: 9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650`). Confirm `28` public tables.
  6. Execute **`supabase/migrations/20261126_stage5_public_cms_architecture.sql`** (`SHA-256: 4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E`). Confirm `36` public tables.
  7. Execute **`supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`** (`SHA-256: 6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A`). Confirm `49` public tables, `rowsecurity = true` on all `49`, `trg_publish_requests_guard`, `storage.objects` role policies, and run Security Advisor.
  8. Reply after completing the SQL Editor execution (or after enabling interactive MCP confirmation) so live post-migration verification can run against `uygidabjpzbcmmgwnrku`.

---

## 5. Final Staging Database Acceptance Decision

> **DECISION: `STAGING DATABASE NOT INITIALIZED / NOT ACCEPTED`**

No SQL statements executed against `uygidabjpzbcmmgwnrku` due to MCP client confirmation auto-cancellation on Migration 1 (`stage1_setup_all`). Acceptance remains pending owner execution via the Staging Supabase SQL Editor (or interactive MCP approval) followed by full post-migration verification.
