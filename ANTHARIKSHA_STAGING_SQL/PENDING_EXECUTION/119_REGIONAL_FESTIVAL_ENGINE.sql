-- ============================================================================
-- 119_REGIONAL_FESTIVAL_ENGINE.sql
-- TARGET       : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON : Production (nyeuhreixmpajemmhhwb) — DO NOT EXECUTE AUTOMATICALLY
-- PURPOSE      : Optional persistence table & MFA-guarded RPCs for the
--                Karnataka-first Regional Festival & Greeting Engine.
-- PREREQUISITE : Step 41 (Theme Studio scheduler helpers) recommended.
-- SAFETY       : Creates ONLY public.site_regional_festivals + 2 admin RPCs.
--                Zero writes to public.treks, site_themes, bookings, or users.
-- VERIFY WITH  : 119V_REGIONAL_FESTIVAL_VERIFICATION.sql
-- ROLLBACK     : ROLLBACKS/119R_REGIONAL_FESTIVAL_ROLLBACK.sql
-- ============================================================================

begin;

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
    raise exception 'ABORTED (step 119, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;

  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'Safety abort: expected Anthariksha Staging treks (>= 28), found %', v_treks;
  end if;
  if to_regprocedure('public._theme_publisher_ok()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'Safety abort: Step 41 helper functions (_theme_publisher_ok, _require_admin_step_up, _audit) are required before installing 119.';
  end if;
end $$;

create table if not exists public.site_regional_festivals (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  name text not null check (length(name) between 1 and 80 and name !~ '[<>]'),
  local_name text not null check (length(local_name) between 1 and 80 and local_name !~ '[<>]'),
  states text[] not null default array['KA']::text[] check (array_length(states, 1) >= 1),
  region_label text not null default 'Karnataka' check (length(region_label) between 1 and 40),
  language text not null default 'kn' check (length(language) between 2 and 8),
  date_mode text not null default 'lunar_confirm' check (date_mode in ('fixed_annual', 'lunar_confirm', 'explicit')),
  month integer check (month is null or month between 1 and 12),
  day integer check (day is null or day between 1 and 31),
  duration_days integer not null default 3 check (duration_days between 1 and 30),
  start_date date,
  end_date date,
  date_notes text not null default '' check (length(date_notes) <= 240),
  greetings jsonb not null default '[]'::jsonb check (jsonb_typeof(greetings) = 'array'),
  theme_slug text not null default 'forest-standard' check (theme_slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  festival_design text not null default '' check (length(festival_design) <= 64),
  accent_palette jsonb,
  hero_image text check (hero_image is null or hero_image ~ '^/(images)/' or hero_image ~ '^https://'),
  cultural_note text not null default '' check (length(cultural_note) <= 240),
  priority integer not null default 50 check (priority between 0 and 100),
  enabled boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint site_regional_festivals_date_order check (end_date is null or start_date is null or end_date >= start_date)
);

alter table public.site_regional_festivals enable row level security;

drop policy if exists site_regional_festivals_public_read on public.site_regional_festivals;
create policy site_regional_festivals_public_read
  on public.site_regional_festivals
  for select
  to anon, authenticated
  using (enabled = true);

revoke insert, update, delete, truncate on table public.site_regional_festivals from public, anon, authenticated;
grant select on table public.site_regional_festivals to anon, authenticated;

create or replace function public.admin_upsert_site_regional_festival(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id text;
  v_name text;
  v_states text[];
  v_row public.site_regional_festivals%rowtype;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: super administrator role required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  v_id := btrim(coalesce(p_payload->>'id', ''));
  v_name := btrim(coalesce(p_payload->>'name', ''));
  if v_id !~ '^[a-z0-9][a-z0-9-]{1,62}$' then
    raise exception 'Invalid festival id.' using errcode = '22023';
  end if;
  if length(v_name) < 1 or v_name ~ '[<>]' then
    raise exception 'Festival name must be plain text.' using errcode = '22023';
  end if;

  v_states := case
    when jsonb_typeof(p_payload->'states') = 'array' then
      (select array_agg(x) from jsonb_array_elements_text(p_payload->'states') as x)
    else null
  end;
  if v_states is null or array_length(v_states, 1) < 1 then
    raise exception 'At least one state/region is required.' using errcode = '22023';
  end if;

  insert into public.site_regional_festivals (
    id, name, local_name, states, region_label, language,
    date_mode, month, day, duration_days, start_date, end_date, date_notes,
    greetings, theme_slug, festival_design, accent_palette, hero_image,
    cultural_note, priority, enabled, updated_by, updated_at
  ) values (
    v_id,
    left(v_name, 80),
    left(coalesce(nullif(btrim(p_payload->>'local_name'), ''), v_name), 80),
    v_states,
    left(coalesce(nullif(btrim(p_payload->>'region_label'), ''), 'Pan-India'), 40),
    left(coalesce(nullif(btrim(p_payload->>'language'), ''), 'en'), 8),
    coalesce(nullif(p_payload->>'date_mode', ''), 'lunar_confirm'),
    nullif(p_payload->>'month', '')::integer,
    nullif(p_payload->>'day', '')::integer,
    greatest(1, least(30, coalesce(nullif(p_payload->>'duration_days', '')::integer, 3))),
    nullif(p_payload->>'start_date', '')::date,
    nullif(p_payload->>'end_date', '')::date,
    left(coalesce(p_payload->>'date_notes', ''), 240),
    case when jsonb_typeof(p_payload->'greetings') = 'array' then p_payload->'greetings' else '[]'::jsonb end,
    coalesce(nullif(btrim(p_payload->>'theme_slug'), ''), 'forest-standard'),
    left(coalesce(p_payload->>'festival_design', ''), 64),
    p_payload->'accent_palette',
    nullif(btrim(coalesce(p_payload->>'hero_image', '')), ''),
    left(coalesce(p_payload->>'cultural_note', ''), 240),
    greatest(0, least(100, coalesce(nullif(p_payload->>'priority', '')::integer, 50))),
    coalesce((p_payload->>'enabled')::boolean, true),
    auth.uid(),
    now()
  )
  on conflict (id) do update set
    name = excluded.name,
    local_name = excluded.local_name,
    states = excluded.states,
    region_label = excluded.region_label,
    language = excluded.language,
    date_mode = excluded.date_mode,
    month = excluded.month,
    day = excluded.day,
    duration_days = excluded.duration_days,
    start_date = excluded.start_date,
    end_date = excluded.end_date,
    date_notes = excluded.date_notes,
    greetings = excluded.greetings,
    theme_slug = excluded.theme_slug,
    festival_design = excluded.festival_design,
    accent_palette = excluded.accent_palette,
    hero_image = excluded.hero_image,
    cultural_note = excluded.cultural_note,
    priority = excluded.priority,
    enabled = excluded.enabled,
    updated_by = excluded.updated_by,
    updated_at = now()
  returning * into v_row;

  perform public._audit(
    'theme.regional_festival_upsert',
    'site_regional_festivals',
    v_row.id,
    'success',
    pg_catalog.jsonb_build_object('name', v_row.name, 'enabled', v_row.enabled, 'priority', v_row.priority)
  );
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_row.id, 'updated_at', v_row.updated_at);
end $$;

create or replace function public.admin_delete_site_regional_festival(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id text;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: super administrator role required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  v_id := btrim(coalesce(p_id, ''));
  delete from public.site_regional_festivals where id = v_id;
  perform public._audit(
    'theme.regional_festival_delete',
    'site_regional_festivals',
    v_id,
    'success',
    '{}'::jsonb
  );
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id);
end $$;

revoke all on function public.admin_upsert_site_regional_festival(jsonb) from public, anon;
revoke all on function public.admin_delete_site_regional_festival(text) from public, anon;
grant execute on function public.admin_upsert_site_regional_festival(jsonb) to authenticated;
grant execute on function public.admin_delete_site_regional_festival(text) to authenticated;

commit;
