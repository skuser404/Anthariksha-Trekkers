# Round 4 Independent Review: Staging Privilege Remediation Package

**Review date:** 2026-11-27
**Scope:** The eight Round 3 deliverables (inventory `52`, remediation SQL, verification SQL, and docs `49`, `50`, `51`, `53`, `54`)
**Target environment:** Staging `uygidabjpzbcmmgwnrku` only
**Production `nyeuhreixmpajemmhhwb`:** not contacted, queried or modified
**Decision:** **NOT READY: NOT APPROVED FOR EXECUTION** (see §6)

---

## 1. What this review did, and did not do

| Done (read-only) | Not done |
|---|---|
| Read all eight deliverables line by line | Executed no remediation SQL |
| Independently re-checked the 17 function bodies with a separate scanner | Applied no migrations |
| Compared migration checksums with the recorded values | Deployed no Edge Functions |
| Fetched the PostgreSQL 17 reference pages to confirm ACL semantics | Made no commits, pushes or Vercel deploys |
| Ran a **read-only staging probe**: `GET …/rest/v1/<table>?select=*&limit=0` for the 49 tables, plus `GET /rest/v1/` | Did not run `52` itself. No DB password or `psql` here, and the Supabase MCP is not connected in this session |
| Re-ran `npm run test:p0` locally | Did not touch the Round 3 files. All corrections are listed below for the author to apply |

The staging probe used the public anon key from `.env.staging.local`. Before any request, it hard-stopped unless the host was exactly `uygidabjpzbcmmgwnrku.supabase.co`. `limit=0` returns no rows. No RPC was called and nothing was written.

## 2. Live staging state (evidence)

| Stage | Expected tables | Present | Missing |
|---|---:|---:|---|
| 1 `SETUP_ALL` | 16 | **16** | none |
| 2 `UPGRADE_PLATFORM` | 3 | **3** | none |
| 3 Customers and coupons | 2 | **2** | none |
| 4 Privacy and consent | 7 | **0** | all 7 |
| 5 Public CMS | 8 | **0** | all 8 |
| 6 Enterprise RBAC and admin | 13 | **0** | all 13 |

- Missing tables returned PostgREST `404 / PGRST205`. Present tables returned `200`.
- **`anon` currently holds table-level SELECT** on `profiles`, `bookings`, `coupons` and `coupon_redemptions` (HTTP 200 at `limit=0`). This matches doc 49's supplied evidence. Whether RLS hides the rows was not tested, because no rows were requested.
- The OpenAPI root returned `401 Secret API key required`, so function presence **cannot** be checked with the anon key. The 17 function signatures remain unverified live.
- **Caveat:** this result comes from PostgREST's schema cache, not `pg_catalog`. It is strong evidence, but it doesn't replace running `52` and `55`.

**Conclusion:** the "last confirmed Stage 1–3" statement in docs 49, 53 and 54 is **confirmed live**. Stages 4–6 are absent. Section 0 of the remediation script would therefore `RAISE EXCEPTION` and roll back. This is the safe, intended behaviour, but it means the package **cannot be executed** until Stages 4–6 are applied under a separate authorization.

## 3. Findings

Severity: **B** = blocker (must fix before execution) · **H** high · **M** medium · **L** low · ✅ verified correct.

### B1. Staging is missing Stages 4–6 (28 tables)
- **Evidence:** §2.
- **Impact:** the remediation cannot run, and Stage 4–6 grants and policies cannot be verified.
- **Action:** apply Stages 4 → 5 → 6 on staging under separate written authorization. Then re-run `52` and `55` before anything else.

### B2. Verification Query 8 computes `PUBLIC EXECUTE` incorrectly for functions whose `proacl` is NULL
- **Where:** `20261127_staging_privilege_verification.sql` lines 502–519. The 8B test vectors `2a` and `4a` (lines 540, 543) encode the same model.
- **Rule** (PostgreSQL 17, *pg_default_acl* catalog page, fetched today): *"when an ACL entry in another catalog is null, it is taken to represent the hard-wired default privileges for its object, **not whatever might be in pg_default_acl at the moment**."* For functions, the hard-wired default includes `PUBLIC=X`. The *ALTER DEFAULT PRIVILEGES* page adds: *"It does not affect privileges assigned to already-existing objects."*
- **Defect:** for an existing function with NULL `proacl`, Query 8 consults the owner's *current* default ACL. After remediation Section 4B creates a global `{postgres=X/postgres, service_role=X/postgres}` function default, any public function with NULL `proacl` would report `public_exec_effective = false` while PUBLIC (and so `anon`) **can still execute it**.
- **Mitigation present:** the `anon_exec` and `auth_exec` columns use `has_function_privilege()` and stay correct.
- **Fix:**
  - When `proacl IS NULL`, set `public_exec_effective = true`.
  - Keep the 4-case merge model only for **future** objects (Query 1C, where it is correct).
  - Relabel 8B as a "future-object default" test.
  - Report any function where `public_exec_effective` and `anon_exec` disagree as a FAIL.

