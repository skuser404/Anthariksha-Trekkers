# Implementation & Rollback Plan: Staging Database Privilege Hardening — Anthariksha Trekkers (Round 5)

**Plan Date:** 2026-11-27  
**Target Environment (Staging Only):** `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`, `https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Reference (`Strictly Prohibited`):** `nyeuhreixmpajemmhhwb`  
**Review Status:** **`ROUND 5 REMEDIATION CANDIDATE — NOT APPROVED FOR EXECUTION`** (pending live read-only Staging inventory exports `52` + `55` and owner authorization)  
**Companion Files:**
- Inventory SQL (Main): [`supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql)
- Inventory SQL (Addendum): [`supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql`](../../supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql)
- Audit Report: [`docs/enterprise/49_STAGING_DEFAULT_PRIVILEGES_SECURITY_AUDIT.md`](./49_STAGING_DEFAULT_PRIVILEGES_SECURITY_AUDIT.md)
- Remediation SQL: [`supabase/remediation/20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql)
- Verification SQL: [`supabase/remediation/20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql)
- Rollback & Recovery Plan: [`docs/enterprise/62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md`](./62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md)
- Final Technical Review: [`docs/enterprise/63_ROUND5_FINAL_INDEPENDENT_REVIEW.md`](./63_ROUND5_FINAL_INDEPENDENT_REVIEW.md)

---

## 1. Exact Execution Sequence & Migration Prerequisites

1. **Confirm Target Environment:** Verify Supabase Dashboard / `psql` targets ONLY **`uygidabjpzbcmmgwnrku`** (`Anthariksha Trekkers Staging`). STOP immediately if `nyeuhreixmpajemmhhwb` appears anywhere.
2. **Step 1 — Run Read-Only Stage 1–6 Object Inventory (`52` + `55`) (M3 Procedure):**
   - **IMPORTANT (`M3`):** Supabase Dashboard SQL Editor displays ONLY the LAST result set of a multi-statement run. Therefore either:
     - Paste and run **one numbered query block at a time** in SQL Editor, exporting each CSV as `docs/enterprise/evidence/2026-11-27_staging_inventory/52_INV1.csv` .. `55_A9.csv`, **OR**
     - Execute in `psql` inside `BEGIN TRANSACTION READ ONLY; \i ... ROLLBACK;` saving each query's full output.
   - **Stop Condition:** Confirmed Round 4 live probe shows Staging at **21/49 tables (Stages 1–3 only)** (`Stage 4–6` missing). Do NOT attempt privilege remediation until Stages 4 → 5 → 6 are separately authorized, applied cleanly, and re-verified (`52` + `55` show 49 tables, 17 functions, zero legacy broad `*_admin_all`/`*_admin_write` policies, RLS enabled everywhere).
3. **Step 2 — Capture Complete Pre-Change Baseline + Generated Restore SQL (B3 Fix):**
   Run and save every snapshot query in **Section 2** below (CSVs + Single JSON payload + Generated Exact Restore SQL `pre_change_restore_generated.sql`). **Exact rollback is impossible without this saved snapshot.**
4. **Step 3 — Execute Remediation Script:**
   Only after explicit written owner approval (`57_...` & `63_...`), execute [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql). Inspect all notices/warnings — specifically whether `supabase_admin` `pg_default_acl` (`r`, `f`, `S`) was updated or emitted `PARTIAL FUTURE-OBJECT PROTECTION ONLY`. Remember Section 0 & Section 6 abort cleanly with zero changes if any precondition or postcondition fails.
5. **Step 4 — Execute Verification Suite (One Query Block at a Time in SQL Editor):**
   Run [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql) and verify every query against Section 4.
6. **Step 5 — Run Application Flow Regression & Security Advisor Checks** per Section 5.

---

## 2. Mandatory Pre-Change Snapshot Capture & Restore SQL Generation (B3 Fix)

> [!IMPORTANT]
> **PostgreSQL Global `pg_default_acl` Correction (`B3`):** Global default ACL entries in `pg_default_acl` store **`defaclnamespace = 0`**, NEVER `NULL`! Query `Snapshot B` uses `d.defaclnamespace = 0` (matching Addendum `A1`) and captures `defaclobjtype IN ('r', 'f', 'S', 'T')` plus exploded `grantor`/`grantee` ACL items.

