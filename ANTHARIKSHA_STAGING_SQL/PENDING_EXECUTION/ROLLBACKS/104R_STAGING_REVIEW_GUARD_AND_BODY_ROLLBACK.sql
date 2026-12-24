-- =============================================================================
-- STEP 104 ROLLBACK — Restores Step 103 policy label (keeps safe guard fixes)
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Preserves all reviews, tables, indexes, and the repaired guard/moderation
-- functions (do NOT re-introduce the revoke_permission / consent-date / body
-- regressions unless explicitly restoring a pre-104 pg_get_functiondef snapshot).
-- =============================================================================

begin;

do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 104R, zero changes): detected % Production-only marker table(s).', v_prod_cnt;
  end if;
end $$;

create or replace function public.get_review_submission_policy()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'require_customer_login_for_reviews', coalesce(
      (select require_customer_login_for_reviews from public.review_system_settings where id = 1),
      false
    ),
    'updated_at', (select updated_at from public.review_system_settings where id = 1),
    'submission_available', coalesce((
      pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)') is not null
      and pg_catalog.to_regclass('public.review_submission_rate_limits') is not null
      and pg_catalog.to_regclass('public.testimonials') is not null
      and pg_catalog.to_regprocedure('extensions.digest(bytea,text)') is not null
      and pg_catalog.has_function_privilege('anon', pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)'), 'EXECUTE')
      and pg_catalog.has_function_privilege('authenticated', pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)'), 'EXECUTE')
    ), false),
    'schema_version', 'step-103'
  );
$$;

revoke all on function public.get_review_submission_policy() from public;
grant execute on function public.get_review_submission_policy() to anon, authenticated;

drop function if exists public.get_my_reviews();
drop function if exists public.admin_add_editorial_testimonial(jsonb);

notify pgrst, 'reload schema';

commit;
