-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- STATUS         : PROPOSED FOR REVIEW. Simulated locally (PGlite + Supabase
--                  stubs); NOT yet run on staging. Owner approval required.
-- DEPENDS ON     : Steps 01–40, in particular step 20 (site_themes, drafts,
--                  _theme_publisher_ok, _theme_draft_for_live, _valid_theme_tokens),
--                  step 16 (_audit, _require_admin_step_up) and step 37
--                  (theme_activation_history, _record_theme_history, priorities).
-- PURPOSE        : Automatic + manual festival themes, decided on the SERVER in
--                  Asia/Kolkata (IST):
--   1. site_theme_settings (one row): Automatic / Manual mode. A manual
--      override ALWAYS has an expiry (max 90 days); "return to automatic",
--      "pause automatic" (max 30 days) and "restore default" are explicit.
--   2. site_theme_calendar + site_theme_event_dates: the festival calendar.
--      Fixed festivals repeat every year (IST midnight, N days); movable /
--      lunar festivals are automatic only on admin-confirmed dates.
--      Overlaps are resolved by admin-set priority. Seed generated from the
--      website catalogue (scripts/generate_theme_calendar_seed.mjs).
--   3. get_site_theme_state(): public, read-only decision with the server
--      clock (anon + authenticated). Everything else is admin-only.
--   4. Admin RPCs (super administrator + step-up MFA + audit + history):
--      manual override, return to automatic, pause, restore default,
--      publish draft, calendar priority / enable, confirm / remove dates,
--      rollback. Existing RPC names keep working:
--        admin_activate_site_theme  → now a time-boxed manual override
--                                     (an expiry is required);
--        admin_rollback_site_theme  → ends manual mode and running windows;
--        admin_cancel_site_theme_schedule / sync_scheduled_site_themes →
--                                     keep the theme's content ('published')
--                                     instead of archiving it.
--   5. Adds the 'published' status (content available, not on a schedule)
--      and new history actions.
-- DATA SAFETY    : No change to public.treks (28 preserved), bookings or users.
--                  A permanent active theme (no end date), if any, becomes a
--                  14-day manual override so the live site does not change at
--                  migration time, then returns to automatic.
-- ROLLBACK       : See the commented section at the end of this file.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_treks integer;
begin
  if to_regclass('public.site_themes') is null or to_regclass('public.site_theme_drafts') is null
     or to_regclass('public.theme_activation_history') is null then
    raise exception 'PREFLIGHT_ABORT: site_themes / site_theme_drafts / theme_activation_history missing. Run steps 05, 20 and 37 first.';
  end if;
  if to_regprocedure('public._record_theme_history(text,text,text,text,text,integer,timestamptz,timestamptz,text,jsonb)') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._theme_publisher_ok()') is null
     or to_regprocedure('public._theme_draft_for_live(text)') is null
     or to_regprocedure('public._valid_theme_tokens(jsonb)') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'PREFLIGHT_ABORT: theme / audit helpers missing. Run steps 16, 20 and 37 first.';
  end if;
  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'PREFLIGHT_ABORT: Expected at least 28 treks, found %.', v_treks;
  end if;
end $$;

-- ── 1. STATUS 'published' + NEW HISTORY ACTIONS ─────────────────────────────
do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.site_themes'::regclass and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~* 'status' and pg_get_constraintdef(c.oid) ~* 'archived'
  loop
    execute format('alter table public.site_themes drop constraint %I', v_con);
  end loop;
  alter table public.site_themes add constraint site_themes_status_v3_chk
    check (status in ('draft', 'scheduled', 'active', 'archived', 'disabled', 'published'));

  for v_con in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.theme_activation_history'::regclass and c.contype = 'c'
      and (pg_get_constraintdef(c.oid) ~* '\(action\M' or pg_get_constraintdef(c.oid) ~* 'trigger_source')
  loop
    execute format('alter table public.theme_activation_history drop constraint %I', v_con);
  end loop;
  alter table public.theme_activation_history add constraint theme_activation_history_action_v2_chk check (action in (
    'activated', 'scheduled', 'auto_activated', 'auto_deactivated',
    'rolled_back', 'archived', 'restored', 'duplicated',
    'schedule_cancelled', 'failed',
    'manual_override', 'returned_to_automatic', 'manual_expired', 'paused', 'pause_expired',
    'default_restored', 'published', 'calendar_updated', 'dates_confirmed', 'dates_removed'
  ));
  alter table public.theme_activation_history add constraint theme_activation_history_trigger_v2_chk
    check (trigger_source in ('admin', 'scheduler', 'fallback', 'approval', 'migration'));
end $$;

-- ── 2. SETTINGS, CALENDAR, CONFIRMED DATES ──────────────────────────────────
create table if not exists public.site_theme_settings (
  id smallint primary key default 1 check (id = 1),
  mode text not null default 'automatic' check (mode in ('automatic', 'manual')),
  manual_slug text check (manual_slug is null or manual_slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  manual_starts_at timestamptz,
  manual_expires_at timestamptz,
  manual_reason text check (manual_reason is null or (char_length(manual_reason) <= 200 and manual_reason !~ '[<>]')),
  auto_paused_until timestamptz,
  last_effective_slug text,
  last_effective_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  -- Manual mode can never be permanent: it needs a theme and an expiry.
  constraint site_theme_settings_manual_chk check (
    mode = 'automatic'
    or (manual_slug is not null and manual_expires_at is not null
        and (manual_starts_at is null or manual_starts_at < manual_expires_at))
  )
);
insert into public.site_theme_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.site_theme_calendar (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text not null check (char_length(name) between 1 and 80 and name !~ '[<>]'),
  category text not null default 'seasonal' check (category ~ '^[a-z0-9_]{1,32}$'),
  priority integer not null default 50 check (priority between 0 and 100),
  rule text not null check (rule in ('annual_fixed', 'confirmed_dates', 'manual_only')),
  month smallint,
  day smallint,
  duration_days smallint,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  -- A fixed date must exist every year (no 29 February) and last 1–30 days.
  constraint site_theme_calendar_rule_chk check (
    (rule = 'annual_fixed' and month between 1 and 12 and day >= 1 and duration_days between 1 and 30
      and day <= case when month = 2 then 28 when month in (4, 6, 9, 11) then 30 else 31 end)
    or (rule <> 'annual_fixed' and month is null and day is null and duration_days is null)
  )
);

create table if not exists public.site_theme_event_dates (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.site_theme_calendar(slug) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text check (note is null or (char_length(note) <= 200 and note !~ '[<>]')),
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz not null default now(),
  constraint site_theme_event_dates_window_chk check (ends_at > starts_at and ends_at - starts_at <= interval '30 days')
);
create index if not exists site_theme_event_dates_slug_idx on public.site_theme_event_dates (slug, starts_at);

-- Admin read only; every write goes through the SECURITY DEFINER RPCs below.
do $$
declare
  t text;
begin
  foreach t in array array['site_theme_settings', 'site_theme_calendar', 'site_theme_event_dates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (
        (select public.has_admin_role(array[''super_admin'', ''content_admin''])) or (select public.has_admin_permission(''cms'', ''view'')))',
      t || '_admin_select', t);
  end loop;
