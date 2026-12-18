-- ============================================================================
-- CLASSIFICATION : SECURITY FIX — row-level security policy only (BEGIN..COMMIT)
-- SCRIPT         : 65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql
-- TARGET         : Anthariksha Trekkers STAGING (<staging-ref>). Production: only if step 55 is ever run there.
-- DEPENDS ON     : Step 55 (frontend/admin workstream: research catalogue expansion).
-- RE-RUNNABLE    : yes. Rollback: 65R (restores step 55's policy exactly).
-- DATA SAFETY    : Changes one policy. No row is inserted, updated or deleted.
--
-- WHY (read-only check of staging, 2026-12-15): step 55 lets visitors read every ACTIVE row of
--   public.accommodations (policy accommodations_public_read: using (is_active)). The research seed put
--   112 active rows there, all marked needs_verification and all taken from one third-party
--   tour-operator website. Some carry long text fields. The site does not display them, but the public
--   API returns them. Unverified, third-party research must not be public (owner rule, 2026-12-15).
-- FIX: visitors and customers see an accommodation only once staff have marked it 'verified' or
--   'approved_for_publication'. Staff access (step 55's admin policies) is unchanged.
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.accommodations') is null then
    raise exception 'ABORTED (step 65): public.accommodations does not exist (step 55 not installed). Nothing to fix.';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'accommodations' and column_name = 'verification_status') then
    raise exception 'ABORTED (step 65): accommodations.verification_status is missing; review step 55 first.';
  end if;
end
$$;

drop policy if exists accommodations_public_read on public.accommodations;
create policy accommodations_public_read on public.accommodations
  for select to anon, authenticated
  using (is_active and verification_status in ('verified', 'approved_for_publication'));

do $$
declare
  v_hidden bigint;
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'accommodations'
                  and policyname = 'accommodations_public_read' and qual like '%verification_status%') then
    raise exception 'ABORTED (step 65): the corrected policy is not in place.';
  end if;
  select count(*) into v_hidden from public.accommodations
   where is_active and verification_status not in ('verified', 'approved_for_publication');
  raise notice 'STEP65_OK: % unverified accommodation row(s) are no longer visible to visitors. Staff access unchanged.', v_hidden;
end
$$;

commit;
