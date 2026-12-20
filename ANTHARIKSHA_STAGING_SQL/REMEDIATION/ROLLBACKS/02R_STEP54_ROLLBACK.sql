-- =============================================================================
-- REMEDIATION 02R — ROLLBACK FOR 02_STEP54_FIX.sql (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- SAFETY  : Preserves all priority treks, bookings, enquiries, and later edits.
-- =============================================================================

begin;

do $$
declare
  r record;
  v_restored integer := 0;
  v_deleted integer := 0;
begin
  if to_regclass('public.catalogue_change_snapshots') is null then
    raise notice 'STEP54R: no snapshots table found — nothing to roll back.';
    return;
  end if;

  for r in
    select distinct on (table_name, row_id) table_name, row_id, before_row, after_row
      from public.catalogue_change_snapshots
     where change_set = '54-priority-catalogue'
     order by table_name, row_id, id
  loop
    if r.table_name = 'treks' and r.before_row is not null then
      update public.treks
         set publication_status = r.before_row ->> 'publication_status',
             is_active = (r.before_row ->> 'is_active')::boolean,
             availability_status = r.before_row ->> 'availability_status',
             is_open = (r.before_row ->> 'is_open')::boolean,
             bookable = (r.before_row ->> 'bookable')::boolean,
             district = r.before_row ->> 'district'
       where id = r.row_id;
      v_restored := v_restored + 1;
    elsif r.table_name = 'trek_pricing' and r.before_row is not null then
      update public.trek_pricing
         set availability_status = r.before_row ->> 'availability_status',
             updated_at = (r.before_row ->> 'updated_at')::timestamptz
       where id::text = r.row_id;
    elsif r.table_name = 'treks' and r.before_row is null then
      if not exists (select 1 from public.bookings where trek_id = r.row_id)
         and not exists (select 1 from public.booking_enquiries where trek_id = r.row_id) then
        delete from public.treks
         where id = r.row_id
           and (r.after_row is null or to_jsonb(treks) = r.after_row);
        if found then
          v_deleted := v_deleted + 1;
        else
          raise notice 'STEP54R: row % was modified after creation — left untouched.', r.row_id;
        end if;
      end if;
    end if;
  end loop;

  raise notice 'STEP54R_OK: restored % trip(s), removed % newly created trip(s).', v_restored, v_deleted;
end
$$;

commit;
