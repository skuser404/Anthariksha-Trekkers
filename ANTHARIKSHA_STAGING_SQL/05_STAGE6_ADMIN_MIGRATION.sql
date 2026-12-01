-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 05_STAGE6_ADMIN_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- SOURCE REVIEWED: supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql
--                  + AdminRouter.jsx + adminSessionContext.jsx + EnterpriseCmsViews.jsx
--                  + RevisionsApprovalsView.jsx + ThemeStudioView.jsx + CloudAndBackupView.jsx
-- DEPENDS ON     : Stage 1–5 COMPLETE (36 tables + Stage 3/4/5 functions/columns)
-- SECURITY IMPROVEMENTS OVER ORIGINAL PRODUCTION-LABELLED SOURCE:
--   1. STRICTLY DOES NOT automatically create or promote any administrator in
--      `public.admin_role_assignments` (explicit manual onboarding required).
--   2. Fail-fast Stage 1-5 36-table + RPC/column gate BEFORE modifying anything.
--   3. Pins `SET search_path = pg_catalog, pg_temp` on ALL 10 functions at
--      creation time and revokes `PUBLIC` + `anon` on internal/auth RPCs
--      (including `fn_publish_requests_guard()` trigger function).
--   4. Verifies created tables, columns, trigger status, and absence of all 31
--      replaced legacy Stage 1-5 broad policies inside BEGIN..COMMIT.
-- ============================================================================

begin;

-- ── 0. STRICT FAIL-FAST STAGE 1-5 PREREQUISITE GATE ──────────────────────────
do $$
declare
  v_missing text;
begin
  select string_agg(t, ', ' order by t)
  into v_missing
  from unnest(array[
    'profiles','treks','bookings','audit_log','gallery_images','nearby_places',
    'testimonials','homepage_settings','batches','park_info','park_trails',
    'park_wildlife','announcements','social_links','terms_documents','trek_guidelines',
    'trip_categories','planning_requests','contact_messages','coupons','coupon_redemptions',
    'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
    'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings',
    'site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days',
    'faqs','homepage_sections','promotional_banners'
  ]) as t
  where to_regclass('public.' || t) is null;

  if v_missing is not null then
    raise exception 'ABORTED (Stage 6): Missing Stage 1–5 table(s): %. Complete Stages 4 and 5 first.', v_missing;
  end if;

  if to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.export_my_data()') is null
     or to_regprocedure('public.unsubscribe_marketing_email(text,text)') is null then
    raise exception 'ABORTED (Stage 6): Missing prerequisite Stage 1/4 RPC function(s).';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'treks' and column_name = 'slug'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'treks' and column_name = 'publication_status'
  ) then
    raise exception 'ABORTED (Stage 6): Missing Stage 5 extensions on public.treks.';
  end if;
end $$;

-- ── 0B. REVOKE TRIGGER EXEC ON handle_new_user() ─────────────────────────────
do $$
begin
  if to_regprocedure('public.handle_new_user()') is not null then
    revoke all on function public.handle_new_user() from public, anon, authenticated;
  end if;
end $$;

-- ── 1. MULTI-ROLE ADMIN RBAC (ZERO AUTO-PROMOTION) ───────────────────────────
create table if not exists public.admin_role_assignments (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role_key text not null check (
    role_key in (
      'super_admin', 'root_infra_admin', 'security_admin', 'content_admin',
      'booking_admin', 'finance_admin', 'support_admin', 'read_only_auditor'
    )
  ),
  is_active boolean not null default true,
  require_mfa boolean not null default true,
  assigned_by uuid references auth.users(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_role_assignments enable row level security;

-- POLICY DECISION: Do NOT auto-promote or insert any user into admin_role_assignments here.
-- Explicit manual onboarding SOP (run separately ONLY after owner identifies verified admin UUID):
--   INSERT INTO public.admin_role_assignments (user_id, role_key, is_active, require_mfa, notes)
--   VALUES ('<VERIFIED-AUTH-USER-UUID>', 'super_admin', true, true, 'Owner-approved staging admin');

create or replace function public.has_admin_role(p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_role_assignments ara on ara.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'admin'
      and coalesce(p.account_status, 'active') = 'active'
      and ara.is_active = true
      and (
        p_roles is null
        or ara.role_key = any(p_roles)
        or ara.role_key = 'super_admin'
      )
  );
$$;

revoke all on function public.has_admin_role(text[]) from public, anon;
grant execute on function public.has_admin_role(text[]) to authenticated;

-- Upgrade legacy public.is_admin() to enforce active RBAC assignment and exclude read_only_auditor
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    join public.admin_role_assignments ara on ara.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'admin'
      and coalesce(p.account_status, 'active') = 'active'
      and ara.is_active = true
      and ara.role_key <> 'read_only_auditor'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists ara_self_read on public.admin_role_assignments;
create policy ara_self_read on public.admin_role_assignments
  for select to authenticated
  using ((select auth.uid()) = user_id or public.has_admin_role(array['super_admin', 'security_admin', 'read_only_auditor']));

drop policy if exists ara_admin_manage on public.admin_role_assignments;
create policy ara_admin_manage on public.admin_role_assignments
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']));

-- ── 2. VISUAL PAGES, SERVER REVISIONS & DUAL-APPROVAL PUBLISHING ─────────────
create table if not exists public.visual_pages (
  page_key text primary key,
  title text not null,
  route_path text not null unique,
  sections jsonb not null default '[]'::jsonb,
  seo_title text,
  seo_description text,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  current_version integer not null default 1,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.visual_pages enable row level security;

drop policy if exists visual_pages_public_read on public.visual_pages;
create policy visual_pages_public_read on public.visual_pages
  for select using (publication_status = 'published');

drop policy if exists visual_pages_admin_write on public.visual_pages;
drop policy if exists visual_pages_admin_select on public.visual_pages;
create policy visual_pages_admin_select on public.visual_pages
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'read_only_auditor']));