### 2.1 Tabular Snapshot Queries (Save All 8 Result Sets)

```sql
-- Snapshot A: Schema ACL (`public`) with exploded grantees/grantors
select 'schema_acl' as kind, n.nspname as object_name, pg_get_userbyid(n.nspowner) as owner_role,
       coalesce(n.nspacl::text, '<NULL>') as raw_acl,
       case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end as grantee,
       pg_get_userbyid(ex.grantor) as grantor, ex.privilege_type, ex.is_grantable
from pg_namespace n
left join lateral aclexplode(coalesce(n.nspacl, '{}'::aclitem[])) ex on true
where n.nspname = 'public'
order by grantee, ex.privilege_type;

-- Snapshot B: Global (defaclnamespace = 0) & Schema Default ACLs ('r', 'f', 'S', 'T')
select 'default_acl' as kind,
       r.rolname as grantor_role,
       case when d.defaclnamespace = 0 then 'GLOBAL (*)' else ns.nspname end as scope,
       d.defaclobjtype::text as objtype,
       d.defaclacl::text as raw_acl,
       case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end as grantee,
       pg_get_userbyid(ex.grantor) as grantor, ex.privilege_type, ex.is_grantable
from pg_default_acl d
join pg_roles r on r.oid = d.defaclrole
left join pg_namespace ns on ns.oid = d.defaclnamespace
left join lateral aclexplode(d.defaclacl) ex on true
where d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace = 0
order by r.rolname, scope, d.defaclobjtype, grantee, ex.privilege_type;

-- Snapshot C: Table ACLs (`pg_class.relacl` across all public tables + exploded grantors)
select 'table_acl' as kind, c.relname as object_name, pg_get_userbyid(c.relowner) as owner_role,
       coalesce(c.relacl::text, '<NULL>') as raw_acl,
       case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end as grantee,
       pg_get_userbyid(ex.grantor) as grantor, ex.privilege_type, ex.is_grantable
from pg_class c
left join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex on true
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by c.relname, grantee, ex.privilege_type;

-- Snapshot D: Column ACLs (`pg_attribute.attacl`)
select 'column_acl' as kind, c.relname || '.' || a.attname as object_name, pg_get_userbyid(c.relowner) as owner_role,
       a.attacl::text as raw_acl,
       case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end as grantee,
       pg_get_userbyid(ex.grantor) as grantor, ex.privilege_type, ex.is_grantable
from pg_attribute a
join pg_class c on c.oid = a.attrelid
left join lateral aclexplode(a.attacl) ex on true
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attacl is not null
order by c.relname, a.attnum, grantee, ex.privilege_type;

-- Snapshot E: Function ACLs & Config (`pg_proc.proacl`, `pg_proc.proconfig`)
select 'func_acl_cfg' as kind,
       p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as object_name,
       pg_get_userbyid(p.proowner) as owner_role,
       coalesce(p.proacl::text, '<NULL>') as raw_proacl,
       coalesce(array_to_string(p.proconfig, ', '), '<NONE>') as proconfig
from pg_proc p
where p.pronamespace = 'public'::regnamespace
order by p.proname;

-- Snapshot F: Pre-existing `pg_policies` in schema `public` (includes `bookings_anon_insert`)
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- Snapshot G: Sequence ACLs (`relkind = 'S'`, including `public.audit_log_id_seq`)
select 'sequence_acl' as kind, c.relname as object_name, pg_get_userbyid(c.relowner) as owner_role,
       coalesce(c.relacl::text, '<NULL>') as raw_acl,
       case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end as grantee,
       pg_get_userbyid(ex.grantor) as grantor, ex.privilege_type, ex.is_grantable
from pg_class c
left join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex on true
where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
order by c.relname, grantee, ex.privilege_type;

-- Snapshot H: Triggers & RLS flags across `public`
select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced,
       t.tgname as trigger_name, pg_get_triggerdef(t.oid) as trigger_def
from pg_class c
left join pg_trigger t on t.tgrelid = c.oid and not t.tgisinternal
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by c.relname, t.tgname;
```

### 2.2 Single Machine-Readable JSON Baseline Export (`pre_change_baseline.json`)

