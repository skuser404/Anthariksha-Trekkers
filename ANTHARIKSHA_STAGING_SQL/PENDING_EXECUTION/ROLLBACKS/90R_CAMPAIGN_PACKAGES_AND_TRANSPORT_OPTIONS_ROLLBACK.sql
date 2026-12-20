-- =============================================================================
-- STEP 90R — Roll back step 90 (campaign packages) (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Kind:        data-preserving rollback.
--
--   * Restores the step 70 texts of customer_booking_overview, admin_enquiry_queue and
--     _ticket_snapshot, and the step 50 text of get_live_campaigns (verbatim).
--   * Removes the step 90 functions and triggers, so no new package request can be made.
--   * Package columns on enquiries and bookings are dropped only when no row uses them;
--     the package and review tables are dropped only when they are empty. Otherwise they are
--     kept (read-only to staff, as before) and a notice says so.
--   * Refuses while step 94 (New Year 2027 seed) is still installed: run 94R first.
-- =============================================================================

begin;

do $$
begin
  if to_regclass('public.campaign_trek_packages') is null then
    raise exception 'STEP90R REFUSED: step 90 is not installed.';
  end if;
  if exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027') then
    raise exception 'STEP90R REFUSED: step 94 (New Year 2027 campaign) is installed. Run 94R first.';
  end if;
end $$;

-- ── 1. STEP 70 FUNCTION TEXTS (verbatim) ─────────────────────────────────────
create or replace function public.customer_booking_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in to see your bookings.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'enquiries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_name', e.trek_name, 'departure_date', e.departure_date,
               'traveller_count', e.traveller_count, 'request_kind', e.request_kind,
               'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
               'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
               'contact_channel', e.preferred_contact_channel, 'created_at', e.created_at)
             order by e.created_at desc)
        from public.booking_enquiries e
       where e.user_id = v_uid and e.status <> 'converted'), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'booking_id', b.id, 'booking_reference', b.booking_code, 'trek_name', b.trek_name, 'departure_date', b.trek_date,
               'participant_count', b.party_size, 'status', b.status, 'payment_status', b.payment_status,
               'stage', public._booking_stage(b.id), 'stage_label', public._stage_label(public._booking_stage(b.id)),
               'total_amount_paise', coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0),
               'total_paid_paise', b.total_paid_paise, 'outstanding_paise', b.outstanding_paise,
               'ticket', (select jsonb_build_object('ticket_ref', t.ticket_ref, 'version', t.version, 'issued_at', t.issued_at)
                            from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'),
               'created_at', b.created_at)
             order by b.created_at desc)
        from public.bookings b
       where b.user_id = v_uid), '[]'::jsonb));
end;
$$;

create or replace function public.admin_enquiry_queue(p_filter text default 'open', p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_filter text := lower(coalesce(p_filter, 'open'));
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  if v_filter not in ('open', 'booking_requests', 'unassigned', 'mine', 'follow_up_due', 'closed', 'converted', 'all') then
    raise exception 'Unknown filter %.', v_filter using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(row_json order by created_at desc) from (
      select e.created_at, jsonb_build_object(
               'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_id', e.trek_id, 'trek_name', e.trek_name,
               'departure_date', e.departure_date, 'traveller_count', e.traveller_count,
               'customer_name', e.customer_name, 'contact_phone_masked', public._mask_phone(public._e164(e.contact_phone)),
               'contact_channel', e.preferred_contact_channel, 'request_kind', e.request_kind, 'status', e.status,
               'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
               'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
               'assigned_to', e.assigned_to, 'assigned_name', (select p.full_name from public.profiles p where p.id = e.assigned_to),
               'follow_up_at', e.follow_up_at, 'follow_up_due', e.follow_up_at is not null and e.follow_up_at <= now(),
               'last_contacted_at', e.last_contacted_at, 'created_at', e.created_at,
               'converted_booking_id', e.converted_booking_id) row_json
        from public.booking_enquiries e
       where case v_filter
               when 'open' then e.status in ('new', 'in_review', 'quoted')
               when 'booking_requests' then e.status in ('new', 'in_review', 'quoted') and e.request_kind = 'booking_request'
               when 'unassigned' then e.status in ('new', 'in_review', 'quoted') and e.assigned_to is null
               when 'mine' then e.status in ('new', 'in_review', 'quoted') and e.assigned_to = auth.uid()
               when 'follow_up_due' then e.status in ('new', 'in_review', 'quoted') and e.follow_up_at <= now()
               when 'closed' then e.status = 'closed'
               when 'converted' then e.status = 'converted'
               else true end
       order by e.created_at desc
       limit greatest(1, least(coalesce(p_limit, 100), 500))) q), '[]'::jsonb);
