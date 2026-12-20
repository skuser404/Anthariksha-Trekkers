-- =============================================================================
-- STEP 96 — Enterprise Traveller Review, Provider Ratings, Leader QR & 24h Cooldown
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR MANUAL OWNER REVIEW & EXECUTION — DO NOT AUTO-RUN.
-- DEPENDS ON    : Steps 03, 11, 12, 15, 17, 33, 35, 45, 47, 50, 92 committed.
-- REUSES        : public.testimonials, public.bookings, public.batches,
--                 public.trek_departures, public.departure_passenger_assignments,
--                 public.bus_assignments, public.homestays, public.audit_log,
--                 reviews.view / reviews.moderate / reviews.publish permissions,
--                 public.admin_mfa_satisfied(), storage.buckets.
-- ROLLBACK      : 96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql
-- VERIFY        : 97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_missing text;
begin
  select string_agg(t, ', ') into v_missing
  from unnest(array[
    'public.testimonials', 'public.bookings', 'public.treks',
    'public.batches', 'public.homestays', 'public.trek_departures',
    'public.bus_assignments', 'public.departure_passenger_assignments',
    'public.audit_log'
  ]) t
  where to_regclass(t) is null;
  if v_missing is not null then
    raise exception 'ABORTED (step 96, zero changes): missing table(s) %.', v_missing;
  end if;
  if to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public.admin_mfa_satisfied()') is null
     or to_regprocedure('public.fn_testimonials_guard()') is null
     or to_regprocedure('public.moderate_trek_review(uuid,text,text)') is null then
    raise exception 'ABORTED (step 96, zero changes): IAM/MFA/review RPC prerequisites missing.';
  end if;
end $$;

-- ── 1. TREK LEADERS (Admin-configurable dropdown + QR binding, no employee PII) ─
create table if not exists public.trek_leaders (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint trek_leaders_slug_chk check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  display_name text not null
    constraint trek_leaders_name_chk check (char_length(btrim(display_name)) between 2 and 80 and display_name !~ '[<>]'),
  is_active boolean not null default true,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.trek_leaders (slug, display_name, is_active, display_order) values
  ('manoj', 'Manoj', true, 10),
  ('harsh', 'Harsh', true, 20),
  ('hari-krishna', 'Hari Krishna', true, 30),
  ('sunil', 'Sunil', true, 40),
  ('devaraju', 'Devaraju', true, 50)
on conflict (slug) do nothing;

alter table public.trek_leaders enable row level security;

drop policy if exists trek_leaders_public_active_read on public.trek_leaders;
create policy trek_leaders_public_active_read on public.trek_leaders
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists trek_leaders_admin_all_read on public.trek_leaders;
create policy trek_leaders_admin_all_read on public.trek_leaders
  for select to authenticated
  using (public.has_admin_permission('reviews', 'view') or public.has_admin_permission('treks', 'view'));

revoke insert, update, delete, truncate on table public.trek_leaders from public, anon, authenticated;
grant select (id, slug, display_name, is_active, display_order) on table public.trek_leaders to anon, authenticated;

-- ── 2. ADMIN-ONLY QR TOKENS (SHA-256 hash stored, unguessable, expiring, revocable) ───
create table if not exists public.review_qr_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique
    constraint review_qr_tokens_hash_chk check (token_hash ~ '^[0-9a-f]{64}$'),
  token_prefix text not null
    constraint review_qr_tokens_prefix_chk check (token_prefix ~ '^[A-Za-z0-9_-]{4,12}$'),
  token_type text not null default 'leader'
    constraint review_qr_tokens_type_chk check (token_type in ('leader', 'campaign', 'general')),
  trek_leader_id uuid references public.trek_leaders(id) on delete cascade,
  campaign_slug text
    constraint review_qr_tokens_campaign_chk check (campaign_slug is null or campaign_slug ~ '^[a-z0-9-]{2,80}$'),
  label text
    constraint review_qr_tokens_label_chk check (label is null or (char_length(btrim(label)) <= 120 and label !~ '[<>]')),
  is_active boolean not null default true,
  expires_at timestamptz not null default (now() + interval '365 days'),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint review_qr_tokens_scope_chk check (
    (token_type = 'leader' and trek_leader_id is not null and campaign_slug is null)
    or (token_type = 'campaign' and trek_leader_id is null and campaign_slug is not null)
    or (token_type = 'general' and trek_leader_id is null)
  )
);

create index if not exists review_qr_tokens_leader_idx
  on public.review_qr_tokens (trek_leader_id, is_active, created_at desc);

alter table public.review_qr_tokens enable row level security;

-- Public/travellers NEVER enumerate tokens directly; only admins with reviews.view/moderate may list safe columns.
drop policy if exists review_qr_tokens_admin_read on public.review_qr_tokens;
create policy review_qr_tokens_admin_read on public.review_qr_tokens
  for select to authenticated
  using (public.has_admin_permission('reviews', 'view') or public.has_admin_permission('reviews', 'moderate'));

revoke all on table public.review_qr_tokens from public, anon, authenticated;
grant select (
  id, token_prefix, token_type, trek_leader_id, campaign_slug,
  label, is_active, expires_at, revoked_at, revoked_by, created_by, created_at
) on table public.review_qr_tokens to authenticated;

-- ── 3. BOOKING / DEPARTURE VERIFIED PROVIDER LINKS (Additive, nullable) ───────
alter table public.trek_departures
  add column if not exists homestay_id uuid references public.homestays(id) on delete set null,
  add column if not exists jeep_provider text
    constraint trek_departures_jeep_chk check (jeep_provider is null or (char_length(jeep_provider) <= 120 and jeep_provider !~ '[<>]'));

alter table public.bookings
  add column if not exists batch_id uuid references public.batches(id) on delete set null,
  add column if not exists homestay_id uuid references public.homestays(id) on delete set null,
  add column if not exists bus_provider text
    constraint bookings_bus_provider_chk check (bus_provider is null or (char_length(bus_provider) <= 120 and bus_provider !~ '[<>]')),
  add column if not exists jeep_provider text
    constraint bookings_jeep_provider_chk check (jeep_provider is null or (char_length(jeep_provider) <= 120 and jeep_provider !~ '[<>]')),
  add column if not exists assigned_leader_id uuid references public.trek_leaders(id) on delete set null;

