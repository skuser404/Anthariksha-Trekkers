-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 15_ADMIN_IAM_CORE_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 11–14 committed and verified
-- DESIGN         : docs/enterprise/57_ADMIN_IAM_INSPECTION_AND_DESIGN.md (B2, B3, B6)
-- PURPOSE        :
--   1. Role tiers super_admin / admin / editor / viewer added; the 8 legacy
--      role keys keep working as permission templates.
--   2. Deny-by-default module.action permissions: catalogue, role templates,
--      per-member grant/deny overrides, has_admin_permission().
--   3. Server-enforced admin sessions: admin_sessions registry +
--      admin_security_settings (idle 30 min / max 8 h by default). Every admin
--      authorization check (is_admin, has_admin_role, has_admin_permission) now
--      requires a registered, unexpired, unrevoked session AND MFA satisfied —
--      closing the gap where an AAL1 (password-only) admin could read admin
--      data directly through the API.
--   4. Primary super admin protection + "only the primary may create a super
--      admin" + "nobody edits their own assignment" (guard trigger).
--   5. Fixes privilege escalation G1: drops ara_admin_manage (security_admin /
--      root_infra_admin could grant themselves super_admin) and revokes direct
--      client writes on admin_role_assignments. Changes go through audited RPCs
--      (step 16).
--
-- !! DEPLOYMENT ORDER !! After this commits, admin data access requires the new
-- frontend (it calls touch_admin_session()). Deploy the new staging build at the
-- same time. An old build is locked out (fail closed). Emergency switch (owner
-- only, SQL editor):
--   update public.admin_security_settings set session_registry_enforced = false where id = 1;
-- which keeps MFA enforcement but skips the registry check.
-- DATA SAFETY    : No rows deleted. Existing assignments keep their role and
--                  become onboarding_status = 'active'. treks untouched.
-- ROLLBACK       : Manual block at end of file.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.admin_mfa_satisfied()') is null
     or to_regclass('public.trek_group_pictures') is null
     or to_regprocedure('public.moderate_trek_review(uuid,text,text)') is null then
    raise exception 'ABORTED (step 15, zero changes): steps 11–13 must be applied first.';
  end if;
  -- Re-run safety: the column may already exist from a previous run. Checked
  -- with dynamic SQL so the first run (no column yet) does not fail to plan.
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'admin_role_assignments' and column_name = 'is_primary') then
    if (select count(*) from (select 1) s
        where (select count(*) from public.admin_role_assignments where (to_jsonb(admin_role_assignments) ->> 'is_primary')::boolean) > 1) > 0 then
      raise exception 'ABORTED (step 15): more than one primary administrator exists.';
    end if;
  end if;
end $$;

-- ── 1. ROLE TIERS, ASSIGNMENT COLUMNS, USERNAME ──────────────────────────────
alter table public.admin_role_assignments
  drop constraint if exists admin_role_assignments_role_key_check;
alter table public.admin_role_assignments
  add constraint admin_role_assignments_role_key_check check (role_key in (
    'super_admin', 'admin', 'editor', 'viewer',
    'root_infra_admin', 'security_admin', 'content_admin', 'booking_admin',
    'finance_admin', 'support_admin', 'read_only_auditor'
  ));