```sql
select jsonb_pretty(jsonb_build_object(
  'captured_at', now(),
  'database_name', current_database(),
  'session_role', current_user,
  'server_version', current_setting('server_version'),
  'schema_public', (
    select jsonb_build_object('owner', pg_get_userbyid(n.nspowner), 'nspacl', n.nspacl::text)
    from pg_namespace n where n.nspname = 'public'
  ),
  'default_acls', coalesce((
    select jsonb_agg(jsonb_build_object(
      'grantor_role', r.rolname,
      'defaclnamespace', d.defaclnamespace,
      'scope', case when d.defaclnamespace = 0 then 'GLOBAL' else ns.nspname end,
      'objtype', d.defaclobjtype,
      'defaclacl', d.defaclacl::text
    ) order by r.rolname, d.defaclnamespace, d.defaclobjtype)
    from pg_default_acl d
    join pg_roles r on r.oid = d.defaclrole
    left join pg_namespace ns on ns.oid = d.defaclnamespace
    where d.defaclnamespace = 0 or d.defaclnamespace = 'public'::regnamespace
  ), '[]'::jsonb),
  'tables_and_sequences', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', c.relname, 'relkind', c.relkind, 'owner', pg_get_userbyid(c.relowner),
      'rls', c.relrowsecurity, 'force_rls', c.relforcerowsecurity, 'relacl', c.relacl::text
    ) order by c.relkind, c.relname)
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'S')
  ), '[]'::jsonb),
  'column_acls', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname, 'column', a.attname, 'attacl', a.attacl::text
    ) order by c.relname, a.attnum)
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attacl is not null
  ), '[]'::jsonb),
  'functions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'signature', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
      'owner', pg_get_userbyid(p.proowner), 'prosecdef', p.prosecdef,
      'proconfig', p.proconfig, 'proacl', p.proacl::text, 'body_md5', md5(p.prosrc)
    ) order by p.proname)
    from pg_proc p where p.pronamespace = 'public'::regnamespace
  ), '[]'::jsonb),
  'policies', coalesce((
    select jsonb_agg(to_jsonb(p) order by p.tablename, p.policyname)
    from pg_policies p where p.schemaname = 'public'
  ), '[]'::jsonb)
)) as pre_change_baseline_json;
```

### 2.3 Exact Restore-SQL Generator Query (`pre_change_restore_generated.sql`)

Run **before** remediation and save its `restore_sql_statement` rows verbatim as `pre_change_restore_generated.sql` (detailed rollback walkthrough in [`62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md`](./62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md)):

