-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR   : MANUAL OWNER REVIEW — NOT EXECUTED. Never run on Production.
-- DEPENDS ON     : Steps 13 (trek_group_pictures, batches), 15-17 (IAM, _audit, _require_admin_step_up),
--                  33 (bookings ledger, fn_can_manage_ticketing, fn_can_view_ticketing),
--                  50 + 66 (seasonal_campaigns, campaign_treks, coupons, ATNEWYEAR2027).
-- RE-RUNNABLE    : yes (IF NOT EXISTS / CREATE OR REPLACE / ON CONFLICT DO NOTHING).
-- DATA SAFETY    : Additive only. Preserves ALL 28 core treks (including normal kudremukh INR 4,499
--                  and normal kyatanamakki INR 3,299) and existing Gokarna campaign behavior.
--                  Does NOT invent unconfirmed transport prices (`without_transport_*` remain NULL
--                  until configured by an admin in Seasonal Campaigns).
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_treks integer;
begin
  if to_regclass('public.treks') is null
     or to_regclass('public.batches') is null
     or to_regclass('public.trek_group_pictures') is null
     or to_regclass('public.bookings') is null
     or to_regclass('public.booking_enquiries') is null
     or to_regclass('public.seasonal_campaigns') is null
     or to_regclass('public.campaign_treks') is null
     or to_regclass('public.coupons') is null
     or to_regprocedure('public._can_edit_catalogue()') is null
     or to_regprocedure('public.fn_can_manage_ticketing()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 84): required prerequisites from steps 13, 15-17, 33, 50 missing.';
  end if;

  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'ABORTED (step 84): expected at least 28 treks, found %.', v_treks;
  end if;
end $$;

create temp table _pre84_treks on commit drop as select id from public.treks;

-- ── 1. ADDITIVE CAMPAIGN VARIANT, BOOKING, CERTIFICATE & BATCH COLUMNS ───────
alter table public.campaign_treks
  add column if not exists original_price_inr integer
    constraint campaign_treks_orig_inr_chk check (original_price_inr is null or original_price_inr > 0),
  add column if not exists transport_price_inr integer
    constraint campaign_treks_transport_inr_chk check (transport_price_inr is null or transport_price_inr >= 0),
  add column if not exists without_transport_original_inr integer
    constraint campaign_treks_wt_orig_chk check (without_transport_original_inr is null or without_transport_original_inr > 0),
  add column if not exists without_transport_promo_inr integer
    constraint campaign_treks_wt_promo_chk check (without_transport_promo_inr is null or without_transport_promo_inr > 0),
  add column if not exists available_slots integer
    constraint campaign_treks_slots_chk check (available_slots is null or available_slots >= 0),
  add column if not exists variant_booking_open boolean not null default true;

alter table public.booking_enquiries
  add column if not exists package_variant text not null default 'with_transport'
    constraint booking_enquiries_package_variant_chk check (package_variant in ('with_transport', 'without_transport')),
  add column if not exists variant_label text;

alter table public.bookings
  add column if not exists package_variant text not null default 'with_transport'
    constraint bookings_package_variant_chk check (package_variant in ('with_transport', 'without_transport')),
  add column if not exists variant_label text;

alter table public.batches
  add column if not exists batch_code text;

create unique index if not exists batches_batch_code_uq
  on public.batches (batch_code) where batch_code is not null;

alter table public.trek_group_pictures
  add column if not exists is_featured boolean not null default false;

-- ── 2. NEW YEAR 2027 CAMPAIGN TREK RECORDS (PRESERVES NORMAL KUDREMUKH / KYATANAMAKKI) ─
insert into public.treks (
  id, slug, name, region, country, state, district, destination_name,
  experience_category, source_kind, image, duration, difficulty, altitude, distance,
  best_season, price, offer_price, tag, short_description,
  highlights, inclusions, exclusions,
  is_active, is_open, bookable, availability_status, publication_status,
  price_unit, currency, display_order
) values
(
  'kudremukh-new-year-2027',
  'kudremukh-new-year-2027',
  'Kudremukh Trek — New Year 2027 Edition',
  'Kalasa / Mullodi · Chikmagalur · Karnataka',
  'India',
  'Karnataka',
  'Chikkamagaluru',
  'Kudremukh',
  'seasonal_campaign',
  'campaign',
  '/images/web/ridge-peak-1600.webp',
  '2 Days',
  'Moderate',
  '1,894 m',
  '22 km',
  'New Year 2027 · Dec–Jan',
  6499,
  3549,
  'Approved Kudremukh summit itinerary paired exclusively for New Year 2027 with festive bonfire & party vibes.',
  'Kudremukh New Year 2027 Campaign package keeping the approved Mullodi/7-hills summit itinerary untouched with New Year celebration highlights.',
  '["Approved Kudremukh National Park 7-hill summit itinerary", "Mullodi village homestay & home-cooked meals", "New Year party vibes & festive campfire celebration"]'::jsonb,
  '["Guided Kudremukh summit trek", "Mullodi homestay accommodation & meals", "New Year celebration arrangement", "Campaign transport (With Transport variant only)"]'::jsonb,
  '["Round-trip transport excluded in Without Transport variant", "Personal expenses"]'::jsonb,
  true, true, true, 'available', 'published', 'per_person', 'INR', 12
),
(
  'kyatanamakki-new-year-2027',
  'kyatanamakki-new-year-2027',
  'Kyatanamakki Hill Trek — New Year 2027 Edition',
  'Kalasa · Chikmagalur · Karnataka',
  'India',
  'Karnataka',
  'Chikkamagaluru',
  'Kyatanamakki',
  'seasonal_campaign',
  'campaign',
  '/images/web/mist-ridge-1600.webp',
  '2 Days / 1 Night',
  'Moderate',
  '1,400 m',
  'Approx. 14 km',
  'New Year 2027 · Dec–Jan',
  5999,
  3499,
  'Approx. 14 km Western Ghats ridge trek, 1 stream & 1 hidden waterfall, campfire & Kudremukh-pattern homestay.',
  'Kyatanamakki Hill Trek New Year 2027 package (~14 km trail, 1 stream, 1 hidden waterfall, Western Ghats panorama, campfire, food & homestay modeled on Kudremukh arrangement). Hanging Bridge, Samse Tea Estate & Belur Temple pending admin verification.',
  '["Approx. 14 km Western Ghats ridge trek", "1 mountain stream & 1 hidden waterfall exploration", "Campfire & New Year party vibes", "Food & homestay based on existing Kudremukh arrangement", "Hanging Bridge / Samse Tea Estate / Belur Temple (pending admin verification)"]'::jsonb,
  '["Food & homestay accommodation (Kudremukh package arrangement)", "Guided approx. 14 km trek & Trek Lead", "Evening campfire & New Year party arrangement", "Campaign transport (With Transport variant only)"]'::jsonb,
  '["Round-trip transport excluded in Without Transport variant", "Unverified stops (Hanging Bridge, Samse Tea Estate, Belur Temple) unless confirmed by Admin"]'::jsonb,
  true, true, true, 'available', 'published', 'per_person', 'INR', 13
)
on conflict (id) do nothing;

insert into public.seasonal_campaigns (
  slug, title, subtitle, description, status, is_enabled, banner_image_url, coupon_id,
  highlights, featured_on_homepage, display_order
)
select
  'new-year-2027',
  'New Year 2027 Mountain Expeditions',
  'Kudremukh & Kyatanamakki Hill Trek — With or Without Transport',
  'Choose Option A (Kudremukh Trek, ₹3,549 from ₹6,499) or Option B (Kyatanamakki Hill Trek, ₹3,499 from ₹5,999). Apply coupon ATNEWYEAR2027 on eligible NY27 bookings.',
  'published', true, '/images/web/ridge-peak-1600.webp', c.id,
  '["Kudremukh approved itinerary + NY27 celebration", "Kyatanamakki ~14 km + 1 stream & 1 hidden waterfall", "With Transport & Without Transport booking variants"]'::jsonb,
  true, 15
from public.coupons c
where c.code = 'ATNEWYEAR2027'
on conflict (slug) do nothing;

insert into public.campaign_treks (
  campaign_id, trek_id, original_price_inr, promo_price_inr, is_featured, display_order, variant_booking_open
)
select c.id, x.trek_id, x.orig, x.promo, true, x.ord, true
from public.seasonal_campaigns c
cross join (values
  ('kudremukh-new-year-2027', 6499, 3549, 10),
  ('kyatanamakki-new-year-2027', 5999, 3499, 20)
) as x(trek_id, orig, promo, ord)
where c.slug = 'new-year-2027'
on conflict (campaign_id, trek_id) do nothing;

-- Restrict ATNEWYEAR2027 strictly to Gokarna NY27 + Kudremukh NY27 + Kyatanamakki NY27 (never normal treks!)
update public.coupons
   set eligible_destinations = array[
     'gokarna-beachside-new-year-2027',
     'kudremukh-new-year-2027',
     'kyatanamakki-new-year-2027'
   ],
       updated_at = now()
 where code = 'ATNEWYEAR2027'
   and (
     eligible_destinations is null
     or eligible_destinations = array['gokarna-beachside-new-year-2027']
   );

-- ── 3. VARIANT-AWARE SERVER PRICING & ENQUIRY RPCS ───────────────────────────
create or replace function public.preview_booking_pricing_variant(
  p_trek_id text,
  p_party_size integer default 1,
  p_coupon_code text default null,
  p_category text default null,
  p_variant text default 'with_transport',
  p_departure_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_variant text := case when p_variant = 'without_transport' then 'without_transport' else 'with_transport' end;
  v_base jsonb;
  v_ct record;
  v_unit integer;
  v_orig integer;
  v_subtotal integer;
  v_coupon public.coupons%rowtype;
  v_code text := upper(btrim(coalesce(p_coupon_code, '')));
  v_disc integer := 0;
begin
  v_base := public._booking_quote(p_trek_id, p_party_size, nullif(v_code, ''), auth.uid(), false, p_departure_date);

  -- Override variant-specific tariff only if campaign_treks defines one for p_variant
  select ct.original_price_inr, ct.promo_price_inr,
         ct.without_transport_original_inr, ct.without_transport_promo_inr,
         ct.variant_booking_open
    into v_ct
    from public.campaign_treks ct
    join public.seasonal_campaigns sc on sc.id = ct.campaign_id
   where ct.trek_id = btrim(coalesce(p_trek_id, ''))
     and public._campaign_active(sc.id)
   order by sc.display_order asc
   limit 1;

  if not found then
    return v_base || jsonb_build_object('package_variant', v_variant);
  end if;

  if v_ct.variant_booking_open is false then
    return v_base || jsonb_build_object(
      'valid', false, 'reason', 'bookings_closed',
      'message', 'Bookings for this campaign variant are currently closed.',
      'package_variant', v_variant
    );
  end if;

  if v_variant = 'without_transport' then
    if v_ct.without_transport_promo_inr is null and v_ct.without_transport_original_inr is null then
      return jsonb_build_object(
        'valid', v_code = '', 'has_price', false, 'trek_id', p_trek_id,
        'package_variant', v_variant, 'party_size', p_party_size,
        'list_price_paise', null, 'unit_price_paise', null, 'subtotal_paise', null,
        'discount_paise', 0, 'final_amount_paise', null,
        'reason', case when v_code = '' then 'variant_price_pending_admin' else 'no_price_for_coupon' end,
        'message', 'Without-transport rate will be confirmed after admin configuration.'
      );
    end if;
    v_orig := coalesce(v_ct.without_transport_original_inr, v_ct.without_transport_promo_inr) * 100;
    v_unit := coalesce(v_ct.without_transport_promo_inr, v_ct.without_transport_original_inr) * 100;
    v_subtotal := v_unit * greatest(1, coalesce(p_party_size, 1));
    if v_code <> '' and coalesce((v_base ->> 'valid')::boolean, false) then
      select * into v_coupon from public.coupons where code = v_code;
      if found then
        v_disc := public._coupon_discount_paise(v_coupon, v_unit, p_party_size);
      end if;
    end if;
    return v_base || jsonb_build_object(
      'has_price', true,
      'package_variant', v_variant,
      'list_price_paise', v_orig,
      'unit_price_paise', v_unit,
      'subtotal_paise', v_subtotal,
      'discount_paise', case when coalesce((v_base ->> 'valid')::boolean, false) then least(v_disc, v_subtotal) else 0 end,
      'final_amount_paise', case when coalesce((v_base ->> 'valid')::boolean, false) then v_subtotal - least(v_disc, v_subtotal) else v_subtotal end
    );
  end if;

  return v_base || jsonb_build_object('package_variant', v_variant);
end;
$$;

create or replace function public.customer_submit_booking_enquiry_variant(
  p_trek_id text,
  p_trek_name text,
  p_customer_name text,
  p_customer_email text,
  p_contact_phone text,
  p_departure_date date default null,
  p_traveller_count integer default 1,
  p_traveller_details jsonb default '[]'::jsonb,
  p_pickup_location text default null,
  p_accommodation_pref text default null,
  p_transport_pref text default null,
  p_emergency_contact text default null,
  p_special_requests text default null,
  p_terms_version text default '2026-11-30.v2',
  p_privacy_version text default '2026-11-30.v2',
  p_client_request_id uuid default null,
  p_coupon_code text default null,
  p_package_variant text default 'with_transport'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_variant text := case when p_package_variant = 'without_transport' then 'without_transport' else 'with_transport' end;
  v_label text := case when v_variant = 'without_transport' then 'Without Transport' else 'With Transport' end;
  v_res jsonb;
begin
  v_res := public.customer_submit_booking_enquiry_quoted(
    p_trek_id, p_trek_name, p_customer_name, p_customer_email, p_contact_phone,
    p_departure_date, p_traveller_count, p_traveller_details, p_pickup_location,
    p_accommodation_pref, p_transport_pref, p_emergency_contact, p_special_requests,
    p_terms_version, p_privacy_version, p_client_request_id, p_coupon_code
  );

  if (v_res ->> 'enquiry_id') is not null then
    update public.booking_enquiries
       set package_variant = v_variant,
           variant_label = v_label
     where id = (v_res ->> 'enquiry_id')::uuid
       and user_id = auth.uid();
  end if;

  return v_res || jsonb_build_object('package_variant', v_variant, 'variant_label', v_label);
end;
$$;

-- ── 4. TREK COMPLETION CERTIFICATES (ALL ELIGIBLE TREKS) ─────────────────────
create table if not exists public.trek_certificates (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  user_id uuid references auth.users(id) on delete set null,
  trek_id text references public.treks(id) on delete restrict,
  batch_id uuid references public.batches(id) on delete set null,
  batch_code text,
  participant_name text not null check (char_length(btrim(participant_name)) between 2 and 120),
  trek_name text not null check (char_length(btrim(trek_name)) between 2 and 160),
  trek_date date,
  certificate_ref text not null unique check (certificate_ref ~ '^AT-CERT-[0-9]{4}-[A-Z0-9]{6,12}$'),
  status text not null default 'issued' check (status in ('issued', 'revoked')),
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  revoked_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text,
  verification_hash text not null
);

alter table public.trek_certificates enable row level security;

drop policy if exists trek_certificates_self_select on public.trek_certificates;
create policy trek_certificates_self_select on public.trek_certificates
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists trek_certificates_admin_select on public.trek_certificates;
create policy trek_certificates_admin_select on public.trek_certificates
  for select to authenticated
  using (public.fn_can_view_ticketing());

revoke all on table public.trek_certificates from public, anon, authenticated;
grant select on table public.trek_certificates to authenticated;
grant all on table public.trek_certificates to service_role;

create or replace function public.admin_issue_trek_certificate(
  p_booking_id uuid,
  p_batch_code text default null,
  p_participant_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_b public.bookings%rowtype;
  v_existing public.trek_certificates%rowtype;
  v_ref text;
  v_year text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY');
  v_batch uuid := null;
  v_batch_code text := nullif(upper(btrim(coalesce(p_batch_code, ''))), '');
  v_name text;
  v_trek_name text;
  v_hash text;
  v_cert public.trek_certificates%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'Permission denied: ticketing management rights required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;

  if v_b.status <> 'completed' then
    raise exception 'Certificate issuance blocked: booking status is %, only verified completed bookings may receive a certificate.', v_b.status using errcode = '22023';
  end if;

  select * into v_existing from public.trek_certificates where booking_id = p_booking_id;
  if found and v_existing.status = 'issued' then
    return jsonb_build_object(
      'ok', true, 'duplicate', true,
      'certificate_id', v_existing.id, 'certificate_ref', v_existing.certificate_ref
    );
  end if;

  if v_batch_code is not null then
    select id into v_batch from public.batches
     where trek_id = v_b.trek_id and (batch_code = v_batch_code or date_label = v_batch_code)
     limit 1;
  end if;

  v_name := coalesce(nullif(btrim(coalesce(p_participant_name, '')), ''), v_b.full_name, 'Trek Participant');
  select coalesce(v_b.trek_name, t.name, v_b.trek_id) into v_trek_name
    from public.treks t where t.id = v_b.trek_id;
  v_trek_name := coalesce(v_trek_name, v_b.trek_name, v_b.trek_id, 'Anthariksha Expedition');

  v_ref := 'AT-CERT-' || v_year || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_hash := encode(extensions.digest(v_ref || '|' || v_b.id::text || '|' || coalesce(v_b.trek_id, ''), 'sha256'), 'hex');

  if found then
    update public.trek_certificates
       set batch_id = v_batch,
           batch_code = v_batch_code,
           participant_name = v_name,
           trek_name = v_trek_name,
           trek_date = v_b.trek_date,
           certificate_ref = v_ref,
           status = 'issued',
           issued_by = v_uid,
           issued_at = now(),
           revoked_by = null,
           revoked_at = null,
           revoke_reason = null,
           verification_hash = v_hash
     where id = v_existing.id
     returning * into v_cert;
  else
    insert into public.trek_certificates (
      booking_id, user_id, trek_id, batch_id, batch_code,
      participant_name, trek_name, trek_date, certificate_ref,
      status, issued_by, issued_at, verification_hash
    ) values (
      v_b.id, v_b.user_id, v_b.trek_id, v_batch, v_batch_code,
      v_name, v_trek_name, v_b.trek_date, v_ref,
      'issued', v_uid, now(), v_hash
    )
    returning * into v_cert;
  end if;

  perform public._audit('certificate.issue', 'trek_certificates', v_cert.id::text, 'success',
    jsonb_build_object('certificate_ref', v_cert.certificate_ref, 'booking_id', v_b.id, 'batch_code', v_batch_code));

  return jsonb_build_object(
    'ok', true, 'duplicate', false,
    'certificate_id', v_cert.id, 'certificate_ref', v_cert.certificate_ref
  );
end;
$$;

create or replace function public.admin_revoke_trek_certificate(
  p_certificate_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_cert public.trek_certificates%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'Permission denied: ticketing management rights required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if char_length(v_reason) < 5 then
    raise exception 'Revocation reason (minimum 5 characters) is required.' using errcode = '22023';
  end if;

  update public.trek_certificates
     set status = 'revoked',
         revoked_by = v_uid,
         revoked_at = now(),
         revoke_reason = v_reason
   where id = p_certificate_id
   returning * into v_cert;
  if not found then
    raise exception 'Certificate record not found.' using errcode = 'P0002';
  end if;

  perform public._audit('certificate.revoke', 'trek_certificates', v_cert.id::text, 'success',
    jsonb_build_object('certificate_ref', v_cert.certificate_ref, 'reason', v_reason));

  return jsonb_build_object('ok', true, 'certificate_ref', v_cert.certificate_ref, 'status', v_cert.status);
end;
$$;

create or replace function public.verify_trek_certificate(p_certificate_ref text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_ref text := upper(btrim(coalesce(p_certificate_ref, '')));
  v_c public.trek_certificates%rowtype;
  v_first text;
begin
  if v_ref = '' then
    return jsonb_build_object('valid', false, 'status', 'not_found');
  end if;
  select * into v_c from public.trek_certificates where certificate_ref = v_ref limit 1;
  if not found then
    return jsonb_build_object('valid', false, 'status', 'not_found', 'certificate_ref', v_ref);
  end if;

  -- Mask surname in public lookup so contact/full PII stays protected
  v_first := split_part(v_c.participant_name, ' ', 1);
  return jsonb_build_object(
    'valid', v_c.status = 'issued',
    'status', v_c.status,
    'certificate_ref', v_c.certificate_ref,
    'participant_label', case when char_length(v_c.participant_name) > char_length(v_first)
                              then v_first || ' ' || left(ltrim(substring(v_c.participant_name from char_length(v_first) + 1)), 1) || '.'
                              else v_first end,
    'trek_name', v_c.trek_name,
    'trek_date', v_c.trek_date,
    'batch_code', v_c.batch_code,
    'issued_at', v_c.issued_at
  );
end;
$$;

-- ── 5. BATCH CREATION & ENRICHED GROUP PICTURES RPC ──────────────────────────
create or replace function public.admin_create_trek_batch(
  p_trek_id text,
  p_batch_code text,
  p_start_date date,
  p_end_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_batch_code, '')));
  v_id uuid;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Permission denied: catalogue edit permission required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  if v_code !~ '^[A-Z0-9][A-Z0-9-]{2,31}$' then
    raise exception 'Invalid batch code format (expected e.g. AT-KUD-001).' using errcode = '22023';
  end if;
  if not exists (select 1 from public.treks where id = p_trek_id) then
    raise exception 'Selected trek does not exist.' using errcode = 'P0002';
  end if;

  insert into public.batches (trek_id, start_date, end_date, date_label, batch_code, is_active)
  values (p_trek_id, p_start_date, coalesce(p_end_date, p_start_date), v_code, v_code, true)
  on conflict (batch_code) where batch_code is not null
  do update set start_date = excluded.start_date, end_date = excluded.end_date, date_label = excluded.date_label
  returning id into v_id;

  perform public._audit('batch.upsert', 'batches', v_id::text, 'success',
    jsonb_build_object('trek_id', p_trek_id, 'batch_code', v_code, 'start_date', p_start_date));

  return jsonb_build_object('ok', true, 'id', v_id, 'batch_code', v_code);
end;
$$;

create or replace function public.list_visible_group_pictures(
  p_trek_id text default null,
  p_limit integer default 48,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(r order by r.is_featured desc, r.trek_date desc nulls last, r.display_order, r.created_at desc), '[]'::jsonb)
  from (
    select g.id, g.trek_id, g.batch_id, b.batch_code, b.date_label as batch_label,
           g.trek_date, g.storage_path, g.caption, g.description,
           g.width, g.height, g.display_order, g.is_featured, g.created_at,
           (g.publication_status = 'published') as is_public
    from public.trek_group_pictures g
    left join public.batches b on b.id = g.batch_id
    where (p_trek_id is null or g.trek_id = p_trek_id)
      and public.can_view_group_picture(g.storage_path)
      and (
        g.publication_status = 'published'
        or not public.has_admin_role(array['super_admin', 'content_admin'])
      )
    order by g.is_featured desc, g.trek_date desc nulls last, g.display_order, g.created_at desc
    limit least(greatest(coalesce(p_limit, 48), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

-- ── 6. FUNCTION GRANTS ───────────────────────────────────────────────────────
revoke all on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) from public;
grant execute on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) to anon, authenticated, service_role;

revoke all on function public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text) from public, anon;
grant execute on function public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text) to authenticated, service_role;

revoke all on function public.admin_issue_trek_certificate(uuid, text, text) from public, anon;
grant execute on function public.admin_issue_trek_certificate(uuid, text, text) to authenticated, service_role;

revoke all on function public.admin_revoke_trek_certificate(uuid, text) from public, anon;
grant execute on function public.admin_revoke_trek_certificate(uuid, text) to authenticated, service_role;

revoke all on function public.verify_trek_certificate(text) from public;
grant execute on function public.verify_trek_certificate(text) to anon, authenticated, service_role;

revoke all on function public.admin_create_trek_batch(text, text, date, date) from public, anon;
grant execute on function public.admin_create_trek_batch(text, text, date, date) to authenticated, service_role;

revoke all on function public.list_visible_group_pictures(text, integer, integer) from public;
grant execute on function public.list_visible_group_pictures(text, integer, integer) to anon, authenticated, service_role;

-- ── 7. POST-CHECKS ───────────────────────────────────────────────────────────
do $$
declare
  v_missing integer;
begin
  select count(*) into v_missing from _pre84_treks p where not exists (select 1 from public.treks t where t.id = p.id);
  if v_missing > 0 then
    raise exception 'ABORTED (step 84): % existing trek(s) lost.', v_missing;
  end if;
  if not exists (select 1 from public.treks where id = 'kudremukh-new-year-2027')
     or not exists (select 1 from public.treks where id = 'kyatanamakki-new-year-2027') then
    raise exception 'ABORTED (step 84): NY27 campaign trek rows missing.';
  end if;
  raise notice 'STEP84_MIGRATION_COMMITTED';
end $$;

commit;
