-- =============================================================================
-- STEP 111R — Idempotent Safe Rollback for Trek Transport Variant Pricing
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- SAFETY        :
--   1. Restores pre-111 preview_booking_pricing_variant,
--      customer_submit_booking_request, and customer_booking_overview FIRST
--      so no function references dropped package_variant columns.
--   2. Safe on repeated rollback; preserves all trek_pricing, bookings, and
--      booking_enquiries rows.
-- =============================================================================

begin;

do $$
declare v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt from unnest(array[
    'attendance_audit','attendance_logs','extension_completion_logs','institution_holidays',
    'rotation_extensions','rotation_schedule_import_rows','rotation_schedule_imports'
  ]) t where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 111R): Production markers detected.';
  end if;
end $$;

-- 1. Restore pre-111 Step-90 preview_booking_pricing_variant (if Step-90 tables exist)
create or replace function public.preview_booking_pricing_variant(
  p_trek_id text,
  p_party_size integer default 1,
  p_coupon_code text default null,
  p_category text default null,
  p_variant text default null,
  p_departure_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_pkg uuid;
  v_has_campaign_pkgs boolean := false;
begin
  if pg_catalog.to_regclass('public.campaign_trek_packages') is not null then
    select exists (select 1 from public.campaign_trek_packages k where k.trek_id = p_trek_id)
      into v_has_campaign_pkgs;
  end if;
  if not v_has_campaign_pkgs then
    return public._booking_quote(p_trek_id, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
  end if;
  if lower(btrim(coalesce(p_variant, ''))) not in ('with_transport', 'without_transport') then
    return pg_catalog.jsonb_build_object('valid', false, 'reason', 'package_required',
      'message', 'Choose with transport or without transport.');
  end if;
  v_pkg := public._campaign_package_for(p_trek_id, p_variant);
  if v_pkg is null then
    return pg_catalog.jsonb_build_object('valid', false, 'reason', 'package_not_found',
      'message', 'This option is not available for this trip.');
  end if;
  return public._package_quote(v_pkg, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
end;
$$;

revoke all on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) from public;
grant execute on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) to anon, authenticated, service_role;

-- 2. Restore pre-111 Step-70 customer_submit_booking_request(jsonb)
create or replace function public.customer_submit_booking_request(p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  p jsonb := coalesce(p_request, '{}'::jsonb);
  v_trek text := nullif(btrim(coalesce(p ->> 'trek_id', '')), '');
  v_channel text := lower(btrim(coalesce(p ->> 'contact_channel', '')));
  v_dep date;
  v_res jsonb;
  v_enq uuid;
  v_contact jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to send a booking request.' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid booking request.' using errcode = '22023';
  end if;
  if v_trek is null then
    raise exception 'A booking request needs a listed trip. Use the enquiry form for a custom trip.' using errcode = '22023';
  end if;
  begin
    v_dep := nullif(btrim(coalesce(p ->> 'departure_date', '')), '')::date;
  exception when others then
    raise exception 'The departure date is not valid.' using errcode = '22023';
  end;
  if v_dep is null then
    raise exception 'Choose a departure date for your booking request.' using errcode = '22023';
  end if;
  if v_dep < current_date then
    raise exception 'That departure date has passed.' using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp') then
    raise exception 'Choose how we should contact you: WhatsApp or email.' using errcode = '22023';
  end if;

  v_res := public.customer_submit_booking_enquiry_quoted(
    v_trek,
    coalesce(nullif(btrim(coalesce(p ->> 'trek_name', '')), ''), (select t.name from public.treks t where t.id = v_trek), v_trek),
    p ->> 'customer_name',
    coalesce(nullif(btrim(coalesce(p ->> 'customer_email', '')), ''), (select u.email from auth.users u where u.id = v_uid)),
    p ->> 'contact_phone', v_dep,
    coalesce(nullif(p ->> 'traveller_count', '')::integer, 1),
    case when jsonb_typeof(p -> 'traveller_details') = 'array' then p -> 'traveller_details' else '[]'::jsonb end,
    p ->> 'pickup_location', p ->> 'accommodation_pref', p ->> 'transport_pref', p ->> 'emergency_contact', p ->> 'special_requests',
    coalesce(nullif(p ->> 'terms_version', ''), '2026-11-30.v2'), coalesce(nullif(p ->> 'privacy_version', ''), '2026-11-30.v2'),
    nullif(p ->> 'client_request_id', '')::uuid, nullif(btrim(coalesce(p ->> 'coupon_code', '')), ''));
  v_enq := (v_res ->> 'enquiry_id')::uuid;

  if coalesce((v_res ->> 'idempotent')::boolean, false) then
    return v_res || pg_catalog.jsonb_build_object('stage', public._enquiry_stage(v_enq),
                                       'stage_label', public._stage_label(public._enquiry_stage(v_enq)));
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  update public.booking_enquiries set request_kind = 'booking_request' where id = v_enq;
  perform set_config('anth.via_ticketing_rpc', '', true);
  perform public._enquiry_event(v_enq, 'request_submitted', null, 'new', 'internal', 'Submitted as a booking request');

  v_contact := public.customer_set_enquiry_contact_channel(
    v_enq, v_channel, p ->> 'whatsapp_number',
    coalesce((p ->> 'whatsapp_service_consent')::boolean, false),
    coalesce((p ->> 'whatsapp_marketing_consent')::boolean, false),
    p ->> 'consent_version', false);
  perform public._enquiry_event(v_enq, 'channel_selected', null, null, 'customer',
    case when v_channel = 'whatsapp' then 'You chose WhatsApp' else 'You chose email' end);

  return v_res || pg_catalog.jsonb_build_object(
    'stage', 'booking_request', 'stage_label', public._stage_label('booking_request'),
    'contact', v_contact,
    'notice', 'This is a booking request, not a confirmed booking. Our team will confirm availability and the final amount.');
end;
$$;

revoke all on function public.customer_submit_booking_request(jsonb) from public, anon;
grant execute on function public.customer_submit_booking_request(jsonb) to authenticated, service_role;

-- 3. Restore pre-111 customer_booking_overview() (preserving Step-90 package_key if present)
do $$
declare
  v_has_pkg boolean;
  v_enq_pkg text;
  v_bk_pkg text;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'booking_enquiries' and column_name = 'package_key'
  ) into v_has_pkg;

  v_enq_pkg := case when v_has_pkg then '''package_key'', e.package_key, ''package_label'', e.package_label,' else '' end;
  v_bk_pkg := case when v_has_pkg then '''package_key'', b.package_key, ''package_label'', b.package_label,' else '' end;

  execute format($fn$
    create or replace function public.customer_booking_overview()
    returns jsonb
    language plpgsql
    stable
    security definer
    set search_path = pg_catalog, pg_temp
    as $body$
    declare
      v_uid uuid := auth.uid();
    begin
      if v_uid is null then
        raise exception 'Sign in to see your bookings.' using errcode = '42501';
      end if;
      return pg_catalog.jsonb_build_object(
        'enquiries', coalesce((
          select jsonb_agg(pg_catalog.jsonb_build_object(
                   'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_name', e.trek_name, 'departure_date', e.departure_date,
                   'traveller_count', e.traveller_count, 'request_kind', e.request_kind,
                   'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
                   'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
                   %s
                   'contact_channel', e.preferred_contact_channel, 'created_at', e.created_at)
                 order by e.created_at desc)
            from public.booking_enquiries e
           where e.user_id = v_uid and e.status <> 'converted'), '[]'::jsonb),
        'bookings', coalesce((
          select jsonb_agg(pg_catalog.jsonb_build_object(
                   'booking_id', b.id, 'booking_reference', b.booking_code, 'trek_name', b.trek_name, 'departure_date', b.trek_date,
                   'participant_count', b.party_size, 'status', b.status, 'payment_status', b.payment_status,
                   'stage', public._booking_stage(b.id), 'stage_label', public._stage_label(public._booking_stage(b.id)),
                   'total_amount_paise', coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0),
                   'total_paid_paise', b.total_paid_paise, 'outstanding_paise', b.outstanding_paise,
                   %s
                   'ticket', (select pg_catalog.jsonb_build_object('ticket_ref', t.ticket_ref, 'version', t.version, 'issued_at', t.issued_at)
                                from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'),
                   'created_at', b.created_at)
                 order by b.created_at desc)
            from public.bookings b
           where b.user_id = v_uid), '[]'::jsonb));
    end;
    $body$;
  $fn$, v_enq_pkg, v_bk_pkg);
end $$;

revoke all on function public.customer_booking_overview() from public, anon;
grant execute on function public.customer_booking_overview() to authenticated;

-- 4. Drop Step-111 triggers, functions, indexes, and additive columns
drop trigger if exists trg_bookings_variant_from_enquiry on public.bookings;
drop function if exists public.fn_bookings_variant_from_enquiry();
drop function if exists public.admin_save_trek_pricing_with_variants(jsonb);
drop function if exists public._booking_quote_variant(text, integer, text, uuid, boolean, date, text);
drop function if exists public.fn_resolve_trek_variant_price(text, text, integer);

drop index if exists public.idx_booking_enquiries_package_variant;
drop index if exists public.idx_bookings_package_variant;

alter table public.booking_enquiries
  drop column if exists package_price_breakdown,
  drop column if exists package_variant;
alter table public.bookings
  drop column if exists package_price_breakdown,
  drop column if exists package_variant;
alter table public.trek_pricing
  drop column if exists self_arrival_reporting_point,
  drop column if exists transport_details,
  drop column if exists without_transport_available,
  drop column if exists with_transport_available,
  drop column if exists without_transport_price_paise,
  drop column if exists with_transport_price_paise;

notify pgrst, 'reload schema';

commit;
