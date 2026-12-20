-- =============================================================================
-- STEP 98 VERIFICATION (Read-Only) — Open Reviews & Login Toggle
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

select
  'review_system_settings_table' as check_name,
  (to_regclass('public.review_system_settings') is not null) as ok;

select
  'review_login_toggle_default' as check_name,
  exists (select 1 from public.review_system_settings where id = 1) as ok;

select
  'submit_open_trek_review_rpc' as check_name,
  (to_regprocedure('public.submit_open_trek_review(jsonb)') is not null) as ok;

select
  'admin_set_review_login_requirement_rpc' as check_name,
  (to_regprocedure('public.admin_set_review_login_requirement(boolean,text)') is not null) as ok;

select
  'testimonials_open_review_columns' as check_name,
  (
    select count(*) = 9
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'testimonials'
      and column_name in (
        'customer_submitted', 'identity_verified', 'participation_verified',
        'enjoyed_most', 'could_improve', 'overall_review',
        'marketing_consent', 'certificate_approval_status', 'internal_moderation_notes'
      )
  ) as ok;