-- ── 4. ADDITIVE REVIEW SYSTEM UPGRADE ON public.testimonials ─────────────────
alter table public.testimonials
  add column if not exists private_traveller_name text,
  add column if not exists batch_id uuid references public.batches(id) on delete set null,
  add column if not exists batch_label text,
  add column if not exists trek_date_snapshot date,
  add column if not exists qr_token_id uuid references public.review_qr_tokens(id) on delete set null,
  add column if not exists campaign_slug text,
  add column if not exists idempotency_key text,
  -- Service category ratings: NULL represents "Not Applicable", 1..5 represents valid rating (never 0)
  add column if not exists bus_used boolean,
  add column if not exists bus_provider_name text,
  add column if not exists bus_rating smallint constraint testimonials_bus_rating_chk check (bus_rating is null or bus_rating between 1 and 5),
  add column if not exists bus_subratings jsonb not null default '{}'::jsonb,
  add column if not exists bus_feedback text,
  add column if not exists homestay_id uuid references public.homestays(id) on delete set null,
  add column if not exists homestay_name text,
  add column if not exists homestay_rating smallint constraint testimonials_homestay_rating_chk check (homestay_rating is null or homestay_rating between 1 and 5),
  add column if not exists homestay_subratings jsonb not null default '{}'::jsonb,
  add column if not exists homestay_feedback text,
  add column if not exists jeep_used boolean,
  add column if not exists jeep_provider_name text,
  add column if not exists jeep_rating smallint constraint testimonials_jeep_rating_chk check (jeep_rating is null or jeep_rating between 1 and 5),
  add column if not exists jeep_subratings jsonb not null default '{}'::jsonb,
  add column if not exists jeep_feedback text,
  add column if not exists trek_leader_id uuid references public.trek_leaders(id) on delete set null,
  add column if not exists trek_leader_name text,
  add column if not exists trek_leader_rating smallint constraint testimonials_leader_rating_chk check (trek_leader_rating is null or trek_leader_rating between 1 and 5),
  add column if not exists trek_leader_subratings jsonb not null default '{}'::jsonb,
  add column if not exists trek_leader_feedback text,
  add column if not exists leader_locked_by_qr boolean not null default false,
  add column if not exists food_used boolean,
  add column if not exists food_rating smallint constraint testimonials_food_rating_chk check (food_rating is null or food_rating between 1 and 5),
  add column if not exists food_subratings jsonb not null default '{}'::jsonb,
  add column if not exists food_feedback text,
  add column if not exists general_suggestion text,
  -- Consents & certificates
  add column if not exists public_name_consent boolean not null default false,
  add column if not exists consent_version text,
  add column if not exists consent_recorded_at timestamptz,
  add column if not exists certificate_full_name text,
  add column if not exists certificate_email text,
  add column if not exists photo_paths jsonb not null default '[]'::jsonb,
  add column if not exists photo_permission_granted boolean not null default false,
  add column if not exists photo_permission_at timestamptz,
  add column if not exists photo_moderation_status text not null default 'none'
    constraint testimonials_photo_mod_chk check (photo_moderation_status in ('none', 'pending', 'approved', 'rejected'));

-- Backfill legacy step-12 customer reviews that already explicitly granted public permission
update public.testimonials
set public_name_consent = true,
    consent_version = coalesce(consent_version, 'pre-96-legacy'),
    consent_recorded_at = coalesce(consent_recorded_at, permission_granted_at)
where permission_granted = true
  and public_name_consent = false
  and consent_version is null;

create unique index if not exists testimonials_user_idempotency_uidx
  on public.testimonials (user_id, idempotency_key)
  where user_id is not null and idempotency_key is not null;

create index if not exists testimonials_homestay_idx
  on public.testimonials (homestay_id, created_at desc)
  where homestay_id is not null;

create index if not exists testimonials_trek_leader_idx
  on public.testimonials (trek_leader_id, created_at desc)
  where trek_leader_id is not null;

-- Lock down direct anon SELECT columns AND scope testimonials_public_read strictly to anon.
-- Signed-in authenticated customers use get_public_trek_reviews() for public testimonials,
-- testimonials_self_read (user_id = auth.uid()) for their own rows, and testimonials_admin_all for admins,
-- preventing any authenticated user from reading another customer's certificate_email or private_traveller_name directly.
drop policy if exists testimonials_public_read on public.testimonials;
create policy testimonials_public_read on public.testimonials
  for select to anon
  using (is_published = true and moderation_status = 'approved' and permission_granted = true);

revoke select on table public.testimonials from anon;
grant select (
  id, reviewer_name, trek_id, rating, body, review_date, display_order, created_at,
  avatar_url, category, source, is_verified, is_featured, is_published,
  moderation_status, permission_granted, public_name_consent,
  bus_rating, bus_subratings, bus_feedback, bus_provider_name,
  homestay_id, homestay_name, homestay_rating, homestay_subratings, homestay_feedback,
  jeep_rating, jeep_subratings, jeep_feedback, jeep_provider_name,
  trek_leader_id, trek_leader_name, trek_leader_rating, trek_leader_subratings, trek_leader_feedback,
  food_rating, food_subratings, food_feedback,
  photo_paths, photo_permission_granted, photo_moderation_status
) on table public.testimonials to anon;

-- ── 5. 24-HOUR ACCOUNT COOLDOWN LEDGER ───────────────────────────────────────
create table if not exists public.review_account_cooldowns (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_review_id uuid references public.testimonials(id) on delete set null,
  cooldown_until timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.review_account_cooldowns enable row level security;
revoke all on table public.review_account_cooldowns from public, anon, authenticated;

-- ── 6. PRIVATE STORAGE BUCKET FOR TRAVELLER REVIEW PHOTOS ────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'review-photos',
  'review-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create or replace function public.can_view_review_photo(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.testimonials t
    where t.photo_paths @> jsonb_build_array(p_storage_path)
      and (
        t.user_id = (select auth.uid())
        or public.has_admin_permission('reviews', 'view')
        or public.has_admin_permission('reviews', 'moderate')
        or (
          t.is_published = true
          and t.moderation_status = 'approved'
          and t.permission_granted = true
          and t.photo_permission_granted = true
          and t.photo_moderation_status = 'approved'
        )
      )
  );
$$;

revoke all on function public.can_view_review_photo(text) from public;
grant execute on function public.can_view_review_photo(text) to anon, authenticated;