end;
$$;

create or replace function public._ticket_snapshot(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_names jsonb;
  v_pickup jsonb;
  v_reporting text;
  v_support text;
begin
  select * into b from public.bookings where id = p_booking_id;
  select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb) into v_names
    from public.booking_travellers t where t.booking_id = b.id;
  if v_names = '[]'::jsonb and b.source_enquiry_id is not null then
    select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb) into v_names
      from public.booking_travellers t where t.enquiry_id = b.source_enquiry_id;
    if v_names = '[]'::jsonb then
      select coalesce(jsonb_agg(left(btrim(coalesce(x ->> 'full_name', x ->> 'name')), 120)) filter (
               where char_length(btrim(coalesce(x ->> 'full_name', x ->> 'name', ''))) >= 2), '[]'::jsonb)
        into v_names
        from public.booking_enquiries e, jsonb_array_elements(case when jsonb_typeof(e.traveller_details) = 'array'
                                                                   then e.traveller_details else '[]'::jsonb end) x
       where e.id = b.source_enquiry_id;
    end if;
  end if;
  select jsonb_build_object('location', pp.location_name, 'reporting_time', pp.reporting_time, 'landmark', pp.landmark),
         d.reporting_time
    into v_pickup, v_reporting
    from public.departure_passenger_assignments a
    join public.trek_departures d on d.id = a.departure_id
    left join public.departure_pickup_points pp on pp.id = a.pickup_point_id
   where a.booking_id = b.id
   order by a.created_at desc
   limit 1;
  if v_pickup is null or v_pickup ->> 'location' is null then
    v_pickup := jsonb_strip_nulls(jsonb_build_object('location', b.pickup_location));
  end if;
  select support_phone into v_support from public.site_settings where id = 1;
  return jsonb_strip_nulls(jsonb_build_object(
    'booking_reference', b.booking_code,
    'trek_id', b.trek_id,
    'trek_name', b.trek_name,
    'departure_date', b.trek_date,
    'return_date', b.return_date,
    'reporting_time', v_reporting,
    'participant_count', b.party_size,
    'participants', v_names,
    'lead_traveller', b.full_name,
    'contact_phone_masked', public._mask_phone(public._e164(b.phone)),
    'pickup', v_pickup,
    'support_contact', v_support,
    'payment_status', b.payment_status,
    'amount_due_paise', b.outstanding_paise,
    'footer_note', (select s.ticket_footer_note from public.booking_process_settings s where s.id = 1)));
end;
$$;

