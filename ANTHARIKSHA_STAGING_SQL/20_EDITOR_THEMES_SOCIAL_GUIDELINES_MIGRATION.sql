-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 15, 16 and 17 committed (has_admin_permission, _audit,
--                  _require_admin_step_up). Safe to re-run (idempotent).
-- PURPOSE        :
--   1. Social links: safe-URL / length / icon constraints, created/updated
--      by + timestamps, audit trail, additive cms.* permission policies.
--   2. Theme Studio:
--      - site_theme_drafts (admin-only) so "Save Draft" never touches the live site;
--      - only ONE active theme (partial unique index); duplicates archived;
--      - scheduled themes become publicly visible ONLY inside their window, so
--        schedules start and expire automatically (no cron needed);
--      - go-live / schedule / cancel / rollback only through SECURITY DEFINER
--        RPCs that require a super administrator AND a valid step-up session
--        (_require_admin_step_up) and write the audit log;
--      - CHECK constraints reject unsafe CSS (url(), @import, expression(),
--        javascript:, markup, escapes), invalid colours and non-https images;
--      - direct table writes to site_themes are removed (approval RPCs keep working).
--   3. Trek-specific Do's & Don'ts: trek_guideline_sets, one draft and one
--      published set per trek (unique trek_id + state), FK to treks, trek_id
--      immutable, validated lists (no blanks/duplicates), created/updated/
--      published by + timestamps, audit trail. Public can read PUBLISHED sets
--      only; drafts need treks.edit, publishing needs treks.publish (or the
--      legacy super_admin / content_admin roles).
-- DATA SAFETY    : Additive. The only row change: if more than one theme is
--                  marked active, the most recently updated one stays active and
--                  the others are set to status 'archived' (nothing is deleted).
--                  No trek rows are touched; the 28 treks are asserted at the end.
-- ROLLBACK       : Manual block at end of file.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public.has_admin_role(text[])') is null then
    raise exception 'ABORTED (step 20, zero changes): run 15_ADMIN_IAM_CORE_MIGRATION.sql first.';
  end if;
  if to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 20, zero changes): run 16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql first.';
  end if;
  if to_regprocedure('public.fn_require_publish_permission()') is null then
    raise exception 'ABORTED (step 20, zero changes): run 17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql first.';
  end if;
  if to_regclass('public.site_themes') is null or to_regclass('public.social_links') is null
     or to_regclass('public.trek_guidelines') is null or to_regclass('public.treks') is null
     or to_regclass('public.privileged_sessions') is null then
    raise exception 'ABORTED (step 20, zero changes): a required Stage 1/6 table is missing.';
  end if;
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 20, zero changes): expected 28 treks, found %.', (select count(*) from public.treks);
  end if;
end $$;

-- ── 1. SHARED HELPERS ────────────────────────────────────────────────────────
-- Server-set created/updated metadata (clients cannot forge it).
create or replace function public._editor_touch()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  else
    new.created_at := now();
    new.created_by := auth.uid();
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function public._editor_touch() from public, anon, authenticated;

-- Audit every admin change (tg_argv[0] = action prefix, tg_argv[1] = id column).
create or replace function public._editor_audit()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if auth.uid() is not null then
    perform public._audit(
      tg_argv[0] || '.' || lower(tg_op),
      tg_table_name,
      coalesce(v_row ->> tg_argv[1], '?'),
      'success',
      jsonb_strip_nulls(jsonb_build_object('state', v_row ->> 'state', 'platform', v_row ->> 'platform'))
    );
  end if;
  return null;
end;
$$;
revoke all on function public._editor_audit() from public, anon, authenticated;