alter table public.admin_role_assignments
  add column if not exists is_primary boolean not null default false,
  add column if not exists onboarding_status text not null default 'active',
  add column if not exists invited_at timestamptz,
  add column if not exists activated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'admin_role_assignments_onboarding_chk') then
    alter table public.admin_role_assignments
      add constraint admin_role_assignments_onboarding_chk
      check (onboarding_status in ('invited', 'active'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_role_assignments_primary_chk') then
    alter table public.admin_role_assignments
      add constraint admin_role_assignments_primary_chk
      check (not is_primary or (role_key = 'super_admin' and require_mfa = true));
  end if;
end $$;

create unique index if not exists admin_role_assignments_one_primary_uidx
  on public.admin_role_assignments (is_primary) where is_primary;

alter table public.profiles add column if not exists username text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_username_format_chk') then
    alter table public.profiles
      add constraint profiles_username_format_chk
      check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,31}$');
  end if;
end $$;
create unique index if not exists profiles_username_uidx on public.profiles (lower(username)) where username is not null;

-- ── 2. PERMISSION CATALOGUE, ROLE TEMPLATES, MEMBER OVERRIDES ────────────────
create table if not exists public.admin_permissions (
  permission_key text primary key check (permission_key ~ '^[a-z_]+\.[a-z_]+$'),
  module text not null,
  action text not null,
  description text not null,
  super_admin_grant_only boolean not null default false
);

insert into public.admin_permissions (permission_key, module, action, description, super_admin_grant_only) values
  ('treks.view', 'treks', 'view', 'View treks, images, itineraries, pricing and batches', false),
  ('treks.create', 'treks', 'create', 'Create trek records', false),
  ('treks.edit', 'treks', 'edit', 'Edit trek content and media', false),
  ('treks.publish', 'treks', 'publish', 'Publish or unpublish treks', false),
  ('treks.delete', 'treks', 'delete', 'Delete trek records', false),
  ('bookings.view', 'bookings', 'view', 'View bookings and enquiries', false),
  ('bookings.update', 'bookings', 'update', 'Update booking logistics and status', false),
  ('bookings.approve', 'bookings', 'approve', 'Confirm bookings', false),
  ('bookings.export', 'bookings', 'export', 'Export booking data', false),
  ('reviews.view', 'reviews', 'view', 'View all reviews', false),
  ('reviews.moderate', 'reviews', 'moderate', 'Approve, reject, request changes, delete', false),
  ('reviews.publish', 'reviews', 'publish', 'Publish approved, consented reviews', false),
  ('reviews.unpublish', 'reviews', 'unpublish', 'Unpublish reviews', false),
  ('gallery.view', 'gallery', 'view', 'View gallery and group pictures', false),
  ('gallery.upload', 'gallery', 'upload', 'Upload and edit gallery / group pictures', false),
  ('gallery.approve', 'gallery', 'approve', 'Approve pictures and record participant consent', false),
  ('gallery.publish', 'gallery', 'publish', 'Publish or unpublish pictures', false),
  ('gallery.delete', 'gallery', 'delete', 'Delete pictures', false),
  ('cms.view', 'cms', 'view', 'View CMS pages and settings', false),
  ('cms.create', 'cms', 'create', 'Create CMS content', false),
  ('cms.edit', 'cms', 'edit', 'Edit CMS content', false),
  ('cms.publish', 'cms', 'publish', 'Publish, unpublish or delete CMS content', false),
  ('members.view', 'members', 'view', 'View administrators and invitations', false),
  ('members.invite', 'members', 'invite', 'Invite editors and viewers', true),
  ('members.suspend', 'members', 'suspend', 'Suspend / reactivate members and revoke their sessions', true),
  ('members.manage_roles', 'members', 'manage_roles', 'Change roles and permissions', true),
  ('analytics.view', 'analytics', 'view', 'View dashboards and metrics', false),
  ('analytics.export', 'analytics', 'export', 'Export analytics', false),
  ('security.view', 'security', 'view', 'View security events and sessions', false),
  ('security.manage', 'security', 'manage', 'Change security policies and incidents', true),
  ('audit.view', 'audit', 'view', 'View the audit log', false)
on conflict (permission_key) do nothing;

create table if not exists public.admin_role_permissions (
  role_key text not null,
  permission_key text not null references public.admin_permissions(permission_key) on delete cascade,
  primary key (role_key, permission_key)
);

insert into public.admin_role_permissions (role_key, permission_key)
select r.role_key, p.permission_key
from (values
  -- new tiers (super_admin is implicit-all and has no rows)
  ('admin', 'treks.view'), ('admin', 'treks.create'), ('admin', 'treks.edit'), ('admin', 'treks.publish'), ('admin', 'treks.delete'),
  ('admin', 'bookings.view'), ('admin', 'bookings.update'), ('admin', 'bookings.approve'),
  ('admin', 'reviews.view'), ('admin', 'reviews.moderate'), ('admin', 'reviews.publish'), ('admin', 'reviews.unpublish'),
  ('admin', 'gallery.view'), ('admin', 'gallery.upload'), ('admin', 'gallery.approve'), ('admin', 'gallery.publish'), ('admin', 'gallery.delete'),
  ('admin', 'cms.view'), ('admin', 'cms.create'), ('admin', 'cms.edit'), ('admin', 'cms.publish'),
  ('admin', 'analytics.view'), ('admin', 'members.view'), ('admin', 'security.view'),
  ('editor', 'treks.view'), ('editor', 'treks.create'), ('editor', 'treks.edit'),
  ('editor', 'cms.view'), ('editor', 'cms.create'), ('editor', 'cms.edit'),
  ('editor', 'gallery.view'), ('editor', 'gallery.upload'), ('editor', 'reviews.view'),
  -- legacy templates mirror the Stage 6 write policies exactly
  ('content_admin', 'treks.view'), ('content_admin', 'treks.create'), ('content_admin', 'treks.edit'), ('content_admin', 'treks.publish'), ('content_admin', 'treks.delete'),
  ('content_admin', 'cms.view'), ('content_admin', 'cms.create'), ('content_admin', 'cms.edit'), ('content_admin', 'cms.publish'),
  ('content_admin', 'gallery.view'), ('content_admin', 'gallery.upload'), ('content_admin', 'gallery.approve'), ('content_admin', 'gallery.publish'), ('content_admin', 'gallery.delete'),
  ('content_admin', 'reviews.view'), ('content_admin', 'reviews.moderate'), ('content_admin', 'reviews.publish'), ('content_admin', 'reviews.unpublish'),
  ('content_admin', 'analytics.view'),
  ('finance_admin', 'treks.view'), ('finance_admin', 'treks.edit'), ('finance_admin', 'treks.publish'),
  ('finance_admin', 'cms.view'), ('finance_admin', 'cms.edit'), ('finance_admin', 'cms.publish'),
  ('finance_admin', 'bookings.view'), ('finance_admin', 'bookings.update'), ('finance_admin', 'bookings.approve'), ('finance_admin', 'bookings.export'),
  ('finance_admin', 'analytics.view'), ('finance_admin', 'analytics.export'),
  ('booking_admin', 'bookings.view'), ('booking_admin', 'bookings.update'), ('booking_admin', 'bookings.approve'), ('booking_admin', 'analytics.view'),
  ('support_admin', 'bookings.view'), ('support_admin', 'bookings.update'), ('support_admin', 'bookings.approve'),
  ('security_admin', 'security.view'), ('security_admin', 'security.manage'), ('security_admin', 'audit.view'), ('security_admin', 'members.view'),
  ('root_infra_admin', 'security.view'), ('root_infra_admin', 'security.manage'), ('root_infra_admin', 'audit.view'), ('root_infra_admin', 'members.view'),
  ('root_infra_admin', 'cms.view'), ('root_infra_admin', 'cms.edit'), ('root_infra_admin', 'cms.publish'),
  ('read_only_auditor', 'treks.view'), ('read_only_auditor', 'bookings.view'), ('read_only_auditor', 'reviews.view'),
  ('read_only_auditor', 'gallery.view'), ('read_only_auditor', 'cms.view'), ('read_only_auditor', 'analytics.view'),
  ('read_only_auditor', 'security.view'), ('read_only_auditor', 'audit.view')
) as r(role_key, permission_key)
join public.admin_permissions p on p.permission_key = r.permission_key
on conflict do nothing;

create table if not exists public.admin_member_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_key text not null references public.admin_permissions(permission_key) on delete cascade,
  effect text not null check (effect in ('grant', 'deny')),
  granted_by uuid references auth.users(id) on delete set null,
  reason text check (reason is null or char_length(reason) <= 500),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, permission_key)
);

