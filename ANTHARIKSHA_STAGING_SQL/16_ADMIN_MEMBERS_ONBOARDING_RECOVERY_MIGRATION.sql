-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 15 committed
-- DESIGN         : docs/enterprise/57_ADMIN_IAM_INSPECTION_AND_DESIGN.md (B3–B9, B11)
-- PURPOSE        :
--   1. audit_log gains result / auth_session_id / request_id; internal _audit().
--   2. Invitations (expiring, single-use, bound to email + user) and the
--      onboarding completion RPC (password set → activate → MFA next).
--   3. One-time primary super admin bootstrap, executable ONLY by the database
--      owner from the SQL editor (never by API roles or the service role).
--   4. Audited member management RPCs (role, permission, suspend, reactivate,
--      remove, revoke sessions), each requiring permission + AAL2 + a step-up
--      session bound to the current sign-in. Primary admin protected.
--   5. Security settings update (super admin) and step-up duration wiring.
--   6. MFA recovery codes (salted bcrypt hashes; consumed only via the Edge
--      Function with the service role) and a durable rate-limit table.
--   7. Auth triggers on auth.* (Supabase may refuse them for the SQL editor role):
--        REQUIRED  trg_admin_password_changed — proves an invited account set a
--                  NEW password (forced password setup) and revokes admin
--                  sessions on password change. If it cannot be installed the
--                  step still commits, prints STEP16_REQUIRED_CONTROL_MISSING and
--                  ends with STEP16_MIGRATION_COMMITTED_WITH_REQUIRED_GAP;
--                  onboarding then FAILS CLOSED until the owner explicitly
--                  accepts the documented fallback (README step 16 gate).
--        OPTIONAL  trg_admin_mfa_factor_changed, trg_admin_identity_linked —
--                  audit trail + defence in depth; missing ones are reported as
--                  STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING.
--      Trigger bodies never block Supabase Auth: an internal error is raised as
--      a WARNING (the password event is then absent, so onboarding fails closed).
--   8. Invitation resend: expiry, status, send_count and last_sent_at change
--      only after the email was actually sent (admin_bind_invitation).
-- DATA SAFETY    : Additive. No rows deleted. treks untouched.
-- ROLLBACK       : Manual block at end of file.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regclass('public.admin_sessions') is null then
    raise exception 'ABORTED (step 16, zero changes): run 15_ADMIN_IAM_CORE_MIGRATION.sql first.';
  end if;
  if to_regprocedure('extensions.crypt(text,text)') is null
     or to_regprocedure('extensions.gen_salt(text,integer)') is null
     or to_regprocedure('extensions.gen_random_bytes(integer)') is null then
    raise exception 'ABORTED (step 16, zero changes): pgcrypto functions not found in schema "extensions".';
  end if;
end $$;

-- ── 1. AUDIT COLUMNS + INTERNAL WRITER ───────────────────────────────────────
alter table public.audit_log
  add column if not exists result text not null default 'success',
  add column if not exists auth_session_id uuid,
  add column if not exists request_id text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'audit_log_result_chk') then
    alter table public.audit_log add constraint audit_log_result_chk check (result in ('success', 'failure', 'denied'));
  end if;
end $$;

create index if not exists audit_log_action_created_idx on public.audit_log (action, created_at desc);
create index if not exists audit_log_entity_idx on public.audit_log (entity, entity_id);

create or replace function public._audit(
  p_action text, p_entity text, p_entity_id text, p_result text default 'success',
  p_meta jsonb default '{}'::jsonb, p_actor uuid default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_sid text := auth.jwt() ->> 'session_id';
begin
  insert into public.audit_log (actor, action, entity, entity_id, meta, result, auth_session_id)
  values (
    coalesce(p_actor, auth.uid()),
    left(p_action, 80),
    left(p_entity, 80),
    left(p_entity_id, 200),
    coalesce(p_meta, '{}'::jsonb),
    case when p_result in ('success', 'failure', 'denied') then p_result else 'success' end,
    case when v_sid ~ '^[0-9a-fA-F-]{36}$' then v_sid::uuid end
  );
end;
$$;

revoke all on function public._audit(text, text, text, text, jsonb, uuid) from public, anon, authenticated;

-- ── 2. STEP-UP + TARGET HELPERS ──────────────────────────────────────────────
create or replace function public._require_admin_step_up()
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if auth.uid() is null or not public.admin_session_valid() then
    raise exception 'An active, MFA-verified admin session is required.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.privileged_sessions ps
    where ps.user_id = auth.uid()
      and ps.revoked_at is null
      and ps.expires_at > now()
      and ps.auth_session_id is not null
      and ps.auth_session_id::text = (auth.jwt() ->> 'session_id')
  ) then
    raise exception 'Privileged step-up verification is required for this action.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public._require_admin_step_up() from public, anon, authenticated;

-- Common rules for acting on another member. Returns the target assignment.
create or replace function public._assert_member_target(p_target uuid, p_permission text)
returns public.admin_role_assignments
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.admin_role_assignments%rowtype;
  v_caller_role text := public._admin_member_role();
  v_caller_primary boolean;
begin
  -- No audit row here: RAISE rolls back the whole call, so a 'denied' row
  -- written before it would never persist. Denials appear in the API / Edge
  -- Function logs (and the caller sees the 42501 error).
  if v_uid is null or not public.has_admin_permission(split_part(p_permission, '.', 1), split_part(p_permission, '.', 2)) then
    raise exception 'Permission denied: % is required.', p_permission using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  if p_target is null or p_target = v_uid then
    raise exception 'Administrators cannot manage their own account here.' using errcode = '42501';
  end if;

  select * into v_row from public.admin_role_assignments where user_id = p_target;
  if not found then
    raise exception 'That user is not an administrator.' using errcode = 'P0002';
  end if;
  if v_row.is_primary then
    raise exception 'The primary super administrator is protected.' using errcode = '42501';
  end if;

  select exists (select 1 from public.admin_role_assignments where user_id = v_uid and is_primary and is_active)
    into v_caller_primary;
  if v_row.role_key = 'super_admin' and not v_caller_primary then
    raise exception 'Only the primary super administrator can manage another super administrator.' using errcode = '42501';
  end if;
  -- Non-super managers may only manage editors and viewers.
  if v_caller_role <> 'super_admin' and v_row.role_key not in ('editor', 'viewer') then
    raise exception 'Only a super administrator can manage % members.', v_row.role_key using errcode = '42501';
  end if;
  return v_row;
end;
$$;

revoke all on function public._assert_member_target(uuid, text) from public, anon, authenticated;

