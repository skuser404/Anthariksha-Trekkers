# Round 5 Rollback & Recovery Plan (`B3`, `L1`)

**Document ID:** `62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md`  
**Date:** 2026-11-27  
**Target Environment (Staging Only):** `uygidabjpzbcmmgwnrku`  
**Production Environment (`Strictly Prohibited`):** `nyeuhreixmpajemmhhwb`  

---

## 1. Rollback Completeness Architecture (`B3` Resolved)

Round 4 identified that Rollback Snapshot B filtered `defaclnamespace IS NULL` instead of `defaclnamespace = 0`, missing global `pg_default_acl` entries, and lacked sequence snapshots and generated restore SQL. Round 5 closes all rollback gaps:

| Security Element | Captured Pre-Change Artifact | Restorable Exactly? |
|---|---|---|
| **Schema `public` (`nspacl`, `owner`)** | Plan `50` Snapshot A + JSON `schema_public` | Yes (`restore_sql_statement` ord 10–11) |
| **Global (`0`) & Schema `public` Default ACLs (`r`, `f`, `S`, `T`)** | Plan `50` Snapshot B (`defaclnamespace = 0`) + `55` A1 + JSON `default_acls` | Yes (`restore_sql_statement` ord 20) |
| **Table ACLs (`pg_class.relacl` + grantors)** | Plan `50` Snapshot C + `55` A2 + JSON `tables_and_sequences` | Yes (`restore_sql_statement` ord 30–31) |
| **Column ACLs (`pg_attribute.attacl`)** | Plan `50` Snapshot D + `52` INV6 + JSON `column_acls` | Yes (`restore_sql_statement` ord 40) |
| **Sequence ACLs (`relkind = 'S'`, `audit_log_id_seq`)** | Plan `50` Snapshot G + `55` A4 + JSON `tables_and_sequences` | Yes (`restore_sql_statement` ord 50–51) |
| **Function Config (`proconfig`) & ACLs (`proacl` or `<NULL>`)** | Plan `50` Snapshot E + `55` A5 + JSON `functions` | Yes (`restore_sql_statement` ord 60–62) |
| **RLS Policies & Triggers (`bookings_anon_insert` etc.)** | Plan `50` Snapshot F + H + `55` A6–A8 + JSON `policies` | Yes (`restore_sql_statement` ord 70) |

---

## 2. Exact Pre-Change Capture & Restore Procedure

### Phase A — Pre-Change Capture (Mandatory Before Remediation Runs)
1. Save all 8 tabular snapshots (`Snapshot A` .. `Snapshot H` in [`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md#L39-L108)) as CSVs in `docs/enterprise/evidence/2026-11-27_pre_change_snapshot/`.
2. Save the single JSON output (`pre_change_baseline_json`) from Plan `50` §2.2 into `pre_change_baseline.json`.
3. Run the generator query in Plan `50` §2.3 and save every returned `restore_sql_statement` line into `pre_change_restore_generated.sql`. Review any `supabase_admin` lines separately if current session lacks `SET` on `supabase_admin`.

### Phase B — Executing Exact Baseline Rollback (If Remediation Causes Unexpected Breakage)
1. Confirm target project ref is **`uygidabjpzbcmmgwnrku`**.
2. Execute `pre_change_restore_generated.sql` inside `BEGIN; ... COMMIT;` (skipping any `supabase_admin` `ALTER DEFAULT PRIVILEGES` lines that were never modified during remediation).
3. Re-run Plan `50` §2.2 (`pre_change_baseline_json`) and diff every `default_acl`, `relacl`, `attacl`, `proacl`, `proconfig`, sequence ACL, and `pg_policies` row against the pre-change JSON baseline.
4. Re-run functional checks on Booking RPCs, `PlanTrip`, `ContactSection`, `/profile`, `/privacy`, and `/admin`.

---

## 3. Rollback Verification Test Protocol (Required Once Staging Stages 4–6 Are Ready)

Before production use or final sign-off, test rollback end-to-end on Staging (after read-only baseline capture and explicit authorization):
1. Capture `pre_change_baseline.json` (T0) and `pre_change_restore_generated.sql`.
2. Apply [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) (T1).
3. Run `pre_change_restore_generated.sql` (T2).
4. Re-capture baseline JSON (T3) and verify `T3 == T0` across schema ACL, `postgres` default ACLs (`r`, `f`, `S`, `0` & `public`), all 49 table `relacl`s, `attacl`s, `audit_log_id_seq`, all 17 `proacl`/`proconfig`, and `bookings_anon_insert` (if originally present).
5. Re-apply remediation cleanly once verified.

---

## 4. Emergency Break-Glass Fallback Caveats (`L1`)

If pre-change snapshots (`Phase A`) were somehow lost during an outage, Plan `50` §6.2 provides an emergency fallback labeled **`EMERGENCY-ONLY / SECURITY-DEGRADING`**, explicitly disclosing:
- Restoring `search_path = public` (matching pre-remediation Stage 3–6 migrations) re-introduces implicit leading `pg_temp` resolution on `SECURITY DEFINER` functions.
- Re-opening table/sequence grants (`anon`, `authenticated`) and `bookings_anon_insert` removes least-privilege protections.
- Global `service_role` function grants must be explicitly reversed and future `supabase_admin` defaults remain governed by `supabase_admin` ownership.
- **Never** treat §6.2 as a substitute for Phase A/B exact snapshot restoration.
