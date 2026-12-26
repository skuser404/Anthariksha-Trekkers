-- =============================================================================
-- STEP 104 — Staging Review Guard, Consent Timestamps, Body Check & Validation Fix
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON  : Production (nyeuhreixmpajemmhhwb) — identity gate refuses it.
-- PREPARED FOR MANUAL OWNER REVIEW & EXECUTION — DO NOT AUTO-RUN.
-- DEPENDS ON    : Steps 96, 98, and 103 committed on Staging.
-- VERIFY        : 104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql
--
-- FIXES CONFIRMED STEP 98 REGRESSIONS (minimal delta; preserves all reviews):
--   1. Drops leftover wrapped body-length CHECK constraints (e.g. char_length(btrim(body))
--      10..600) by matching conkey = [body] instead of broken PG \b regex.
--   2. Restores moderator revoke_permission (true -> false) in fn_testimonials_guard()
--      while still blocking false -> true grants by non-owners.
--   3. Restores permission_granted_at / permission_revoked_at timestamps, INSERT
--      ownership check, trek_id/reviewer_name immutability, and legacy display-name
--      preservation (private_traveller_name backfill before masking).
--   4. Hardens submit_open_trek_review() with safe int/bool parsing (22023 instead of
--      raw 22P02), scoped idempotency replay (guests cannot probe user keys), email/
--      idempotency length caps, and expires_at is null or expires_at > now().
--   5. Restores moderate_trek_review() reason <= 500 check, unchanged idempotency
--      guards, non-traveller guard on request_changes/needs_clarification,
--      record_offline_permission auto-publish when approved + reviews.publish,
--      and permission_granted in return payload.
--   6. Adds full Prod-01 parity: non-object JSON payload guard + server-side
--      photo_paths validation in submit_open_trek_review(), hardened
--      review_photos storage policies (depth=2, safe extensions, no '..'),
--      get_my_reviews() safe customer RPC, admin_add_editorial_testimonial(jsonb)
--      MFA-enforced RPC, and nullif(btrim(certificate_full_name), '') filter in
--      admin_export_certificate_reviews(text).
-- =============================================================================

begin;

-- ── 0. STAGING IDENTITY GATE (refuses Production) ────────────────────────────
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;

  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 104, zero changes): detected % Production-only marker table(s). Staging SQL must never run on Production.', v_prod_cnt;
  end if;

  if pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)') is null
     or pg_catalog.to_regprocedure('public.get_review_submission_policy()') is null
     or pg_catalog.to_regprocedure('public.fn_testimonials_guard()') is null
     or pg_catalog.to_regclass('public.testimonials_guest_idempotency_uidx') is null then
    raise exception 'ABORTED (step 104, zero changes): Staging Steps 96, 98, and 103 must be installed first.';
  end if;
end $$;

-- ── 1. CLEANUP WRAPPED BODY-LENGTH CHECK CONSTRAINTS (keep 2..1200 only) ─────
do $$
declare
  v_cname text;
begin
  for v_cname in
    select c.conname
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.testimonials'::regclass
      and c.contype = 'c'
      and c.conkey = array[(select a.attnum from pg_catalog.pg_attribute a
                            where a.attrelid = c.conrelid and a.attname = 'body')]
      and pg_catalog.pg_get_constraintdef(c.oid) ~ 'length\('
  loop
    execute pg_catalog.format('alter table public.testimonials drop constraint if exists %I', v_cname);
  end loop;
  alter table public.testimonials
    add constraint testimonials_body_len_chk check (char_length(body) between 2 and 1200);
end $$;

