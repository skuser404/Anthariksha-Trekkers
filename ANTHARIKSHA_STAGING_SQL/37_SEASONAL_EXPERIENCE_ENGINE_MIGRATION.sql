-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 01–36 (site_themes, site_theme_drafts, admin_mfa_satisfied,
--                  _theme_publisher_ok, _require_admin_step_up, _valid_theme_tokens,
--                  _audit, treks = 28 preserved)
-- PURPOSE        :
--   1. Extends `public.site_themes` additively for full Seasonal & Festival Experience
--      Engine metadata (`category`, `priority`, `experience_config`, `recurrence_rule`,
--      `date_confirmed`, `timezone`, `failure_count`, `last_error`).
--   2. Updates `site_themes_content_chk` & `_validate_theme_payload()` so curated local
--      `/images/...` static photography (non-SVG) and `https://` URLs both validate.
--   3. Creates immutable `public.theme_activation_history` table (admin RLS select).
--   4. Upgrades `admin_activate_site_theme`, `admin_schedule_site_theme`, adds
--      `admin_schedule_site_theme_v2`, `admin_set_theme_archive_status`,
--      `get_effective_site_theme()` and server-authoritative `sync_scheduled_site_themes()`.
--   5. Registers optional 5-minute `pg_cron` job (safe notice if restricted).
-- DATA SAFETY    : Zero edits or deletes against `public.treks` (28) or bookings.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT SAFETY CHECK ───────────────────────────────────────────────
do $$
declare
  v_treks integer;
begin
  if to_regclass('public.site_themes') is null or to_regclass('public.site_theme_drafts') is null then
    raise exception 'PREFLIGHT_ABORT: site_themes / site_theme_drafts missing. Run Steps 05 and 20 first.';
  end if;
  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'PREFLIGHT_ABORT: Expected at least 28 treks, found %.', v_treks;
  end if;
end $$;

-- ── 1. EXTEND public.site_themes ADDITIVELY ─────────────────────────────────
alter table public.site_themes
  add column if not exists category text not null default 'seasonal',
  add column if not exists priority integer not null default 50,
  add column if not exists experience_config jsonb not null default '{}'::jsonb,
  add column if not exists recurrence_rule jsonb,
  add column if not exists date_confirmed boolean not null default true,
  add column if not exists timezone text not null default 'Asia/Kolkata',
  add column if not exists last_error text,
  add column if not exists failure_count integer not null default 0;

do $$
declare
  v_con text;