-- ── 2. SOCIAL LINKS ──────────────────────────────────────────────────────────
alter table public.social_links add column if not exists icon_key text;
alter table public.social_links add column if not exists created_at timestamptz not null default now();
alter table public.social_links add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.social_links add column if not exists updated_by uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'social_links_url_safe' and conrelid = 'public.social_links'::regclass) then
    alter table public.social_links add constraint social_links_url_safe check (
      char_length(url) <= 500
      and url ~ '^(https://[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]<>"''`\\]*)?|tel:\+?[0-9][0-9()-]{5,19}|mailto:[^[:space:][:cntrl:]<>"''`\\@]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})$'
    ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'social_links_platform_chk' and conrelid = 'public.social_links'::regclass) then
    alter table public.social_links add constraint social_links_platform_chk check (platform ~ '^[a-z][a-z0-9_]{1,30}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'social_links_text_chk' and conrelid = 'public.social_links'::regclass) then
    alter table public.social_links add constraint social_links_text_chk check (
      (label is null or (char_length(label) <= 60 and label !~ '[<>]'))
      and (handle is null or (char_length(handle) <= 80 and handle !~ '[<>]'))
      and display_order between 0 and 100000
    ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'social_links_icon_chk' and conrelid = 'public.social_links'::regclass) then
    alter table public.social_links add constraint social_links_icon_chk check (
      icon_key is null or icon_key in ('instagram','youtube','whatsapp','facebook','linkedin','twitter','phone','email','google','website','map','globe','message')
    ) not valid;
  end if;
end $$;

-- Validate against existing rows; a non-compliant legacy row stays readable and
-- the constraint still checks every new write (reported, never fatal).
do $$
declare
  v_c text;
begin
  foreach v_c in array array['social_links_url_safe', 'social_links_platform_chk', 'social_links_text_chk', 'social_links_icon_chk'] loop
    begin
      execute format('alter table public.social_links validate constraint %I', v_c);
    exception when check_violation then
      raise notice 'social_links: existing rows violate % — left NOT VALID; fix those rows in the Social Media editor.', v_c;
    end;
  end loop;
end $$;

create index if not exists social_links_active_order_idx on public.social_links (is_active, display_order);

drop trigger if exists trg_social_links_touch on public.social_links;
create trigger trg_social_links_touch before insert or update on public.social_links
  for each row execute function public._editor_touch();
drop trigger if exists trg_social_links_audit on public.social_links;
create trigger trg_social_links_audit after insert or update or delete on public.social_links
  for each row execute function public._editor_audit('social_link', 'id');

-- Additive permission policies (legacy social_public_read / social_admin_* stay unchanged).
drop policy if exists social_links_perm_select on public.social_links;
create policy social_links_perm_select on public.social_links
  for select to authenticated using ((select public.has_admin_permission('cms', 'view')));
drop policy if exists social_links_perm_insert on public.social_links;
create policy social_links_perm_insert on public.social_links
  for insert to authenticated with check ((select public.has_admin_permission('cms', 'publish')));
drop policy if exists social_links_perm_update on public.social_links;
create policy social_links_perm_update on public.social_links
  for update to authenticated
  using ((select public.has_admin_permission('cms', 'publish')))
  with check ((select public.has_admin_permission('cms', 'publish')));
drop policy if exists social_links_perm_delete on public.social_links;
create policy social_links_perm_delete on public.social_links
  for delete to authenticated using ((select public.has_admin_permission('cms', 'publish')));

-- ── 3. THEME STUDIO ──────────────────────────────────────────────────────────
create or replace function public._valid_theme_tokens(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  k text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return false;
  end if;
  foreach k in array array['primary', 'accent', 'surface', 'sand'] loop
    if jsonb_typeof(p -> k) is distinct from 'string' or (p ->> k) !~ '^#[0-9A-Fa-f]{6}$' then
      return false;
    end if;
  end loop;
  return not exists (select 1 from jsonb_object_keys(p) x where x not in ('primary', 'accent', 'surface', 'sand'));
end;
$$;
revoke all on function public._valid_theme_tokens(jsonb) from public, anon;
grant execute on function public._valid_theme_tokens(jsonb) to authenticated;

create or replace function public._validate_theme_payload(p jsonb)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Theme payload must be an object.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p) k
             where k not in ('name', 'occasion', 'description', 'tokens', 'sanitized_css', 'banner_message', 'hero_image_override')) then
    raise exception 'Theme payload contains an unsupported field.' using errcode = '22023';
  end if;
  if btrim(coalesce(p ->> 'name', '')) = '' or char_length(p ->> 'name') > 80 or (p ->> 'name') ~ '[<>[:cntrl:]]' then
    raise exception 'Theme Title is required (plain text, at most 80 characters).' using errcode = '22023';
  end if;
  if not public._valid_theme_tokens(p -> 'tokens') then
    raise exception 'Theme colours must be four #RRGGBB values: primary, accent, surface, sand.' using errcode = '22023';
  end if;
  if char_length(coalesce(p ->> 'banner_message', '')) > 160 or coalesce(p ->> 'banner_message', '') ~ '[<>[:cntrl:]]' then
    raise exception 'Occasion Banner Message must be plain text, at most 160 characters.' using errcode = '22023';
  end if;
  if char_length(coalesce(p ->> 'description', '')) > 300 then
    raise exception 'Theme description must be at most 300 characters.' using errcode = '22023';
  end if;
  if coalesce(p ->> 'occasion', '') !~ '^[a-z0-9_]{0,40}$' then
    raise exception 'Theme occasion must be lowercase letters, digits or underscores.' using errcode = '22023';
  end if;
  if coalesce(p ->> 'sanitized_css', '') <> '' and (
       char_length(p ->> 'sanitized_css') > 8000
       or (p ->> 'sanitized_css') ~* '(<|>|@|url[[:space:]]*\(|expression[[:space:]]*\(|javascript[[:space:]]*:|vbscript[[:space:]]*:|behavior[[:space:]]*:|-moz-binding|\\)'
     ) then
    raise exception 'Theme CSS contains blocked content (url(), @rules, expression(), javascript:, markup or escapes).' using errcode = '22023';
  end if;
  if coalesce(p ->> 'hero_image_override', '') <> '' and (p ->> 'hero_image_override') !~ '^https://[^[:space:]"''<>\\()]{1,600}$' then
    raise exception 'Theme hero image must be an https:// address.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public._validate_theme_payload(jsonb) from public, anon, authenticated;

