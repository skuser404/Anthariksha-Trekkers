-- ============================================================================
-- CLASSIFICATION : READ_ONLY — final post-remediation acceptance test (zero DDL/DML)
-- SCRIPT         : FINAL_STAGING_ACCEPTANCE_TEST.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : Stage 1–6 COMPLETE + 05_SECURITY_AUDIT/LEAST_PRIVILEGE_REMEDIATION.sql applied
-- PURPOSE        : Single-statement full acceptance check for SQL Editor.
--                  Every row MUST return `PASS` before final sign-off.
--                  (For deep diagnostic breakdown, also run blocks in
--                   05_SECURITY_AUDIT/PRIVILEGE_VERIFICATION_SUITE.sql)
-- ============================================================================

with all_49(t) as (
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
all_17(f) as (
  values
    ('public.is_admin()'),('public.has_admin_role(text[])'),('public.handle_new_user()'),
    ('public.preview_booking_pricing(text,integer,text,text)'),
    ('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)'),
    ('public.unsubscribe_marketing_email(text,text)'),('public.export_my_data()'),
    ('public.fn_apply_revision_payload(text,text,jsonb)'),
    ('public.approve_publish_request(uuid,text,text)'),('public.restore_content_revision(uuid)'),
    ('public.open_privileged_session(text)'),('public.validate_privileged_session(uuid)'),
    ('public.revoke_privileged_session(uuid)'),('public.inspect_database_readiness()'),
    ('public.fn_profiles_guard()'),('public.fn_bookings_guard()'),('public.fn_publish_requests_guard()')
),
checks(check_name, result, details) as (
  values
    ('01_49_tables_present_with_rls_and_policies',
      case when (select count(*) from all_49 join pg_class c on c.relnamespace='public'::regnamespace and c.relname=t and c.relkind='r' where c.relrowsecurity) = 49
                and not exists (select 1 from all_49 where not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=t))
           then 'PASS' else 'FAIL' end,
      'tables_rls=' || (select count(*)::text from all_49 join pg_class c on c.relnamespace='public'::regnamespace and c.relname=t and c.relkind='r' where c.relrowsecurity)),
    ('02_17_funcs_hardened_and_explicit_proacl',
      case when (select count(*) from all_17 join pg_proc p on p.oid=to_regprocedure(f)::oid
                 where p.proacl is not null
                   and p.proconfig = array['search_path=pg_catalog, pg_temp']
                   and not exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0)) = 17
           then 'PASS' else 'FAIL' end,
      'hardened_funcs=' || (select count(*)::text from all_17 join pg_proc p on p.oid=to_regprocedure(f)::oid where p.proacl is not null and p.proconfig=array['search_path=pg_catalog, pg_temp'])),
    ('03_zero_unexpected_non_extension_funcs',
      case when not exists (
        select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind in ('f','p')
          and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
          and not exists (select 1 from all_17 where to_regprocedure(f)::oid=p.oid)
      ) then 'PASS' else 'FAIL' end,
      'extra_non_ext_funcs check'),
    ('04_schema_public_no_create_for_anon_auth_public',
      case when not has_schema_privilege('anon','public','CREATE')
                and not has_schema_privilege('authenticated','public','CREATE')
                and has_schema_privilege('anon','public','USAGE')
                and has_schema_privilege('authenticated','public','USAGE')
           then 'PASS' else 'FAIL' end,
      'schema public boundaries'),
    ('05_zero_dangerous_or_public_table_privileges',
      case when not exists (
        select 1 from pg_class c cross join lateral aclexplode(coalesce(c.relacl,'{}'::aclitem[])) ex
        where c.relnamespace='public'::regnamespace and c.relkind='r'
          and (ex.grantee=0 or (pg_get_userbyid(ex.grantee) in ('anon','authenticated') and ex.privilege_type in ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')))
      ) then 'PASS' else 'FAIL' end,
      'TRUNCATE/REFERENCES/TRIGGER/MAINTAIN/PUBLIC check'),
    ('06_legacy_policies_all_absent',
      case when not exists (
        select 1 from pg_policies where schemaname='public'
          and (policyname='bookings_anon_insert' or policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
      ) then 'PASS' else 'FAIL' end,
      'bookings_anon_insert + 31 broad admin policies'),
    ('07_core4_and_lead_column_boundaries',
      case when not has_any_column_privilege('anon','public.profiles','SELECT,INSERT,UPDATE')
                and not has_any_column_privilege('anon','public.bookings','SELECT,INSERT,UPDATE')
                and not has_any_column_privilege('anon','public.coupons','SELECT,INSERT,UPDATE')
                and not has_any_column_privilege('anon','public.coupon_redemptions','SELECT,INSERT,UPDATE')
                and not has_column_privilege('authenticated','public.profiles','role','UPDATE')
                and not has_column_privilege('authenticated','public.bookings','final_amount_paise','UPDATE')
                and not has_column_privilege('authenticated','public.coupons','usage_count','UPDATE')
                and has_any_column_privilege('anon','public.contact_messages','INSERT')
                and not has_column_privilege('anon','public.contact_messages','status','INSERT')
                and has_any_column_privilege('anon','public.planning_requests','INSERT')
                and not has_column_privilege('anon','public.planning_requests','status','INSERT')
           then 'PASS' else 'FAIL' end,
      'core 4 + lead L5 column ACL boundaries'),
    ('08_audit_log_sequence_least_privilege',
      case when has_sequence_privilege('authenticated','public.audit_log_id_seq','USAGE')
                and not has_sequence_privilege('authenticated','public.audit_log_id_seq','SELECT')
                and not has_sequence_privilege('authenticated','public.audit_log_id_seq','UPDATE')
                and not has_sequence_privilege('anon','public.audit_log_id_seq','USAGE')
           then 'PASS' else 'FAIL' end,
      'audit_log_id_seq USAGE-only for authenticated'),
    ('09_postgres_default_acls_hardened',
      case when not exists (
        select 1 from pg_default_acl d cross join lateral aclexplode(d.defaclacl) ex
        where d.defaclrole='postgres'::regrole and d.defaclobjtype in ('r','f','S')
          and d.defaclnamespace in (0, 'public'::regnamespace)
          and (ex.grantee=0 or pg_get_userbyid(ex.grantee) in ('anon','authenticated'))
      ) then 'PASS' else 'FAIL' end,
      'postgres r/f/S default ACLs'),
    ('10_supabase_admin_partial_protection_status',
      case when pg_has_role(current_user, 'supabase_admin', 'SET') then 'PASS: HARDENED' else 'WARNING: UNCHANGED_SOP_REQUIRED' end,
      'Follow manual SOP when creating Dashboard objects')
)
select check_name, result, details from checks order by check_name;