drop policy if exists review_photos_author_upload on storage.objects;
create policy review_photos_author_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = 'reviews'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists review_photos_authorized_read on storage.objects;
create policy review_photos_authorized_read on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'review-photos'
    and (
      public.can_view_review_photo(name)
      or (
        auth.uid() is not null
        and (storage.foldername(name))[1] = 'reviews'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
    )
  );

-- ── 7. GUARD & AUDIT TRIGGER UPDATES ─────────────────────────────────────────
create or replace function public.fn_testimonials_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  new.updated_at := now();

  if tg_op = 'UPDATE' and new.source = 'customer' and v_uid is not null and v_uid is distinct from old.user_id then
    -- Moderators may never tamper with author's ratings, feedback text, leader link, or identity links.
    if new.rating is distinct from old.rating
       or new.body is distinct from old.body
       or new.user_id is distinct from old.user_id
       or new.booking_id is distinct from old.booking_id
       or new.trek_id is distinct from old.trek_id
       or new.reviewer_name is distinct from old.reviewer_name
       or new.private_traveller_name is distinct from old.private_traveller_name
       or new.bus_rating is distinct from old.bus_rating
       or new.homestay_rating is distinct from old.homestay_rating
       or new.jeep_rating is distinct from old.jeep_rating
       or new.trek_leader_rating is distinct from old.trek_leader_rating
       or new.food_rating is distinct from old.food_rating
       or new.certificate_full_name is distinct from old.certificate_full_name
       or new.certificate_email is distinct from old.certificate_email then
      raise exception 'Customer review content can only be changed by its author.' using errcode = '42501';
    end if;
    if new.permission_granted and not old.permission_granted then
      raise exception 'Only the reviewer can grant publication permission for a customer review.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' and new.source = 'customer' and v_uid is not null and v_uid is distinct from new.user_id then
    raise exception 'Customer reviews can only be created by the reviewer.' using errcode = '42501';
  end if;

  if new.source <> 'customer' and new.permission_granted
     and (tg_op = 'INSERT' or not old.permission_granted)
     and coalesce(new.permission_source, '') <> 'offline_recorded' then
    raise exception 'Publication permission for editorial testimonials must be recorded as offline_recorded with a reason.' using errcode = '22023';
  end if;

  -- Enforce anonymous public reviewer_name whenever public_name_consent is false on customer reviews
  if new.source = 'customer' and not coalesce(new.public_name_consent, false) then
    new.reviewer_name := 'Anonymous';
  end if;

  if new.permission_granted and (tg_op = 'INSERT' or not old.permission_granted) then
    new.permission_granted_at := now();
    new.permission_revoked_at := null;
  elsif not new.permission_granted and tg_op = 'UPDATE' and old.permission_granted then
    new.permission_revoked_at := now();
  end if;

  if new.moderation_status <> 'approved' or not new.permission_granted then
    new.is_published := false;
  end if;

  return new;
end;
$$;

-- ── 8. QR RESOLUTION & LEADER MANAGEMENT RPCs ────────────────────────────────
create or replace function public.resolve_review_qr_token(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_tok text := btrim(coalesce(p_token, ''));
  v_hash text;
  v_rec record;
begin
  if v_tok !~ '^[A-Za-z0-9_-]{32,96}$' then
    return jsonb_build_object('valid', false);
  end if;

  v_hash := encode(extensions.digest(convert_to(v_tok, 'UTF8'), 'sha256'), 'hex');

  select q.id as qr_token_id, q.token_type, q.trek_leader_id, q.campaign_slug, q.label,
         l.display_name as leader_name, l.is_active as leader_active
    into v_rec
  from public.review_qr_tokens q
  left join public.trek_leaders l on l.id = q.trek_leader_id
  where q.token_hash = v_hash
    and q.is_active = true
    and q.revoked_at is null
    and (q.expires_at is null or q.expires_at > now());

  if not found then
    return jsonb_build_object('valid', false);
  end if;
  if v_rec.token_type = 'leader' and not coalesce(v_rec.leader_active, false) then
    return jsonb_build_object('valid', false);
  end if;

  return jsonb_build_object(
    'valid', true,
    'qr_token_id', v_rec.qr_token_id,
    'token_type', v_rec.token_type,
    'leader_id', v_rec.trek_leader_id,
    'leader_name', v_rec.leader_name,
    'campaign_slug', v_rec.campaign_slug,
    'locked', (v_rec.token_type = 'leader')
  );
end;
$$;

revoke all on function public.resolve_review_qr_token(text) from public;
grant execute on function public.resolve_review_qr_token(text) to anon, authenticated;

create or replace function public.admin_upsert_trek_leader(
  p_id uuid default null,
  p_display_name text default null,
  p_is_active boolean default true,
  p_display_order integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_display_name, ''));
  v_slug text;
  v_row public.trek_leaders;
begin
  if v_uid is null or not (public.has_admin_permission('reviews', 'moderate') or public.has_admin_permission('treks', 'edit')) then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required.' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 or v_name ~ '[<>]' then
    raise exception 'Leader display name must be 2–80 characters with no HTML brackets.' using errcode = '22023';
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  if p_id is not null then
    update public.trek_leaders
    set display_name = v_name,
        is_active = coalesce(p_is_active, true),
        display_order = coalesce(p_display_order, display_order),
        updated_at = now(),
        updated_by = v_uid
    where id = p_id
    returning * into v_row;
    if not found then raise exception 'Trek leader not found.' using errcode = 'P0002'; end if;
  else
    insert into public.trek_leaders (slug, display_name, is_active, display_order, updated_by)
    values (v_slug, v_name, coalesce(p_is_active, true), coalesce(p_display_order, 100), v_uid)
    on conflict (slug) do update
      set display_name = excluded.display_name,
          is_active = excluded.is_active,
          display_order = excluded.display_order,
          updated_at = now(),
          updated_by = v_uid
    returning * into v_row;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'trek_leader_upserted', 'trek_leaders', v_row.id::text,
          jsonb_build_object('display_name', v_row.display_name, 'is_active', v_row.is_active));

  return to_jsonb(v_row);
end;
$$;

