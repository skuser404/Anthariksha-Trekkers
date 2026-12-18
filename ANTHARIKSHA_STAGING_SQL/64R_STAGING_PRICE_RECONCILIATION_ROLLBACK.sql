-- ============================================================================
-- CLASSIFICATION : ROLLBACK — reverses step 64 exactly (BEGIN..COMMIT)
-- SCRIPT         : 64R_STAGING_PRICE_RECONCILIATION_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- Restores treks.price / updated_at and the pricing tier amounts / updated_at from the FIRST snapshot
-- step 64 took of each row. Price history and the audit log are append-only: a new history row and a
-- new audit entry record the rollback; nothing is deleted.
-- ============================================================================

begin;

do $$
declare
  r record;
  n integer := 0;
begin
  if to_regclass('public.catalogue_change_snapshots') is null then
    raise notice 'STEP64R: no snapshots table — step 64 never ran. Nothing to do.';
    return;
  end if;
  for r in
    select distinct on (table_name, row_id) table_name, row_id, before_row
      from public.catalogue_change_snapshots
     where change_set = '64-price-reconciliation' and before_row is not null
     order by table_name, row_id, id
  loop
    if r.table_name = 'treks' then
      update public.treks
         set price = (r.before_row ->> 'price')::integer, updated_at = (r.before_row ->> 'updated_at')::timestamptz
       where id = r.row_id;
      insert into public.trek_pricing_history (trek_id, availability_status, currency, price_unit, starting_price_paise, notes, changed_by_email)
      select x.id, coalesce(x.availability_status, 'available'), coalesce(x.currency, 'INR'), coalesce(x.price_unit, 'per_person'),
             (r.before_row ->> 'price')::integer * 100, 'Step 64R: staging price restored to the pre-step-64 value.', 'migration:step64R'
        from public.treks x where x.id = r.row_id;
      perform public._audit('pricing.reconcile_rollback', 'treks', r.row_id, 'success',
        jsonb_build_object('restored_rupees', (r.before_row ->> 'price')::integer, 'step', '64R'));
      n := n + 1;
    elsif r.table_name = 'trek_pricing' then
      update public.trek_pricing
         set original_price_paise = (r.before_row ->> 'original_price_paise')::integer,
             selling_price_paise = (r.before_row ->> 'selling_price_paise')::integer,
             updated_at = (r.before_row ->> 'updated_at')::timestamptz
       where id::text = r.row_id;
    end if;
  end loop;
  raise notice 'STEP64R_OK: % trip price(s) restored.', n;
end
$$;

commit;
