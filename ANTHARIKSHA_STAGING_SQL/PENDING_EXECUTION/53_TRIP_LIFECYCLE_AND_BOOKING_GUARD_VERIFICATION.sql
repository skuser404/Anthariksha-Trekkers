-- ============================================================================
-- CLASSIFICATION : VERIFICATION — read-only (no writes, safe to re-run)
-- SCRIPT         : 53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql
-- TARGET         : Staging (<staging-ref>), after step 52 and again after step 54.
--                  13 checks; every row must say PASS.
-- ============================================================================

with checks as (
  select 'V-01 trek_lifecycle(treks) exists' as check_name,
         to_regprocedure('public.trek_lifecycle(public.treks)') is not null as ok
  union all
  select 'V-02 admin_set_trek_lifecycle exists',
         to_regprocedure('public.admin_set_trek_lifecycle(text,text,text)') is not null
  union all
  select 'V-03 visitors cannot run admin_set_trek_lifecycle',
         not has_function_privilege('anon', 'public.admin_set_trek_lifecycle(text,text,text)', 'execute')
  union all
  select 'V-04 admin_set_trek_lifecycle is SECURITY DEFINER with a fixed search_path',
         exists (select 1 from pg_proc p
                  where p.oid = to_regprocedure('public.admin_set_trek_lifecycle(text,text,text)')
                    and p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=public%')
  union all
  select 'V-05 booking guard trigger is installed (BEFORE INSERT on booking_enquiries)',
         exists (select 1 from pg_trigger t
                  where t.tgname = 'trg_booking_enquiries_lifecycle_guard'
                    and t.tgrelid = 'public.booking_enquiries'::regclass and not t.tgisinternal and t.tgenabled <> 'D')
  union all
  select 'V-06 guard function is not callable by visitors or customers',
         not has_function_privilege('anon', 'public.fn_booking_enquiries_lifecycle_guard()', 'execute')
         and not has_function_privilege('authenticated', 'public.fn_booking_enquiries_lifecycle_guard()', 'execute')
  union all
  select 'V-07 publication status accepts under_review',
         exists (select 1 from pg_constraint c
                  where c.conrelid = 'public.treks'::regclass and c.conname = 'treks_publication_status_chk'
                    and pg_get_constraintdef(c.oid) ~ 'under_review')
  union all
  select 'V-08 every trip has a lifecycle state',
         not exists (select 1 from public.treks t where public.trek_lifecycle(t) is null)
  union all
  select 'V-09 no trip is booking_open without a price',
         not exists (select 1 from public.treks t
                      where public.trek_lifecycle(t) = 'booking_open' and (t.price is null or t.price <= 0))
  union all
  select 'V-10 coming-soon / unavailable trips have no price tier still marked available',
         not exists (select 1 from public.treks t
                       join public.trek_pricing p on p.trek_id = t.id
                      where public.trek_lifecycle(t) in ('coming_soon', 'temporarily_unavailable')
                        and p.availability_status = 'available' and p.is_active is not false)
  union all
  select 'V-11 trips that are not public are in the hidden-ids list',
         (select count(*) from public.treks t
           where not (t.is_active is true and t.publication_status = 'published'))
         = coalesce(array_length(public.get_hidden_trek_ids(), 1), 0)
  union all
  select 'V-12 at least 28 trips are still present', (select count(*) from public.treks) >= 28
  union all
  -- Owner rule (2026-12-15): the priority experiences keep their booking. If one of them is
  -- deliberately closed later, this check reports it so the change is never silent.
  select 'V-13 priority experiences (Gokarna, Gokarna NY 2027, Kudremukh, Netravati) are Booking open',
         (select count(*) from public.treks t
           where t.id in ('gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati')
             and public.trek_lifecycle(t) = 'booking_open') = 4
)
select check_name, case when ok then 'PASS' else 'FAIL' end as result
  from checks
 order by check_name;

-- Lifecycle summary (information only)
select public.trek_lifecycle(t) as lifecycle, count(*) as trips,
       string_agg(t.id, ', ' order by t.id) as trip_ids
  from public.treks t
 group by 1
 order by 1;