-- ── 2. FIXED fn_testimonials_guard() ─────────────────────────────────────────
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
       or new.trek_id is distinct from old.trek_id
       or new.reviewer_name is distinct from old.reviewer_name
       or new.private_traveller_name is distinct from old.private_traveller_name
       or new.bus_rating is distinct from old.bus_rating
       or new.homestay_rating is distinct from old.homestay_rating
       or new.jeep_rating is distinct from old.jeep_rating
       or new.trek_leader_rating is distinct from old.trek_leader_rating
       or new.food_rating is distinct from old.food_rating
       or new.certificate_full_name is distinct from old.certificate_full_name
       or new.certificate_email is distinct from old.certificate_email
       or new.photo_paths is distinct from old.photo_paths
       or (coalesce(new.photo_permission_granted, false) and not coalesce(old.photo_permission_granted, false))
       or (coalesce(new.public_name_consent, false) and not coalesce(old.public_name_consent, false))
       or new.source is distinct from old.source
       or new.is_verified is distinct from old.is_verified
       or new.participation_verified is distinct from old.participation_verified
       or (coalesce(new.permission_granted, false) and not coalesce(old.permission_granted, false))
       or new.user_id is distinct from old.user_id
       or new.booking_id is distinct from old.booking_id
       or new.marketing_consent is distinct from old.marketing_consent
       or new.submitter_email is distinct from old.submitter_email then
      raise exception 'Moderators cannot rewrite reviewer feedback, category ratings, photos, consent, certificate PII, or identity ownership.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' and new.source = 'customer' and v_uid is not null and v_uid is distinct from new.user_id then
    raise exception 'Customer reviews can only be created by the reviewer.' using errcode = '42501';
  end if;

  if coalesce(new.permission_granted, false) and (tg_op = 'INSERT' or not coalesce(old.permission_granted, false)) then
    new.permission_granted_at := now();
    new.permission_revoked_at := null;
  elsif tg_op = 'UPDATE' and not coalesce(new.permission_granted, false) and coalesce(old.permission_granted, false) then
    new.permission_revoked_at := now();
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

  if v_is_traveller and new.consent_version is not null and not coalesce(new.public_name_consent, false) then
    if tg_op = 'UPDATE'
       and nullif(btrim(coalesce(new.private_traveller_name, '')), '') is null
       and nullif(btrim(coalesce(old.reviewer_name, '')), '') is not null
       and old.reviewer_name <> 'Anonymous' then
      new.private_traveller_name := left(old.reviewer_name, 120);
    end if;
    new.reviewer_name := 'Anonymous';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- ── 3. HARDENED submit_open_trek_review(jsonb) ───────────────────────────────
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
  v_customer_name text;
  v_email text;
  v_trek_id text;
  v_trek_name text;
  v_part_date date;
  v_rating integer;
  v_exp_rating integer;
  v_leader_rating integer;
  v_trans_rating integer;
  v_coord_rating integer;
  v_safety_rating integer;
  v_bus_rating integer;
  v_homestay_rating integer;
  v_jeep_rating integer;
  v_food_rating integer;
  v_enjoyed text;
  v_improve text;
  v_body text;
  v_cert_name text;
  v_cert_email text;
  v_leader_id uuid;
  v_leader_name text;
  v_qr_token text;
  v_qr_row record;
  v_qr_token_id uuid := null;
  v_idem text;
  v_honeypot text;
  v_public_consent boolean := false;
  v_name_consent boolean := false;
  v_mkt_consent boolean := false;
  v_photo_consent boolean := false;
  v_photo_paths jsonb := '[]'::jsonb;
  v_photo_elem jsonb;
  v_photo_str text;
  v_actor_hash text;
  v_recent_cnt integer;
  v_id uuid;
  v_existing record;
  v_booking record;
  v_booking_id uuid := null;
  v_part_verified boolean := false;
  v_resolved_trek_id text := null;