end $$;
revoke all on table public.site_theme_settings from public, anon, authenticated;
revoke all on table public.site_theme_calendar from public, anon, authenticated;
revoke all on table public.site_theme_event_dates from public, anon, authenticated;
grant select on table public.site_theme_settings, public.site_theme_calendar, public.site_theme_event_dates to authenticated;
grant all on table public.site_theme_settings, public.site_theme_calendar, public.site_theme_event_dates to postgres, service_role;

-- Festival calendar seed. Existing rows are never overwritten (admin edits stay).
-- BEGIN GENERATED CALENDAR SEED (node scripts/generate_theme_calendar_seed.mjs --write)
insert into public.site_theme_calendar (slug, name, category, priority, rule, month, day, duration_days, enabled)
values
  ('christmas-wonderland', 'Christmas Wonderland', 'winter_christmas', 82, 'annual_fixed', 12, 18, 9, true),
  ('christmas-snowfall', 'Christmas Snowfall', 'winter_christmas', 84, 'annual_fixed', 12, 20, 7, true),
  ('christmas-luxury', 'Christmas Luxury Celebration', 'winter_christmas', 86, 'annual_fixed', 12, 22, 5, true),
  ('new-year-celebration', 'New Year Celebration', 'winter_christmas', 88, 'annual_fixed', 1, 1, 4, true),
  ('new-year-countdown', 'New Year Countdown', 'winter_christmas', 92, 'annual_fixed', 12, 28, 4, true),
  ('christmas-new-year-grand', 'Christmas + New Year Grand Celebration', 'winter_christmas', 95, 'annual_fixed', 12, 20, 14, true),
  ('winter-himalayan-adventure', 'Winter Himalayan Adventure', 'winter_christmas', 76, 'manual_only', null, null, null, false),
  ('pongal', 'Pongal Harvest Celebration', 'indian_festivals', 85, 'annual_fixed', 1, 14, 4, true),
  ('makar-sankranti', 'Makar Sankranti Kites', 'indian_festivals', 80, 'confirmed_dates', null, null, null, true),
  ('republic-day', 'Republic Day', 'indian_festivals', 90, 'annual_fixed', 1, 25, 3, true),
  ('maha-shivaratri', 'Maha Shivaratri', 'indian_festivals', 83, 'confirmed_dates', null, null, null, true),
  ('holi', 'Holi — Festival of Colours', 'indian_festivals', 81, 'confirmed_dates', null, null, null, true),
  ('ugadi', 'Ugadi', 'indian_festivals', 72, 'confirmed_dates', null, null, null, true),
  ('gudi-padwa', 'Gudi Padwa', 'indian_festivals', 71, 'confirmed_dates', null, null, null, true),
  ('baisakhi', 'Baisakhi', 'indian_festivals', 70, 'confirmed_dates', null, null, null, true),
  ('ram-navami', 'Ram Navami', 'indian_festivals', 70, 'confirmed_dates', null, null, null, true),
  ('eid-celebration', 'Eid Celebration', 'indian_festivals', 78, 'confirmed_dates', null, null, null, true),
  ('buddha-purnima', 'Buddha Purnima', 'indian_festivals', 72, 'confirmed_dates', null, null, null, true),
  ('independence-day', 'Independence Day', 'indian_festivals', 91, 'annual_fixed', 8, 13, 5, true),
  ('onam', 'Onam Harvest & Pookalam', 'indian_festivals', 82, 'confirmed_dates', null, null, null, true),
  ('raksha-bandhan', 'Raksha Bandhan', 'indian_festivals', 71, 'confirmed_dates', null, null, null, true),
  ('janmashtami', 'Janmashtami', 'indian_festivals', 73, 'confirmed_dates', null, null, null, true),
  ('ganesh-chaturthi', 'Ganesh Chaturthi', 'indian_festivals', 79, 'confirmed_dates', null, null, null, true),
  ('navratri', 'Navratri Celebration', 'indian_festivals', 80, 'confirmed_dates', null, null, null, true),
  ('dussehra', 'Dussehra / Vijayadashami', 'indian_festivals', 84, 'confirmed_dates', null, null, null, true),
  ('diwali-festival', 'Diwali', 'indian_festivals', 93, 'confirmed_dates', null, null, null, true),
  ('gandhi-jayanti', 'Gandhi Jayanti', 'indian_festivals', 75, 'annual_fixed', 10, 2, 2, true),
  ('christmas-winter', 'Christmas Pine & Mist', 'indian_festivals', 80, 'annual_fixed', 12, 24, 3, true),
  ('spring-adventure', 'Spring Adventure', 'seasonal', 65, 'manual_only', null, null, null, false),
  ('summer-meadows', 'Summer Escape', 'seasonal', 65, 'manual_only', null, null, null, false),
  ('monsoon-treks', 'Monsoon Trekking', 'seasonal', 87, 'manual_only', null, null, null, false),
  ('autumn-exploration', 'Autumn Exploration', 'seasonal', 66, 'manual_only', null, null, null, false),
  ('winter-cloud-sea', 'Winter Wonderland', 'seasonal', 74, 'manual_only', null, null, null, false),
  ('himalayan-snow-season', 'Himalayan Snow Season', 'seasonal', 82, 'manual_only', null, null, null, false),
  ('mountain-adventure-season', 'Mountain Adventure Season', 'seasonal', 68, 'manual_only', null, null, null, false),
  ('international-travel-season', 'International Travel Season', 'seasonal', 77, 'manual_only', null, null, null, false),
  ('world-tourism-day', 'World Tourism Day', 'tourism_campaigns', 78, 'annual_fixed', 9, 26, 3, true),
  ('world-environment-day', 'World Environment Day', 'tourism_campaigns', 77, 'annual_fixed', 6, 4, 3, true),
  ('earth-day', 'Earth Day', 'tourism_campaigns', 76, 'annual_fixed', 4, 21, 3, true),
  ('international-mountain-day', 'International Mountain Day', 'tourism_campaigns', 79, 'annual_fixed', 12, 10, 3, true),
  ('womens-day-trekking', 'Women''s Day Special Trekking', 'tourism_campaigns', 78, 'annual_fixed', 3, 6, 4, true),
  ('long-weekend-escape', 'Long Weekend Adventure Escape', 'tourism_campaigns', 74, 'manual_only', null, null, null, false),
  ('monsoon-waterfall-season', 'Monsoon Waterfall Season', 'tourism_campaigns', 75, 'manual_only', null, null, null, false),
  ('sunrise-trek-campaign', 'Sunrise Trek Campaign', 'tourism_campaigns', 73, 'manual_only', null, null, null, false),
  ('wildlife-nature-week', 'Wildlife & Nature Week', 'tourism_campaigns', 74, 'manual_only', null, null, null, false),
  ('anniversary-special', 'Anthariksha Trekkers Anniversary', 'tourism_campaigns', 85, 'manual_only', null, null, null, false)