```sql
with lines as (
  -- 1. Restore schema public CREATE/USAGE from current nspacl
  select 10 as ord, n.nspname as key_name,
    'revoke all on schema public from public, anon, authenticated;' as stmt
  from pg_namespace n where n.nspname = 'public'
  union all
  select 11, n.nspname || ':' || ex.privilege_type,
    format('grant %s on schema public to %s%s;',
      ex.privilege_type,
      case when ex.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(ex.grantee)) end,
      case when ex.is_grantable then ' with grant option' else '' end)
  from pg_namespace n
  cross join lateral aclexplode(coalesce(n.nspacl, '{}'::aclitem[])) ex
  where n.nspname = 'public'

  -- 2. Restore global (0) & schema public pg_default_acl entries (postgres; add supabase_admin manually if permitted)
  union all
  select 20, r.rolname || ':' || d.defaclnamespace::text || ':' || d.defaclobjtype,
    format('alter default privileges for role %I %s grant %s on %s to %s%s;',
      r.rolname,
      case when d.defaclnamespace = 0 then '' else format('in schema %I', ns.nspname) end,
      ex.privilege_type,
      case d.defaclobjtype when 'r' then 'tables' when 'f' then 'functions' when 'S' then 'sequences' when 'T' then 'types' end,
      case when ex.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(ex.grantee)) end,
      case when ex.is_grantable then ' with grant option' else '' end)
  from pg_default_acl d
  join pg_roles r on r.oid = d.defaclrole
  left join pg_namespace ns on ns.oid = d.defaclnamespace
  cross join lateral aclexplode(d.defaclacl) ex
  where d.defaclobjtype in ('r', 'f', 'S', 'T')
    and (d.defaclnamespace = 0 or d.defaclnamespace = 'public'::regnamespace)

  -- 3. Clear and replay exact table ACLs
  union all
  select 30, c.relname, format('revoke all on table public.%I from public, anon, authenticated;', c.relname)
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  union all
  select 31, c.relname || ':' || coalesce(pg_get_userbyid(ex.grantee), 'public'),
    format('grant %s on table public.%I to %s%s;',
      ex.privilege_type, c.relname,
      case when ex.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(ex.grantee)) end,
      case when ex.is_grantable then ' with grant option' else '' end)
  from pg_class c
  cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'

  -- 4. Replay exact column ACLs (`pg_attribute.attacl`)
  union all
  select 40, c.relname || '.' || a.attname,
    format('grant %s (%I) on table public.%I to %s%s;',
      ex.privilege_type, a.attname, c.relname,
      case when ex.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(ex.grantee)) end,
      case when ex.is_grantable then ' with grant option' else '' end)
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  cross join lateral aclexplode(a.attacl) ex
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attacl is not null

  -- 5. Clear and replay exact sequence ACLs (`relkind = 'S'`)
  union all
  select 50, c.relname, format('revoke all on sequence public.%I from public, anon, authenticated;', c.relname)
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
  union all
  select 51, c.relname || ':' || coalesce(pg_get_userbyid(ex.grantee), 'public'),
    format('grant %s on sequence public.%I to %s%s;',
      ex.privilege_type, c.relname,
      case when ex.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(ex.grantee)) end,
      case when ex.is_grantable then ' with grant option' else '' end)
  from pg_class c
  cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'

  -- 6. Replay exact function `proconfig` & `proacl` (including `<NULL>` built-in `PUBLIC=X`)
  union all
  select 60, p.proname,
    case
      when p.proconfig is null then format('alter function public.%I(%s) reset all;', p.proname, pg_get_function_identity_arguments(p.oid))
      else format('alter function public.%I(%s) set %s;', p.proname, pg_get_function_identity_arguments(p.oid), array_to_string(p.proconfig, '; '))
    end
  from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all
  select 61, p.proname || ':revoke',
    format('revoke all on function public.%I(%s) from public, anon, authenticated;', p.proname, pg_get_function_identity_arguments(p.oid))
  from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all
  select 62, p.proname || ':acl',
    case
      when p.proacl is null then format('grant execute on function public.%I(%s) to public;', p.proname, pg_get_function_identity_arguments(p.oid))
      else (
        select string_agg(
          format('grant %s on function public.%I(%s) to %s%s;',
            ex.privilege_type, p.proname, pg_get_function_identity_arguments(p.oid),
            case when ex.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(ex.grantee)) end,
            case when ex.is_grantable then ' with grant option' else '' end),
          E'\n'
        )
        from aclexplode(p.proacl) ex
      )
    end
  from pg_proc p where p.pronamespace = 'public'::regnamespace

  -- 7. Restore `bookings_anon_insert` only if present pre-change
  union all
  select 70, 'bookings_anon_insert',
    format('create policy %I on public.%I as %s for %s to %s%s%s;',
      p.policyname, p.tablename, lower(p.permissive), lower(p.cmd),
      array_to_string(p.roles, ', '),
      case when p.qual is not null then ' using (' || p.qual || ')' else '' end,
      case when p.with_check is not null then ' with check (' || p.with_check || ')' else '' end)
  from pg_policies p
  where p.schemaname = 'public' and p.tablename = 'bookings' and p.policyname = 'bookings_anon_insert'
)
select stmt as restore_sql_statement
from lines
where stmt is not null
order by ord, key_name;
```

---

## 3. Future Default ACL Protection, Global Extension Side Effects (`M2`), & `supabase_admin` SOP (`M4`)

### 3.1 Protection Status Distinction (`postgres` vs. `supabase_admin`)
- **`postgres` grantor (SQL Editor, CLI migrations, `psql`):** Hardened across **both global (`defaclnamespace = 0`) and `IN SCHEMA public`** defaults for **`ON TABLES` (`r`), `ON FUNCTIONS` (`f`), and `ON SEQUENCES` (`S`)** (`PUBLIC` global `EXECUTE` revoked; `postgres` and `service_role` retain table, function, and sequence grants).
- **`supabase_admin` grantor (`M4` — Verify via `52` Inventory 2 / `55` A7 `owner_role`):** On hosted Supabase, SQL Editor connections run as `postgres`, which normally lacks `SET` / superuser authority over `supabase_admin`. Unless `owner_role` checks prove otherwise or a privileged session applies Section 4D, **`supabase_admin` defaults remain unchanged (`PARTIAL FUTURE PROTECTION ONLY`)**.

