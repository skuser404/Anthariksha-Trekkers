-- =============================================================================
-- STEP 98 ROLLBACK — Open Reviews & Login Toggle
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Preserves all submitted customer/guest reviews in public.testimonials.
-- =============================================================================

begin;

drop function if exists public.admin_update_review_certificate_details(uuid, text, text, text);
drop function if exists public.admin_verify_review_status(uuid, boolean, boolean, text);
drop function if exists public.submit_open_trek_review(jsonb);
drop function if exists public.admin_set_review_login_requirement(boolean, text);
drop function if exists public.get_review_submission_policy();
drop table if exists public.review_submission_rate_limits;
drop table if exists public.review_system_settings;

commit;