alter table public.site_themes add column if not exists activated_at timestamptz;
alter table public.site_themes add column if not exists activated_by uuid references auth.users(id) on delete set null;

-- Exactly one active theme: keep the most recently updated, archive the others.
do $$
declare
  v_n integer;
  v_keep uuid;
begin
  select count(*) into v_n from public.site_themes where is_active = true;
  if v_n > 1 then
    select id into v_keep from public.site_themes where is_active = true order by updated_at desc nulls last, id limit 1;
    update public.site_themes set is_active = false, status = 'archived', updated_at = now()
    where is_active = true and id <> v_keep;
    raise notice 'site_themes: % rows were active; kept "%" active and archived the others (no rows deleted).',
      v_n, (select slug from public.site_themes where id = v_keep);
  end if;
  update public.site_themes set activated_at = updated_at where is_active = true and activated_at is null;
end $$;

create unique index if not exists site_themes_single_active_idx on public.site_themes (is_active) where is_active;
create index if not exists site_themes_schedule_idx on public.site_themes (status, starts_at, ends_at);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'site_themes_window_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_window_chk
      check (starts_at is null or ends_at is null or ends_at > starts_at) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_themes_schedule_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_schedule_chk
      check (status <> 'scheduled' or (starts_at is not null and ends_at is not null)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_themes_content_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_content_chk check (
      (sanitized_css is null or (char_length(sanitized_css) <= 8000
        and sanitized_css !~* '(<|>|@|url[[:space:]]*\(|expression[[:space:]]*\(|javascript[[:space:]]*:|vbscript[[:space:]]*:|behavior[[:space:]]*:|-moz-binding|\\)'))
      and (banner_message is null or (char_length(banner_message) <= 160 and banner_message !~ '[<>]'))
      and (hero_image_override is null or hero_image_override ~ '^https://[^[:space:]"''<>\\()]{1,600}$')
      and (logo_override is null or logo_override ~ '^https://[^[:space:]"''<>\\()]{1,600}$')
    ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'site_themes_tokens_chk' and conrelid = 'public.site_themes'::regclass) then
    alter table public.site_themes add constraint site_themes_tokens_chk check (public._valid_theme_tokens(tokens)) not valid;
  end if;
end $$;

do $$
declare
  v_c text;
begin
  foreach v_c in array array['site_themes_window_chk', 'site_themes_schedule_chk', 'site_themes_content_chk', 'site_themes_tokens_chk'] loop
    begin
      execute format('alter table public.site_themes validate constraint %I', v_c);
    exception when check_violation then
      raise notice 'site_themes: existing rows violate % — left NOT VALID; new writes are still checked.', v_c;
    end;
  end loop;
end $$;

-- Public: the active theme and scheduled themes inside their window only.
drop policy if exists site_themes_public_read on public.site_themes;
create policy site_themes_public_read on public.site_themes
  for select using (
    ((status = 'active' and is_active = true)
      or (status = 'scheduled' and starts_at is not null and ends_at is not null))
    and (starts_at is null or now() >= starts_at)
    and (ends_at is null or now() < ends_at)
  );
-- No direct writes: going live, scheduling and rollback use the step-up RPCs below.
-- (site_themes_admin_read stays; approve_publish_request / restore_content_revision
--  are SECURITY DEFINER and keep working.)
drop policy if exists site_themes_super_write on public.site_themes;
drop policy if exists site_themes_admin_all on public.site_themes;

-- Drafts (never public).
create table if not exists public.site_theme_drafts (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.site_theme_drafts enable row level security;
revoke all on table public.site_theme_drafts from public, anon, authenticated;
grant select, insert, update, delete on table public.site_theme_drafts to authenticated;
grant all on table public.site_theme_drafts to postgres, service_role;

create or replace function public._site_theme_draft_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public._validate_theme_payload(new.payload);
  if tg_op = 'UPDATE' then
    if new.slug is distinct from old.slug then
      raise exception 'A theme draft cannot be renamed.' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  else
    new.created_at := now();
    new.created_by := auth.uid();
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function public._site_theme_draft_guard() from public, anon, authenticated;

drop trigger if exists trg_site_theme_drafts_guard on public.site_theme_drafts;
create trigger trg_site_theme_drafts_guard before insert or update on public.site_theme_drafts
  for each row execute function public._site_theme_draft_guard();
drop trigger if exists trg_site_theme_drafts_audit on public.site_theme_drafts;
create trigger trg_site_theme_drafts_audit after insert or update or delete on public.site_theme_drafts
  for each row execute function public._editor_audit('theme_draft', 'slug');

drop policy if exists site_theme_drafts_admin_select on public.site_theme_drafts;
create policy site_theme_drafts_admin_select on public.site_theme_drafts
  for select to authenticated using (
    (select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('cms', 'view'))
  );
drop policy if exists site_theme_drafts_admin_write on public.site_theme_drafts;
create policy site_theme_drafts_admin_write on public.site_theme_drafts
  for all to authenticated
  using ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('cms', 'edit')))
  with check ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('cms', 'edit')));

