-- =============================================================================
-- STEP 80R — Roll back step 80 (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku).
-- Effect: recreates audit_admin_read and profiles_admin_read exactly as step 05 created them.
--         This widens access again (see step 80 header). No data is changed.
-- =============================================================================

begin;

drop policy if exists audit_admin_read on public.audit_log;
create policy audit_admin_read on public.audit_log
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin', 'read_only_auditor']));

drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read on public.profiles
  for select to authenticated using (public.has_admin_role(null));

do $$ begin raise notice 'STEP80R_OK: step 05 read policies restored. No data was changed.'; end $$;

commit;
