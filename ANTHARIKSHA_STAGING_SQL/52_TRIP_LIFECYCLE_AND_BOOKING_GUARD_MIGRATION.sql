-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- NEVER RUN ON   : Production without explicit owner approval
-- DEPENDS ON     : Step 43 (treks.bookable / availability_status / is_open, trek_pricing) and
--                  step 50 (_can_edit_catalogue, get_hidden_trek_ids, enquiry quote guard).
--                  Run 50 → 51 first.
-- RE-RUNNABLE    : yes (CREATE OR REPLACE / DROP … IF EXISTS on objects this step owns).
-- DATA SAFETY    : No data is changed. No table or column is dropped. The treks
--                  publication-status check is widened (adds 'under_review'); nothing is narrowed.
-- PURPOSE        :
--   1. One trip lifecycle, derived from the existing columns so nothing is duplicated:
--        draft · under_review · published (listed, not bookable) · booking_open ·
--        coming_soon · temporarily_unavailable · archived   (+ 'hidden' for legacy switched-off rows)
--      `trek_lifecycle(treks)` is readable as a computed column: select=id,trek_lifecycle
--   2. `admin_set_trek_lifecycle(trek_id, state, reason)`: catalogue editors + authenticator
--      step-up; sets the underlying columns consistently (treks and trek_pricing); audited.
--   3. A BEFORE INSERT guard on booking_enquiries: an enquiry for a trip that is not
--      booking_open is refused — whichever function or API path inserts it. Enquiries for an
--      itinerary that is unpublished or has booking switched off are refused too.
--   Existing enquiries, bookings and payments are not touched (the guard runs on INSERT only).
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_count integer;
begin
  if to_regclass('public.treks') is null
     or to_regclass('public.booking_enquiries') is null
     or to_regclass('public.trek_pricing') is null
     or to_regprocedure('public._can_edit_catalogue()') is null
     or to_regprocedure('public.get_hidden_trek_ids()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 52): run steps 43 and 50 first (missing catalogue / step-up / audit objects).';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'treks' and column_name = 'bookable')
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'treks' and column_name = 'availability_status') then
    raise exception 'ABORTED (step 52): treks.bookable / treks.availability_status missing — run step 43 first.';
  end if;
  select count(*) into v_count from public.treks;
  raise notice 'STEP52_PREFLIGHT: % trek rows present.', v_count;
end
$$;

-- ── 1. PUBLICATION STATUS: ADD 'under_review' ────────────────────────────────
alter table public.treks drop constraint if exists treks_publication_status_chk;
alter table public.treks add constraint treks_publication_status_chk
  check (publication_status in ('draft', 'under_review', 'published', 'archived'));

do $$
begin
  -- Any other (unnamed) check on publication_status that still forbids 'under_review' would
  -- make the lifecycle unusable: stop here instead of half-applying.
  if exists (
    select 1 from pg_constraint c
     where c.conrelid = 'public.treks'::regclass and c.contype = 'c'
       and c.conname <> 'treks_publication_status_chk'
       and pg_get_constraintdef(c.oid) ~ 'publication_status'
       and pg_get_constraintdef(c.oid) !~ 'under_review'
  ) then
    raise exception 'ABORTED (step 52): another check constraint on treks.publication_status forbids under_review.';
  end if;
end
$$;

-- ── 2. DERIVED LIFECYCLE ─────────────────────────────────────────────────────
create or replace function public.trek_lifecycle(p public.treks)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when p.publication_status = 'archived' then 'archived'
    when p.publication_status = 'draft' then 'draft'
    when p.publication_status = 'under_review' then 'under_review'
    when p.is_active is not true then 'hidden'
    when p.availability_status = 'coming_soon' then 'coming_soon'
    when p.availability_status = 'closed' or p.is_open is not true then 'temporarily_unavailable'
    when p.bookable is true and p.price is not null and p.price > 0 then 'booking_open'
    else 'published'
  end
$$;

comment on function public.trek_lifecycle(public.treks) is
  'Derived trip lifecycle: draft, under_review, published (listed, not bookable), booking_open, coming_soon, temporarily_unavailable, archived, hidden (legacy switched off).';

