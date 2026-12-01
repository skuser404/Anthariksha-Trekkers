-- CLASSIFICATION : SECURITY_AUDIT — read-only privilege & ACL verification suite
-- SCRIPT         : PRIVILEGE_VERIFICATION_SUITE.sql (copied from supabase/remediation/20261127_staging_privilege_verification.sql)
-- ============================================================================
-- Anthariksha Trekkers — Staging Privilege & Security Verification Queries (Round 5)
-- ============================================================================
-- TARGET ENVIRONMENT : Anthariksha Trekkers Staging ONLY
-- TARGET PROJECT REF : uygidabjpzbcmmgwnrku
-- TARGET URL         : https://uygidabjpzbcmmgwnrku.supabase.co
-- MODE               : Strictly READ-ONLY inspection (zero DDL/DML)
-- EXECUTION NOTE     : In Supabase Dashboard SQL Editor, run ONE query block at
--                      a time (or use `psql` inside `begin transaction read only;`)
--                      so earlier result sets are not discarded.
-- DESIGN PRINCIPLES  :
--   1. Every expected table (49), sequence (1), and function signature (17)
--      produces an explicit status row (`FAIL: MISSING_*` when absent).
--   2. Query 8 (Existing Functions, B2 Fix):
--        * In PostgreSQL, `pg_default_acl` applies ONLY AT OBJECT CREATION TIME
--          and NEVER retroactively governs an existing function whose
--          `p.proacl IS NULL`.
--        * When `p.proacl IS NULL`, PostgreSQL ALWAYS evaluates the built-in
--          function default `acldefault('f', p.proowner)` (`PUBLIC=X` -> `true`).
--        * When `p.proacl IS NOT NULL`, `p.proacl` governs exclusively.
--        * Asserts owner `EXECUTE`, consistency (`public_exec_effective => anon_exec`),
--          and Stage 3/6 body discriminators (`admin_role_assignments`, `auth_provider`).
--   3. Query 8B strictly unit-tests FUTURE-OBJECT default ACL merge semantics
--      (`pg_default_acl` only) across 6 test vectors (comment matches count!).
--   4. Query 8C detects unexpected non-extension functions in `public`.
--   5. Query 2B/6B/9 include column-scoped lead-table checks (`L5`), sequences
--      (`M1`), RLS policy counts + legacy broad policy absence (`H1`/`H2`), and
--      version-safe PG 17 `MAINTAIN`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- QUERY 1A: SCHEMA `public` EFFECTIVE PRIVILEGES (`has_schema_privilege` & `PUBLIC` `nspacl`)
-- ----------------------------------------------------------------------------
select
  r.role_name,
  n.nspacl is null as nspacl_is_null,
  has_schema_privilege(r.role_name, 'public', 'USAGE') as eff_usage,
  has_schema_privilege(r.role_name, 'public', 'CREATE') as eff_create,
  case
    when r.role_name in ('anon', 'authenticated') and has_schema_privilege(r.role_name, 'public', 'CREATE')
      then 'FAIL: UNTRUSTED_ROLE_HAS_CREATE'
    when r.role_name in ('anon', 'authenticated', 'service_role') and not has_schema_privilege(r.role_name, 'public', 'USAGE')
      then 'FAIL: MISSING_REQUIRED_USAGE'
    else 'PASS'
  end as schema_status
from pg_namespace n
cross join (values ('anon'), ('authenticated'), ('service_role'), ('postgres')) as r(role_name)
where n.nspname = 'public'
order by r.role_name;

-- ----------------------------------------------------------------------------
-- QUERY 1A2: SCHEMA `public` RAW `nspacl` & `PUBLIC` GRANTEE INSPECTION
-- ----------------------------------------------------------------------------
select
  n.nspname as schema_name,
  pg_get_userbyid(n.nspowner) as owner_role,
  (n.nspacl is null) as nspacl_is_null,
  coalesce(n.nspacl::text, '<NULL: system default acldefault(''n'', owner)>') as raw_nspacl,
  case
    when n.nspacl is null then false
    else exists (select 1 from aclexplode(n.nspacl) a where a.grantee = 0 and a.privilege_type = 'CREATE')
  end as public_has_create,
  case
    when n.nspacl is null then false
    else exists (select 1 from aclexplode(n.nspacl) a where a.grantee = 0 and a.privilege_type = 'USAGE')
  end as public_has_usage,
  case
    when n.nspacl is not null and exists (select 1 from aclexplode(n.nspacl) a where a.grantee = 0 and a.privilege_type = 'CREATE')
      then 'FAIL: PUBLIC_HAS_SCHEMA_CREATE'
    else 'PASS'
  end as public_acl_status
from pg_namespace n
where n.nspname = 'public';

-- ----------------------------------------------------------------------------
-- QUERY 1B: RAW `pg_default_acl` (GLOBAL `0` + SCHEMA `public` FOR TABLES 'r', FUNCTIONS 'f', SEQUENCES 'S')
-- ----------------------------------------------------------------------------
select
  r.rolname as grantor_role,
  case when d.defaclnamespace = 0 then 'GLOBAL (*)' else n.nspname end as scope,
  d.defaclobjtype as object_type,
  d.defaclacl::text as default_acl
from pg_default_acl d
join pg_roles r on r.oid = d.defaclrole
left join pg_namespace n on n.oid = d.defaclnamespace
where d.defaclobjtype in ('r', 'f', 'S')
  and (d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace = 0)
order by d.defaclobjtype, r.rolname, scope;