-- Who may change the LIVE theme: a super administrator (unchanged from Stage 6).
-- Other editors keep using the dual-approval queue (Revisions & Approvals).
create or replace function public._theme_publisher_ok()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and public.has_admin_role(array['super_admin']);
$$;
revoke all on function public._theme_publisher_ok() from public, anon, authenticated;

create or replace function public._theme_draft_for_live(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_p jsonb;
begin
  select d.payload into v_p from public.site_theme_drafts d where d.slug = p_slug;
  if v_p is null then
    raise exception 'Save a draft of this theme first.' using errcode = '22023';
  end if;
  perform public._validate_theme_payload(v_p);
  return v_p;
end;
$$;
revoke all on function public._theme_draft_for_live(text) from public, anon, authenticated;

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

  select string_agg(slug, ', ') into v_prev from public.site_themes where is_active = true and slug <> p_slug;
  update public.site_themes set is_active = false, status = 'archived', updated_at = now()
  where is_active = true and slug <> p_slug;

  insert into public.site_themes (slug, name, occasion, description, tokens, sanitized_css, hero_image_override,
                                  banner_message, starts_at, ends_at, status, is_active, created_by,
                                  activated_at, activated_by, updated_at)
  values (p_slug, btrim(v_p ->> 'name'), coalesce(nullif(v_p ->> 'occasion', ''), 'custom'), coalesce(v_p ->> 'description', ''),
          v_p -> 'tokens', coalesce(v_p ->> 'sanitized_css', ''), nullif(v_p ->> 'hero_image_override', ''),
          coalesce(v_p ->> 'banner_message', ''), null, p_ends_at, 'active', true, v_uid, now(), v_uid, now())
  on conflict (slug) do update
    set name = excluded.name, occasion = excluded.occasion, description = excluded.description,
        tokens = excluded.tokens, sanitized_css = excluded.sanitized_css,
        hero_image_override = excluded.hero_image_override, banner_message = excluded.banner_message,
        starts_at = null, ends_at = excluded.ends_at, status = 'active', is_active = true,
        activated_at = now(), activated_by = v_uid, updated_at = now();

  perform public._audit('theme.activate', 'site_themes', p_slug, 'success',
                        jsonb_strip_nulls(jsonb_build_object('ends_at', p_ends_at, 'replaced', v_prev)));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'ends_at', p_ends_at);
