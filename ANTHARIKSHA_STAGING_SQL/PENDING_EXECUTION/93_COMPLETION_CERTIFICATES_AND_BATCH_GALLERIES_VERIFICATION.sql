-- =============================================================================
-- STEP 93 — Verify step 92 (certificates, batch numbers, batch galleries) (READ-ONLY; STAGING)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with fn as (
  select p.oid, p.proname, p.prosrc, p.prosecdef, p.proconfig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('admin_issue_trek_certificate', 'admin_revoke_trek_certificate', 'admin_list_certificate_candidates',
                       'verify_trek_certificate', 'admin_create_trek_batch', '_certificate_ref', '_booking_participants',
                       'list_visible_group_pictures')
), checks as (
  select 'CE-01' id, 'Certificate tables exist with row-level security on' item,
    case when to_regclass('public.trek_certificates') is not null and to_regclass('public.trek_certificate_events') is not null
          and (select bool_and(relrowsecurity) from pg_class where oid in ('public.trek_certificates'::regclass, 'public.trek_certificate_events'::regclass))
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'CE-02', 'One issued certificate per participant (not per booking); unique reference',
    case when exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'trek_certificates_one_issued'
                        and indexdef like '%(booking_id, participant_key)%' and indexdef like '%status = ''issued''%')
          and exists (select 1 from pg_constraint where conname = 'trek_certificates_ref_uq' and contype = 'u')
          and not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'trek_certificates'
                            and indexdef like 'CREATE UNIQUE INDEX%(booking_id)')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CE-03', 'Nobody writes certificates directly; visitors cannot read the table',
    case when not has_table_privilege('anon', 'public.trek_certificates', 'SELECT')
          and not has_table_privilege('authenticated', 'public.trek_certificates', 'INSERT')
          and not has_table_privilege('authenticated', 'public.trek_certificates', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.trek_certificates', 'DELETE')
          and not has_table_privilege('authenticated', 'public.trek_certificate_events', 'INSERT')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CE-04', 'Issue requires a completed booking, a step-up and booking-management access; it is audited',
    case when position('b.status <> ''completed''' in (select prosrc from fn where proname = 'admin_issue_trek_certificate')) > 0
          and position('_require_admin_step_up' in (select prosrc from fn where proname = 'admin_issue_trek_certificate')) > 0
          and position('fn_can_manage_ticketing' in (select prosrc from fn where proname = 'admin_issue_trek_certificate')) > 0
          and position('certificate.issued' in (select prosrc from fn where proname = 'admin_issue_trek_certificate')) > 0
          and position('present_count' in (select prosrc from fn where proname = 'admin_issue_trek_certificate')) > 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CE-05', 'Certificate history is append-only',
    case when exists (select 1 from pg_trigger where tgrelid = 'public.trek_certificate_events'::regclass
                        and tgname = 'trg_trek_certificate_events_append_only' and tgenabled <> 'D')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CE-06', 'Every step 92 function is SECURITY DEFINER with search_path pg_catalog, pg_temp',
    case when (select count(*) from fn) = 8
          and not exists (select 1 from fn where not prosecdef
                            or not exists (select 1 from unnest(proconfig) c where c = 'search_path=pg_catalog, pg_temp'))
         then 'PASS' else 'FAIL' end, (select format('%s functions found', count(*)) from fn)
  union all
  select 'CE-07', 'Verification is public; issuing, revoking and batch creation need sign-in; internals are private',
    case when has_function_privilege('anon', 'public.verify_trek_certificate(text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_issue_trek_certificate(uuid, text, text, uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_revoke_trek_certificate(uuid, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_create_trek_batch(text, text, date, date)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._certificate_ref(integer)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._booking_participants(uuid)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CE-08', 'Public verification returns no e-mail, phone or booking id',
    case when position('customer_email' in (select prosrc from fn where proname = 'verify_trek_certificate')) = 0
          and position('phone' in (select prosrc from fn where proname = 'verify_trek_certificate')) = 0
          and position('''booking_id''' in (select prosrc from fn where proname = 'verify_trek_certificate')) = 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BA-01', 'Batch numbers are unique and validated',
    case when exists (select 1 from pg_constraint where conname = 'batches_batch_code_chk')
          and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'batches_batch_code_uq')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GA-01', 'Gallery listing keeps the step 17 permission rule and adds batch and featured fields',
    case when position('has_admin_permission(''gallery'', ''view'')' in (select prosrc from fn where proname = 'list_visible_group_pictures')) > 0
          and position('can_view_group_picture' in (select prosrc from fn where proname = 'list_visible_group_pictures')) > 0
          and position('gallery_published' in (select prosrc from fn where proname = 'list_visible_group_pictures')) > 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GA-02', 'Featuring a picture needs gallery.publish (trigger)',
    case when exists (select 1 from pg_trigger where tgrelid = 'public.trek_group_pictures'::regclass and tgname = 'trg_tgp_feature_guard' and tgenabled <> 'D')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GA-03', 'Publication gate of group pictures unchanged (approved + consent before publishing)',
    case when exists (select 1 from pg_constraint where conname = 'trek_group_pictures_publish_gate_chk' and convalidated)
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'IN-01', 'Certificates (INFO)', 'INFO',
    (select format('%s issued, %s revoked', count(*) filter (where status = 'issued'), count(*) filter (where status = 'revoked'))
       from public.trek_certificates)
  union all
  select 'IN-02', 'Batches with a batch number (INFO)', 'INFO',
    (select format('%s of %s batch(es); %s gallery(ies) switched off', count(*) filter (where batch_code is not null), count(*),
                   count(*) filter (where not gallery_published)) from public.batches)
  union all
  select 'IN-03', 'Featured pictures (INFO)', 'INFO',
    (select format('%s featured, %s of them published', count(*) filter (where is_featured),
                   count(*) filter (where is_featured and publication_status = 'published')) from public.trek_group_pictures)
)
select id, item, status, detail from checks order by id;
