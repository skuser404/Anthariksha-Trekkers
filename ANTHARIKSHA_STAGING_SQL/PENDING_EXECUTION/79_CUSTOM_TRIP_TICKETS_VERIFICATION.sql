-- =============================================================================
-- STEP 79 — Verify step 78 (READ-ONLY; STAGING)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with ct as (
  select p.prosrc, p.prosecdef, p.proconfig
    from pg_proc p where p.oid = to_regprocedure('public.admin_create_ticket(jsonb)')
), fk as (
  select count(*) n from pg_constraint c
   where c.conrelid = 'public.bookings'::regclass and c.contype = 'f' and c.confrelid = 'public.treks'::regclass
     and c.conkey = array[(select attnum from pg_attribute where attrelid = 'public.bookings'::regclass and attname = 'trek_id')]::int2[]
), checks as (
  select 'CT-01' id, 'Foreign key bookings.trek_id -> treks(id) is still in place' item,
    case when (select n from fk) = 1 then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'CT-02', 'bookings.trek_id accepts NULL (custom trip) and the CHECK requires a trip name instead',
    case when not (select attnotnull from pg_attribute where attrelid = 'public.bookings'::regclass and attname = 'trek_id')
          and exists (select 1 from pg_constraint where conrelid = 'public.bookings'::regclass and conname = 'bookings_trip_identified' and contype = 'c' and convalidated)
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CT-03', 'Only the ticketing functions may store a booking without a catalogue trek (trigger)',
    case when exists (select 1 from pg_trigger where tgrelid = 'public.bookings'::regclass and tgname = 'trg_bookings_custom_trip_guard' and not tgisinternal and tgenabled <> 'D')
          and not has_function_privilege('authenticated', 'public.fn_bookings_custom_trip_guard()', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CT-04', 'admin_create_ticket has the step 78 text (no ''custom'' placeholder; step 70 idempotency kept)',
    case when position('''custom''' in (select prosrc from ct)) = 0
          and position('not in the catalogue' in (select prosrc from ct)) > 0
          and position('v_prior record' in (select prosrc from ct)) > 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CT-05', 'admin_create_ticket is SECURITY DEFINER with a fixed search_path; visitors cannot call it',
    case when (select prosecdef from ct)
          and exists (select 1 from ct, unnest(ct.proconfig) c where c = 'search_path=pg_catalog, pg_temp')
          and not has_function_privilege('anon', 'public.admin_create_ticket(jsonb)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CT-06', 'Revenue by trip lists custom trips separately',
    case when position('''(custom)''' in (select prosrc from pg_proc where oid = to_regprocedure('public.admin_report(text, date, date, integer)'))) > 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CT-07', 'No trek row was created for custom trips (INFO: should read 0)', 'INFO',
    (select format('%s trek row(s) with id custom', count(*)) from public.treks where id = 'custom')
  union all
  select 'CT-08', 'Custom-trip bookings so far (INFO)', 'INFO',
    (select format('%s booking(s) with no catalogue trek', count(*)) from public.bookings where trek_id is null)
)
select id, item, status, detail from checks order by id;