create policy visual_pages_admin_write on public.visual_pages
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

insert into public.visual_pages (page_key, title, route_path, sections)
values
  ('home', 'Homepage', '/', '[{"key":"hero","label":"Immersive Hero & Search","visible":true,"layout":"editorial"},{"key":"trending","label":"Trending Destinations","visible":true,"layout":"bento"},{"key":"popular","label":"Popular Treks","visible":true,"layout":"rail"},{"key":"offers","label":"Special Offers","visible":true,"layout":"rail"},{"key":"reviews","label":"Traveller Stories","visible":true,"layout":"carousel"},{"key":"guides","label":"Travel Guides","visible":true,"layout":"grid"},{"key":"newsletter","label":"Newsletter Opt-In","visible":true,"layout":"banner"}]'::jsonb),
  ('about', 'About Us', '/about', '[{"key":"intro","label":"Brand Story & Stats","visible":true,"layout":"editorial"},{"key":"why_us","label":"Why Anthariksha","visible":true,"layout":"grid"},{"key":"gallery","label":"Trail Gallery","visible":true,"layout":"masonry"},{"key":"testimonials","label":"Traveller Stories","visible":true,"layout":"carousel"}]'::jsonb),
  ('pricing', 'Pricing', '/pricing', '[{"key":"price_matrix","label":"Authoritative Tariff Table","visible":true,"layout":"table"}]'::jsonb),
  ('faq', 'Frequently Asked Questions', '/faq', '[{"key":"faq_accordion","label":"FAQ Accordion","visible":true,"layout":"accordion"}]'::jsonb)
on conflict (page_key) do nothing;

create table if not exists public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id text not null,
  version_number integer not null default 1,
  status text not null default 'draft' check (status in ('draft', 'pending_approval', 'published', 'superseded', 'rolled_back')),
  payload jsonb not null,
  previous_payload jsonb,
  change_summary text,
  risk_level text not null default 'low' check (risk_level in ('low', 'medium', 'high')),
  editor_id uuid references auth.users(id) on delete set null,
  editor_email text,
  created_at timestamptz not null default now()
);

create index if not exists content_revisions_entity_idx on public.content_revisions(entity_type, entity_id, version_number desc);

alter table public.content_revisions enable row level security;

drop policy if exists content_revisions_admin_read on public.content_revisions;
create policy content_revisions_admin_read on public.content_revisions
  for select to authenticated
  using (public.has_admin_role(null));

drop policy if exists content_revisions_admin_insert on public.content_revisions;
create policy content_revisions_admin_insert on public.content_revisions
  for insert to authenticated
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin', 'root_infra_admin']));

