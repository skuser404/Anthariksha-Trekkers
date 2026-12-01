# Round 3 Technical Review: PostgreSQL Global vs. Schema Default ACLs, Schema Privileges & Function-Body Proofs

**Review Date:** 2026-11-27  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Target Environment (Staging Only):** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Environment (`Strictly Out of Scope / Untouched`):** `nyeuhreixmpajemmhhwb`  
**Final Status:** **`NOT APPROVED FOR EXECUTION`** *(Remains not approved until independent review completes and [`52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql) confirms live Stage 1–6 state on Staging.)*

---

## 1. Round 3 PostgreSQL Security Corrections Applied

### 1.1 Global vs. Schema-Specific Default ACLs (`ON TABLES`)
- **PostgreSQL Additive Rule:** In `pg_default_acl`, a global entry (`defaclnamespace = 0`) and a schema-specific entry (`defaclnamespace = 'public'::regnamespace`) are **additive**. Running `ALTER DEFAULT PRIVILEGES ... IN SCHEMA public REVOKE ...` **does NOT cancel a global grant** (`defaclnamespace = 0`).
- **Remediation Update ([`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) Section 4A):**
  - Checks for any existing global table default ACL row for `postgres` (`defaclnamespace = 0 AND defaclobjtype = 'r'`) and explicitly revokes `PUBLIC, anon, authenticated` from the global entry if present, **in addition to** running `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated` + `GRANT ALL ON TABLES TO postgres, service_role`.
  - Checks `supabase_admin` upfront via `rolsuper` / `pg_has_role(current_user, 'supabase_admin', 'SET')` without swallowing errors; if unpermitted, leaves `supabase_admin` untouched and raises a formal `PARTIAL FUTURE-OBJECT PROTECTION ONLY` warning requiring the manual SOP ([`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md) Section 3.2).
- **Verification Update ([`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql) Queries 1B & 1C):**
  - Query 1B preserves separation between `GLOBAL (*)` (`defaclnamespace = 0`) and `public`.
  - Query 1C computes effective future table privileges across **both** global and `public` entries per grantor (`postgres`, `supabase_admin`) for `PUBLIC`, `anon`, `authenticated`, and `service_role`.

### 1.2 Default Function `EXECUTE` Privileges (`ON FUNCTIONS`)
- **PostgreSQL Built-In Default:** For functions (`defaclobjtype = 'f'`), PostgreSQL's built-in `acldefault('f', owner)` grants `EXECUTE` to **`PUBLIC` globally** by default (`=X/owner`). A schema-only `IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` has **no effect** against PostgreSQL's built-in global default!
- **Remediation Update (Section 4B & Section 5):**
  - Runs **`ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;`** (global, without `IN SCHEMA`) + **`GRANT EXECUTE ON FUNCTIONS TO postgres, service_role;`**, plus `IN SCHEMA public` cleanup. Newly created functions (especially future `SECURITY DEFINER` helpers) will start with zero `PUBLIC`, `anon`, or `authenticated` execution unless explicitly granted in migrations.
  - Explicitly preserves/re-grants `EXECUTE` on all 12 existing application RPCs & helpers (`is_admin`, `has_admin_role`, `preview_booking_pricing`, `submit_booking_with_coupon`, `unsubscribe_marketing_email`, `export_my_data`, `approve_publish_request`, `restore_content_revision`, `open_privileged_session`, `validate_privileged_session`, `revoke_privileged_session`, `inspect_database_readiness`).
  - Applies equivalent handling to `supabase_admin` ONLY if session privileges allow, otherwise warns explicitly.

### 1.3 Corrected Verification Query 8 + Read-Only 4-Case Merge Self-Tests (Query 8B)
- **Fix Applied (`Query 8`):** Evaluates `p.proacl IS NULL` per function by matching **strictly that function's own `p.proowner`** and looking up **both** `owner_global_func_acl` (`defaclnamespace = 0`) and `owner_schema_func_acl` (`defaclnamespace = p.pronamespace`):
  ```sql
  (case when owner_global_func_acl is null then true
        else exists (select 1 from aclexplode(owner_global_func_acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
   end)
  or
  (owner_schema_func_acl is not null
   and exists (select 1 from aclexplode(owner_schema_func_acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
  ```
- **Read-Only Unit Tests Added (`Query 8B`):** Verifies all 4 required scenarios in SQL CTE assertions (`'PASS'` expected on all 6 test vectors):
  1. **No default ACL (`NULL, NULL`):** computes `true` (built-in `PUBLIC=X`).
  2. **Global ACL only:** revoked (`'{postgres=X/postgres}', NULL` -> `false`); granted (`'{=X/postgres,postgres=X/postgres}', NULL` -> `true`).
  3. **Schema ACL only (`NULL, '{postgres=X/postgres}'`):** computes `true` (schema-only ACL cannot revoke global built-in `PUBLIC=X`!).
  4. **Both global and schema ACLs:** both non-PUBLIC (`false`); global revoked + schema grants `=X` (`true`).

