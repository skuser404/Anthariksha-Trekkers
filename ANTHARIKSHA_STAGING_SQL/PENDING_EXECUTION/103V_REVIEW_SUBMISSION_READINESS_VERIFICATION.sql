-- =============================================================================
-- STEP 103V — Read-Only Review Submission Readiness & Security Verification
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Strictly read-only. Returns check_name | expected | actual | ok for every check.
-- =============================================================================

with checks as (
  -- 1. Core tables exist
  select
    '01_review_tables_exist'::text as check_name,
    'testimonials, review_system_settings, review_submission_rate_limits, review_account_cooldowns, trek_leaders, review_qr_tokens'::text as expected,
    pg_catalog.format(
      'testimonials=%s, settings=%s, rate_limits=%s, cooldowns=%s, leaders=%s, qr=%s',
      (pg_catalog.to_regclass('public.testimonials') is not null)::text,
      (pg_catalog.to_regclass('public.review_system_settings') is not null)::text,
      (pg_catalog.to_regclass('public.review_submission_rate_limits') is not null)::text,
      (pg_catalog.to_regclass('public.review_account_cooldowns') is not null)::text,
      (pg_catalog.to_regclass('public.trek_leaders') is not null)::text,
      (pg_catalog.to_regclass('public.review_qr_tokens') is not null)::text
    ) as actual,
    (
      pg_catalog.to_regclass('public.testimonials') is not null
      and pg_catalog.to_regclass('public.review_system_settings') is not null
      and pg_catalog.to_regclass('public.review_submission_rate_limits') is not null
      and pg_catalog.to_regclass('public.review_account_cooldowns') is not null
      and pg_catalog.to_regclass('public.trek_leaders') is not null
      and pg_catalog.to_regclass('public.review_qr_tokens') is not null
    ) as ok

  union all

  -- 2. Required RLS enabled on all review tables
  select
    '02_rls_enabled_all_review_tables',
    'relrowsecurity=true on all 6 review tables',
    pg_catalog.format(
      '%s of 6 enabled',
      coalesce((
        select count(*)
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname in (
            'testimonials', 'review_system_settings', 'review_submission_rate_limits',
            'review_account_cooldowns', 'trek_leaders', 'review_qr_tokens'
          )
          and c.relrowsecurity = true
      ), 0)::text
    ),
    coalesce((
      select count(*) = 6
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in (
          'testimonials', 'review_system_settings', 'review_submission_rate_limits',
          'review_account_cooldowns', 'trek_leaders', 'review_qr_tokens'
        )
        and c.relrowsecurity = true
    ), false)

  union all

  -- 3. Settings default row (id=1) present
  select
    '03_settings_row_id_1',
    'row id=1 exists in review_system_settings',
    case
      when pg_catalog.to_regclass('public.review_system_settings') is null then 'table missing'
      when exists (select 1 from public.review_system_settings where id = 1) then 'present'
      else 'missing'
    end,
    exists (select 1 from public.review_system_settings where id = 1)

  union all

  -- 4. Duplicate-submission unique indexes (authenticated + guest + booking)
  select
    '04_idempotency_unique_indexes',
    'testimonials_booking_uidx, testimonials_user_idempotency_uidx, testimonials_guest_idempotency_uidx',
    pg_catalog.format(
      'booking=%s, user_idem=%s, guest_idem=%s',
      (pg_catalog.to_regclass('public.testimonials_booking_uidx') is not null)::text,
      (pg_catalog.to_regclass('public.testimonials_user_idempotency_uidx') is not null)::text,
      (pg_catalog.to_regclass('public.testimonials_guest_idempotency_uidx') is not null)::text
    ),
    (
      pg_catalog.to_regclass('public.testimonials_booking_uidx') is not null
      and pg_catalog.to_regclass('public.testimonials_user_idempotency_uidx') is not null
      and pg_catalog.to_regclass('public.testimonials_guest_idempotency_uidx') is not null
    )

  union all

  -- 5. pgcrypto digest extension available
  select
    '05_pgcrypto_digest_available',
    'extensions.digest(bytea,text) exists',
    case
      when pg_catalog.to_regprocedure('extensions.digest(bytea,text)') is not null then 'exists'
      else 'missing'
    end,
    (pg_catalog.to_regprocedure('extensions.digest(bytea,text)') is not null)

  union all

  -- 6. Guard & audit triggers installed on public.testimonials
  select
    '06_guard_and_audit_triggers',
    'trg_testimonials_guard and trg_testimonials_audit present',
    pg_catalog.format(
      '%s of 2 present',
      coalesce((
        select count(*)
        from pg_catalog.pg_trigger t
        where t.tgrelid = pg_catalog.to_regclass('public.testimonials')
          and not t.tgisinternal
          and t.tgname in ('trg_testimonials_guard', 'trg_testimonials_audit')
      ), 0)::text
    ),
    coalesce((
      select count(*) = 2
      from pg_catalog.pg_trigger t
      where t.tgrelid = pg_catalog.to_regclass('public.testimonials')
        and not t.tgisinternal
        and t.tgname in ('trg_testimonials_guard', 'trg_testimonials_audit')
    ), false)

  union all

  -- 7. submit_open_trek_review RPC & privileges
  select
    '07_submit_open_trek_review_rpc',
    'exists, secdef=true, anon_exec=true, auth_exec=true',
    case
      when pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)') is null then 'missing'
      else (
        select pg_catalog.format(
          'secdef=%s, anon=%s, auth=%s, cfg=%s',
          p.prosecdef::text,
          pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text,
          pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text,
          coalesce(pg_catalog.array_to_string(p.proconfig, ', '), 'none')
        )
        from pg_catalog.pg_proc p
        where p.oid = pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)')
      )
    end,
    coalesce((
      select p.prosecdef = true
        and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and coalesce(pg_catalog.array_to_string(p.proconfig, ','), '') like '%search_path=pg_catalog, pg_temp%'
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)')
    ), false)

  union all

  -- 8. get_review_submission_policy RPC reports submission_available=true
  select
    '08_policy_rpc_submission_available',
    'submission_available=true, schema_version=step-103',
    case
      when pg_catalog.to_regprocedure('public.get_review_submission_policy()') is null then 'missing'
      else coalesce(public.get_review_submission_policy()::text, 'null')
    end,
    coalesce((public.get_review_submission_policy()->>'submission_available')::boolean, false)
      and coalesce(public.get_review_submission_policy()->>'schema_version', '') = 'step-103'

  union all

  -- 9. Private PII columns NOT readable directly by anon
  select
    '09_private_pii_blocked_from_anon',
    'all 5 private columns false for anon SELECT',
    pg_catalog.format(
      'submitter_email=%s, cert_email=%s, cert_name=%s, private_name=%s, mod_notes=%s',
      pg_catalog.has_column_privilege('anon', 'public.testimonials', 'submitter_email', 'SELECT')::text,
      pg_catalog.has_column_privilege('anon', 'public.testimonials', 'certificate_email', 'SELECT')::text,
      pg_catalog.has_column_privilege('anon', 'public.testimonials', 'certificate_full_name', 'SELECT')::text,
      pg_catalog.has_column_privilege('anon', 'public.testimonials', 'private_traveller_name', 'SELECT')::text,
      pg_catalog.has_column_privilege('anon', 'public.testimonials', 'internal_moderation_notes', 'SELECT')::text
    ),
    (
      not pg_catalog.has_column_privilege('anon', 'public.testimonials', 'submitter_email', 'SELECT')
      and not pg_catalog.has_column_privilege('anon', 'public.testimonials', 'certificate_email', 'SELECT')
      and not pg_catalog.has_column_privilege('anon', 'public.testimonials', 'certificate_full_name', 'SELECT')
      and not pg_catalog.has_column_privilege('anon', 'public.testimonials', 'private_traveller_name', 'SELECT')
      and not pg_catalog.has_column_privilege('anon', 'public.testimonials', 'internal_moderation_notes', 'SELECT')
    )

  union all

  -- 10. Internal review tables inaccessible directly to anon & authenticated
  select
    '10_internal_tables_locked',
    'rate_limits and cooldowns blocked for anon+authenticated; review_qr_tokens blocked for anon',
    pg_catalog.format(
      'rl_anon=%s, rl_auth=%s, cd_anon=%s, cd_auth=%s, qr_anon=%s',
      pg_catalog.has_table_privilege('anon', 'public.review_submission_rate_limits', 'SELECT')::text,
      pg_catalog.has_table_privilege('authenticated', 'public.review_submission_rate_limits', 'SELECT')::text,
      pg_catalog.has_table_privilege('anon', 'public.review_account_cooldowns', 'SELECT')::text,
      pg_catalog.has_table_privilege('authenticated', 'public.review_account_cooldowns', 'SELECT')::text,
      pg_catalog.has_table_privilege('anon', 'public.review_qr_tokens', 'SELECT')::text
    ),
    (
      not pg_catalog.has_table_privilege('anon', 'public.review_submission_rate_limits', 'SELECT')
      and not pg_catalog.has_table_privilege('authenticated', 'public.review_submission_rate_limits', 'SELECT')
      and not pg_catalog.has_table_privilege('anon', 'public.review_account_cooldowns', 'SELECT')
      and not pg_catalog.has_table_privilege('authenticated', 'public.review_account_cooldowns', 'SELECT')
      and not pg_catalog.has_table_privilege('anon', 'public.review_qr_tokens', 'SELECT')
    )

  union all

  -- 11. Admin moderation RPCs blocked from anon
  select
    '11_admin_rpcs_blocked_from_anon',
    '0 of 5 admin RPCs executable by anon',
    pg_catalog.format(
      '%s executable by anon',
      coalesce((
        select count(*)
        from pg_catalog.pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and p.proname in (
            'moderate_trek_review',
            'admin_set_review_login_requirement',
            'admin_verify_review_status',
            'admin_update_review_certificate_details',
            'admin_export_certificate_reviews'
          )
          and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      ), 0)::text
    ),
    coalesce((
      select count(*) = 0
      from pg_catalog.pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname in (
          'moderate_trek_review',
          'admin_set_review_login_requirement',
          'admin_verify_review_status',
          'admin_update_review_certificate_details',
          'admin_export_certificate_reviews'
        )
        and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
    ), false)

  union all

  -- 12. Private review-photos bucket intact
  select
    '12_review_photos_bucket_private',
    'bucket exists with public=false',
    coalesce((
      select pg_catalog.format('exists, public=%s', b.public::text)
      from storage.buckets b
      where b.id = 'review-photos'
    ), 'missing'),
    coalesce((
      select b.public = false
      from storage.buckets b
      where b.id = 'review-photos'
    ), false)
)
select check_name, expected, actual, ok
from checks
order by check_name;
