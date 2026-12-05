-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 32_SECURITY_HARDENING_LEAD_FORMS_AND_TOURISM_PUBLISH.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb) — production needs its own reviewed package.
-- STATUS         : PROPOSED — NOT EXECUTED. Run only after the owner approves it.
-- DEPENDS ON     : Steps 01–23 (planning_requests, contact_messages, cookie_consent_logs,
--                  consume_rate_limit() from step 16, fn_can_publish_tourism_cms() and the
--                  7 tourism tables from step 23).
-- SOURCE         : docs/security/SECURITY_AUDIT_REPORT.md findings SEC-04 and SEC-05.
-- PURPOSE        :
--   1. Server-side throttling of the anonymous lead forms (enquiries, contact messages,
--      cookie-consent logs). Limits live in the database, not in browser JavaScript, and are
--      shared by every API instance. Client addresses and contact details are stored only as
--      SHA-256 hashes inside rate-limit bucket names, never in clear text.
--   2. Length limits on lead-form text columns that had none (a 6 MiB anonymous request
--      reached the database during the audit). Added NOT VALID: new rows are checked,
--      existing rows are left untouched.
--   3. Tourism publish separation: without publish permission, an editor can no longer
--      publish an itinerary directly, edit or delete live itineraries, or change the
--      images/sources/days/stops/route segments of live destinations and itineraries.
--      approve_tourism_content() (publish permission + MFA) is unaffected.
-- DATA           : No rows are inserted, updated or deleted. The 28 treks are checked.
-- ROLLBACK       : Manual block at the end of this file.
-- ============================================================================

begin;

-- ── 0. FAIL-CLOSED PREFLIGHT ─────────────────────────────────────────────────
do $$
declare
  v_missing text;
  v_treks integer;
begin
  select string_agg(t, ', ') into v_missing
  from unnest(array['planning_requests', 'contact_messages', 'cookie_consent_logs', 'admin_rate_limits',
                    'destinations', 'destination_images', 'destination_sources', 'itineraries',
                    'itinerary_days', 'itinerary_stops', 'route_segments', 'itinerary_sources', 'treks']) t
  where to_regclass('public.' || t) is null;
  if v_missing is not null then
    raise exception 'ABORTED (step 32, zero changes): missing prerequisite table(s): %. Run steps 16 and 23 first.', v_missing;
  end if;
  if to_regprocedure('public.consume_rate_limit(text,integer,integer)') is null
     or to_regprocedure('public.fn_can_publish_tourism_cms()') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null then
    raise exception 'ABORTED (step 32, zero changes): consume_rate_limit / fn_can_publish_tourism_cms / has_admin_permission missing.';
  end if;
  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'ABORTED (step 32, zero changes): unexpected public.treks count (%).', v_treks;
  end if;
  perform set_config('anth.step32_pre_trek_count', v_treks::text, true);
end $$;

-- ── 1. LENGTH LIMITS ON UNBOUNDED LEAD-FORM COLUMNS (new rows only) ──────────
do $$
declare
  v_spec record;
begin
  for v_spec in
    select * from (values
      ('planning_requests', 'category',         120),
      ('planning_requests', 'destination',      200),
      ('planning_requests', 'budget',           120),
      ('planning_requests', 'food_pref',        120),
      ('planning_requests', 'stay_type',        120),
      ('planning_requests', 'transport',        120),
      ('planning_requests', 'activities',       500),
      ('planning_requests', 'email',            254),
      ('planning_requests', 'state_code',         8),
      ('planning_requests', 'destination_slug', 160),
      ('planning_requests', 'itinerary_slug',   160),
      ('planning_requests', 'enquiry_source',    80),
      ('contact_messages',  'email',            254)
    ) as t(tbl, col, max_len)
  loop
    if not exists (select 1 from pg_constraint
                   where conrelid = ('public.' || v_spec.tbl)::regclass
                     and conname = v_spec.tbl || '_' || v_spec.col || '_len_chk') then
      execute format('alter table public.%I add constraint %I check (%I is null or char_length(%I) <= %s) not valid',
                     v_spec.tbl, v_spec.tbl || '_' || v_spec.col || '_len_chk', v_spec.col, v_spec.col, v_spec.max_len);
    end if;
  end loop;