-- Step 50 text of get_live_campaigns (verbatim) and its step 50 grants.
create or replace function public.get_live_campaigns(p_homepage_only boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_treks jsonb;
  c record;
  t record;
  v_coupon public.coupons%rowtype;
  v_coupon_live boolean;
  v_active boolean;
  v_list integer;
  v_unit integer;
  v_disc integer;
  v_bookable boolean;
begin
  for c in
    select * from public.seasonal_campaigns sc
     where sc.is_enabled and sc.status = 'published'
       and (sc.publish_at is null or sc.publish_at <= now())
       and (sc.ends_at is null or sc.ends_at > now())
       and (not coalesce(p_homepage_only, false) or sc.featured_on_homepage)
     order by sc.display_order, sc.created_at
  loop
    v_active := c.starts_at is null or c.starts_at <= now();
    v_coupon_live := false;
    if c.coupon_id is not null then
      select * into v_coupon from public.coupons where id = c.coupon_id;
      v_coupon_live := found and v_coupon.is_active and v_coupon.archived_at is null
        and (v_coupon.starts_at is null or v_coupon.starts_at <= now())
        and (v_coupon.expires_at is null or v_coupon.expires_at > now())
        and (v_coupon.usage_limit is null or v_coupon.usage_count < v_coupon.usage_limit);
    end if;

    v_treks := '[]'::jsonb;
    for t in
      select ct.trek_id, ct.promo_price_inr, ct.highlights, ct.is_featured,
             tr.name, tr.slug, tr.image, tr.region, tr.state, tr.duration, tr.difficulty,
             tr.price, tr.offer_price, tr.availability_status, tr.is_open, tr.bookable
        from public.campaign_treks ct
        join public.treks tr on tr.id = ct.trek_id
       where ct.campaign_id = c.id and tr.is_active and tr.publication_status = 'published'
       order by ct.display_order, tr.display_order
    loop
      v_list := case when t.price > 0 then t.price * 100 end;
      v_unit := v_list;
      if v_unit is not null and t.offer_price > 0 and t.offer_price < t.price then
        v_unit := t.offer_price * 100;
      end if;
      if v_unit is not null and v_active and t.promo_price_inr is not null and t.promo_price_inr * 100 < v_unit then
        v_unit := t.promo_price_inr * 100;
      end if;
      v_bookable := t.is_open and t.availability_status = 'available' and t.bookable is not false
        and v_unit is not null and not public._state_unavailable(t.state);
      v_disc := null;
      if v_coupon_live and v_unit is not null
         and (v_coupon.eligible_destinations is null or cardinality(v_coupon.eligible_destinations) = 0
              or t.trek_id = any(v_coupon.eligible_destinations))
         and v_unit >= v_coupon.min_booking_paise then
        v_disc := public._coupon_discount_paise(v_coupon, v_unit, 1);
      end if;
      v_treks := v_treks || jsonb_build_array(jsonb_build_object(
        'trek_id', t.trek_id, 'name', t.name, 'slug', coalesce(t.slug, t.trek_id), 'image', t.image,
        'region', t.region, 'duration', t.duration, 'difficulty', t.difficulty,
        'availability_status', t.availability_status, 'bookable', v_bookable,
        'is_featured', t.is_featured, 'highlights', t.highlights,
        'list_price_paise', v_list, 'price_paise', v_unit,
        'coupon_price_paise', case when v_disc is not null and v_disc > 0 then v_unit - v_disc end,
        'coupon_savings_paise', case when v_disc is not null and v_disc > 0 then v_disc end
      ));
    end loop;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', c.id, 'slug', c.slug, 'title', c.title, 'subtitle', c.subtitle, 'description', c.description,
      'banner_image_url', c.banner_image_url, 'highlights', c.highlights, 'contact_phone', c.contact_phone,
      'featured_on_homepage', c.featured_on_homepage, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
      'offer_active', v_active,
      'coupon', case when v_coupon_live then jsonb_build_object(
          'code', v_coupon.code, 'title', v_coupon.title, 'discount_type', v_coupon.discount_type,
          'discount_value', v_coupon.discount_value, 'discount_per_person', v_coupon.discount_per_person,
          'expires_at', v_coupon.expires_at) end,
      'treks', v_treks
    ));
  end loop;
  return v_out;
end;
$$;

revoke all on function public.get_live_campaigns(boolean) from public;
grant execute on function public.get_live_campaigns(boolean) to anon, authenticated, service_role;