begin
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Invalid review payload.' using errcode = '22023';
  end if;

  v_customer_name := regexp_replace(btrim(coalesce(p_payload->>'customer_name', p_payload->>'display_name', '')), '[<>]', '', 'g');
  v_email := lower(btrim(coalesce(p_payload->>'email', p_payload->>'certificate_email', '')));
  v_trek_id := nullif(btrim(coalesce(p_payload->>'trek_id', '')), '');
  v_trek_name := nullif(regexp_replace(btrim(coalesce(p_payload->>'trek_name', '')), '[<>]', '', 'g'), '');
  v_enjoyed := nullif(regexp_replace(btrim(coalesce(p_payload->>'enjoyed_most', '')), '[<>]', '', 'g'), '');
  v_improve := nullif(regexp_replace(btrim(coalesce(p_payload->>'could_improve', '')), '[<>]', '', 'g'), '');
  v_body := regexp_replace(btrim(coalesce(p_payload->>'body', p_payload->>'overall_review', '')), '[<>]', '', 'g');
  v_cert_name := nullif(regexp_replace(btrim(coalesce(p_payload->>'certificate_full_name', '')), '[<>]', '', 'g'), '');
  v_cert_email := nullif(lower(btrim(coalesce(p_payload->>'certificate_email', v_email))), '');
  v_qr_token := nullif(btrim(coalesce(p_payload->>'qr_token', '')), '');
  v_idem := nullif(btrim(coalesce(p_payload->>'idempotency_key', '')), '');
  v_honeypot := btrim(coalesce(p_payload->>'website_url', ''));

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
  if v_idem is not null and char_length(v_idem) > 128 then
    raise exception 'Invalid submission reference length.' using errcode = '22023';
  end if;
  begin
    v_part_date := (p_payload->>'participation_date')::date;
  exception when others then
    raise exception 'Valid trek participation date is required.' using errcode = '22023';
  end;
  if v_part_date is null then
    raise exception 'Trek participation date is required.' using errcode = '22023';
  end if;
  begin
    v_rating := nullif(btrim(coalesce(p_payload->>'rating', '')), '')::integer;
    v_exp_rating := nullif(btrim(coalesce(p_payload->>'trek_experience_rating', '')), '')::integer;
    v_leader_rating := nullif(btrim(coalesce(p_payload->>'trek_leader_rating', '')), '')::integer;
    v_trans_rating := nullif(btrim(coalesce(p_payload->>'transportation_rating', '')), '')::integer;
    v_coord_rating := nullif(btrim(coalesce(p_payload->>'coordination_rating', '')), '')::integer;
    v_safety_rating := nullif(btrim(coalesce(p_payload->>'safety_rating', '')), '')::integer;
    v_bus_rating := nullif(btrim(coalesce(p_payload->>'bus_rating', '')), '')::integer;
    v_homestay_rating := nullif(btrim(coalesce(p_payload->>'homestay_rating', '')), '')::integer;
    v_jeep_rating := nullif(btrim(coalesce(p_payload->>'jeep_rating', '')), '')::integer;
    v_food_rating := nullif(btrim(coalesce(p_payload->>'food_rating', '')), '')::integer;
    v_public_consent := coalesce(nullif(btrim(coalesce(p_payload->>'permission_granted', '')), '')::boolean, false);
    v_name_consent := coalesce(nullif(btrim(coalesce(p_payload->>'public_name_consent', '')), '')::boolean, false);
    v_mkt_consent := coalesce(nullif(btrim(coalesce(p_payload->>'marketing_consent', '')), '')::boolean, false);
    v_photo_consent := coalesce(nullif(btrim(coalesce(p_payload->>'photo_permission_granted', '')), '')::boolean, false);
  exception when others then
    raise exception 'Invalid rating or consent value supplied.' using errcode = '22023';
  end;
  if v_rating is null or v_rating not between 1 and 5 then
    raise exception 'Overall rating (1 to 5 stars) is required.' using errcode = '22023';
  end if;
  if (v_exp_rating is not null and v_exp_rating not between 1 and 5)
     or (v_leader_rating is not null and v_leader_rating not between 1 and 5)
     or (v_trans_rating is not null and v_trans_rating not between 1 and 5)
     or (v_coord_rating is not null and v_coord_rating not between 1 and 5)
     or (v_safety_rating is not null and v_safety_rating not between 1 and 5)
     or (v_bus_rating is not null and v_bus_rating not between 1 and 5)
     or (v_homestay_rating is not null and v_homestay_rating not between 1 and 5)
     or (v_jeep_rating is not null and v_jeep_rating not between 1 and 5)
     or (v_food_rating is not null and v_food_rating not between 1 and 5) then
    raise exception 'Each category rating must be between 1 and 5 stars.' using errcode = '22023';
  end if;
  if v_cert_name is not null and (v_cert_email is null or char_length(v_cert_email) > 254 or v_cert_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$') then
    raise exception 'Valid email address is required when requesting a certificate.' using errcode = '22023';
  end if;
  if v_uid is null and (v_email = '' or char_length(v_email) > 254 or v_email !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$') then
    raise exception 'Valid email address is required for guest review verification.' using errcode = '22023';
  end if;

  if v_idem is not null then
    select id, moderation_status into v_existing
    from public.testimonials
    where idempotency_key = v_idem
      and ((v_uid is null and user_id is null) or (v_uid is not null and user_id = v_uid))
    limit 1;
    if found then
      return pg_catalog.jsonb_build_object(
        'ok', true,
        'review_id', v_existing.id,
        'moderation_status', v_existing.moderation_status,
        'idempotent_replay', true
      );
    end if;
  end if;

  v_actor_hash := encode(extensions.digest(convert_to(coalesce(v_uid::text, '') || '|' || coalesce(v_email, 'anon'), 'UTF8'), 'sha256'), 'hex');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('open_review_' || v_actor_hash));

  select count(*) into v_recent_cnt
  from public.review_submission_rate_limits
  where actor_hash = v_actor_hash and created_at >= now() - interval '1 hour';

  if v_recent_cnt >= 3 then
    raise exception 'Rate limit exceeded: please wait before submitting another review.' using errcode = '22023';
  end if;

  insert into public.review_submission_rate_limits (actor_hash) values (v_actor_hash);

  -- Enforce Step-96 24-hour per-account cooldown for authenticated submissions.
  if v_uid is not null then
    if exists (
      select 1
      from public.review_account_cooldowns c
      where c.user_id = v_uid
        and c.cooldown_until > now()
    ) then
      raise exception 'You have already submitted a review recently. Please wait 24 hours before submitting another review.' using errcode = '22023';
    end if;
  end if;

  if v_qr_token is not null then
    select qt.*, tl.display_name as resolved_leader_name
    into v_qr_row
    from public.review_qr_tokens qt
    left join public.trek_leaders tl on tl.id = qt.trek_leader_id
    where qt.token_hash = encode(extensions.digest(convert_to(v_qr_token, 'UTF8'), 'sha256'), 'hex')
      and qt.is_active = true
      and qt.revoked_at is null
      and (qt.expires_at is null or qt.expires_at > now())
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
      if not found then
        v_leader_id := null;
        v_leader_name := null;
      end if;
    exception when others then
      v_leader_id := null;
      v_leader_name := null;
    end;
  end if;
  v_leader_name := left(coalesce(v_leader_name, nullif(regexp_replace(btrim(coalesce(p_payload->>'trek_leader_name', '')), '[<>]', '', 'g'), '')), 120);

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

  if p_payload ? 'photo_paths' and pg_catalog.jsonb_typeof(p_payload->'photo_paths') <> 'null' then
    if pg_catalog.jsonb_typeof(p_payload->'photo_paths') <> 'array' then
      raise exception 'Invalid photo_paths format.' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_array_length(p_payload->'photo_paths') > 5 then
      raise exception 'A maximum of 5 photos may be attached to a review.' using errcode = '22023';
    end if;
    if pg_catalog.jsonb_array_length(p_payload->'photo_paths') > 0 then
      if v_uid is null then
        raise exception 'Sign in to attach review photos.' using errcode = '42501';
      end if;
      for v_photo_elem in select pg_catalog.jsonb_array_elements(p_payload->'photo_paths') loop
        if pg_catalog.jsonb_typeof(v_photo_elem) <> 'string' then
          raise exception 'Invalid photo path entry.' using errcode = '22023';
        end if;
        v_photo_str := v_photo_elem #>> '{}';
        if pg_catalog.length(v_photo_str) > 200
           or v_photo_str ~ '\.\.'
           or v_photo_str !~ ('^reviews/' || v_uid::text || '/[A-Za-z0-9_-][A-Za-z0-9._-]*\.(jpg|jpeg|png|webp|JPG|JPEG|PNG|WEBP)$') then
          raise exception 'Invalid or unauthorized photo path.' using errcode = '22023';
        end if;
        v_photo_paths := v_photo_paths || pg_catalog.to_jsonb(v_photo_str);
      end loop;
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
    left(coalesce(nullif(btrim(coalesce(p_payload->>'consent_version', '')), ''), 'dpdp-2025-v1'), 64),
    now(),
    v_idem,
    v_qr_token_id,
    left(nullif(btrim(coalesce(p_payload->>'campaign_slug', '')), ''), 100),
    v_leader_id,
    v_leader_name,
    v_bus_rating,
    v_homestay_rating,
    v_jeep_rating,
    v_food_rating,
    v_photo_paths,
    v_photo_consent and v_uid is not null and pg_catalog.jsonb_array_length(v_photo_paths) > 0,
    nullif(left(coalesce(v_cert_name, ''), 120), ''),
    v_cert_email,
    'pending',
    case
      when pg_catalog.jsonb_array_length(v_photo_paths) > 0 then 'pending'
      else 'none'
    end
  ) returning id into v_id;

  return pg_catalog.jsonb_build_object(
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

-- ── 4. FIXED moderate_trek_review(uuid,text,text) ────────────────────────────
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
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer.' using errcode = '22023';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  if v_row.moderation_status = 'deleted' then
    raise exception 'Deleted reviews cannot be moderated or republished.' using errcode = 'P0002';
  end if;

  v_can_publish := public.has_admin_permission('reviews', 'publish');
  perform pg_catalog.set_config('anth.audit_reason', coalesce(v_reason, v_decision), true);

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
    if v_row.moderation_status = 'approved' and coalesce(v_row.permission_granted, false) then
      v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          moderation_status = 'approved', is_published = v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'reject' then
    if v_row.moderation_status = 'rejected' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'rejected', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision in ('request_changes', 'needs_clarification') then
    if v_row.source not in ('customer', 'guest') then
      raise exception 'Clarification or change requests apply only to customer/guest-submitted reviews.' using errcode = '22023';
    end if;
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
    if not coalesce(v_row.permission_granted, false) then v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = false, is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'record_offline_permission' then
    if v_row.source in ('customer', 'guest') then
      raise exception 'Customer/guest reviews receive permission only from the reviewer.' using errcode = '22023';
    end if;
    if coalesce(v_row.permission_granted, false) then v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          is_published = (moderation_status = 'approved') and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'review_id', p_review_id,
    'decision', v_decision,
    'unchanged', v_unchanged,
    'moderation_status', (select moderation_status from public.testimonials where id = p_review_id),
    'is_published', (select is_published from public.testimonials where id = p_review_id),
    'permission_granted', (select permission_granted from public.testimonials where id = p_review_id),
    'is_public', (select is_published and moderation_status = 'approved' and permission_granted from public.testimonials where id = p_review_id)
  );
