-- ============================================================================
-- CLASSIFICATION : ROLLBACK — removes the objects added by step 52 (BEGIN..COMMIT)
-- SCRIPT         : 52R_TRIP_LIFECYCLE_AND_BOOKING_GUARD_ROLLBACK.sql
-- TARGET         : Staging (<staging-ref>). Only if step 52 must be undone.
-- DATA SAFETY    : No rows are changed or deleted. Trip column values set through
--                  admin_set_trek_lifecycle stay as they are (they are ordinary column values).
--                  Aborts if any trip is 'under_review', because the old check would refuse it:
--                  move those trips to draft or published in the admin panel first.
-- ============================================================================

begin;

do $$
declare
  v_ids text;
begin
  select string_agg(id, ', ' order by id) into v_ids from public.treks where publication_status = 'under_review';
  if v_ids is not null then
    raise exception 'ABORTED (52R): these trips are under review: %. Move them to draft or published first.', v_ids;
  end if;
end
$$;

drop trigger if exists trg_booking_enquiries_lifecycle_guard on public.booking_enquiries;
drop function if exists public.fn_booking_enquiries_lifecycle_guard();
drop function if exists public.admin_set_trek_lifecycle(text, text, text);
drop function if exists public.trek_lifecycle(public.treks);

alter table public.treks drop constraint if exists treks_publication_status_chk;
alter table public.treks add constraint treks_publication_status_chk
  check (publication_status in ('draft', 'published', 'archived'));

do $$
begin
  raise notice '52R_OK: step 52 removed; trip data unchanged.';
end
$$;

commit;