-- ── 3. SECURITY SETTINGS + SESSION REGISTRY ──────────────────────────────────
create table if not exists public.admin_security_settings (
  id integer primary key default 1 check (id = 1),
  idle_timeout_minutes integer not null default 30 check (idle_timeout_minutes between 5 and 240),
  max_session_hours integer not null default 8 check (max_session_hours between 1 and 24),
  invitation_expiry_hours integer not null default 72 check (invitation_expiry_hours between 1 and 168),
  step_up_minutes integer not null default 15 check (step_up_minutes between 5 and 60),
  heartbeat_seconds integer not null default 120 check (heartbeat_seconds between 30 and 600),
  session_registry_enforced boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.admin_security_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.admin_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  auth_session_id uuid not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  aal text not null default 'aal1',
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  revoked_at timestamptz,
  revoked_reason text check (revoked_reason is null or char_length(revoked_reason) <= 200),
  primary key (user_id, auth_session_id)
);
create index if not exists admin_sessions_active_idx on public.admin_sessions (user_id) where revoked_at is null;

-- ── 4. CORE AUTHORIZATION FUNCTIONS ──────────────────────────────────────────
-- Active, fully onboarded admin role of the caller (NULL otherwise). No session check.
create or replace function public._admin_member_role()
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select ara.role_key
  from public.profiles p
  join public.admin_role_assignments ara on ara.user_id = p.id
  where p.id = auth.uid()
    and p.role = 'admin'
    and coalesce(p.account_status, 'active') = 'active'
    and ara.is_active = true
    and ara.onboarding_status = 'active';