create table if not exists public.publish_requests (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid references public.content_revisions(id) on delete set null,
  entity_type text not null,
  entity_id text not null,
  title text not null,
  affected_routes text[] not null default '{}',
  risk_level text not null default 'medium' check (risk_level in ('low', 'medium', 'high')),
  requires_dual_approval boolean not null default false,
  status text not null default 'pending_approval' check (
    status in ('draft', 'pending_approval', 'approved', 'published', 'rejected', 'scheduled', 'rolled_back')
  ),
  validation_warnings jsonb not null default '[]'::jsonb,
  seo_impact text,
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_email text,
  approved_by uuid references auth.users(id) on delete set null,
  approved_email text,
  rejection_reason text,
  scheduled_for timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists publish_requests_status_idx on public.publish_requests(status, created_at desc);

alter table public.publish_requests enable row level security;

drop policy if exists publish_requests_admin_read on public.publish_requests;
create policy publish_requests_admin_read on public.publish_requests
  for select to authenticated
  using (public.has_admin_role(null));

drop policy if exists publish_requests_admin_write on public.publish_requests;
create policy publish_requests_admin_write on public.publish_requests
  for insert to authenticated
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin', 'root_infra_admin']));

-- Server-side guard prevents spoofing submitted_by, status, or requires_dual_approval via REST
create or replace function public.fn_publish_requests_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.submitted_by := auth.uid();
    new.approved_by := null;
    new.published_at := null;
    new.status := 'pending_approval';
    new.requires_dual_approval := (
      new.risk_level = 'high'
      or new.entity_type in ('site_theme', 'site_settings', 'trek_pricing', 'admin_role_assignments', 'treks')
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if coalesce(current_setting('anth.via_publish_rpc', true), '') <> '1' then
      raise exception 'Permission denied: publish status transitions must go through approve_publish_request RPC'
        using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.fn_publish_requests_guard() from public, anon, authenticated;

drop trigger if exists trg_publish_requests_guard on public.publish_requests;
create trigger trg_publish_requests_guard
  before insert or update on public.publish_requests
  for each row execute procedure public.fn_publish_requests_guard();

-- Internal whitelisted transactional write-back helper (strictly non-callable via REST)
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
      if btrim(coalesce(p_payload ->> 'name', '')) = '' or jsonb_typeof(p_payload -> 'tokens') <> 'object' then
        raise exception 'Invalid site_theme payload: name and tokens object required';
      end if;
      update public.site_themes set is_active = false, status = 'archived', updated_at = now()
      where is_active = true and slug <> p_entity_id;

      insert into public.site_themes (slug, name, occasion, description, tokens, sanitized_css, banner_message, status, is_active, updated_at)
      values (
        p_entity_id,
        p_payload ->> 'name',
        coalesce(p_payload ->> 'occasion', 'custom'),
        coalesce(p_payload ->> 'description', ''),
        p_payload -> 'tokens',
        p_payload ->> 'sanitized_css',
        coalesce(p_payload ->> 'bannerMessage', p_payload ->> 'banner_message', ''),
        'active',
        true,
        now()
      )
      on conflict (slug) do update
        set name = excluded.name,
            occasion = excluded.occasion,
            description = excluded.description,
            tokens = excluded.tokens,
            sanitized_css = excluded.sanitized_css,
            banner_message = excluded.banner_message,
            status = 'active',
            is_active = true,
            updated_at = now();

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

create or replace function public.approve_publish_request(p_request_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid;
  v_req record;
  v_rev record;
begin
  v_uid := auth.uid();
  if v_uid is null or not public.has_admin_role(array['super_admin', 'content_admin', 'security_admin', 'finance_admin']) then
    raise exception 'Permission denied: insufficient privileges';
  end if;

  select * into v_req from public.publish_requests where id = p_request_id for update;
  if not found then
    raise exception 'Publish request not found';
  end if;

  if v_req.status not in ('pending_approval', 'approved', 'scheduled') then
    raise exception 'Publish request is already in terminal state (%)', v_req.status;
  end if;

  if v_req.requires_dual_approval then
    if v_req.entity_type = 'site_theme' and not public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']) then
      raise exception 'Permission denied: insufficient privileges to approve site_theme request';
    end if;
    if not public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin', 'finance_admin']) then
      raise exception 'Permission denied: content_admin cannot approve dual-approval high-risk requests';
    end if;
  end if;

  if v_req.requires_dual_approval and v_req.submitted_by = v_uid and p_decision in ('approved', 'published') then
    raise exception 'Dual approval enforced: a different administrator must approve high-risk changes';
  end if;

  perform set_config('anth.via_publish_rpc', '1', true);

  if p_decision = 'rejected' then
    if btrim(coalesce(p_reason, '')) = '' then
      raise exception 'Rejection reason is required';
    end if;
    update public.publish_requests
    set status = 'rejected', rejection_reason = p_reason, approved_by = v_uid, updated_at = now()
    where id = p_request_id;
  elsif p_decision in ('approved', 'published') then
    if p_decision = 'published' and v_req.revision_id is not null then
      select * into v_rev from public.content_revisions where id = v_req.revision_id;
      if not found then
        raise exception 'Linked revision record % missing', v_req.revision_id;
      end if;
      perform public.fn_apply_revision_payload(v_req.entity_type, v_req.entity_id, v_rev.payload);
      update public.content_revisions set status = 'published' where id = v_req.revision_id;
    end if;

    update public.publish_requests
    set status = p_decision,
        approved_by = v_uid,
        published_at = case when p_decision = 'published' then now() else published_at end,
        updated_at = now()
    where id = p_request_id;
  else
    raise exception 'Unsupported decision %', p_decision;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'publish_' || p_decision, v_req.entity_type, v_req.entity_id, jsonb_build_object('request_id', p_request_id, 'reason', p_reason));

  return jsonb_build_object('ok', true, 'status', p_decision, 'entity_type', v_req.entity_type, 'entity_id', v_req.entity_id);
end;
$$;

revoke all on function public.approve_publish_request(uuid, text, text) from public, anon;
grant execute on function public.approve_publish_request(uuid, text, text) to authenticated;

create or replace function public.restore_content_revision(p_revision_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid;
  v_email text;
  v_rev record;
  v_next_ver integer;
  v_new_id uuid;
  v_require_mfa boolean;
  v_has_priv boolean;
begin
  v_uid := auth.uid();
  if v_uid is null or not public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin', 'root_infra_admin']) then
    raise exception 'Permission denied: insufficient privileges to restore revisions';
  end if;

  select ara.require_mfa into v_require_mfa
  from public.admin_role_assignments ara
  where ara.user_id = v_uid and ara.is_active = true;

  select exists (
    select 1 from public.privileged_sessions ps
    where ps.user_id = v_uid
      and ps.revoked_at is null
      and ps.expires_at > now()
      and (not coalesce(v_require_mfa, true) or ps.aal_level = 'aal2')
  ) into v_has_priv;

  if not v_has_priv then
    raise exception 'Privileged step-up session (MFA verified where required) required to restore historical revisions';
  end if;

  select * into v_rev from public.content_revisions where id = p_revision_id;
  if not found then
    raise exception 'Revision snapshot % not found', p_revision_id;
  end if;

  if v_rev.entity_type = 'site_theme' and not public.has_admin_role(array['super_admin']) then
    raise exception 'Permission denied: only super_admin may restore site_theme revisions';
  elsif v_rev.entity_type in ('visual_page', 'site_settings') and not public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin']) then
    raise exception 'Permission denied: role cannot restore % revisions', v_rev.entity_type;
  elsif v_rev.entity_type = 'treks' and not public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin']) then
    raise exception 'Permission denied: role cannot restore trek revisions';
  end if;

  perform public.fn_apply_revision_payload(v_rev.entity_type, v_rev.entity_id, v_rev.payload);

  select email into v_email from public.profiles where id = v_uid;
  select coalesce(max(version_number), 0) + 1 into v_next_ver
  from public.content_revisions
  where entity_type = v_rev.entity_type and entity_id = v_rev.entity_id;

  insert into public.content_revisions (
    entity_type, entity_id, version_number, status, payload, previous_payload,
    change_summary, risk_level, editor_id, editor_email
  ) values (
    v_rev.entity_type, v_rev.entity_id, v_next_ver, 'published', v_rev.payload, v_rev.previous_payload,
    format('Restored snapshot v%s', v_rev.version_number), 'high', v_uid, v_email
  ) returning id into v_new_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'revision_restored', v_rev.entity_type, v_rev.entity_id, jsonb_build_object('restored_from', p_revision_id, 'new_revision_id', v_new_id, 'version', v_next_ver));

  return jsonb_build_object('ok', true, 'restored_revision_id', v_new_id, 'entity_type', v_rev.entity_type, 'entity_id', v_rev.entity_id, 'version', v_next_ver);
end;
$$;

revoke all on function public.restore_content_revision(uuid) from public, anon;
grant execute on function public.restore_content_revision(uuid) to authenticated;

-- ── 3. THEME STUDIO (SAFE TOKENIZED EVENT & SEASONAL THEMES) ─────────────────
create table if not exists public.site_themes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  occasion text not null default 'default',
  description text,
  tokens jsonb not null default '{}'::jsonb,
  sanitized_css text,
  hero_image_override text,
  logo_override text,
  banner_message text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'active', 'archived')),
  is_active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.site_themes enable row level security;

