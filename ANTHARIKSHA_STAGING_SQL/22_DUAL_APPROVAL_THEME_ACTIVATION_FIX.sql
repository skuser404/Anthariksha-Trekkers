-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- STATUS         : PREPARED, NOT EXECUTED. Run only after the owner approves.
-- DEPENDS ON     : Step 20 committed. Safe to re-run (idempotent).
-- PURPOSE        :
--   Dual-approval theme activation (Revisions & Approvals → approve_publish_request
--   → fn_apply_revision_payload, and restore_content_revision) still used the
--   Stage 6 site_theme branch. After step 20 that branch:
--     a. never recorded activated_at / activated_by, so a re-approved theme
--        kept an old activation time and a running schedule could outrank it;
--     b. kept a stale starts_at / ends_at from an earlier schedule, so the
--        approved theme could be marked active yet hidden from the public
--        (expired or not-yet-started window);
--     c. dropped hero_image_override and accepted payloads that step 20's
--        validator would reject (it relied on table constraints only);
--     d. did not take the live-theme lock or require server-side step-up
--        (the approval screen asks for step-up, but only the browser enforced it).
--   This step routes that branch through one internal helper that validates the
--   payload, requires _require_admin_step_up(), takes the same advisory lock as
--   the step-20 RPCs, keeps exactly one active theme, records the server time
--   and approver, clears stale windows and writes the audit log.
--   The approval workflow itself is unchanged: same roles, same "approver must
--   differ from submitter" rule, same RPC names and arguments.
-- DATA SAFETY    : No rows are changed by this script. Only two functions are
--                  (re)defined. All other fn_apply_revision_payload branches are
--                  copied verbatim from step 05.

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_def text;
begin
  if to_regclass('public.site_theme_drafts') is null
     or to_regprocedure('public.admin_activate_site_theme(text,timestamptz)') is null
     or to_regprocedure('public._validate_theme_payload(jsonb)') is null then
    raise exception 'ABORTED (step 22, zero changes): run 20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql first.';
  end if;
  if to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 22, zero changes): step 16 helpers are missing.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'site_themes' and column_name = 'activated_at') then
    raise exception 'ABORTED (step 22, zero changes): site_themes.activated_at is missing (step 20).';
  end if;
  if to_regprocedure('public.fn_apply_revision_payload(text,text,jsonb)') is null then
    raise exception 'ABORTED (step 22, zero changes): fn_apply_revision_payload is missing (Stage 6).';
  end if;
  -- Replace the function only if it is still the Stage 6 version (or already step 22).
  v_def := pg_get_functiondef('public.fn_apply_revision_payload(text,text,jsonb)'::regprocedure);
  if v_def not like '%Unsupported write-back entity_type%'
     or (v_def not like '%Invalid site_theme payload: name and tokens object required%'
         and v_def not like '%_apply_approved_site_theme%') then
    raise exception 'ABORTED (step 22, zero changes): fn_apply_revision_payload differs from the Stage 6 version; review it before replacing.';
  end if;
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 22, zero changes): expected 28 treks, found %.', (select count(*) from public.treks);
  end if;
end $$;