end $$;

-- ── 2. SERVER-SIDE THROTTLING FOR ANONYMOUS / CUSTOMER LEAD FORMS ────────────
-- Applies only to API requests (JWT role anon or authenticated). service_role, the SQL editor
-- and SECURITY DEFINER maintenance code are not throttled.
create or replace function public.fn_throttle_public_lead_form()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_role    text := coalesce(auth.jwt() ->> 'role', '');
  v_form    text := tg_table_name;
  v_headers jsonb;
  v_ip      text;
  v_contact text;
  v_ip_max  integer;
  v_ip_win  integer := 600;      -- 10 minutes
  v_ok      boolean := true;
begin
  if v_role not in ('anon', 'authenticated') then
    return new;
  end if;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  v_ip := nullif(btrim(coalesce(v_headers ->> 'cf-connecting-ip',
                                split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1),
                                v_headers ->> 'x-real-ip', '')), '');

  if v_form = 'planning_requests' then
    v_ip_max  := 5;
    v_contact := nullif(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), '');
  elsif v_form = 'contact_messages' then
    v_ip_max  := 5;
    v_contact := nullif(lower(btrim(coalesce(new.email, new.phone, ''))), '');
  else -- cookie_consent_logs: per-client limit only (no global cap, so consent logging cannot be starved)
    v_ip_max  := 30;
    v_contact := null;
  end if;

  -- (a) per client address (hashed); requests without an address share one bucket
  v_ok := public.consume_rate_limit(
            'lead:ip:' || v_form || ':' || encode(sha256(convert_to(coalesce(v_ip, 'no-address'), 'UTF8')), 'hex'),
            case when v_ip is null then v_ip_max * 4 else v_ip_max end, v_ip_win);

  -- (b) per contact (hashed phone / email): 3 per hour
  if v_ok and v_contact is not null then
    v_ok := public.consume_rate_limit(
              'lead:contact:' || v_form || ':' || encode(sha256(convert_to(v_contact, 'UTF8')), 'hex'), 3, 3600);
  end if;

  -- (c) whole-form circuit breaker against distributed floods: 300 per hour
  if v_ok and v_form in ('planning_requests', 'contact_messages') then
    v_ok := public.consume_rate_limit('lead:global:' || v_form, 300, 3600);
  end if;

  -- Housekeeping: about 1 in 50 calls removes lead buckets idle for more than 2 days.
  if random() < 0.02 then
    delete from public.admin_rate_limits
    where bucket like 'lead:%' and window_start < now() - interval '2 days';
  end if;

  if not v_ok then
    -- PostgREST turns SQLSTATE 'PGRST' into the HTTP status in "detail" (429 here).
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'ANTH429',
                                  'message', 'Too many requests. Please wait a few minutes and try again.',
                                  'details', null, 'hint', null)::text,
      detail  = json_build_object('status', 429, 'headers', json_build_object('Retry-After', '600'))::text;
  end if;
  return new;
end;
$$;

revoke all on function public.fn_throttle_public_lead_form() from public, anon, authenticated;

drop trigger if exists trg_planning_requests_throttle on public.planning_requests;
create trigger trg_planning_requests_throttle
  before insert on public.planning_requests
  for each row execute function public.fn_throttle_public_lead_form();

drop trigger if exists trg_contact_messages_throttle on public.contact_messages;
create trigger trg_contact_messages_throttle
  before insert on public.contact_messages
  for each row execute function public.fn_throttle_public_lead_form();