-- ── 3. ADMIN: CHANGE A TRIP'S LIFECYCLE ──────────────────────────────────────
create or replace function public.admin_set_trek_lifecycle(p_trek_id text, p_state text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trek public.treks%rowtype;
  v_state text := lower(btrim(coalesce(p_state, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before text;
  v_after text;
  v_warnings text[] := array[]::text[];
begin
  if not public._can_edit_catalogue() then
    raise exception 'Permission denied: your role cannot change a trip''s status.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  if v_state not in ('draft', 'under_review', 'published', 'booking_open', 'coming_soon', 'temporarily_unavailable', 'archived') then
    raise exception 'Unknown status "%". Use draft, under_review, published, booking_open, coming_soon, temporarily_unavailable or archived.', v_state
      using errcode = '22023';
  end if;
  if v_reason is not null and (char_length(v_reason) > 300 or v_reason ~ '[<>]') then
    raise exception 'The reason must be at most 300 characters and must not contain < or >.' using errcode = '22023';
  end if;

  select * into v_trek from public.treks where id = btrim(coalesce(p_trek_id, '')) for update;
  if not found then
    raise exception 'Trip not found.' using errcode = 'P0002';
  end if;
  v_before := public.trek_lifecycle(v_trek);

  if v_state in ('booking_open', 'published') and (v_trek.price is null or v_trek.price <= 0) then
    raise exception 'Set this trip''s price before marking it %. Use coming_soon until the price is approved.',
      replace(v_state, '_', ' ') using errcode = '22023';
  end if;

  update public.treks
     set publication_status = case v_state
                                when 'draft' then 'draft'
                                when 'under_review' then 'under_review'
                                when 'archived' then 'archived'
                                else 'published' end,
         is_active = (v_state <> 'archived'),
         availability_status = case v_state
                                 when 'coming_soon' then 'coming_soon'
                                 when 'temporarily_unavailable' then 'closed'
                                 when 'booking_open' then 'available'
                                 when 'published' then 'available'
                                 else availability_status end,
         is_open = case
                     when v_state in ('booking_open', 'published') then true
                     when v_state in ('coming_soon', 'temporarily_unavailable', 'archived') then false
                     else is_open end,
         bookable = case
                      when v_state = 'booking_open' then true
                      when v_state in ('published', 'coming_soon', 'temporarily_unavailable', 'archived') then false
                      else bookable end
   where id = v_trek.id
   returning * into v_trek;

  -- Keep the pricing tier in step: the website reads its availability first.
  if v_state = 'booking_open' then
    update public.trek_pricing
       set availability_status = 'available', updated_at = now()
     where trek_id = v_trek.id and availability_status <> 'available'
       and coalesce(original_price_paise, 0) > 0 and coalesce(selling_price_paise, 0) > 0;
    if exists (select 1 from public.trek_pricing where trek_id = v_trek.id and availability_status <> 'available') then
      v_warnings := v_warnings || 'A price tier for this trip has no approved price, so it still shows as not available. Set it in the Trip Price Editor.';
    end if;
  elsif v_state in ('coming_soon', 'temporarily_unavailable', 'archived') then
    update public.trek_pricing
       set availability_status = case when v_state = 'coming_soon' then 'coming_soon' else 'closed' end,
           updated_at = now()
     where trek_id = v_trek.id
       and availability_status is distinct from (case when v_state = 'coming_soon' then 'coming_soon' else 'closed' end);
  end if;

  v_after := public.trek_lifecycle(v_trek);
  perform public._audit('trek.lifecycle', 'treks', v_trek.id, 'success',
    jsonb_build_object('from', v_before, 'to', v_after, 'requested', v_state, 'reason', v_reason));

  return jsonb_build_object('ok', true, 'trek_id', v_trek.id, 'before', v_before, 'after', v_after,
                            'warnings', to_jsonb(v_warnings));
end
$$;

-- ── 4. SERVER-SIDE BOOKING GUARD (every insert path) ─────────────────────────
create or replace function public.fn_booking_enquiries_lifecycle_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trek public.treks%rowtype;
  v_id text := nullif(btrim(coalesce(new.trek_id, '')), '');
  v_state text;
  v_itinerary_ok boolean;
begin
  if v_id is null then
    return new;                       -- custom / general enquiry, no trip selected
  end if;

  -- SECURITY DEFINER: sees unpublished rows too, so a draft trip cannot pass as "unknown".
  select * into v_trek from public.treks where id = v_id;
  if found then
    v_state := public.trek_lifecycle(v_trek);
    if v_state <> 'booking_open' then
      raise exception 'This trip is not open for booking (status: %).', replace(v_state, '_', ' ')
        using errcode = '22023';
    end if;
    return new;
  end if;

  -- State-guide itineraries (steps 23–31) carry their own booking switch and pricing status.
  if to_regclass('public.itineraries') is not null
     and (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'itineraries'
             and column_name in ('booking_enabled', 'pricing_status', 'publication_status')) = 3 then
    execute 'select bool_and(publication_status = ''published'' and booking_enabled is true
                             and coalesce(pricing_status, '''') not in (''coming_soon'', ''temporarily_unavailable''))
               from public.itineraries where id::text = $1 or slug = $1'
       into v_itinerary_ok using v_id;
    if v_itinerary_ok is false then
      raise exception 'This itinerary is not open for booking.' using errcode = '22023';
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists trg_booking_enquiries_lifecycle_guard on public.booking_enquiries;
create trigger trg_booking_enquiries_lifecycle_guard
  before insert on public.booking_enquiries
  for each row execute procedure public.fn_booking_enquiries_lifecycle_guard();

-- ── 5. GRANTS ────────────────────────────────────────────────────────────────
revoke all on function public.trek_lifecycle(public.treks) from public;
grant execute on function public.trek_lifecycle(public.treks) to anon, authenticated, service_role;

revoke all on function public.admin_set_trek_lifecycle(text, text, text) from public, anon;
grant execute on function public.admin_set_trek_lifecycle(text, text, text) to authenticated, service_role;

revoke all on function public.fn_booking_enquiries_lifecycle_guard() from public, anon, authenticated;

-- ── 6. POST-CHECKS ───────────────────────────────────────────────────────────
do $$
declare
  v_line text;
  v_lost text;
begin
  -- No regression: every PUBLISHED trip that step 43's enquiry rules accept today
  -- (active, open, bookable, not closed / coming soon) must still be Booking open.
  -- Only unpublished trips (draft / archived) lose the enquiry path — that is the gap being closed.
  select string_agg(t.id, ', ' order by t.id) into v_lost
    from public.treks t
   where t.publication_status = 'published' and t.is_active is true and t.is_open is true
     and t.bookable is true and coalesce(t.availability_status, 'available') not in ('closed', 'coming_soon')
     and public.trek_lifecycle(t) <> 'booking_open';
  if v_lost is not null then
    raise exception 'ABORTED (step 52): these published trips accept bookings today but would be refused afterwards: %. Nothing was changed.', v_lost;
  end if;
  for v_line in
    select t.id || ' → ' || public.trek_lifecycle(t) from public.treks t
     where t.id in ('gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati')
     order by t.id
  loop
    raise notice 'STEP52_PRIORITY %', v_line;
  end loop;
  if not exists (select 1 from pg_trigger where tgname = 'trg_booking_enquiries_lifecycle_guard'
                   and tgrelid = 'public.booking_enquiries'::regclass and not tgisinternal) then
    raise exception 'ABORTED (step 52): booking guard trigger missing.';
  end if;
  if has_function_privilege('anon', 'public.admin_set_trek_lifecycle(text,text,text)', 'execute') then
    raise exception 'ABORTED (step 52): visitors can execute admin_set_trek_lifecycle.';
  end if;
  if exists (select 1 from public.treks t where public.trek_lifecycle(t) is null) then
    raise exception 'ABORTED (step 52): a trip has no lifecycle state.';
  end if;
  for v_line in
    select x.state || ': ' || x.trips
      from (select public.trek_lifecycle(t) as state, count(*) as trips from public.treks t group by 1) x
     order by x.state
  loop
    raise notice 'STEP52_LIFECYCLE %', v_line;
  end loop;
  raise notice 'STEP52_OK: trip lifecycle and booking guard installed. Run 53 to verify.';
end
$$;

commit;