### B3. Rollback baseline Snapshot B never captures global default ACLs
- **Where:** doc 50, §2, Snapshot B: `where d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace is null`.
- **Rule:** global entries have `defaclnamespace` = **zero**. The catalog page says: *"'global' entries with defaclnamespace = zero"*. The column is never NULL.
- **Impact:** rollback §6.1 steps 2–3 restore global table and function defaults "from Snapshot B", but those rows are never recorded. Remediation Section 4B *creates* a global function default for `postgres`, so an exact rollback is **impossible** with the documented baseline.
- **Fix:** use `defaclnamespace = 0`, and capture all schemas and types. Corrected query: `55_…ADDENDUM…sql` **A1**.

### B4. Silent no-op REVOKEs aren't detected before COMMIT
- **Rule** (*REVOKE* page): *"A user can only revoke privileges that were granted directly by that user."* An owner revokes only as the owning role.
- **Context:** doc 49's supplied evidence shows default ACL rows with grantor `supabase_admin`. Any table, sequence or schema grant whose grantor is `supabase_admin` (or any role other than the session's chain) survives `revoke … from public, anon, authenticated`. PostgreSQL only emits a WARNING in that case.
- **Gap:** Section 1 asserts only that no column ACLs remain (`attacl`). There's no in-transaction assertion that `anon` and `authenticated` lost the table-level and schema privileges. The script would COMMIT a partial hardening, and only the post-commit verification would reveal it.
- **Fix:**
  - Before `commit;`, add a DO block that checks `has_table_privilege`, `has_schema_privilege` and `has_function_privilege` against the intended matrix (doc 49 §4), and raises an exception on any mismatch so the whole transaction rolls back.
  - Run addendum **A2/A3** first to see the grantors.

### H1. Inventory `52` and Section 0 check presence only, not version or absence
- `is_admin()` is defined three times: `SETUP_ALL.sql`, Stage 3 and Stage 6. Signature presence doesn't prove the Stage 6 RBAC body is active.
- `SETUP_ALL.sql` drops and **re-creates** `bookings_anon_insert`, `bookings_admin_all` and `treks_admin_all`. Re-running it after Stage 6 (a realistic event, see doc 48) would revert `is_admin()` and restore broad permissive policies. Permissive policies OR together, so this would silently cancel the Stage 6 role split.
- Section 0 checks that the *required* policies exist. It never checks that the legacy broad ones are *absent*.
- **Fix:**
  - Add function-body discriminators, legacy-policy absence checks and extra-function detection to Section 0 and the inventory (addendum **A5/A6**).
  - Treat `UNEXPECTED_EXTRA_FUNCTION` and stale overloads as blockers.

### H2. Section 0 doesn't assert RLS is enabled before granting writes
- Section 3 grants `authenticated` INSERT, UPDATE and DELETE on 24 CMS tables and writes on governance tables. RLS is then the only guard.
- Statically, every `CREATE TABLE` in Stages 4–6 has a matching `ENABLE ROW LEVEL SECURITY` (7/7, 8/8, 13/13). The live state is unverified, and Query 6 checks it only after COMMIT.
- **Fix:** abort in Section 0 if any of the 49 tables has `relrowsecurity = false` (addendum **A7** shows the live state).

### M1. Sequences aren't covered by remediation or rollback
- `audit_log.id` is `bigserial`, so `public.audit_log_id_seq` exists. Supabase's per-schema sequence defaults usually give `anon` and `authenticated` USAGE, SELECT and UPDATE. Inventory `52` reads `defaclobjtype = 'S'`, but the remediation never changes sequence ACLs or the `S` default.
- Direct exploit through PostgREST is limited, because `setval` and `nextval` aren't exposed RPCs. It's still a least-privilege gap and a Security Advisor item.
- **Caution:** `authenticated` inserts into `audit_log` (Section 3 grants INSERT), so it needs `USAGE` on `audit_log_id_seq`. Any fix must keep that grant.
- **Fix:** revoke sequence privileges from PUBLIC and `anon`, grant only `USAGE` on required sequences to `authenticated`, and handle the `S` defaults the same way as `r`. Addendum **A4** reports the current state.