create or replace function public._revoke_all_admin_sessions(p_user uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_count integer := 0;
begin
  update public.admin_sessions set revoked_at = now(), revoked_reason = left(p_reason, 200)
  where user_id = p_user and revoked_at is null;
  get diagnostics v_count = row_count;
  update public.privileged_sessions set revoked_at = now()
  where user_id = p_user and revoked_at is null;
  return v_count;
end;
$$;

revoke all on function public._revoke_all_admin_sessions(uuid, text) from public, anon, authenticated;

-- ── 3. INVITATIONS ───────────────────────────────────────────────────────────
create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  invited_role text not null check (invited_role in (
    'admin', 'editor', 'viewer', 'root_infra_admin', 'security_admin', 'content_admin',
    'booking_admin', 'finance_admin', 'support_admin', 'read_only_auditor')),
  note text check (note is null or char_length(note) <= 300),
  invited_by uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete cascade,
  existing_account boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null,
  send_count integer not null default 0,
  last_sent_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists admin_invitations_one_pending_uidx
  on public.admin_invitations (email) where status = 'pending';
create index if not exists admin_invitations_target_idx on public.admin_invitations (target_user_id, status);

alter table public.admin_invitations enable row level security;
revoke all on table public.admin_invitations from public, anon, authenticated;
grant select on table public.admin_invitations to authenticated;
grant all on table public.admin_invitations to postgres, service_role;

drop policy if exists admin_invitations_read on public.admin_invitations;
create policy admin_invitations_read on public.admin_invitations
  for select to authenticated
  using ((select public.has_admin_permission('members', 'view')) or target_user_id = (select auth.uid()));

create or replace function public.admin_prepare_invitation(p_email text, p_role text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_caller_role text := public._admin_member_role();
  v_user auth.users%rowtype;
  v_hours integer;
  v_id uuid;
  v_exp timestamptz;
begin
  if v_uid is null or not public.has_admin_permission('members', 'invite') then
    raise exception 'Permission denied: members.invite is required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  if p_role is null or p_role = 'super_admin' then
    raise exception 'Super administrators cannot be invited. Invite as admin, then the primary super admin may promote.' using errcode = '22023';
  end if;
  if v_caller_role <> 'super_admin' and p_role not in ('editor', 'viewer') then
    raise exception 'Only a super administrator can invite % members.', p_role using errcode = '42501';
  end if;
  if exists (select 1 from public.admin_invitations where email = v_email and status = 'pending') then
    raise exception 'A pending invitation already exists for this email. Resend or revoke it instead.' using errcode = '23505';
  end if;

  select * into v_user from auth.users where lower(email) = v_email limit 1;
  if found and exists (
    select 1 from public.admin_role_assignments
    where user_id = v_user.id and is_active and onboarding_status = 'active'
  ) then
    raise exception 'This account is already an active administrator.' using errcode = '23505';
  end if;

  select invitation_expiry_hours into v_hours from public.admin_security_settings where id = 1;
  v_exp := now() + make_interval(hours => coalesce(v_hours, 72));

  insert into public.admin_invitations (email, invited_role, note, invited_by, existing_account, expires_at)
  values (v_email, p_role, nullif(left(btrim(coalesce(p_note, '')), 300), ''), v_uid, v_user.id is not null, v_exp)
  returning id into v_id;

  perform public._audit('admin_invitation_created', 'admin_invitations', v_id::text, 'success',
                        jsonb_build_object('role', p_role, 'existing_account', v_user.id is not null));

  return jsonb_build_object('ok', true, 'invitation_id', v_id, 'email', v_email, 'role', p_role,
                            'existing_account', v_user.id is not null, 'existing_user_id', v_user.id,
                            'existing_email_confirmed', v_user.email_confirmed_at is not null, 'expires_at', v_exp);
end;
$$;

-- Service role only (Edge Function), called ONLY after Supabase Auth accepted the
-- email. Records the actual delivery: first send, or a resend (p_is_resend),
-- which is the only place expiry / status / send_count / last_sent_at change.
drop function if exists public.admin_bind_invitation(uuid, uuid);
create or replace function public.admin_bind_invitation(
  p_invitation_id uuid, p_user_id uuid, p_is_resend boolean default false, p_requested_by uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_inv public.admin_invitations%rowtype;
  v_email text;
  v_existing public.admin_role_assignments%rowtype;
  v_hours integer;
  v_exp timestamptz;
begin
  select * into v_inv from public.admin_invitations where id = p_invitation_id for update;
  if not found then
    raise exception 'Invitation not found.' using errcode = 'P0002';
  end if;
  if coalesce(p_is_resend, false) then
    if v_inv.status not in ('pending', 'expired') then
      raise exception 'Only pending or expired invitations can be resent.' using errcode = '22023';
    end if;
    if v_inv.status = 'expired' and exists (
         select 1 from public.admin_invitations o
         where o.email = v_inv.email and o.status = 'pending' and o.id <> v_inv.id) then
      raise exception 'Another pending invitation exists for this email.' using errcode = '23505';
    end if;
  elsif v_inv.status <> 'pending' or v_inv.expires_at <= now() or v_inv.send_count > 0 then
    raise exception 'Invitation is not a new pending invitation (use resend).' using errcode = '22023';
  end if;
  select lower(email) into v_email from auth.users where id = p_user_id;
  if v_email is null or v_email <> v_inv.email then
    raise exception 'Invitation email does not match the Auth user.' using errcode = '42501';
  end if;
  if v_inv.target_user_id is not null and v_inv.target_user_id <> p_user_id then
    raise exception 'Invitation is already bound to a different user.' using errcode = '42501';
  end if;

  select * into v_existing from public.admin_role_assignments where user_id = p_user_id for update;
  if found and v_existing.is_active and v_existing.onboarding_status = 'active' then
    raise exception 'User is already an active administrator.' using errcode = '23505';
  end if;
  if found and (v_existing.is_primary or v_existing.role_key = 'super_admin') then
    raise exception 'Refusing to overwrite a super administrator assignment.' using errcode = '42501';
  end if;

  insert into public.admin_role_assignments (user_id, role_key, is_active, require_mfa, assigned_by, onboarding_status, invited_at, notes)
  values (p_user_id, v_inv.invited_role, false, true, v_inv.invited_by, 'invited', now(), v_inv.note)
  on conflict (user_id) do update
    set role_key = excluded.role_key, is_active = false, require_mfa = true,
        assigned_by = excluded.assigned_by, onboarding_status = 'invited', invited_at = now();

  -- A resend gives the link a fresh lifetime; a first send keeps the expiry set
  -- at creation. Either way the counters reflect a delivered email.
  if coalesce(p_is_resend, false) then
    select invitation_expiry_hours into v_hours from public.admin_security_settings where id = 1;
    v_exp := now() + make_interval(hours => coalesce(v_hours, 72));
  else
    v_exp := v_inv.expires_at;
  end if;
  update public.admin_invitations
  set target_user_id = p_user_id, status = 'pending', expires_at = v_exp,
      send_count = send_count + 1, last_sent_at = now()
  where id = p_invitation_id;

  perform public._audit(case when coalesce(p_is_resend, false) then 'admin_invitation_resent' else 'admin_invitation_sent' end,
                        'admin_invitations', p_invitation_id::text, 'success',
                        jsonb_build_object('target_user_id', p_user_id, 'role', v_inv.invited_role,
                                           'send_count', v_inv.send_count + 1, 'expires_at', v_exp),
                        coalesce(p_requested_by, v_inv.invited_by));
  return jsonb_build_object('ok', true, 'send_count', v_inv.send_count + 1, 'expires_at', v_exp);
end;
$$;

-- Authorises a resend. Changes NOTHING: the new expiry and counters are written
-- by admin_bind_invitation(..., p_is_resend => true) only after delivery, so a
-- failed email never extends or invalidates an invitation. Server-side throttle
-- (in addition to the Edge Function's durable limits): 60 s between sends and
-- at most 10 sends per invitation.
create or replace function public.admin_refresh_invitation(p_invitation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_inv public.admin_invitations%rowtype;
begin
  if auth.uid() is null or not public.has_admin_permission('members', 'invite') then
    raise exception 'Permission denied: members.invite is required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  select * into v_inv from public.admin_invitations where id = p_invitation_id;
  if not found or v_inv.status not in ('pending', 'expired') then
    raise exception 'Only pending or expired invitations can be resent.' using errcode = '22023';
  end if;
  if public._admin_member_role() <> 'super_admin' and v_inv.invited_role not in ('editor', 'viewer') then
    raise exception 'Only a super administrator can resend this invitation.' using errcode = '42501';
  end if;
  if v_inv.target_user_id is null or v_inv.send_count = 0 then
    raise exception 'This invitation was never delivered. Revoke it and invite again.' using errcode = '22023';
  end if;
  if v_inv.status = 'expired' and exists (
       select 1 from public.admin_invitations o
       where o.email = v_inv.email and o.status = 'pending' and o.id <> v_inv.id) then
    raise exception 'Another pending invitation exists for this email.' using errcode = '23505';
  end if;
  if v_inv.last_sent_at is not null and v_inv.last_sent_at > now() - interval '60 seconds' then
    raise exception 'This invitation was just sent. Wait a minute before resending.' using errcode = '22023';
  end if;
  if v_inv.send_count >= 10 then
    raise exception 'This invitation was sent 10 times. Revoke it and invite again.' using errcode = '22023';
  end if;
  return jsonb_build_object('ok', true, 'invitation_id', v_inv.id, 'email', v_inv.email,
                            'existing_account', v_inv.existing_account, 'target_user_id', v_inv.target_user_id,
                            'send_count', v_inv.send_count, 'last_sent_at', v_inv.last_sent_at,
                            'current_expires_at', v_inv.expires_at);
end;
$$;

create or replace function public.admin_revoke_invitation(p_invitation_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_inv public.admin_invitations%rowtype;
begin
  if auth.uid() is null or not public.has_admin_permission('members', 'invite') then
    raise exception 'Permission denied: members.invite is required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  select * into v_inv from public.admin_invitations where id = p_invitation_id for update;
  if not found or v_inv.status <> 'pending' then
    raise exception 'Only pending invitations can be revoked.' using errcode = '22023';
  end if;
  update public.admin_invitations set status = 'revoked' where id = p_invitation_id;
  if v_inv.target_user_id is not null then
    delete from public.admin_role_assignments
    where user_id = v_inv.target_user_id and onboarding_status = 'invited' and not is_active and not is_primary;
  end if;
  perform public._audit('admin_invitation_revoked', 'admin_invitations', p_invitation_id::text, 'success',
                        jsonb_build_object('reason', left(p_reason, 500)));
  return jsonb_build_object('ok', true);
end;
$$;

-- ── 4. PASSWORD EVENTS (written by the auth.users trigger, section 9) ────────
create table if not exists public.admin_password_events (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  changed_at timestamptz not null default now()
);
create index if not exists admin_password_events_user_idx on public.admin_password_events (user_id, changed_at desc);
alter table public.admin_password_events enable row level security;
revoke all on table public.admin_password_events from public, anon, authenticated;
grant all on table public.admin_password_events to postgres, service_role;

-- Recovery code hashes (functions in section 9). Never client-readable.
create table if not exists public.admin_mfa_recovery_codes (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists admin_mfa_recovery_codes_user_idx on public.admin_mfa_recovery_codes (user_id) where used_at is null and revoked_at is null;
alter table public.admin_mfa_recovery_codes enable row level security;
revoke all on table public.admin_mfa_recovery_codes from public, anon, authenticated;
grant all on table public.admin_mfa_recovery_codes to postgres, service_role;

-- Explicit, SQL-only owner decision (like session_registry_enforced): accept
-- "a password is set" as proof when the REQUIRED password trigger cannot be
-- installed. Default false = onboarding fails closed without the trigger.
alter table public.admin_security_settings
  add column if not exists allow_onboarding_without_password_event boolean not null default false;

-- True only for the exact trigger we install: name + table + function + timing
-- (AFTER, ROW) + event + enabled — not merely a trigger with the same name.
create or replace function public._iam_trigger_installed(
  p_tgname text, p_table text, p_function text, p_event_bit integer, p_update_column text default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rel regclass := to_regclass(p_table);
  v_fn regprocedure := to_regprocedure(p_function);
  v_attnum int2;
begin
  if v_rel is null or v_fn is null then
    return false;
  end if;
  if p_update_column is not null then
    select attnum into v_attnum from pg_attribute
    where attrelid = v_rel and attname = p_update_column and not attisdropped;
    if v_attnum is null then
      return false;
    end if;
  end if;
  return exists (
    select 1 from pg_trigger t
    where t.tgname = p_tgname
      and t.tgrelid = v_rel
      and t.tgfoid = v_fn
      and not t.tgisinternal
      and t.tgenabled in ('O', 'A')                  -- fires for normal sessions
      and (t.tgtype & 1) = 1                         -- FOR EACH ROW
      and (t.tgtype & 2) = 0 and (t.tgtype & 64) = 0 -- AFTER (not BEFORE / INSTEAD OF)
      and (t.tgtype & p_event_bit) = p_event_bit     -- INSERT 4 / DELETE 8 / UPDATE 16
      and (v_attnum is null
           or array_length(t.tgattr::int2[], 1) is null
           or v_attnum = any (t.tgattr::int2[]))
  );
end;
$$;

revoke all on function public._iam_trigger_installed(text, text, text, integer, text) from public, anon, authenticated;

-- Status of the three auth.* triggers (required vs optional). Admins with
-- security.view (and the database owner) can read it; others get NULL.
create or replace function public.admin_auth_trigger_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if auth.uid() is not null and not public.has_admin_permission('security', 'view') then
    return null;
  end if;
  return jsonb_build_object(
    'password_trigger', jsonb_build_object('required', true,
      'installed', public._iam_trigger_installed('trg_admin_password_changed', 'auth.users',
                     'public.fn_auth_password_changed()', 16, 'encrypted_password')),
    'mfa_factor_trigger', jsonb_build_object('required', false,
      'installed', public._iam_trigger_installed('trg_admin_mfa_factor_changed', 'auth.mfa_factors',
                     'public.fn_auth_mfa_factor_changed()', 4 | 8 | 16)),
    'identity_trigger', jsonb_build_object('required', false,
      'installed', public._iam_trigger_installed('trg_admin_identity_linked', 'auth.identities',
                     'public.fn_auth_identity_linked()', 4)),
    'onboarding_fallback_allowed', coalesce((select allow_onboarding_without_password_event
                                             from public.admin_security_settings where id = 1), false)
  );
end;
$$;

-- Invited user completes onboarding after setting a password.
create or replace function public.complete_admin_onboarding()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.admin_invitations%rowtype;
  v_user auth.users%rowtype;
  v_trigger_installed boolean;
  v_pw_ok boolean;
begin
  if v_uid is null then
    raise exception 'Sign in with your invitation link first.' using errcode = '42501';
  end if;

  select * into v_inv from public.admin_invitations
  where target_user_id = v_uid and status = 'pending'
  order by created_at desc limit 1
  for update;
  if not found then
    raise exception 'No pending administrator invitation for this account.' using errcode = 'P0002';
  end if;

  if v_inv.expires_at <= now() then
    update public.admin_invitations set status = 'expired' where id = v_inv.id;
    perform public._audit('admin_invitation_expired', 'admin_invitations', v_inv.id::text, 'failure', '{}'::jsonb);
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  select * into v_user from auth.users where id = v_uid;
  if v_user.email_confirmed_at is null or lower(v_user.email) <> v_inv.email then
    raise exception 'Email ownership has not been verified for this invitation.' using errcode = '42501';
  end if;
  if coalesce(v_user.encrypted_password, '') = '' then
    return jsonb_build_object('ok', false, 'reason', 'password_required');
  end if;

  -- Forced password setup: a NEW password must have been set after the
  -- invitation was created. Proof comes from the REQUIRED auth.users trigger,
  -- verified by table + function + timing + event (not just the name).
  v_trigger_installed := public._iam_trigger_installed('trg_admin_password_changed', 'auth.users',
                           'public.fn_auth_password_changed()', 16, 'encrypted_password');
  if v_trigger_installed then
    select exists (select 1 from public.admin_password_events
                   where user_id = v_uid and changed_at >= v_inv.created_at) into v_pw_ok;
    if not v_pw_ok then
      return jsonb_build_object('ok', false, 'reason', 'password_required');
    end if;
  elsif not coalesce((select allow_onboarding_without_password_event
                      from public.admin_security_settings where id = 1), false) then
    -- Fail closed: without the trigger a pre-existing password would pass.
    perform public._audit('admin_onboarding_blocked', 'admin_role_assignments', v_uid::text, 'failure',
                          jsonb_build_object('reason', 'password_trigger_missing', 'invitation_id', v_inv.id));
    return jsonb_build_object('ok', false, 'reason', 'password_verification_unavailable');
  end if;

  perform set_config('anth.iam_onboarding', v_uid::text, true);
  update public.admin_role_assignments
  set is_active = true, onboarding_status = 'active', activated_at = now()
  where user_id = v_uid and onboarding_status = 'invited';
  update public.profiles set role = 'admin', account_status = 'active' where id = v_uid;
  update public.admin_invitations set status = 'accepted', accepted_at = now() where id = v_inv.id;
  perform set_config('anth.iam_onboarding', '', true);

  perform public._audit('admin_onboarding_completed', 'admin_role_assignments', v_uid::text, 'success',
                        jsonb_build_object('invitation_id', v_inv.id, 'role', v_inv.invited_role,
                                           'password_proof', case when v_trigger_installed then 'password_event' else 'fallback_password_set' end));
  return jsonb_build_object('ok', true, 'role', v_inv.invited_role);
end;
$$;

-- ── 5. ONE-TIME PRIMARY SUPER ADMIN BOOTSTRAP (database owner only) ──────────
create table if not exists public.admin_bootstrap_state (
  id integer primary key default 1 check (id = 1),
  primary_user_id uuid not null references auth.users(id) on delete restrict,
  bootstrapped_at timestamptz not null default now(),
  bootstrapped_by text not null
);
alter table public.admin_bootstrap_state enable row level security;
revoke all on table public.admin_bootstrap_state from public, anon, authenticated, service_role;

-- Mandatory password change. A primary account whose password was never changed
-- after the password trigger was installed (for example one created in
-- Auth → Users → "Add user" with a temporary password) is bootstrapped as
-- 'password_change_required'. _admin_member_role() and every permission check
-- require 'active', so that account has NO admin access until Supabase Auth
-- records a new password; fn_auth_password_changed() (section 12) then sets it
-- to 'active'. Nothing in the client can skip this.
alter table public.admin_role_assignments
  drop constraint if exists admin_role_assignments_onboarding_chk;
alter table public.admin_role_assignments
  add constraint admin_role_assignments_onboarding_chk
  check (onboarding_status in ('invited', 'active', 'password_change_required'));

create or replace function public.bootstrap_primary_super_admin(p_email text, p_username text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_username text := nullif(lower(btrim(coalesce(p_username, ''))), '');
  v_count integer;
  v_user auth.users%rowtype;
  v_status text;
begin
  -- Only an interactive database-owner session (SQL editor): no JWT, owner role.
  if auth.uid() is not null or session_user not in ('postgres', 'supabase_admin') then
    raise exception 'Bootstrap must be run by the database owner from the SQL editor.' using errcode = '42501';
  end if;
  if exists (select 1 from public.admin_bootstrap_state)
     or exists (select 1 from public.admin_role_assignments where is_primary) then
    raise exception 'Bootstrap already completed: a primary super administrator exists.' using errcode = '23505';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Provide the administrator email address.' using errcode = '22023';
  end if;
  if v_username is not null and v_username !~ '^[a-z0-9][a-z0-9._-]{2,31}$' then
    raise exception 'Username must be 3–32 characters: lowercase letters, digits, dot, underscore, hyphen.' using errcode = '22023';
  end if;

  select count(*) into v_count from auth.users where lower(email) = v_email;
  if v_count <> 1 then
    raise exception 'Expected exactly one Auth user with that email, found %. Invite the account from Auth → Users first.', v_count using errcode = 'P0002';
  end if;
  select * into v_user from auth.users where lower(email) = v_email;
  if v_user.email_confirmed_at is null then
    raise exception 'The account has not confirmed ownership of its email yet (open the invitation link first).' using errcode = '42501';
  end if;
  if coalesce(v_user.encrypted_password, '') = '' then
    raise exception 'The account has no password yet. Complete password setup from the invitation link first.' using errcode = '42501';
  end if;
  if v_user.banned_until is not null and v_user.banned_until > now() then
    raise exception 'The account is banned.' using errcode = '42501';
  end if;

  -- A password set through the invitation link / reset flow leaves a password
  -- event (trigger, section 12). Without one, the password is treated as
  -- temporary and must be changed before any admin access.
  if not public._iam_trigger_installed('trg_admin_password_changed', 'auth.users',
                                       'public.fn_auth_password_changed()', 16, 'encrypted_password') then
    if not coalesce((select allow_onboarding_without_password_event
                     from public.admin_security_settings where id = 1), false) then
      raise exception 'The password-change trigger on auth.users is not installed, so a temporary password could never be confirmed as changed. Re-run step 16 (section 12) as the database owner first.'
        using errcode = '55000';
    end if;
    v_status := 'active';
  elsif exists (select 1 from public.admin_password_events where user_id = v_user.id) then
    v_status := 'active';
  else
    v_status := 'password_change_required';
  end if;

  insert into public.profiles (id, email) values (v_user.id, v_user.email) on conflict (id) do nothing;
  update public.profiles
  set role = 'admin', account_status = 'active', username = coalesce(v_username, username)
  where id = v_user.id;

  insert into public.admin_role_assignments (user_id, role_key, is_active, require_mfa, is_primary, onboarding_status, activated_at, notes)
  values (v_user.id, 'super_admin', true, true, true, v_status, now(), 'Primary super administrator (bootstrap)')
  on conflict (user_id) do update
    set role_key = 'super_admin', is_active = true, require_mfa = true, is_primary = true,
        onboarding_status = v_status, activated_at = now(), notes = excluded.notes;

  insert into public.admin_bootstrap_state (id, primary_user_id, bootstrapped_by)
  values (1, v_user.id, session_user);

  perform public._audit('primary_super_admin_bootstrapped', 'admin_role_assignments', v_user.id::text, 'success',
                        jsonb_build_object('db_role', session_user, 'username_set', v_username is not null,
                                           'password_change_required', v_status = 'password_change_required'), null);

  return jsonb_build_object('ok', true, 'primary_user_id', v_user.id, 'mfa_required', true,
                            'password_change_required', v_status = 'password_change_required');
end;
$$;

revoke all on function public.bootstrap_primary_super_admin(text, text) from public, anon, authenticated, service_role;

-- ── 6. MEMBER MANAGEMENT ─────────────────────────────────────────────────────
create or replace function public.admin_set_member_role(p_user uuid, p_role text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
  v_caller_role text := public._admin_member_role();
begin
  v_row := public._assert_member_target(p_user, 'members.manage_roles');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  if p_role not in ('super_admin', 'admin', 'editor', 'viewer', 'root_infra_admin', 'security_admin',
                    'content_admin', 'booking_admin', 'finance_admin', 'support_admin', 'read_only_auditor') then
    raise exception 'Unknown role.' using errcode = '22023';
  end if;
  if v_caller_role <> 'super_admin' and p_role not in ('editor', 'viewer') then
    raise exception 'Only a super administrator can assign the % role.', p_role using errcode = '42501';
  end if;
  -- super_admin promotion is additionally enforced by trg_admin_assignments_guard (primary only).
  update public.admin_role_assignments set role_key = p_role, assigned_by = auth.uid() where user_id = p_user;
  update public.privileged_sessions set revoked_at = now() where user_id = p_user and revoked_at is null;
  perform public._audit('admin_role_changed', 'admin_role_assignments', p_user::text, 'success',
                        jsonb_build_object('old_role', v_row.role_key, 'new_role', p_role, 'reason', left(p_reason, 500)));
  return jsonb_build_object('ok', true, 'old_role', v_row.role_key, 'new_role', p_role);
end;
$$;

create or replace function public.admin_set_member_permission(
  p_user uuid, p_permission_key text, p_effect text, p_expires_at timestamptz default null, p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
  v_perm public.admin_permissions%rowtype;
  v_caller_role text := public._admin_member_role();
begin
  v_row := public._assert_member_target(p_user, 'members.manage_roles');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  select * into v_perm from public.admin_permissions where permission_key = p_permission_key;
  if not found then
    raise exception 'Unknown permission.' using errcode = '22023';
  end if;
  if p_effect not in ('grant', 'deny', 'clear') then
    raise exception 'Effect must be grant, deny or clear.' using errcode = '22023';
  end if;
  if p_effect = 'grant' and v_perm.super_admin_grant_only and v_caller_role <> 'super_admin' then
    raise exception 'Only a super administrator can grant %.', p_permission_key using errcode = '42501';
  end if;
  if p_effect = 'grant' and v_caller_role <> 'super_admin'
     and not (p_permission_key = any(public._admin_effective_permissions(auth.uid()))) then
    raise exception 'You cannot grant a permission you do not hold.' using errcode = '42501';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'Expiry must be in the future.' using errcode = '22023';
  end if;

  if p_effect = 'clear' then
    delete from public.admin_member_permissions where user_id = p_user and permission_key = p_permission_key;
  else
    insert into public.admin_member_permissions (user_id, permission_key, effect, granted_by, reason, expires_at)
    values (p_user, p_permission_key, p_effect, auth.uid(), left(p_reason, 500), p_expires_at)
    on conflict (user_id, permission_key) do update
      set effect = excluded.effect, granted_by = excluded.granted_by, reason = excluded.reason,
          expires_at = excluded.expires_at, created_at = now();
  end if;

  perform public._audit('admin_permission_changed', 'admin_member_permissions', p_user::text, 'success',
                        jsonb_build_object('permission', p_permission_key, 'effect', p_effect,
                                           'expires_at', p_expires_at, 'reason', left(p_reason, 500)));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_suspend_member(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
  v_revoked integer;
begin
  v_row := public._assert_member_target(p_user, 'members.suspend');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  update public.admin_role_assignments set is_active = false where user_id = p_user;
  update public.profiles set account_status = 'suspended' where id = p_user;
  v_revoked := public._revoke_all_admin_sessions(p_user, 'member_suspended');
  perform public._audit('admin_member_suspended', 'admin_role_assignments', p_user::text, 'success',
                        jsonb_build_object('reason', left(p_reason, 500), 'sessions_revoked', v_revoked));
  return jsonb_build_object('ok', true, 'sessions_revoked', v_revoked);
end;
$$;

create or replace function public.admin_reactivate_member(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
begin
  v_row := public._assert_member_target(p_user, 'members.suspend');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  if v_row.onboarding_status <> 'active' then
    raise exception 'This member has not completed onboarding.' using errcode = '22023';
  end if;
  update public.admin_role_assignments set is_active = true where user_id = p_user;
  update public.profiles set account_status = 'active' where id = p_user;
  perform public._audit('admin_member_reactivated', 'admin_role_assignments', p_user::text, 'success',
                        jsonb_build_object('reason', left(p_reason, 500)));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_remove_member(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
  v_revoked integer;
begin
  v_row := public._assert_member_target(p_user, 'members.manage_roles');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  v_revoked := public._revoke_all_admin_sessions(p_user, 'member_removed');
  delete from public.admin_member_permissions where user_id = p_user;
  delete from public.admin_role_assignments where user_id = p_user;
  update public.profiles set role = 'user' where id = p_user;
  update public.admin_invitations set status = 'revoked' where target_user_id = p_user and status = 'pending';
  perform public._audit('admin_member_removed', 'admin_role_assignments', p_user::text, 'success',
                        jsonb_build_object('old_role', v_row.role_key, 'reason', left(p_reason, 500), 'sessions_revoked', v_revoked));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_revoke_member_sessions(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
  v_revoked integer;
  v_perm text := case when public.has_admin_permission('security', 'manage') then 'security.manage' else 'members.suspend' end;
begin
  v_row := public._assert_member_target(p_user, v_perm);
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  v_revoked := public._revoke_all_admin_sessions(p_user, 'revoked_by_admin');
  perform public._audit('admin_sessions_revoked', 'admin_sessions', p_user::text, 'success',
                        jsonb_build_object('reason', left(p_reason, 500), 'sessions_revoked', v_revoked));
  return jsonb_build_object('ok', true, 'sessions_revoked', v_revoked);
end;
$$;

-- Authorizes an assisted MFA reset (the Edge Function then deletes the factors
-- with the service role). Requires security.manage + AAL2 + step-up.
create or replace function public.admin_authorize_mfa_reset(p_user uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_role_assignments;
  v_revoked integer;
begin
  v_row := public._assert_member_target(p_user, 'security.manage');
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Describe how the member''s identity was verified (at least 10 characters).' using errcode = '22023';
  end if;
  v_revoked := public._revoke_all_admin_sessions(p_user, 'mfa_reset');
  update public.admin_mfa_recovery_codes set revoked_at = now() where user_id = p_user and used_at is null and revoked_at is null;
  perform public._audit('mfa_reset_authorized', 'auth.mfa_factors', p_user::text, 'success',
                        jsonb_build_object('reason', left(p_reason, 500), 'sessions_revoked', v_revoked));
  return jsonb_build_object('ok', true);
end;
$$;

-- ── 7. LISTS & DASHBOARD DATA ────────────────────────────────────────────────
create or replace function public.admin_list_members()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when not public.has_admin_permission('members', 'view') then null else coalesce(jsonb_agg(m order by m.is_primary desc, m.role_key, m.email), '[]'::jsonb) end
  from (
    select ara.user_id, p.email, p.full_name, p.username, ara.role_key, ara.is_active, ara.is_primary,
           ara.onboarding_status, ara.require_mfa, p.account_status, ara.invited_at, ara.activated_at,
           u.last_sign_in_at, u.email_confirmed_at is not null as email_confirmed,
           exists (select 1 from auth.mfa_factors f where f.user_id = ara.user_id and f.status = 'verified') as mfa_enrolled,
           (select count(*) from public.admin_sessions s where s.user_id = ara.user_id and s.revoked_at is null
              and s.last_seen_at > now() - make_interval(mins => (select idle_timeout_minutes from public.admin_security_settings where id = 1))) as active_sessions,
           coalesce((select jsonb_agg(jsonb_build_object('permission', mp.permission_key, 'effect', mp.effect, 'expires_at', mp.expires_at))
                     from public.admin_member_permissions mp where mp.user_id = ara.user_id), '[]'::jsonb) as overrides
    from public.admin_role_assignments ara
    left join public.profiles p on p.id = ara.user_id
    left join auth.users u on u.id = ara.user_id
  ) m;
$$;

create or replace function public.get_iam_overview()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when not (public.has_admin_permission('members', 'view') or public.has_admin_permission('security', 'view')) then null
  else jsonb_build_object(
    'total_members', (select count(*) from public.admin_role_assignments),
    'active_members', (select count(*) from public.admin_role_assignments ara join public.profiles p on p.id = ara.user_id
                       where ara.is_active and ara.onboarding_status = 'active' and p.account_status = 'active'),
    'suspended_members', (select count(*) from public.admin_role_assignments ara join public.profiles p on p.id = ara.user_id
                          where p.account_status = 'suspended' or (not ara.is_active and ara.onboarding_status = 'active')),
    'mfa_enrolled_members', (select count(*) from public.admin_role_assignments ara
                             where exists (select 1 from auth.mfa_factors f where f.user_id = ara.user_id and f.status = 'verified')),
    'pending_invitations', (select count(*) from public.admin_invitations where status = 'pending' and expires_at > now()),
    'active_sessions', (select count(*) from public.admin_sessions s, public.admin_security_settings cfg
                        where cfg.id = 1 and s.revoked_at is null
                          and s.last_seen_at > now() - make_interval(mins => cfg.idle_timeout_minutes)
                          and s.created_at > now() - make_interval(hours => cfg.max_session_hours)),
    'security_events_24h', (select count(*) from public.audit_log where created_at > now() - interval '24 hours'
                            and (result <> 'success' or action like 'admin_%' or action like 'mfa_%'
                                 or action like 'privileged_%' or action in ('password_changed', 'identity_linked'))),
    'recovery_codes_remaining', (select count(*) from public.admin_mfa_recovery_codes where user_id = auth.uid() and used_at is null and revoked_at is null)
  ) end;
$$;

create or replace function public.get_auth_audit_events(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rows jsonb;
begin
  if not public.has_admin_permission('security', 'view') then
    raise exception 'Permission denied: security.view is required.' using errcode = '42501';
  end if;
  begin
    execute $q$
      select coalesce(jsonb_agg(e order by e.created_at desc), '[]'::jsonb) from (
        select a.created_at,
               a.payload ->> 'action' as action,
               a.payload ->> 'actor_id' as actor_id,
               a.payload ->> 'actor_username' as actor_email,
               a.ip_address
        from auth.audit_log_entries a
        order by a.created_at desc
        limit least(greatest($1, 1), 200)
      ) e
    $q$ into v_rows using p_limit;
  exception when others then
    return jsonb_build_object('available', false, 'events', '[]'::jsonb);
  end;
  return jsonb_build_object('available', true, 'events', v_rows);
end;
$$;

-- ── 8. SECURITY SETTINGS + STEP-UP DURATION ──────────────────────────────────
create or replace function public.admin_update_security_settings(
  p_idle_timeout_minutes integer, p_max_session_hours integer, p_invitation_expiry_hours integer,
  p_step_up_minutes integer, p_heartbeat_seconds integer, p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_old public.admin_security_settings%rowtype;
begin
  if public._admin_member_role() is distinct from 'super_admin' or not public.has_admin_permission('security', 'manage') then
    raise exception 'Only a super administrator can change security policies.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  select * into v_old from public.admin_security_settings where id = 1 for update;
  update public.admin_security_settings
  set idle_timeout_minutes = p_idle_timeout_minutes,
      max_session_hours = p_max_session_hours,
      invitation_expiry_hours = p_invitation_expiry_hours,
      step_up_minutes = p_step_up_minutes,
      heartbeat_seconds = p_heartbeat_seconds,
      updated_at = now(),
      updated_by = auth.uid()
  where id = 1;
  perform public._audit('security_settings_changed', 'admin_security_settings', '1', 'success',
    jsonb_build_object('reason', left(p_reason, 500),
      'old', jsonb_build_object('idle', v_old.idle_timeout_minutes, 'max_h', v_old.max_session_hours,
                                'invite_h', v_old.invitation_expiry_hours, 'step_up', v_old.step_up_minutes, 'heartbeat', v_old.heartbeat_seconds),
      'new', jsonb_build_object('idle', p_idle_timeout_minutes, 'max_h', p_max_session_hours,
                                'invite_h', p_invitation_expiry_hours, 'step_up', p_step_up_minutes, 'heartbeat', p_heartbeat_seconds)));
  return jsonb_build_object('ok', true);
end;
$$;

-- Step-up duration now follows admin_security_settings (was fixed at 15 minutes).
create or replace function public.open_privileged_session(p_scope text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_aal text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  v_sid_text text := auth.jwt() ->> 'session_id';
  v_scope text := btrim(coalesce(p_scope, 'root_ops'));
  v_minutes integer;
  v_exp timestamptz;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Unauthorized: sign in required.' using errcode = '42501';
  end if;
  if v_scope !~ '^[a-z0-9_:.-]{1,80}$' then
    raise exception 'Invalid privileged scope.' using errcode = '22023';
  end if;
  -- Viewers / auditors may step up ONLY to manage their own recovery codes. Every
  -- other step-up action also checks a permission they do not hold, and the
  -- legacy Edge step-up actions are limited to super_admin / root_infra_admin.
  if public._admin_member_role() is null
     or (public._admin_member_role() in ('viewer', 'read_only_auditor') and v_scope <> 'mfa_recovery_codes') then
    raise exception 'Permission denied: your administrator role cannot open privileged sessions.' using errcode = '42501';
  end if;
  if v_sid_text is null or v_sid_text !~ '^[0-9a-fA-F-]{36}$' then
    raise exception 'Unauthorized: the access token carries no auth session id. Sign in again.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to open a privileged session.' using errcode = '42501';
  end if;
  if not public.admin_session_valid() then
    raise exception 'An active admin session is required to open a privileged session (it may have expired).' using errcode = '42501';
  end if;

  select step_up_minutes into v_minutes from public.admin_security_settings where id = 1;
  v_exp := now() + make_interval(mins => coalesce(v_minutes, 15));

  insert into public.privileged_sessions (user_id, aal_level, operation_scope, expires_at, auth_session_id)
  values (v_uid, v_aal, v_scope, v_exp, v_sid_text::uuid)
  returning id into v_id;

  perform public._audit('privileged_step_up', 'privileged_sessions', v_id::text, 'success',
                        jsonb_build_object('scope', v_scope, 'aal', v_aal));

  return jsonb_build_object('ok', true, 'session_id', v_id, 'aal', v_aal, 'scope', v_scope, 'expires_at', v_exp);
end;
$$;

-- ── 9. MFA RECOVERY CODES (table created in section 4) ───────────────────────
-- Returns 10 new codes ONCE (shown to the user, never stored in clear).
-- Requires: active administrator, AAL2, a valid registered admin session and a
-- step-up (privileged) session bound to this sign-in.
create or replace function public.generate_admin_recovery_codes()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codes text[] := '{}';
  v_bytes bytea;
  v_code text;
  i integer;
  j integer;
begin
  if v_uid is null or public._admin_member_role() is null then
    raise exception 'Only active administrators can generate recovery codes.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' or not public.admin_mfa_satisfied() then
    raise exception 'Verify your authenticator code (aal2) before generating recovery codes.' using errcode = '42501';
  end if;
  if not public.admin_session_valid() then
    raise exception 'An active admin session is required (it may have expired). Sign in again.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();   -- re-checks the session + bound step-up

  update public.admin_mfa_recovery_codes set revoked_at = now()
  where user_id = v_uid and used_at is null and revoked_at is null;

  for i in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for j in 0..9 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, j) % 32) + 1, 1);
    end loop;
    v_codes := v_codes || (substr(v_code, 1, 5) || '-' || substr(v_code, 6, 5));
    insert into public.admin_mfa_recovery_codes (user_id, code_hash)
    values (v_uid, extensions.crypt(v_code, extensions.gen_salt('bf', 10)));
  end loop;

  perform public._audit('mfa_recovery_codes_generated', 'admin_mfa_recovery_codes', v_uid::text, 'success',
                        jsonb_build_object('count', 10));
  return jsonb_build_object('ok', true, 'codes', to_jsonb(v_codes));
end;
$$;

-- Self-only status for the mandatory first-sign-in "save your recovery codes"
-- step. Returns counts for the caller only (never codes or hashes); null for
-- anyone who is not an active administrator. Read-only, no audit row.
create or replace function public.get_my_recovery_code_status()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when auth.uid() is null or public._admin_member_role() is null then null
  else jsonb_build_object(
    'remaining', (select count(*) from public.admin_mfa_recovery_codes c
                  where c.user_id = auth.uid() and c.used_at is null and c.revoked_at is null),
    'ever_generated', exists (select 1 from public.admin_mfa_recovery_codes c where c.user_id = auth.uid())
  ) end;
$$;

-- Service role only (Edge Function use_recovery_code). Never returns or logs the code.
create or replace function public.consume_admin_recovery_code(p_user_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_rec record;
begin
  if char_length(v_norm) <> 10 then
    perform public._audit('mfa_recovery_code_used', 'admin_mfa_recovery_codes', p_user_id::text, 'failure',
                          jsonb_build_object('reason', 'malformed'), p_user_id);
    return false;
  end if;
  for v_rec in
    select id, code_hash from public.admin_mfa_recovery_codes
    where user_id = p_user_id and used_at is null and revoked_at is null
    for update
  loop
    if extensions.crypt(v_norm, v_rec.code_hash) = v_rec.code_hash then
      update public.admin_mfa_recovery_codes set used_at = now() where id = v_rec.id;
      perform public._audit('mfa_recovery_code_used', 'admin_mfa_recovery_codes', p_user_id::text, 'success', '{}'::jsonb, p_user_id);
      return true;
    end if;
  end loop;
  perform public._audit('mfa_recovery_code_used', 'admin_mfa_recovery_codes', p_user_id::text, 'failure',
                        jsonb_build_object('reason', 'no_match'), p_user_id);
  return false;
end;
$$;

-- ── 10. DURABLE RATE LIMITS (service role) ───────────────────────────────────
create table if not exists public.admin_rate_limits (
  bucket text primary key check (char_length(bucket) <= 200),
  window_start timestamptz not null default now(),
  hits integer not null default 0
);
alter table public.admin_rate_limits enable row level security;
revoke all on table public.admin_rate_limits from public, anon, authenticated;
grant all on table public.admin_rate_limits to postgres, service_role;

create or replace function public.consume_rate_limit(p_bucket text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.admin_rate_limits%rowtype;
begin
  insert into public.admin_rate_limits (bucket, window_start, hits)
  values (left(p_bucket, 200), now(), 0)
  on conflict (bucket) do nothing;
  select * into v_row from public.admin_rate_limits where bucket = left(p_bucket, 200) for update;
  if v_row.window_start <= now() - make_interval(secs => p_window_seconds) then
    update public.admin_rate_limits set window_start = now(), hits = 1 where bucket = v_row.bucket;
    return true;
  end if;
  if v_row.hits >= p_max then
    return false;
  end if;
  update public.admin_rate_limits set hits = hits + 1 where bucket = v_row.bucket;
  return true;
end;
$$;

-- ── 11. GRANTS FOR RPCs ──────────────────────────────────────────────────────
do $$
declare
  v_sig text;
begin
  foreach v_sig in array array[
    'public.admin_prepare_invitation(text,text,text)',
    'public.admin_refresh_invitation(uuid)',
    'public.admin_revoke_invitation(uuid,text)',
    'public.complete_admin_onboarding()',
    'public.admin_set_member_role(uuid,text,text)',
    'public.admin_set_member_permission(uuid,text,text,timestamptz,text)',
    'public.admin_suspend_member(uuid,text)',
    'public.admin_reactivate_member(uuid,text)',
    'public.admin_remove_member(uuid,text)',
    'public.admin_revoke_member_sessions(uuid,text)',
    'public.admin_authorize_mfa_reset(uuid,text)',
    'public.admin_list_members()',
    'public.get_iam_overview()',
    'public.get_auth_audit_events(integer)',
    'public.admin_update_security_settings(integer,integer,integer,integer,integer,text)',
    'public.open_privileged_session(text)',
    'public.generate_admin_recovery_codes()',
    'public.get_my_recovery_code_status()',
    'public.admin_auth_trigger_status()'
  ] loop
    execute format('revoke all on function %s from public, anon', v_sig);
    execute format('grant execute on function %s to authenticated', v_sig);
  end loop;

  foreach v_sig in array array[
    'public.admin_bind_invitation(uuid,uuid,boolean,uuid)',
    'public.consume_admin_recovery_code(uuid,text)',
    'public.consume_rate_limit(text,integer,integer)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', v_sig);
    execute format('grant execute on function %s to service_role', v_sig);
  end loop;
end $$;

-- ── 12. AUTH TRIGGERS (non-fatal if not permitted) ───────────────────────────
create or replace function public.fn_auth_password_changed()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_revoked integer;
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    begin
      insert into public.admin_password_events (user_id) values (new.id);
      if exists (select 1 from public.admin_role_assignments where user_id = new.id) then
        v_revoked := public._revoke_all_admin_sessions(new.id, 'password_changed');
        perform public._audit('password_changed', 'auth.users', new.id::text, 'success',
                              jsonb_build_object('admin_sessions_revoked', v_revoked), new.id);
        -- Mandatory change of a temporary password (bootstrap, section 5) is now
        -- satisfied. Runs in the Auth server's context (no JWT), which the
        -- assignment guard treats as owner maintenance.
        if coalesce(new.encrypted_password, '') <> '' then
          update public.admin_role_assignments
          set onboarding_status = 'active', activated_at = now()
          where user_id = new.id and onboarding_status = 'password_change_required';
          if found then
            perform public._audit('mandatory_password_change_completed', 'admin_role_assignments', new.id::text,
                                  'success', '{}'::jsonb, new.id);
          end if;
        end if;
      end if;
    exception when others then
      -- Never block a Supabase Auth password change. Without the event row,
      -- onboarding stays blocked (fails closed).
      raise warning 'fn_auth_password_changed: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

create or replace function public.fn_auth_mfa_factor_changed()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid;
begin
  begin
    if tg_op = 'DELETE' then
      v_user := old.user_id;
    else
      v_user := new.user_id;
    end if;
    if exists (select 1 from public.admin_role_assignments where user_id = v_user) then
      if tg_op = 'DELETE' then
        update public.privileged_sessions set revoked_at = now() where user_id = v_user and revoked_at is null;
        perform public._audit('mfa_factor_removed', 'auth.mfa_factors', v_user::text, 'success',
                              jsonb_build_object('factor_type', old.factor_type, 'was_verified', old.status::text = 'verified'), auth.uid());
      elsif new.status::text = 'verified' and (tg_op = 'INSERT' or old.status::text <> 'verified') then
        perform public._audit('mfa_factor_enrolled', 'auth.mfa_factors', v_user::text, 'success',
                              jsonb_build_object('factor_type', new.factor_type), v_user);
      end if;
    end if;
  exception when others then
    raise warning 'fn_auth_mfa_factor_changed: %', sqlerrm;   -- never block Supabase Auth
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.fn_auth_identity_linked()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  begin
    if exists (select 1 from auth.identities i where i.user_id = new.user_id and i.id <> new.id) then
      perform public._audit('identity_linked', 'auth.identities', new.user_id::text, 'success',
                            jsonb_build_object('provider', new.provider), new.user_id);
    end if;
  exception when others then
    raise warning 'fn_auth_identity_linked: %', sqlerrm;      -- never block Supabase Auth
  end;
  return new;
end;
$$;

revoke all on function public.fn_auth_password_changed() from public, anon, authenticated;
revoke all on function public.fn_auth_mfa_factor_changed() from public, anon, authenticated;
revoke all on function public.fn_auth_identity_linked() from public, anon, authenticated;

do $$
begin
  execute 'drop trigger if exists trg_admin_password_changed on auth.users';
  execute 'create trigger trg_admin_password_changed after update of encrypted_password on auth.users
           for each row execute function public.fn_auth_password_changed()';
  raise notice 'STEP16_AUTH_TRIGGER_APPLIED (REQUIRED): trg_admin_password_changed';
exception when others then
  raise warning 'STEP16_REQUIRED_CONTROL_MISSING: trg_admin_password_changed not created (%). Onboarding of invited admins is BLOCKED (fails closed) and password changes do not revoke admin sessions. Follow README step 16 gate before continuing.', sqlerrm;
end $$;

do $$
begin
  execute 'drop trigger if exists trg_admin_mfa_factor_changed on auth.mfa_factors';
  execute 'create trigger trg_admin_mfa_factor_changed after insert or update or delete on auth.mfa_factors
           for each row execute function public.fn_auth_mfa_factor_changed()';
  raise notice 'STEP16_AUTH_TRIGGER_APPLIED (optional): trg_admin_mfa_factor_changed';
exception when others then
  raise notice 'STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING: trg_admin_mfa_factor_changed not created (%). MFA enrol/remove audit rows and step-up revocation on factor removal are unavailable; the Edge MFA-reset and recovery paths still revoke sessions.', sqlerrm;
end $$;

do $$
begin
  execute 'drop trigger if exists trg_admin_identity_linked on auth.identities';
  execute 'create trigger trg_admin_identity_linked after insert on auth.identities
           for each row execute function public.fn_auth_identity_linked()';
  raise notice 'STEP16_AUTH_TRIGGER_APPLIED (optional): trg_admin_identity_linked';
exception when others then
  raise notice 'STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING: trg_admin_identity_linked not created (%). Identity-link audit rows are unavailable.', sqlerrm;
end $$;

-- ── 13. POST-CONDITIONS ──────────────────────────────────────────────────────
do $$
begin
  if has_function_privilege('authenticated', 'public.bootstrap_primary_super_admin(text,text)', 'EXECUTE')
     or has_function_privilege('service_role', 'public.bootstrap_primary_super_admin(text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.bootstrap_primary_super_admin(text,text)', 'EXECUTE') then
    raise exception 'ABORTED (step 16): bootstrap must not be executable by API roles.';
  end if;
  if has_function_privilege('authenticated', 'public.consume_admin_recovery_code(uuid,text)', 'EXECUTE') then
    raise exception 'ABORTED (step 16): recovery-code consumption must be service-role only.';
  end if;
  if has_table_privilege('authenticated', 'public.admin_mfa_recovery_codes', 'SELECT') then
    raise exception 'ABORTED (step 16): recovery-code hashes must not be client-readable.';
  end if;
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 16): expected 28 treks.';
  end if;
  if to_regprocedure('public.admin_bind_invitation(uuid,uuid)') is not null then
    raise exception 'ABORTED (step 16): the old 2-argument admin_bind_invitation still exists.';
  end if;
  -- Final status (verified by catalog, not by the install blocks' own notices).
  if not public._iam_trigger_installed('trg_admin_password_changed', 'auth.users',
                                       'public.fn_auth_password_changed()', 16, 'encrypted_password') then
    raise warning 'STEP16_MIGRATION_COMMITTED_WITH_REQUIRED_GAP: everything committed EXCEPT the required password trigger. Invited-admin onboarding fails closed. STOP and follow README step 16 gate.';
  elsif not public._iam_trigger_installed('trg_admin_mfa_factor_changed', 'auth.mfa_factors',
                                          'public.fn_auth_mfa_factor_changed()', 4 | 8 | 16)
     or not public._iam_trigger_installed('trg_admin_identity_linked', 'auth.identities',
                                          'public.fn_auth_identity_linked()', 4) then
    raise notice 'STEP16_MIGRATION_COMMITTED_WITH_OPTIONAL_GAPS: all required controls installed; one or more optional audit triggers missing (see notices above).';
  else
    raise notice 'STEP16_MIGRATION_COMMITTED (all required and optional controls installed).';
  end if;
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only). Order across steps: 18 → 17 → 16 → 15.
--   Roll back step 17 FIRST (its policies call functions from 15/16).
--   begin;
--   drop trigger if exists trg_admin_password_changed on auth.users;
--   drop trigger if exists trg_admin_mfa_factor_changed on auth.mfa_factors;
--   drop trigger if exists trg_admin_identity_linked on auth.identities;
--   -- Restore the step 11 step-up function (re-run its definition from
--   -- 11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql) BEFORE dropping helpers it no longer needs.
--   drop function if exists
--     public.fn_auth_password_changed(), public.fn_auth_mfa_factor_changed(), public.fn_auth_identity_linked(),
--     public.consume_rate_limit(text, integer, integer),
--     public.consume_admin_recovery_code(uuid, text), public.generate_admin_recovery_codes(),
--     public.get_my_recovery_code_status(),
--     public.admin_update_security_settings(integer, integer, integer, integer, integer, text),
--     public.get_auth_audit_events(integer), public.get_iam_overview(), public.admin_list_members(),
--     public.admin_authorize_mfa_reset(uuid, text), public.admin_revoke_member_sessions(uuid, text),
--     public.admin_remove_member(uuid, text), public.admin_reactivate_member(uuid, text),
--     public.admin_suspend_member(uuid, text),
--     public.admin_set_member_permission(uuid, text, text, timestamptz, text),
--     public.admin_set_member_role(uuid, text, text),
--     public.bootstrap_primary_super_admin(text, text),
--     public.complete_admin_onboarding(), public.admin_auth_trigger_status(),
--     public._iam_trigger_installed(text, text, text, integer, text),
--     public.admin_revoke_invitation(uuid, text), public.admin_refresh_invitation(uuid),
--     public.admin_bind_invitation(uuid, uuid, boolean, uuid), public.admin_prepare_invitation(text, text, text),
--     public._revoke_all_admin_sessions(uuid, text), public._assert_member_target(uuid, text),
--     public._require_admin_step_up();
--   -- _audit(...) is also used by step 17 functions: drop it only after step 17 is rolled back.
--   drop function if exists public._audit(text, text, text, text, jsonb, uuid);
--   drop table if exists public.admin_rate_limits, public.admin_mfa_recovery_codes,
--     public.admin_password_events, public.admin_bootstrap_state, public.admin_invitations;
--   alter table public.admin_security_settings drop column if exists allow_onboarding_without_password_event;
--   -- Restore the step 15 onboarding constraint. Fails (safely) while a row still
--   -- has 'password_change_required': roll back step 18 first or finish the change.
--   alter table public.admin_role_assignments drop constraint if exists admin_role_assignments_onboarding_chk;
--   alter table public.admin_role_assignments add constraint admin_role_assignments_onboarding_chk
--     check (onboarding_status in ('invited', 'active'));
--   -- Keep audit_log.result / auth_session_id / request_id (dropping them deletes audit data).
--   -- Keep admin_role_assignments rows; invited (not yet active) rows can be removed by the owner if desired:
--   --   delete from public.admin_role_assignments where onboarding_status = 'invited' and not is_active and not is_primary;
--   commit;
-- ============================================================================