$$;

-- Registered, unrevoked, unexpired admin session for THIS auth session + MFA rule.
create or replace function public.admin_session_valid()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.admin_mfa_satisfied()
     and coalesce((
       select case
         when not cfg.session_registry_enforced then true
         else exists (
           select 1 from public.admin_sessions s
           where s.user_id = auth.uid()
             and s.auth_session_id::text = (auth.jwt() ->> 'session_id')
             and s.revoked_at is null
             and s.created_at > now() - make_interval(hours => cfg.max_session_hours)
             and s.last_seen_at > now() - make_interval(mins => cfg.idle_timeout_minutes)
         )
       end
       from public.admin_security_settings cfg where cfg.id = 1
     ), false);
$$;

-- Legacy role check, now session- and MFA-aware. editor / viewer never match the
-- "any admin" wildcard (p_roles NULL): they only get permission-scoped access.
create or replace function public.has_admin_role(p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select (
      r.role_key = 'super_admin'
      or (p_roles is null and r.role_key not in ('editor', 'viewer'))
      or r.role_key = any(p_roles)
    ) and public.admin_session_valid()
    from (select public._admin_member_role() as role_key) r
    where r.role_key is not null
  ), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select r.role_key not in ('read_only_auditor', 'editor', 'viewer') and public.admin_session_valid()
    from (select public._admin_member_role() as role_key) r
    where r.role_key is not null
  ), false);
$$;

