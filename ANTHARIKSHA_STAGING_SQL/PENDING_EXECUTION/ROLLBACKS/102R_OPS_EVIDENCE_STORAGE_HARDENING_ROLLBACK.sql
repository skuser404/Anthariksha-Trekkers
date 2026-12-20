-- =============================================================================
-- STEP 102R — Fail-Closed Rollback for `ops-evidence` Storage Hardening
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
--
-- SECURITY NOTE:
--   This rollback intentionally FAILS CLOSED by restricting `ops-evidence`
--   SELECT/INSERT/UPDATE/DELETE strictly to public.fn_can_manage_trek_operations()
--   rather than restoring the un-scoped Step 99 policy that allowed any active
--   Trek Lead to access any plan's evidence (F-SEC-04).
--   - Does NOT delete storage objects or database rows.
--   - Does NOT drop shared helper functions (fn_can_manage_trek_operations,
--     fn_lead_can_access_plan).
--   - Does NOT touch unrelated policies or buckets.
--   - Safe to run whether Step 102 was never applied, partially applied, or
--     fully applied.
-- =============================================================================

begin;

do $$
begin
  if to_regclass('storage.objects') is null
     or to_regclass('public.trek_lead_evidence_photos') is null
     or to_regprocedure('public.fn_can_manage_trek_operations()') is null then
    raise exception 'ABORTED (step 102R, zero changes): required storage.objects, trek_lead_evidence_photos, or fn_can_manage_trek_operations() is missing.';
  end if;
end $$;

drop policy if exists ops_evidence_auth_upload on storage.objects;
create policy ops_evidence_auth_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

drop policy if exists ops_evidence_auth_read on storage.objects;
create policy ops_evidence_auth_read on storage.objects
  for select to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

drop policy if exists ops_evidence_admin_update on storage.objects;
create policy ops_evidence_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations())
  with check (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

drop policy if exists ops_evidence_admin_delete on storage.objects;
create policy ops_evidence_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

drop policy if exists trek_lead_photos_insert on public.trek_lead_evidence_photos;
create policy trek_lead_photos_insert on public.trek_lead_evidence_photos
  for insert to authenticated
  with check (public.fn_can_manage_trek_operations());

drop policy if exists trek_lead_photos_admin_delete on public.trek_lead_evidence_photos;
drop function if exists public.fn_ops_evidence_plan_id(text);

commit;
