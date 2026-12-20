-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION (no changes)
-- SCRIPT         : 59_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING (<staging-ref>), after step 58.
-- Every row must say PASS.
-- ============================================================================

with checks(check_name, ok) as (
  select 'R-01 research tables exist',
         (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
            and c.relname in ('research_sources', 'research_candidates', 'research_candidate_sources',
                              'research_price_observations', 'research_review_events')) = 5
  union all
  select 'R-02 row level security is on for every research table',
         not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace
                        and c.relname like 'research\_%' and c.relkind = 'r' and not c.relrowsecurity)
  union all
  select 'R-03 visitors and signed-in users cannot read research tables directly',
         not exists (select 1 from pg_class c, unnest(array['anon', 'authenticated']) r
                      where c.relnamespace = 'public'::regnamespace and c.relname like 'research\_%' and c.relkind = 'r'
                        and has_table_privilege(r, c.oid, 'select,insert,update,delete'))
  union all
  select 'R-04 visitors cannot run any research function',
         not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
                        and p.proname like 'admin\_research\_%' and has_function_privilege('anon', p.oid, 'execute'))
  union all
  select 'R-05 research functions are security definer with a fixed search path',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('admin_research_import', 'admin_research_list', 'admin_research_set_status', 'admin_research_promote')
             and p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=pg_catalog, pg_temp%') = 4
  union all
  select 'R-06 review history cannot be edited or deleted',
         exists (select 1 from pg_trigger t where t.tgrelid = 'public.research_review_events'::regclass
                   and t.tgname = 'trg_research_review_events_immutable' and t.tgenabled <> 'D')
  union all
  select 'R-07 no research-imported trip row is bookable or open (includes any rows from other import scripts)',
         not exists (select 1 from public.treks t
                      where (coalesce(t.source_kind, '') = 'research_import'
                             or coalesce(to_jsonb(t) ->> 'research_package_id', '') <> '')
                        and (t.bookable or t.is_open or public.trek_lifecycle(t) in ('booking_open', 'published')))
  union all
  select 'R-08 no research candidate is stored in the trips table unless promoted',
         not exists (select 1 from public.research_candidates c
                      where c.review_status <> 'promoted' and c.promoted_trek_id is not null)
  union all
  select 'R-09 promoted candidates point to an existing trip',
         not exists (select 1 from public.research_candidates c
                      where c.review_status = 'promoted' and not exists (select 1 from public.treks t where t.id = c.promoted_trek_id))
  union all
  select 'R-10 no copied-content keys stored in research facts',
         not exists (select 1 from public.research_candidates c, jsonb_object_keys(c.facts) k
                      where k = any (array['description', 'overview', 'itinerary', 'itineraries', 'faq', 'faqs',
                                           'cancellation_policy', 'refund_policy', 'terms', 'inclusions', 'exclusions',
                                           'reviews', 'photos', 'images', 'photo_gallery_references', 'highlights',
                                           'things_to_carry', 'safety_instructions']))
  union all
  select 'R-11 the four priority trips are still Booking open',
         (select count(*) from public.treks t
           where t.id in ('gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati')
             and public.trek_lifecycle(t) = 'booking_open') = 4
  union all
  select 'R-12 at least 28 trips exist',
         (select count(*) from public.treks) >= 28
)
select check_name, case when ok then 'PASS' else 'FAIL' end as result from checks order by check_name;
