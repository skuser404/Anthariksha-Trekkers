-- ============================================================================
-- Anthariksha Trekkers — Staging Inventory ADDENDUM (Round 4, read-only)
-- ============================================================================
-- TARGET ENVIRONMENT : Anthariksha Trekkers Staging ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN AGAINST  : Production (nyeuhreixmpajemmhhwb)
-- MODE               : READ-ONLY. SELECT statements only. No DDL, no DML.
-- COMPANION TO       : 52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql
-- WHY                : Closes the inventory gaps found in Round 4 review
--                      (docs/enterprise/55_ROUND4_INDEPENDENT_REVIEW.md, §3).
--
-- HOW TO RUN
--   * Supabase SQL Editor shows only the LAST result set of a multi-statement
--     run. Run each numbered query ON ITS OWN and export every result (CSV).
--   * In psql you may run the whole file inside a read-only transaction:
--       begin transaction read only;  \i 55_...sql  rollback;
--   * Query A0 must report transaction_read_only = on when run that way.
-- ============================================================================

-- A0. SESSION & SERVER IDENTITY (confirms target, version and role authority)
select
  current_database()                                         as database_name,
  current_user                                               as session_role,
  current_setting('server_version')                          as server_version,
  current_setting('server_version_num')::int                 as server_version_num,
  current_setting('transaction_read_only')                   as transaction_read_only,
  (select rolsuper from pg_roles where rolname = current_user) as session_is_superuser,
  pg_has_role(current_user, 'supabase_admin', 'MEMBER')      as member_of_supabase_admin,
  case when current_setting('server_version_num')::int >= 160000
       then pg_has_role(current_user, 'supabase_admin', 'SET') end as can_set_supabase_admin;

-- A1. CORRECTED BASELINE SNAPSHOT B — ALL default ACL rows, GLOBAL included.
-- (Plan 50 Snapshot B filters `defaclnamespace is null`; global rows use 0.)
select
  'default_acl'                                               as kind,
  r.rolname                                                   as grantor_role,
  case when d.defaclnamespace = 0 then 'GLOBAL (*)' else n.nspname end as scope,
  d.defaclobjtype                                             as object_type,
  d.defaclacl::text                                           as default_acl
from pg_default_acl d
join pg_roles r on r.oid = d.defaclrole
left join pg_namespace n on n.oid = d.defaclnamespace
order by grantor_role, scope, object_type;

-- A2. WHO GRANTED WHAT — grantor of every PUBLIC/anon/authenticated ACL item on
-- schema public and on every public relation (tables, sequences, views, mat-views,
-- partitioned tables, foreign tables). REVOKE only removes grants made by the
-- revoking role's grant chain, so items granted by supabase_admin will NOT be
-- removed by a postgres session.
select 'schema' as object_kind, n.nspname as object_name,
       pg_get_userbyid(n.nspowner) as owner_role,
       case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       pg_get_userbyid(a.grantor) as grantor, a.privilege_type, a.is_grantable
from pg_namespace n
cross join lateral aclexplode(n.nspacl) a
where n.nspname = 'public'
  and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
union all
select case c.relkind when 'r' then 'table' when 'S' then 'sequence' when 'v' then 'view'
                      when 'm' then 'matview' when 'p' then 'partitioned_table'
                      when 'f' then 'foreign_table' else c.relkind::text end,
       c.relname, pg_get_userbyid(c.relowner),
       case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
       pg_get_userbyid(a.grantor), a.privilege_type, a.is_grantable
from pg_class c
cross join lateral aclexplode(c.relacl) a
where c.relnamespace = 'public'::regnamespace
  and c.relkind in ('r', 'S', 'v', 'm', 'p', 'f')
  and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
order by object_kind, object_name, grantee, privilege_type;

-- A3. GRANTOR SUMMARY — any row here with grantor <> owner_role needs a manual plan,
-- because a postgres-session REVOKE may silently leave it in place.
select c.relname as object_name, c.relkind, pg_get_userbyid(c.relowner) as owner_role,
       pg_get_userbyid(a.grantor) as grantor, count(*) as acl_items
from pg_class c
cross join lateral aclexplode(c.relacl) a
where c.relnamespace = 'public'::regnamespace
  and c.relkind in ('r', 'S', 'v', 'm', 'p', 'f')
  and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
  and a.grantor <> c.relowner
group by c.relname, c.relkind, c.relowner, a.grantor
order by c.relname;

-- A4. NON-TABLE RELATIONS IN public (sequences remediated in Round 5 Section 3B; verify zero unexpected objects)
select c.relname, c.relkind, pg_get_userbyid(c.relowner) as owner_role,
       coalesce(c.relacl::text, '<NULL: owner-only>') as raw_acl,
       has_sequence_privilege('anon', c.oid, 'USAGE')         as anon_seq_usage,
       has_sequence_privilege('anon', c.oid, 'UPDATE')        as anon_seq_update,
       has_sequence_privilege('authenticated', c.oid, 'USAGE') as auth_seq_usage
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
union all
select c.relname, c.relkind, pg_get_userbyid(c.relowner),
       coalesce(c.relacl::text, '<NULL: owner-only>'), null, null, null
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm', 'f')
order by relkind, relname;

