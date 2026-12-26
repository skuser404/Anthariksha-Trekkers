-- =============================================================================
-- STEP 120 — State Tourism Itinerary Operational Approval Workflow
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON  : Production (nyeuhreixmpajemmhhwb) — DO NOT EXECUTE AUTOMATICALLY
-- DEPENDS ON    : Step 23 (public.itineraries, fn_can_publish_tourism_cms,
--                 admin_mfa_satisfied), Step 32 (fn_tourism_live_content_guard),
--                 public.audit_log.
-- VERIFY        : 120V_STATE_ITINERARY_APPROVAL_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/120R_STATE_ITINERARY_APPROVAL_ROLLBACK.sql
--
-- PURPOSE (keeps research fact-checking strictly separate from approval):
--   1. `public.itineraries.verification_status` tracks historical / official
--      research fact-checks ONLY — it MUST NOT be treated as operational
--      itinerary confirmation.
--   2. Adds `public.itineraries.itinerary_status` defaulting to 'tentative'
--      ('tentative' | 'under_review' | 'confirmed' | 'updated').
--      ALL existing rows remain 'tentative' (zero auto-approvals).
--   3. Adds AAL2 MFA-enforced RPC `public.admin_set_state_itinerary_status()`
--      requiring `fn_can_publish_tourism_cms()` (super_admin/content_admin or
--      cms.publish), setting `approved_by`/`approved_at` ONLY when status is
--      'confirmed', clearing them otherwise, and recording `public.audit_log`.
-- =============================================================================

begin;

-- 0. Staging identity & prerequisite gate (7-marker Production abort)
do $$
declare
  v_prod_cnt integer;
  v_treks integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 120, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;

  if pg_catalog.to_regclass('public.itineraries') is null
     or pg_catalog.to_regclass('public.audit_log') is null
     or pg_catalog.to_regclass('public.treks') is null then
    raise exception 'ABORTED (step 120, zero changes): required tables (itineraries, audit_log, treks) missing.';
  end if;

  if pg_catalog.to_regprocedure('public.fn_can_publish_tourism_cms()') is null
     or pg_catalog.to_regprocedure('public.admin_mfa_satisfied()') is null then
    raise exception 'ABORTED (step 120, zero changes): Step 23 auth functions (fn_can_publish_tourism_cms, admin_mfa_satisfied) missing.';
  end if;

  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'ABORTED (step 120, zero changes): unexpected public.treks count (%).', v_treks;
  end if;
end $$;

-- 1. Add operational itinerary_status column (all existing rows stay 'tentative')
alter table public.itineraries
  add column if not exists itinerary_status text not null default 'tentative';

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint where conname = 'itineraries_itinerary_status_chk'
  ) then
    alter table public.itineraries
      add constraint itineraries_itinerary_status_chk
      check (itinerary_status in ('tentative', 'under_review', 'confirmed', 'updated'));
  end if;
end $$;

create index if not exists itineraries_approval_status_idx
  on public.itineraries (state_code, itinerary_status, publication_status);

-- 2. MFA-guarded, publish-permission RPC (bypasses Step 32 direct-write guard as SECURITY DEFINER)
create or replace function public.admin_set_state_itinerary_status(
  p_id text,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_id text := btrim(coalesce(p_id, ''));
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_prev text;
  v_pub text;
begin
  if v_uid is null or not public.fn_can_publish_tourism_cms() then
    raise exception 'Permission denied: tourism publish permission (super_admin/content_admin or cms.publish) is required.'
      using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to update state itinerary approval status.'
      using errcode = '42501';
  end if;
  if v_id = '' then
    raise exception 'Itinerary id is required.' using errcode = '22023';
  end if;
  if v_status not in ('tentative', 'under_review', 'confirmed', 'updated') then
    raise exception 'Invalid itinerary status: %', v_status using errcode = '22023';
  end if;

  select itinerary_status, publication_status
    into v_prev, v_pub
    from public.itineraries
    where id = v_id
    for update;

  if not found then
    raise exception 'State itinerary % not found.', v_id using errcode = 'P0002';
  end if;

  update public.itineraries
  set itinerary_status = v_status,
      approved_by = case when v_status = 'confirmed' then v_uid else null end,
      approved_at = case when v_status = 'confirmed' then pg_catalog.now() else null end,
      updated_at = pg_catalog.now()
  where id = v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'state_itinerary_status_changed',
    'itineraries',
    v_id,
    pg_catalog.jsonb_build_object(
      'previous_status', v_prev,
      'new_status', v_status,
      'publication_status', v_pub,
      'reason', nullif(btrim(coalesce(p_reason, '')), '')
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'id', v_id,
    'itinerary_status', v_status,
    'publication_status', v_pub
  );
end;
$$;

revoke all on function public.admin_set_state_itinerary_status(text, text, text) from public, anon;
grant execute on function public.admin_set_state_itinerary_status(text, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