drop policy if exists site_themes_public_read on public.site_themes;
create policy site_themes_public_read on public.site_themes
  for select using (
    status = 'active' and is_active = true
    and (starts_at is null or now() >= starts_at)
    and (ends_at is null or now() <= ends_at)
  );

drop policy if exists site_themes_admin_all on public.site_themes;
drop policy if exists site_themes_admin_read on public.site_themes;
create policy site_themes_admin_read on public.site_themes
  for select to authenticated
  using (public.has_admin_role(null));

drop policy if exists site_themes_super_write on public.site_themes;
create policy site_themes_super_write on public.site_themes
  for all to authenticated
  using (public.has_admin_role(array['super_admin']))
  with check (public.has_admin_role(array['super_admin']));

-- ── 4. ROOT STEP-UP SESSIONS & SECURITY OPERATIONS CENTRE ────────────────────
create table if not exists public.privileged_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  aal_level text not null default 'aal1',
  operation_scope text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.privileged_sessions enable row level security;

drop policy if exists priv_sess_self_read on public.privileged_sessions;
create policy priv_sess_self_read on public.privileged_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id or public.has_admin_role(array['super_admin', 'security_admin']));

create or replace function public.open_privileged_session(p_scope text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid;
  v_aal text;
  v_exp timestamptz;
  v_id uuid;
  v_require_mfa boolean;
  v_has_verified_mfa boolean;
begin
  v_uid := auth.uid();
  if v_uid is null or not public.has_admin_role(array['super_admin', 'root_infra_admin', 'security_admin', 'finance_admin']) then
    raise exception 'Permission denied';
  end if;
  v_aal := coalesce(auth.jwt() ->> 'aal', 'aal1');

  select ara.require_mfa into v_require_mfa
  from public.admin_role_assignments ara
  where ara.user_id = v_uid and ara.is_active = true;

  select exists (
    select 1 from auth.mfa_factors f
    where f.user_id = v_uid and f.status = 'verified'
  ) into v_has_verified_mfa;

  if (coalesce(v_require_mfa, true) or v_has_verified_mfa) and v_aal <> 'aal2' then
    raise exception 'MFA verification required (aal2) to open a privileged root session';
  end if;

  v_exp := now() + interval '15 minutes';

  insert into public.privileged_sessions (user_id, aal_level, operation_scope, expires_at)
  values (v_uid, v_aal, left(coalesce(p_scope, 'root_ops'), 80), v_exp)
  returning id into v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'privileged_step_up', 'privileged_sessions', v_id::text, jsonb_build_object('scope', p_scope, 'aal', v_aal));

  return jsonb_build_object('ok', true, 'session_id', v_id, 'aal', v_aal, 'mfa_verified', v_has_verified_mfa, 'expires_at', v_exp);
end;
$$;

revoke all on function public.open_privileged_session(text) from public, anon;
grant execute on function public.open_privileged_session(text) to authenticated;

create or replace function public.validate_privileged_session(p_session_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select jsonb_build_object(
      'valid', true,
      'session_id', ps.id,
      'aal', ps.aal_level,
      'expires_at', ps.expires_at
    )
    from public.privileged_sessions ps
    where ps.user_id = auth.uid()
      and ps.revoked_at is null
      and ps.expires_at > now()
      and (p_session_id is null or ps.id = p_session_id)
    order by ps.created_at desc
    limit 1
  ), jsonb_build_object('valid', false));
$$;

revoke all on function public.validate_privileged_session(uuid) from public, anon;
grant execute on function public.validate_privileged_session(uuid) to authenticated;

