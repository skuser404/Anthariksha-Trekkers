# Round 6 Live Staging Read-Only Inventory Report

**Report Date:** 2026-11-27  
**Execution Window (UTC):** `2026-11-27T10:00:30Z` – `2026-11-27T10:04:17Z` (`15:30:30` – `15:34:17` IST)  
**Target Environment (Staging Only):** `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`, `db.uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Environment (`Strictly Untouched / Denylisted`):** `nyeuhreixmpajemmhhwb`  
**Execution Method:** Individual read-only queries via Supabase MCP `execute_sql` on verified project `uygidabjpzbcmmgwnrku`. Zero DDL, zero DML, zero migrations, and zero remediation statements were executed.  
**Evidence Directory:** [`docs/enterprise/evidence/2026-11-27_staging_inventory/`](./evidence/2026-11-27_staging_inventory/ROUND6_EVIDENCE_MANIFEST.json)

---

## 1. Authoritative Target & Session Verification (`A0`)

- `get_project(uygidabjpzbcmmgwnrku)` confirmed `name = "Anthariksha Trekkers Staging"`, `status = "ACTIVE_HEALTHY"`, `region = "ap-southeast-2"`, `postgres_engine = "17"`, `version = "17.12.0.002"`.
- Live SQL `55_A0` confirmed:
  - `database_name`: `postgres`
  - `session_role`: `postgres`
  - `server_version`: `17.12` (`server_version_num = 170012`)
  - `session_is_superuser`: `false`
  - `member_of_supabase_admin`: `false`
  - `can_set_supabase_admin`: `false`
- **Round 5 Hypothesis Confirmed (`M4` / `B4`):** Hosted `postgres` lacks superuser and `SET` authority over `supabase_admin`.

---

## 2. Live Staging Inventory Findings vs. Round 5 Expectations

### 2.1 Stage-by-Stage Completeness (`52_INV1` & `52_INV2`)
| Stage | Expected Tables | Present Tables | Missing Tables | Expected Functions | Present Functions | Missing Functions | Live Status |
|---|---|---|---|---|---|---|---|
| Stage 1 (`SETUP_ALL.sql`) | 16 | **16** | 0 | 2 | **2** | 0 | `STAGE_COMPLETE` |
| Stage 2 (`UPGRADE_PLATFORM.sql`) | 3 | **3** | 0 | 0 | 0 | 0 | `STAGE_COMPLETE` |
| Stage 3 (`Customers & Coupons`) | 2 | **2** | 0 | 4 | **4** | 0 | `STAGE_COMPLETE` |
| Stage 4 (`Privacy & Consent`) | 7 | **0** | **7** | 2 | **0** | **2** | `INCOMPLETE_STAGE` |
| Stage 5 (`Public CMS`) | 8 | **0** | **8** | 0 | 0 | 0 | `INCOMPLETE_STAGE` |
| Stage 6 (`Enterprise RBAC & Admin`) | 13 | **0** | **13** | 9 | **0** | **9** | `INCOMPLETE_STAGE` |
| **Total Platform Target** | **49** | **21** | **28** | **17** | **6** | **11** | **Stage 1–3 Only (`B1` confirmed)** |

### 2.2 Critical Live Discovery Fixed During Round 6 (`pg_get_function_identity_arguments` vs `to_regprocedure`)
- During initial Round 6 live execution on `uygidabjpzbcmmgwnrku`, `pg_get_function_identity_arguments(p.oid)` returned parameter names (`p_trek_id text, p_party_size integer, ...`) for `preview_booking_pricing` and `submit_booking_with_coupon`, whereas our Round 5 SQL catalog queries compared unnamed signatures (`'public.preview_booking_pricing(text, integer, text, text)'`), causing false `MISSING` / `UNEXPECTED_EXTRA_FUNCTION` results even though both Stage 3 RPCs exist live!
- Fixed immediately across [52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql), [55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql](../../supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql), [20261127_staging_least_privilege_remediation.sql](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql), and [20261127_staging_privilege_verification.sql](../../supabase/remediation/20261127_staging_privilege_verification.sql) using canonical `p.oid = to_regprocedure(sig)::oid` matching, then re-verified live on Staging (`52_INV1`, `52_INV3`, `55_A5` all passed cleanly showing Stage 3 `STAGE_COMPLETE` and `0` unexpected functions).

### 2.3 Security State Comparison Against Round 5 Audit
| Object / Dimension | Round 5 Expectation | Live Round 6 Evidence on `uygidabjpzbcmmgwnrku` | Match? |
|---|---|---|---|
| **Schema `public`** | `anon`/`authenticated` have `USAGE`, no `CREATE` | `nspacl_is_null=false`, `owner=pg_database_owner`, `anon`/`authenticated` `eff_usage=true`, `eff_create=false` | Exact Match |
| **Existing Tables (`21`)** | Broad Supabase default `arwdDxtm` (`postgres`) | All 21 tables present, `owner_role=postgres` (0 owned by `supabase_admin`), `rls_enabled=true`, `force_rls=false`, `raw_relacl={postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` | Exact Match (`M4` confirmed `owner=postgres`) |
| **Grantor Audit (`A3`)** | Verify whether any table/seq ACL has non-owner grantor | `A3_grantor_mismatch_rows = []` (`0` mismatches; all existing table/seq grants by `postgres`) | Exact Match (cleaner than worst case) |
| **Sequences (`INV2B`, `A4`)** | `audit_log_id_seq` overly permissive | `{postgres=rwU/postgres,anon=rwU/postgres,authenticated=rwU/postgres,service_role=rwU/postgres}`, `anon_seq_usage=true`, `anon_seq_update=true` | Confirmed **`M1`** Live Risk |
| **Column ACLs (`INV6`)** | None pre-remediation | `[]` (empty) | Exact Match |
| **Default ACLs (`A1`)** | Permissive `postgres` + `supabase_admin` defaults | Zero global (`defaclnamespace = 0`) rows; `public` schema has BOTH `postgres` (`r/f/S`) and `supabase_admin` (`r/f/S`) granting to `anon, authenticated` | Exact Match (`B3`, `M4`) |
| **Functions (`A5`, `INV3`)** | Stage 1–3 functions (`search_path=public`), unhardened `PUBLIC=X` | 6 Stage 1–3 functions (`owner=postgres`, `proconfig=search_path=public`). `handle_new_user()`, `fn_profiles_guard()`, `fn_bookings_guard()` have `=X/postgres` (`public_exec_effective=true`). `is_admin()` has Stage 1/3 body (`is_stage6_rbac_body=false`). | Exact Match |
| **Legacy Policies (`A6`)** | Stage 1–3 broad policies still present until Stage 6 + remediation | `bookings_anon_insert`, `bookings_admin_all`, `treks_admin_all`, `coupons_admin_all`, `coupon_redemptions_admin_all` ALL `PRESENT`; 12 Stage 6 policies `MISSING` | Exact Match (`H1`, `B1`) |
| **Triggers (`A8`)** | 3 Stage 1–3 triggers present; Stage 6 missing | `on_auth_user_created`, `trg_profiles_guard`, `trg_bookings_guard` `PRESENT`; `trg_publish_requests_guard` `MISSING` | Exact Match |
| **Extensions (`A9`)** | Check extension owners (`M2`) | `pg_stat_statements (1.11)`, `pgcrypto (1.3)`, `uuid-ossp (1.1)` in `extensions` owned by **`postgres`**; `plpgsql (1.0)` & `supabase_vault (0.3.2)` owned by `supabase_admin` | Confirms **`M2`** Post-Extension SOP Necessity |

---

## 3. Exported Evidence Files & SHA-256 Checksums

All 11 JSON exports + manifest are stored in [`docs/enterprise/evidence/2026-11-27_staging_inventory/`](./evidence/2026-11-27_staging_inventory/ROUND6_EVIDENCE_MANIFEST.json), including the full live `pre_change_baseline_staging.json` (44 policies, 21 tables, 1 sequence, 6 functions, 6 `public` `pg_default_acl` entries):
- `55_A0.json` (`B27EE85B66B39ED0DC8121D533182F000D27E3B715EE04ABA1F13D8A2844D831`)
- `52_INV1.json` (`5838A0280A6B44A5187166A9FC8605222981D9FFD80DC075CB808B8E6DC3B0AE`)
- `52_INV2.json` (`240F94A0C9D3D154CCB7B7E0723D664653F00CEB417B076B0287D571A2961E1B`)
- `52_INV2B.json` (`4490BA5A17BD9EF96BB5A950112BEFD77C65C195CFB2782162CB700A4D0B2AC6`)
- `52_INV3.json` (`74C4D90C7891ADD942E9C670225978544A5A1755FD858938A2BB317CF7CFD2E6`)
- `52_INV4.json` (`984CA7B1E46CB934128B53A67DADEF7FA02E84E086855DD3133BDB4CBC122E4E`)
- `52_INV5_INV6.json` (`0375E93987DFD8A37252EDC7AC4AF790C5C2C20A8533520392219B4872B982FA`)
- `55_A1_A3_A4_A6_A7_A8_A9.json` (`B351C25BB32A17D916443B40D4D7D72A30C22632E05C8D2BCBBF273390F37FED`)
- `55_A2.json` (`4865A1A5811B23AD5E1AD77C299750C526C3573B2CBC853FBB38BADC4B29E282`)
- `55_A5.json` (`BC35AFC82B379AAD7AD11E80C07AF54411C52AF3F1296AC414D962A50D449D47`)
- `pre_change_baseline_staging.json` (`7B24EC314795E04EB6EFD29E582A15F20452AE8D186AEFB9E36C20075062B27B`)

Updated Post-Round-6 SQL File Checksums (`to_regprocedure` fix):
- `supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`: `9AE8FFAACB7011D0321B563A0B7A98F8D47587B68D3143A51E5D23CDAE37EBA8`
- `supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql`: `B4B8C7819C4A9D81D0FE94951FA03F2130A7A4F5879C80B2178220E387A304EC`
- `supabase/remediation/20261127_staging_least_privilege_remediation.sql`: `E883838D44775594381305CD7EB236B114C6439DFA1BB485658A033AC622BCDE`
- `supabase/remediation/20261127_staging_privilege_verification.sql`: `476109D76170F35BBF4F082B4525C8AFDFE15395F2BC3148AFE64CD7B50D261E`

---

## 4. Round 6 Authorization Status

**EXECUTION AUTHORIZATION STATUS: `NOT AUTHORIZED FOR STAGING REMEDIATION YET`** — Live Staging inventory confirms Stages 4, 5, and 6 (`28` tables, `11` functions, RBAC policies) remain **missing**, so Section 0 of `20261127_staging_least_privilege_remediation.sql` intentionally blocks execution until Stages 4 → 5 → 6 are authorized and applied first.