end;
$$;

create or replace function public.admin_schedule_site_theme(p_slug text, p_starts_at timestamptz, p_ends_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_p jsonb;
  v_conflict text;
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

  select string_agg(format('%s (%s to %s IST)', t.name,
                           to_char(t.starts_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI'),
                           to_char(t.ends_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI')), '; ')
  into v_conflict
  from public.site_themes t
  where t.status = 'scheduled' and t.slug <> p_slug
    and tstzrange(t.starts_at, t.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)');
  if v_conflict is not null then
    raise exception 'These dates overlap another scheduled theme: %.', v_conflict using errcode = '23P01';
  end if;

  insert into public.site_themes (slug, name, occasion, description, tokens, sanitized_css, hero_image_override,
                                  banner_message, starts_at, ends_at, status, is_active, created_by, updated_at)
  values (p_slug, btrim(v_p ->> 'name'), coalesce(nullif(v_p ->> 'occasion', ''), 'custom'), coalesce(v_p ->> 'description', ''),
          v_p -> 'tokens', coalesce(v_p ->> 'sanitized_css', ''), nullif(v_p ->> 'hero_image_override', ''),
          coalesce(v_p ->> 'banner_message', ''), p_starts_at, p_ends_at, 'scheduled', false, v_uid, now())
  on conflict (slug) do update
    set name = excluded.name, occasion = excluded.occasion, description = excluded.description,
        tokens = excluded.tokens, sanitized_css = excluded.sanitized_css,
        hero_image_override = excluded.hero_image_override, banner_message = excluded.banner_message,
        starts_at = p_starts_at, ends_at = p_ends_at, status = 'scheduled', is_active = false,
        activated_at = null, activated_by = null, updated_at = now();

  perform public._audit('theme.schedule', 'site_themes', p_slug, 'success',
                        jsonb_build_object('starts_at', p_starts_at, 'ends_at', p_ends_at));
  return jsonb_build_object('ok', true, 'slug', p_slug, 'starts_at', p_starts_at, 'ends_at', p_ends_at);
end;
$$;

create or replace function public.admin_cancel_site_theme_schedule(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n integer;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can cancel a theme schedule.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  update public.site_themes set status = 'archived', updated_at = now()
  where slug = p_slug and status = 'scheduled';
  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception 'That theme has no schedule to cancel.' using errcode = '22023';
  end if;
  perform public._audit('theme.cancel_schedule', 'site_themes', p_slug, 'success', '{}'::jsonb);
  return jsonb_build_object('ok', true, 'slug', p_slug);
end;
$$;

-- Back to the built-in Anthariksha Forest Standard: deactivates the live theme and
-- ends any schedule that is running now. Future schedules are kept.
create or replace function public.admin_rollback_site_theme()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_active integer;
  v_running integer;
begin
  if not public._theme_publisher_ok() then
    raise exception 'Permission denied: only a super administrator can roll back the live theme.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));
  update public.site_themes set is_active = false, status = 'archived', updated_at = now() where is_active = true;
  get diagnostics v_active = row_count;
  update public.site_themes set status = 'archived', updated_at = now()
  where status = 'scheduled' and starts_at <= now() and ends_at > now();
  get diagnostics v_running = row_count;
  perform public._audit('theme.rollback_default', 'site_themes', 'forest-standard', 'success',
                        jsonb_build_object('deactivated', v_active, 'ended_running_schedules', v_running));
  return jsonb_build_object('ok', true, 'deactivated', v_active, 'ended_running_schedules', v_running);
end;
$$;

revoke all on function public.admin_activate_site_theme(text, timestamptz) from public, anon;
revoke all on function public.admin_schedule_site_theme(text, timestamptz, timestamptz) from public, anon;
revoke all on function public.admin_cancel_site_theme_schedule(text) from public, anon;
revoke all on function public.admin_rollback_site_theme() from public, anon;
grant execute on function public.admin_activate_site_theme(text, timestamptz) to authenticated;
grant execute on function public.admin_schedule_site_theme(text, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_cancel_site_theme_schedule(text) to authenticated;
grant execute on function public.admin_rollback_site_theme() to authenticated;

-- ── 4. TREK-SPECIFIC DO'S & DON'TS ───────────────────────────────────────────
create or replace function public._valid_guideline_list(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n integer;
  v_distinct integer;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 30 then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'string') then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements_text(p) t
             where char_length(btrim(t)) not between 1 and 240 or t ~ '[<>]') then
    return false;
  end if;
  select count(*), count(distinct lower(regexp_replace(btrim(t), '[[:space:]]+', ' ', 'g')))
  into v_n, v_distinct
  from jsonb_array_elements_text(p) t;
  return v_n = v_distinct;
end;
$$;
revoke all on function public._valid_guideline_list(jsonb) from public, anon;
grant execute on function public._valid_guideline_list(jsonb) to authenticated;

create table if not exists public.trek_guideline_sets (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  state text not null check (state in ('draft', 'published')),
  intro_note text check (intro_note is null or (char_length(intro_note) <= 400 and intro_note !~ '[<>]')),
  dos jsonb not null default '[]'::jsonb check (public._valid_guideline_list(dos)),
  donts jsonb not null default '[]'::jsonb check (public._valid_guideline_list(donts)),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  constraint trek_guideline_sets_trek_state_key unique (trek_id, state),
  constraint trek_guideline_sets_publish_nonempty
    check (state <> 'published' or jsonb_array_length(dos) + jsonb_array_length(donts) > 0)
);
comment on table public.trek_guideline_sets is
  'Trek-specific Do''s & Don''ts. One draft and one published set per trek. Treks without a published set show public.trek_guidelines (id 1).';

alter table public.trek_guideline_sets enable row level security;
revoke all on table public.trek_guideline_sets from public, anon, authenticated;
grant select on table public.trek_guideline_sets to anon, authenticated;
grant insert, update, delete on table public.trek_guideline_sets to authenticated;
grant all on table public.trek_guideline_sets to postgres, service_role;

create or replace function public._trek_guideline_sets_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    if new.trek_id is distinct from old.trek_id or new.state is distinct from old.state then
      raise exception 'A guideline set cannot be moved to another trek or state.' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  else
    new.created_at := now();
    new.created_by := auth.uid();
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  if new.state = 'published' then
    new.published_at := now();
    new.published_by := auth.uid();
  else
    new.published_at := null;
    new.published_by := null;
  end if;
  return new;
end;
$$;
revoke all on function public._trek_guideline_sets_guard() from public, anon, authenticated;

drop trigger if exists trg_trek_guideline_sets_guard on public.trek_guideline_sets;
create trigger trg_trek_guideline_sets_guard before insert or update on public.trek_guideline_sets
  for each row execute function public._trek_guideline_sets_guard();
drop trigger if exists trg_trek_guideline_sets_audit on public.trek_guideline_sets;
create trigger trg_trek_guideline_sets_audit after insert or update or delete on public.trek_guideline_sets
  for each row execute function public._editor_audit('trek_guidelines', 'trek_id');

drop policy if exists tgs_public_read on public.trek_guideline_sets;
create policy tgs_public_read on public.trek_guideline_sets
  for select using (state = 'published');
drop policy if exists tgs_admin_read on public.trek_guideline_sets;
create policy tgs_admin_read on public.trek_guideline_sets
  for select to authenticated using (
    (select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'view'))
  );

drop policy if exists tgs_draft_insert on public.trek_guideline_sets;
create policy tgs_draft_insert on public.trek_guideline_sets
  for insert to authenticated with check (
    state = 'draft' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'edit')))
  );
drop policy if exists tgs_draft_update on public.trek_guideline_sets;
create policy tgs_draft_update on public.trek_guideline_sets
  for update to authenticated
  using (state = 'draft' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'edit'))))
  with check (state = 'draft' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'edit'))));
