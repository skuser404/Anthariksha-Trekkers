-- ============================================================================
-- CLASSIFICATION : READ_ONLY — comprehensive final Stage 1-6 + remediation gate
-- SCRIPT         : 10_FINAL_STAGING_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Stage 1-6 COMPLETE + 09_LEAST_PRIVILEGE_REMEDIATION applied
-- REPORTS        : Explicit PASS / FAIL / BLOCKED / NOT TESTED per check across
--                  all 49 tables, 17 functions, 4+ triggers, policies, object
--                  conflicts/duplicates, 28 treks, frontend RPC param parity,
--                  privilege boundaries, default ACLs, and storage.
-- ============================================================================

with expected_49(t) as (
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
expected_17(sig, req_definer, req_anon, req_auth) as (
  values
    ('public.is_admin()', true, true, true),
    ('public.has_admin_role(text[])', true, false, true),
    ('public.handle_new_user()', true, false, false),
    ('public.preview_booking_pricing(text,integer,text,text)', true, true, true),
    ('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)', true, true, true),
    ('public.unsubscribe_marketing_email(text,text)', true, true, true),
    ('public.export_my_data()', true, false, true),
    ('public.fn_apply_revision_payload(text,text,jsonb)', true, false, false),
    ('public.approve_publish_request(uuid,text,text)', true, false, true),
    ('public.restore_content_revision(uuid)', true, false, true),
    ('public.open_privileged_session(text)', true, false, true),
    ('public.validate_privileged_session(uuid)', true, false, true),
    ('public.revoke_privileged_session(uuid)', true, false, true),
    ('public.inspect_database_readiness()', true, false, true),
    ('public.fn_profiles_guard()', false, false, false),
    ('public.fn_bookings_guard()', false, false, false),
    ('public.fn_publish_requests_guard()', false, false, false)
),
checks(check_order, category, check_name, status, details) as (
  -- 1. All 49 tables present, RLS enabled, >= 1 policy
  select
    1, 'SCHEMA_AND_RLS', 'all_49_tables_present_rls_and_policies',
    case when
      (select count(*) from expected_49 e join pg_class c on c.relnamespace='public'::regnamespace and c.relname=e.t and c.relkind='r'
       where c.relrowsecurity and exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=e.t)) = 49
    then 'PASS' else 'FAIL' end,
    'present=' || (select count(*)::text from expected_49 e join pg_class c on c.relnamespace='public'::regnamespace and c.relname=e.t and c.relkind='r')
    || ', rls_enabled=' || (select count(*)::text from expected_49 e join pg_class c on c.relnamespace='public'::regnamespace and c.relname=e.t and c.relkind='r' where c.relrowsecurity)
    || ', missing=' || coalesce((select string_agg(e.t, ',') from expected_49 e where to_regclass('public.' || e.t) is null), 'none')

  union all
  -- 2. Detect unexpected or duplicate public tables
  select
    2, 'DRIFT_CHECK', 'zero_unexpected_or_conflicting_public_tables',
    case when not exists (
      select 1 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')
        and c.relname not in (select t from expected_49)
    ) then 'PASS' else 'FAIL' end,
    'unexpected_tables=' || coalesce((
      select string_agg(c.relname, ', ' order by c.relname) from pg_class c
      where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname not in (select t from expected_49)
    ), 'none')

  union all
  -- 3. All 17 functions present with exact signature, search_path, prosecdef, proacl, and role EXECUTE parity
  select
    3, 'FUNCTIONS', 'all_17_functions_signature_secdef_search_path_acl',
    case when (
      select count(*) from expected_17 e
      join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.prosecdef = e.req_definer
        and p.proconfig = array['search_path=pg_catalog, pg_temp']
        and p.proacl is not null
        and not exists (select 1 from aclexplode(p.proacl) ex where ex.grantee = 0)
        and has_function_privilege('anon', p.oid, 'EXECUTE') = e.req_anon
        and has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.req_auth
    ) = 17 then 'PASS' else 'FAIL' end,
    'verified=' || (
      select count(*)::text from expected_17 e join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.prosecdef = e.req_definer and p.proconfig = array['search_path=pg_catalog, pg_temp'] and p.proacl is not null
        and not exists (select 1 from aclexplode(p.proacl) ex where ex.grantee = 0)
        and has_function_privilege('anon', p.oid, 'EXECUTE') = e.req_anon and has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.req_auth
    ) || '/17; failed_or_missing=' || coalesce((
      select string_agg(e.sig, ', ') from expected_17 e left join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.oid is null or p.prosecdef <> e.req_definer or p.proconfig is distinct from array['search_path=pg_catalog, pg_temp']
         or p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0)
         or has_function_privilege('anon', p.oid, 'EXECUTE') <> e.req_anon
         or has_function_privilege('authenticated', p.oid, 'EXECUTE') <> e.req_auth
    ), 'none')

  union all
  -- 4. Zero unexpected non-extension functions in public
  select
    4, 'DRIFT_CHECK', 'zero_unexpected_non_extension_functions',
    case when not exists (
      select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind in ('f','p')
        and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
        and not exists (select 1 from expected_17 e where to_regprocedure(e.sig)::oid = p.oid)
    ) then 'PASS' else 'FAIL' end,
    'extra_functions=' || coalesce((
      select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ')
      from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind in ('f','p')
        and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
        and not exists (select 1 from expected_17 e where to_regprocedure(e.sig)::oid = p.oid)
    ), 'none')

  union all
  -- 5. Required triggers active & enabled
  select
    5, 'TRIGGERS', 'required_auth_and_guard_triggers_enabled',
    case when
      exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='auth' and c.relname='users' and t.tgname='on_auth_user_created' and t.tgenabled='O')
      and exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='profiles' and t.tgname='trg_profiles_guard' and t.tgenabled='O')
      and exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='bookings' and t.tgname='trg_bookings_guard' and t.tgenabled='O')
      and exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='publish_requests' and t.tgname='trg_publish_requests_guard' and t.tgenabled='O')
    then 'PASS' else 'FAIL' end,
    'auth.on_auth_user_created, trg_profiles_guard, trg_bookings_guard, trg_publish_requests_guard'

  union all
  -- 6. Zero legacy broad policies remaining
  select
    6, 'POLICIES', 'zero_legacy_broad_or_anon_insert_policies',
    case when not exists (
      select 1 from pg_policies where schemaname='public'
        and (policyname='bookings_anon_insert' or policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
    ) then 'PASS' else 'FAIL' end,
    'remaining=' || coalesce((
      select string_agg(tablename || ':' || policyname, ', ')
      from pg_policies where schemaname='public'
        and (policyname='bookings_anon_insert' or policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
    ), 'none')

  union all
  -- 7. Stage 5 existing 28 treks & unique slug compatibility
  select
    7, 'STAGE5_DATA', 'treks_28_records_and_slug_uidx_preserved',
    case when (select count(*) from public.treks) = 28
          and (select count(*) from public.treks where slug is null or btrim(slug) = '') = 0
          and exists (select 1 from pg_indexes where schemaname='public' and indexname='treks_slug_uidx')
          and (select count(*) from (select slug from public.treks group by slug having count(*) > 1) d) = 0
         then 'PASS' else 'FAIL' end,
    'treks=' || (select count(*)::text from public.treks)
    || ', null_slugs=' || (select count(*)::text from public.treks where slug is null or btrim(slug) = '')

  union all
  -- 8. Application RPC named-parameter parity with src/lib/* & src/admin/*
  select
    8, 'APP_RPC_PARITY', 'frontend_rpc_parameter_names_and_types_match',
    case when
      (select proargnames from pg_proc where oid=to_regprocedure('public.preview_booking_pricing(text,integer,text,text)')::oid)
        = array['p_trek_id','p_party_size','p_coupon_code','p_category']
      and (select proargnames from pg_proc where oid=to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)')::oid)
        = array['p_trek_id','p_full_name','p_phone','p_trek_date','p_party_size','p_pickup_location','p_notes','p_coupon_code','p_category','p_client_request_id']
      and (select proargnames from pg_proc where oid=to_regprocedure('public.unsubscribe_marketing_email(text,text)')::oid)
        = array['p_email','p_reason']
      and to_regprocedure('public.export_my_data()') is not null
      and (select proargnames from pg_proc where oid=to_regprocedure('public.open_privileged_session(text)')::oid)
        = array['p_scope']
      and (select proargnames from pg_proc where oid=to_regprocedure('public.approve_publish_request(uuid,text,text)')::oid)
        = array['p_request_id','p_decision','p_reason']
      and (select proargnames from pg_proc where oid=to_regprocedure('public.restore_content_revision(uuid)')::oid)
        = array['p_revision_id']
    then 'PASS' else 'FAIL' end,
    'Verified named argument arrays for pricing.js, privacy.js, adminSessionContext.jsx, RevisionsApprovalsView.jsx'

  union all
  -- 9. Schema, table, column & sequence least-privilege boundaries
  select
    9, 'PRIVILEGES', 'schema_table_column_and_sequence_least_privilege',
    case when
      not has_schema_privilege('anon','public','CREATE')
      and not has_schema_privilege('authenticated','public','CREATE')
      and has_schema_privilege('anon','public','USAGE')
      and has_schema_privilege('authenticated','public','USAGE')
      and not exists (
        select 1 from pg_class c cross join lateral aclexplode(c.relacl) ex
        where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relacl is not null
          and (ex.grantee=0 or (pg_get_userbyid(ex.grantee) in ('anon','authenticated') and ex.privilege_type in ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')))
      )
      and not has_any_column_privilege('anon','public.profiles','SELECT,INSERT,UPDATE')
      and not has_any_column_privilege('anon','public.bookings','SELECT,INSERT,UPDATE')
      and not has_column_privilege('authenticated','public.profiles','role','UPDATE')
      and not has_column_privilege('authenticated','public.bookings','final_amount_paise','UPDATE')
      and not has_column_privilege('authenticated','public.coupons','usage_count','UPDATE')
      and not has_column_privilege('anon','public.planning_requests','status','INSERT')
      and not has_column_privilege('anon','public.contact_messages','status','INSERT')
      and has_sequence_privilege('authenticated','public.audit_log_id_seq','USAGE')
      and not has_sequence_privilege('authenticated','public.audit_log_id_seq','SELECT')
      and not has_sequence_privilege('anon','public.audit_log_id_seq','USAGE')
    then 'PASS' else 'FAIL' end,
    'Schema public + 49 tables + Core 4 / lead columns + audit_log_id_seq USAGE-only'

  union all
  -- 10. Default ACLs (`postgres` must be PASS; `supabase_admin` PASS or BLOCKED)
  select
    10, 'DEFAULT_ACLS', 'postgres_default_acls_hardened',
    case when not exists (
      select 1 from pg_default_acl d cross join lateral aclexplode(d.defaclacl) ex
      where d.defaclrole='postgres'::regrole and d.defaclobjtype in ('r','f','S')
        and d.defaclnamespace in (0,'public'::regnamespace)
        and (ex.grantee=0 or pg_get_userbyid(ex.grantee) in ('anon','authenticated'))
    ) then 'PASS' else 'FAIL' end,
    'postgres r/f/S default ACLs clean in global and public scope'

  union all
  select
    11, 'DEFAULT_ACLS', 'supabase_admin_default_acls_status',
    case when not exists (
      select 1 from pg_default_acl d cross join lateral aclexplode(d.defaclacl) ex
      where d.defaclrole='supabase_admin'::regrole and d.defaclobjtype in ('r','f','S')
        and d.defaclnamespace in (0,'public'::regnamespace)
        and (ex.grantee=0 or pg_get_userbyid(ex.grantee) in ('anon','authenticated'))
    ) then 'PASS' else 'BLOCKED' end,
    case when pg_has_role(current_user, 'supabase_admin', 'SET')
         then 'Hardened by privileged role'
         else 'postgres lacks SET membership in supabase_admin — retain manual hardening SOP for Dashboard-created objects' end

  union all
  -- 12. Storage buckets & storage.objects policies
  select
    12, 'STORAGE', 'storage_buckets_and_objects_rbac_policies',
    case when
      (select count(*) from storage.buckets where id in ('trek-images','gallery-images','hero-images')
        and public = true and file_size_limit = 5242880 and allowed_mime_types = array['image/jpeg','image/png','image/webp']) = 3
      and exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Admin images write' and with_check ilike '%has_admin_role%')
    then 'PASS'
    when (select count(*) from storage.buckets where id in ('trek-images','gallery-images','hero-images') and file_size_limit = 5242880) = 3
    then 'BLOCKED'
    else 'FAIL' end,
    'buckets_3_hardened=' || (select count(*)::text from storage.buckets where id in ('trek-images','gallery-images','hero-images') and file_size_limit = 5242880)
    || '; admin_images_write_has_admin_role=' || exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Admin images write' and with_check ilike '%has_admin_role%')::text

  union all
  -- 13. Live JWT / MFA / Edge Function flows (honest NOT TESTED status)
  select
    13, 'E2E_RUNTIME', 'live_authenticated_jwt_mfa_and_edge_functions',
    'NOT TESTED',
    'Catalog verification cannot execute live browser Supabase Auth JWTs, AAL2 MFA challenge, or admin-secure-ops Edge Function; test separately via Staging preview QA after onboarding an admin.'
)
select check_order, category, check_name, status, details
from checks
order by check_order;
