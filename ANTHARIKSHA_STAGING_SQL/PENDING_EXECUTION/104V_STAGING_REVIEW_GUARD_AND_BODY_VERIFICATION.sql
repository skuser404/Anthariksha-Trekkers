-- =============================================================================
-- STEP 104V — Read-Only Staging Review Guard, Body Constraint & Validation Check
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Strictly read-only. Returns check_name | expected | actual | ok.
-- =============================================================================

with checks as (
  select
    '01_staging_identity'::text as check_name,
    '0 of 7 Production-only marker tables present'::text as expected,
    pg_catalog.format('%s of 7 present', count(*) filter (where pg_catalog.to_regclass('public.' || t) is not null)::text) as actual,
    count(*) filter (where pg_catalog.to_regclass('public.' || t) is not null) = 0 as ok
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t

  union all

  select
    '02_single_body_length_rule',
    'testimonials_body_len_chk only (no leftover 10..600 constraint)',
    coalesce(x.names, 'none'),
    x.names is not distinct from 'testimonials_body_len_chk'
  from (
    select pg_catalog.string_agg(c.conname, ', ' order by c.conname) as names
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.testimonials'::regclass
      and c.contype = 'c'
      and c.conkey = array[(select a.attnum from pg_catalog.pg_attribute a
                            where a.attrelid = c.conrelid and a.attname = 'body')]
      and pg_catalog.pg_get_constraintdef(c.oid) ~ 'length\('
  ) x

  union all

  select
    '03_guard_allows_revoke_and_records_dates',
    'permission_revoked_at set & grant-only check present & consent_version guard present',
    coalesce((
      select pg_catalog.format(
        'revoked_at=%s, grant_only=%s, consent_ver=%s',
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'permission_revoked_at') > 0)::text,
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'not coalesce(old.permission_granted, false)') > 0)::text,
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'new.consent_version is not null') > 0)::text
      )
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.fn_testimonials_guard()')
    ), 'missing'),
    coalesce((
      select pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'permission_revoked_at') > 0
         and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'not coalesce(old.permission_granted, false)') > 0
         and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'new.consent_version is not null') > 0
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.fn_testimonials_guard()')
    ), false)

  union all

  select
    '04_submit_open_safe_parsing_and_scoped_idem',
    'safe rating parse & scoped idempotency replay present',
    coalesce((
      select pg_catalog.format(
        'safe_parse=%s, scoped_idem=%s',
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'Invalid rating or consent value supplied') > 0)::text,
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'v_uid is null and user_id is null') > 0)::text
      )
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)')
    ), 'missing'),
    coalesce((
      select pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'Invalid rating or consent value supplied') > 0
         and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'v_uid is null and user_id is null') > 0
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)')
    ), false)

  union all

  select
    '05_moderate_rpc_reason_cap_and_perm_key',
    'reason<=500 check & permission_granted in JSON return',
    coalesce((
      select pg_catalog.format(
        'reason_500=%s, perm_key=%s',
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), '500 characters or fewer') > 0)::text,
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), '''permission_granted''') > 0)::text
      )
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.moderate_trek_review(uuid,text,text)')
    ), 'missing'),
    coalesce((
      select pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), '500 characters or fewer') > 0
         and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), '''permission_granted''') > 0
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.moderate_trek_review(uuid,text,text)')
    ), false)

  union all

  select
    '06_policy_rpc_step_104',
    'submission_available=true, schema_version=step-104',
    case
      when pg_catalog.to_regprocedure('public.get_review_submission_policy()') is null then 'missing'
      else coalesce(public.get_review_submission_policy()::text, 'null')
    end,
    coalesce((public.get_review_submission_policy()->>'submission_available')::boolean, false)
      and coalesce(public.get_review_submission_policy()->>'schema_version', '') = 'step-104'

  union all

  select
    '07_get_my_reviews_safe_rpc',
    'exists, secdef=true, anon=false, auth=true, excludes internal_moderation_notes',
    case
      when pg_catalog.to_regprocedure('public.get_my_reviews()') is null then 'missing'
      else (
        select pg_catalog.format(
          'secdef=%s, anon=%s, auth=%s, exposes_internal_notes=%s',
          p.prosecdef::text,
          pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text,
          pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text,
          (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), '''internal_moderation_notes''') > 0)::text
        )
        from pg_catalog.pg_proc p
        where p.oid = pg_catalog.to_regprocedure('public.get_my_reviews()')
      )
    end,
    coalesce((
      select p.prosecdef = true
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), '''internal_moderation_notes''') = 0
        and coalesce(pg_catalog.array_to_string(p.proconfig, ','), '') like '%search_path=pg_catalog, pg_temp%'
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.get_my_reviews()')
    ), false)

  union all

  select
    '08_admin_add_editorial_rpc',
    'exists, secdef=true, anon=false, auth=true, pinned search_path',
    case
      when pg_catalog.to_regprocedure('public.admin_add_editorial_testimonial(jsonb)') is null then 'missing'
      else (
        select pg_catalog.format(
          'secdef=%s, anon=%s, auth=%s',
          p.prosecdef::text,
          pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text,
          pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
        )
        from pg_catalog.pg_proc p
        where p.oid = pg_catalog.to_regprocedure('public.admin_add_editorial_testimonial(jsonb)')
      )
    end,
    coalesce((
      select p.prosecdef = true
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and coalesce(pg_catalog.array_to_string(p.proconfig, ','), '') like '%search_path=pg_catalog, pg_temp%'
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.admin_add_editorial_testimonial(jsonb)')
    ), false)

  union all

  select
    '09_export_blank_cert_filter',
    'admin_export_certificate_reviews filters nullif(btrim(t.certificate_full_name), '''')',
    coalesce((
      select (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'nullif(btrim(t.certificate_full_name)') > 0)::text
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.admin_export_certificate_reviews(text)')
    ), 'missing'),
    coalesce((
      select pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'nullif(btrim(t.certificate_full_name)') > 0
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.admin_export_certificate_reviews(text)')
    ), false)

  union all

  select
    '10_review_photos_policy_hardened',
    'depth=2, image extension regex, traversal check present',
    coalesce((
      select pg_catalog.format(
        'depth=%s, ext=%s, trav=%s',
        (pg_catalog.strpos(coalesce(pol.with_check, ''), 'array_length') > 0)::text,
        (pg_catalog.strpos(coalesce(pol.with_check, ''), 'jpg|jpeg|png|webp') > 0)::text,
        (pg_catalog.strpos(coalesce(pol.with_check, ''), '\.\.') > 0)::text
      )
      from pg_catalog.pg_policies pol
      where pol.schemaname = 'storage' and pol.tablename = 'objects' and pol.policyname = 'review_photos_author_upload'
    ), 'missing'),
    coalesce((
      select pg_catalog.strpos(coalesce(pol.with_check, ''), 'array_length') > 0
        and pg_catalog.strpos(coalesce(pol.with_check, ''), 'jpg|jpeg|png|webp') > 0
        and pg_catalog.strpos(coalesce(pol.with_check, ''), '\.\.') > 0
      from pg_catalog.pg_policies pol
      where pol.schemaname = 'storage' and pol.tablename = 'objects' and pol.policyname = 'review_photos_author_upload'
    ), false)
)
select check_name, expected, actual, ok
from checks
order by check_name;