create or replace function public.revoke_privileged_session(p_session_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Unauthorized'; end if;
  update public.privileged_sessions
  set revoked_at = now()
  where user_id = auth.uid()
    and revoked_at is null
    and (p_session_id is null or id = p_session_id);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.revoke_privileged_session(uuid) from public, anon;
grant execute on function public.revoke_privileged_session(uuid) to authenticated;

create table if not exists public.security_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  stage text not null default 'detect' check (stage in ('detect', 'classify', 'contain', 'investigate', 'recover', 'review', 'closed')),
  summary text not null,
  affected_resource text,
  containment_notes text,
  reported_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.security_incidents enable row level security;

drop policy if exists sec_inc_admin_all on public.security_incidents;
drop policy if exists sec_inc_admin_select on public.security_incidents;
create policy sec_inc_admin_select on public.security_incidents
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin', 'read_only_auditor']));

drop policy if exists sec_inc_admin_write on public.security_incidents;
create policy sec_inc_admin_write on public.security_incidents
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']));

-- ── 5. SMTP SETTINGS (SECRET REF ONLY — ZERO PLAINTEXT PASSWORDS) & TEMPLATES ─
create table if not exists public.email_settings (
  id smallint primary key default 1 check (id = 1),
  provider_type text not null default 'custom_smtp' check (provider_type in ('custom_smtp', 'amazon_ses', 'google_workspace', 'microsoft_365', 'resend')),
  smtp_host text,
  smtp_port integer default 587,
  encryption text not null default 'starttls' check (encryption in ('tls', 'starttls', 'none')),
  sender_name text not null default 'Anthariksha Trekkers',
  sender_email text,
  smtp_username text,
  secret_manager_ref text default 'ENV:SMTP_SECRET',
  has_credential_configured boolean not null default false,
  last_test_status text default 'untested',
  last_tested_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.email_settings (id) values (1) on conflict (id) do nothing;

alter table public.email_settings enable row level security;

drop policy if exists email_settings_priv_all on public.email_settings;
drop policy if exists email_settings_priv_select on public.email_settings;
create policy email_settings_priv_select on public.email_settings
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin', 'read_only_auditor']));

drop policy if exists email_settings_priv_write on public.email_settings;
create policy email_settings_priv_write on public.email_settings
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'root_infra_admin']));

create table if not exists public.email_templates (
  template_key text primary key,
  name text not null,
  category text not null default 'transactional' check (category in ('transactional', 'admin_alert', 'marketing')),
  subject text not null,
  body_text text not null,
  requires_marketing_consent boolean not null default false,
  is_active boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.email_templates (template_key, name, category, subject, body_text, requires_marketing_consent)
values
  ('booking_confirmation', 'Booking Enquiry Received', 'transactional', 'Your Anthariksha Trekkers enquiry ({{booking_ref}})', 'Namaste {{full_name}}, we received your request for {{trek_name}} on {{trek_date}}. Coordinator team will confirm shortly.', false),
  ('booking_cancellation', 'Booking Cancellation Notice', 'transactional', 'Booking Cancelled — {{booking_ref}}', 'Your booking {{booking_ref}} for {{trek_name}} has been marked cancelled per request.', false),
  ('password_reset', 'Password Reset', 'transactional', 'Reset your Anthariksha account password', 'Use the verified link to update your account password.', false),
  ('marketing_departure', 'Seasonal Departure Release', 'marketing', 'New Western Ghats departures open now', 'Fresh weekend dates are published. Unsubscribe anytime via /unsubscribe.', true)
on conflict (template_key) do nothing;

alter table public.email_templates enable row level security;

drop policy if exists email_templates_admin_all on public.email_templates;
drop policy if exists email_templates_admin_select on public.email_templates;
create policy email_templates_admin_select on public.email_templates
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin', 'support_admin', 'read_only_auditor']));

drop policy if exists email_templates_admin_write on public.email_templates;
create policy email_templates_admin_write on public.email_templates
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin']));

create table if not exists public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  template_key text,
  recipient_masked text not null,
  category text not null default 'transactional',
  provider_message_id text,
  status text not null default 'queued' check (
    status in ('queued', 'sent', 'failed', 'bounced', 'suppressed', 'rejected_missing_config', 'rejected_no_consent')
  ),
  error_message text,
  created_at timestamptz not null default now()
);

alter table public.email_delivery_logs enable row level security;

drop policy if exists email_logs_admin_read on public.email_delivery_logs;
create policy email_logs_admin_read on public.email_delivery_logs
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin', 'support_admin', 'read_only_auditor']));

-- ── 6. CLOUD MIGRATION PLANS, BACKUP POLICIES & EXPORT MANIFESTS ─────────────
create table if not exists public.cloud_migration_plans (
  id uuid primary key default gen_random_uuid(),
  source_provider text not null default 'supabase',
  target_provider text not null check (target_provider in ('aws', 'gcp', 'azure', 'custom', 'supabase')),
  mode text not null default 'dry_run' check (mode in ('dry_run', 'staged', 'cutover_ready', 'completed', 'rolled_back')),
  readiness_score integer check (readiness_score between 0 and 100),
  checklist jsonb not null default '[]'::jsonb,
  incompatibilities jsonb not null default '[]'::jsonb,
  validation_results jsonb not null default '{}'::jsonb,
  rollback_plan text,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cloud_migration_plans enable row level security;

drop policy if exists cmp_priv_all on public.cloud_migration_plans;
drop policy if exists cmp_priv_select on public.cloud_migration_plans;
create policy cmp_priv_select on public.cloud_migration_plans
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin', 'security_admin', 'read_only_auditor']));

drop policy if exists cmp_priv_write on public.cloud_migration_plans;
create policy cmp_priv_write on public.cloud_migration_plans
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'root_infra_admin']));