end;
$$;

revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;

-- ── 5. HARDENED STORAGE POLICIES + PARITY RPCs ───────────────────────────────
drop policy if exists review_photos_author_upload on storage.objects;
create policy review_photos_author_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'review-photos'
    and pg_catalog.length(name) <= 200
    and pg_catalog.array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[1] = 'reviews'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and name ~ ('^reviews/' || (select auth.uid())::text || '/[A-Za-z0-9_-][A-Za-z0-9._-]*\.(jpg|jpeg|png|webp|JPG|JPEG|PNG|WEBP)$')
    and name !~ '\.\.'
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
        and pg_catalog.array_length(storage.foldername(name), 1) = 2
        and (storage.foldername(name))[1] = 'reviews'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      )
    )
  );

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
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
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
    where nullif(btrim(t.certificate_full_name), '') is not null
      and t.moderation_status <> 'deleted'
      and (p_trek_id is null or t.trek_id = p_trek_id)
  ), '[]'::jsonb);

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'review_certificate_export', 'testimonials', coalesce(p_trek_id, 'all'),
          pg_catalog.jsonb_build_object('row_count', pg_catalog.jsonb_array_length(v_rows)));

  return v_rows;
end;
$$;

revoke all on function public.admin_export_certificate_reviews(text) from public, anon;
grant execute on function public.admin_export_certificate_reviews(text) to authenticated;