-- ── 2. STEP 90 ENTRY POINTS AND TRIGGERS ─────────────────────────────────────
drop function if exists public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb,
  text, text, text, text, text, text, text, uuid, text, text);
drop function if exists public.preview_booking_pricing_variant(text, integer, text, text, text, date);
drop function if exists public.customer_submit_campaign_booking_request(jsonb);
drop function if exists public._campaign_package_request(jsonb, boolean);
drop function if exists public._campaign_package_for(text, text);
drop function if exists public.preview_campaign_package_pricing(uuid, integer, text, date);
drop function if exists public.get_campaign_packages(text);
drop function if exists public._campaign_package_feed(uuid, text);
drop function if exists public.admin_get_campaign_packages(text);
drop function if exists public.admin_save_campaign_package(jsonb);
drop function if exists public.admin_add_campaign_review_item(text, text, text);
drop function if exists public.admin_resolve_campaign_review_item(uuid, text, text);
drop function if exists public._package_quote(uuid, integer, text, uuid, boolean, date);
drop function if exists public._package_seats(uuid);

drop trigger if exists trg_booking_enquiries_package_guard on public.booking_enquiries;
drop trigger if exists trg_bookings_package_from_enquiry on public.bookings;
drop function if exists public.fn_booking_enquiries_package_guard();
drop function if exists public.fn_bookings_package_from_enquiry();

-- ── 3. COLUMNS AND TABLES (only when unused) ─────────────────────────────────
do $$
declare
  v_used boolean;
begin
  v_used := exists (select 1 from public.booking_enquiries where package_id is not null)
         or exists (select 1 from public.bookings where package_id is not null);
  if v_used then
    raise notice 'STEP90R: enquiries or bookings reference a package; their package columns and the package table are kept.';
  else
    drop index if exists public.booking_enquiries_package_idx;
    drop index if exists public.bookings_package_idx;
    alter table public.booking_enquiries drop column if exists package_id, drop column if exists package_key,
                                         drop column if exists package_label;
    alter table public.bookings drop column if exists package_id, drop column if exists package_key,
                                drop column if exists package_label;
    if not exists (select 1 from public.campaign_trek_packages) then
      drop table public.campaign_trek_packages;
    else
      raise notice 'STEP90R: campaign_trek_packages has rows; the table is kept (staff read only).';
    end if;
  end if;
  if not exists (select 1 from public.campaign_review_items) then
    drop table public.campaign_review_items;
  else
    raise notice 'STEP90R: campaign_review_items has rows; the table is kept (staff read only).';
  end if;
  -- Presentation columns on campaign_treks: dropped only when no campaign uses them.
  if not exists (select 1 from public.campaign_treks
                  where base_trek_id is not null or image_url is not null or gallery <> '[]'::jsonb
                     or activities <> '[]'::jsonb or celebration_note is not null) then
    alter table public.campaign_treks drop column if exists base_trek_id, drop column if exists image_url,
      drop column if exists gallery, drop column if exists activities, drop column if exists celebration_note;
  else
    raise notice 'STEP90R: campaign_treks presentation columns hold content; they are kept.';
  end if;
end $$;

do $$
begin
  if to_regprocedure('public.customer_submit_campaign_booking_request(jsonb)') is not null
     or to_regprocedure('public._package_quote(uuid, integer, text, uuid, boolean, date)') is not null
     or to_regprocedure('public._campaign_package_feed(uuid, text)') is not null
     or to_regprocedure('public.preview_booking_pricing_variant(text, integer, text, text, text, date)') is not null
     or position('step 90' in pg_get_functiondef('public.get_live_campaigns(boolean)'::regprocedure)) > 0 then
    raise exception 'STEP90R ABORTED: a step 90 function is still installed.';
  end if;
  raise notice 'STEP90R_OK: step 90 removed; step 70 booking list, staff queue and ticket texts and the step 50 live campaign list restored.';
end $$;

commit;