### 3.2 `M2` Warning & Post-Extension SOP (`ALTER DEFAULT PRIVILEGES FOR ROLE postgres ... ON FUNCTIONS`)
Because **Section 4B** runs `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated` **without `IN SCHEMA`**, it applies globally across **every schema** for **future functions created by `postgres`**, including any extension (such as planned PostGIS or new helper extensions) whose installation runs under `postgres` and creates functions whose `proacl` starts from `postgres` defaults.

**Mandatory Post-Extension-Install SOP (`M2`):**
1. Inspect `pg_extension` owners via `55` **A9**.
2. After installing or upgrading ANY Postgres extension in `public` or `extensions` as `postgres`, inspect new extension functions (`pg_proc` joined to `pg_depend` where `deptype = 'e'`) and **explicitly grant `EXECUTE`** ONLY on required SQL-callable extension functions (e.g., PostGIS geometry functions) to `anon, authenticated` (or `USAGE ON SCHEMA extensions` as documented by Supabase), then test RLS predicates and API queries on Staging before shipping.

### 3.3 Mandatory Operational SOP for Objects Created Under `supabase_admin` (`M1` + `M4`)
1. **Default Policy:** Create all new application tables, sequences, and functions via reviewed SQL migrations run as `postgres`, **never** via Dashboard UI (`supabase_admin`).
2. **Mandatory Post-Creation Hardening Template (Tables, Sequences & Functions):**
   ```sql
   -- Tables & column ACLs:
   revoke all on table public.<new_table> from public, anon, authenticated;
   do $$
   declare v_cols text;
   begin
     select string_agg(quote_ident(attname), ', ' order by attnum) into v_cols
     from pg_attribute
     where attrelid = 'public.<new_table>'::regclass and attnum > 0 and not attisdropped;
     if v_cols is not null then
       execute format('revoke all (%s) on table public.<new_table> from public, anon, authenticated', v_cols);
     end if;
   end $$;
   grant all on table public.<new_table> to postgres, service_role;
   alter table public.<new_table> enable row level security;

   -- Sequences (e.g. BIGSERIAL / IDENTITY sequences — M1):
   -- revoke all on sequence public.<new_table>_id_seq from public, anon, authenticated;
   -- grant all on sequence public.<new_table>_id_seq to postgres, service_role;
   -- (grant USAGE only to authenticated if non-SECURITY-DEFINER INSERTs are intentionally enabled)

   -- Functions / triggers:
   -- revoke all on function public.<new_fn>(...) from public, anon, authenticated;
   -- alter function public.<new_fn>(...) set search_path = pg_catalog, pg_temp;
   ```
3. **Audit Check:** Re-run `52` + `55` (A3 grantor check, A4 sequences, A5 extra functions, A7 RLS) and [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql) before release.

---

## 4. Post-Execution Verification Checklist

Run [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql) (one query block at a time in SQL Editor, or via `psql` read-only transaction) and confirm:

