-- ============================================================================
-- CLASSIFICATION : READ_ONLY — SELECT only (no DDL / DML)
-- SCRIPT         : 14_STEPS_11_13_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 11, 12, 13 committed
-- REPORTS        : PASS / FAIL / BLOCKED / NOT TESTED per check.
-- NOTE           : Step 10's check 4 ("zero_unexpected_non_extension_functions")
--                  knows only the original 17 functions. After steps 11–13 it
--                  will list the new functions below as "extra" — that is
--                  expected. Check 1 here is the updated drift check.
-- ============================================================================

with expected_fns(sig, req_definer, req_anon, req_auth) as (
  values
    -- original 17 (step 10)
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
    ('public.fn_publish_requests_guard()', false, false, false),
    -- step 11
    ('public.admin_mfa_satisfied()', true, false, true),
    -- step 12
    ('public.fn_testimonials_guard()', false, false, false),
    ('public.fn_testimonials_audit()', true, false, false),
    ('public.get_my_review_eligibility()', true, false, true),
    ('public.submit_trek_review(uuid,integer,text,boolean,text)', true, false, true),
    ('public.update_my_trek_review(uuid,integer,text)', true, false, true),
    ('public.set_my_review_permission(uuid,boolean)', true, false, true),
    ('public.delete_my_trek_review(uuid)', true, false, true),
    ('public.moderate_trek_review(uuid,text,text)', true, false, true),
    ('public.admin_delete_trek_review(uuid,text)', true, false, true),
    ('public.get_public_trek_reviews(text,integer,integer)', true, true, true),
    ('public.get_trek_rating_summary(text)', true, true, true),
    -- step 13
    ('public.fn_trek_group_pictures_guard()', true, false, false),
    ('public.fn_trek_group_pictures_audit()', true, false, false),
    ('public.can_view_group_picture(text)', true, true, true),
    ('public.list_visible_group_pictures(text,integer,integer)', true, true, true)
),
checks(check_order, category, check_name, status, details) as (
  select 1, 'FUNCTIONS', 'all_expected_functions_secdef_search_path_and_grants',
    case when (
      select count(*) from expected_fns e
      join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.prosecdef = e.req_definer
        and p.proconfig = array['search_path=pg_catalog, pg_temp']
        and p.proacl is not null
        and not exists (select 1 from aclexplode(p.proacl) ex where ex.grantee = 0)
        and has_function_privilege('anon', p.oid, 'EXECUTE') = e.req_anon
        and has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.req_auth
    ) = (select count(*) from expected_fns) then 'PASS' else 'FAIL' end,
    'failed_or_missing=' || coalesce((
      select string_agg(e.sig, ', ') from expected_fns e
      left join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
      where p.oid is null or p.prosecdef <> e.req_definer
         or p.proconfig is distinct from array['search_path=pg_catalog, pg_temp']
         or p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee = 0)
         or has_function_privilege('anon', p.oid, 'EXECUTE') <> e.req_anon
         or has_function_privilege('authenticated', p.oid, 'EXECUTE') <> e.req_auth
    ), 'none')

  union all
  select 2, 'DRIFT_CHECK', 'zero_unexpected_non_extension_functions',
    case when not exists (
      select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
        and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
        and not exists (select 1 from expected_fns e where to_regprocedure(e.sig)::oid = p.oid)
    ) then 'PASS' else 'FAIL' end,
    'extra=' || coalesce((
      select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ')
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
        and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
        and not exists (select 1 from expected_fns e where to_regprocedure(e.sig)::oid = p.oid)
    ), 'none')

  union all
  select 3, 'AUTH', 'privileged_sessions_bound_to_auth_session',
    case when exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = 'privileged_sessions' and column_name = 'auth_session_id')
          and pg_get_functiondef('public.validate_privileged_session(uuid)'::regprocedure) like '%auth_session_id%'
          and pg_get_functiondef('public.restore_content_revision(uuid)'::regprocedure) like '%auth_session_id%'
          and pg_get_functiondef('public.open_privileged_session(text)'::regprocedure) like '%admin_mfa_satisfied%'
    then 'PASS' else 'FAIL' end,
    'auth_session_id column + validate/restore binding + MFA rule in open_privileged_session'

  union all
  select 4, 'AUDIT', 'audit_log_server_write_only',
    case when not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'audit_log' and cmd in ('INSERT', 'ALL', 'UPDATE', 'DELETE'))
          and not has_table_privilege('authenticated', 'public.audit_log', 'INSERT')
          and not has_table_privilege('anon', 'public.audit_log', 'INSERT')
          and not has_table_privilege('authenticated', 'public.audit_log', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.audit_log', 'DELETE')
    then 'PASS' else 'FAIL' end,
    'policies=' || coalesce((select string_agg(policyname || ':' || cmd, ', ') from pg_policies where schemaname = 'public' and tablename = 'audit_log'), 'none')

  union all
  select 5, 'REVIEWS', 'public_reviews_require_approval_and_permission',
    case when exists (
      select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_public_read'
        and qual like '%is_published%' and qual like '%approved%' and qual like '%permission_granted%'
    ) and not exists (
      select 1 from public.testimonials where is_published and (moderation_status <> 'approved' or not permission_granted)
    ) then 'PASS' else 'FAIL' end,
    'published_without_consent=' || (select count(*)::text from public.testimonials where is_published and (moderation_status <> 'approved' or not permission_granted))

  union all
  select 6, 'REVIEWS', 'anon_cannot_read_reviewer_identifiers_or_write',
    case when not has_column_privilege('anon', 'public.testimonials', 'user_id', 'SELECT')
          and not has_column_privilege('anon', 'public.testimonials', 'booking_id', 'SELECT')
          and not has_column_privilege('anon', 'public.testimonials', 'moderation_reason', 'SELECT')
          and has_column_privilege('anon', 'public.testimonials', 'body', 'SELECT')
          and not has_table_privilege('anon', 'public.testimonials', 'INSERT')
          and not has_table_privilege('anon', 'public.testimonials', 'UPDATE')
    then 'PASS' else 'FAIL' end,
    'anon: safe columns only, no writes'

  union all
  select 7, 'REVIEWS', 'one_review_per_booking_and_guard_audit_triggers',
    case when exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'testimonials_booking_uidx')
          and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'testimonials' and t.tgname = 'trg_testimonials_guard' and t.tgenabled = 'O')
          and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'testimonials' and t.tgname = 'trg_testimonials_audit' and t.tgenabled = 'O')
          and exists (select 1 from pg_constraint where conname = 'testimonials_moderation_status_chk' and pg_get_constraintdef(oid) like '%changes_requested%')
    then 'PASS' else 'FAIL' end,
    'testimonials_booking_uidx, trg_testimonials_guard, trg_testimonials_audit, changes_requested status'

  union all
  select 8, 'GROUP_PICTURES', 'table_rls_policies_constraints_triggers',
    case when to_regclass('public.trek_group_pictures') is not null
          and (select relrowsecurity from pg_class where oid = to_regclass('public.trek_group_pictures'))
          and (select count(*) from pg_policies where schemaname = 'public' and tablename = 'trek_group_pictures') = 4
          and exists (select 1 from pg_constraint where conname = 'trek_group_pictures_publish_gate_chk')
          and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'trek_group_pictures' and t.tgname = 'trg_trek_group_pictures_guard' and t.tgenabled = 'O')
          and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'trek_group_pictures' and t.tgname = 'trg_trek_group_pictures_audit' and t.tgenabled = 'O')
          and not has_table_privilege('anon', 'public.trek_group_pictures', 'SELECT')
    then 'PASS' else 'FAIL' end,
    'RLS on, 4 admin policies, publish gate, guard + audit triggers, no anon table access'

  union all
  select 9, 'STORAGE', 'group_pictures_bucket_private_and_policies',
    case
      when (select count(*) from storage.buckets where id = 'group-pictures' and public = false
              and file_size_limit = 5242880 and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']) = 1
       and (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
              and policyname in ('Group pictures read', 'Group pictures admin insert', 'Group pictures admin update', 'Group pictures admin delete')) = 4
      then 'PASS'
      when not exists (select 1 from storage.buckets where id = 'group-pictures') then 'BLOCKED'
      else 'FAIL'
    end,
    'bucket_public=' || coalesce((select public::text from storage.buckets where id = 'group-pictures'), 'missing')
    || '; group_policies=' || (select count(*)::text from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'Group pictures %')

  union all
  select 10, 'STORAGE', 'public_image_buckets_admin_write_scoped',
    case when (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname in ('Admin images write', 'Admin images update', 'Admin images delete')
                 and coalesce(with_check, qual) like '%has_admin_role%') = 3
    then 'PASS' else 'BLOCKED' end,
    'Admin images write/update/delete must call has_admin_role (Stage 6 / Storage UI)'

  union all
  select 11, 'GALLERY', 'gallery_public_read_requires_published',
    case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'gallery_images'
                      and policyname = 'gallery_public_read' and qual like '%publication_status%')
    then 'PASS' else 'FAIL' end,
    coalesce((select qual from pg_policies where schemaname = 'public' and tablename = 'gallery_images' and policyname = 'gallery_public_read'), 'missing')

  union all
  select 12, 'POLICIES', 'no_broad_anonymous_write_policies',
    case when not exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
        and (roles @> array['public']::name[] or roles @> array['anon']::name[])
        and tablename not in ('planning_requests', 'contact_messages', 'cookie_consent_logs')
    ) then 'PASS' else 'FAIL' end,
    'anon-capable write policies outside the 3 lead/consent forms=' || coalesce((
      select string_agg(tablename || ':' || policyname, ', ') from pg_policies
      where schemaname = 'public' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
        and (roles @> array['public']::name[] or roles @> array['anon']::name[])
        and tablename not in ('planning_requests', 'contact_messages', 'cookie_consent_logs')
    ), 'none')

  union all
  select 13, 'SCHEMA_AND_RLS', 'rls_enabled_on_every_public_table',
    case when not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity)
    then 'PASS' else 'FAIL' end,
    'rls_disabled=' || coalesce((select string_agg(relname, ', ') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity), 'none')

  union all
  select 14, 'DATA', 'treks_28_preserved',
    case when (select count(*) from public.treks) = 28 then 'PASS' else 'FAIL' end,
    'treks=' || (select count(*)::text from public.treks)

  union all
  select 15, 'E2E_RUNTIME', 'live_mfa_step_up_review_and_upload_flows',
    'NOT TESTED',
    'Catalog checks cannot exercise real JWT AAL2, TOTP enrollment, signed URLs or uploads. Test in Staging preview QA after an admin is onboarded.'
)
select check_order, category, check_name, status, details
from checks
order by check_order;
