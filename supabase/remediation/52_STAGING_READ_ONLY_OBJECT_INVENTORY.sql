-- ============================================================================
-- Anthariksha Trekkers — Staging Read-Only Stage 1–6 Object & ACL Inventory
-- ============================================================================
-- TARGET ENVIRONMENT : Anthariksha Trekkers Staging ONLY
-- TARGET PROJECT REF : uygidabjpzbcmmgwnrku
-- TARGET URL         : https://uygidabjpzbcmmgwnrku.supabase.co
-- MODE               : Strictly READ-ONLY (zero DDL, zero DML, zero mutations)
-- EXECUTION NOTE (M3):
--   * Supabase Dashboard SQL Editor displays ONLY the LAST result set of a
--     multi-statement run. Run ONE query block at a time and export each
--     result set as CSV (`52_INV1.csv` .. `52_INV6.csv`), OR run the entire
--     file in `psql` wrapped in `BEGIN TRANSACTION READ ONLY; ... ROLLBACK;`.
-- PURPOSE            :
--   Run BEFORE any privilege remediation because Staging's last confirmed state
--   is Stage 1–3. Reports exact presence/absence of all 49 Stage 1–6 tables,
--   sequences (`audit_log_id_seq`), all 17 function identity signatures, critical
--   RLS policies, schema `public` privileges, global (`0`) + schema `pg_default_acl`
--   entries (`r`, `f`, `S`, `T`), and existing column-level `attacl`s.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- INVENTORY 1: STAGE-BY-STAGE MIGRATION READINESS SUMMARY
-- Expected if Stage 1–6 complete: missing_tables = 0 and missing_funcs = 0 for every stage.
-- If Stage 4–6 show missing > 0, apply missing migrations BEFORE privilege remediation.
-- ----------------------------------------------------------------------------
with expected_tables(stage, table_name) as (
  values
    ('Stage 1 (SETUP_ALL)', 'profiles'),
    ('Stage 1 (SETUP_ALL)', 'treks'),
    ('Stage 1 (SETUP_ALL)', 'bookings'),
    ('Stage 1 (SETUP_ALL)', 'audit_log'),
    ('Stage 1 (SETUP_ALL)', 'gallery_images'),
    ('Stage 1 (SETUP_ALL)', 'nearby_places'),
    ('Stage 1 (SETUP_ALL)', 'testimonials'),
    ('Stage 1 (SETUP_ALL)', 'homepage_settings'),
    ('Stage 1 (SETUP_ALL)', 'batches'),
    ('Stage 1 (SETUP_ALL)', 'park_info'),
    ('Stage 1 (SETUP_ALL)', 'park_trails'),
    ('Stage 1 (SETUP_ALL)', 'park_wildlife'),
    ('Stage 1 (SETUP_ALL)', 'announcements'),
    ('Stage 1 (SETUP_ALL)', 'social_links'),
    ('Stage 1 (SETUP_ALL)', 'terms_documents'),
    ('Stage 1 (SETUP_ALL)', 'trek_guidelines'),
    ('Stage 2 (UPGRADE_PLATFORM)', 'trip_categories'),
    ('Stage 2 (UPGRADE_PLATFORM)', 'planning_requests'),
    ('Stage 2 (UPGRADE_PLATFORM)', 'contact_messages'),
    ('Stage 3 (Customers & Coupons)', 'coupons'),
    ('Stage 3 (Customers & Coupons)', 'coupon_redemptions'),
    ('Stage 4 (Privacy & Consent)', 'user_legal_acceptances'),
    ('Stage 4 (Privacy & Consent)', 'user_marketing_preferences'),
    ('Stage 4 (Privacy & Consent)', 'marketing_suppression_list'),
    ('Stage 4 (Privacy & Consent)', 'cookie_consent_logs'),
    ('Stage 4 (Privacy & Consent)', 'guardian_consents'),
    ('Stage 4 (Privacy & Consent)', 'privacy_requests'),
    ('Stage 4 (Privacy & Consent)', 'compliance_settings'),
    ('Stage 5 (Public CMS)', 'site_settings'),
    ('Stage 5 (Public CMS)', 'destinations'),
    ('Stage 5 (Public CMS)', 'trek_pricing'),
    ('Stage 5 (Public CMS)', 'trek_images'),
    ('Stage 5 (Public CMS)', 'trek_itinerary_days'),
    ('Stage 5 (Public CMS)', 'faqs'),
    ('Stage 5 (Public CMS)', 'homepage_sections'),
    ('Stage 5 (Public CMS)', 'promotional_banners'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'admin_role_assignments'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'visual_pages'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'content_revisions'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'publish_requests'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'site_themes'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'privileged_sessions'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'security_incidents'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'email_settings'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'email_templates'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'email_delivery_logs'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'cloud_migration_plans'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'backup_policies'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'backup_records')
),
expected_funcs(stage, func_sig) as (
  values
    ('Stage 1 (SETUP_ALL)', 'public.is_admin()'),
    ('Stage 1 (SETUP_ALL)', 'public.handle_new_user()'),
    ('Stage 3 (Customers & Coupons)', 'public.fn_profiles_guard()'),
    ('Stage 3 (Customers & Coupons)', 'public.fn_bookings_guard()'),
    ('Stage 3 (Customers & Coupons)', 'public.preview_booking_pricing(text, integer, text, text)'),
    ('Stage 3 (Customers & Coupons)', 'public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)'),
    ('Stage 4 (Privacy & Consent)', 'public.unsubscribe_marketing_email(text, text)'),
    ('Stage 4 (Privacy & Consent)', 'public.export_my_data()'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.has_admin_role(text[])'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.fn_publish_requests_guard()'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.fn_apply_revision_payload(text, text, jsonb)'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.approve_publish_request(uuid, text, text)'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.restore_content_revision(uuid)'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.open_privileged_session(text)'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.validate_privileged_session(uuid)'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.revoke_privileged_session(uuid)'),
    ('Stage 6 (Enterprise RBAC & Admin)', 'public.inspect_database_readiness()')
),
tbl_status as (
  select
    et.stage,
    count(*) as expected_tables,
    count(c.oid) as present_tables,
    count(*) - count(c.oid) as missing_tables,
    coalesce(string_agg(et.table_name, ', ' order by et.table_name) filter (where c.oid is null), 'NONE') as missing_table_list
  from expected_tables et
  left join pg_class c
    on c.relname = et.table_name
    and c.relnamespace = 'public'::regnamespace
    and c.relkind = 'r'
  group by et.stage
),
fn_status as (
  select
    ef.stage,
    count(*) as expected_funcs,
    count(p.oid) as present_funcs,
    count(*) - count(p.oid) as missing_funcs,
    coalesce(string_agg(ef.func_sig, ', ' order by ef.func_sig) filter (where p.oid is null), 'NONE') as missing_func_list
  from expected_funcs ef
  left join pg_proc p
    on p.pronamespace = 'public'::regnamespace
    and p.oid = to_regprocedure(ef.func_sig)::oid
  group by ef.stage
)
select
  coalesce(ts.stage, fs.stage) as migration_stage,
  coalesce(ts.expected_tables, 0) as expected_tables,
  coalesce(ts.present_tables, 0) as present_tables,
  coalesce(ts.missing_tables, 0) as missing_tables,
  coalesce(ts.missing_table_list, 'NONE') as missing_table_list,
  coalesce(fs.expected_funcs, 0) as expected_funcs,
  coalesce(fs.present_funcs, 0) as present_funcs,
  coalesce(fs.missing_funcs, 0) as missing_funcs,
  coalesce(fs.missing_func_list, 'NONE') as missing_func_list,
  case
    when coalesce(ts.missing_tables, 0) = 0 and coalesce(fs.missing_funcs, 0) = 0 then 'STAGE_COMPLETE'
    else 'INCOMPLETE_STAGE'
  end as stage_readiness
