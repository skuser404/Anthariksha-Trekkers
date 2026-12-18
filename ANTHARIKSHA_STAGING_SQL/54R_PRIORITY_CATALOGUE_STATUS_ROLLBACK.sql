-- ============================================================================
-- CLASSIFICATION : ROLLBACK — restores the trip rows changed by step 54 (BEGIN..COMMIT)
-- SCRIPT         : 54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql
-- TARGET         : Staging (<staging-ref>)
-- WHAT IT DOES   : Puts every row step 54 changed back to its value before the FIRST run of
--                  step 54: status, visibility, booking switches, district and updated_at on
--                  trips; availability and updated_at on price tiers. Prices were never changed.
--                  The trip step 54 created (Merthi Gudda) is removed ONLY when it is exactly as
--                  step 54 created it AND no other table refers to it; otherwise it is hidden as
--                  a draft and the reason is printed, so no later work is lost.
--                  The snapshot table is kept as change history.
-- RUN ORDER      : Only to undo step 54. Run 53 afterwards.
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.catalogue_change_snapshots') is null then
    raise exception 'ABORTED (54R): no snapshots found — step 54 was never run.';
  end if;
end
$$;

create temporary table _s54_first on commit drop as
select distinct on (table_name, row_id) table_name, row_id, before_row, after_row
  from public.catalogue_change_snapshots
 where change_set = '54-priority-catalogue'
 order by table_name, row_id, id;

-- Trips that existed before step 54: restore every column step 54 can change.
update public.treks t
   set publication_status  = f.before_row ->> 'publication_status',
       is_active           = (f.before_row ->> 'is_active')::boolean,
       is_open             = (f.before_row ->> 'is_open')::boolean,
       bookable            = (f.before_row ->> 'bookable')::boolean,
       availability_status = f.before_row ->> 'availability_status',
       district            = f.before_row ->> 'district',
       updated_at          = (f.before_row ->> 'updated_at')::timestamptz
  from _s54_first f
 where f.table_name = 'treks' and f.before_row is not null and t.id = f.row_id;

-- Price tiers: restore availability and updated_at.
update public.trek_pricing tp
   set availability_status = f.before_row ->> 'availability_status',
       updated_at          = (f.before_row ->> 'updated_at')::timestamptz
  from _s54_first f
 where f.table_name = 'trek_pricing' and f.before_row is not null and tp.id::text = f.row_id;

-- Trips created by step 54.
do $$
declare
  r record;
  c record;
  v_n bigint;
  v_refs text;
  v_row jsonb;
begin
  for r in select row_id, after_row from _s54_first
            where table_name = 'treks' and before_row is null
  loop
    select to_jsonb(t) into v_row from public.treks t where t.id = r.row_id;
    if v_row is null then
      continue;                                   -- already gone
    end if;

    -- Anything in another table that points at this trip (foreign keys to treks, or any
    -- column named trek_id) means it is in use: keep it.
    v_refs := null;
    for c in
      select n.nspname as sch, cl.relname as tbl, a.attname as col
        from pg_constraint k
        join pg_class cl on cl.oid = k.conrelid
        join pg_namespace n on n.oid = cl.relnamespace
        join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
       where k.contype = 'f' and k.confrelid = 'public.treks'::regclass and cardinality(k.conkey) = 1
      union
      select col.table_schema, col.table_name, col.column_name
        from information_schema.columns col
        join information_schema.tables tb
          on tb.table_schema = col.table_schema and tb.table_name = col.table_name and tb.table_type = 'BASE TABLE'
       where col.table_schema = 'public' and col.column_name = 'trek_id'
         and col.table_name <> 'catalogue_change_snapshots'
    loop
      execute format('select count(*) from %I.%I where %I::text = $1', c.sch, c.tbl, c.col) into v_n using r.row_id;
      if v_n > 0 then
        v_refs := concat_ws(', ', v_refs, c.tbl || '.' || c.col || '=' || v_n);
      end if;
    end loop;

    if v_refs is null and (v_row - 'updated_at') = (r.after_row - 'updated_at') then
      delete from public.treks where id = r.row_id;
      raise notice '54R: removed % (created by step 54, unchanged and unused).', r.row_id;
    else
      update public.treks set publication_status = 'draft', is_open = false, bookable = false
       where id = r.row_id;
      raise notice '54R: kept % hidden as draft — %.', r.row_id,
        coalesce('referenced by ' || v_refs, 'edited after step 54');
    end if;
  end loop;
  raise notice '54R_OK: rows restored from the step-54 snapshots. Run 53 to verify.';
end
$$;

commit;