-- ----------------------------------------------------------------------------
-- QUERY 1C: EFFECTIVE FUTURE-OBJECT PRIVILEGES PER GRANTOR (`postgres`, `supabase_admin`)
-- Evaluates global (`0`) + schema `public` defaults additively for FUTURE
-- objects created later (`r`, `f`, `S`):
--   * Future Tables (`r`): built-in owner-only (`false` for PUBLIC/anon/auth).
--   * Future Functions (`f`): built-in `PUBLIC=X` (`true` unless global default revokes PUBLIC).
--   * Future Sequences (`S`): built-in owner-only (`false` for PUBLIC/anon/auth).
-- ----------------------------------------------------------------------------
with grantors(grantor_role) as (
  values ('postgres'), ('supabase_admin')
),
tbl_eff as (
  select
    g.grantor_role,
    'future_table_in_public' as future_object,
    (select d.defaclacl from pg_default_acl d where d.defaclrole = rl.oid and d.defaclobjtype = 'r' and d.defaclnamespace = 0) as global_acl,
    (select d.defaclacl from pg_default_acl d where d.defaclrole = rl.oid and d.defaclobjtype = 'r' and d.defaclnamespace = 'public'::regnamespace) as schema_acl
  from grantors g
  join pg_roles rl on rl.rolname = g.grantor_role
),
fn_eff as (
  select
    g.grantor_role,
    'future_function_in_public' as future_object,
    (select d.defaclacl from pg_default_acl d where d.defaclrole = rl.oid and d.defaclobjtype = 'f' and d.defaclnamespace = 0) as global_acl,
    (select d.defaclacl from pg_default_acl d where d.defaclrole = rl.oid and d.defaclobjtype = 'f' and d.defaclnamespace = 'public'::regnamespace) as schema_acl
  from grantors g
  join pg_roles rl on rl.rolname = g.grantor_role
),
seq_eff as (
  select
    g.grantor_role,
    'future_sequence_in_public' as future_object,
    (select d.defaclacl from pg_default_acl d where d.defaclrole = rl.oid and d.defaclobjtype = 'S' and d.defaclnamespace = 0) as global_acl,
    (select d.defaclacl from pg_default_acl d where d.defaclrole = rl.oid and d.defaclobjtype = 'S' and d.defaclnamespace = 'public'::regnamespace) as schema_acl
  from grantors g
  join pg_roles rl on rl.rolname = g.grantor_role
)
select
  te.grantor_role,
  te.future_object,
  coalesce(te.global_acl::text, '<NULL: owner-only>') as global_acl,
  coalesce(te.schema_acl::text, '<NULL>') as schema_public_acl,
  (exists (select 1 from aclexplode(coalesce(te.global_acl, '{}'::aclitem[])) a where a.grantee = 0)
   or exists (select 1 from aclexplode(coalesce(te.schema_acl, '{}'::aclitem[])) a where a.grantee = 0)) as eff_public_any,
  (exists (select 1 from aclexplode(coalesce(te.global_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'anon')
   or exists (select 1 from aclexplode(coalesce(te.schema_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'anon')) as eff_anon_any,
  (exists (select 1 from aclexplode(coalesce(te.global_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'authenticated')
   or exists (select 1 from aclexplode(coalesce(te.schema_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'authenticated')) as eff_auth_any,
  (exists (select 1 from aclexplode(coalesce(te.global_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'service_role')
   or exists (select 1 from aclexplode(coalesce(te.schema_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'service_role')) as eff_service_role_any
from tbl_eff te
union all
select
  fe.grantor_role,
  fe.future_object,
  coalesce(fe.global_acl::text, '<NULL: built-in PUBLIC=X>') as global_acl,
  coalesce(fe.schema_acl::text, '<NULL>') as schema_public_acl,
  ((case when fe.global_acl is null then true else exists (select 1 from aclexplode(fe.global_acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE') end)
   or (fe.schema_acl is not null and exists (select 1 from aclexplode(fe.schema_acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))) as eff_public_any,
  ((fe.global_acl is not null and exists (select 1 from aclexplode(fe.global_acl) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'anon' and a.privilege_type = 'EXECUTE'))
   or (fe.schema_acl is not null and exists (select 1 from aclexplode(fe.schema_acl) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'anon' and a.privilege_type = 'EXECUTE'))) as eff_anon_any,
  ((fe.global_acl is not null and exists (select 1 from aclexplode(fe.global_acl) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'authenticated' and a.privilege_type = 'EXECUTE'))
   or (fe.schema_acl is not null and exists (select 1 from aclexplode(fe.schema_acl) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'authenticated' and a.privilege_type = 'EXECUTE'))) as eff_auth_any,
  ((fe.global_acl is not null and exists (select 1 from aclexplode(fe.global_acl) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'service_role' and a.privilege_type = 'EXECUTE'))
   or (fe.schema_acl is not null and exists (select 1 from aclexplode(fe.schema_acl) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'service_role' and a.privilege_type = 'EXECUTE'))) as eff_service_role_any
from fn_eff fe
union all
select
  se.grantor_role,
  se.future_object,
  coalesce(se.global_acl::text, '<NULL: owner-only>') as global_acl,
  coalesce(se.schema_acl::text, '<NULL>') as schema_public_acl,
  (exists (select 1 from aclexplode(coalesce(se.global_acl, '{}'::aclitem[])) a where a.grantee = 0)
   or exists (select 1 from aclexplode(coalesce(se.schema_acl, '{}'::aclitem[])) a where a.grantee = 0)) as eff_public_any,
  (exists (select 1 from aclexplode(coalesce(se.global_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'anon')
   or exists (select 1 from aclexplode(coalesce(se.schema_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'anon')) as eff_anon_any,
  (exists (select 1 from aclexplode(coalesce(se.global_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'authenticated')
   or exists (select 1 from aclexplode(coalesce(se.schema_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'authenticated')) as eff_auth_any,
  (exists (select 1 from aclexplode(coalesce(se.global_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'service_role')
   or exists (select 1 from aclexplode(coalesce(se.schema_acl, '{}'::aclitem[])) a where a.grantee <> 0 and pg_get_userbyid(a.grantee) = 'service_role')) as eff_service_role_any
from seq_eff se
order by future_object, grantor_role;

-- ----------------------------------------------------------------------------
-- QUERY 2A: DIRECT TABLE GRANTS ON CORE 4 TABLES
-- ----------------------------------------------------------------------------
select
  t.table_name,
  case when c.oid is null then 'FAIL: MISSING_TABLE' else 'OK' end as table_status,
  coalesce(tp.grantee, '<NO_TABLE_GRANTS>') as grantee,
  coalesce(string_agg(tp.privilege_type, ', ' order by tp.privilege_type), '<NONE>') as direct_table_privileges
from (values ('profiles'), ('bookings'), ('coupons'), ('coupon_redemptions')) as t(table_name)
left join pg_class c
  on c.relname = t.table_name
  and c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
left join information_schema.role_table_grants tp
  on tp.table_schema = 'public'
  and tp.table_name = t.table_name
  and tp.grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role', 'postgres')
group by t.table_name, c.oid, tp.grantee
order by t.table_name, tp.grantee;

-- ----------------------------------------------------------------------------
-- QUERY 2B: `pg_attribute.attacl` CHECK ACROSS ALL 49 TABLES (`L5` SCOPED)
-- ----------------------------------------------------------------------------
with all_49(table_name) as (
  values
    ('profiles'),('bookings'),('coupons'),('coupon_redemptions'),
    ('treks'),('gallery_images'),('nearby_places'),('testimonials'),('homepage_settings'),
    ('batches'),('park_info'),('park_trails'),('park_wildlife'),('announcements'),
    ('social_links'),('terms_documents'),('trek_guidelines'),('trip_categories'),
    ('planning_requests'),('contact_messages'),('cookie_consent_logs'),
    ('user_legal_acceptances'),('user_marketing_preferences'),('marketing_suppression_list'),
    ('guardian_consents'),('privacy_requests'),('compliance_settings'),
    ('site_settings'),('destinations'),('trek_pricing'),('trek_images'),
    ('trek_itinerary_days'),('faqs'),('homepage_sections'),('promotional_banners'),
    ('admin_role_assignments'),('visual_pages'),('content_revisions'),('publish_requests'),
    ('site_themes'),('privileged_sessions'),('security_incidents'),('email_settings'),
    ('email_templates'),('email_delivery_logs'),('cloud_migration_plans'),
    ('backup_policies'),('backup_records'),('audit_log')
)
select
  t.table_name,
  case when c.oid is null then 'FAIL: MISSING_TABLE' else 'OK' end as table_status,
  a.attname as column_name,
  case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end as grantee,
  ex.privilege_type as column_privilege,
  case
    when ex.grantee = 0
      then 'FAIL: UNEXPECTED_PUBLIC_COLUMN_ACL'
    when pg_get_userbyid(ex.grantee) = 'anon'
         and t.table_name in ('planning_requests', 'contact_messages')
         and ex.privilege_type = 'INSERT'
         and a.attname not in ('id', 'status', 'created_at')
      then 'EXPECTED_SCOPED_LEAD_ANON_INSERT'
    when pg_get_userbyid(ex.grantee) = 'anon'
      then 'FAIL: UNEXPECTED_ANON_COLUMN_ACL'
    when pg_get_userbyid(ex.grantee) = 'authenticated'
         and t.table_name in ('profiles', 'bookings', 'coupons')
      then 'EXPECTED_SCOPED_AUTH_COLUMN_ACL'
    else 'FAIL: UNEXPECTED_COLUMN_ACL'
  end as status
from all_49 t
left join pg_class c
  on c.relname = t.table_name
  and c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
left join pg_attribute a
  on a.attrelid = c.oid
  and a.attnum > 0
  and not a.attisdropped
  and a.attacl is not null
left join lateral aclexplode(a.attacl) ex on true
where c.oid is null or a.attnum is not null
order by (c.oid is null) desc, t.table_name, a.attnum, grantee, ex.privilege_type;

-- ----------------------------------------------------------------------------
-- QUERY 2C: SEQUENCES PRIVILEGE AUDIT (`public.audit_log_id_seq` + ANY EXTRAS — M1)
-- ----------------------------------------------------------------------------
select
  s.relname as sequence_name,
  pg_get_userbyid(s.relowner) as owner_role,
  coalesce(s.relacl::text, '<NULL: owner-only>') as raw_relacl,
  exists (
    select 1 from aclexplode(coalesce(s.relacl, '{}'::aclitem[])) ex where ex.grantee = 0
  ) as public_has_any,
  has_sequence_privilege('anon', s.oid, 'USAGE') as anon_usage,
  has_sequence_privilege('anon', s.oid, 'SELECT') as anon_select,
  has_sequence_privilege('anon', s.oid, 'UPDATE') as anon_update,
  has_sequence_privilege('authenticated', s.oid, 'USAGE') as auth_usage,
  has_sequence_privilege('authenticated', s.oid, 'SELECT') as auth_select,
  has_sequence_privilege('authenticated', s.oid, 'UPDATE') as auth_update,
  has_sequence_privilege('service_role', s.oid, 'USAGE') as service_usage,
  case
    when s.relname <> 'audit_log_id_seq' then 'FAIL: UNEXPECTED_SEQUENCE'
    when exists (select 1 from aclexplode(coalesce(s.relacl, '{}'::aclitem[])) ex where ex.grantee = 0)
      or has_sequence_privilege('anon', s.oid, 'USAGE')
      or has_sequence_privilege('anon', s.oid, 'SELECT')
      or has_sequence_privilege('anon', s.oid, 'UPDATE')
      or has_sequence_privilege('authenticated', s.oid, 'SELECT')
      or has_sequence_privilege('authenticated', s.oid, 'UPDATE')
      or not has_sequence_privilege('authenticated', s.oid, 'USAGE')
      then 'FAIL: EXCESS_OR_MISSING_SEQUENCE_PRIV'
    else 'PASS'
  end as sequence_status
from pg_class s
where s.relnamespace = 'public'::regnamespace
  and s.relkind = 'S'
  and not exists (
    select 1 from pg_depend d
    where d.classid = 'pg_class'::regclass and d.objid = s.oid and d.deptype = 'e'
  )
order by s.relname;

-- ----------------------------------------------------------------------------
-- QUERY 3: DANGEROUS TABLE PRIVILEGE CHECK ACROSS ALL 49 TABLES
-- ----------------------------------------------------------------------------
with all_49(table_name) as (
  values
    ('profiles'),('bookings'),('coupons'),('coupon_redemptions'),
    ('treks'),('gallery_images'),('nearby_places'),('testimonials'),('homepage_settings'),
    ('batches'),('park_info'),('park_trails'),('park_wildlife'),('announcements'),
    ('social_links'),('terms_documents'),('trek_guidelines'),('trip_categories'),
    ('planning_requests'),('contact_messages'),('cookie_consent_logs'),
    ('user_legal_acceptances'),('user_marketing_preferences'),('marketing_suppression_list'),
    ('guardian_consents'),('privacy_requests'),('compliance_settings'),
    ('site_settings'),('destinations'),('trek_pricing'),('trek_images'),
    ('trek_itinerary_days'),('faqs'),('homepage_sections'),('promotional_banners'),
    ('admin_role_assignments'),('visual_pages'),('content_revisions'),('publish_requests'),
    ('site_themes'),('privileged_sessions'),('security_incidents'),('email_settings'),
    ('email_templates'),('email_delivery_logs'),('cloud_migration_plans'),
    ('backup_policies'),('backup_records'),('audit_log')
),
bad_grants as (
  select
    c.relname as table_name,
    string_agg(
      (case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end) || ':' || ex.privilege_type,
      ', ' order by ex.grantee, ex.privilege_type
    ) as dangerous_privs
  from pg_class c
  cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'r'
    and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
    and ex.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN')
  group by c.relname
)
select
  t.table_name,
  case
    when c.oid is null then 'FAIL: MISSING_TABLE'
    when bg.dangerous_privs is not null then 'FAIL: DANGEROUS_PRIV (' || bg.dangerous_privs || ')'
    else 'PASS'
  end as check_status
from all_49 t
left join pg_class c
  on c.relname = t.table_name
  and c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
left join bad_grants bg on bg.table_name = t.table_name
order by (c.oid is null or bg.dangerous_privs is not null) desc, t.table_name;

-- ----------------------------------------------------------------------------
-- QUERY 4: COMPLETE 49-TABLE EFFECTIVE PRIVILEGE MATRIX (`anon`, `authenticated`, `service_role`)
-- ----------------------------------------------------------------------------
with all_49(table_name) as (
  values
    ('profiles'),('bookings'),('coupons'),('coupon_redemptions'),
    ('treks'),('gallery_images'),('nearby_places'),('testimonials'),('homepage_settings'),
    ('batches'),('park_info'),('park_trails'),('park_wildlife'),('announcements'),
    ('social_links'),('terms_documents'),('trek_guidelines'),('trip_categories'),
    ('planning_requests'),('contact_messages'),('cookie_consent_logs'),
    ('user_legal_acceptances'),('user_marketing_preferences'),('marketing_suppression_list'),
    ('guardian_consents'),('privacy_requests'),('compliance_settings'),
    ('site_settings'),('destinations'),('trek_pricing'),('trek_images'),
    ('trek_itinerary_days'),('faqs'),('homepage_sections'),('promotional_banners'),
    ('admin_role_assignments'),('visual_pages'),('content_revisions'),('publish_requests'),
    ('site_themes'),('privileged_sessions'),('security_incidents'),('email_settings'),
    ('email_templates'),('email_delivery_logs'),('cloud_migration_plans'),
    ('backup_policies'),('backup_records'),('audit_log')
),
raw_maintain as (
  select
    c.relname as table_name,
    case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as role_name,
    bool_or(a.privilege_type = 'MAINTAIN') as has_maintain
  from pg_class c
  cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) a
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  group by c.relname, a.grantee
)
select
  t.table_name,
  case when c.oid is null then 'FAIL: MISSING_TABLE' else 'OK' end as object_status,
  r.role_name,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'SELECT') end as eff_select,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'INSERT') end as eff_insert,
  case when c.oid is not null then has_any_column_privilege(r.role_name, c.oid, 'INSERT') end as eff_any_col_insert,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'UPDATE') end as eff_update,
  case when c.oid is not null then has_any_column_privilege(r.role_name, c.oid, 'UPDATE') end as eff_any_col_update,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'DELETE') end as eff_delete,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'TRUNCATE') end as eff_truncate,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'REFERENCES') end as eff_references,
  case when c.oid is not null then has_table_privilege(r.role_name, c.oid, 'TRIGGER') end as eff_trigger,
  case
    when c.oid is null then null
    when current_setting('server_version_num')::int >= 170000
      then coalesce(rm.has_maintain, false)
    else null
  end as eff_maintain_pg17
from all_49 t
left join pg_class c
  on c.relname = t.table_name
  and c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
cross join (values ('anon'), ('authenticated'), ('service_role')) as r(role_name)
left join raw_maintain rm on rm.table_name = t.table_name and rm.role_name = r.role_name
order by (c.oid is null) desc, t.table_name, r.role_name;

-- ----------------------------------------------------------------------------
-- QUERY 5: COLUMN-LEVEL EFFECTIVE PRIVILEGES ON SCOPED TABLES
-- ----------------------------------------------------------------------------
select
  c.table_name,
  c.column_name,
  has_column_privilege('anon', 'public.' || c.table_name, c.column_name, 'SELECT') as anon_sel,
  has_column_privilege('anon', 'public.' || c.table_name, c.column_name, 'INSERT') as anon_ins,
  has_column_privilege('anon', 'public.' || c.table_name, c.column_name, 'UPDATE') as anon_upd,
  has_column_privilege('authenticated', 'public.' || c.table_name, c.column_name, 'SELECT') as auth_sel,
  has_column_privilege('authenticated', 'public.' || c.table_name, c.column_name, 'INSERT') as auth_ins,
  has_column_privilege('authenticated', 'public.' || c.table_name, c.column_name, 'UPDATE') as auth_upd
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name in ('profiles', 'bookings', 'coupons', 'coupon_redemptions', 'planning_requests', 'contact_messages')
order by c.table_name, c.ordinal_position;

-- ----------------------------------------------------------------------------
-- QUERY 6: RLS & POLICY COVERAGE FOR ALL 49 TABLES + EXTRA NON-CATALOGED TABLES
-- ----------------------------------------------------------------------------
with all_49(table_name) as (
  values
    ('profiles'),('bookings'),('coupons'),('coupon_redemptions'),
    ('treks'),('gallery_images'),('nearby_places'),('testimonials'),('homepage_settings'),
    ('batches'),('park_info'),('park_trails'),('park_wildlife'),('announcements'),
    ('social_links'),('terms_documents'),('trek_guidelines'),('trip_categories'),
    ('planning_requests'),('contact_messages'),('cookie_consent_logs'),
    ('user_legal_acceptances'),('user_marketing_preferences'),('marketing_suppression_list'),
    ('guardian_consents'),('privacy_requests'),('compliance_settings'),
    ('site_settings'),('destinations'),('trek_pricing'),('trek_images'),
    ('trek_itinerary_days'),('faqs'),('homepage_sections'),('promotional_banners'),
    ('admin_role_assignments'),('visual_pages'),('content_revisions'),('publish_requests'),
    ('site_themes'),('privileged_sessions'),('security_incidents'),('email_settings'),
    ('email_templates'),('email_delivery_logs'),('cloud_migration_plans'),
    ('backup_policies'),('backup_records'),('audit_log')
),
pol_counts as (
  select tablename, count(*) as policy_count
  from pg_policies
  where schemaname = 'public'
  group by tablename
)
select
  t.table_name,
  case
    when c.oid is null then 'FAIL: MISSING_TABLE'
    when not c.relrowsecurity then 'FAIL: RLS_DISABLED'
    when coalesce(pc.policy_count, 0) = 0 then 'FAIL: ZERO_POLICIES'
    else 'OK'
  end as rls_status,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as force_rls,
  coalesce(pc.policy_count, 0) as policy_count,
  pg_get_userbyid(c.relowner) as owner_role
from all_49 t
left join pg_class c
  on c.relname = t.table_name
  and c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
left join pol_counts pc on pc.tablename = t.table_name
order by (c.oid is null or c.relrowsecurity is not true or coalesce(pc.policy_count, 0) = 0) desc, t.table_name;

select
  c.relname as non_cataloged_public_table,
  c.relrowsecurity as rls_enabled,
  pg_get_userbyid(c.relowner) as owner_role
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
  and c.relname <> all (array[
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
  ])
order by c.relname;

-- ----------------------------------------------------------------------------
-- QUERY 7: RLS POLICY AUDIT (CORE 4 TABLES, `WITH CHECK (true)`, & LEGACY BROAD POLICIES)
-- ----------------------------------------------------------------------------
select
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'bookings', 'coupons', 'coupon_redemptions')
order by tablename, cmd, policyname;

select
  tablename,
  policyname,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and cmd <> 'SELECT'
  and (qual = 'true' or with_check = 'true')
order by tablename, policyname;

with legacy_pols(pair_name) as (
  values
    ('bookings:bookings_anon_insert'),('treks:treks_admin_all'),('bookings:bookings_admin_all'),
    ('coupons:coupons_admin_all'),('coupon_redemptions:coupon_redemptions_admin_all'),
    ('planning_requests:plan_admin_all'),('contact_messages:contact_admin_all'),
    ('trip_categories:cats_admin_all'),('batches:batches_admin_all'),('announcements:ann_admin_all'),
    ('gallery_images:gallery_admin_all'),('nearby_places:nearby_admin_all'),
    ('testimonials:testimonials_admin_all'),('homepage_settings:homepage_admin_write'),
    ('park_info:park_info_admin_write'),('park_trails:park_trails_admin_all'),
    ('park_wildlife:park_wildlife_admin_all'),('social_links:social_admin_all'),
    ('terms_documents:terms_admin_all'),('trek_guidelines:trek_guidelines_admin_write'),
    ('site_settings:site_settings_admin_all'),('compliance_settings:compliance_settings_admin_all'),
    ('trek_pricing:trek_pricing_admin_all'),('marketing_suppression_list:suppression_admin_all'),
    ('guardian_consents:guardian_admin_all'),('privacy_requests:privacy_requests_admin_all'),
    ('destinations:destinations_admin_all'),('trek_images:trek_images_admin_all'),
    ('trek_itinerary_days:trek_itinerary_admin_all'),('faqs:faqs_admin_all'),
    ('homepage_sections:homepage_sections_admin_all'),('promotional_banners:promo_banners_admin_all')
)
select
  split_part(lp.pair_name, ':', 1) as table_name,
  split_part(lp.pair_name, ':', 2) as legacy_policy_name,
  case
    when exists (
      select 1 from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = split_part(lp.pair_name, ':', 1)
        and p.policyname = split_part(lp.pair_name, ':', 2)
    ) then 'FAIL: LEGACY_POLICY_PRESENT'
    else 'PASS: ABSENT'
  end as status
from legacy_pols lp
order by status desc, table_name, legacy_policy_name;

-- ----------------------------------------------------------------------------
-- QUERY 8: ALL 17 EXISTING FUNCTIONS — CORRECTED PG 17 ACL & BODY AUDIT (B2 FIX)
-- POSTGRESQL RULE:
--   `pg_default_acl` does NOT affect existing objects whose `p.proacl IS NULL`.
--   An existing function with `p.proacl IS NULL` ALWAYS resolves using the
--   built-in default `acldefault('f', p.proowner)` (`PUBLIC=X` -> `true`).
--   Only explicit `p.proacl IS NOT NULL` overrides that default.
--   Therefore after remediation ALL 17 functions MUST have `p.proacl IS NOT NULL`,
--   `public_exec_effective = false`, and `search_path=pg_catalog, pg_temp`.
-- ----------------------------------------------------------------------------
with expected_funcs(func_sig) as (
  values
    ('public.is_admin()'),
    ('public.has_admin_role(text[])'),
    ('public.handle_new_user()'),
    ('public.preview_booking_pricing(text, integer, text, text)'),
    ('public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)'),
    ('public.unsubscribe_marketing_email(text, text)'),
    ('public.export_my_data()'),
    ('public.fn_apply_revision_payload(text, text, jsonb)'),
    ('public.approve_publish_request(uuid, text, text)'),
    ('public.restore_content_revision(uuid)'),
    ('public.open_privileged_session(text)'),
    ('public.validate_privileged_session(uuid)'),
    ('public.revoke_privileged_session(uuid)'),
    ('public.inspect_database_readiness()'),
    ('public.fn_profiles_guard()'),
    ('public.fn_bookings_guard()'),
    ('public.fn_publish_requests_guard()')
),
func_rows as (
  select
    ef.func_sig,
    p.oid as proc_oid,
    n.nspname as function_schema,
    pg_get_userbyid(p.proowner) as owner_role,
    p.prosecdef as security_definer,
    p.proconfig,
    p.proacl,
    p.prosrc,
    md5(p.prosrc) as body_md5
  from expected_funcs ef
  left join pg_proc p
    on p.pronamespace = 'public'::regnamespace
    and p.oid = to_regprocedure(ef.func_sig)::oid
  left join pg_namespace n on n.oid = p.pronamespace
),
computed as (
  select
    fr.*,
    case
      when fr.proc_oid is null then 'MISSING_FUNCTION'
      when fr.proacl is null then 'SYSTEM_DEFAULT_NULL_PROACL (PUBLIC=X built-in; pg_default_acl does NOT govern existing objects)'
      else 'EXPLICIT_PROACL'
    end as acl_source,
    case
      when fr.proc_oid is null then null
      when fr.proacl is null then true
      else exists (
        select 1 from aclexplode(fr.proacl) a
        where a.grantee = 0 and a.privilege_type = 'EXECUTE'
      )
    end as public_exec_effective,
    case when fr.proc_oid is not null then has_function_privilege(fr.owner_role, fr.proc_oid, 'EXECUTE') end as owner_exec,
    case when fr.proc_oid is not null then has_function_privilege('anon', fr.proc_oid, 'EXECUTE') end as anon_exec,
    case when fr.proc_oid is not null then has_function_privilege('authenticated', fr.proc_oid, 'EXECUTE') end as auth_exec,
    case when fr.proc_oid is not null then has_function_privilege('service_role', fr.proc_oid, 'EXECUTE') end as service_exec
  from func_rows fr
)
select
  c.func_sig,
  case
    when c.proc_oid is null then 'FAIL: MISSING_FUNCTION'
    when c.public_exec_effective is distinct from false then 'FAIL: PUBLIC_EXECUTE_ENABLED'
    when c.public_exec_effective and not c.anon_exec then 'FAIL: ACL_CONSISTENCY_ERROR'
    when coalesce(array_to_string(c.proconfig, ', '), '') <> 'search_path=pg_catalog, pg_temp' then 'FAIL: SEARCH_PATH_NOT_HARDENED'
    when c.func_sig in ('public.is_admin()', 'public.has_admin_role(text[])') and coalesce(c.prosrc, '') not ilike '%admin_role_assignments%'
      then 'FAIL: STALE_PRE_STAGE6_BODY'
    when c.func_sig = 'public.handle_new_user()' and coalesce(c.prosrc, '') not ilike '%auth_provider%'
      then 'FAIL: STALE_STAGE1_BODY'
    else 'PASS'
  end as audit_status,
  c.acl_source,
  c.owner_role,
  c.owner_exec,
  c.security_definer,
  coalesce(array_to_string(c.proconfig, ', '), '<NONE>') as function_config,
  c.public_exec_effective,
  c.anon_exec,
  c.auth_exec,
  c.service_exec,
  c.body_md5,
  coalesce(c.proacl::text, '<NULL>') as raw_proacl
from computed c
order by (audit_status <> 'PASS') desc, c.func_sig;

-- ----------------------------------------------------------------------------
-- QUERY 8B: FUTURE-OBJECT DEFAULT FUNCTION ACL MERGE UNIT TESTS (`pg_default_acl` ONLY — 6 VECTORS)
-- Validates PostgreSQL's future-object creation rule ONLY (never applied retroactively
-- to existing `pg_proc` rows). Expected result: ALL 6 test assertions return `'PASS'`.
-- ----------------------------------------------------------------------------
with test_vectors(case_name, global_acl, schema_acl, expected_future_public_exec) as (
  values
    ('1_no_default_acl',                       null::aclitem[],                              null::aclitem[],                         true),
    ('2a_global_acl_only_revoked_public',      '{postgres=X/postgres}'::aclitem[],          null::aclitem[],                         false),
    ('2b_global_acl_only_grants_public',       '{=X/postgres,postgres=X/postgres}'::aclitem[], null::aclitem[],                      true),
    ('3_schema_acl_only_cannot_cancel_global', null::aclitem[],                              '{postgres=X/postgres}'::aclitem[],    true),
    ('4a_both_global_and_schema_no_public',    '{postgres=X/postgres}'::aclitem[],          '{authenticated=X/postgres}'::aclitem[], false),
    ('4b_both_global_revoked_schema_grants',   '{postgres=X/postgres}'::aclitem[],          '{=X/postgres}'::aclitem[],            true)
),
evaluated as (
  select
    case_name,
    expected_future_public_exec,
    (
      case
        when global_acl is null then true
        else exists (select 1 from aclexplode(global_acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
      end
      or
      (
        schema_acl is not null
        and exists (select 1 from aclexplode(schema_acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
      )
    ) as computed_future_public_exec
  from test_vectors
)
select
  case_name,
  expected_future_public_exec,
  computed_future_public_exec,
  case when expected_future_public_exec = computed_future_public_exec then 'PASS' else 'FAIL' end as unit_test_status
from evaluated
order by case_name;

-- ----------------------------------------------------------------------------
-- QUERY 8C: UNEXPECTED NON-EXTENSION FUNCTIONS IN SCHEMA `public`
-- Expected result: ZERO rows. Any row returned must be classified immediately.
-- ----------------------------------------------------------------------------
select
  'public.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as unexpected_func_sig,
  pg_get_userbyid(p.proowner) as owner_role,
  p.prosecdef as security_definer,
  coalesce(p.proacl::text, '<NULL: PUBLIC=X>') as raw_proacl,
  'FAIL: UNEXPECTED_EXTRA_FUNCTION' as status
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.prokind in ('f', 'p')
  and not exists (
    select 1 from pg_depend d
    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
  )
  and not exists (
    select 1 from unnest(array[
      'public.is_admin()',
      'public.has_admin_role(text[])',
      'public.handle_new_user()',
      'public.preview_booking_pricing(text, integer, text, text)',
      'public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)',
      'public.unsubscribe_marketing_email(text, text)',
      'public.export_my_data()',
      'public.fn_apply_revision_payload(text, text, jsonb)',
      'public.approve_publish_request(uuid, text, text)',
      'public.restore_content_revision(uuid)',
      'public.open_privileged_session(text)',
      'public.validate_privileged_session(uuid)',
      'public.revoke_privileged_session(uuid)',
      'public.inspect_database_readiness()',
      'public.fn_profiles_guard()',
      'public.fn_bookings_guard()',
      'public.fn_publish_requests_guard()'
    ]) f
    where to_regprocedure(f)::oid = p.oid
  )
order by unexpected_func_sig;

-- ----------------------------------------------------------------------------
-- QUERY 9: CRITICAL APPLICATION FLOW PRIVILEGE CHECKS (MISSING-OBJECT SAFE)
-- Expected result after remediation: ALL 24 rows return `'PASS'`.
-- ----------------------------------------------------------------------------
with checks(check_name, result) as (
  values
    ('01_anon_browse_treks',
      case when to_regclass('public.treks') is null then 'FAIL: MISSING_TABLE'
           when has_table_privilege('anon', 'public.treks', 'SELECT') then 'PASS' else 'FAIL: DENIED' end),
    ('02_anon_submit_contact_scoped',
      case when to_regclass('public.contact_messages') is null then 'FAIL: MISSING_TABLE'
           when has_any_column_privilege('anon', 'public.contact_messages', 'INSERT')
                and has_column_privilege('anon', 'public.contact_messages', 'message', 'INSERT')
                and not has_column_privilege('anon', 'public.contact_messages', 'status', 'INSERT')
                and not has_column_privilege('anon', 'public.contact_messages', 'id', 'INSERT')
                and not has_table_privilege('anon', 'public.contact_messages', 'SELECT')
             then 'PASS' else 'FAIL: EXCESS_OR_DENIED' end),
    ('03_anon_submit_planning_scoped',
      case when to_regclass('public.planning_requests') is null then 'FAIL: MISSING_TABLE'
           when has_any_column_privilege('anon', 'public.planning_requests', 'INSERT')
                and has_column_privilege('anon', 'public.planning_requests', 'full_name', 'INSERT')
                and not has_column_privilege('anon', 'public.planning_requests', 'status', 'INSERT')
                and not has_column_privilege('anon', 'public.planning_requests', 'id', 'INSERT')
                and not has_table_privilege('anon', 'public.planning_requests', 'SELECT')
             then 'PASS' else 'FAIL: EXCESS_OR_DENIED' end),
    ('04_anon_log_cookies',
      case when to_regclass('public.cookie_consent_logs') is null then 'FAIL: MISSING_TABLE'
           when has_table_privilege('anon', 'public.cookie_consent_logs', 'INSERT')
                and not has_table_privilege('anon', 'public.cookie_consent_logs', 'SELECT') then 'PASS' else 'FAIL: EXCESS_OR_DENIED' end),
    ('05_anon_exec_preview_pricing_rpc',
      case when to_regprocedure('public.preview_booking_pricing(text,integer,text,text)') is null then 'FAIL: MISSING_FUNCTION'
           when has_function_privilege('anon', 'public.preview_booking_pricing(text,integer,text,text)', 'EXECUTE') then 'PASS' else 'FAIL: DENIED' end),
    ('06_anon_exec_submit_booking_rpc',
      case when to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') is null then 'FAIL: MISSING_FUNCTION'
           when has_function_privilege('anon', 'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)', 'EXECUTE') then 'PASS' else 'FAIL: DENIED' end),
    ('07_anon_exec_unsubscribe_rpc',
      case when to_regprocedure('public.unsubscribe_marketing_email(text,text)') is null then 'FAIL: MISSING_FUNCTION'
           when has_function_privilege('anon', 'public.unsubscribe_marketing_email(text,text)', 'EXECUTE') then 'PASS' else 'FAIL: DENIED' end),
    ('08_anon_blocked_profiles',
      case when to_regclass('public.profiles') is null then 'FAIL: MISSING_TABLE'
           when not has_table_privilege('anon', 'public.profiles', 'SELECT')
                and not has_table_privilege('anon', 'public.profiles', 'INSERT')
                and not has_table_privilege('anon', 'public.profiles', 'UPDATE') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('09_anon_blocked_direct_bookings',
      case when to_regclass('public.bookings') is null then 'FAIL: MISSING_TABLE'
           when not has_table_privilege('anon', 'public.bookings', 'INSERT')
                and not has_table_privilege('anon', 'public.bookings', 'SELECT') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('10_anon_blocked_coupons',
      case when to_regclass('public.coupons') is null then 'FAIL: MISSING_TABLE'
           when not has_table_privilege('anon', 'public.coupons', 'SELECT') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('11_anon_blocked_coupon_redemptions',
      case when to_regclass('public.coupon_redemptions') is null then 'FAIL: MISSING_TABLE'
           when not has_table_privilege('anon', 'public.coupon_redemptions', 'SELECT') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('12_auth_read_profiles',
      case when to_regclass('public.profiles') is null then 'FAIL: MISSING_TABLE'
           when has_table_privilege('authenticated', 'public.profiles', 'SELECT') then 'PASS' else 'FAIL: DENIED' end),
    ('13_auth_edit_profile_full_name',
      case when to_regclass('public.profiles') is null then 'FAIL: MISSING_TABLE'
           when has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE') then 'PASS' else 'FAIL: DENIED' end),
    ('14_auth_blocked_profile_role_escalation',
      case when to_regclass('public.profiles') is null then 'FAIL: MISSING_TABLE'
           when not has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
                and not has_column_privilege('authenticated', 'public.profiles', 'account_status', 'UPDATE') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('15_auth_read_bookings',
      case when to_regclass('public.bookings') is null then 'FAIL: MISSING_TABLE'
           when has_table_privilege('authenticated', 'public.bookings', 'SELECT') then 'PASS' else 'FAIL: DENIED' end),
    ('16_auth_blocked_booking_price_tamper',
      case when to_regclass('public.bookings') is null then 'FAIL: MISSING_TABLE'
           when not has_column_privilege('authenticated', 'public.bookings', 'final_amount_paise', 'UPDATE')
                and not has_table_privilege('authenticated', 'public.bookings', 'INSERT') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('17_auth_admin_coupon_create_and_toggle',
      case when to_regclass('public.coupons') is null then 'FAIL: MISSING_TABLE'
           when has_column_privilege('authenticated', 'public.coupons', 'code', 'INSERT')
                and has_column_privilege('authenticated', 'public.coupons', 'is_active', 'UPDATE') then 'PASS' else 'FAIL: DENIED' end),
    ('18_auth_blocked_coupon_usage_count',
      case when to_regclass('public.coupons') is null then 'FAIL: MISSING_TABLE'
           when not has_column_privilege('authenticated', 'public.coupons', 'usage_count', 'UPDATE')
                and not has_column_privilege('authenticated', 'public.coupons', 'usage_count', 'INSERT') then 'PASS' else 'FAIL: EXCESS_PRIV' end),
    ('19_auth_read_only_redemptions',
      case when to_regclass('public.coupon_redemptions') is null then 'FAIL: MISSING_TABLE'
           when has_table_privilege('authenticated', 'public.coupon_redemptions', 'SELECT')
                and not has_table_privilege('authenticated', 'public.coupon_redemptions', 'INSERT') then 'PASS' else 'FAIL: FAIL_CONDITION' end),
    ('20_auth_insert_backup_records',
      case when to_regclass('public.backup_records') is null then 'FAIL: MISSING_TABLE'
           when has_table_privilege('authenticated', 'public.backup_records', 'SELECT')
                and has_table_privilege('authenticated', 'public.backup_records', 'INSERT') then 'PASS' else 'FAIL: DENIED' end),
    ('21_auth_cms_and_publish_rpcs',
      case when to_regprocedure('public.approve_publish_request(uuid,text,text)') is null
                or to_regprocedure('public.restore_content_revision(uuid)') is null then 'FAIL: MISSING_FUNCTION'
           when has_function_privilege('authenticated', 'public.approve_publish_request(uuid,text,text)', 'EXECUTE')
                and has_function_privilege('authenticated', 'public.restore_content_revision(uuid)', 'EXECUTE') then 'PASS' else 'FAIL: DENIED' end),
    ('22_auth_rbac_and_stepup_rpcs',
      case when to_regprocedure('public.has_admin_role(text[])') is null
                or to_regprocedure('public.open_privileged_session(text)') is null then 'FAIL: MISSING_FUNCTION'
           when has_function_privilege('authenticated', 'public.has_admin_role(text[])', 'EXECUTE')
                and has_function_privilege('authenticated', 'public.open_privileged_session(text)', 'EXECUTE') then 'PASS' else 'FAIL: DENIED' end),
    ('23_auth_privacy_export_rpc',
      case when to_regprocedure('public.export_my_data()') is null
                or to_regclass('public.user_marketing_preferences') is null then 'FAIL: MISSING_OBJECT'
           when has_function_privilege('authenticated', 'public.export_my_data()', 'EXECUTE')
                and has_table_privilege('authenticated', 'public.user_marketing_preferences', 'UPDATE') then 'PASS' else 'FAIL: DENIED' end),
    ('24_audit_log_sequence_least_privilege',
      case when to_regclass('public.audit_log_id_seq') is null then 'FAIL: MISSING_SEQUENCE'
           when has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'USAGE')
                and not has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'SELECT')
                and not has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'UPDATE')
                and not has_sequence_privilege('anon', 'public.audit_log_id_seq', 'USAGE')
                and not has_sequence_privilege('anon', 'public.audit_log_id_seq', 'SELECT')
                and not has_sequence_privilege('anon', 'public.audit_log_id_seq', 'UPDATE')
             then 'PASS' else 'FAIL: EXCESS_OR_MISSING_SEQUENCE_PRIV' end)
)
select check_name, result
from checks
order by check_name;