from tbl_status ts
full outer join fn_status fs on fs.stage = ts.stage
order by migration_stage;

-- ----------------------------------------------------------------------------
-- INVENTORY 2: ALL 49 EXPECTED TABLES — PRESENCE, OWNER, RLS & RAW TABLE ACL
-- ----------------------------------------------------------------------------
with expected_tables(stage, table_name) as (
  values
    ('Stage 1', 'profiles'), ('Stage 1', 'treks'), ('Stage 1', 'bookings'),
    ('Stage 1', 'audit_log'), ('Stage 1', 'gallery_images'), ('Stage 1', 'nearby_places'),
    ('Stage 1', 'testimonials'), ('Stage 1', 'homepage_settings'), ('Stage 1', 'batches'),
    ('Stage 1', 'park_info'), ('Stage 1', 'park_trails'), ('Stage 1', 'park_wildlife'),
    ('Stage 1', 'announcements'), ('Stage 1', 'social_links'), ('Stage 1', 'terms_documents'),
    ('Stage 1', 'trek_guidelines'),
    ('Stage 2', 'trip_categories'), ('Stage 2', 'planning_requests'), ('Stage 2', 'contact_messages'),
    ('Stage 3', 'coupons'), ('Stage 3', 'coupon_redemptions'),
    ('Stage 4', 'user_legal_acceptances'), ('Stage 4', 'user_marketing_preferences'),
    ('Stage 4', 'marketing_suppression_list'), ('Stage 4', 'cookie_consent_logs'),
    ('Stage 4', 'guardian_consents'), ('Stage 4', 'privacy_requests'), ('Stage 4', 'compliance_settings'),
    ('Stage 5', 'site_settings'), ('Stage 5', 'destinations'), ('Stage 5', 'trek_pricing'),
    ('Stage 5', 'trek_images'), ('Stage 5', 'trek_itinerary_days'), ('Stage 5', 'faqs'),
    ('Stage 5', 'homepage_sections'), ('Stage 5', 'promotional_banners'),
    ('Stage 6', 'admin_role_assignments'), ('Stage 6', 'visual_pages'), ('Stage 6', 'content_revisions'),
    ('Stage 6', 'publish_requests'), ('Stage 6', 'site_themes'), ('Stage 6', 'privileged_sessions'),
    ('Stage 6', 'security_incidents'), ('Stage 6', 'email_settings'), ('Stage 6', 'email_templates'),
    ('Stage 6', 'email_delivery_logs'), ('Stage 6', 'cloud_migration_plans'), ('Stage 6', 'backup_policies'),
    ('Stage 6', 'backup_records')
)
select
  et.stage,
  et.table_name,
  case when c.oid is null then 'MISSING' else 'PRESENT' end as object_status,
  pg_get_userbyid(c.relowner) as owner_role,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as force_rls,
  coalesce((select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = et.table_name), 0) as policy_count,
  coalesce(c.relacl::text, '<NULL>') as raw_relacl