- [ ] **Query 1A & 1A2:** `anon` & `authenticated` show `eff_usage = true`, `eff_create = false`; `PUBLIC` `public_has_create = false`; `schema_status` & `public_acl_status` = `'PASS'`.
- [ ] **Query 1B & 1C:** `postgres` (`future_table_in_public`, `future_function_in_public`, `future_sequence_in_public`) shows `eff_public_any = false`, `eff_anon_any = false`, `eff_auth_any = false`, `eff_service_role_any = true`; inspect `supabase_admin` rows honestly.
- [ ] **Query 2A, 2B & 2C:** Core 4 tables have zero `PUBLIC`/`anon` grants; `attacl` across all 49 tables shows ONLY `EXPECTED_SCOPED_AUTH_COLUMN_ACL` (`profiles`, `bookings`, `coupons`) and `EXPECTED_SCOPED_LEAD_ANON_INSERT` (`planning_requests`, `contact_messages` excluding `id, status, created_at`); **`audit_log_id_seq`** (`Query 2C`) returns `'PASS'` (`authenticated USAGE = true`, `SELECT/UPDATE = false`, `anon/PUBLIC = false`).
- [ ] **Query 3:** All 49 rows return `'PASS'` (zero `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`).
- [ ] **Query 4 & 5:** All 49 × 3 rows report `object_status = 'OK'` (`eff_insert = false` and `eff_any_col_insert = true` for `anon` on `planning_requests`/`contact_messages`, `status` = `false`); protected columns (`profiles.role`, `profiles.account_status`, `bookings.*_paise`, `coupons.usage_count`) show `auth_upd = false` and `auth_ins = false`.
- [ ] **Query 6 & 7:** All 49 tables report `rls_status = 'OK'` (`policy_count > 0`); all 32 legacy policies (`bookings_anon_insert` + 31 Stage 1–5 broad `*_admin_*` policies) show `'PASS: ABSENT'`.
- [ ] **Query 8, 8B & 8C (B2 Fix):** All 17 functions report `'PASS'` with `acl_source = 'EXPLICIT_PROACL'`, `public_exec_effective = false`, `search_path=pg_catalog, pg_temp`, and Stage 3/6 body discriminators intact; **Query 8B** all `6/6` future-ACL unit tests `'PASS'`; **Query 8C** returns **0** unexpected non-extension functions.
- [ ] **Query 9:** All **24** critical application-flow rows return `'PASS'`.

---

## 5. Application Flow Regression Checks (Staging UI)

1. **Public Booking Flow:** Verify `BookingModal` invokes `/rest/v1/rpc/preview_booking_pricing` and `/rest/v1/rpc/submit_booking_with_coupon`; verify direct `POST /rest/v1/bookings` fails (`42501 permission denied`).
2. **Lead Forms (`L5` Scoped):** Verify `PlanTrip.jsx` (`planning_requests`) and `ContactSection.jsx` (`contact_messages`) succeed when submitting without `status`/`id`; verify forged `{"status": "closed"}` `POST` fails (`42501`).
3. **Coupon Management, Profile Editing, Privacy Operations, CMS Revisions, Backups & Step-Up RBAC:** Verify `/profile`, `/privacy`, `/unsubscribe`, `/admin` (`BusinessFinanceView`, `CloudAndBackupView` `backup_records` `INSERT` + `audit_log` `audit_log_id_seq` `USAGE`), `RevisionsApprovalsView`, and `SecurityOperationsView` all work as expected while restricted columns (`role`, `account_status`, `usage_count`, `final_amount_paise`) return `42501`.

---

## 6. Rollback Design (Baseline Restoration First; Emergency Fallback Only)

### 6.1 Primary Rule — Exact Pre-Change Baseline Restoration (`62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md`)
Reconstruct exact pre-change state using **`pre_change_restore_generated.sql`** (from §2.3) + **`pre_change_baseline.json`** (§2.2) + Snapshot CSVs (`§2.1`), never a blanket `GRANT ALL`. Includes global (`defaclnamespace = 0`) + schema default ACLs (`r, f, S, T`), table/sequence/column ACLs, `proconfig`/`proacl` (restoring `<NULL>` via `GRANT EXECUTE ... TO PUBLIC` when applicable), and `bookings_anon_insert` if previously present. Full rollback testing instructions are in [`62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md`](./62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md).

### 6.2 EMERGENCY-ONLY BREAK-GLASS FALLBACK (SECURITY-DEGRADING — DO NOT USE AS ROUTINE ROLLBACK)
> [!CAUTION]
> **EMERGENCY-ONLY / SECURITY-DEGRADING (`L1` Disclosures):**
> 1. Restoring `search_path = public` (matching the source migrations, which omitted `pg_temp`) **re-introduces implicit leading `pg_temp` lookup** on `SECURITY DEFINER` functions until patched.
> 2. Revoking `postgres` per-schema function grants (`anon, authenticated, service_role`) restores the unhardened state rather than exact prior custom ACLs (if any existed), and leaves any newly added global `grant execute on functions to service_role` untouched unless cleared separately.
> 3. Re-enables `WITH CHECK (true)` direct `bookings` inserts and broad table/sequence grants. Use ONLY during an active emergency if §2 backups are unavailable, then re-harden immediately.