create or replace function public.admin_issue_review_qr_token(
  p_leader_id uuid default null,
  p_token_type text default 'leader',
  p_campaign_slug text default null,
  p_label text default null,
  p_revoke_existing boolean default false,
  p_expires_in_days integer default 365
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_type text := lower(btrim(coalesce(p_token_type, 'leader')));
  v_campaign text := nullif(lower(btrim(coalesce(p_campaign_slug, ''))), '');
  v_days integer := least(greatest(coalesce(p_expires_in_days, 365), 1), 1095);
  v_token text;
  v_hash text;
  v_prefix text;
  v_row public.review_qr_tokens;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required to issue QR tokens.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required.' using errcode = '42501';
  end if;
  if v_type not in ('leader', 'campaign', 'general') then
    raise exception 'Invalid QR token type.' using errcode = '22023';
  end if;

  if v_type = 'leader' then
    v_campaign := null;
    if p_leader_id is null or not exists (select 1 from public.trek_leaders l where l.id = p_leader_id and l.is_active = true) then
      raise exception 'Active trek leader required for leader QR.' using errcode = '22023';
    end if;
    if coalesce(p_revoke_existing, false) then
      update public.review_qr_tokens
      set is_active = false, revoked_at = now(), revoked_by = v_uid
      where trek_leader_id = p_leader_id and token_type = 'leader' and is_active = true;
    end if;
  elsif v_type = 'campaign' then
    if p_leader_id is not null or v_campaign is null then
      raise exception 'Campaign QR requires campaign_slug and cannot bind a leader.' using errcode = '22023';
    end if;
  else
    if p_leader_id is not null then
      raise exception 'General QR cannot bind a trek leader.' using errcode = '22023';
    end if;
  end if;

  v_token := replace(replace(encode(extensions.gen_random_bytes(27), 'base64'), '+', '-'), '/', '_');
  v_token := rtrim(v_token, '=');
  v_hash := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');
  v_prefix := left(v_token, 6);

  insert into public.review_qr_tokens (
    token_hash, token_prefix, token_type, trek_leader_id, campaign_slug, label, expires_at, created_by
  )
  values (
    v_hash, v_prefix, v_type,
    case when v_type = 'leader' then p_leader_id else null end,
    v_campaign,
    nullif(btrim(coalesce(p_label, '')), ''),
    now() + make_interval(days => v_days),
    v_uid
  )
  returning * into v_row;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'review_qr_issued', 'review_qr_tokens', v_row.id::text,
          jsonb_build_object(
            'token_prefix', v_prefix,
            'token_type', v_row.token_type,
            'trek_leader_id', v_row.trek_leader_id,
            'campaign_slug', v_row.campaign_slug,
            'expires_at', v_row.expires_at
          ));

  -- Plaintext token returned ONCE to the issuing moderator; only SHA-256 hash persists in database.
  return (to_jsonb(v_row) - 'token_hash') || jsonb_build_object('token', v_token);
end;
$$;

create or replace function public.admin_revoke_review_qr_token(p_token_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.review_qr_tokens;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required.' using errcode = '42501';
  end if;

  update public.review_qr_tokens
  set is_active = false, revoked_at = now(), revoked_by = v_uid
  where id = p_token_id and is_active = true
  returning * into v_row;

  if not found then
    raise exception 'Active QR token not found.' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'review_qr_revoked', 'review_qr_tokens', v_row.id::text,
          jsonb_build_object('trek_leader_id', v_row.trek_leader_id, 'reason', left(coalesce(p_reason, 'Admin revoked'), 200)));

  return jsonb_build_object('ok', true, 'revoked', true, 'id', v_row.id);
end;
$$;

revoke all on function public.admin_upsert_trek_leader(uuid, text, boolean, integer) from public, anon;
grant execute on function public.admin_upsert_trek_leader(uuid, text, boolean, integer) to authenticated;
revoke all on function public.admin_issue_review_qr_token(uuid, text, text, text, boolean, integer) from public, anon;
grant execute on function public.admin_issue_review_qr_token(uuid, text, text, text, boolean, integer) to authenticated;
revoke all on function public.admin_revoke_review_qr_token(uuid, text) from public, anon;
grant execute on function public.admin_revoke_review_qr_token(uuid, text) to authenticated;

-- ── 9. UPDATED CUSTOMER ELIGIBILITY (Booking + Provider Context + 24h Cooldown) ─
create or replace function public.get_my_review_eligibility()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cooldown timestamptz;
  v_bookings jsonb;
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;

  select c.cooldown_until into v_cooldown
  from public.review_account_cooldowns c
  where c.user_id = v_uid and c.cooldown_until > now();

  select coalesce(jsonb_agg(jsonb_build_object(
    'booking_id', b.id,
    'booking_ref', coalesce(b.booking_code, b.booking_ref),
    'trek_id', b.trek_id,
    'trek_name', coalesce(tr.name, b.trek_name, b.trek_id),
    'trek_date', b.trek_date,
    'batch_id', b.batch_id,
    'batch_code', bt.batch_code,
    'batch_label', coalesce(bt.batch_code, bt.title, to_char(b.trek_date, 'DD Mon YYYY')),
    'homestay_id', coalesce(b.homestay_id, td.homestay_id),
    'homestay_name', h.name,
    'bus_provider', coalesce(b.bus_provider, ba.bus_operator, ba.bus_name),
    'jeep_provider', coalesce(b.jeep_provider, td.jeep_provider),
    'assigned_leader_id', b.assigned_leader_id,
    'assigned_leader_name', tl.display_name,
    'review_id', t.id,
    'review_status', t.moderation_status,
    'is_published', t.is_published,
    'permission_granted', t.permission_granted,
    'cooldown_until', v_cooldown
  ) order by b.trek_date desc), '[]'::jsonb)
  into v_bookings
  from public.bookings b
  left join public.treks tr on tr.id = b.trek_id
  left join public.batches bt on bt.id = b.batch_id
  left join public.trek_departures td on td.id = bt.departure_id
  left join public.departure_passenger_assignments dpa on dpa.booking_id = b.id
  left join public.bus_assignments ba on ba.id = dpa.bus_id
  left join public.homestays h on h.id = coalesce(b.homestay_id, td.homestay_id)
  left join public.trek_leaders tl on tl.id = b.assigned_leader_id
  left join public.testimonials t on t.booking_id = b.id
  where b.user_id = v_uid
    and b.status in ('confirmed', 'completed')
    and b.trek_date is not null
    and b.trek_date < current_date;

  return coalesce(v_bookings, '[]'::jsonb);
end;
$$;

revoke all on function public.get_my_review_eligibility() from public, anon;
grant execute on function public.get_my_review_eligibility() to authenticated;