-- Permission set of a member (template ∪ active grants − active denies). No session check.
create or replace function public._admin_effective_permissions(p_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  with member as (
    select ara.role_key
    from public.admin_role_assignments ara
    join public.profiles p on p.id = ara.user_id
    where ara.user_id = p_user_id
      and ara.is_active = true
      and ara.onboarding_status = 'active'
      and p.role = 'admin'
      and coalesce(p.account_status, 'active') = 'active'
  ),
  candidate as (
    select ap.permission_key from public.admin_permissions ap, member m where m.role_key = 'super_admin'
    union
    select rp.permission_key from public.admin_role_permissions rp join member m on m.role_key = rp.role_key
    union
    select mp.permission_key from public.admin_member_permissions mp, member m
    where mp.user_id = p_user_id and mp.effect = 'grant' and (mp.expires_at is null or mp.expires_at > now())
  )
  select coalesce(array_agg(c.permission_key order by c.permission_key), '{}'::text[])
  from candidate c
  where (select role_key from member) = 'super_admin'
     or not exists (
       select 1 from public.admin_member_permissions d
       where d.user_id = p_user_id and d.permission_key = c.permission_key
         and d.effect = 'deny' and (d.expires_at is null or d.expires_at > now())
     );
$$;

create or replace function public.has_admin_permission(p_module text, p_action text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null
     and public.admin_session_valid()
     and (p_module || '.' || p_action) = any(public._admin_effective_permissions(auth.uid()));
$$;

-- Caller's own access summary (works before the session is registered).
create or replace function public.get_my_admin_access()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'user_id', auth.uid(),
    'role_key', ara.role_key,
    'is_active', ara.is_active,
    'is_primary', coalesce(ara.is_primary, false),
    'require_mfa', coalesce(ara.require_mfa, true),
    'onboarding_status', ara.onboarding_status,
    'account_status', p.account_status,
    'profile_role', p.role,
    'username', p.username,
    'permissions', to_jsonb(public._admin_effective_permissions(auth.uid())),
    'mfa_satisfied', public.admin_mfa_satisfied(),
    'session_valid', public.admin_session_valid(),
    'settings', (select jsonb_build_object(
        'idle_timeout_minutes', cfg.idle_timeout_minutes,
        'max_session_hours', cfg.max_session_hours,
        'heartbeat_seconds', cfg.heartbeat_seconds,
        'step_up_minutes', cfg.step_up_minutes)
      from public.admin_security_settings cfg where cfg.id = 1)
  )
  from public.profiles p
  left join public.admin_role_assignments ara on ara.user_id = p.id
  where p.id = auth.uid();
$$;

-- Registers / refreshes the caller's admin session. Never raises after writing:
-- expiry is committed and reported as { ok: false, reason }.
create or replace function public.touch_admin_session(p_user_agent text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_sid_text text := auth.jwt() ->> 'session_id';
  v_sid uuid;
  v_aal text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  v_cfg public.admin_security_settings%rowtype;
  v_row public.admin_sessions%rowtype;
  v_auth_created timestamptz;
begin
  if v_uid is null then
    raise exception 'Unauthorized: sign in required.' using errcode = '42501';
  end if;
  if public._admin_member_role() is null then
    raise exception 'Not an active administrator.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required before starting an admin session.' using errcode = '42501';
  end if;
  if v_sid_text is null or v_sid_text !~ '^[0-9a-fA-F-]{36}$' then
    raise exception 'The access token carries no auth session id. Sign in again.' using errcode = '42501';
  end if;
  v_sid := v_sid_text::uuid;

  select * into v_cfg from public.admin_security_settings where id = 1;
  if not found then
    raise exception 'Admin security settings are missing.' using errcode = 'P0002';
  end if;

  select * into v_row from public.admin_sessions where user_id = v_uid and auth_session_id = v_sid for update;

  if found then
    if v_row.revoked_at is not null then
      return jsonb_build_object('ok', false, 'reason', coalesce(v_row.revoked_reason, 'revoked'));
    end if;
    if v_row.created_at <= now() - make_interval(hours => v_cfg.max_session_hours) then
      update public.admin_sessions set revoked_at = now(), revoked_reason = 'expired_max_lifetime'
      where user_id = v_uid and auth_session_id = v_sid;
      insert into public.audit_log (actor, action, entity, entity_id, meta)
      values (v_uid, 'admin_session_expired', 'admin_sessions', v_sid::text, jsonb_build_object('reason', 'max_lifetime'));
      return jsonb_build_object('ok', false, 'reason', 'expired_max_lifetime');
    end if;
    if v_row.last_seen_at <= now() - make_interval(mins => v_cfg.idle_timeout_minutes) then
      update public.admin_sessions set revoked_at = now(), revoked_reason = 'expired_idle'
      where user_id = v_uid and auth_session_id = v_sid;
      insert into public.audit_log (actor, action, entity, entity_id, meta)
      values (v_uid, 'admin_session_expired', 'admin_sessions', v_sid::text, jsonb_build_object('reason', 'idle'));
      return jsonb_build_object('ok', false, 'reason', 'expired_idle');
    end if;
    update public.admin_sessions set last_seen_at = now(), aal = v_aal
    where user_id = v_uid and auth_session_id = v_sid
    returning * into v_row;
  else
    -- Max lifetime counts from the real sign-in when auth.sessions is readable.
    begin
      execute 'select created_at from auth.sessions where id = $1' into v_auth_created using v_sid;
    exception when others then
      v_auth_created := null;
    end;
    insert into public.admin_sessions (user_id, auth_session_id, created_at, last_seen_at, aal, user_agent)
    values (v_uid, v_sid, least(coalesce(v_auth_created, now()), now()), now(), v_aal, left(p_user_agent, 300))
    returning * into v_row;
    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (v_uid, 'admin_session_started', 'admin_sessions', v_sid::text, jsonb_build_object('aal', v_aal));
  end if;

  if v_row.created_at <= now() - make_interval(hours => v_cfg.max_session_hours) then
    update public.admin_sessions set revoked_at = now(), revoked_reason = 'expired_max_lifetime'
    where user_id = v_uid and auth_session_id = v_sid;
    return jsonb_build_object('ok', false, 'reason', 'expired_max_lifetime');
  end if;

  return jsonb_build_object(
    'ok', true,
    'session_started_at', v_row.created_at,
    'expires_at', v_row.created_at + make_interval(hours => v_cfg.max_session_hours),
    'idle_expires_at', now() + make_interval(mins => v_cfg.idle_timeout_minutes),
    'idle_timeout_minutes', v_cfg.idle_timeout_minutes,
    'max_session_hours', v_cfg.max_session_hours,
    'heartbeat_seconds', v_cfg.heartbeat_seconds
  );
end;
$$;

-- Secure logout: revoke this admin session and any step-up sessions.
create or replace function public.end_my_admin_session()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_sid_text text := auth.jwt() ->> 'session_id';
  v_count integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', true, 'revoked', 0);
  end if;
  update public.admin_sessions set revoked_at = now(), revoked_reason = 'logout'
  where user_id = v_uid and auth_session_id::text = v_sid_text and revoked_at is null;
  get diagnostics v_count = row_count;
  update public.privileged_sessions set revoked_at = now()
  where user_id = v_uid and revoked_at is null;
  if v_count > 0 then
    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (v_uid, 'admin_logout', 'admin_sessions', v_sid_text, '{}'::jsonb);
  end if;
  return jsonb_build_object('ok', true, 'revoked', v_count);
end;
$$;

-- ── 5. GUARDS ────────────────────────────────────────────────────────────────
-- Assignment guard: applies to every end-user context (direct API or RPC).
-- Owner / service-role maintenance (auth.uid() IS NULL) is the only bypass.
create or replace function public.fn_admin_assignments_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_target uuid := coalesce(new.user_id, old.user_id);
  v_caller_primary boolean;
  v_onboarding text := current_setting('anth.iam_onboarding', true);
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;

  if v_uid is null then
    return coalesce(new, old);
  end if;

  select exists (
    select 1 from public.admin_role_assignments
    where user_id = v_uid and is_primary and is_active
  ) into v_caller_primary;

  -- Self-activation during onboarding (flag set only inside complete_admin_onboarding()).
  if tg_op = 'UPDATE' and v_target = v_uid and v_onboarding = v_uid::text
     and old.onboarding_status = 'invited'
     and new.role_key = old.role_key and new.is_primary = old.is_primary
     and new.require_mfa = old.require_mfa then
    return new;
  end if;

  if v_target = v_uid then
    raise exception 'Administrators cannot change their own role assignment.' using errcode = '42501';
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.is_primary then
    raise exception 'The primary super administrator is protected and can only be changed by the database owner.' using errcode = '42501';
  end if;

  if tg_op <> 'DELETE' and new.is_primary then
    raise exception 'The primary administrator can only be designated by the bootstrap procedure.' using errcode = '42501';
  end if;

  if tg_op <> 'DELETE' and new.role_key = 'super_admin'
     and (tg_op = 'INSERT' or old.role_key <> 'super_admin') and not v_caller_primary then
    raise exception 'Only the primary super administrator can create a super administrator.' using errcode = '42501';
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.role_key = 'super_admin' and not v_caller_primary then
    raise exception 'Only the primary super administrator can change or remove a super administrator.' using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

revoke all on function public.fn_admin_assignments_guard() from public, anon, authenticated;

drop trigger if exists trg_admin_assignments_guard on public.admin_role_assignments;
create trigger trg_admin_assignments_guard
  before insert or update or delete on public.admin_role_assignments
  for each row execute function public.fn_admin_assignments_guard();

-- Profiles guard: restrictions apply to direct API writes (current_user is an
-- API role). Audited SECURITY DEFINER procedures (onboarding, suspension,
-- bootstrap) run as the owner and enforce their own rules.
create or replace function public.fn_profiles_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and current_user in ('authenticated', 'anon') and not public.is_admin() then
      new.role := 'user';
      new.account_status := 'active';
      new.username := null;
    end if;
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if auth.uid() is not null and current_user in ('authenticated', 'anon') and not public.is_admin() then
      if new.role is distinct from old.role
         or new.account_status is distinct from old.account_status
         or new.username is distinct from old.username
         or new.id is distinct from old.id then
        raise exception 'Permission denied: cannot modify protected profile fields' using errcode = '42501';
      end if;
      new.email := old.email;
      new.auth_provider := old.auth_provider;
    end if;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

-- ── 6. RLS & GRANTS ──────────────────────────────────────────────────────────
-- G1: remove the policy that let security/root_infra admins rewrite any assignment.
drop policy if exists ara_admin_manage on public.admin_role_assignments;
revoke insert, update, delete, truncate on table public.admin_role_assignments from public, anon, authenticated;
grant select on table public.admin_role_assignments to authenticated;

drop policy if exists ara_members_view on public.admin_role_assignments;
create policy ara_members_view on public.admin_role_assignments
  for select to authenticated
  using ((select public.has_admin_permission('members', 'view')));
-- ara_self_read (Stage 6) stays: members read their own row.

alter table public.admin_permissions enable row level security;
alter table public.admin_role_permissions enable row level security;
alter table public.admin_member_permissions enable row level security;
alter table public.admin_security_settings enable row level security;
alter table public.admin_sessions enable row level security;

revoke all on table public.admin_permissions, public.admin_role_permissions, public.admin_member_permissions,
  public.admin_security_settings, public.admin_sessions from public, anon, authenticated;
grant select on table public.admin_permissions, public.admin_role_permissions, public.admin_member_permissions,
  public.admin_security_settings, public.admin_sessions to authenticated;
grant all on table public.admin_permissions, public.admin_role_permissions, public.admin_member_permissions,
  public.admin_security_settings, public.admin_sessions to postgres, service_role;

drop policy if exists admin_permissions_read on public.admin_permissions;
create policy admin_permissions_read on public.admin_permissions
  for select to authenticated using ((select public._admin_member_role()) is not null);

drop policy if exists admin_role_permissions_read on public.admin_role_permissions;
create policy admin_role_permissions_read on public.admin_role_permissions
  for select to authenticated using ((select public._admin_member_role()) is not null);

drop policy if exists admin_member_permissions_read on public.admin_member_permissions;
create policy admin_member_permissions_read on public.admin_member_permissions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_admin_permission('members', 'view')));

