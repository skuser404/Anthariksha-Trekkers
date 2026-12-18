-- ============================================================================
-- CLASSIFICATION : ROLLBACK — reverses step 58 (BEGIN..COMMIT)
-- SCRIPT         : 58R_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- WHAT IT DOES   : Removes the research import / review / promotion functions.
--                  Research tables are dropped ONLY when they are empty. If staff have already
--                  imported or reviewed research, the tables are kept (still locked: RLS on,
--                  no browser access) so no research or review history is lost.
--                  Trips already promoted from research are NOT touched: they are ordinary draft
--                  trips in public.treks; archive them in admin if they are not wanted.
-- RE-RUNNABLE    : yes.
-- ============================================================================

begin;

drop function if exists public.admin_research_import(jsonb, text);
drop function if exists public.admin_research_list(text, text, integer, integer);
drop function if exists public.admin_research_set_status(uuid, text, text, boolean);
drop function if exists public.admin_research_promote(uuid, text, text, text, boolean);
drop function if exists public._research_match_trek(text, text);

do $$
declare
  v_rows bigint := 0;
  t text;
  n bigint;
begin
  foreach t in array array['research_review_events', 'research_price_observations', 'research_candidate_sources',
                           'research_candidates', 'research_sources'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      v_rows := v_rows + n;
    end if;
  end loop;

  if v_rows = 0 then
    drop table if exists public.research_review_events;
    drop table if exists public.research_price_observations;
    drop table if exists public.research_candidate_sources;
    drop table if exists public.research_candidates;
    drop table if exists public.research_sources;
    drop function if exists public.fn_research_review_events_immutable();
    drop function if exists public._research_norm(text);
    drop function if exists public._research_forbidden_fact_keys();
    raise notice 'STEP58R_OK: research workflow removed (tables were empty).';
  else
    raise notice 'STEP58R_OK: research functions removed. % research rows exist, so the tables were KEPT (locked, staff-only). Export them before any manual removal.', v_rows;
  end if;
end
$$;

commit;
