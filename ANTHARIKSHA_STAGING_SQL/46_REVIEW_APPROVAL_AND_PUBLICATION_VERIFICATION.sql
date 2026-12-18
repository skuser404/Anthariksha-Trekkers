-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION — modifies nothing
-- SCRIPT         : 46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql
-- TARGET         : Staging (uygidabjpzbcmmgwnrku) after step 45
-- OUTPUT         : Query 1 = PASS/FAIL checks. Query 2 = per-review visibility
--                  (no reviewer names, no review text, no account ids).
-- NOTE           : Query 2 alone is also safe BEFORE step 45, and is read-only;
--                  it shows why each approved review is or is not public.
-- ============================================================================

-- ── Query 1: checks ──────────────────────────────────────────────────────────
with checks as (
  select '01_step45_functions_present'::text as check_name,
    (to_regprocedure('public.admin_set_review_trek(uuid,text,text)') is not null
     and to_regprocedure('public._review_visibility(uuid)') is not null) as passed,
    'admin_set_review_trek + _review_visibility'::text as detail
  union all
  select '02_moderation_returns_visibility',
    exists (select 1 from pg_proc where oid = to_regprocedure('public.moderate_trek_review(uuid,text,text)')
            and prosrc like '%_review_visibility%' and prosrc like '%approve_with_offline_permission%'),
    'moderate_trek_review uses _review_visibility and supports approve_with_offline_permission'
  union all
  select '03_moderation_still_permission_and_mfa_gated',
    exists (select 1 from pg_proc where oid = to_regprocedure('public.moderate_trek_review(uuid,text,text)')
            and prosrc like '%has_admin_permission(''reviews''%' and prosrc like '%admin_mfa_satisfied()%'),
    'reviews.<action> permission + aal2'
  union all
  select '04_anon_cannot_moderate_or_move_reviews',
    not has_function_privilege('anon', 'public.moderate_trek_review(uuid,text,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.admin_set_review_trek(uuid,text,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public._review_visibility(uuid)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public._review_visibility(uuid)', 'EXECUTE'),
    'no anon EXECUTE; helper not exposed'
  union all
  select '05_secdef_search_path_pinned',
    not exists (select 1 from pg_proc p
                where p.oid in (to_regprocedure('public.moderate_trek_review(uuid,text,text)'),
                                to_regprocedure('public.admin_set_review_trek(uuid,text,text)'),
                                to_regprocedure('public._review_visibility(uuid)'),
                                to_regprocedure('public.get_public_trek_reviews(text,integer,integer)'),
                                to_regprocedure('public.get_trek_rating_summary(text)'))
                  and (not p.prosecdef or coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path=pg_catalog, pg_temp%')),
    'SECURITY DEFINER + search_path=pg_catalog, pg_temp'
  union all
  select '06_public_read_policy_unchanged',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials'
            and policyname = 'testimonials_public_read'
            and qual like '%is_published%' and qual like '%approved%' and qual like '%permission_granted%'),
    'testimonials_public_read = published AND approved AND permission'
  union all
  select '07_ratings_from_verified_customer_reviews_only',
    exists (select 1 from pg_proc where oid = to_regprocedure('public.get_trek_rating_summary(text)')
            and prosrc like '%source = ''customer''%'),
    'get_trek_rating_summary filters source = customer'
  union all
  select '08_audit_trigger_records_trek_changes',
    exists (select 1 from pg_proc where oid = to_regprocedure('public.fn_testimonials_audit()')
            and prosrc like '%new.trek_id is distinct from old.trek_id%')
    and exists (select 1 from pg_trigger where tgname = 'trg_testimonials_audit' and not tgisinternal and tgenabled <> 'D'),
    'trg_testimonials_audit enabled, trek_id audited'
  union all
  select '09_guard_trigger_still_enabled',
    exists (select 1 from pg_trigger where tgname = 'trg_testimonials_guard' and not tgisinternal and tgenabled <> 'D'),
    'publication requires approval + permission on every write path'
  union all
  select '10_no_public_row_breaks_the_rules',
    not exists (select 1 from public.testimonials
                where is_published and (moderation_status <> 'approved' or not permission_granted)),
    (select count(*)::text || ' published rows checked' from public.testimonials where is_published)
  union all
  select '11_public_reviews_point_at_real_treks',
    not exists (select 1 from public.testimonials t
                where t.is_published and t.trek_id is not null
                  and not exists (select 1 from public.treks tr where tr.id = t.trek_id)),
    'every public review with a trek_id references public.treks'
  union all
  select '12_treks_preserved',
    (select count(*) >= 28 from public.treks),
    (select count(*)::text from public.treks)
)
select check_name, case when passed then 'PASS' else 'FAIL' end as status, detail
from checks
order by check_name;

-- ── Query 2: why is each review public or not? (read-only, no personal data) ─
select
  left(t.id::text, 8)                                   as review,
  t.source,
  t.moderation_status,
  t.permission_granted,
  t.permission_source,
  t.is_published,
  (t.is_published and t.moderation_status = 'approved' and t.permission_granted) as is_public,
  t.trek_id,
  tr.name                                               as trek_name,
  coalesce(tr.is_active, false)                         as trek_listed,
  case
    when t.is_published and t.moderation_status = 'approved' and t.permission_granted then 'PUBLIC'
    when t.moderation_status <> 'approved' then 'not approved (' || t.moderation_status || ')'
    when not t.permission_granted and t.source = 'customer' then 'approved, but the reviewer has not allowed publication'
    when not t.permission_granted then 'approved, but written permission was never recorded'
    else 'approved + permission, but unpublished (publish it, or the moderator lacked reviews.publish)'
  end                                                   as why,
  t.moderated_at
from public.testimonials t
left join public.treks tr on tr.id = t.trek_id
order by t.moderated_at desc nulls last, t.created_at desc;