### M2. Section 4B's global function default reaches beyond schema `public`
- `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` with no `IN SCHEMA` applies to every function `postgres` creates later, **in every schema**. That includes helper or extension objects created as `postgres`.
- PostGIS is planned for maps. Whether Supabase extension objects are owned by `postgres` here is **unverified**. Addendum **A9** lists the extension owners.
- If they are, newly created functions would be callable by neither `anon` nor `authenticated`, and RLS expressions or defaults using them would fail at runtime.
- The intent is sound, but this side effect isn't documented.
- **Fix:** document it in doc 50 §3. Add an SOP step: after installing or upgrading any extension, explicitly grant EXECUTE to the API roles that need it. Test this on staging once.

### M3. Procedure gap: the Supabase SQL Editor displays only the last result set
- `52` has 8 result-producing statements, and the verification suite has more than 14. Pasted whole, only the final result is shown, so most evidence would be lost without any error.
- **Fix:** run and export each query on its own, or use `psql` inside `begin transaction read only … rollback`. This is written into the header of addendum `55`, and §5 below.

### M4. The SOP's assumption about `supabase_admin` is unverified
- Doc 50 §3.2 assumes Dashboard Table Editor objects are created as `supabase_admin`. Neither the repo nor the supplied evidence proves this.
- **Fix:** confirm it from the `owner_role` column of 52 Inventory 2 / addendum A7. Keep the SOP either way, because its hardening template is correct regardless of owner. Add sequence handling to it (see M1).

### L1. Emergency fallback (doc 50 §6.2)
- It restores `search_path = public` on all 17 functions. This matches the source migrations (verified: every definition uses `set search_path = public`, with no `pg_temp`), but it brings back the implicit leading `pg_temp` lookup on `SECURITY DEFINER` functions.
- It revokes `postgres`'s per-schema function defaults from `anon`, `authenticated` and `service_role` instead of restoring Supabase's baseline.
- It doesn't remove the global `service_role` function grant.
- It is correctly labelled security-degrading. These notes belong in the caution box.

### L2. Documentation inconsistencies
- Doc 51 §2.3 says the functions moved "from `public, pg_temp`". The actual source is `public`.
- The Query 8B header says "ALL 5 test assertions", but there are 6 vectors.
- Docs 53 and 54 cite a "Round 3 static validator" (`ROUND3_STATIC_VALIDATION_PASSED … exit=0`) that is **not in the repository**, so the result can't be reproduced.

### L3. The test evidence doesn't cover this package
- `npm run test:p0` re-runs today at **20/20 PASS**. However, `scripts/test_p0_remediation.mjs` never reads the remediation, verification or inventory SQL. It tests app modules and migrations.
- "20 tests passed" is therefore **not** evidence for the Round 3 deliverables.

### L4. No integrity record for the remediation files
- The six migrations have recorded SHA-256 hashes. The remediation files don't.
- Current hashes, to freeze on approval:
  - `20261127_staging_least_privilege_remediation.sql`: `F4F48E74A9D4F687C0CE658FB41E7FFFA5824CBFF9CC1C921E270F4B985980D3`
  - `20261127_staging_privilege_verification.sql`: `869CBB87E9EEC36FB5FA1BD670A7630A23D8155FDF13F1C2FCE9CB3B37F631C8`
  - `52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`: `AE6CF5BC5E3F18947259023CA38496654E4D700B032661F4B25477AF55B194CB`

### L5. Carried-over functional item (not a regression)
- `planning_requests` and `contact_messages` keep table-wide `anon` INSERT, so anonymous callers can still set `status`. Consider column-scoped INSERT.
- The Stage 3 `submit_booking_with_coupon` issues listed in doc 53 §4.4 (missing `is_open` check, NULL `client_request_id` collision) stay open.