create table if not exists public.backup_policies (
  id smallint primary key default 1 check (id = 1),
  rpo_minutes integer not null default 1440 check (rpo_minutes >= 5),
  rto_minutes integer not null default 120 check (rto_minutes >= 5),
  retention_days integer not null default 30 check (retention_days >= 1),
  encryption_required boolean not null default true,
  restore_test_frequency_days integer not null default 30,
  last_restore_tested_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.backup_policies (id) values (1) on conflict (id) do nothing;

alter table public.backup_policies enable row level security;

drop policy if exists bp_priv_all on public.backup_policies;
drop policy if exists bp_priv_select on public.backup_policies;
create policy bp_priv_select on public.backup_policies
  for select to authenticated
  using (public.has_admin_role(null));

drop policy if exists bp_priv_write on public.backup_policies;
create policy bp_priv_write on public.backup_policies
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'root_infra_admin']));

create table if not exists public.backup_records (
  id uuid primary key default gen_random_uuid(),
  export_format text not null check (export_format in ('json', 'csv', 'pg_dump_plan', 'storage_manifest', 'json_aes256_gcm')),
  scope text not null default 'anthariksha_tables',
  row_counts jsonb not null default '{}'::jsonb,
  sha256_checksum text not null,
  size_bytes bigint default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.backup_records enable row level security;

drop policy if exists br_priv_all on public.backup_records;
drop policy if exists br_priv_select on public.backup_records;
create policy br_priv_select on public.backup_records
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin', 'security_admin', 'read_only_auditor']));

drop policy if exists br_priv_write on public.backup_records;
create policy br_priv_write on public.backup_records
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'root_infra_admin']));

create or replace function public.inspect_database_readiness()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tables jsonb;
begin
  if not public.has_admin_role(null) then
    raise exception 'Permission denied';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'table_name', c.relname,
    'rls_enabled', c.relrowsecurity,
    'total_bytes', pg_total_relation_size(c.oid),
    'est_rows', coalesce(s.n_live_tup, 0)
  ) order by c.relname), '[]'::jsonb)
  into v_tables
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  left join pg_catalog.pg_stat_user_tables s on s.relid = c.oid
  where n.nspname = 'public' and c.relkind = 'r';

  return jsonb_build_object(
    'inspected_at', now(),
    'postgres_version', current_setting('server_version'),
    'tables', v_tables
  );
end;
$$;

revoke all on function public.inspect_database_readiness() from public, anon;
grant execute on function public.inspect_database_readiness() to authenticated;

-- ── 7. HARDEN ROLE-SCOPED POLICIES ON SENSITIVE STAGE 1–5 TABLES ─────────────
-- Split SELECT vs writer FOR ALL policies so read_only_auditor never gains DELETE/WRITE.
drop policy if exists site_settings_admin_all on public.site_settings;
drop policy if exists site_settings_admin_select on public.site_settings;
create policy site_settings_admin_select on public.site_settings
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists site_settings_admin_write on public.site_settings;
create policy site_settings_admin_write on public.site_settings
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'root_infra_admin']));

drop policy if exists compliance_settings_admin_all on public.compliance_settings;
drop policy if exists compliance_settings_admin_select on public.compliance_settings;
create policy compliance_settings_admin_select on public.compliance_settings
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists compliance_settings_admin_write on public.compliance_settings;
create policy compliance_settings_admin_write on public.compliance_settings
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']))
  with check (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin']));

drop policy if exists coupons_admin_all on public.coupons;
drop policy if exists coupons_admin_select on public.coupons;
create policy coupons_admin_select on public.coupons
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists coupons_admin_write on public.coupons;
create policy coupons_admin_write on public.coupons
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']))
  with check (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']));

drop policy if exists trek_pricing_admin_all on public.trek_pricing;
drop policy if exists trek_pricing_admin_select on public.trek_pricing;
create policy trek_pricing_admin_select on public.trek_pricing
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists trek_pricing_admin_write on public.trek_pricing;
create policy trek_pricing_admin_write on public.trek_pricing
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'finance_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'finance_admin', 'content_admin']));

drop policy if exists terms_admin_all on public.terms_documents;
drop policy if exists terms_admin_select on public.terms_documents;
create policy terms_admin_select on public.terms_documents
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists terms_admin_write on public.terms_documents;
create policy terms_admin_write on public.terms_documents
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'security_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'security_admin']));

drop policy if exists treks_admin_all on public.treks;
drop policy if exists treks_admin_select on public.treks;
create policy treks_admin_select on public.treks
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists treks_admin_write on public.treks;
create policy treks_admin_write on public.treks
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin']));

drop policy if exists audit_admin_read on public.audit_log;
create policy audit_admin_read on public.audit_log
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'root_infra_admin', 'read_only_auditor']));

drop policy if exists legal_acceptances_admin_select on public.user_legal_acceptances;
create policy legal_acceptances_admin_select on public.user_legal_acceptances
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists marketing_prefs_admin_select on public.user_marketing_preferences;
create policy marketing_prefs_admin_select on public.user_marketing_preferences
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists cookie_logs_admin_select on public.cookie_consent_logs;
create policy cookie_logs_admin_select on public.cookie_consent_logs
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists suppression_admin_all on public.marketing_suppression_list;
drop policy if exists suppression_admin_select on public.marketing_suppression_list;
create policy suppression_admin_select on public.marketing_suppression_list
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists suppression_admin_write on public.marketing_suppression_list;
create policy suppression_admin_write on public.marketing_suppression_list
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'support_admin']))
  with check (public.has_admin_role(array['super_admin', 'security_admin', 'support_admin']));