### 1.4 Schema Privilege Verification (`has_schema_privilege()`)
- **Fix Applied (`Verification Query 1A` & `Inventory Query 5`):** Added `has_schema_privilege(role_name, 'public', 'USAGE')` and `has_schema_privilege(role_name, 'public', 'CREATE')` for `anon`, `authenticated`, `service_role`, and `postgres`, alongside `nspacl IS NULL` inspection and `PUBLIC` ACL explosion (`aclexplode(n.nspacl)` matching `grantee = 0`). `NULL` `nspacl` is never treated as proof that no effective privilege exists (`has_schema_privilege` always evaluates true runtime privileges).

### 1.5 Default ACL Rollback Updates (`Plan 50` Section 6)
- Primary rule (`6.1`) restores global and schema-specific table **and** function default ACLs directly from Baseline `Snapshot B` (plus `Snapshot A` `nspacl`, `Snapshots C & D` table/column ACLs, `Snapshot E` function `proacl`/`proconfig`, and `Snapshot F` policy) rather than relying on blanket `GRANT ALL`.
- Emergency break-glass fallback (`6.2`) explicitly includes global + `IN SCHEMA public` table and function default restoration (`GRANT EXECUTE ON FUNCTIONS TO PUBLIC` / `IN SCHEMA public` revoke) and remains stamped `EMERGENCY-ONLY / SECURITY-DEGRADING`.

---

## 2. Function-Body Proof Across All 17 Functions (`search_path = pg_catalog, pg_temp`)

Every authoritative active definition across `20261126_stage3`, `20261126_stage4`, and `20261126_stage6` was inspected line-by-line for every referenced table, view, function, type, operator, and extension object:

| Function | Authoritative Source & Lines | Verified Schema-Qualified References | Unqualified References (Exact File:Line & Schema) | Extensions (`pgcrypto` etc.) | Safe Under `pg_catalog, pg_temp`? |
|---|---|---|---|---|---|
| `public.handle_new_user()` | `stage3:61–98` | `public.profiles` | Standard SQL/`pg_catalog` built-ins only (`nullif`, `btrim`, `coalesce`, `now()`, `->>`) | None | **YES** |
| `public.fn_profiles_guard()` | `stage3:101–134` | `auth.uid()`, `public.is_admin()` | `now()`, `IS DISTINCT FROM` (`pg_catalog`) | None | **YES** |
| `public.fn_bookings_guard()` | `stage3:261–288` | `public.is_admin()`, `auth.uid()` | `now()`, `gen_random_uuid()`, `current_setting()`, `to_char()`, `upper()`, `substr()`, `replace()`, `coalesce()` (`pg_catalog`) | None | **YES** |
| `public.preview_booking_pricing(...)` | `stage3:328–513` | `public.treks`, `public.coupons`, `public.coupon_redemptions`, `auth.uid()` | `upper`, `btrim`, `coalesce`, `now()`, `cardinality`, `lower`, `unnest`, `format`, `least`, `greatest`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.submit_booking_with_coupon(...)` | `stage3:519–771` | `public.bookings`, `public.treks`, `public.coupons`, `public.coupon_redemptions`, `auth.uid()` | `set_config`, `gen_random_uuid()`, `to_char`, `now()`, `char_length`, `btrim`, `nullif`, `cardinality`, `unnest`, `least`, `greatest`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.unsubscribe_marketing_email(...)` | `stage4:87–124` | `public.marketing_suppression_list`, `public.user_marketing_preferences`, `auth.users` | `lower`, `btrim`, `coalesce`, `nullif`, `now()`, `!~`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.export_my_data()` | `stage4:266–303` | `auth.uid()`, `public.profiles`, `public.bookings`, `public.user_legal_acceptances`, `public.user_marketing_preferences`, `public.privacy_requests`, `public.guardian_consents` | `to_jsonb`, `jsonb_agg`, `coalesce`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.has_admin_role(text[])` | `stage6:47–68` | `public.profiles`, `public.admin_role_assignments`, `auth.uid()` | `coalesce`, `any()` (`pg_catalog`) | None | **YES** |
| `public.is_admin()` | `stage6:74–91` | `public.profiles`, `public.admin_role_assignments`, `auth.uid()` | `coalesce`, `<>` (`pg_catalog`) | None | **YES** |
| `public.fn_publish_requests_guard()` | `stage6:215–244` | `auth.uid()` | `coalesce`, `current_setting()` (`pg_catalog`) | None | **YES** |
| `public.fn_apply_revision_payload(...)` | `stage6:252–405` | `public.visual_pages`, `public.site_settings`, `public.site_themes`, `public.treks`, `auth.uid()` | `jsonb_typeof`, `btrim`, `coalesce`, `nullif`, `now()` (`pg_catalog`) | None | **YES** |
| `public.approve_publish_request(...)` | `stage6:409–481` | `auth.uid()`, `public.has_admin_role()`, `public.publish_requests`, `public.content_revisions`, `public.fn_apply_revision_payload()`, `public.audit_log` | `set_config`, `btrim`, `coalesce`, `now()`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.restore_content_revision(uuid)` | `stage6:486–555` | `auth.uid()`, `public.has_admin_role()`, `public.admin_role_assignments`, `public.privileged_sessions`, `public.content_revisions`, `public.fn_apply_revision_payload()`, `public.profiles`, `public.audit_log` | `coalesce`, `now()`, `max`, `format`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.open_privileged_session(text)` | `stage6:620–664` | `auth.uid()`, `auth.jwt()`, `public.has_admin_role()`, `public.admin_role_assignments`, `auth.mfa_factors`, `public.privileged_sessions`, `public.audit_log` | `coalesce`, `now()`, `left`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.validate_privileged_session(uuid)` | `stage6:669–691` | `public.privileged_sessions`, `auth.uid()` | `coalesce`, `now()`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.revoke_privileged_session(uuid)` | `stage6:696–711` | `auth.uid()`, `public.privileged_sessions` | `now()`, `jsonb_build_object` (`pg_catalog`) | None | **YES** |
| `public.inspect_database_readiness()` | `stage6:914–945` | `public.has_admin_role()` | **`pg_class` (`stage6:934`)**, **`pg_namespace` (`stage6:935`)**, **`pg_stat_user_tables` (`stage6:936`)**, `pg_total_relation_size()`, `current_setting()`, `jsonb_agg`, `coalesce`, `now()` — all in **`pg_catalog`** | None | **YES** |