drop policy if exists admin_security_settings_read on public.admin_security_settings;
create policy admin_security_settings_read on public.admin_security_settings
  for select to authenticated using ((select public._admin_member_role()) is not null);

drop policy if exists admin_sessions_read on public.admin_sessions;
create policy admin_sessions_read on public.admin_sessions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_admin_permission('security', 'view')));

-- Function grants (step 09 removed default EXECUTE).
revoke all on function public._admin_member_role() from public, anon;
grant execute on function public._admin_member_role() to authenticated;
revoke all on function public.admin_session_valid() from public, anon;
grant execute on function public.admin_session_valid() to authenticated;
revoke all on function public.has_admin_role(text[]) from public, anon;
grant execute on function public.has_admin_role(text[]) to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
revoke all on function public._admin_effective_permissions(uuid) from public, anon, authenticated;
revoke all on function public.has_admin_permission(text, text) from public, anon;
grant execute on function public.has_admin_permission(text, text) to authenticated;
revoke all on function public.get_my_admin_access() from public, anon;
grant execute on function public.get_my_admin_access() to authenticated;
revoke all on function public.touch_admin_session(text) from public, anon;
grant execute on function public.touch_admin_session(text) to authenticated;
revoke all on function public.end_my_admin_session() from public, anon;
grant execute on function public.end_my_admin_session() to authenticated;
revoke all on function public.fn_profiles_guard() from public, anon, authenticated;

