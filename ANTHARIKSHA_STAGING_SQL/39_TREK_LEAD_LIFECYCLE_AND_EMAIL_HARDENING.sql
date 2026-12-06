-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 39_TREK_LEAD_LIFECYCLE_AND_EMAIL_HARDENING.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 01–38 (trek_lead_profiles, trek_lead_assignments,
--                  email_events, audit_log, treks = 28 preserved)
-- PURPOSE        :
--   1. Ensures `public.email_events.status` distinguishes queued, sent,
--      delivered, bounced, failed, and pending_provider_config cleanly.
--   2. Adds server-side `revoke_expired_trek_lead_assignments(p_now)` to
--      automatically deactivate expired lead profiles/assignments & record audit.
-- DATA SAFETY    : Zero edits/deletes against `public.treks` (28) or bookings.
-- ============================================================================

begin;

do $$
declare
  v_treks integer;
begin
  if to_regclass('public.trek_lead_profiles') is null or to_regclass('public.email_events') is null then
    raise exception 'PREFLIGHT_ABORT: Step 33/35 tables missing.';
  end if;
  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'PREFLIGHT_ABORT: Expected >= 28 treks, found %.', v_treks;
  end if;
end $$;

-- ── 1. ENSURE CLEAR EMAIL DELIVERY STATUS LIFECYCLE STATES ──────────────────
do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.email_events'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~* 'status\s+in'
  loop
    execute format('alter table public.email_events drop constraint %I', v_con);
  end loop;

  if not exists (select 1 from pg_constraint where conname = 'email_events_status_v2_chk' and conrelid = 'public.email_events'::regclass) then
    alter table public.email_events add constraint email_events_status_v2_chk
      check (status in ('queued', 'sent', 'delivered', 'bounced', 'failed', 'pending_provider_config', 'skipped_invalid'));
  end if;
end $$;

-- ── 2. BACKEND EMAIL TRIGGER HELPERS & ASSIGNMENT OUTBOX AUTOMATION ─────────
create or replace function public._mask_email_safe(p_email text)
returns text
language sql
immutable
as $$
  select case
    when p_email is null or position('@' in p_email) = 0 then '***'
    else left(split_part(p_email, '@', 1), 2) || '***@' || split_part(p_email, '@', 2)
  end;
$$;
revoke all on function public._mask_email_safe(text) from public, anon, authenticated;
grant execute on function public._mask_email_safe(text) to service_role;

create or replace function public.trg_lead_assignment_backend_notify()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_lead record;
  v_dep record;
  v_trek_name text;
  v_ev text;
  v_subject text;
  v_idem text;
begin
  select id, user_id, lead_name, lead_email into v_lead
  from public.trek_lead_profiles where id = new.lead_id;
  if v_lead.user_id is null or v_lead.lead_email is null then
    return new;
  end if;

  select d.departure_date, d.trek_id, t.name into v_dep
  from public.trek_departures d
  left join public.treks t on t.id = d.trek_id
  where d.id = new.departure_id;
  v_trek_name := coalesce(v_dep.name, v_dep.trek_id, 'Assigned Trek');

  if tg_op = 'INSERT' and new.is_active = true then
    v_ev := 'lead_departure_assigned';
    v_subject := format('[Assigned] Trek Lead Duty: %s (%s)', v_trek_name, coalesce(v_dep.departure_date::text, ''));
  elsif tg_op = 'UPDATE' and old.is_active = true and new.is_active = false then
    v_ev := 'lead_assignment_cancelled';
    v_subject := format('[Assignment Cancelled] %s (%s) — Anthariksha Ops', v_trek_name, coalesce(v_dep.departure_date::text, ''));
  elsif tg_op = 'UPDATE' and new.is_active = true and (
    old.role_type is distinct from new.role_type or
    old.bus_id is distinct from new.bus_id or
    old.assigned_pickup_ids is distinct from new.assigned_pickup_ids or
    old.can_modify_other_pickups is distinct from new.can_modify_other_pickups or
    old.access_expires_at is distinct from new.access_expires_at
  ) then
    v_ev := 'lead_assignment_modified';
    v_subject := format('[Updated] Trek Lead Duty: %s (%s)', v_trek_name, coalesce(v_dep.departure_date::text, ''));
  else
    return new;
  end if;

  v_idem := format('dbtrg:%s:%s:%s:%s', v_ev, new.lead_id, new.departure_id, to_char(now(), 'YYYYMMDDHH24MI'));
  insert into public.email_events (
    idempotency_key, event_type, recipient_masked, user_id, template_key, subject, status
  )
  values (
    v_idem, v_ev, public._mask_email_safe(v_lead.lead_email), v_lead.user_id, v_ev, v_subject, 'queued'
  )
  on conflict (idempotency_key) do nothing;

  return new;
end;
$$;
revoke all on function public.trg_lead_assignment_backend_notify() from public;