### ✅ Verified correct
| Claim | How verified |
|---|---|
| All 17 function bodies are fully schema-qualified, so `search_path = pg_catalog, pg_temp` is safe | Independent scanner: 17/17 clean, 0 flagged lines. Separate grep cross-check: all hits were false positives (`REVOKE … FROM public` roles, `IS DISTINCT FROM old.x`, comments, the `pg_constraint` lookup inside a `DO` block) |
| Exactly 17 active public functions | Function inventory across all six SQL files |
| Migration files unchanged since the doc 48 checksums | SHA-256 of all six matches |
| Per-schema REVOKE cannot cancel a global or built-in grant, and global + per-schema entries are additive for future objects (docs 49 and 54 §1.1–1.2, Query 1C) | PostgreSQL 17 *ALTER DEFAULT PRIVILEGES* and *pg_default_acl* pages |
| `pg_has_role(…, 'SET')` is valid | PG 17 docs list MEMBER, USAGE, SET. Staging is PostgreSQL 17.12 (doc 47). **Not portable to PG ≤ 15.** |
| Table-level REVOKE also removes column privileges | *REVOKE* page. Section 1's per-column REVOKE is redundant but harmless |
| Stage 6 drops the legacy broad policies (`bookings_admin_all`, `coupons_admin_all`, `coupon_redemptions_admin_all`, `treks_admin_all`) | Stage 6 lines 973, 1003, 1127, 1137 |
| No views or materialized views exist | No `CREATE VIEW` in any migration |
| Section 0 aborts with zero changes | It is the first statement after `begin;`, and `raise exception` rolls back the transaction |

## 4. Rollback completeness assessment

| Element | Baseline captured? | Restorable? |
|---|---|---|
| Schema `public` ACL (Snapshot A) | Yes | Yes, manually |
| **Global** default ACLs | **No (B3)** | **No** |
| Per-schema default ACLs (`public`) | Yes | Yes, manually |
| Table ACLs (Snapshot C) | Yes, tables only | Yes, manually |
| Column ACLs (Snapshot D) | Yes | Yes, manually |
| Sequence ACLs | Not needed today (unchanged), but needed once M1 is fixed | n/a |
| Function ACL and config (Snapshot E) | Yes | Yes, manually |
| `bookings_anon_insert` policy (Snapshot F) | Yes | Yes |

The rollback is a written procedure, not executable SQL. Recommendation: before execution, generate the exact restore statements from the snapshot (`GRANT`/`REVOKE` text built from `aclexplode`) and save them alongside the CSVs, so rollback doesn't depend on hand-parsing ACL strings during an incident.

## 5. Read-only staging inventory procedure

1. **Authorization:** written owner approval for *read-only* catalog queries on staging. This review does not grant it.
2. **Target check:** in the Supabase Dashboard, confirm the project name is "Anthariksha Trekkers Staging" and the ref is `uygidabjpzbcmmgwnrku`. Stop if it shows `nyeuhreixmpajemmhhwb`.
3. **Read-only session:**
   - **Preferred:** `psql` with the staging connection string, then `begin transaction read only;` → run `52` then `55` → `rollback;`.
   - **SQL Editor:** paste **one query at a time** (M3). Start with addendum **A0** and confirm the server version and session role.
4. **Export:** save every result set as CSV in `docs/enterprise/evidence/2026-11-27_staging_inventory/` (one file per query, named `52_INV1.csv` … `55_A9.csv`), and record the time each was run.
5. **Compare against expectations:**
   - Stages 1–6 complete: 49 tables and 17 functions.
   - A5 shows no `UNEXPECTED_EXTRA_FUNCTION`.
   - A6 shows every legacy policy `ABSENT`.
   - A7 shows RLS on everywhere.
   - A8 shows every trigger present.
   - A3 grantor rows reviewed.
   - **Expected today:** Stage 4–6 `INCOMPLETE_STAGE`, consistent with §2.
6. **Corrected baseline:** capture Snapshots A, C, D, E and F from doc 50, but take **Snapshot B from addendum A1**, not doc 50 §2.
7. Bring the exports back for review. Nothing else runs until §6's conditions are met.

## 6. Execution-readiness decision

> **DECISION: NOT READY: NOT APPROVED FOR EXECUTION.**
>
> Static checks alone don't justify approval. Four blockers are open:
> - **B1:** staging lacks Stages 4–6 (confirmed live).
> - **B2:** the Query 8 logic error.
> - **B3:** the rollback baseline misses global default ACLs.
> - **B4:** no pre-commit assertion against silent no-op REVOKEs.
>
> H1 and H2 should be fixed in the same revision.

**Conditions for the next review:**
1. Separate authorization to apply Stages 4 → 6 on staging, with per-stage evidence.
2. B2, B3, B4, H1, H2, M1 and M2 corrected in the deliverables, with a reproducible static validator committed to the repo.
3. `52` and `55` run read-only on staging, with every result exported (§5).
4. A corrected baseline captured, and restore SQL generated from it.
5. Re-review of the revised package against the live exports.
6. Only then, explicit written authorization to execute on staging. Production remains a separate decision.