drop trigger if exists trg_cookie_consent_logs_throttle on public.cookie_consent_logs;
create trigger trg_cookie_consent_logs_throttle
  before insert on public.cookie_consent_logs
  for each row execute function public.fn_throttle_public_lead_form();

-- ── 3. TOURISM PUBLISH SEPARATION (direct API writes) ────────────────────────
-- Mirrors step 17's fn_require_publish_permission() for destinations, extended to the
-- step 23 tables, which step 17 predates. Uses the same publisher rule as
-- approve_tourism_content(): public.fn_can_publish_tourism_cms().
-- SECURITY INVOKER + current_user check: audited SECURITY DEFINER procedures
-- (approve_tourism_content) and FK cascades run as the table owner and are not affected.
create or replace function public.fn_tourism_live_content_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_old  jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new  jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_live boolean := false;
  v_ids  text[];
begin
  if current_user <> 'authenticated' or auth.uid() is null or public.fn_can_publish_tourism_cms() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name = 'itineraries' then
    if tg_op = 'INSERT' then
      -- Without publish permission a new itinerary is always stored as a draft.
      if new.publication_status = 'published' then
        new.publication_status := 'draft';
      end if;
      return new;
    end if;
    if tg_op = 'UPDATE' then
      if new.publication_status = 'published' and old.publication_status is distinct from 'published' then
        raise exception 'Permission denied: publish permission is required to publish an itinerary. Save it as a draft and use Approve.'
          using errcode = '42501';
      end if;
    end if;
    if old.publication_status = 'published' then
      raise exception 'Permission denied: this itinerary is live. Editing, unpublishing or deleting it requires publish permission.'
        using errcode = '42501';
    end if;
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Child rows: live if the parent (old or new) destination / itinerary is published.
  if tg_table_name in ('destination_images', 'destination_sources') then
    v_ids := array_remove(array[v_old ->> 'destination_id', v_new ->> 'destination_id'], null);
    select exists (select 1 from public.destinations d
                   where d.id = any(v_ids) and d.publication_status = 'published') into v_live;
  elsif tg_table_name in ('itinerary_days', 'route_segments', 'itinerary_sources') then
    v_ids := array_remove(array[v_old ->> 'itinerary_id', v_new ->> 'itinerary_id'], null);
    select exists (select 1 from public.itineraries i
                   where i.id = any(v_ids) and i.publication_status = 'published') into v_live;
  elsif tg_table_name = 'itinerary_stops' then
    v_ids := array_remove(array[v_old ->> 'itinerary_day_id', v_new ->> 'itinerary_day_id'], null);
    select exists (select 1 from public.itinerary_days dd
                   join public.itineraries i on i.id = dd.itinerary_id
                   where dd.id = any(v_ids) and i.publication_status = 'published') into v_live;
  end if;

  if v_live then
    raise exception 'Permission denied: publish permission is required to change content of a live destination or itinerary.'
      using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.fn_tourism_live_content_guard() from public, anon, authenticated;

do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array['itineraries', 'destination_images', 'destination_sources',
                               'itinerary_days', 'itinerary_stops', 'route_segments', 'itinerary_sources'] loop
    execute format('drop trigger if exists %I on public.%I', 'trg_' || v_tbl || '_live_guard', v_tbl);
    execute format('create trigger %I before insert or update or delete on public.%I
                    for each row execute function public.fn_tourism_live_content_guard()',
                   'trg_' || v_tbl || '_live_guard', v_tbl);
  end loop;
end $$;

-- ── 4. POST-CONDITIONS (abort on mismatch) ───────────────────────────────────
do $$
declare
  v_pre  integer := coalesce(nullif(current_setting('anth.step32_pre_trek_count', true), ''), '0')::integer;
  v_post integer;
  v_bad  text;