-- ── 10. TRANSACTIONAL REVIEW SUBMISSION + 24H COOLDOWN + IDEMPOTENCY ─────────
create or replace function public._submit_review_core(
  p_booking_id uuid,
  p_rating integer,
  p_body text,
  p_permission_granted boolean default true,
  p_public_name_consent boolean default false,
  p_display_name text default null,
  p_idempotency_key text default null,
  p_qr_token text default null,
  p_trek_leader_id uuid default null,
  p_bus_used boolean default null,
  p_bus_rating integer default null,
  p_bus_subratings jsonb default null,
  p_bus_feedback text default null,
  p_homestay_used boolean default null,
  p_homestay_rating integer default null,
  p_homestay_subratings jsonb default null,
  p_homestay_feedback text default null,
  p_jeep_used boolean default null,
  p_jeep_rating integer default null,
  p_jeep_subratings jsonb default null,
  p_jeep_feedback text default null,
  p_trek_leader_rating integer default null,
  p_trek_leader_subratings jsonb default null,
  p_trek_leader_feedback text default null,
  p_food_used boolean default null,
  p_food_rating integer default null,
  p_food_subratings jsonb default null,
  p_food_feedback text default null,
  p_general_suggestion text default null,
  p_certificate_full_name text default null,
  p_certificate_email text default null,
  p_photo_paths jsonb default '[]'::jsonb,
  p_photo_permission_granted boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.testimonials;
  v_booking record;
  v_cooldown record;
  v_qr record;
  v_idem text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), '[<>]', '', 'g'));
  v_private_name text;
  v_public_name text;
  v_consent boolean := coalesce(p_public_name_consent, false);
  v_pub_perm boolean := coalesce(p_permission_granted, true);
  v_leader_id uuid := p_trek_leader_id;
  v_leader_name text;
  v_leader_locked boolean := false;
  v_qr_id uuid := null;
  v_campaign_slug text := null;
  v_homestay_id uuid := null;
  v_homestay_name text := null;
  v_bus_provider text := null;
  v_jeep_provider text := null;
  v_batch_label text := null;
  v_cert_name text := nullif(btrim(regexp_replace(coalesce(p_certificate_full_name, ''), '\s+', ' ', 'g')), '');
  v_cert_email text := nullif(lower(btrim(coalesce(p_certificate_email, ''))), '');
  v_photos jsonb := case when jsonb_typeof(p_photo_paths) = 'array' then p_photo_paths else '[]'::jsonb end;
  v_photo_count integer := jsonb_array_length(v_photos);
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in to submit your review.' using errcode = '42501';
  end if;

  -- Serialize concurrent submissions from the same account across devices/tabs.
  perform pg_advisory_xact_lock(hashtext('review_submit:' || v_uid::text));

  if v_idem is not null then
    if char_length(v_idem) > 100 then
      raise exception 'Invalid submission reference.' using errcode = '22023';
    end if;
    select * into v_existing
    from public.testimonials t
    where t.user_id = v_uid and t.idempotency_key = v_idem;
    if found then
      return jsonb_build_object(
        'ok', true,
        'review_id', v_existing.id,
        'moderation_status', v_existing.moderation_status,
        'idempotent_replay', true
      );
    end if;
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Overall trek experience rating must be 1 to 5 stars.' using errcode = '22023';
  end if;
  if char_length(v_body) > 1200 then
    raise exception 'Overall review must be 1200 characters or fewer.' using errcode = '22023';
  end if;

  -- Server-enforced 24-hour account cooldown check
  select * into v_cooldown
  from public.review_account_cooldowns c
  where c.user_id = v_uid and c.cooldown_until > now()
  for update;
  if found then
    raise exception 'You have already submitted a review within the last 24 hours. You can submit again after %.',
      to_char(v_cooldown.cooldown_until at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI "IST"')
      using errcode = '22023';
  end if;

  -- Validate secondary ratings: NULL (Not Applicable) or integer 1..5
  if (p_bus_rating is not null and (p_bus_rating < 1 or p_bus_rating > 5))
     or (p_homestay_rating is not null and (p_homestay_rating < 1 or p_homestay_rating > 5))
     or (p_jeep_rating is not null and (p_jeep_rating < 1 or p_jeep_rating > 5))
     or (p_trek_leader_rating is not null and (p_trek_leader_rating < 1 or p_trek_leader_rating > 5))
     or (p_food_rating is not null and (p_food_rating < 1 or p_food_rating > 5)) then
    raise exception 'Service ratings must be 1 to 5 stars or Not Applicable.' using errcode = '22023';
  end if;

  if v_cert_email is not null and v_cert_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$' then
    raise exception 'Enter a valid email address for certificate delivery.' using errcode = '22023';
  end if;
  if v_cert_name is not null and (char_length(v_cert_name) < 2 or char_length(v_cert_name) > 120 or v_cert_name ~ '[<>]') then
    raise exception 'Certificate name must be 2–120 characters with no HTML characters.' using errcode = '22023';
  end if;
  if v_photo_count > 4 then
    raise exception 'You can upload up to 4 review photos per submission.' using errcode = '22023';
  end if;
  if v_photo_count > 0 then
    if exists (
      select 1
      from jsonb_array_elements_text(v_photos) as elem(path)
      where elem.path !~ ('^reviews/' || v_uid::text || '/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$')
    ) then
      raise exception 'Invalid review photo storage path.' using errcode = '42501';
    end if;
  end if;

  -- Validate booking ownership, completion & verified providers on the server
  select b.id, b.user_id, b.trek_id, b.trek_date, b.status, b.batch_id,
         coalesce(b.homestay_id, td.homestay_id) as verified_homestay_id,
         h.name as verified_homestay_name,
         coalesce(b.bus_provider, ba.bus_operator, ba.bus_name) as verified_bus_provider,
         coalesce(b.jeep_provider, td.jeep_provider) as verified_jeep_provider,
         coalesce(bt.batch_code, bt.title) as verified_batch_label
    into v_booking
  from public.bookings b
  left join public.batches bt on bt.id = b.batch_id
  left join public.trek_departures td on td.id = bt.departure_id
  left join public.departure_passenger_assignments dpa on dpa.booking_id = b.id
  left join public.bus_assignments ba on ba.id = dpa.bus_id
  left join public.homestays h on h.id = coalesce(b.homestay_id, td.homestay_id)
  where b.id = p_booking_id
  for update of b;

  if not found or v_booking.user_id is distinct from v_uid then
    raise exception 'Verified booking not found for this account.' using errcode = '42501';
  end if;
  if v_booking.status not in ('confirmed', 'completed') or v_booking.trek_date is null or v_booking.trek_date >= current_date then
    raise exception 'Reviews open after your confirmed trek date has passed.' using errcode = '22023';
  end if;
  if exists (select 1 from public.testimonials t where t.booking_id = p_booking_id) then
    raise exception 'A review has already been submitted for this booking.' using errcode = '23505';
  end if;

  -- Validate QR token on server via SHA-256 hash if supplied; leader QR enforces read-only leader lock
  if nullif(btrim(coalesce(p_qr_token, '')), '') is not null then
    if btrim(p_qr_token) !~ '^[A-Za-z0-9_-]{32,96}$' then
      raise exception 'This QR code is invalid or has been revoked.' using errcode = '22023';
    end if;
    select q.id, q.token_type, q.trek_leader_id, q.campaign_slug
      into v_qr
    from public.review_qr_tokens q
    where q.token_hash = encode(extensions.digest(convert_to(btrim(p_qr_token), 'UTF8'), 'sha256'), 'hex')
      and q.is_active = true
      and q.revoked_at is null
      and (q.expires_at is null or q.expires_at > now());
    if not found then
      raise exception 'This QR code is invalid or has been revoked.' using errcode = '22023';
    end if;
    v_qr_id := v_qr.id;
    v_campaign_slug := v_qr.campaign_slug;
    if v_qr.token_type = 'leader' then
      v_leader_id := v_qr.trek_leader_id;
      v_leader_locked := true;
    end if;
  end if;

  if v_leader_id is not null then
    select l.display_name into v_leader_name
    from public.trek_leaders l
    where l.id = v_leader_id and l.is_active = true;
    if not found then
      raise exception 'Selected trek leader is invalid or inactive.' using errcode = '22023';
    end if;
  end if;

  -- Verify homestay only when associated with booking/departure (never arbitrary user-supplied provider)
  if coalesce(p_homestay_used, p_homestay_rating is not null) and v_booking.verified_homestay_id is not null then
    v_homestay_id := v_booking.verified_homestay_id;
    v_homestay_name := v_booking.verified_homestay_name;
  end if;
  if coalesce(p_bus_used, p_bus_rating is not null) then
    v_bus_provider := v_booking.verified_bus_provider;
  end if;
  if coalesce(p_jeep_used, p_jeep_rating is not null) then
    v_jeep_provider := v_booking.verified_jeep_provider;
  end if;

  select nullif(btrim(regexp_replace(coalesce(p_display_name, pr.full_name, 'Verified trekker'), '[<>]', '', 'g')), '')
    into v_private_name
  from public.profiles pr where pr.id = v_uid;
  v_private_name := left(coalesce(v_private_name, 'Verified trekker'), 60);
  v_public_name := case when v_consent then v_private_name else 'Anonymous' end;
  v_batch_label := coalesce(v_booking.verified_batch_label, to_char(v_booking.trek_date, 'DD Mon YYYY'));

  insert into public.testimonials (
    reviewer_name, private_traveller_name, trek_id, rating, body, review_date,
    is_published, moderation_status, source, is_verified,
    user_id, booking_id, batch_id, batch_label, trek_date_snapshot,
    submitted_at, permission_granted, permission_source,
    public_name_consent, consent_version, consent_recorded_at,
    idempotency_key, qr_token_id, campaign_slug,
    bus_used, bus_provider_name, bus_rating, bus_subratings, bus_feedback,
    homestay_id, homestay_name, homestay_rating, homestay_subratings, homestay_feedback,
    jeep_used, jeep_provider_name, jeep_rating, jeep_subratings, jeep_feedback,
    trek_leader_id, trek_leader_name, trek_leader_rating, trek_leader_subratings, trek_leader_feedback, leader_locked_by_qr,
    food_used, food_rating, food_subratings, food_feedback,
    general_suggestion,
    certificate_full_name, certificate_email,
    photo_paths, photo_permission_granted, photo_permission_at,
    photo_moderation_status
  ) values (
    v_public_name, v_private_name, v_booking.trek_id, p_rating, v_body, current_date,
    false, 'pending', 'customer', true,
    v_uid, p_booking_id, v_booking.batch_id, v_batch_label, v_booking.trek_date,
    now(), v_pub_perm, case when v_pub_perm then 'customer' end,
    v_consent, 'dpdp-2025-v1', now(),
    v_idem, v_qr_id, v_campaign_slug,
    p_bus_used, v_bus_provider, case when p_bus_used is false then null else p_bus_rating end,
      coalesce(p_bus_subratings, '{}'::jsonb), nullif(left(btrim(regexp_replace(coalesce(p_bus_feedback, ''), '[<>]', '', 'g')), 500), ''),
    v_homestay_id, v_homestay_name, case when p_homestay_used is false then null else p_homestay_rating end,
      coalesce(p_homestay_subratings, '{}'::jsonb), nullif(left(btrim(regexp_replace(coalesce(p_homestay_feedback, ''), '[<>]', '', 'g')), 500), ''),
    p_jeep_used, v_jeep_provider, case when p_jeep_used is false then null else p_jeep_rating end,
      coalesce(p_jeep_subratings, '{}'::jsonb), nullif(left(btrim(regexp_replace(coalesce(p_jeep_feedback, ''), '[<>]', '', 'g')), 500), ''),
    v_leader_id, v_leader_name, p_trek_leader_rating,
      coalesce(p_trek_leader_subratings, '{}'::jsonb), nullif(left(btrim(regexp_replace(coalesce(p_trek_leader_feedback, ''), '[<>]', '', 'g')), 500), ''), v_leader_locked,
    p_food_used, case when p_food_used is false then null else p_food_rating end,
      coalesce(p_food_subratings, '{}'::jsonb), nullif(left(btrim(regexp_replace(coalesce(p_food_feedback, ''), '[<>]', '', 'g')), 500), ''),
    nullif(left(btrim(regexp_replace(coalesce(p_general_suggestion, ''), '[<>]', '', 'g')), 600), ''),
    v_cert_name, v_cert_email,
    v_photos, coalesce(p_photo_permission_granted, false) and v_photo_count > 0,
    case when v_photo_count > 0 then now() end,
    case when v_photo_count > 0 then 'pending' else 'none' end
  )
  returning id into v_id;

  insert into public.review_account_cooldowns (user_id, active_review_id, cooldown_until, updated_at)
  values (v_uid, v_id, now() + interval '24 hours', now())
  on conflict (user_id) do update
    set active_review_id = excluded.active_review_id,
        cooldown_until = excluded.cooldown_until,
        updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'review_id', v_id,
    'moderation_status', 'pending',
    'cooldown_until', (now() + interval '24 hours'),
    'idempotent_replay', false
  );
