-- ============================================================================
-- CLASSIFICATION : ROLLBACK — reverses step 65 (BEGIN..COMMIT)
-- SCRIPT         : 65R_RESEARCH_DATA_PUBLIC_ACCESS_FIX_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING (<staging-ref>)
-- Restores step 55's original visitor policy on public.accommodations (every active row public).
-- Only run this if the owner explicitly accepts that unverified research rows become public again.
-- ============================================================================

begin;
drop policy if exists accommodations_public_read on public.accommodations;
create policy accommodations_public_read on public.accommodations
  for select to anon, authenticated using (is_active);
do $$ begin raise notice 'STEP65R_OK: step 55 visitor policy restored (all active accommodation rows public).'; end $$;
commit;