begin
  select count(*) into v_post from public.treks;
  if v_post <> v_pre then
    raise exception 'ABORTED (step 32): public.treks count changed (% -> %).', v_pre, v_post;
  end if;

  select string_agg(t, ', ') into v_bad
  from unnest(array['planning_requests:trg_planning_requests_throttle',
                    'contact_messages:trg_contact_messages_throttle',
                    'cookie_consent_logs:trg_cookie_consent_logs_throttle',
                    'itineraries:trg_itineraries_live_guard',
                    'destination_images:trg_destination_images_live_guard',
                    'destination_sources:trg_destination_sources_live_guard',
                    'itinerary_days:trg_itinerary_days_live_guard',
                    'itinerary_stops:trg_itinerary_stops_live_guard',
                    'route_segments:trg_route_segments_live_guard',
                    'itinerary_sources:trg_itinerary_sources_live_guard']) t
  where not exists (select 1 from pg_trigger g
                    where g.tgrelid = ('public.' || split_part(t, ':', 1))::regclass
                      and g.tgname = split_part(t, ':', 2) and not g.tgisinternal);
  if v_bad is not null then
    raise exception 'ABORTED (step 32): trigger(s) missing: %.', v_bad;
  end if;

  if has_function_privilege('anon', 'public.fn_throttle_public_lead_form()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.fn_throttle_public_lead_form()', 'EXECUTE')
     or has_function_privilege('anon', 'public.fn_tourism_live_content_guard()', 'EXECUTE')
     or has_function_privilege('anon', 'public.consume_rate_limit(text,integer,integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.consume_rate_limit(text,integer,integer)', 'EXECUTE') then
    raise exception 'ABORTED (step 32): a step 32 / rate-limit function is executable by anon or authenticated.';
  end if;

  if (select count(*) from pg_constraint where conname like '%\_len\_chk' escape '\'
        and conrelid in ('public.planning_requests'::regclass, 'public.contact_messages'::regclass)) < 13 then
    raise exception 'ABORTED (step 32): length constraints missing.';
  end if;

  raise notice 'STEP32_SECURITY_HARDENING_COMMITTED (lead-form throttling + length limits + tourism publish guard; % treks intact).', v_post;
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only; changes no data):
--   begin;
--   drop trigger if exists trg_planning_requests_throttle on public.planning_requests;
--   drop trigger if exists trg_contact_messages_throttle on public.contact_messages;
--   drop trigger if exists trg_cookie_consent_logs_throttle on public.cookie_consent_logs;
--   drop trigger if exists trg_itineraries_live_guard on public.itineraries;
--   drop trigger if exists trg_destination_images_live_guard on public.destination_images;
--   drop trigger if exists trg_destination_sources_live_guard on public.destination_sources;
--   drop trigger if exists trg_itinerary_days_live_guard on public.itinerary_days;
--   drop trigger if exists trg_itinerary_stops_live_guard on public.itinerary_stops;
--   drop trigger if exists trg_route_segments_live_guard on public.route_segments;
--   drop trigger if exists trg_itinerary_sources_live_guard on public.itinerary_sources;
--   drop function if exists public.fn_throttle_public_lead_form(), public.fn_tourism_live_content_guard();
--   alter table public.planning_requests
--     drop constraint if exists planning_requests_category_len_chk, drop constraint if exists planning_requests_destination_len_chk,
--     drop constraint if exists planning_requests_budget_len_chk, drop constraint if exists planning_requests_food_pref_len_chk,
--     drop constraint if exists planning_requests_stay_type_len_chk, drop constraint if exists planning_requests_transport_len_chk,
--     drop constraint if exists planning_requests_activities_len_chk, drop constraint if exists planning_requests_email_len_chk,
--     drop constraint if exists planning_requests_state_code_len_chk, drop constraint if exists planning_requests_destination_slug_len_chk,
--     drop constraint if exists planning_requests_itinerary_slug_len_chk, drop constraint if exists planning_requests_enquiry_source_len_chk;
--   alter table public.contact_messages drop constraint if exists contact_messages_email_len_chk;
--   delete from public.admin_rate_limits where bucket like 'lead:%';
--   commit;
-- ============================================================================