on conflict (slug) do nothing;
-- END GENERATED CALENDAR SEED

-- ── 3. INTERNAL HELPERS (no public execute) ─────────────────────────────────
create or replace function public._theme_iso(p_ts timestamptz)
returns text
language sql
stable
strict
set search_path = pg_catalog, pg_temp
as $$
  select to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

create or replace function public._theme_display_name(p_slug text)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(
    (select t.name from public.site_themes t where t.slug = p_slug),
    (select c.name from public.site_theme_calendar c where c.slug = p_slug),
    case when p_slug = 'forest-standard' then 'Anthariksha Forest Standard' end,
    nullif(p_slug, ''),
    'Theme');
$$;

-- Every candidate window: explicit schedules, time-boxed activations and
-- calendar occurrences (IST midnight + N days; confirmed dates as entered).
-- Hours, not days, so the maths never depends on the session time zone.
create or replace function public._site_theme_windows(p_now timestamptz)
returns table (slug text, priority integer, rank integer, source text, starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select t.slug, t.priority, 0, case when t.status = 'scheduled' then 'scheduled' else 'activation' end, t.starts_at, t.ends_at
  from public.site_themes t
  where t.slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'
    and public._valid_theme_tokens(t.tokens)
    and ((t.status = 'scheduled' and t.starts_at is not null and t.ends_at is not null and t.ends_at > t.starts_at)
      -- an activation counts only when it is time-boxed (no permanent override)
      or (t.status = 'active' and t.is_active = true and t.ends_at is not null))
  union all
  select c.slug, c.priority, 1, 'calendar',
         (make_date(y.y, c.month, c.day)::timestamp at time zone 'Asia/Kolkata'),
         ((make_date(y.y, c.month, c.day) + c.duration_days)::timestamp at time zone 'Asia/Kolkata')
  from public.site_theme_calendar c
  cross join generate_series(
    extract(year from ((p_now - interval '1440 hours') at time zone 'Asia/Kolkata'))::integer - 1,
    extract(year from ((p_now + interval '9600 hours') at time zone 'Asia/Kolkata'))::integer + 1) as y(y)
  where c.enabled and c.rule = 'annual_fixed'
  union all
  select d.slug, c.priority, 1, 'calendar', d.starts_at, d.ends_at
  from public.site_theme_event_dates d
  join public.site_theme_calendar c on c.slug = d.slug
  where c.enabled and c.rule = 'confirmed_dates';
$$;

-- The decision. Same precedence as src/lib/themeSchedule.js:
--   manual (inside its window) → paused (default) → highest priority window
--   (ties: explicit before calendar, later start, slug A→Z) → default.
create or replace function public._resolve_site_theme(p_now timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  s public.site_theme_settings%rowtype;
  v_manual_valid boolean;
  v_manual boolean;
  v_paused boolean;
  w record;
  v_has_win boolean;
  v_next timestamptz;
  v_eff jsonb;
begin
  select * into s from public.site_theme_settings where id = 1;
  v_manual_valid := coalesce(s.mode = 'manual' and s.manual_slug is not null and s.manual_expires_at is not null, false);
  v_manual := v_manual_valid and coalesce(s.manual_starts_at, '-infinity'::timestamptz) <= p_now and p_now < s.manual_expires_at;
  v_paused := coalesce(s.auto_paused_until > p_now, false);

  select x.slug, x.priority, x.source, x.starts_at, x.ends_at into w
  from public._site_theme_windows(p_now) x
  where (x.starts_at is null or x.starts_at <= p_now) and p_now < x.ends_at
  order by x.priority desc, x.rank asc, x.starts_at desc nulls last, x.slug collate "C" asc
  limit 1;
  v_has_win := found;

  with win as (select * from public._site_theme_windows(p_now))
  select min(z.b) into v_next
  from (
    select win.starts_at as b from win
    union all select win.ends_at from win
    union all select s.manual_expires_at where v_manual_valid
    union all select s.manual_starts_at where v_manual_valid
    union all select s.auto_paused_until
  ) z
  where z.b > p_now and z.b <= p_now + interval '9600 hours';

  if v_manual then
    v_eff := jsonb_build_object('slug', s.manual_slug, 'source', 'manual', 'starts_at', public._theme_iso(s.manual_starts_at),
                                'ends_at', public._theme_iso(s.manual_expires_at), 'priority', 100);
  elsif v_paused then
    v_eff := jsonb_build_object('slug', 'forest-standard', 'source', 'paused', 'starts_at', null,
                                'ends_at', public._theme_iso(s.auto_paused_until), 'priority', 0);
  elsif v_has_win then
    v_eff := jsonb_build_object('slug', w.slug, 'source', w.source, 'starts_at', public._theme_iso(w.starts_at),
                                'ends_at', public._theme_iso(w.ends_at), 'priority', w.priority);
  else
    v_eff := jsonb_build_object('slug', 'forest-standard', 'source', 'default', 'starts_at', null, 'ends_at', null, 'priority', 0);
  end if;
  return jsonb_build_object('mode', coalesce(s.mode, 'automatic'), 'effective', v_eff, 'next_change_at', public._theme_iso(v_next));
end;
$$;

create or replace function public._theme_settings_json()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
      select jsonb_build_object('mode', s.mode, 'manual_slug', s.manual_slug,
        'manual_starts_at', public._theme_iso(s.manual_starts_at), 'manual_expires_at', public._theme_iso(s.manual_expires_at),
        'manual_reason', s.manual_reason, 'auto_paused_until', public._theme_iso(s.auto_paused_until))
      from public.site_theme_settings s where s.id = 1), '{}'::jsonb)
    || jsonb_build_object('effective_slug', public._resolve_site_theme(now()) #>> '{effective,slug}');
$$;

-- Canonical Theme Payload Validator (unified schema across Steps 20, 37 & 41)
-- Ensures all canonical theme payload fields save cleanly while rejecting truly
-- unknown keys with the exact offending field names in the error message.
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

-- Copies the saved draft into site_themes as the theme's published content.
-- A theme on a schedule keeps its window; an archived / disabled / draft row
-- becomes 'published'. Returns the theme name.
create or replace function public._publish_theme_from_draft(p_slug text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_p jsonb := public._theme_draft_for_live(p_slug);
begin
  insert into public.site_themes (
    slug, name, occasion, category, priority, description, tokens, sanitized_css,
    hero_image_override, banner_message, experience_config, recurrence_rule,
    date_confirmed, timezone, status, is_active, created_by, updated_at, last_error
  )
  values (
    p_slug, btrim(v_p ->> 'name'),
    coalesce(nullif(v_p ->> 'occasion', ''), 'custom'),
    coalesce(nullif(v_p ->> 'category', ''), 'seasonal'),
    greatest(0, least(100, coalesce((v_p ->> 'priority')::integer, 50))),
    coalesce(v_p ->> 'description', ''),
    v_p -> 'tokens',
    coalesce(v_p ->> 'sanitized_css', ''),
    nullif(v_p ->> 'hero_image_override', ''),
    coalesce(v_p ->> 'banner_message', ''),
    coalesce(v_p -> 'experience_config', '{}'::jsonb),
    v_p -> 'recurrence_rule',
    coalesce((v_p ->> 'date_confirmed')::boolean, true),
    'Asia/Kolkata', 'published', false, auth.uid(), now(), null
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
        status = case when public.site_themes.status in ('archived', 'disabled', 'draft') then 'published' else public.site_themes.status end,
        updated_at = now(),
        last_error = null;
  return btrim(v_p ->> 'name');
end;
$$;

revoke all on function public._theme_iso(timestamptz) from public, anon, authenticated;
revoke all on function public._theme_display_name(text) from public, anon, authenticated;
revoke all on function public._site_theme_windows(timestamptz) from public, anon, authenticated;
revoke all on function public._resolve_site_theme(timestamptz) from public, anon, authenticated;
revoke all on function public._theme_settings_json() from public, anon, authenticated;
revoke all on function public._publish_theme_from_draft(text) from public, anon, authenticated;

-- One-time conversion: a permanent activation (no end) becomes a 14-day manual
-- override, so the site looks the same right after this migration.
do $$
declare
  v_row record;
  v_count integer := 0;
begin
  select t.slug, t.name into v_row
  from public.site_themes t
  where t.status = 'active' and t.is_active = true and t.ends_at is null
  order by t.priority desc, coalesce(t.activated_at, t.updated_at) desc
  limit 1;
  if found then
    update public.site_theme_settings
      set mode = 'manual', manual_slug = v_row.slug, manual_starts_at = null,
          manual_expires_at = now() + interval '14 days',
          manual_reason = 'Converted from a permanent activation by step 41', updated_at = now()
    where id = 1 and mode = 'automatic';
    update public.site_themes set status = 'published', is_active = false, updated_at = now()
    where status = 'active' and is_active = true and ends_at is null;
    get diagnostics v_count = row_count;
    perform public._record_theme_history(v_row.slug, v_row.name, 'manual_override', 'migration', null, 100, now(), now() + interval '14 days', null,
      jsonb_build_object('converted_permanent_activations', v_count,
                         'note', 'Permanent activation replaced by a 14-day manual override; the site then returns to automatic.'));
    raise notice 'STEP41_CONVERTED_PERMANENT_ACTIVATION: % became a 14-day manual override.', v_row.slug;
  else
    raise notice 'STEP41_NO_PERMANENT_ACTIVATION: nothing to convert.';
  end if;
end $$;

-- ── 4. PUBLIC STATE (read-only, server clock) ───────────────────────────────
create or replace function public.get_site_theme_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_res jsonb := public._resolve_site_theme(v_now);
  v_slug text := v_res #>> '{effective,slug}';
  s public.site_theme_settings%rowtype;
  v_row jsonb;
  v_cal jsonb;
begin
  select * into s from public.site_theme_settings where id = 1;
  -- Only the public fields of the theme that is live now.
  select to_jsonb(x) into v_row
  from (
    select t.slug, t.name, t.occasion, t.category, t.priority, t.description, t.tokens, t.sanitized_css,
           t.hero_image_override, t.banner_message, t.experience_config, t.recurrence_rule, t.date_confirmed,
           t.timezone, t.starts_at, t.ends_at, t.status, t.is_active, t.updated_at, t.activated_at
    from public.site_themes t
    where t.slug = v_slug and t.status in ('active', 'scheduled', 'published') and public._valid_theme_tokens(t.tokens)
    limit 1
  ) x;
  -- The calendar (public festival dates) so the browser can paint the right
  -- theme before this answer arrives on the next visit.
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', c.slug, 'name', c.name, 'category', c.category, 'priority', c.priority, 'rule', c.rule,
           'month', c.month, 'day', c.day, 'duration_days', c.duration_days, 'enabled', c.enabled,
           'dates', coalesce((
             select jsonb_agg(jsonb_build_object('starts_at', public._theme_iso(d.starts_at), 'ends_at', public._theme_iso(d.ends_at)) order by d.starts_at)
             from public.site_theme_event_dates d
             where d.slug = c.slug and d.ends_at > v_now - interval '1 day' and d.starts_at < v_now + interval '400 days'
           ), '[]'::jsonb)) order by c.slug), '[]'::jsonb)
  into v_cal
  from public.site_theme_calendar c;

  return jsonb_build_object(
    'server_now', public._theme_iso(v_now),
    'timezone', 'Asia/Kolkata',
    'mode', coalesce(s.mode, 'automatic'),
    'manual', case when s.mode = 'manual' then jsonb_build_object(
                'slug', s.manual_slug, 'starts_at', public._theme_iso(s.manual_starts_at), 'expires_at', public._theme_iso(s.manual_expires_at)) end,
    'auto_paused_until', case when s.auto_paused_until > v_now then public._theme_iso(s.auto_paused_until) end,
    'effective', v_res -> 'effective',
    'next_change_at', v_res -> 'next_change_at',
    'calendar', v_cal,
    'theme_row', v_row
  );