exception
  when unique_violation then
    raise exception 'This booking or submission has already been recorded.' using errcode = '23505';
end;
$$;

revoke all on function public._submit_review_core(
  uuid, integer, text, boolean, boolean, text, text, text, uuid,
  boolean, integer, jsonb, text,
  boolean, integer, jsonb, text,
  boolean, integer, jsonb, text,
  integer, jsonb, text,
  boolean, integer, jsonb, text,
  text, text, text, jsonb, boolean
) from public, anon, authenticated;

-- Backwards-compatible 5-arg RPC (enforces identical 24h cooldown + lock)
create or replace function public.submit_trek_review(
  p_booking_id uuid,
  p_rating integer,
  p_body text,
  p_permission_granted boolean default false,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public._submit_review_core(
    p_booking_id => p_booking_id,
    p_rating => p_rating,
    p_body => p_body,
    p_permission_granted => coalesce(p_permission_granted, false),
    p_public_name_consent => coalesce(p_permission_granted, false),
    p_display_name => p_display_name
  );
end;
$$;

-- Rich payload RPC for /review page
create or replace function public.submit_detailed_trek_review(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public._submit_review_core(
    p_booking_id => (p_payload->>'booking_id')::uuid,
    p_rating => (p_payload->>'rating')::integer,
    p_body => p_payload->>'body',
    p_permission_granted => coalesce((p_payload->>'permission_granted')::boolean, true),
    p_public_name_consent => coalesce((p_payload->>'public_name_consent')::boolean, false),
    p_display_name => p_payload->>'display_name',
    p_idempotency_key => p_payload->>'idempotency_key',
    p_qr_token => p_payload->>'qr_token',
    p_trek_leader_id => nullif(p_payload->>'trek_leader_id', '')::uuid,
    p_bus_used => (p_payload->>'bus_used')::boolean,
    p_bus_rating => (p_payload->>'bus_rating')::integer,
    p_bus_subratings => coalesce(p_payload->'bus_subratings', '{}'::jsonb),
    p_bus_feedback => p_payload->>'bus_feedback',
    p_homestay_used => (p_payload->>'homestay_used')::boolean,
    p_homestay_rating => (p_payload->>'homestay_rating')::integer,
    p_homestay_subratings => coalesce(p_payload->'homestay_subratings', '{}'::jsonb),
    p_homestay_feedback => p_payload->>'homestay_feedback',
    p_jeep_used => (p_payload->>'jeep_used')::boolean,
    p_jeep_rating => (p_payload->>'jeep_rating')::integer,
    p_jeep_subratings => coalesce(p_payload->'jeep_subratings', '{}'::jsonb),
    p_jeep_feedback => p_payload->>'jeep_feedback',
    p_trek_leader_rating => (p_payload->>'trek_leader_rating')::integer,
    p_trek_leader_subratings => coalesce(p_payload->'trek_leader_subratings', '{}'::jsonb),
    p_trek_leader_feedback => p_payload->>'trek_leader_feedback',
    p_food_used => (p_payload->>'food_used')::boolean,
    p_food_rating => (p_payload->>'food_rating')::integer,
    p_food_subratings => coalesce(p_payload->'food_subratings', '{}'::jsonb),
    p_food_feedback => p_payload->>'food_feedback',
    p_general_suggestion => p_payload->>'general_suggestion',
    p_certificate_full_name => p_payload->>'certificate_full_name',
    p_certificate_email => p_payload->>'certificate_email',
    p_photo_paths => coalesce(p_payload->'photo_paths', '[]'::jsonb),
    p_photo_permission_granted => coalesce((p_payload->>'photo_permission_granted')::boolean, false)
  );
end;
$$;

revoke all on function public.submit_trek_review(uuid, integer, text, boolean, text) from public, anon;
grant execute on function public.submit_trek_review(uuid, integer, text, boolean, text) to authenticated;
revoke all on function public.submit_detailed_trek_review(jsonb) from public, anon;
grant execute on function public.submit_detailed_trek_review(jsonb) to authenticated;

-- ── 11. ADMIN DELETE (Clears 24h cooldown + purges PII + retains audit) ──────
create or replace function public.admin_delete_trek_review(p_review_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_count integer;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required to delete reviews.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to delete reviews.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception 'A deletion reason of 5–500 characters is required.' using errcode = '22023';
  end if;

  perform set_config('anth.audit_reason', v_reason, true);

  -- Clear the account's 24-hour review cooldown associated with this review.
  delete from public.review_account_cooldowns where active_review_id = p_review_id;

  delete from public.testimonials where id = p_review_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  return jsonb_build_object('ok', true, 'deleted', true, 'cooldown_cleared', true);
end;
$$;

-- Separate audited photo moderation RPC (keeps moderate_trek_review signature identical)
create or replace function public.admin_moderate_review_photos(p_review_id uuid, p_photo_status text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_status text := lower(btrim(coalesce(p_photo_status, '')));
  v_row public.testimonials;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required.' using errcode = '42501';
  end if;
  if v_status not in ('approved', 'rejected') then
    raise exception 'Photo moderation status must be approved or rejected.' using errcode = '22023';
  end if;

  perform set_config('anth.audit_reason', coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'photo_' || v_status), true);

  update public.testimonials
  set photo_moderation_status = case
        when v_status = 'approved' and not photo_permission_granted then 'pending'
        else v_status
      end,
      moderated_by = v_uid,
      moderated_at = now()
  where id = p_review_id
  returning * into v_row;

  if not found then raise exception 'Review not found.' using errcode = 'P0002'; end if;
  if v_status = 'approved' and not v_row.photo_permission_granted then
    raise exception 'Cannot approve photos without the traveller photo publication consent.' using errcode = '22023';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'review_photos_' || v_status, 'testimonials', v_row.id::text, jsonb_build_object('reason', p_reason));

  return jsonb_build_object('ok', true, 'review_id', v_row.id, 'photo_moderation_status', v_row.photo_moderation_status);
end;
$$;

revoke all on function public.admin_delete_trek_review(uuid, text) from public, anon;
grant execute on function public.admin_delete_trek_review(uuid, text) to authenticated;
revoke all on function public.admin_moderate_review_photos(uuid, text, text) from public, anon;
grant execute on function public.admin_moderate_review_photos(uuid, text, text) to authenticated;

-- ── 12. ADMIN OVERVIEW & CERTIFICATE EXPORT RPCs + PUBLIC READ RPC UPGRADE ───
create or replace function public.admin_get_review_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted integer := 0;
  v_stats jsonb;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'view') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;

  select count(*)::integer into v_deleted
  from public.audit_log
  where entity = 'testimonials' and action = 'review_deleted';

  select jsonb_build_object(
    'total_reviews', count(*)::integer,
    'pending_reviews', count(*) filter (where moderation_status = 'pending')::integer,
    'approved_reviews', count(*) filter (where moderation_status = 'approved')::integer,
    'rejected_reviews', count(*) filter (where moderation_status = 'rejected')::integer,
    'deleted_reviews', v_deleted,
    'awaiting_photo_approval', count(*) filter (where photo_moderation_status = 'pending')::integer,
    'new_last_24h', count(*) filter (where created_at >= now() - interval '24 hours')::integer,
    'overall_avg', round(avg(rating)::numeric, 2),
    'homestay_avg', round(avg(homestay_rating)::numeric, 2),
    'bus_avg', round(avg(bus_rating)::numeric, 2),
    'jeep_avg', round(avg(jeep_rating)::numeric, 2),
    'leader_avg', round(avg(trek_leader_rating)::numeric, 2),
    'food_avg', round(avg(food_rating)::numeric, 2)
  )
  into v_stats
  from public.testimonials;

  return v_stats;
end;
$$;

create or replace function public.admin_export_certificate_reviews(p_trek_id text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_rows jsonb;
begin
  if v_uid is null or not (public.has_admin_permission('reviews', 'view') and public.has_admin_permission('bookings', 'view')) then
    raise exception 'Permission denied: requires reviews.view and bookings.view to export certificate delivery details.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to export certificate delivery details.' using errcode = '42501';
  end if;

  v_rows := coalesce((
    select jsonb_agg(jsonb_build_object(
      'review_id', t.id,
      'booking_ref', coalesce(b.booking_code, b.booking_ref),
      'trek_id', t.trek_id,
      'trek_name', coalesce(tr.name, b.trek_name, t.trek_id),
      'batch_label', t.batch_label,
      'trek_date', coalesce(t.trek_date_snapshot, b.trek_date),
      'certificate_full_name', t.certificate_full_name,
      'certificate_email', t.certificate_email,
      'moderation_status', t.moderation_status,
      'submitted_at', coalesce(t.submitted_at, t.created_at)
    ) order by t.created_at desc)
    from public.testimonials t
    left join public.bookings b on b.id = t.booking_id
    left join public.treks tr on tr.id = t.trek_id
    where t.certificate_full_name is not null
      and (p_trek_id is null or t.trek_id = p_trek_id)
  ), '[]'::jsonb);

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'review_certificate_export', 'testimonials', coalesce(p_trek_id, 'all'),
          jsonb_build_object('row_count', jsonb_array_length(v_rows)));

  return v_rows;
end;
$$;

revoke all on function public.admin_get_review_overview() from public, anon;
grant execute on function public.admin_get_review_overview() to authenticated;
revoke all on function public.admin_export_certificate_reviews(text) from public, anon;
grant execute on function public.admin_export_certificate_reviews(text) to authenticated;

-- Public review read RPC: masks unconsented names strictly to 'Anonymous'; returns only approved category ratings and approved photos.
create or replace function public.get_public_trek_reviews(p_trek_id text default null, p_limit integer default 24, p_offset integer default 0)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(r order by r.featured desc, r.display_order, r.review_date desc nulls last, r.created_at desc), '[]'::jsonb)
  from (
    select
      t.id,
      case when coalesce(t.public_name_consent, false) then coalesce(nullif(btrim(t.reviewer_name), ''), 'Verified trekker') else 'Anonymous' end as reviewer_name,
      t.trek_id,
      t.rating,
      t.body,
      t.review_date,
      t.category,
      (t.source = 'customer' and coalesce(t.is_verified, false)) as is_verified,
      coalesce(t.is_featured, false) as featured,
      t.display_order,
      t.created_at,
      t.homestay_name,
      t.homestay_rating,
      t.homestay_feedback,
      t.bus_provider_name,
      t.bus_rating,
      t.bus_feedback,
      t.jeep_provider_name,
      t.jeep_rating,
      t.jeep_feedback,
      t.trek_leader_name,
      t.trek_leader_rating,
      t.trek_leader_feedback,
      t.food_rating,
      t.food_feedback,
      case
        when t.photo_permission_granted = true and t.photo_moderation_status = 'approved' then t.photo_paths
        else '[]'::jsonb
      end as photo_paths
    from public.testimonials t
    where t.is_published = true
      and t.moderation_status = 'approved'
      and t.permission_granted = true
      and (p_trek_id is null or t.trek_id = p_trek_id)
    order by coalesce(t.is_featured, false) desc, t.display_order, t.review_date desc nulls last, t.created_at desc
    limit least(greatest(coalesce(p_limit, 24), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;

-- ── 13. ENABLE SUPABASE REALTIME FOR testimonials (Notification trigger only) ──
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'testimonials'
     ) then
    alter publication supabase_realtime add table public.testimonials;
  end if;
end $$;

-- ── 14. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.trek_leaders') is null
     or to_regclass('public.review_qr_tokens') is null
     or to_regclass('public.review_account_cooldowns') is null then
    raise exception 'ABORTED (step 96): expected review tables missing.';
  end if;
  if (select count(*) from public.trek_leaders) < 5 then
    raise exception 'ABORTED (step 96): default trek leaders missing.';
  end if;
  if has_column_privilege('anon', 'public.testimonials', 'certificate_email', 'SELECT')
     or has_column_privilege('anon', 'public.testimonials', 'private_traveller_name', 'SELECT') then
    raise exception 'ABORTED (step 96): anon can read private testimonial columns.';
  end if;
  raise notice 'STEP96_MIGRATION_COMMITTED (enterprise review system, 24h cooldown, leader QR, service ratings, realtime).';
end $$;

commit;