drop policy if exists guardian_admin_all on public.guardian_consents;
drop policy if exists guardian_admin_select on public.guardian_consents;
create policy guardian_admin_select on public.guardian_consents
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists guardian_admin_write on public.guardian_consents;
create policy guardian_admin_write on public.guardian_consents
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'support_admin']))
  with check (public.has_admin_role(array['super_admin', 'security_admin', 'support_admin']));

drop policy if exists privacy_requests_admin_all on public.privacy_requests;
drop policy if exists privacy_requests_admin_select on public.privacy_requests;
create policy privacy_requests_admin_select on public.privacy_requests
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists privacy_requests_admin_write on public.privacy_requests;
create policy privacy_requests_admin_write on public.privacy_requests
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'security_admin', 'support_admin']))
  with check (public.has_admin_role(array['super_admin', 'security_admin', 'support_admin']));

drop policy if exists destinations_admin_all on public.destinations;
drop policy if exists destinations_admin_select on public.destinations;
create policy destinations_admin_select on public.destinations
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists destinations_admin_write on public.destinations;
create policy destinations_admin_write on public.destinations
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists trek_images_admin_all on public.trek_images;
drop policy if exists trek_images_admin_select on public.trek_images;
create policy trek_images_admin_select on public.trek_images
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists trek_images_admin_write on public.trek_images;
create policy trek_images_admin_write on public.trek_images
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists trek_itinerary_admin_all on public.trek_itinerary_days;
drop policy if exists trek_itinerary_admin_select on public.trek_itinerary_days;
create policy trek_itinerary_admin_select on public.trek_itinerary_days
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists trek_itinerary_admin_write on public.trek_itinerary_days;
create policy trek_itinerary_admin_write on public.trek_itinerary_days
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists faqs_admin_all on public.faqs;
drop policy if exists faqs_admin_select on public.faqs;
create policy faqs_admin_select on public.faqs
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists faqs_admin_write on public.faqs;
create policy faqs_admin_write on public.faqs
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists homepage_sections_admin_all on public.homepage_sections;
drop policy if exists homepage_sections_admin_select on public.homepage_sections;
create policy homepage_sections_admin_select on public.homepage_sections
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists homepage_sections_admin_write on public.homepage_sections;
create policy homepage_sections_admin_write on public.homepage_sections
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists promo_banners_admin_all on public.promotional_banners;
drop policy if exists promo_banners_admin_select on public.promotional_banners;
create policy promo_banners_admin_select on public.promotional_banners
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists promo_banners_admin_write on public.promotional_banners;
create policy promo_banners_admin_write on public.promotional_banners
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin', 'finance_admin']));

drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read on public.profiles
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists bookings_admin_all on public.bookings;
drop policy if exists bookings_admin_select on public.bookings;
create policy bookings_admin_select on public.bookings
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists bookings_admin_write on public.bookings;
create policy bookings_admin_write on public.bookings
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'booking_admin', 'finance_admin', 'support_admin']))
  with check (public.has_admin_role(array['super_admin', 'booking_admin', 'finance_admin', 'support_admin']));

drop policy if exists coupon_redemptions_admin_all on public.coupon_redemptions;
drop policy if exists coupon_redemptions_admin_select on public.coupon_redemptions;
create policy coupon_redemptions_admin_select on public.coupon_redemptions
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists coupon_redemptions_admin_write on public.coupon_redemptions;
create policy coupon_redemptions_admin_write on public.coupon_redemptions
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']))
  with check (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']));

drop policy if exists plan_admin_all on public.planning_requests;
drop policy if exists plan_admin_select on public.planning_requests;
create policy plan_admin_select on public.planning_requests
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists plan_admin_write on public.planning_requests;
create policy plan_admin_write on public.planning_requests
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'booking_admin', 'support_admin']))
  with check (public.has_admin_role(array['super_admin', 'booking_admin', 'support_admin']));

drop policy if exists contact_admin_all on public.contact_messages;
drop policy if exists contact_admin_select on public.contact_messages;
create policy contact_admin_select on public.contact_messages
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists contact_admin_write on public.contact_messages;
create policy contact_admin_write on public.contact_messages
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'booking_admin', 'support_admin']))
  with check (public.has_admin_role(array['super_admin', 'booking_admin', 'support_admin']));