begin
  -- Replace narrow status check to also support 'disabled' alongside existing values
  for v_con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.site_themes'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~* 'status\s+in'
  loop
    execute format('alter table public.site_themes drop constraint %I', v_con);
  end loop;

  if not exists (select 1 from pg_constraint where conname = 'site_themes_status_v2_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_status_v2_chk
      check (status in ('draft', 'scheduled', 'active', 'archived', 'disabled'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'site_themes_priority_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_priority_chk
      check (priority between 0 and 100);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'site_themes_timezone_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_timezone_chk
      check (char_length(timezone) between 3 and 64);
  end if;

  -- Widen site_themes_content_chk cleanly so verified /images/... paths also pass
  alter table public.site_themes drop constraint if exists site_themes_content_chk;
  alter table public.site_themes add constraint site_themes_content_chk check (
    (sanitized_css is null or (char_length(sanitized_css) <= 8000
      and sanitized_css !~* '(<|>|@|url[[:space:]]*\(|expression[[:space:]]*\(|javascript[[:space:]]*:|vbscript[[:space:]]*:|behavior[[:space:]]*:|-moz-binding|\\)'))
    and (banner_message is null or (char_length(banner_message) <= 160 and banner_message !~ '[<>]'))
    and (hero_image_override is null or (
      ((char_length(hero_image_override) <= 608 and hero_image_override ~ '^https://[^[:space:]"''<>\\()]+$')
       or (hero_image_override ~ '^/images/[A-Za-z0-9_.\-/]{1,200}$' and hero_image_override !~ '\.\.'))
      and hero_image_override !~* '\.svg(\?|$)'
    ))
    and (logo_override is null or (char_length(logo_override) <= 608 and logo_override ~ '^https://[^[:space:]"''<>\\()]+$'))
  ) not valid;

  begin
    alter table public.site_themes validate constraint site_themes_content_chk;
  exception when check_violation then
    raise notice 'site_themes: legacy row notice on site_themes_content_chk; new writes enforced.';
  end;
end $$;

create index if not exists site_themes_priority_schedule_idx
  on public.site_themes (status, priority desc, starts_at, ends_at);

-- ── 2. CREATE IMMUTABLE theme_activation_history ────────────────────────────
create table if not exists public.theme_activation_history (
  id uuid primary key default gen_random_uuid(),
  theme_slug text not null,
  theme_name text not null,
  action text not null check (action in (
    'activated', 'scheduled', 'auto_activated', 'auto_deactivated',
    'rolled_back', 'archived', 'restored', 'duplicated',
    'schedule_cancelled', 'failed'
  )),
  trigger_source text not null default 'admin' check (trigger_source in ('admin', 'scheduler', 'fallback', 'approval')),
  previous_slug text,
  priority integer,
  effective_at timestamptz not null default now(),
  window_starts_at timestamptz,
  window_ends_at timestamptz,
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists theme_activation_history_effective_idx
  on public.theme_activation_history (effective_at desc);

create index if not exists theme_activation_history_slug_idx
  on public.theme_activation_history (theme_slug, effective_at desc);

alter table public.theme_activation_history enable row level security;
revoke all on table public.theme_activation_history from public, anon, authenticated;
grant select on table public.theme_activation_history to authenticated;
grant all on table public.theme_activation_history to postgres, service_role;

drop policy if exists theme_activation_history_admin_select on public.theme_activation_history;
create policy theme_activation_history_admin_select on public.theme_activation_history
  for select to authenticated using (
    (select public.has_admin_role(array['super_admin', 'content_admin', 'support_admin', 'finance_admin']))
    or (select public.has_admin_permission('cms', 'view'))
  );

-- Helper to append history cleanly inside SECURITY DEFINER routines
create or replace function public._record_theme_history(
  p_slug text,
  p_name text,
  p_action text,
  p_trigger_source text default 'admin',
  p_prev_slug text default null,
  p_priority integer default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_error text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is not null then
    select email into v_email from auth.users where id = v_uid;
  end if;
  insert into public.theme_activation_history (
    theme_slug, theme_name, action, trigger_source, previous_slug,
    priority, window_starts_at, window_ends_at, actor_id, actor_email,
    error_message, metadata
  )
  values (
    coalesce(nullif(p_slug, ''), 'unknown'),
    coalesce(nullif(p_name, ''), coalesce(nullif(p_slug, ''), 'Theme')),
    p_action,
    p_trigger_source,
    p_prev_slug,
    p_priority,
    p_starts_at,
    p_ends_at,
    v_uid,
    v_email,
    left(p_error, 400),
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;
revoke all on function public._record_theme_history(text, text, text, text, text, integer, timestamptz, timestamptz, text, jsonb) from public, anon, authenticated;

-- ── 3. WIDEN _validate_theme_payload FOR CURATED /images/ + experience_config ─
create or replace function public._validate_theme_payload(p jsonb)
returns void
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_hero text := p ->> 'hero_image_override';
  v_css text := coalesce(p ->> 'sanitized_css', '');
  v_banner text := coalesce(p ->> 'banner_message', '');
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_prio numeric;
  v_bad text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Theme payload must be an object.' using errcode = '22023';
  end if;
  select string_agg(k, ', ' order by k) into v_bad
  from jsonb_object_keys(p) k
  where k not in (
    'name', 'occasion', 'category', 'priority', 'timezone',
    'date_confirmed', 'recurrence_rule', 'description', 'tokens',
    'sanitized_css', 'banner_message', 'hero_image_override', 'experience_config'
  );
  if v_bad is not null then
    raise exception 'Theme payload contains unsupported field(s): %.', v_bad using errcode = '22023';
  end if;
  if v_name = '' or char_length(v_name) > 80 or v_name ~ '[<>[:cntrl:]]' then
    raise exception 'Theme Title must be 1 to 80 plain characters.' using errcode = '22023';
  end if;
  if char_length(v_banner) > 160 or v_banner ~ '[<>[:cntrl:]]' then
    raise exception 'Occasion Banner Message must be 160 plain characters or fewer.' using errcode = '22023';
  end if;
  if not public._valid_theme_tokens(p -> 'tokens') then
    raise exception 'Theme colours must include primary, accent, surface and sand as 6-digit hex.' using errcode = '22023';
  end if;
  if char_length(v_css) > 8000 or v_css ~* '(<|>|@|url[[:space:]]*\(|expression[[:space:]]*\(|javascript[[:space:]]*:|vbscript[[:space:]]*:|behavior[[:space:]]*:|-moz-binding|\\)' then
    raise exception 'Theme CSS contains unsupported or unsafe syntax.' using errcode = '22023';
  end if;
  if v_hero is not null and v_hero <> '' then
    if v_hero ~* '\.svg(\?|$)' or v_hero ~ '\.\.' then
      raise exception 'Theme hero image cannot reference SVG or parent directory traversal.' using errcode = '22023';
    end if;
    if not ((char_length(v_hero) <= 608 and v_hero ~ '^https://[^[:space:]"''<>\\()]+$') or v_hero ~ '^/images/[A-Za-z0-9_.\-/]{1,200}$') then
      raise exception 'Hero image must be an https:// URL or verified /images/ site asset.' using errcode = '22023';
    end if;
  end if;
  if p ? 'priority' then
    v_prio := (p ->> 'priority')::numeric;
    if v_prio < 0 or v_prio > 100 then
      raise exception 'Theme priority must be between 0 and 100.' using errcode = '22023';
    end if;
  end if;
end;
$$;
revoke all on function public._validate_theme_payload(jsonb) from public, anon, authenticated;

-- ── 4. UPGRADE ACTIVATE, SCHEDULE (V1 & V2 PRIORITY), ARCHIVE & ROLLBACK ──────
create or replace function public.admin_activate_site_theme(p_slug text, p_ends_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_p jsonb;
  v_prev text;
  v_prio integer;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can make a theme live.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  v_p := public._theme_draft_for_live(p_slug);
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'Expiration End must be in the future.' using errcode = '22023';
  end if;

  v_prio := greatest(0, least(100, coalesce((v_p ->> 'priority')::integer, 50)));
  select string_agg(slug, ', ') into v_prev from public.site_themes where is_active = true and slug <> p_slug;
  update public.site_themes set is_active = false, status = 'archived', updated_at = now()
  where is_active = true and slug <> p_slug;

  insert into public.site_themes (
    slug, name, occasion, category, priority, description, tokens, sanitized_css,
    hero_image_override, banner_message, experience_config, recurrence_rule,
    date_confirmed, timezone, starts_at, ends_at, status, is_active,
    created_by, activated_at, activated_by, updated_at, last_error
  )
  values (
    p_slug,
    btrim(v_p ->> 'name'),
    coalesce(nullif(v_p ->> 'occasion', ''), 'custom'),
    coalesce(nullif(v_p ->> 'category', ''), 'seasonal'),
    v_prio,
    coalesce(v_p ->> 'description', ''),
    v_p -> 'tokens',
    coalesce(v_p ->> 'sanitized_css', ''),
    nullif(v_p ->> 'hero_image_override', ''),
    coalesce(v_p ->> 'banner_message', ''),
    coalesce(v_p -> 'experience_config', '{}'::jsonb),
    v_p -> 'recurrence_rule',
    coalesce((v_p ->> 'date_confirmed')::boolean, true),
    coalesce(nullif(v_p ->> 'timezone', ''), 'Asia/Kolkata'),
    null, p_ends_at, 'active', true, v_uid, now(), v_uid, now(), null
  )
  on conflict (slug) do update
    set name = excluded.name,
        occasion = excluded.occasion,
        category = excluded.category,
        priority = excluded.priority,
        description = excluded.description,
        tokens = excluded.tokens,
        sanitized_css = excluded.sanitized_css,
        hero_image_override = excluded.hero_image_override,
        banner_message = excluded.banner_message,
        experience_config = excluded.experience_config,
        recurrence_rule = excluded.recurrence_rule,
        date_confirmed = excluded.date_confirmed,
        timezone = excluded.timezone,
        starts_at = null,
        ends_at = excluded.ends_at,
        status = 'active',
        is_active = true,
        activated_at = now(),
        activated_by = v_uid,
        updated_at = now(),
        last_error = null;

  perform public._record_theme_history(
    p_slug, btrim(v_p ->> 'name'), 'activated', 'admin', v_prev, v_prio, null, p_ends_at, null,
    jsonb_build_object('category', coalesce(v_p ->> 'category', 'seasonal'))
  );
  perform public._audit('theme.activate', 'site_themes', p_slug, 'success',
                        jsonb_strip_nulls(jsonb_build_object('ends_at', p_ends_at, 'replaced', v_prev, 'priority', v_prio)));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'ends_at', p_ends_at, 'priority', v_prio);
end;
$$;
revoke all on function public.admin_activate_site_theme(text, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_activate_site_theme(text, timestamptz) to authenticated;

create or replace function public.admin_schedule_site_theme_v2(
  p_slug text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_priority integer default null,
  p_allow_overlap boolean default false,
  p_date_confirmed boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_p jsonb;
  v_conflict text;
  v_prio integer;
  v_confirmed boolean;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can schedule a theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  v_p := public._theme_draft_for_live(p_slug);

  if p_starts_at is null or p_ends_at is null then
    raise exception 'Schedule Start and Expiration End are both required.' using errcode = '22023';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'Expiration End must be after Schedule Start.' using errcode = '22023';
  end if;
  if p_ends_at <= now() then
    raise exception 'Expiration End is in the past.' using errcode = '22023';
  end if;
  if p_ends_at - p_starts_at > interval '120 days' then
    raise exception 'A scheduled theme can run for at most 120 days.' using errcode = '22023';
  end if;

  v_prio := greatest(0, least(100, coalesce(p_priority, (v_p ->> 'priority')::integer, 50)));
  v_confirmed := coalesce(p_date_confirmed, (v_p ->> 'date_confirmed')::boolean, true);

  select string_agg(format('%s (priority %s · %s to %s IST)', t.name, t.priority,
                           to_char(t.starts_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI'),
                           to_char(t.ends_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI')), '; ')
  into v_conflict
  from public.site_themes t
  where t.status = 'scheduled' and t.slug <> p_slug
    and tstzrange(t.starts_at, t.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)');

  if v_conflict is not null and not coalesce(p_allow_overlap, false) then
    raise exception 'These dates overlap another scheduled theme: %.', v_conflict using errcode = '23P01';
  end if;

  insert into public.site_themes (
    slug, name, occasion, category, priority, description, tokens, sanitized_css,
    hero_image_override, banner_message, experience_config, recurrence_rule,
    date_confirmed, timezone, starts_at, ends_at, status, is_active,
    created_by, updated_at, last_error
  )
  values (
    p_slug,
    btrim(v_p ->> 'name'),
    coalesce(nullif(v_p ->> 'occasion', ''), 'custom'),
    coalesce(nullif(v_p ->> 'category', ''), 'seasonal'),
    v_prio,
    coalesce(v_p ->> 'description', ''),
    v_p -> 'tokens',
    coalesce(v_p ->> 'sanitized_css', ''),
    nullif(v_p ->> 'hero_image_override', ''),
    coalesce(v_p ->> 'banner_message', ''),
    coalesce(v_p -> 'experience_config', '{}'::jsonb),
    v_p -> 'recurrence_rule',
    v_confirmed,
    'Asia/Kolkata',
    p_starts_at, p_ends_at, 'scheduled', false, v_uid, now(), null
  )
  on conflict (slug) do update
    set name = excluded.name,
        occasion = excluded.occasion,
        category = excluded.category,
        priority = excluded.priority,
        description = excluded.description,
        tokens = excluded.tokens,
        sanitized_css = excluded.sanitized_css,
        hero_image_override = excluded.hero_image_override,
        banner_message = excluded.banner_message,
        experience_config = excluded.experience_config,
        recurrence_rule = excluded.recurrence_rule,
        date_confirmed = excluded.date_confirmed,
        timezone = 'Asia/Kolkata',
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        status = 'scheduled',
        is_active = false,
        activated_at = null,
        activated_by = null,
        updated_at = now(),
        last_error = null;

  perform public._record_theme_history(
    p_slug, btrim(v_p ->> 'name'), 'scheduled', 'admin', null, v_prio, p_starts_at, p_ends_at, null,
    jsonb_build_object('allow_overlap', coalesce(p_allow_overlap, false), 'overlaps_with', v_conflict)
  );
  perform public._audit('theme.schedule', 'site_themes', p_slug, 'success',
                        jsonb_build_object('starts_at', p_starts_at, 'ends_at', p_ends_at, 'priority', v_prio, 'allow_overlap', coalesce(p_allow_overlap, false)));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'starts_at', p_starts_at, 'ends_at', p_ends_at, 'priority', v_prio, 'overlaps_with', v_conflict);
end;
$$;
revoke all on function public.admin_schedule_site_theme_v2(text, timestamptz, timestamptz, integer, boolean, boolean) from public, anon, authenticated;
grant execute on function public.admin_schedule_site_theme_v2(text, timestamptz, timestamptz, integer, boolean, boolean) to authenticated;

-- Preserve 3-arg legacy RPC signature calling the v2 implementation safely
create or replace function public.admin_schedule_site_theme(p_slug text, p_starts_at timestamptz, p_ends_at timestamptz)
returns jsonb
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.admin_schedule_site_theme_v2(p_slug, p_starts_at, p_ends_at, null, false, null);
$$;
revoke all on function public.admin_schedule_site_theme(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_schedule_site_theme(text, timestamptz, timestamptz) to authenticated;

create or replace function public.admin_cancel_site_theme_schedule(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n integer;
  v_name text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can cancel a theme schedule.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  select name into v_name from public.site_themes where slug = p_slug;
  update public.site_themes set status = 'archived', updated_at = now()
  where slug = p_slug and status = 'scheduled';
  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception 'That theme has no schedule to cancel.' using errcode = '22023';
  end if;
  perform public._record_theme_history(p_slug, coalesce(v_name, p_slug), 'schedule_cancelled', 'admin', null, null, null, null, null, '{}'::jsonb);
  perform public._audit('theme.cancel_schedule', 'site_themes', p_slug, 'success', '{}'::jsonb);
  return jsonb_build_object('ok', true, 'slug', p_slug);
end;
$$;
revoke all on function public.admin_cancel_site_theme_schedule(text) from public, anon, authenticated;
grant execute on function public.admin_cancel_site_theme_schedule(text) to authenticated;

create or replace function public.admin_rollback_site_theme()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_prev text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can roll back the live theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  select string_agg(slug, ', ') into v_prev
  from public.site_themes
  where is_active = true or (status = 'scheduled' and starts_at <= now() and now() < ends_at);

  update public.site_themes set is_active = false, status = 'archived', ends_at = least(coalesce(ends_at, now()), now()), updated_at = now()
  where is_active = true or (status = 'scheduled' and starts_at <= now() and now() < ends_at);

  perform public._record_theme_history('forest-standard', 'Anthariksha Forest Standard', 'rolled_back', 'admin', v_prev, 0, null, null, null, '{}'::jsonb);
  perform public._audit('theme.rollback', 'site_themes', 'forest-standard', 'success',
                        jsonb_strip_nulls(jsonb_build_object('ended', v_prev)));
  return jsonb_build_object('ok', true, 'ended', v_prev);
end;
$$;
revoke all on function public.admin_rollback_site_theme() from public, anon, authenticated;
grant execute on function public.admin_rollback_site_theme() to authenticated;

create or replace function public.admin_set_theme_archive_status(p_slug text, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_name text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can archive or restore themes.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_status not in ('archived', 'disabled', 'draft') then
    raise exception 'Target status must be archived, disabled or draft.' using errcode = '22023';
  end if;
  if p_slug = 'forest-standard' then
    raise exception 'Forest Standard default cannot be archived or disabled.' using errcode = '22023';
  end if;
  select name into v_name from public.site_themes where slug = p_slug;
  if v_name is null then
    return jsonb_build_object('ok', true, 'slug', p_slug, 'status', p_status, 'note', 'Catalog preset not yet stored in site_themes.');
  end if;
  update public.site_themes
    set status = p_status, is_active = false, updated_at = now()
  where slug = p_slug;
  perform public._record_theme_history(
    p_slug, v_name,
    case when p_status = 'draft' then 'restored' else 'archived' end,
    'admin', null, null, null, null, null,
    jsonb_build_object('target_status', p_status)
  );
  perform public._audit('theme.archive_status', 'site_themes', p_slug, 'success', jsonb_build_object('status', p_status));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'status', p_status);
end;
$$;
revoke all on function public.admin_set_theme_archive_status(text, text) from public, anon, authenticated;
grant execute on function public.admin_set_theme_archive_status(text, text) to authenticated;

-- ── 5. SERVER-AUTHORITATIVE EFFECTIVE RESOLVER & AUTO-SYNC WORKER ─────────────
create or replace function public.get_effective_site_theme(p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  with candidates as (
    select
      t.slug, t.name, t.occasion, t.category, t.priority, t.status, t.is_active,
      t.starts_at, t.ends_at, t.activated_at, t.timezone,
      (case when t.status = 'scheduled' then t.starts_at else coalesce(t.activated_at, t.updated_at) end) as effective_ts
    from public.site_themes t
    where t.status in ('active', 'scheduled')
      and (t.starts_at is null or t.starts_at <= p_now)
      and (t.ends_at is null or p_now < t.ends_at)
      and public._valid_theme_tokens(t.tokens)
      and ((t.status = 'active' and t.is_active = true) or (t.status = 'scheduled' and t.starts_at is not null and t.ends_at is not null))
    order by t.priority desc, effective_ts desc
    limit 1
  )
  select coalesce(
    (select to_jsonb(c) from candidates c),
    jsonb_build_object('slug', 'forest-standard', 'name', 'Anthariksha Forest Standard', 'priority', 0, 'status', 'default', 'timezone', 'Asia/Kolkata')
  );
$$;
revoke all on function public.get_effective_site_theme(timestamptz) from public;
grant execute on function public.get_effective_site_theme(timestamptz) to anon, authenticated;

create or replace function public.sync_scheduled_site_themes(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_expired record;
  v_winner record;
  v_current record;
  v_deactivated_count integer := 0;
  v_activated_slug text := null;
  v_err text;
begin
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));

  -- Step A: Auto-deactivate active themes whose end timestamp has passed
  for v_expired in
    select slug, name, ends_at, priority
    from public.site_themes
    where (is_active = true or status = 'scheduled')
      and ends_at is not null
      and ends_at <= p_now
  loop
    update public.site_themes
      set is_active = false, status = 'archived', updated_at = p_now
    where slug = v_expired.slug;
    v_deactivated_count := v_deactivated_count + 1;
    perform public._record_theme_history(
      v_expired.slug, v_expired.name, 'auto_deactivated', 'scheduler',
      null, v_expired.priority, null, v_expired.ends_at, null,
      jsonb_build_object('now_ist', to_char(p_now at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS'))
    );
  end loop;

  -- Step B: Find valid currently active row (if any) & highest-priority scheduled winner inside window
  select slug, name, priority, activated_at into v_current
  from public.site_themes
  where status = 'active' and is_active = true
    and (ends_at is null or ends_at > p_now)
  limit 1;

  select slug, name, priority, starts_at, ends_at, tokens
  into v_winner
  from public.site_themes
  where status = 'scheduled'
    and starts_at <= p_now
    and ends_at > p_now
  order by priority desc, starts_at desc
  limit 1;

  if v_winner.slug is not null then
    begin
      if not public._valid_theme_tokens(v_winner.tokens) then
        raise exception 'Invalid token format on scheduled theme "%".', v_winner.slug;
      end if;

      -- Promote only if no higher-priority live override already holds the stage
      if v_current.slug is null or coalesce(v_winner.priority, 50) >= coalesce(v_current.priority, 50) then
        if v_current.slug is not null and v_current.slug <> v_winner.slug then
          update public.site_themes set is_active = false, status = 'archived', updated_at = p_now where slug = v_current.slug;
        end if;
        update public.site_themes
          set status = 'active', is_active = true, activated_at = coalesce(activated_at, p_now), updated_at = p_now, last_error = null
        where slug = v_winner.slug;
        v_activated_slug := v_winner.slug;
        perform public._record_theme_history(
          v_winner.slug, v_winner.name, 'auto_activated', 'scheduler',
          v_current.slug, v_winner.priority, v_winner.starts_at, v_winner.ends_at, null,
          jsonb_build_object('now_ist', to_char(p_now at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS'))
        );
      end if;
    exception when others then
      -- Preserve current valid active theme on failure and record diagnostics cleanly
      get stacked diagnostics v_err = message_text;
      update public.site_themes
        set failure_count = failure_count + 1, last_error = left(v_err, 400), status = 'disabled', updated_at = p_now
      where slug = v_winner.slug;
      perform public._record_theme_history(
        v_winner.slug, v_winner.name, 'failed', 'scheduler',
        v_current.slug, v_winner.priority, v_winner.starts_at, v_winner.ends_at, v_err,
        jsonb_build_object('preserved_slug', coalesce(v_current.slug, 'forest-standard'))
      );
    end;
  end if;

  return jsonb_build_object(
    'ok', true,
    'deactivated_count', v_deactivated_count,
    'activated_slug', v_activated_slug,
    'effective', public.get_effective_site_theme(p_now)
  );
end;
$$;
revoke all on function public.sync_scheduled_site_themes(timestamptz) from public, anon, authenticated;
grant execute on function public.sync_scheduled_site_themes(timestamptz) to service_role;

-- ── 6. OPTIONAL PG_CRON SCHEDULE (5-MIN IST ENGINE SYNC) ──────────────────────
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('anth-sync-seasonal-themes');
    exception when others then null;
    end;
    perform cron.schedule(
      'anth-sync-seasonal-themes',
      '*/5 * * * *',
      'select public.sync_scheduled_site_themes(now());'
    );
    raise notice 'STEP37_PG_CRON_SCHEDULED: anth-sync-seasonal-themes runs every 5 minutes.';
  else
    raise notice 'STEP37_PG_CRON_OPTIONAL_SKIP: pg_cron extension not installed; use scheduled Edge/worker call to sync_scheduled_site_themes().';
  end if;
exception when others then
  raise notice 'STEP37_PG_CRON_NOTICE: pg_cron scheduling skipped (%). Call sync_scheduled_site_themes() via worker if needed.', sqlerrm;
end $$;

commit;