-- ── 7. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admin_role_assignments'
             and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')) then
    raise exception 'ABORTED (step 15): a write-capable policy remains on admin_role_assignments.';
  end if;
  if has_table_privilege('authenticated', 'public.admin_role_assignments', 'INSERT')
     or has_table_privilege('authenticated', 'public.admin_role_assignments', 'UPDATE') then
    raise exception 'ABORTED (step 15): authenticated still holds write privileges on admin_role_assignments.';
  end if;
  if (select count(*) from public.admin_permissions) < 31 then
    raise exception 'ABORTED (step 15): permission catalogue incomplete.';
  end if;
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 15): expected 28 treks.';
  end if;
  raise notice 'STEP15_MIGRATION_COMMITTED (tiers + permissions + session registry + primary protection; existing assignments: %).',
    (select count(*) from public.admin_role_assignments);
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only). Order across steps: 18 → 17 → 16 → 15.
--   Steps 16 and 17 must be rolled back FIRST: their policies, triggers and
--   functions call has_admin_permission() / admin_session_valid(), and Postgres
--   refuses to drop a function that a policy depends on.
--
--   Emergency (keeps everything, restores access without the registry):
--     update public.admin_security_settings set session_registry_enforced = false where id = 1;
--
--   Full (one transaction, in this order):
--   begin;
--   1. Restore the pre-IAM role checks: re-run the has_admin_role(text[]) and
--      is_admin() definitions from 05_STAGE6_ADMIN_MIGRATION.sql and
--      fn_profiles_guard() from 09_LEAST_PRIVILEGE_REMEDIATION.sql, then re-apply
--      the grants from step 09 (revoke all from public[, anon]; grant execute to
--      authenticated; is_admin() also to anon).
--   2. Objects that depend on the step 15 functions:
--      drop policy if exists ara_members_view on public.admin_role_assignments;
--      drop trigger if exists trg_admin_assignments_guard on public.admin_role_assignments;
--   3. Tables (their own RLS policies are dropped with them):
--      drop table if exists public.admin_sessions, public.admin_member_permissions,
--        public.admin_role_permissions, public.admin_permissions, public.admin_security_settings;
--   4. Functions:
--      drop function if exists public.fn_admin_assignments_guard(), public.touch_admin_session(text),
--        public.end_my_admin_session(), public.get_my_admin_access(), public.has_admin_permission(text, text),
--        public._admin_effective_permissions(uuid), public.admin_session_valid(), public._admin_member_role();
--   5. Role keys: rows using the new tiers (admin / editor / viewer) must be
--      changed or removed by the owner before the old role check is restored:
--        select user_id, role_key from public.admin_role_assignments where role_key in ('admin', 'editor', 'viewer');
--      then restore the Stage 6 admin_role_assignments_role_key_check.
--   6. Do NOT restore ara_admin_manage (privilege escalation G1). Role changes then need SQL.
--   7. Added columns (is_primary, onboarding_status, invited_at, activated_at, profiles.username)
--      can stay; they are inert without the functions above.
--   commit;
-- ============================================================================