**Proof Conclusion:** Source inspection establishes that **zero non-`pg_catalog` tables, views, functions, types, operators, or extension objects (`pgcrypto` etc.) appear unqualified** in any of the 17 functions. Only PostgreSQL `pg_catalog` relations (`stage6:934–936`) and `pg_catalog` built-ins are unqualified. Setting **`SET search_path = pg_catalog, pg_temp`** (combined with revoking `CREATE` on `public` from `PUBLIC, anon, authenticated`) is therefore verified safe and removes `public` completely from implicit name lookup.

---

## 3. Explanation of Every Earlier Local Validation Exit-Code-1 Result

Every earlier non-zero (`exit 1`) command during local test iterations was diagnosed and resolved:
1. **`rg` not recognized (Earlier search turn, exit 1):** Windows PowerShell host lacked `ripgrep` (`rg`). **Resolved:** Replaced search commands with PowerShell `Select-String`.
2. **`remAll49 = 48` & `has_admin_role(text[])` regex mismatch (Round 1 static script, exit 1):** `cookie_consent_logs` was written directly on `public.cookie_consent_logs` rather than quoted inside a `text[]` array, and `text[]` inside `'public.has_admin_role(text[])'` terminated an unanchored `array[...]` match early. **Resolved:** Anchored block regexes cleanly (`];`) and included direct `public.cookie_consent_logs` check.
3. **`invQ1` 49-table parser mismatch (Round 2 static script, exit 1):** The tuple regex matched both `expected_tables` and `expected_funcs` between `INVENTORY 1` and `INVENTORY 2`. **Resolved:** Sliced `INVENTORY 1` cleanly before `expected_funcs`.
4. **`verQ2b` lazy parenthesis truncation (Round 2 static script, exit 1):** `values([\s\S]*?)` stopped at `'profiles')` instead of `\r?\n\)`. **Resolved:** Anchored the closing parenthesis `\r?\n\)`.
5. **`rev53` case-insensitive status substring false positive (Round 2 static script, exit 1):** Checking `/APPROVED FOR EXECUTION/i` flagged lowercase `"not approved for execution"` inside `53`. **Resolved:** Stripped `/not approved for execution/gi` before scanning for conflicting approval terms.

---

## 4. Latest Post-Edit Local Validation Output (Pre-`54` Creation; Re-Run After `54` Creation Recorded in Final Reply)

Command executed on the 7 modified/updated deliverables (`exit code 0`):
- `ROUND3_STATIC_VALIDATION_PASSED tables=49 functions=17 checked_files=7 exit=0`
- `STATIC_EXIT=0`
- `npm run test:p0` -> `ALL 20 P1/P2 VERIFICATION TESTS PASSED.` (`P0_EXIT=0`)

---

## 5. Unresolved Risks
1. **Unverified Stage 4–6 Migration State on Staging:** Must run [`52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql) on `uygidabjpzbcmmgwnrku` first.
2. **Partial Future Protection (`supabase_admin`):** Hosted `postgres` typically cannot alter `pg_default_acl` for `supabase_admin`; manual hardening SOP remains mandatory for Dashboard-created tables/functions.
3. **Stage 3 RPC Logic Gaps (`submit_booking_with_coupon`):** `v_trek.is_open`, Stage 5 `publication_status`, and anonymous `NULL` `client_request_id` collisions remain out-of-scope functional items requiring a separate migration review.
4. **Zero Live Database Testing Performed:** Local static validation confirms script consistency, not live PostgreSQL catalog behavior.