drop trigger if exists anth_lead_assignment_notify_trg on public.trek_lead_assignments;
create trigger anth_lead_assignment_notify_trg
after insert or update on public.trek_lead_assignments
for each row execute function public.trg_lead_assignment_backend_notify();

create or replace function public.trg_lead_profile_revocation_backend_notify()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_idem text;
begin
  if old.is_active = true and new.is_active = false then
    update public.trek_lead_assignments
      set is_active = false, updated_at = now()
    where lead_id = new.id and is_active = true;

    v_idem := format('dbtrg:lead_access_revoked:%s:%s', new.id, to_char(now(), 'YYYYMMDDHH24MI'));
    insert into public.email_events (
      idempotency_key, event_type, recipient_masked, user_id, template_key, subject, status
    )
    values (
      v_idem, 'lead_access_revoked', public._mask_email_safe(new.lead_email), new.user_id,
      'lead_access_revoked', 'Trek Lead Portal Access Revoked / Expired — Anthariksha Trekkers', 'queued'
    )
    on conflict (idempotency_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.trg_lead_profile_revocation_backend_notify() from public;

drop trigger if exists anth_lead_profile_revocation_trg on public.trek_lead_profiles;
create trigger anth_lead_profile_revocation_trg
after update of is_active on public.trek_lead_profiles
for each row execute function public.trg_lead_profile_revocation_backend_notify();

create or replace function public.trg_departure_change_backend_notify()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row record;
  v_trek_name text;
begin
  if old.departure_date is not distinct from new.departure_date
     and old.reporting_time is not distinct from new.reporting_time
     and old.emergency_contact is not distinct from new.emergency_contact
     and old.status is not distinct from new.status then
    return new;
  end if;

  select name into v_trek_name from public.treks where id = new.trek_id;
  for v_row in
    select lp.id as lead_id, lp.user_id, lp.lead_email
    from public.trek_lead_assignments la
    join public.trek_lead_profiles lp on lp.id = la.lead_id
    where la.departure_id = new.id and la.is_active = true and lp.is_active = true
  loop
    insert into public.email_events (
      idempotency_key, event_type, recipient_masked, user_id, template_key, subject, status
    )
    values (
      format('dbtrg:lead_departure_changed:%s:%s:%s', v_row.lead_id, new.id, to_char(now(), 'YYYYMMDDHH24MI')),
      'lead_departure_changed',
      public._mask_email_safe(v_row.lead_email),
      v_row.user_id,
      'lead_departure_changed',
      format('[Departure Update] %s (%s) — Anthariksha Ops', coalesce(v_trek_name, new.trek_id), coalesce(new.departure_date::text, '')),
      'queued'
    )
    on conflict (idempotency_key) do nothing;
  end loop;
  return new;
end;
$$;
revoke all on function public.trg_departure_change_backend_notify() from public;

drop trigger if exists anth_departure_change_notify_trg on public.trek_departures;
create trigger anth_departure_change_notify_trg
after update on public.trek_departures
for each row execute function public.trg_departure_change_backend_notify();

-- ── 3. EXPIRED TREK LEAD ACCESS CLEANUP & AUDIT FUNCTION ────────────────────
create or replace function public.revoke_expired_trek_lead_assignments(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_prof_count integer := 0;
  v_assign_count integer := 0;
begin
  update public.trek_lead_profiles
    set is_active = false, updated_at = p_now
  where is_active = true
    and access_expires_at is not null
    and access_expires_at <= p_now;
  get diagnostics v_prof_count = row_count;

  update public.trek_lead_assignments
    set is_active = false, updated_at = p_now
  where is_active = true
    and access_expires_at is not null
    and access_expires_at <= p_now;
  get diagnostics v_assign_count = row_count;

  if v_prof_count > 0 or v_assign_count > 0 then
    insert into public.audit_log (action, entity, result, meta)
    values (
      'ops.expired_trek_lead_revoked',
      'trek_lead_assignments',
      'success',
      jsonb_build_object('profiles_revoked', v_prof_count, 'assignments_revoked', v_assign_count, 'executed_at', p_now)
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'profiles_revoked', v_prof_count,
    'assignments_revoked', v_assign_count
  );
end;
$$;
revoke all on function public.revoke_expired_trek_lead_assignments(timestamptz) from public, anon, authenticated;
grant execute on function public.revoke_expired_trek_lead_assignments(timestamptz) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('anth-revoke-expired-trek-leads');
    exception when others then null;
    end;
    perform cron.schedule(
      'anth-revoke-expired-trek-leads',
      '*/15 * * * *',
      'select public.revoke_expired_trek_lead_assignments(now());'
    );
  end if;
exception when others then
  raise notice 'STEP39_PG_CRON_NOTICE: pg_cron cleanup skipped (%).', sqlerrm;
end $$;

commit;