end;
$$;
revoke all on function public.get_site_theme_state() from public;
grant execute on function public.get_site_theme_state() to anon, authenticated;

-- Step 37's resolver now gives the same answer as everything else.
create or replace function public.get_effective_site_theme(p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select (x.r -> 'effective')
         || jsonb_build_object('name', public._theme_display_name(x.r #>> '{effective,slug}'),
                               'status', x.r #>> '{effective,source}', 'mode', x.r ->> 'mode',
                               'next_change_at', x.r -> 'next_change_at', 'timezone', 'Asia/Kolkata')
  from (select public._resolve_site_theme(coalesce(p_now, now())) as r) x;
$$;

-- ── 5. ADMIN RPCs: super administrator + step-up MFA + audit + history ──────
create or replace function public.admin_publish_site_theme(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_name text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can publish a theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  v_name := public._publish_theme_from_draft(p_slug);
  perform public._record_theme_history(p_slug, v_name, 'published', 'admin', null, null, null, null, null, '{}'::jsonb);
  perform public._audit('theme.publish', 'site_themes', p_slug, 'success', '{}'::jsonb);
  return jsonb_build_object('ok', true, 'slug', p_slug, 'status',
    (select status from public.site_themes where slug = p_slug));
end;
$$;

create or replace function public.admin_set_theme_manual_override(
  p_slug text,
  p_expires_at timestamptz,
  p_starts_at timestamptz default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_prev jsonb;
  v_name text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can activate a theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{0,62}$' then
    raise exception 'Choose a valid theme.' using errcode = '22023';
  end if;
  if p_expires_at is null then
    raise exception 'Manual activation needs an expiry date and time — there are no permanent overrides.' using errcode = '22023';
  end if;
  if p_expires_at <= v_now then
    raise exception 'The expiry must be in the future.' using errcode = '22023';
  end if;
  if p_expires_at > v_now + interval '90 days' then
    raise exception 'Manual activation can last at most 90 days.' using errcode = '22023';
  end if;
  if p_starts_at is not null and p_starts_at < v_now - interval '5 minutes' then
    raise exception 'The start cannot be in the past.' using errcode = '22023';
  end if;
  if p_starts_at is not null and p_starts_at >= p_expires_at then
    raise exception 'The start must be before the expiry.' using errcode = '22023';
  end if;
  if v_reason is not null and (char_length(v_reason) > 200 or v_reason ~ '[<>]') then
    raise exception 'The note must be 200 plain characters or fewer.' using errcode = '22023';
  end if;
  if exists (select 1 from public.site_themes where slug = p_slug and status = 'disabled')
     and not exists (select 1 from public.site_theme_drafts where slug = p_slug) then
    raise exception 'This theme is disabled. Restore it or save a corrected draft first.' using errcode = '22023';
  end if;

  -- Content the public will see: the saved draft (published now), else the
  -- already-published row, else the built-in catalogue design.
  if p_slug <> 'forest-standard' then
    if exists (select 1 from public.site_theme_drafts where slug = p_slug) then
      v_name := public._publish_theme_from_draft(p_slug);
    elsif not exists (select 1 from public.site_theme_calendar where slug = p_slug)
      and not exists (select 1 from public.site_themes where slug = p_slug and status in ('active', 'scheduled', 'published')
                        and public._valid_theme_tokens(tokens)) then
      raise exception 'Save a draft of this theme first.' using errcode = '22023';
    end if;
  end if;

  v_prev := public._theme_settings_json();
  update public.site_theme_settings
    set mode = 'manual', manual_slug = p_slug, manual_starts_at = p_starts_at, manual_expires_at = p_expires_at,
        manual_reason = v_reason, updated_at = v_now, updated_by = auth.uid()
  where id = 1;
  v_name := coalesce(v_name, public._theme_display_name(p_slug));
  perform public._record_theme_history(p_slug, v_name, 'manual_override', 'admin', v_prev ->> 'effective_slug', 100,
    coalesce(p_starts_at, v_now), p_expires_at, null, jsonb_build_object('previous_settings', v_prev, 'reason', v_reason));
  perform public._audit('theme.manual_override', 'site_theme_settings', p_slug, 'success',
    jsonb_strip_nulls(jsonb_build_object('starts_at', p_starts_at, 'expires_at', p_expires_at, 'previous', v_prev ->> 'effective_slug')));
  return jsonb_build_object('ok', true, 'mode', 'manual', 'slug', p_slug,
    'starts_at', public._theme_iso(p_starts_at), 'expires_at', public._theme_iso(p_expires_at));
end;
$$;

-- Existing Theme Studio "Activate" keeps its name and arguments, but is now a
-- time-boxed manual override: an expiry is required.
create or replace function public.admin_activate_site_theme(p_slug text, p_ends_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can make a theme live.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_ends_at is null then
    raise exception 'Manual activation needs an Expiration End (at most 90 days ahead). Permanent overrides are not allowed; use Schedule or the automatic calendar.' using errcode = '22023';
  end if;
  return public.admin_set_theme_manual_override(p_slug, p_ends_at, null, 'Activated from the Theme Studio');
end;
$$;

create or replace function public.admin_return_theme_to_automatic(p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_prev jsonb;
  v_res jsonb;
  v_slug text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can change the theme mode.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  v_prev := public._theme_settings_json();
  update public.site_theme_settings
    set mode = 'automatic', manual_slug = null, manual_starts_at = null, manual_expires_at = null,
        manual_reason = null, auto_paused_until = null, updated_at = now(), updated_by = auth.uid()
  where id = 1;
  v_res := public._resolve_site_theme(now());
  v_slug := v_res #>> '{effective,slug}';
  perform public._record_theme_history(v_slug, public._theme_display_name(v_slug), 'returned_to_automatic', 'admin',
    v_prev ->> 'effective_slug', (v_res #>> '{effective,priority}')::integer, null, null, null,
    jsonb_strip_nulls(jsonb_build_object('previous_settings', v_prev, 'reason', left(p_reason, 200))));
  perform public._audit('theme.return_to_automatic', 'site_theme_settings', v_slug, 'success',
    jsonb_build_object('previous', v_prev ->> 'effective_slug'));
  return jsonb_build_object('ok', true, 'mode', 'automatic', 'effective', v_res -> 'effective');
end;
$$;

create or replace function public.admin_pause_automatic_themes(p_until timestamptz, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_prev jsonb;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can pause automatic themes.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  if p_until is null or p_until <= now() then
    raise exception 'Choose when automatic themes should resume (a future date and time).' using errcode = '22023';
  end if;
  if p_until > now() + interval '30 days' then
    raise exception 'Automatic themes can be paused for at most 30 days.' using errcode = '22023';
  end if;
  v_prev := public._theme_settings_json();
  update public.site_theme_settings set auto_paused_until = p_until, updated_at = now(), updated_by = auth.uid() where id = 1;
  perform public._record_theme_history('forest-standard', 'Anthariksha Forest Standard', 'paused', 'admin',
    v_prev ->> 'effective_slug', 0, now(), p_until, null,
    jsonb_strip_nulls(jsonb_build_object('previous_settings', v_prev, 'reason', left(p_reason, 200))));
  perform public._audit('theme.pause_automatic', 'site_theme_settings', 'settings', 'success',
    jsonb_build_object('until', p_until));
  return jsonb_build_object('ok', true, 'auto_paused_until', public._theme_iso(p_until));
end;
$$;

create or replace function public.admin_restore_default_theme(p_until timestamptz, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_prev jsonb;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can restore the default theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  if p_until is null or p_until <= now() then
    raise exception 'Choose until when the default theme should show (a future date and time).' using errcode = '22023';
  end if;
  if p_until > now() + interval '30 days' then
    raise exception 'The default theme can be forced for at most 30 days; automatic themes then resume.' using errcode = '22023';
  end if;
  v_prev := public._theme_settings_json();
  update public.site_theme_settings
    set mode = 'automatic', manual_slug = null, manual_starts_at = null, manual_expires_at = null, manual_reason = null,
        auto_paused_until = p_until, updated_at = now(), updated_by = auth.uid()
  where id = 1;
  perform public._record_theme_history('forest-standard', 'Anthariksha Forest Standard', 'default_restored', 'admin',
    v_prev ->> 'effective_slug', 0, now(), p_until, null,
    jsonb_strip_nulls(jsonb_build_object('previous_settings', v_prev, 'reason', left(p_reason, 200))));
  perform public._audit('theme.restore_default', 'site_theme_settings', 'forest-standard', 'success',
    jsonb_build_object('until', p_until, 'previous', v_prev ->> 'effective_slug'));
  return jsonb_build_object('ok', true, 'mode', 'automatic', 'auto_paused_until', public._theme_iso(p_until));
end;
$$;

create or replace function public.admin_update_theme_calendar_entry(
  p_slug text,
  p_enabled boolean,
  p_priority integer,
  p_rule text default null,
  p_month integer default null,
  p_day integer default null,
  p_duration_days integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.site_theme_calendar%rowtype;
  v_exists boolean;
  v_rule text;
  v_month integer;
  v_day integer;
  v_dur integer;
  v_max_day integer;
  v_name text;
  v_cat text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can change the festival calendar.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{0,62}$' or p_slug = 'forest-standard' then
    raise exception 'Choose a valid festival theme.' using errcode = '22023';
  end if;
  if p_priority is null or p_priority < 0 or p_priority > 100 then
    raise exception 'Priority must be between 0 and 100.' using errcode = '22023';
  end if;
  select * into c from public.site_theme_calendar where slug = p_slug for update;
  v_exists := found;
  if not v_exists then
    -- A custom theme joins the calendar only once its content exists.
    select coalesce(d.payload ->> 'name', t.name), coalesce(nullif(d.payload ->> 'category', ''), t.category, 'seasonal')
      into v_name, v_cat
    from (select 1) one
    left join public.site_theme_drafts d on d.slug = p_slug
    left join public.site_themes t on t.slug = p_slug;
    if v_name is null then
      raise exception 'Save a draft of this theme first.' using errcode = '22023';
    end if;
    if p_rule is null then
      raise exception 'Choose how this theme repeats: fixed date, confirmed dates or manual only.' using errcode = '22023';
    end if;
  end if;
  v_rule := coalesce(p_rule, c.rule);
  if v_rule not in ('annual_fixed', 'confirmed_dates', 'manual_only') then
    raise exception 'Repeat rule must be annual_fixed, confirmed_dates or manual_only.' using errcode = '22023';
  end if;
  if v_rule = 'annual_fixed' then
    v_month := coalesce(p_month, c.month);
    v_day := coalesce(p_day, c.day);
    v_dur := coalesce(p_duration_days, c.duration_days, 3);
    -- (computed first: PL/pgSQL cannot parse CASE … THEN inside an IF condition)
    v_max_day := case when v_month = 2 then 28 when v_month in (4, 6, 9, 11) then 30 else 31 end;
    if v_month is null or v_day is null or v_month not between 1 and 12 or v_day < 1 or v_day > v_max_day then
      raise exception 'Enter a fixed date that exists every year (29 February is not allowed).' using errcode = '22023';
    end if;
    if v_dur not between 1 and 30 then
      raise exception 'A festival can last 1 to 30 days.' using errcode = '22023';
    end if;
  end if;

  insert into public.site_theme_calendar (slug, name, category, priority, rule, month, day, duration_days, enabled, updated_at, updated_by)
  values (p_slug, left(coalesce(c.name, v_name), 80), coalesce(c.category, regexp_replace(lower(v_cat), '[^a-z0-9_]', '', 'g'), 'seasonal'),
          p_priority, v_rule, v_month, v_day, v_dur, coalesce(p_enabled, true), now(), auth.uid())
  on conflict (slug) do update
    set priority = excluded.priority, rule = excluded.rule, month = excluded.month, day = excluded.day,
        duration_days = excluded.duration_days, enabled = excluded.enabled, updated_at = now(), updated_by = auth.uid();

  perform public._record_theme_history(p_slug, public._theme_display_name(p_slug), 'calendar_updated', 'admin', null, p_priority, null, null, null,
    jsonb_strip_nulls(jsonb_build_object('previous', case when v_exists then to_jsonb(c) end, 'enabled', coalesce(p_enabled, true),
      'rule', v_rule, 'month', v_month, 'day', v_day, 'duration_days', v_dur)));
  perform public._audit('theme.calendar_update', 'site_theme_calendar', p_slug, 'success',
    jsonb_strip_nulls(jsonb_build_object('enabled', coalesce(p_enabled, true), 'priority', p_priority, 'rule', v_rule,
      'month', v_month, 'day', v_day, 'duration_days', v_dur)));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'enabled', coalesce(p_enabled, true), 'priority', p_priority, 'rule', v_rule);
end;
$$;

create or replace function public.admin_confirm_theme_event_dates(
  p_slug text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rule text;
  v_id uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can confirm festival dates.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  select rule into v_rule from public.site_theme_calendar where slug = p_slug;
  if v_rule is null then
    raise exception 'This theme is not in the festival calendar.' using errcode = '22023';
  end if;
  if v_rule <> 'confirmed_dates' then
    raise exception 'Only movable festivals take confirmed dates; change the repeat rule first.' using errcode = '22023';
  end if;
  if p_starts_at is null or p_ends_at is null then
    raise exception 'Enter both the start and the end (IST).' using errcode = '22023';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'The end must be after the start.' using errcode = '22023';
  end if;
  if p_ends_at - p_starts_at > interval '30 days' then
    raise exception 'A festival window can last at most 30 days.' using errcode = '22023';
  end if;
  if p_ends_at <= now() then
    raise exception 'The window has already ended.' using errcode = '22023';
  end if;
  if p_starts_at > now() + interval '400 days' then
    raise exception 'Confirm dates at most 400 days ahead.' using errcode = '22023';
  end if;
  if v_note is not null and (char_length(v_note) > 200 or v_note ~ '[<>]') then
    raise exception 'The note must be 200 plain characters or fewer.' using errcode = '22023';
  end if;
  if exists (select 1 from public.site_theme_event_dates d
             where d.slug = p_slug and tstzrange(d.starts_at, d.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')) then
    raise exception 'These dates overlap dates already confirmed for this festival.' using errcode = '23P01';
  end if;
  insert into public.site_theme_event_dates (slug, starts_at, ends_at, note, confirmed_by)
  values (p_slug, p_starts_at, p_ends_at, v_note, auth.uid())
  returning id into v_id;
  perform public._record_theme_history(p_slug, public._theme_display_name(p_slug), 'dates_confirmed', 'admin', null, null,
    p_starts_at, p_ends_at, null, jsonb_strip_nulls(jsonb_build_object('note', v_note)));
  perform public._audit('theme.dates_confirm', 'site_theme_event_dates', p_slug, 'success',
    jsonb_build_object('starts_at', p_starts_at, 'ends_at', p_ends_at));
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', p_slug,
    'starts_at', public._theme_iso(p_starts_at), 'ends_at', public._theme_iso(p_ends_at));
end;
$$;

create or replace function public.admin_remove_theme_event_date(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.site_theme_event_dates%rowtype;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can remove festival dates.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  delete from public.site_theme_event_dates where id = p_id returning * into d;
  if not found then
    raise exception 'Those festival dates no longer exist.' using errcode = '22023';
  end if;
  perform public._record_theme_history(d.slug, public._theme_display_name(d.slug), 'dates_removed', 'admin', null, null,
    d.starts_at, d.ends_at, null, '{}'::jsonb);
  perform public._audit('theme.dates_remove', 'site_theme_event_dates', d.slug, 'success',
    jsonb_build_object('starts_at', d.starts_at, 'ends_at', d.ends_at));
  return jsonb_build_object('ok', true, 'slug', d.slug);
end;
$$;

-- Roll back = leave manual mode and end any window that is running now
-- (its content is kept). The automatic calendar then decides; use
-- admin_restore_default_theme to force the default theme instead.
create or replace function public.admin_rollback_site_theme()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_prev jsonb;
  v_ended text;
  v_res jsonb;
  v_slug text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can roll back the live theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  v_prev := public._theme_settings_json();
  update public.site_theme_settings
    set mode = 'automatic', manual_slug = null, manual_starts_at = null, manual_expires_at = null,
        manual_reason = null, auto_paused_until = null, updated_at = now(), updated_by = auth.uid()
  where id = 1;
  select string_agg(slug, ', ' order by slug) into v_ended
  from public.site_themes
  where (status = 'active' and is_active = true) or (status = 'scheduled' and starts_at <= now() and now() < ends_at);
  update public.site_themes
    set status = 'published', is_active = false, ends_at = least(coalesce(ends_at, now()), now()), updated_at = now()
  where (status = 'active' and is_active = true) or (status = 'scheduled' and starts_at <= now() and now() < ends_at);
  v_res := public._resolve_site_theme(now());
  v_slug := v_res #>> '{effective,slug}';
  perform public._record_theme_history(v_slug, public._theme_display_name(v_slug), 'rolled_back', 'admin', v_prev ->> 'effective_slug',
    (v_res #>> '{effective,priority}')::integer, null, null, null,
    jsonb_strip_nulls(jsonb_build_object('previous_settings', v_prev, 'ended', v_ended)));
  perform public._audit('theme.rollback', 'site_themes', v_slug, 'success',
    jsonb_strip_nulls(jsonb_build_object('ended', v_ended, 'previous', v_prev ->> 'effective_slug')));
  return jsonb_build_object('ok', true, 'ended', v_ended, 'effective', v_res -> 'effective');
end;
$$;

-- Cancelling a schedule keeps the theme's content ('published').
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
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  select name into v_name from public.site_themes where slug = p_slug;
  update public.site_themes set status = 'published', updated_at = now()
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

-- Archiving / disabling also stops the theme from starting automatically and
-- ends a manual override that shows it. Works for catalogue themes that have
-- no site_themes row yet.
create or replace function public.admin_set_theme_archive_status(p_slug text, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_name text;
  v_rows integer := 0;
  v_cal integer := 0;
  v_n integer := 0;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can archive or restore themes.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  if p_status not in ('archived', 'disabled', 'draft') then
    raise exception 'Target status must be archived, disabled or draft.' using errcode = '22023';
  end if;
  if p_slug = 'forest-standard' then
    raise exception 'Forest Standard default cannot be archived or disabled.' using errcode = '22023';
  end if;
  v_name := public._theme_display_name(p_slug);
  update public.site_themes set status = p_status, is_active = false, updated_at = now() where slug = p_slug;
  get diagnostics v_rows = row_count;
  if p_status in ('archived', 'disabled') then
    update public.site_theme_calendar set enabled = false, updated_at = now(), updated_by = auth.uid()
    where slug = p_slug and enabled;
    get diagnostics v_cal = row_count;
    update public.site_theme_settings
      set mode = 'automatic', manual_slug = null, manual_starts_at = null, manual_expires_at = null,
          manual_reason = null, updated_at = now(), updated_by = auth.uid()
    where id = 1 and mode = 'manual' and manual_slug = p_slug;
    get diagnostics v_n = row_count;
  end if;
  perform public._record_theme_history(
    p_slug, v_name,
    case when p_status = 'draft' then 'restored' else 'archived' end,
    'admin', null, null, null, null, null,
    jsonb_build_object('target_status', p_status, 'calendar_disabled', v_cal > 0, 'stored_row', v_rows > 0, 'manual_override_ended', v_n > 0)
  );
  perform public._audit('theme.archive_status', 'site_themes', p_slug, 'success',
    jsonb_build_object('status', p_status, 'calendar_disabled', v_cal > 0, 'manual_override_ended', v_n > 0));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'status', p_status, 'calendar_disabled', v_cal > 0,
    'manual_override_ended', v_n > 0,
    'note', case when v_rows = 0 then 'Catalogue theme: automatic start disabled; no stored row.' end);
end;
$$;

-- ── 6. HOUSEKEEPING (pg_cron from step 37 calls this every 5 minutes) ───────
-- The decision never depends on this job (it is computed on every read); the
-- job only tidies expired windows / overrides and records automatic switches
-- in the activation history.
create or replace function public.sync_scheduled_site_themes(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r record;
  s public.site_theme_settings%rowtype;
  v_expired integer := 0;
  v_res jsonb;
  v_slug text;
begin
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  for r in
    select slug, name, ends_at, priority from public.site_themes
    where (status = 'scheduled' or (status = 'active' and is_active = true)) and ends_at is not null and ends_at <= p_now
  loop
    update public.site_themes set status = 'published', is_active = false, updated_at = p_now where slug = r.slug;
    v_expired := v_expired + 1;
    perform public._record_theme_history(r.slug, r.name, 'auto_deactivated', 'scheduler', null, r.priority, null, r.ends_at, null,
      jsonb_build_object('now_ist', to_char(p_now at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS')));
  end loop;

  select * into s from public.site_theme_settings where id = 1 for update;
  if s.mode = 'manual' and s.manual_expires_at is not null and s.manual_expires_at <= p_now then
    update public.site_theme_settings
      set mode = 'automatic', manual_slug = null, manual_starts_at = null, manual_expires_at = null, manual_reason = null, updated_at = p_now
    where id = 1;
    perform public._record_theme_history(s.manual_slug, public._theme_display_name(s.manual_slug), 'manual_expired', 'scheduler',
      null, 100, s.manual_starts_at, s.manual_expires_at, null, '{}'::jsonb);
  end if;
  if s.auto_paused_until is not null and s.auto_paused_until <= p_now then
    update public.site_theme_settings set auto_paused_until = null, updated_at = p_now where id = 1;
    perform public._record_theme_history('forest-standard', 'Anthariksha Forest Standard', 'pause_expired', 'scheduler',
      null, 0, null, s.auto_paused_until, null, '{}'::jsonb);
  end if;

  v_res := public._resolve_site_theme(p_now);
  v_slug := v_res #>> '{effective,slug}';
  if v_slug is distinct from s.last_effective_slug then
    perform public._record_theme_history(v_slug, public._theme_display_name(v_slug), 'auto_activated', 'scheduler',
      s.last_effective_slug, (v_res #>> '{effective,priority}')::integer,
      (v_res #>> '{effective,starts_at}')::timestamptz, (v_res #>> '{effective,ends_at}')::timestamptz, null,
      jsonb_build_object('source', v_res #>> '{effective,source}',
                         'now_ist', to_char(p_now at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS')));
    update public.site_theme_settings set last_effective_slug = v_slug, last_effective_at = p_now where id = 1;
  end if;
  return jsonb_build_object('ok', true, 'expired_windows', v_expired, 'effective', v_res -> 'effective',
                            'next_change_at', v_res -> 'next_change_at');
end;
$$;

-- ── 7. FUNCTION PRIVILEGES ───────────────────────────────────────────────────
revoke all on function public.admin_publish_site_theme(text) from public, anon, authenticated;
revoke all on function public.admin_set_theme_manual_override(text, timestamptz, timestamptz, text) from public, anon, authenticated;
revoke all on function public.admin_activate_site_theme(text, timestamptz) from public, anon, authenticated;
revoke all on function public.admin_return_theme_to_automatic(text) from public, anon, authenticated;
revoke all on function public.admin_pause_automatic_themes(timestamptz, text) from public, anon, authenticated;
revoke all on function public.admin_restore_default_theme(timestamptz, text) from public, anon, authenticated;
revoke all on function public.admin_update_theme_calendar_entry(text, boolean, integer, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_confirm_theme_event_dates(text, timestamptz, timestamptz, text) from public, anon, authenticated;
revoke all on function public.admin_remove_theme_event_date(uuid) from public, anon, authenticated;
revoke all on function public.admin_rollback_site_theme() from public, anon, authenticated;
revoke all on function public.admin_cancel_site_theme_schedule(text) from public, anon, authenticated;
revoke all on function public.admin_set_theme_archive_status(text, text) from public, anon, authenticated;
grant execute on function public.admin_publish_site_theme(text) to authenticated;
grant execute on function public.admin_set_theme_manual_override(text, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.admin_activate_site_theme(text, timestamptz) to authenticated;
grant execute on function public.admin_return_theme_to_automatic(text) to authenticated;
grant execute on function public.admin_pause_automatic_themes(timestamptz, text) to authenticated;
grant execute on function public.admin_restore_default_theme(timestamptz, text) to authenticated;
grant execute on function public.admin_update_theme_calendar_entry(text, boolean, integer, text, integer, integer, integer) to authenticated;
grant execute on function public.admin_confirm_theme_event_dates(text, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.admin_remove_theme_event_date(uuid) to authenticated;
grant execute on function public.admin_rollback_site_theme() to authenticated;
grant execute on function public.admin_cancel_site_theme_schedule(text) to authenticated;
grant execute on function public.admin_set_theme_archive_status(text, text) to authenticated;
revoke all on function public.sync_scheduled_site_themes(timestamptz) from public, anon, authenticated;
grant execute on function public.sync_scheduled_site_themes(timestamptz) to service_role;

do $$ begin raise notice 'STEP41_OK: seasonal theme automation installed (calendar entries: %).', (select count(*) from public.site_theme_calendar); end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual, staging only — review before running):
--   1. Re-run the function definitions from step 37 (sections 4 and 5) to
--      restore the previous admin_activate_site_theme, admin_rollback_site_theme,
--      admin_cancel_site_theme_schedule, admin_set_theme_archive_status,
--      get_effective_site_theme and sync_scheduled_site_themes.
--   2. update public.site_themes set status = 'archived' where status = 'published';
--      then restore the step 37 status check:
--      alter table public.site_themes drop constraint site_themes_status_v3_chk;
--      alter table public.site_themes add constraint site_themes_status_v2_chk
--        check (status in ('draft','scheduled','active','archived','disabled'));
--   3. drop function public.get_site_theme_state(), public.admin_publish_site_theme(text),
--      public.admin_set_theme_manual_override(text,timestamptz,timestamptz,text),
--      public.admin_return_theme_to_automatic(text), public.admin_pause_automatic_themes(timestamptz,text),
--      public.admin_restore_default_theme(timestamptz,text),
--      public.admin_update_theme_calendar_entry(text,boolean,integer,text,integer,integer,integer),
--      public.admin_confirm_theme_event_dates(text,timestamptz,timestamptz,text),
--      public.admin_remove_theme_event_date(uuid), public._resolve_site_theme(timestamptz),
--      public._site_theme_windows(timestamptz), public._theme_settings_json(),
--      public._publish_theme_from_draft(text), public._theme_display_name(text), public._theme_iso(timestamptz);
--   4. Export, then drop public.site_theme_event_dates, public.site_theme_calendar and
--      public.site_theme_settings (admin data — export first).
--   The website falls back to the step 37 behaviour automatically when
--   get_site_theme_state() is missing (src/lib/theme.js).
-- ============================================================================