drop policy if exists cats_admin_all on public.trip_categories;
drop policy if exists cats_admin_select on public.trip_categories;
create policy cats_admin_select on public.trip_categories
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists cats_admin_write on public.trip_categories;
create policy cats_admin_write on public.trip_categories
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists batches_admin_all on public.batches;
drop policy if exists batches_admin_select on public.batches;
create policy batches_admin_select on public.batches
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists batches_admin_write on public.batches;
create policy batches_admin_write on public.batches
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists ann_admin_all on public.announcements;
drop policy if exists ann_admin_select on public.announcements;
create policy ann_admin_select on public.announcements
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists ann_admin_write on public.announcements;
create policy ann_admin_write on public.announcements
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists gallery_admin_all on public.gallery_images;
drop policy if exists gallery_admin_select on public.gallery_images;
create policy gallery_admin_select on public.gallery_images
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists gallery_admin_write on public.gallery_images;
create policy gallery_admin_write on public.gallery_images
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists nearby_admin_all on public.nearby_places;
drop policy if exists nearby_admin_select on public.nearby_places;
create policy nearby_admin_select on public.nearby_places
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists nearby_admin_write on public.nearby_places;
create policy nearby_admin_write on public.nearby_places
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists testimonials_admin_all on public.testimonials;
drop policy if exists testimonials_admin_select on public.testimonials;
create policy testimonials_admin_select on public.testimonials
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists testimonials_admin_write on public.testimonials;
create policy testimonials_admin_write on public.testimonials
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists homepage_admin_write on public.homepage_settings;
drop policy if exists homepage_admin_select on public.homepage_settings;
create policy homepage_admin_select on public.homepage_settings
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists homepage_admin_write_scoped on public.homepage_settings;
create policy homepage_admin_write_scoped on public.homepage_settings
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists park_info_admin_write on public.park_info;
drop policy if exists park_info_admin_select on public.park_info;
create policy park_info_admin_select on public.park_info
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists park_info_admin_write_scoped on public.park_info;
create policy park_info_admin_write_scoped on public.park_info
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists park_trails_admin_all on public.park_trails;
drop policy if exists park_trails_admin_select on public.park_trails;
create policy park_trails_admin_select on public.park_trails
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists park_trails_admin_write on public.park_trails;
create policy park_trails_admin_write on public.park_trails
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists park_wildlife_admin_all on public.park_wildlife;
drop policy if exists park_wildlife_admin_select on public.park_wildlife;
create policy park_wildlife_admin_select on public.park_wildlife
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists park_wildlife_admin_write on public.park_wildlife;
create policy park_wildlife_admin_write on public.park_wildlife
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists social_admin_all on public.social_links;
drop policy if exists social_admin_select on public.social_links;
create policy social_admin_select on public.social_links
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists social_admin_write on public.social_links;
create policy social_admin_write on public.social_links
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists trek_guidelines_admin_write on public.trek_guidelines;
drop policy if exists trek_guidelines_admin_select on public.trek_guidelines;
create policy trek_guidelines_admin_select on public.trek_guidelines
  for select to authenticated using (public.has_admin_role(null));
drop policy if exists trek_guidelines_admin_write_scoped on public.trek_guidelines;
create policy trek_guidelines_admin_write_scoped on public.trek_guidelines
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

-- ── 8. STORAGE HARDENING (NON-FATAL IF OWNED BY supabase_storage_admin) ──────
do $$
begin
  update storage.buckets
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id in ('trek-images', 'gallery-images', 'hero-images');

  execute 'drop policy if exists "Admin images write" on storage.objects';
  execute $p$create policy "Admin images write" on storage.objects
    for insert to authenticated with check (
      bucket_id in ('trek-images', 'gallery-images', 'hero-images')
      and public.has_admin_role(array['super_admin', 'content_admin'])
    )$p$;

  execute 'drop policy if exists "Admin images update" on storage.objects';
  execute $p$create policy "Admin images update" on storage.objects
    for update to authenticated using (
      bucket_id in ('trek-images', 'gallery-images', 'hero-images')
      and public.has_admin_role(array['super_admin', 'content_admin'])
    ) with check (
      bucket_id in ('trek-images', 'gallery-images', 'hero-images')
      and public.has_admin_role(array['super_admin', 'content_admin'])
    )$p$;

  execute 'drop policy if exists "Admin images delete" on storage.objects';
  execute $p$create policy "Admin images delete" on storage.objects
    for delete to authenticated using (
      bucket_id in ('trek-images', 'gallery-images', 'hero-images')
      and public.has_admin_role(array['super_admin', 'content_admin'])
    )$p$;
exception when insufficient_privilege then
  raise notice 'STAGE6_STORAGE_NOTICE: Skipped storage.objects policy updates under % (verify/update via Storage UI or storage owner).', current_user;
end $$;

-- ── 9. POST-CREATION VERIFICATION INSIDE TRANSACTION ─────────────────────────
do $$
declare
  v_bad text;
begin
  select string_agg(t, ', ')
  into v_bad
  from unnest(array[
    'admin_role_assignments','visual_pages','content_revisions','publish_requests',
    'site_themes','privileged_sessions','security_incidents','email_settings',
    'email_templates','email_delivery_logs','cloud_migration_plans','backup_policies','backup_records'
  ]) t
  left join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = t and c.relkind = 'r'
  where c.oid is null or c.relrowsecurity is not true;

  if v_bad is not null then
    raise exception 'ABORTED (Stage 6): Missing or RLS-disabled Stage 6 table(s): %.', v_bad;
  end if;

  if exists (
    select 1 from pg_policies where schemaname = 'public'
      and (policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
  ) then
    raise exception 'ABORTED (Stage 6): Legacy Stage 1–5 broad admin policy still exists.';
  end if;

  if not exists (
    select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
    where c.relnamespace = 'public'::regnamespace and c.relname = 'publish_requests' and t.tgname = 'trg_publish_requests_guard' and t.tgenabled = 'O'
  ) then
    raise exception 'ABORTED (Stage 6): Trigger trg_publish_requests_guard missing or disabled.';
  end if;

  raise notice 'STAGE6_MIGRATION_COMMITTED (13 tables, 10 hardened functions, trg_publish_requests_guard, 0 auto-promoted admins).';
end $$;

commit;

-- Summary readout
select
  (select count(*) from information_schema.tables where table_schema='public') as total_public_tables_now,
  (select count(*) from public.admin_role_assignments) as admin_assignments_count,
  (select count(*) from public.visual_pages) as seeded_visual_pages,
  (select count(*) from public.email_templates) as seeded_email_templates,
  (select count(*) from public.backup_policies where id = 1) as backup_policy_singleton,
  (select count(*) from public.email_settings where id = 1) as email_settings_singleton;