create or replace function public.get_my_reviews()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', t.id,
        'booking_id', t.booking_id,
        'trek_id', t.trek_id,
        'trek_name', t.trek_name,
        'participation_date', t.participation_date,
        'rating', t.rating,
        'body', t.body,
        'moderation_status', t.moderation_status,
        'moderation_reason', t.moderation_reason,
        'is_published', t.is_published,
        'permission_granted', t.permission_granted,
        'public_name_consent', t.public_name_consent,
        'submitted_at', t.submitted_at,
        'updated_at', t.updated_at
      )
      order by t.created_at desc
    ),
    '[]'::jsonb
  )
  from public.testimonials t
  where auth.uid() is not null
    and t.user_id = auth.uid()
    and t.moderation_status <> 'deleted';
$$;

revoke all on function public.get_my_reviews() from public, anon;
grant execute on function public.get_my_reviews() to authenticated;

create or replace function public.admin_add_editorial_testimonial(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_body text;
  v_rating integer;
  v_trek_id text;
  v_review_date date;
  v_id uuid;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to add editorial testimonials.' using errcode = '42501';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Invalid editorial testimonial payload.' using errcode = '22023';
  end if;

  v_name := regexp_replace(btrim(coalesce(p_payload->>'reviewer_name', '')), '[<>]', '', 'g');
  v_body := regexp_replace(btrim(coalesce(p_payload->>'body', '')), '[<>]', '', 'g');
  v_trek_id := nullif(btrim(coalesce(p_payload->>'trek_id', '')), '');

  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception 'Reviewer name must be between 2 and 60 characters.' using errcode = '22023';
  end if;
  if char_length(v_body) < 10 or char_length(v_body) > 1200 then
    raise exception 'Editorial review text must be between 10 and 1200 characters.' using errcode = '22023';
  end if;

  begin
    v_rating := nullif(btrim(coalesce(p_payload->>'rating', '')), '')::integer;
  exception when others then
    raise exception 'Rating must be an integer between 1 and 5.' using errcode = '22023';
  end;
  if v_rating is null or v_rating not between 1 and 5 then
    raise exception 'Rating must be an integer between 1 and 5.' using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_payload->>'review_date', '')), '') is not null then
    begin
      v_review_date := (p_payload->>'review_date')::date;
    exception when others then
      raise exception 'Invalid review date.' using errcode = '22023';
    end;
  end if;

  if v_trek_id is not null and not exists (select 1 from public.treks where id = v_trek_id) then
    raise exception 'Selected trek does not exist.' using errcode = '22023';
  end if;

  perform pg_catalog.set_config('anth.audit_reason', 'editorial_testimonial_created', true);

  insert into public.testimonials (
    reviewer_name, trek_id, rating, body, review_date,
    source, user_id, booking_id,
    is_published, moderation_status, permission_granted,
    is_verified, customer_submitted
  ) values (
    v_name, v_trek_id, v_rating, v_body, v_review_date,
    'direct', null, null,
    false, 'pending', false,
    false, false
  )
  returning id into v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'editorial_testimonial_created',
    'testimonials',
    v_id::text,
    pg_catalog.jsonb_build_object('trek_id', v_trek_id, 'rating', v_rating)
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'review_id', v_id,
    'moderation_status', 'pending',
    'is_published', false,
    'permission_granted', false
  );