-- A5. EVERY FUNCTION IN public — flags anything outside the expected 17
-- (stale overloads keep their own, possibly broad, ACLs) and fingerprints bodies.
-- NOTE: proacl NULL means built-in default = PUBLIC EXECUTE, regardless of
-- pg_default_acl (PostgreSQL docs, catalog pg_default_acl).
with expected(sig) as (values
  ('public.is_admin()'), ('public.has_admin_role(text[])'), ('public.handle_new_user()'),
  ('public.preview_booking_pricing(text, integer, text, text)'),
  ('public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)'),
  ('public.unsubscribe_marketing_email(text, text)'), ('public.export_my_data()'),
  ('public.fn_apply_revision_payload(text, text, jsonb)'),
  ('public.approve_publish_request(uuid, text, text)'), ('public.restore_content_revision(uuid)'),
  ('public.open_privileged_session(text)'), ('public.validate_privileged_session(uuid)'),
  ('public.revoke_privileged_session(uuid)'), ('public.inspect_database_readiness()'),
  ('public.fn_profiles_guard()'), ('public.fn_bookings_guard()'), ('public.fn_publish_requests_guard()')
)
select
  format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) as func_sig,
  case when e.sig is null then 'UNEXPECTED_EXTRA_FUNCTION' else 'EXPECTED' end as catalog_status,
  pg_get_userbyid(p.proowner)                       as owner_role,
  p.prosecdef                                       as security_definer,
  coalesce(array_to_string(p.proconfig, ', '), '<NONE>') as proconfig,
  coalesce(p.proacl::text, '<NULL: PUBLIC=X built-in>') as raw_proacl,
  (p.proacl is null
   or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
                                                    as public_exec_effective,
  has_function_privilege('anon', p.oid, 'EXECUTE')  as anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
  md5(p.prosrc)                                     as body_md5,
  length(p.prosrc)                                  as body_length,
  -- Version discriminators (Stage 6 is_admin/has_admin_role read admin_role_assignments)
  case when p.proname in ('is_admin', 'has_admin_role')
       then p.prosrc ilike '%admin_role_assignments%' end as is_stage6_rbac_body
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join expected e on to_regprocedure(e.sig)::oid = p.oid
where n.nspname = 'public' and p.prokind in ('f', 'p')
order by catalog_status desc, func_sig;

-- A6. LEGACY BROAD POLICIES THAT MUST BE ABSENT AFTER STAGE 6
-- (SETUP_ALL.sql re-creates these if it is re-run after Stage 6.)
with legacy(table_name, policy_name) as (values
  ('bookings', 'bookings_anon_insert'), ('bookings', 'bookings_admin_all'),
  ('treks', 'treks_admin_all'), ('coupons', 'coupons_admin_all'),
  ('coupon_redemptions', 'coupon_redemptions_admin_all')
)
select l.table_name, l.policy_name,
       case when p.policyname is null then 'ABSENT (expected after Stage 6)'
            else 'PRESENT: ' || p.cmd || ' USING ' || coalesce(p.qual, '-') || ' CHECK ' || coalesce(p.with_check, '-') end as status
from legacy l
left join pg_policies p on p.schemaname = 'public' and p.tablename = l.table_name and p.policyname = l.policy_name
order by l.table_name, l.policy_name;

-- A7. RLS ENABLED / FORCED ON EVERY public TABLE (remediation grants rely on RLS)
select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policy_count,
       pg_get_userbyid(c.relowner) as owner_role
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
order by c.relrowsecurity, c.relname;

-- A8. REQUIRED TRIGGERS
with expected(table_schema, table_name, trigger_name) as (values
  ('auth', 'users', 'on_auth_user_created'),
  ('public', 'profiles', 'trg_profiles_guard'),
  ('public', 'bookings', 'trg_bookings_guard'),
  ('public', 'publish_requests', 'trg_publish_requests_guard')
)
select e.table_schema, e.table_name, e.trigger_name,
       case when t.oid is null then 'MISSING' when t.tgenabled = 'D' then 'DISABLED' else 'PRESENT' end as status,
       coalesce(t.tgfoid::regprocedure::text, '-') as trigger_function
from expected e
left join pg_namespace n on n.nspname = e.table_schema
left join pg_class c on c.relnamespace = n.oid and c.relname = e.table_name
left join pg_trigger t on t.tgrelid = c.oid and t.tgname = e.trigger_name and not t.tgisinternal
order by e.table_schema, e.table_name;

-- A9. INSTALLED EXTENSIONS (owner/schema matter for the global function default change)
select e.extname, e.extversion, n.nspname as extension_schema, pg_get_userbyid(e.extowner) as extension_owner
from pg_extension e
join pg_namespace n on n.oid = e.extnamespace
order by e.extname;
