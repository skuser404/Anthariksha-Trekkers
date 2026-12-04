# Round 5 Reproducible Test & Verification Evidence

**Document ID:** `61_ROUND5_TEST_EVIDENCE.md`  
**Date:** 2026-11-27  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Target Staging:** `uygidabjpzbcmmgwnrku` | **Production (`Untouched`):** `nyeuhreixmpajemmhhwb`  

---

## 1. Local Environment & Tooling Boundary (Disclosed Honestly)

- **Node.js:** `v24.18.0` (`C:\Program Files\nodejs\node.exe`) — available and used.
- **PostgreSQL Binaries / Containers:** `psql`, `postgres`, `initdb`, `pg_ctl`, `docker`, and `supabase` CLI are **NOT installed** on this workstation (`NOT_FOUND`).
- **Impact & Mitigation:** Live PostgreSQL 17 execution of the remediation/verification SQL could **not** be performed locally, and zero remote connections were permitted against Staging (`uygidabjpzbcmmgwnrku`) or Production (`nyeuhreixmpajemmhhwb`). To provide reproducible local verification while respecting environment constraints, Round 5 introduces a committed repository script [`scripts/validate_round5_remediation.mjs`](../../scripts/validate_round5_remediation.mjs) combining static AST/structural validation, a 15-case PostgreSQL 17 ACL/grantor simulation harness, and 10 negative defect-injection tests.

---

## 2. Reproducible Commands & Observed Outputs

### Command 1 — Round 5 Repository Validator, PG 17 ACL Simulator & Negative Tests (`node scripts/validate_round5_remediation.mjs`)
- **Covers (`L3` Separation Notice):** Static SQL parity across all 49 tables/17 functions/`audit_log_id_seq`, `B2`/`B3`/`B4`/`H1`/`H2`/`M1`/`L1`/`L2`/`L5` rules, `SETUP_ALL.sql`/`UPGRADE_PLATFORM.sql` non-regression guards, Stage 3–6 migration SHA-256 immutability, **15 PG 17 ACL simulation assertions**, and **10 automated negative defect tests** verifying injected defects fail loudly.
- **Observed Result:**
  ```text
  ROUND5_STATIC_VALIDATION_PASSED
  PG17_ACL_SIMULATION_CASES_PASSED=15/15
  NEGATIVE_DEFECT_TESTS_PASSED=10/10
  ```

### Command 2 — Existing Application & Migration P0/P1/P2 Regression Suite (`npm run test:p0`)
- **Covers (`L3` Scoped Honestly):** Vite env/host isolation, `admin-secure-ops` auth/RBAC/MFA/SSRF/SMTP checks, Stage 3/6 migration security invariants, admin module UI safety, `SETUP_ALL.sql` `profiles`-before-`is_admin()` ordering, and Round 5 `SETUP_ALL.sql`/`UPGRADE_PLATFORM.sql` guard presence. **Does NOT replace live PostgreSQL 17 execution of remediation SQL.**
- **Observed Result:**
  ```text
  ALL 20 P1/P2 VERIFICATION TESTS PASSED.
  ```

---

## 3. PG 17 ACL Simulation & Negative Test Matrix Breakdown

| Suite | Cases | What Was Tested | Result |
|---|---|---|---|
| **Static Package Integrity** | 9 check groups | Staging/Prod boundaries, balanced dollar-quotes, `BEGIN -> Section 0 -> Mutations -> Section 6 -> COMMIT`, 49-table set equality (9 locations), 17-func equality (5 locations), `audit_log_id_seq`, `ON SEQUENCES`, `planning_requests`/`contact_messages` column scope, Query 8 non-retroactive rule, Query 8B `6` vectors, Plan `50` `defaclnamespace = 0` + JSON + restore SQL + M2/L1, `SETUP_ALL`/`UPGRADE_PLATFORM` guards, frozen Stage 3–6 hashes | **PASS** |
| **PG 17 ACL Simulation Harness** | `15/15` | Existing `proacl IS NULL` ignores `pg_default_acl` (`B2`), explicit `proacl` governs, all 6 future-function default ACL merge combinations, global+schema future relation additive merge, `defaclnamespace = 0` vs `IS NULL` snapshot filter (`B3`), grantor-sensitive `REVOKE` non-superuser silent keep vs superuser clear (`B4`) | **15/15 PASS** |
| **Automated Negative Defect Suite** | `10/10` | `NEG-01` drop table from Sec 1, `NEG-02` drop `REVOKE CREATE`, `NEG-03` inject `B2` `pg_default_acl` into Q8, `NEG-04` inject `B3` `is null` in Plan 50, `NEG-05` remove `B4` grantor preflight, `NEG-06` remove `M1` sequence grant, `NEG-07` inject Prod ref, `NEG-08` unguard `SETUP_ALL.sql`, `NEG-09` inject `L2` `ALL 5` mismatch, `NEG-10` inject `PRODUCTION READY` claim | **10/10 CAUGHT** |

---

## 4. Integrity Checksums (`L4` — Post-Edit SHA-256)

| File | SHA-256 Checksum | Freeze Status |
|---|---|---|
| `supabase/SETUP_ALL.sql` | `3650CED1CC048C7A8D13BA818E6018A52A8F6C048571F00CC545F2B809DCF68A` | Updated (Round 5 guards + profiles ordering) |
| `supabase/UPGRADE_PLATFORM.sql` | `515177E94D01874D054475D45AEE5B90824CFD18DEF708D42DBB6DB1BD58C52D` | Updated (Round 5 Stage 6 admin policy guards) |
| `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` | Frozen (unchanged) |
| `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | Frozen (unchanged) |
| `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | Frozen (unchanged) |
| `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | Frozen (unchanged) |
| `supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql` | `1734ADDE59A1A8446F3ABD2F007C15A2E136F9B2A1ACF6B5D49589834B1FA14E` | Ready for Staging read-only run |
| `supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql` | `9CE345DA189BD61B2CCD15641680227F08B96803A8B82228331F254C6C746E42` | Ready for Staging read-only run |
| `supabase/remediation/20261127_staging_least_privilege_remediation.sql` | `F1C0B8C4B87BD5112835D0EE6F6FC12E1D07754C601F61B7EBD9C799804E7338` | Candidate (NOT APPROVED FOR EXECUTION) |
| `supabase/remediation/20261127_staging_privilege_verification.sql` | `46C252428C70BEA6EF977C0A11B4E381E20743874890026F9EFD7C50C62BB67E` | Ready for Staging read-only run |

*(Note: Re-verified hashes are regenerated deterministically on every `node scripts/validate_round5_remediation.mjs` run.)*