from expected_tables et
left join pg_class c
  on c.relname = et.table_name
  and c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r'
order by et.stage, et.table_name;

-- ----------------------------------------------------------------------------
-- INVENTORY 2B: SEQUENCES, NON-TABLE RELATIONS & EXTENSIONS IN `public`
-- ----------------------------------------------------------------------------
select
  c.relname as object_name,
  c.relkind as relkind,
  pg_get_userbyid(c.relowner) as owner_role,
  coalesce(c.relacl::text, '<NULL: owner-only>') as raw_relacl,
  case when c.relkind = 'S' then has_sequence_privilege('anon', c.oid, 'USAGE') end as anon_usage,
  case when c.relkind = 'S' then has_sequence_privilege('authenticated', c.oid, 'USAGE') end as auth_usage
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relkind in ('S', 'v', 'm', 'f', 'p')
  and not exists (
    select 1 from pg_depend d
    where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e'
  )
order by c.relkind, c.relname;

-- ----------------------------------------------------------------------------
-- INVENTORY 3: ALL 17 EXPECTED FUNCTION SIGNATURES — PRESENCE, OWNER & CONFIG
-- ----------------------------------------------------------------------------
with expected_funcs(stage, func_sig) as (
  values
    ('Stage 1', 'public.is_admin()'),
    ('Stage 1', 'public.handle_new_user()'),
    ('Stage 3', 'public.fn_profiles_guard()'),
    ('Stage 3', 'public.fn_bookings_guard()'),
    ('Stage 3', 'public.preview_booking_pricing(text, integer, text, text)'),
    ('Stage 3', 'public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)'),
    ('Stage 4', 'public.unsubscribe_marketing_email(text, text)'),
    ('Stage 4', 'public.export_my_data()'),
    ('Stage 6', 'public.has_admin_role(text[])'),
    ('Stage 6', 'public.fn_publish_requests_guard()'),
    ('Stage 6', 'public.fn_apply_revision_payload(text, text, jsonb)'),
    ('Stage 6', 'public.approve_publish_request(uuid, text, text)'),
    ('Stage 6', 'public.restore_content_revision(uuid)'),
    ('Stage 6', 'public.open_privileged_session(text)'),
    ('Stage 6', 'public.validate_privileged_session(uuid)'),
    ('Stage 6', 'public.revoke_privileged_session(uuid)'),
    ('Stage 6', 'public.inspect_database_readiness()')
)
select
  ef.stage,
  ef.func_sig,
  case when p.oid is null then 'MISSING' else 'PRESENT' end as object_status,
  pg_get_userbyid(p.proowner) as owner_role,
  p.prosecdef as security_definer,
  coalesce(array_to_string(p.proconfig, ', '), '<NONE>') as proconfig,
  coalesce(p.proacl::text, '<NULL>') as raw_proacl
from expected_funcs ef
left join pg_proc p
  on p.pronamespace = 'public'::regnamespace
  and p.oid = to_regprocedure(ef.func_sig)::oid
order by ef.stage, ef.func_sig;

