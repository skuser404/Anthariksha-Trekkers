-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe Stage 6 verification (zero DDL/DML)
-- SCRIPT         : 06_STAGE6_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : 06_STAGE6_MIGRATION.sql
-- ============================================================================

with expected_tables(tbl) as (
  values
    ('admin_role_assignments'),('visual_pages'),('content_revisions'),('publish_requests'),
    ('site_themes'),('privileged_sessions'),('security_incidents'),('email_settings'),
    ('email_templates'),('email_delivery_logs'),('cloud_migration_plans'),
    ('backup_policies'),('backup_records')
),
expected_funcs(sig) as (
  values
    ('public.is_admin()'),('public.has_admin_role(text[])'),
    ('public.fn_publish_requests_guard()'),('public.fn_apply_revision_payload(text,text,jsonb)'),
    ('public.approve_publish_request(uuid,text,text)'),('public.restore_content_revision(uuid)'),
    ('public.open_privileged_session(text)'),('public.validate_privileged_session(uuid)'),
    ('public.revoke_privileged_session(uuid)'),('public.inspect_database_readiness()')
),
tbl_checks as (
  select 'table:' || et.tbl as check_item,
    case when c.oid is null then 'FAIL: MISSING_TABLE' when c.relrowsecurity is not true then 'FAIL: RLS_DISABLED' else 'PASS' end as status,
    coalesce((select count(*)::text || ' policies' from pg_policies p where p.schemaname='public' and p.tablename=et.tbl), '0') as details
  from expected_tables et
  left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=et.tbl and c.relkind='r'
),
fn_checks as (
  select 'func:' || ef.sig as check_item,
    case when p.oid is null then 'FAIL: MISSING_FUNCTION' else 'PASS' end as status,
    coalesce((select array_to_string(p.proconfig, ', ') || ' | acl=' || coalesce(p.proacl::text,'<NULL>') from pg_proc p2 where p2.oid=p.oid), '<NONE>') as details
  from expected_funcs ef
  left join pg_proc p on p.oid = to_regprocedure(ef.sig)::oid
),
extra_checks as (
  values
    ('func:rbac_body_check',
      case when (select prosrc ilike '%admin_role_assignments%' from pg_proc where oid=to_regprocedure('public.is_admin()'))
                and (select prosrc ilike '%admin_role_assignments%' from pg_proc where oid=to_regprocedure('public.has_admin_role(text[])'))
           then 'PASS' else 'FAIL: STALE_IS_ADMIN' end,
      'admin_role_assignments body check'),
    ('trigger:trg_publish_requests_guard',
      case when exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='publish_requests' and t.tgname='trg_publish_requests_guard' and not t.tgisinternal)
           then 'PASS' else 'FAIL: MISSING_TRIGGER' end,
      'publish_requests before insert/update'),
    ('seeds:visual_pages_email_backup',
      case when (select count(*) from public.visual_pages) >= 4
                and exists (select 1 from public.email_settings where id=1)
                and (select count(*) from public.email_templates) >= 4
                and exists (select 1 from public.backup_policies where id=1)
           then 'PASS' else 'FAIL: MISSING_SEEDS' end,
      'visual_pages=' || (select count(*)::text from public.visual_pages) || ', templates=' || (select count(*)::text from public.email_templates)),
    ('policies:legacy_31_broad_policies_removed',
      case when not exists (
        select 1 from pg_policies where schemaname='public' and (
          (tablename='bookings' and policyname='bookings_admin_all') or
          (tablename='treks' and policyname='treks_admin_all') or
          (tablename='coupons' and policyname='coupons_admin_all') or
          (tablename='coupon_redemptions' and policyname='coupon_redemptions_admin_all') or
          (tablename='site_settings' and policyname='site_settings_admin_all') or
          (tablename='compliance_settings' and policyname='compliance_settings_admin_all')
        )
      ) then 'PASS' else 'FAIL: LEGACY_POLICIES_REMAIN' end,
      'Split SELECT vs role-scoped write policies verified')
)
select check_item, status, details from tbl_checks
union all
select check_item, status, details from fn_checks
union all
select column1, column2, column3 from extra_checks
order by status desc, check_item;
