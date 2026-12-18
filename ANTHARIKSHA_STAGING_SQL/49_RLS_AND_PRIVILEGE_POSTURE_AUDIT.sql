-- ============================================================================
-- CLASSIFICATION : READ-ONLY AUDIT (no BEGIN/COMMIT, no DDL, no DML)
-- SCRIPT         : 49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql
-- TARGET         : Staging or production, read-only. Run it on BOTH and compare:
--                  differences show schema changes that are not recorded in the
--                  repository (finding H-2).
-- OUTPUT         : one result set, one row per finding: object names only — no
--                  table contents, no customer data, no secrets.
--   severity HIGH   = should be empty on a healthy database.
--   severity REVIEW = expected for some objects (public read RPCs, lead
--                     forms); confirm each is intended.
--   severity INFO   = inventory, for comparing the two databases.
-- REPORT         : docs/enterprise/83_RLS_AUTH_HARDENING_REPORT.md §5
-- ============================================================================

with
rels as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.reloptions
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
),
fns as (
  select p.oid, p.oid::regprocedure::text as sig, p.prosecdef, p.proconfig, p.prokind
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
),
findings as (
  -- HIGH: a table in the API schema without row-level security.
  select 'HIGH' as severity, 'table without RLS' as finding, r.relname as object_name,
         'Enable RLS (alter table ... enable row level security) and add policies.' as note
  from rels r where r.relkind in ('r', 'p') and not r.relrowsecurity
  union all
  -- HIGH: anonymous visitors can change table data directly.
  select 'HIGH', 'anon can write table', r.relname,
         array_to_string(array(select p from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
                               where has_table_privilege('anon', r.oid, p)), ',')
  from rels r where r.relkind in ('r', 'p')
    and (has_table_privilege('anon', r.oid, 'UPDATE') or has_table_privilege('anon', r.oid, 'DELETE')
         or has_table_privilege('anon', r.oid, 'TRUNCATE'))
  union all
  -- HIGH: SECURITY DEFINER function without a pinned search_path (search-path hijack).
  select 'HIGH', 'definer function without pinned search_path', f.sig, 'Add: set search_path = pg_catalog, pg_temp'
  from fns f
  where f.prosecdef and not exists (select 1 from unnest(coalesce(f.proconfig, '{}'::text[])) c where c like 'search_path=%')
  union all
  -- HIGH: a view that runs with its owner's rights is readable by browser roles (can bypass RLS).
  select 'HIGH', 'owner-rights view readable by browser roles', r.relname,
         'Recreate with (security_invoker = true) or revoke select from anon/authenticated.'
  from rels r
  where r.relkind in ('v', 'm')
    and not coalesce('security_invoker=true' = any(r.reloptions) or 'security_invoker=on' = any(r.reloptions), false)
    and (has_table_privilege('anon', r.oid, 'SELECT') or has_table_privilege('authenticated', r.oid, 'SELECT'))
  union all
  -- HIGH: TRUNCATE (bypasses RLS) granted to signed-in users.
  select 'HIGH', 'authenticated can TRUNCATE', r.relname, 'Revoke truncate from authenticated.'
  from rels r where r.relkind in ('r', 'p') and has_table_privilege('authenticated', r.oid, 'TRUNCATE')
  union all
  -- HIGH: a FOR ALL policy whose read condition is wider than its write condition, on a table
  -- signed-in users may DELETE from: DELETE is checked against USING only, so staff who may
  -- merely view rows can delete them.
  select 'HIGH', 'view-level FOR ALL policy allows DELETE', pol.tablename || '.' || pol.policyname,
         'Split into SELECT / INSERT / UPDATE / DELETE policies with the manage condition on writes.'
  from pg_policies pol
  where pol.schemaname = 'public' and pol.cmd = 'ALL'
    and pol.with_check is not null and pol.qual is distinct from pol.with_check
    and has_table_privilege('authenticated', format('public.%I', pol.tablename), 'DELETE')
  union all
  -- REVIEW: anonymous INSERT (expected only for public lead/contact forms).
  select 'REVIEW', 'anon can insert', r.relname, 'Expected only for public forms; confirm rate limits and validation.'
  from rels r where r.relkind in ('r', 'p') and has_table_privilege('anon', r.oid, 'INSERT')
  union all
  -- REVIEW: SECURITY DEFINER functions callable without signing in.
  select 'REVIEW', 'definer function executable by anon', f.sig, 'Expected only for public read RPCs; confirm it returns public data only.'
  from fns f where f.prosecdef and f.prokind = 'f' and has_function_privilege('anon', f.oid, 'EXECUTE')
  union all
  -- REVIEW: permissive FOR ALL policies (one policy grants read AND write; easy to over-grant).
  select 'REVIEW', 'FOR ALL policy', pol.tablename || '.' || pol.policyname, left(regexp_replace(coalesce(pol.qual, ''), '\s+', ' ', 'g'), 120)
  from pg_policies pol where pol.schemaname = 'public' and pol.cmd = 'ALL'
  union all
  -- REVIEW: policies that apply to every role (TO public), other than plain public reads.
  select 'REVIEW', 'policy for all roles (not SELECT)', pol.tablename || '.' || pol.policyname, pol.cmd
  from pg_policies pol where pol.schemaname = 'public' and 'public' = any(pol.roles) and pol.cmd <> 'SELECT'
  union all
  -- INFO: RLS enabled with no policy at all (deny-all; fine for server-only tables).
  select 'INFO', 'RLS on, no policies (deny-all)', r.relname, 'Accessible only through SECURITY DEFINER functions or the service role.'
  from rels r where r.relkind in ('r', 'p') and r.relrowsecurity
    and not exists (select 1 from pg_policies pol where pol.schemaname = 'public' and pol.tablename = r.relname)
  union all
  -- INFO: inventory counts, for comparing staging and production.
  select 'INFO', 'inventory', 'public tables', count(*)::text from rels where relkind in ('r', 'p')
  union all
  select 'INFO', 'inventory', 'public views', count(*)::text from rels where relkind in ('v', 'm')
  union all
  select 'INFO', 'inventory', 'public functions', count(*)::text from fns
  union all
  select 'INFO', 'inventory', 'public policies', count(*)::text from pg_policies where schemaname = 'public'
  union all
  select 'INFO', 'inventory', 'storage policies', count(*)::text from pg_policies where schemaname = 'storage'
  union all
  select 'INFO', 'inventory', 'public buckets', coalesce(string_agg(id, ', ' order by id), 'none') from storage.buckets where public
)
select severity, finding, object_name, note
from findings
order by case severity when 'HIGH' then 1 when 'REVIEW' then 2 else 3 end, finding, object_name;
