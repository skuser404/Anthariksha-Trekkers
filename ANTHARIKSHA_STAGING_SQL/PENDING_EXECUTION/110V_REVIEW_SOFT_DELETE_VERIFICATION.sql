-- =============================================================================
-- STEP 110V — Read-Only Verification: Review Soft-Delete & Audit History
-- =============================================================================
select
  '01_soft_delete_columns' as check_name,
  (select count(*)::text || ' of 4 present' from information_schema.columns
   where table_schema='public' and table_name='testimonials'
     and column_name in ('deleted_at','deleted_by','deletion_reason','deletion_comment')) as actual,
  (select count(*)=4 from information_schema.columns
   where table_schema='public' and table_name='testimonials'
     and column_name in ('deleted_at','deleted_by','deletion_reason','deletion_comment')) as ok
union all
select
  '02_moderation_status_allows_deleted',
  case when exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid='public.testimonials'::regclass
      and conname='testimonials_moderation_status_check'
      and pg_get_constraintdef(oid) like '%deleted%'
  ) then 'present' else 'missing' end,
  exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid='public.testimonials'::regclass
      and conname='testimonials_moderation_status_check'
      and pg_get_constraintdef(oid) like '%deleted%'
  )
union all
select
  '03_public_rpcs_filter_deleted',
  case when strpos(pg_get_functiondef('public.get_public_trek_reviews(text,integer,integer)'::regprocedure), 'deleted_at is null') > 0
    and strpos(pg_get_functiondef('public.get_trek_rating_summary(text)'::regprocedure), 'deleted_at is null') > 0
    then 'both filter deleted_at' else 'missing filter' end,
  strpos(pg_get_functiondef('public.get_public_trek_reviews(text,integer,integer)'::regprocedure), 'deleted_at is null') > 0
    and strpos(pg_get_functiondef('public.get_trek_rating_summary(text)'::regprocedure), 'deleted_at is null') > 0
union all
select
  '04_rating_summary_step45_signature_and_source',
  coalesce(pg_catalog.pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure), 'missing'),
  lower(pg_catalog.regexp_replace(coalesce(pg_catalog.pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure), ''), '\s+', ' ', 'g'))
      = 'table(trek_id text, average_rating numeric, review_count integer)'
    and strpos(pg_get_functiondef('public.get_trek_rating_summary(text)'::regprocedure), 'source = ''customer''') > 0
    and strpos(pg_get_functiondef('public.get_trek_rating_summary(text)'::regprocedure), 'round(avg(t.rating)::numeric, 1)') > 0
union all
select
  '05_rls_public_read_filters_deleted_anon_only',
  coalesce((
    select array_to_string(p.roles, ',') || ':' || p.qual
    from pg_catalog.pg_policies p
    where p.schemaname='public' and p.tablename='testimonials' and p.policyname='testimonials_public_read'
  ), 'missing'),
  exists (
    select 1 from pg_catalog.pg_policies p
    where p.schemaname='public' and p.tablename='testimonials' and p.policyname='testimonials_public_read'
      and p.roles = array['anon']::name[]
      and strpos(p.qual, 'deleted_at IS NULL') > 0
  )
union all
select
  '06_admin_delete_and_audit_rpcs_locked',
  case when to_regprocedure('public.admin_get_deleted_reviews()') is not null
    and not has_function_privilege('anon', 'public.admin_delete_trek_review(uuid,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.admin_get_deleted_reviews()'::regprocedure, 'EXECUTE')
    then 'present and anon-locked' else 'missing or exposed' end,
  to_regprocedure('public.admin_get_deleted_reviews()') is not null
    and not has_function_privilege('anon', 'public.admin_delete_trek_review(uuid,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('anon', 'public.admin_get_deleted_reviews()'::regprocedure, 'EXECUTE');