end;
$$;

revoke all on function public.admin_add_editorial_testimonial(jsonb) from public, anon;
grant execute on function public.admin_add_editorial_testimonial(jsonb) to authenticated;

-- ── 6. UPDATE POLICY VERSION MARKER ──────────────────────────────────────────
create or replace function public.get_review_submission_policy()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select pg_catalog.jsonb_build_object(
    'require_customer_login_for_reviews', coalesce(
      (select require_customer_login_for_reviews from public.review_system_settings where id = 1),
      false
    ),
    'updated_at', (select updated_at from public.review_system_settings where id = 1),
    'submission_available', coalesce((
      pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)') is not null
      and pg_catalog.to_regclass('public.review_submission_rate_limits') is not null
      and pg_catalog.to_regclass('public.testimonials') is not null
      and pg_catalog.to_regprocedure('extensions.digest(bytea,text)') is not null
      and pg_catalog.has_function_privilege('anon', pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)'), 'EXECUTE')
      and pg_catalog.has_function_privilege('authenticated', pg_catalog.to_regprocedure('public.submit_open_trek_review(jsonb)'), 'EXECUTE')
    ), false),
    'schema_version', 'step-104'
  );
$$;

revoke all on function public.get_review_submission_policy() from public;
grant execute on function public.get_review_submission_policy() to anon, authenticated;

notify pgrst, 'reload schema';

commit;
