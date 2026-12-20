-- =============================================================================
-- STEP 98 — Open Traveller Reviews, Server Login Toggle & Verification Tiers
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR MANUAL OWNER REVIEW & EXECUTION — DO NOT AUTO-RUN.
-- DEPENDS ON    : Steps 12, 15, 17, 45, 96 committed.
-- VERIFY        : 98V_REVIEW_SETTINGS_AND_OPEN_SUBMISSION_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/98R_REVIEW_SETTINGS_AND_OPEN_SUBMISSION_ROLLBACK.sql
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.testimonials') is null
     or to_regclass('public.audit_log') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public.admin_mfa_satisfied()') is null
     or to_regprocedure('public.fn_testimonials_guard()') is null then
    raise exception 'ABORTED (step 98, zero changes): Step 96 & IAM prerequisites must be installed first.';
  end if;
end $$;

-- ── 1. SERVER-ENFORCED REVIEW LOGIN SETTING (Admin Audited) ──────────────────
create table if not exists public.review_system_settings (
  id integer primary key check (id = 1),
  require_customer_login_for_reviews boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.review_system_settings (id, require_customer_login_for_reviews)
values (1, false)
on conflict (id) do nothing;

alter table public.review_system_settings enable row level security;

drop policy if exists review_system_settings_public_read on public.review_system_settings;
create policy review_system_settings_public_read on public.review_system_settings
  for select to anon, authenticated
  using (id = 1);

revoke insert, update, delete, truncate on table public.review_system_settings from public, anon, authenticated;
grant select (id, require_customer_login_for_reviews, updated_at) on table public.review_system_settings to anon, authenticated;

-- ── 2. EXTEND testimonials FOR 16-FIELD OPEN FORM, 5 STATUSES & VERIFICATION ───
alter table public.testimonials
  add column if not exists customer_submitted boolean not null default true,
  add column if not exists identity_verified boolean not null default false,
  add column if not exists participation_verified boolean not null default false,
  add column if not exists verification_notes text,
  add column if not exists submitter_email text,
  add column if not exists trek_name text,
  add column if not exists participation_date date,
  add column if not exists trek_experience_rating integer
    constraint testimonials_trek_exp_rating_chk check (trek_experience_rating is null or trek_experience_rating between 1 and 5),
  add column if not exists transportation_rating integer
    constraint testimonials_transport_rating_chk check (transportation_rating is null or transportation_rating between 1 and 5),
  add column if not exists coordination_rating integer
    constraint testimonials_coordination_rating_chk check (coordination_rating is null or coordination_rating between 1 and 5),
  add column if not exists safety_rating integer
    constraint testimonials_safety_rating_chk check (safety_rating is null or safety_rating between 1 and 5),
  add column if not exists enjoyed_most text,
  add column if not exists could_improve text,
  add column if not exists overall_review text,
  add column if not exists marketing_consent boolean not null default false,
  add column if not exists certificate_approval_status text not null default 'pending'
    constraint testimonials_cert_approval_chk check (certificate_approval_status in ('pending', 'approved', 'rejected')),
  add column if not exists certificate_name_audit jsonb not null default '[]'::jsonb,
  add column if not exists internal_moderation_notes text;

-- Widen legacy body check (10..600 -> 2..1200) so short star-only summaries and detailed open feedback both save safely
do $$
declare
  v_cname text;
begin
  for v_cname in
    select conname
    from pg_constraint
    where conrelid = 'public.testimonials'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ~* '\bchar_length\(body\)\b|\blength\(body\)\b'
  loop
    execute format('alter table public.testimonials drop constraint if exists %I', v_cname);
  end loop;
  alter table public.testimonials
    add constraint testimonials_body_len_chk check (char_length(body) between 2 and 1200);
end $$;

-- Update existing verified customer booking reviews so prior verification remains accurate
update public.testimonials
set
  identity_verified = coalesce(identity_verified, false) or (source = 'customer' and user_id is not null),
  participation_verified = coalesce(participation_verified, false) or (source = 'customer' and is_verified = true and booking_id is not null)
where source = 'customer';

alter table public.testimonials drop constraint if exists testimonials_moderation_status_chk;
alter table public.testimonials
  add constraint testimonials_moderation_status_chk
  check (moderation_status in ('pending', 'approved', 'rejected', 'changes_requested', 'needs_clarification', 'archived'));

alter table public.testimonials drop constraint if exists testimonials_customer_link_chk;
alter table public.testimonials
  add constraint testimonials_customer_link_chk
  check (source <> 'customer' or booking_id is null or user_id is not null);

-- Guest / open spam guard table (per email/fingerprint hour rate limit)
create table if not exists public.review_submission_rate_limits (
  id uuid primary key default gen_random_uuid(),
  actor_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_review_rl_actor_time on public.review_submission_rate_limits (actor_hash, created_at desc);
alter table public.review_submission_rate_limits enable row level security;
revoke all on table public.review_submission_rate_limits from public, anon, authenticated;

-- Never expose submitter_email or internal_moderation_notes to anon
revoke select on table public.testimonials from anon;
grant select (
  id, reviewer_name, trek_id, rating, body, review_date,
  avatar_url, category, source, is_verified, is_featured, is_published,
  moderation_status, permission_granted, public_name_consent,
  bus_rating, bus_subratings, bus_feedback, bus_provider_name,
  homestay_id, homestay_name, homestay_rating, homestay_subratings, homestay_feedback,
  jeep_rating, jeep_subratings, jeep_feedback, jeep_provider_name,
  trek_leader_id, trek_leader_name, trek_leader_rating, trek_leader_subratings, trek_leader_feedback,
  food_rating, food_subratings, food_feedback,
  overall_review, photo_paths, photo_permission_granted, photo_moderation_status,
  trek_experience_rating, transportation_rating, coordination_rating, safety_rating,
  enjoyed_most, could_improve, participation_date, trek_name,
  customer_submitted, identity_verified, participation_verified
) on table public.testimonials to anon;

-- ── 3. UPDATED GUARD TRIGGER (Supports 'customer' and 'guest' safely) ────────
create or replace function public.fn_testimonials_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_is_traveller boolean := new.source in ('customer', 'guest');
begin
  if tg_op = 'UPDATE' and v_is_traveller and v_uid is not null and (old.user_id is null or v_uid is distinct from old.user_id) then
    if not public.has_admin_permission('reviews', 'moderate') then
      raise exception 'Permission denied.' using errcode = '42501';
    end if;
    if new.rating is distinct from old.rating
       or new.body is distinct from old.body
       or new.overall_review is distinct from old.overall_review
       or new.enjoyed_most is distinct from old.enjoyed_most
       or new.could_improve is distinct from old.could_improve
       or new.permission_granted is distinct from old.permission_granted
       or new.user_id is distinct from old.user_id
       or new.booking_id is distinct from old.booking_id
       or new.marketing_consent is distinct from old.marketing_consent
       or new.submitter_email is distinct from old.submitter_email then
      raise exception 'Moderators cannot rewrite reviewer feedback, consent, or identity ownership.' using errcode = '42501';
    end if;
  end if;

  if new.moderation_status <> 'approved' or not coalesce(new.permission_granted, false) then
    new.is_published := false;
  end if;

  if new.source not in ('customer', 'guest')
     and coalesce(new.permission_granted, false)
     and (tg_op = 'INSERT' or not coalesce(old.permission_granted, false))
     and coalesce(new.permission_source, '') <> 'offline_recorded' then
    raise exception 'Publication permission for editorial testimonials must be recorded as offline_recorded.' using errcode = '22023';
  end if;

  if v_is_traveller and not coalesce(new.public_name_consent, false) then
    new.reviewer_name := 'Anonymous';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- ── 4. POLICY READ & ADMIN AUDITED LOGIN TOGGLE RPCs ─────────────────────────
create or replace function public.get_review_submission_policy()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'require_customer_login_for_reviews', coalesce(
      (select require_customer_login_for_reviews from public.review_system_settings where id = 1),
      false
    ),
    'updated_at', (select updated_at from public.review_system_settings where id = 1)
  );
$$;

revoke all on function public.get_review_submission_policy() from public;
grant execute on function public.get_review_submission_policy() to anon, authenticated;

create or replace function public.admin_set_review_login_requirement(p_required boolean, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_prev boolean;
  v_reason text := coalesce(nullif(btrim(p_reason), ''), 'Admin updated review login requirement');
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to update review login policy.' using errcode = '42501';
  end if;

  select require_customer_login_for_reviews into v_prev
  from public.review_system_settings where id = 1 for update;

  insert into public.review_system_settings (id, require_customer_login_for_reviews, updated_at, updated_by)
  values (1, coalesce(p_required, false), now(), v_uid)
  on conflict (id) do update
  set require_customer_login_for_reviews = excluded.require_customer_login_for_reviews,
      updated_at = now(),
      updated_by = v_uid;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'review_login_requirement_updated',
    'review_system_settings',
    '1',
    jsonb_build_object(
      'old_value', v_prev,
      'new_value', coalesce(p_required, false),
      'reason', left(v_reason, 300)
    )
  );

  return jsonb_build_object(
    'ok', true,
    'require_customer_login_for_reviews', coalesce(p_required, false),
    'previous_value', v_prev
  );
end;
$$;

revoke all on function public.admin_set_review_login_requirement(boolean, text) from public, anon;
grant execute on function public.admin_set_review_login_requirement(boolean, text) to authenticated;

-- ── 5. OPEN / SERVER-ENFORCED REVIEW SUBMISSION RPC ──────────────────────────
create or replace function public.submit_open_trek_review(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_login_required boolean := coalesce(
    (select require_customer_login_for_reviews from public.review_system_settings where id = 1),
    false
  );
  v_customer_name text := regexp_replace(btrim(coalesce(p_payload->>'customer_name', p_payload->>'display_name', '')), '[<>]', '', 'g');
  v_email text := lower(btrim(coalesce(p_payload->>'email', p_payload->>'certificate_email', '')));
  v_trek_id text := nullif(btrim(coalesce(p_payload->>'trek_id', '')), '');
  v_trek_name text := nullif(regexp_replace(btrim(coalesce(p_payload->>'trek_name', '')), '[<>]', '', 'g'), '');
  v_part_date date;
  v_rating integer := nullif(p_payload->>'rating', '')::integer;
  v_exp_rating integer := nullif(p_payload->>'trek_experience_rating', '')::integer;
  v_leader_rating integer := nullif(p_payload->>'trek_leader_rating', '')::integer;
  v_trans_rating integer := nullif(p_payload->>'transportation_rating', '')::integer;
  v_coord_rating integer := nullif(p_payload->>'coordination_rating', '')::integer;
  v_safety_rating integer := nullif(p_payload->>'safety_rating', '')::integer;
  v_enjoyed text := nullif(regexp_replace(btrim(coalesce(p_payload->>'enjoyed_most', '')), '[<>]', '', 'g'), '');
  v_improve text := nullif(regexp_replace(btrim(coalesce(p_payload->>'could_improve', '')), '[<>]', '', 'g'), '');
  v_body text := regexp_replace(btrim(coalesce(p_payload->>'body', p_payload->>'overall_review', '')), '[<>]', '', 'g');
  v_cert_name text := nullif(regexp_replace(btrim(coalesce(p_payload->>'certificate_full_name', '')), '[<>]', '', 'g'), '');
  v_cert_email text := nullif(lower(btrim(coalesce(p_payload->>'certificate_email', v_email))), '');
  v_leader_id uuid;
  v_leader_name text;
  v_qr_token text := nullif(btrim(coalesce(p_payload->>'qr_token', '')), '');
  v_qr_row record;
  v_qr_token_id uuid := null;
  v_idem text := nullif(btrim(coalesce(p_payload->>'idempotency_key', '')), '');
  v_honeypot text := btrim(coalesce(p_payload->>'website_url', ''));
  v_public_consent boolean := coalesce((p_payload->>'permission_granted')::boolean, false);
  v_name_consent boolean := coalesce((p_payload->>'public_name_consent')::boolean, false);
  v_mkt_consent boolean := coalesce((p_payload->>'marketing_consent')::boolean, false);
  v_actor_hash text;
  v_recent_cnt integer;
  v_id uuid;
  v_existing record;
  v_booking record;
  v_booking_id uuid := null;
  v_part_verified boolean := false;
  v_resolved_trek_id text := null;
begin
  if v_honeypot <> '' then
    raise exception 'Invalid submission.' using errcode = '22023';
  end if;

  if v_login_required and v_uid is null then
    raise exception 'CUSTOMER_LOGIN_REQUIRED: Sign-in is currently required to submit a review.' using errcode = '42501';
  end if;

  if char_length(v_customer_name) < 2 then
    raise exception 'Customer name (at least 2 characters) is required.' using errcode = '22023';
  end if;
  if v_trek_id is null and v_trek_name is null then
    raise exception 'Trek / destination is required.' using errcode = '22023';
  end if;
  begin
    v_part_date := (p_payload->>'participation_date')::date;
  exception when others then
    raise exception 'Valid trek participation date is required.' using errcode = '22023';
  end;
  if v_part_date is null then
    raise exception 'Trek participation date is required.' using errcode = '22023';
  end if;
  if v_rating is null or v_rating not between 1 and 5 then
    raise exception 'Overall rating (1 to 5 stars) is required.' using errcode = '22023';
  end if;

  if v_cert_name is not null and (v_cert_email is null or v_cert_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$') then
    raise exception 'Valid email address is required when requesting a certificate.' using errcode = '22023';
  end if;
  if v_uid is null and (v_email = '' or v_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$') then
    raise exception 'Valid email address is required for guest review verification.' using errcode = '22023';
  end if;

  if v_idem is not null then
    select id, moderation_status into v_existing from public.testimonials where idempotency_key = v_idem limit 1;
    if found then
      return jsonb_build_object(
        'ok', true,
        'review_id', v_existing.id,
        'moderation_status', v_existing.moderation_status,
        'idempotent_replay', true
      );
    end if;
  end if;

  -- Advisory lock & spam rate limit
  v_actor_hash := encode(extensions.digest(convert_to(coalesce(v_uid::text, '') || '|' || coalesce(v_email, 'anon'), 'UTF8'), 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtext('open_review_' || v_actor_hash));

  select count(*) into v_recent_cnt
  from public.review_submission_rate_limits
  where actor_hash = v_actor_hash and created_at >= now() - interval '1 hour';

  if v_recent_cnt >= 3 then
    raise exception 'Rate limit exceeded: please wait before submitting another review.' using errcode = '22023';
  end if;

  insert into public.review_submission_rate_limits (actor_hash) values (v_actor_hash);

  -- Optional QR resolution
  if v_qr_token is not null then
    select qt.*, tl.display_name as resolved_leader_name
    into v_qr_row
    from public.review_qr_tokens qt
    left join public.trek_leaders tl on tl.id = qt.trek_leader_id
    where qt.token_hash = encode(extensions.digest(convert_to(v_qr_token, 'UTF8'), 'sha256'), 'hex')
      and qt.is_active = true
      and qt.revoked_at is null
      and qt.expires_at > now()
    limit 1;
    if found then
      v_qr_token_id := v_qr_row.id;
      if v_qr_row.trek_leader_id is not null then
        v_leader_id := v_qr_row.trek_leader_id;
        v_leader_name := v_qr_row.resolved_leader_name;
      end if;
    end if;
  end if;

  if v_leader_id is null and nullif(p_payload->>'trek_leader_id', '') is not null then
    begin
      v_leader_id := (p_payload->>'trek_leader_id')::uuid;
      select display_name into v_leader_name from public.trek_leaders where id = v_leader_id and is_active = true;
    exception when others then
      v_leader_id := null;
    end;
  end if;
  v_leader_name := coalesce(v_leader_name, nullif(regexp_replace(btrim(coalesce(p_payload->>'trek_leader_name', '')), '[<>]', '', 'g'), ''));

  -- Optional matched booking check ONLY if user explicitly linked one of their own confirmed bookings
  if v_uid is not null and nullif(p_payload->>'booking_id', '') is not null then
    begin
      select id, trek_id, status into v_booking
      from public.bookings
      where id = (p_payload->>'booking_id')::uuid and user_id = v_uid and status in ('confirmed', 'completed');
      if found then
        v_booking_id := v_booking.id;
        v_part_verified := true;
      end if;
    exception when others then
      v_booking_id := null;
    end;
  end if;

  if v_trek_id is not null then
    select id, coalesce(v_trek_name, name)
    into v_resolved_trek_id, v_trek_name
    from public.treks
    where id = v_trek_id
    limit 1;
    if not found then
      v_resolved_trek_id := null;
      v_trek_name := coalesce(v_trek_name, v_trek_id);
    end if;
  end if;

  if char_length(v_body) < 2 then
    v_body := coalesce(nullif(v_enjoyed, ''), 'Rating submitted');
  end if;
  if char_length(v_body) < 2 then
    v_body := 'Rating submitted';
  end if;

  insert into public.testimonials (
    reviewer_name, private_traveller_name, submitter_email, trek_id, trek_name, participation_date, review_date,
    rating, body, overall_review,
    trek_experience_rating, trek_leader_rating, transportation_rating, coordination_rating, safety_rating,
    enjoyed_most, could_improve,
    is_published, moderation_status, source, is_verified,
    customer_submitted, identity_verified, participation_verified,
    user_id, booking_id, submitted_at,
    permission_granted, permission_source, public_name_consent, marketing_consent,
    consent_version, consent_recorded_at, idempotency_key,
    qr_token_id, campaign_slug, trek_leader_id, trek_leader_name,
    bus_rating, homestay_rating, jeep_rating, food_rating,
    photo_paths, photo_permission_granted,
    certificate_full_name, certificate_email, certificate_approval_status,
    photo_moderation_status
  ) values (
    case when v_name_consent then left(v_customer_name, 60) else 'Anonymous' end,
    left(v_customer_name, 120),
    nullif(v_email, ''),
    v_resolved_trek_id,
    coalesce(v_trek_name, v_trek_id),
    v_part_date,
    v_part_date,
    v_rating,
    left(v_body, 1200),
    left(v_body, 1200),
    v_exp_rating,
    v_leader_rating,
    v_trans_rating,
    v_coord_rating,
    v_safety_rating,
    left(coalesce(v_enjoyed, ''), 600),
    left(coalesce(v_improve, ''), 600),
    false,
    'pending',
    case when v_uid is not null then 'customer' else 'guest' end,
    v_part_verified,
    true,
    (v_uid is not null),
    v_part_verified,
    v_uid,
    v_booking_id,
    now(),
    v_public_consent,
    case when v_public_consent then 'customer' else null end,
    v_name_consent,
    v_mkt_consent,
    coalesce(nullif(p_payload->>'consent_version', ''), 'dpdp-2025-v1'),
    now(),
    v_idem,
    v_qr_token_id,
    nullif(btrim(coalesce(p_payload->>'campaign_slug', '')), ''),
    v_leader_id,
    v_leader_name,
    nullif(p_payload->>'bus_rating', '')::integer,
    nullif(p_payload->>'homestay_rating', '')::integer,
    nullif(p_payload->>'jeep_rating', '')::integer,
    nullif(p_payload->>'food_rating', '')::integer,
    case when jsonb_typeof(p_payload->'photo_paths') = 'array' and v_uid is not null then p_payload->'photo_paths' else '[]'::jsonb end,
    coalesce((p_payload->>'photo_permission_granted')::boolean, false) and v_uid is not null,
    left(coalesce(v_cert_name, ''), 120),
    v_cert_email,
    'pending',
    case
      when jsonb_typeof(p_payload->'photo_paths') = 'array'
           and jsonb_array_length(p_payload->'photo_paths') > 0
           and v_uid is not null
        then 'pending'
      else 'none'
    end
  ) returning id into v_id;

  return jsonb_build_object(
    'ok', true,
    'review_id', v_id,
    'moderation_status', 'pending',
    'submission_mode', case when v_uid is not null then 'authenticated' else 'guest' end,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.submit_open_trek_review(jsonb) from public;
grant execute on function public.submit_open_trek_review(jsonb) to anon, authenticated;

-- ── 6. EXTENDED MODERATION, VERIFICATION TIERS & CERTIFICATE AUDIT RPCs ───────
create or replace function public.moderate_trek_review(p_review_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_action text;
  v_unchanged boolean := false;
  v_can_publish boolean;
begin
  v_action := case v_decision when 'publish' then 'publish' when 'unpublish' then 'unpublish' else 'moderate' end;
  if v_uid is null or not public.has_admin_permission('reviews', v_action) then
    raise exception 'Permission denied: reviews.% is required for this decision.', v_action using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required for review moderation.' using errcode = '42501';
  end if;
  if v_decision not in (
    'approve', 'approve_with_offline_permission', 'reject', 'request_changes',
    'needs_clarification', 'archive', 'publish', 'unpublish',
    'revoke_permission', 'record_offline_permission'
  ) then
    raise exception 'Unknown moderation decision.' using errcode = '22023';
  end if;
  if v_decision in ('reject', 'request_changes', 'needs_clarification', 'revoke_permission', 'record_offline_permission', 'approve_with_offline_permission')
     and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'A reason of at least 5 characters is required for this decision.' using errcode = '22023';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  v_can_publish := public.has_admin_permission('reviews', 'publish');
  perform set_config('anth.audit_reason', coalesce(v_reason, v_decision), true);

  if v_decision = 'approve' then
    if v_row.moderation_status = 'approved' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'approved',
          is_published = permission_granted and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'approve_with_offline_permission' then
    if v_row.source in ('customer', 'guest') then
      raise exception 'Customer/guest reviews receive publication permission only from the reviewer.' using errcode = '22023';
    end if;
    update public.testimonials
    set permission_granted = true, permission_source = 'offline_recorded',
        moderation_status = 'approved', is_published = v_can_publish,
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'reject' then
    if v_row.moderation_status = 'rejected' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'rejected', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision in ('request_changes', 'needs_clarification') then
    if v_row.moderation_status = 'needs_clarification' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'needs_clarification', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'archive' then
    if v_row.moderation_status = 'archived' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'archived', is_published = false,
          moderation_reason = coalesce(v_reason, 'Archived by moderator'), moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'publish' then
    if v_row.moderation_status <> 'approved' or not v_row.permission_granted then
      raise exception 'Only approved reviews with publication permission can be published.' using errcode = '22023';
    end if;
    if v_row.is_published then v_unchanged := true;
    else
      update public.testimonials
      set is_published = true, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'unpublish' then
    if not v_row.is_published then v_unchanged := true;
    else
      update public.testimonials
      set is_published = false, moderation_reason = coalesce(v_reason, moderation_reason),
          moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'revoke_permission' then
    update public.testimonials
    set permission_granted = false, is_published = false,
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'record_offline_permission' then
    if v_row.source in ('customer', 'guest') then
      raise exception 'Customer/guest reviews receive permission only from the reviewer.' using errcode = '22023';
    end if;
    update public.testimonials
    set permission_granted = true, permission_source = 'offline_recorded',
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'review_id', p_review_id,
    'decision', v_decision,
    'unchanged', v_unchanged,
    'moderation_status', (select moderation_status from public.testimonials where id = p_review_id),
    'is_published', (select is_published from public.testimonials where id = p_review_id),
    'is_public', (select is_published and moderation_status = 'approved' and permission_granted from public.testimonials where id = p_review_id)
  );
end;
$$;

revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;

create or replace function public.admin_verify_review_status(
  p_review_id uuid,
  p_identity_verified boolean,
  p_participation_verified boolean,
  p_internal_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification required.' using errcode = '42501';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  update public.testimonials
  set identity_verified = coalesce(p_identity_verified, identity_verified),
      participation_verified = coalesce(p_participation_verified, participation_verified),
      is_verified = coalesce(p_participation_verified, participation_verified),
      internal_moderation_notes = coalesce(nullif(btrim(p_internal_notes), ''), internal_moderation_notes),
      moderated_by = v_uid,
      moderated_at = now()
  where id = p_review_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'review_verification_updated',
    'testimonials',
    p_review_id::text,
    jsonb_build_object(
      'identity_verified', coalesce(p_identity_verified, v_row.identity_verified),
      'participation_verified', coalesce(p_participation_verified, v_row.participation_verified)
    )
  );

  return jsonb_build_object('ok', true, 'review_id', p_review_id);
end;
$$;

revoke all on function public.admin_verify_review_status(uuid, boolean, boolean, text) from public, anon;
grant execute on function public.admin_verify_review_status(uuid, boolean, boolean, text) to authenticated;

create or replace function public.admin_update_review_certificate_details(
  p_review_id uuid,
  p_certificate_name text,
  p_approval_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_clean_name text := regexp_replace(btrim(coalesce(p_certificate_name, '')), '[<>]', '', 'g');
  v_status text := lower(btrim(coalesce(p_approval_status, 'pending')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_audit_entry jsonb;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification required.' using errcode = '42501';
  end if;
  if v_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid certificate approval status.' using errcode = '22023';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  if v_clean_name is distinct from coalesce(v_row.certificate_full_name, '')
     and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'Provide a short audit reason when modifying certificate name spelling.' using errcode = '22023';
  end if;

  v_audit_entry := jsonb_build_object(
    'at', now(),
    'actor_id', v_uid,
    'old_name', v_row.certificate_full_name,
    'new_name', nullif(v_clean_name, ''),
    'old_status', v_row.certificate_approval_status,
    'new_status', v_status,
    'reason', coalesce(v_reason, 'Certificate status updated')
  );

  update public.testimonials
  set certificate_full_name = nullif(left(v_clean_name, 120), ''),
      certificate_approval_status = v_status,
      certificate_name_audit = coalesce(certificate_name_audit, '[]'::jsonb) || v_audit_entry
  where id = p_review_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'review_certificate_name_audited', 'testimonials', p_review_id::text, v_audit_entry);

  return jsonb_build_object(
    'ok', true,
    'review_id', p_review_id,
    'certificate_full_name', nullif(left(v_clean_name, 120), ''),
    'certificate_approval_status', v_status
  );
end;
$$;

revoke all on function public.admin_update_review_certificate_details(uuid, text, text, text) from public, anon;
grant execute on function public.admin_update_review_certificate_details(uuid, text, text, text) to authenticated;

commit;
