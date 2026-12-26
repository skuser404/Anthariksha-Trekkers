-- =============================================================================
-- STEP 103 ROLLBACK — Review Submission Readiness & Policy Capability
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Preserves all submitted reviews, rate limits, cooldowns, and Step 96/98 RPCs.
-- =============================================================================

begin;

drop index if exists public.testimonials_guest_idempotency_uidx;

-- Restore Step 98 version of get_review_submission_policy()
create or replace function public.get_review_submission_policy()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'require_customer_login_for_reviews', coalesce(
      (select require_customer_login_for_reviews from public.review_system_settings where id = 1),
      false
    ),
    'updated_at', (select updated_at from public.review_system_settings where id = 1)
  );
$$;

revoke all on function public.get_review_submission_policy() from public;
grant execute on function public.get_review_submission_policy() to anon, authenticated;

notify pgrst, 'reload schema';

commit;