```sql
-- ============================================================================
-- EMERGENCY-ONLY BREAK-GLASS FALLBACK (SECURITY-DEGRADING)
-- Target: Staging ONLY (uygidabjpzbcmmgwnrku)
-- ============================================================================
begin;

grant usage on schema public to anon, authenticated, service_role;

alter default privileges for role postgres
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  grant all on tables to postgres, anon, authenticated, service_role;

alter default privileges for role postgres
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  grant all on sequences to postgres, anon, authenticated, service_role;

alter default privileges for role postgres
  grant execute on functions to public;
alter default privileges for role postgres
  revoke execute on functions from service_role;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;

do $$
begin
  if (select rolsuper from pg_roles where rolname = current_user)
     or pg_has_role(current_user, 'supabase_admin', 'SET') then
    execute 'alter default privileges for role supabase_admin in schema public grant all on tables to postgres, anon, authenticated, service_role';
    execute 'alter default privileges for role supabase_admin in schema public grant all on sequences to postgres, anon, authenticated, service_role';
    execute 'alter default privileges for role supabase_admin grant execute on functions to public';
    execute 'alter default privileges for role supabase_admin revoke execute on functions from service_role';
    execute 'alter default privileges for role supabase_admin in schema public revoke all on functions from anon, authenticated, service_role';
  else
    raise warning 'Manual intervention required if supabase_admin pg_default_acl was modified earlier.';
  end if;
end $$;

do $$
declare
  v_tbl text;
  v_cols text;
  c_all_49 constant text[] := array[
    'profiles','bookings','coupons','coupon_redemptions',
    'treks','gallery_images','nearby_places','testimonials','homepage_settings',
    'batches','park_info','park_trails','park_wildlife','announcements',
    'social_links','terms_documents','trek_guidelines','trip_categories',
    'planning_requests','contact_messages','cookie_consent_logs',
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'guardian_consents','privacy_requests','compliance_settings',
    'site_settings','destinations','trek_pricing','trek_images',
    'trek_itinerary_days','faqs','homepage_sections','promotional_banners',
    'admin_role_assignments','visual_pages','content_revisions','publish_requests',
    'site_themes','privileged_sessions','security_incidents','email_settings',
    'email_templates','email_delivery_logs','cloud_migration_plans',
    'backup_policies','backup_records','audit_log'
  ];
begin
  foreach v_tbl in array c_all_49 loop
    if to_regclass('public.' || v_tbl) is not null then
      select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
      from pg_attribute a
      where a.attrelid = ('public.' || v_tbl)::regclass and a.attnum > 0 and not a.attisdropped;
      if v_cols is not null then
        execute format('revoke all (%s) on table public.%I from public, anon, authenticated', v_cols, v_tbl);
      end if;
      execute format('revoke all on table public.%I from public, anon, authenticated', v_tbl);
      execute format('grant all on table public.%I to postgres, anon, authenticated, service_role', v_tbl);
    end if;
  end loop;
end $$;

grant all on sequence public.audit_log_id_seq to postgres, anon, authenticated, service_role;

drop policy if exists bookings_anon_insert on public.bookings;
create policy bookings_anon_insert on public.bookings
  for insert with check (true);

do $$
declare
  v_sig text;
  c_all_17_sigs constant text[] := array[
    'public.is_admin()',
    'public.has_admin_role(text[])',
    'public.handle_new_user()',
    'public.preview_booking_pricing(text,integer,text,text)',
    'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)',
    'public.unsubscribe_marketing_email(text,text)',
    'public.export_my_data()',
    'public.fn_apply_revision_payload(text,text,jsonb)',
    'public.approve_publish_request(uuid,text,text)',
    'public.restore_content_revision(uuid)',
    'public.open_privileged_session(text)',
    'public.validate_privileged_session(uuid)',
    'public.revoke_privileged_session(uuid)',
    'public.inspect_database_readiness()',
    'public.fn_profiles_guard()',
    'public.fn_bookings_guard()',
    'public.fn_publish_requests_guard()'
  ];
begin
  foreach v_sig in array c_all_17_sigs loop
    if to_regprocedure(v_sig) is not null then
      execute format('alter function %s set search_path = public', v_sig);
    end if;
  end loop;
end $$;

grant execute on function public.fn_profiles_guard() to public;
grant execute on function public.fn_bookings_guard() to public;
grant execute on function public.fn_publish_requests_guard() to public;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.fn_apply_revision_payload(text, text, jsonb) from public, anon, authenticated;

commit;
```