-- ----------------------------------------------------------------------------
-- INVENTORY 4: EXPECTED RLS POLICIES FOR CRITICAL TABLES & RBAC GATES
-- Distinguishes Stage 1–3 base policies vs Stage 6 split policies.
-- ----------------------------------------------------------------------------
with expected_policies(stage, table_name, policy_name, expected_cmd) as (
  values
    ('Stage 1', 'profiles', 'profiles_self_read', 'SELECT'),
    ('Stage 3', 'profiles', 'profiles_self_insert', 'INSERT'),
    ('Stage 3', 'profiles', 'profiles_self_update', 'UPDATE'),
    ('Stage 6', 'profiles', 'profiles_admin_read', 'SELECT'),
    ('Stage 3', 'bookings', 'bookings_self_select', 'SELECT'),
    ('Stage 6', 'bookings', 'bookings_admin_select', 'SELECT'),
    ('Stage 6', 'bookings', 'bookings_admin_write', 'ALL'),
    ('Stage 6', 'coupons', 'coupons_admin_select', 'SELECT'),
    ('Stage 6', 'coupons', 'coupons_admin_write', 'ALL'),
    ('Stage 3', 'coupon_redemptions', 'coupon_redemptions_self_select', 'SELECT'),
    ('Stage 6', 'coupon_redemptions', 'coupon_redemptions_admin_select', 'SELECT'),
    ('Stage 6', 'coupon_redemptions', 'coupon_redemptions_admin_write', 'ALL'),
    ('Stage 6', 'admin_role_assignments', 'ara_self_read', 'SELECT'),
    ('Stage 6', 'admin_role_assignments', 'ara_admin_manage', 'ALL'),
    ('Stage 6', 'backup_records', 'br_priv_select', 'SELECT'),
    ('Stage 6', 'backup_records', 'br_priv_write', 'ALL'),
    ('Stage 6', 'publish_requests', 'publish_requests_admin_read', 'SELECT'),
    ('Stage 6', 'publish_requests', 'publish_requests_admin_write', 'INSERT')
)
select
  ep.stage,
  ep.table_name,
  ep.policy_name,
  ep.expected_cmd,
  case when p.policyname is null then 'MISSING' else 'PRESENT' end as policy_status,
  p.roles as actual_roles,
  p.cmd as actual_cmd,
  p.qual as actual_using,
  p.with_check as actual_with_check
from expected_policies ep
left join pg_policies p
  on p.schemaname = 'public'
  and p.tablename = ep.table_name
  and p.policyname = ep.policy_name
order by ep.stage, ep.table_name, ep.policy_name;

-- ----------------------------------------------------------------------------
-- INVENTORY 5: SCHEMA `public` EFFECTIVE & RAW PRIVILEGES + `pg_default_acl`
-- Uses `has_schema_privilege()` (not `nspacl IS NULL` alone) plus global vs
-- schema-specific `pg_default_acl` separation.
-- ----------------------------------------------------------------------------
select
  r.role_name,
  (n.nspacl is null) as nspacl_is_null,
  has_schema_privilege(r.role_name, 'public', 'USAGE') as eff_usage,
  has_schema_privilege(r.role_name, 'public', 'CREATE') as eff_create
from pg_namespace n
cross join (values ('anon'), ('authenticated'), ('service_role'), ('postgres')) as r(role_name)
where n.nspname = 'public'
order by r.role_name;

select
  n.nspname as schema_name,
  pg_get_userbyid(n.nspowner) as schema_owner,
  (n.nspacl is null) as nspacl_is_null,
  case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
  a.privilege_type,
  n.nspacl::text as raw_nspacl
from pg_namespace n
left join lateral aclexplode(coalesce(n.nspacl, '{}'::aclitem[])) a on true
where n.nspname = 'public'
order by grantee, a.privilege_type;

select
  coalesce(r.rolname, 'global/default') as grantor_role,
  case when d.defaclnamespace = 0 then 'GLOBAL (*)' else n.nspname end as scope,
  d.defaclobjtype as object_type,
  d.defaclacl::text as default_acl
from pg_default_acl d
left join pg_roles r on r.oid = d.defaclrole
left join pg_namespace n on n.oid = d.defaclnamespace
where d.defaclobjtype in ('r', 'f', 'S', 'T')
  and (d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace = 0)
order by d.defaclobjtype, grantor_role, scope;

-- ----------------------------------------------------------------------------
-- INVENTORY 6: EXISTING COLUMN-LEVEL ACLS (`pg_attribute.attacl`) ON `public` TABLES
-- Any non-NULL `attacl` represents explicit per-column privileges stored on disk.
-- ----------------------------------------------------------------------------
select
  c.relname as table_name,
  a.attname as column_name,
  a.attacl::text as raw_attacl
from pg_attribute a
join pg_class c on c.oid = a.attrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and a.attnum > 0
  and not a.attisdropped
  and a.attacl is not null
order by c.relname, a.attnum;