-- ── 1. ONE PATH FOR APPROVED THEME ACTIVATION ────────────────────────────────
create or replace function public._apply_approved_site_theme(p_slug text, p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_p jsonb;
  v_prev text;
begin
  if v_uid is null then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  -- Server-side step-up for the administrator who makes the theme live.
  perform public._require_admin_step_up();

  if coalesce(p_slug, '') !~ '^[a-z0-9][a-z0-9-]{1,60}$' then
    raise exception 'Invalid theme identifier.' using errcode = '22023';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Theme payload must be an object.' using errcode = '22023';
  end if;
  -- Keep only the step-20 fields (older revisions used "bannerMessage"), then validate.
  v_p := jsonb_strip_nulls(jsonb_build_object(
    'name', p_payload -> 'name',
    'occasion', p_payload -> 'occasion',
    'description', p_payload -> 'description',
    'tokens', p_payload -> 'tokens',
    'sanitized_css', p_payload -> 'sanitized_css',
    'banner_message', coalesce(p_payload -> 'banner_message', p_payload -> 'bannerMessage'),
    'hero_image_override', p_payload -> 'hero_image_override'
  ));
  perform public._validate_theme_payload(v_p);

  perform pg_advisory_xact_lock(hashtext('anth_site_themes_live'));

  select string_agg(slug, ', ') into v_prev from public.site_themes where is_active = true and slug <> p_slug;
  update public.site_themes set is_active = false, status = 'archived', updated_at = now()
  where is_active = true and slug <> p_slug;

  -- An approved activation has no expiry: it stays live until replaced or rolled back.
  insert into public.site_themes (slug, name, occasion, description, tokens, sanitized_css, hero_image_override,
                                  banner_message, starts_at, ends_at, status, is_active, created_by,
                                  activated_at, activated_by, updated_at)
  values (p_slug, btrim(v_p ->> 'name'), coalesce(nullif(v_p ->> 'occasion', ''), 'custom'), coalesce(v_p ->> 'description', ''),
          v_p -> 'tokens', coalesce(v_p ->> 'sanitized_css', ''), nullif(v_p ->> 'hero_image_override', ''),
          coalesce(v_p ->> 'banner_message', ''), null, null, 'active', true, v_uid, now(), v_uid, now())
  on conflict (slug) do update
    set name = excluded.name, occasion = excluded.occasion, description = excluded.description,
        tokens = excluded.tokens, sanitized_css = excluded.sanitized_css,
        hero_image_override = excluded.hero_image_override, banner_message = excluded.banner_message,
        starts_at = null, ends_at = null, status = 'active', is_active = true,
        activated_at = now(), activated_by = v_uid, updated_at = now();

  perform public._audit('theme.activate_approved', 'site_themes', p_slug, 'success',
                        jsonb_strip_nulls(jsonb_build_object('replaced', v_prev)));
end;
$$;
revoke all on function public._apply_approved_site_theme(text, jsonb) from public, anon, authenticated;

-- ── 2. fn_apply_revision_payload: Stage 6 text, site_theme branch replaced ────
create or replace function public.fn_apply_revision_payload(
  p_entity_type text,
  p_entity_id text,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_price integer;
  v_offer integer;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Invalid revision payload structure';
  end if;
  if btrim(coalesce(p_entity_id, '')) = '' then
    raise exception 'Missing target entity identifier';
  end if;

  case p_entity_type
    when 'visual_page' then
      if jsonb_typeof(p_payload -> 'sections') <> 'array' then
        raise exception 'Invalid visual_page payload: sections array required';
      end if;
      insert into public.visual_pages (page_key, title, route_path, sections, seo_title, seo_description, publication_status, updated_by, updated_at)
      values (
        p_entity_id,
        coalesce(nullif(btrim(p_payload ->> 'title'), ''), 'Page'),
        coalesce(nullif(btrim(p_payload ->> 'route_path'), ''), '/' || p_entity_id),
        p_payload -> 'sections',
        p_payload ->> 'seo_title',
        p_payload ->> 'seo_description',
        coalesce(p_payload ->> 'publication_status', 'published'),
        auth.uid(),
        now()
      )
      on conflict (page_key) do update
        set title = excluded.title,
            sections = excluded.sections,
            seo_title = excluded.seo_title,
            seo_description = excluded.seo_description,
            publication_status = excluded.publication_status,
            current_version = public.visual_pages.current_version + 1,
            updated_by = auth.uid(),
            updated_at = now();

    when 'site_settings' then
      if btrim(coalesce(p_payload ->> 'brand_name', '')) = '' then
        raise exception 'Invalid site_settings payload: brand_name required';
      end if;
      insert into public.site_settings (
        id, brand_name, tagline, support_phone, whatsapp_phone, contact_email,
        instagram_url, office_city, office_address, maps_query, hero_eyebrow,
        hero_headline, hero_subline, about_headline, about_story, footer_note,
        seo_title, seo_description, updated_at
      ) values (
        1,
        p_payload ->> 'brand_name',
        coalesce(p_payload ->> 'tagline', 'Born to Trek. Built to Explore.'),
        coalesce(p_payload ->> 'support_phone', '+91 99027 04361'),
        coalesce(p_payload ->> 'whatsapp_phone', '+919902704361'),
        p_payload ->> 'contact_email',
        coalesce(p_payload ->> 'instagram_url', 'https://www.instagram.com/anthariksha_trekkers/'),
        coalesce(p_payload ->> 'office_city', 'Bangalore, Karnataka'),
        p_payload ->> 'office_address',
        coalesce(p_payload ->> 'maps_query', 'Anthariksha Trekkers, Bangalore, Karnataka'),
        coalesce(p_payload ->> 'hero_eyebrow', 'Weekend adventures from Bangalore'),
        coalesce(p_payload ->> 'hero_headline', 'Born to Trek. Built to Explore.'),
        coalesce(p_payload ->> 'hero_subline', ''),
        coalesce(p_payload ->> 'about_headline', 'A trekking collective from Bangalore'),
        coalesce(p_payload ->> 'about_story', ''),
        coalesce(p_payload ->> 'footer_note', 'Bangalore · Made with the mountains in mind.'),
        coalesce(p_payload ->> 'seo_title', 'Anthariksha Trekkers'),
        coalesce(p_payload ->> 'seo_description', ''),
        now()
      )
      on conflict (id) do update
        set brand_name = excluded.brand_name,
            tagline = excluded.tagline,
            support_phone = excluded.support_phone,
            whatsapp_phone = excluded.whatsapp_phone,
            contact_email = excluded.contact_email,
            office_city = excluded.office_city,
            office_address = excluded.office_address,
            maps_query = excluded.maps_query,
            hero_eyebrow = excluded.hero_eyebrow,
            hero_headline = excluded.hero_headline,
            hero_subline = excluded.hero_subline,
            about_headline = excluded.about_headline,
            about_story = excluded.about_story,
            footer_note = excluded.footer_note,
            seo_title = excluded.seo_title,
            seo_description = excluded.seo_description,
            updated_at = now();

    when 'site_theme' then
      -- Step 22: one audited, step-up protected path that records the activation
      -- time and actor, clears any stale schedule window and keeps one live theme.
      perform public._apply_approved_site_theme(p_entity_id, p_payload);

    when 'treks' then
      v_price := (p_payload ->> 'price')::integer;
      v_offer := case when p_payload ? 'offer_price' and p_payload ->> 'offer_price' is not null then (p_payload ->> 'offer_price')::integer else null end;
      if (v_price is not null and v_price < 0) or (v_offer is not null and v_offer < 0) then
        raise exception 'Invalid trek price';
      end if;
      update public.treks
      set name = coalesce(nullif(btrim(p_payload ->> 'name'), ''), name),
          price = coalesce(v_price, price),
          offer_price = case when p_payload ? 'offer_price' then v_offer else offer_price end,
          difficulty = coalesce(p_payload ->> 'difficulty', difficulty),
          duration = coalesce(p_payload ->> 'duration', duration),
          tag = coalesce(p_payload ->> 'tag', tag),
          publication_status = coalesce(p_payload ->> 'publication_status', publication_status),
          is_open = coalesce((p_payload ->> 'is_open')::boolean, is_open),
          updated_at = now()
      where id = p_entity_id;
      if not found then
        raise exception 'Target trek % not found', p_entity_id;
      end if;

    else
      raise exception 'Unsupported write-back entity_type: %', p_entity_type;
  end case;
end;
$$;

revoke all on function public.fn_apply_revision_payload(text, text, jsonb) from public, anon, authenticated;


-- ── 3. POST-CONDITIONS (abort = full rollback) ───────────────────────────────
do $$
declare
  v_def text := pg_get_functiondef('public.fn_apply_revision_payload(text,text,jsonb)'::regprocedure);
begin
  if v_def not like '%_apply_approved_site_theme%' or v_def like '%Invalid site_theme payload: name and tokens object required%' then
    raise exception 'ABORTED (step 22): fn_apply_revision_payload was not updated.';
  end if;
  if v_def not like '%when ''visual_page'' then%' or v_def not like '%when ''site_settings'' then%' or v_def not like '%when ''treks'' then%' then
    raise exception 'ABORTED (step 22): a Stage 6 branch is missing from fn_apply_revision_payload.';
  end if;
  if has_function_privilege('authenticated', 'public._apply_approved_site_theme(text,jsonb)', 'EXECUTE')
     or has_function_privilege('anon', 'public._apply_approved_site_theme(text,jsonb)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.fn_apply_revision_payload(text,text,jsonb)', 'EXECUTE') then
    raise exception 'ABORTED (step 22): internal theme functions must not be callable by clients.';
  end if;
  if not has_function_privilege('authenticated', 'public.approve_publish_request(uuid,text,text)', 'EXECUTE') then
    raise exception 'ABORTED (step 22): approve_publish_request grant changed unexpectedly.';
  end if;
  if (select count(*) from public.site_themes where is_active) > 1 then
    raise exception 'ABORTED (step 22): more than one active theme.';
  end if;
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 22): expected 28 treks.';
  end if;
end $$;

commit;

-- ── 4. READ-ONLY CHECK (run after COMMIT; changes nothing) ───────────────────
select
  (pg_get_functiondef('public.fn_apply_revision_payload(text,text,jsonb)'::regprocedure) like '%_apply_approved_site_theme%') as approval_path_updated,
  (pg_get_functiondef('public._apply_approved_site_theme(text,jsonb)'::regprocedure) like '%_require_admin_step_up()%') as approval_requires_step_up,
  not has_function_privilege('authenticated', 'public._apply_approved_site_theme(text,jsonb)', 'EXECUTE') as helper_not_client_callable,
  (select count(*) from public.site_themes where is_active) as active_themes,
  (select count(*) from public.treks) as treks;

-- ── ROLLBACK (manual, only if needed) ────────────────────────────────────────
-- 1. Re-run the fn_apply_revision_payload definition from
--    05_STAGE6_ADMIN_MIGRATION.sql (the "create or replace function
--    public.fn_apply_revision_payload" block and the revoke line after it).
-- 2. drop function if exists public._apply_approved_site_theme(text, jsonb);