drop policy if exists tgs_draft_delete on public.trek_guideline_sets;
create policy tgs_draft_delete on public.trek_guideline_sets
  for delete to authenticated using (
    state = 'draft' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'edit')))
  );

drop policy if exists tgs_published_insert on public.trek_guideline_sets;
create policy tgs_published_insert on public.trek_guideline_sets
  for insert to authenticated with check (
    state = 'published' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'publish')))
  );
drop policy if exists tgs_published_update on public.trek_guideline_sets;
create policy tgs_published_update on public.trek_guideline_sets
  for update to authenticated
  using (state = 'published' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'publish'))))
  with check (state = 'published' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'publish'))));
drop policy if exists tgs_published_delete on public.trek_guideline_sets;
create policy tgs_published_delete on public.trek_guideline_sets
  for delete to authenticated using (
    state = 'published' and ((select public.has_admin_role(array['super_admin', 'content_admin'])) or (select public.has_admin_permission('treks', 'publish')))
  );

-- ── 5. POST-CONDITIONS (abort the whole transaction if any fails) ────────────
do $$
begin
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 20): expected 28 treks.';
  end if;
  if (select count(*) from public.site_themes where is_active = true) > 1 then
    raise exception 'ABORTED (step 20): more than one active theme.';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_themes' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')) then
    raise exception 'ABORTED (step 20): a direct write policy remains on site_themes.';
  end if;
  if has_table_privilege('anon', 'public.site_theme_drafts', 'SELECT') then
    raise exception 'ABORTED (step 20): anon can read theme drafts.';
  end if;
  if has_function_privilege('anon', 'public.admin_activate_site_theme(text,timestamptz)', 'EXECUTE')
     or has_function_privilege('anon', 'public.admin_rollback_site_theme()', 'EXECUTE') then
    raise exception 'ABORTED (step 20): anon can call a theme RPC.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'trek_guideline_sets') <> 8 then
    raise exception 'ABORTED (step 20): trek_guideline_sets policies incomplete.';
  end if;
  raise notice 'STEP20_MIGRATION_COMMITTED (themes: % rows, % active; social links: %; trek guideline sets: %).',
    (select count(*) from public.site_themes), (select count(*) from public.site_themes where is_active),
    (select count(*) from public.social_links), (select count(*) from public.trek_guideline_sets);
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only). Restores the Stage 6 behaviour:
--   drop function public.admin_activate_site_theme(text, timestamptz), public.admin_schedule_site_theme(text, timestamptz, timestamptz),
--     public.admin_cancel_site_theme_schedule(text), public.admin_rollback_site_theme();
--   drop table public.site_theme_drafts;            -- drafts only; live themes are kept
--   drop policy site_themes_public_read on public.site_themes;
--   create policy site_themes_public_read on public.site_themes for select using (status = 'active' and is_active = true
--     and (starts_at is null or now() >= starts_at) and (ends_at is null or now() <= ends_at));
--   create policy site_themes_super_write on public.site_themes for all to authenticated
--     using (public.has_admin_role(array['super_admin'])) with check (public.has_admin_role(array['super_admin']));
--   alter table public.site_themes drop constraint site_themes_window_chk, drop constraint site_themes_schedule_chk,
--     drop constraint site_themes_content_chk, drop constraint site_themes_tokens_chk;
--   drop index public.site_themes_single_active_idx; drop index public.site_themes_schedule_idx;
--   (activated_at / activated_by columns can stay; they are harmless.)
--   drop table public.trek_guideline_sets;           -- removes trek-specific guidelines; general guidelines untouched
--   drop trigger trg_social_links_touch on public.social_links; drop trigger trg_social_links_audit on public.social_links;
--   drop policy social_links_perm_select / _insert / _update / _delete on public.social_links;
--   alter table public.social_links drop constraint social_links_url_safe, drop constraint social_links_platform_chk,
--     drop constraint social_links_text_chk, drop constraint social_links_icon_chk;
--   drop function public._site_theme_draft_guard(), public._trek_guideline_sets_guard(), public._editor_touch(),
--     public._editor_audit(), public._theme_draft_for_live(text), public._theme_publisher_ok(),
--     public._validate_theme_payload(jsonb), public._valid_guideline_list(jsonb), public._valid_theme_tokens(jsonb);
--   (_valid_* can only be dropped after the tables/constraints that use them.)
-- ============================================================================
