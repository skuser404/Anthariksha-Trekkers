-- ============================================================================
-- CLASSIFICATION : DATA RECONCILIATION — changes two staging prices (BEGIN..COMMIT)
-- SCRIPT         : 64_STAGING_PRICE_RECONCILIATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- NEVER RUN ON   : Production (production already shows the documented prices).
-- RUN ONLY AFTER : written owner approval. This step is OPTIONAL.
-- DEPENDS ON     : Step 43 (trek_pricing, trek_pricing_history), 15–17 (_audit).
-- RE-RUNNABLE    : yes (a second run changes nothing). Rollback: 64R (exact restore from snapshot).
--
-- WHY: staging shows Kudremukh ₹2,000 and Coorg ₹7,997 per person. No file in the repository,
--      no seed and no production record contains those values; the repository seeds, the pricing
--      rules and production all show ₹4,499 and ₹6,999, which the owner confirmed as the documented
--      commercial values (2026-12-15). Read-only check that can explain the staging values first:
--        select * from public.audit_log where entity_id in ('kudremukh', 'coorg') order by created_at;
--      If that shows an authorised staging price change, DO NOT run this step.
--
-- WHAT IT DOES (per trip, only when the CURRENT staging value is exactly the unexplained one):
--   kudremukh  price 2000 → 4499      coorg  price 7997 → 6999
--   * snapshots the trip row and its pricing tiers first (catalogue_change_snapshots, change set
--     '64-price-reconciliation');
--   * updates treks.price and any trek_pricing tier that still carries the old amount;
--   * appends a trek_pricing_history row and an audit entry.
--   Anything else (already 4,499 / 6,999, an offer price, or a different value) is LEFT UNCHANGED and
--   reported, because it may be a deliberate change. Availability, booking status, dates, offers and
--   every other field are not touched. The Gokarna ₹7,000 / ₹5,499 coupon outcome is not touched.
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.trek_pricing_history') is null or to_regclass('public.trek_pricing') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 64): needs step 43 and the IAM audit helper.';
  end if;
end
$$;

create table if not exists public.catalogue_change_snapshots (
  id bigint generated always as identity primary key,
  change_set text not null,
  table_name text not null,
  row_id text not null,
  before_row jsonb,
  after_row jsonb,
  created_at timestamptz not null default now()
);
alter table public.catalogue_change_snapshots add column if not exists after_row jsonb;
alter table public.catalogue_change_snapshots enable row level security;
revoke all on table public.catalogue_change_snapshots from public, anon, authenticated;

create temporary table _s64_plan (trek_id text primary key, old_price integer not null, new_price integer not null) on commit drop;
insert into _s64_plan values ('kudremukh', 2000, 4499), ('coorg', 7997, 6999);

do $$
declare
  p record;
  t record;
  v_tiers integer;
  v_changed integer := 0;
begin
  for p in select * from _s64_plan order by trek_id loop
    select id, price, offer_price into t from public.treks where id = p.trek_id for update;
    if not found then
      raise notice 'STEP64_SKIP % : trip not found.', p.trek_id;
      continue;
    end if;
    if t.price = p.new_price then
      raise notice 'STEP64_SKIP % : already ₹% — nothing to do.', p.trek_id, p.new_price;
      continue;
    end if;
    if t.price is distinct from p.old_price or t.offer_price is not null then
      raise notice 'STEP64_SKIP % : current price is ₹% (offer %), not the unexplained ₹%. Left unchanged for owner review.',
        p.trek_id, t.price, coalesce(t.offer_price::text, 'none'), p.old_price;
      continue;
    end if;

    insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
    select '64-price-reconciliation', 'treks', x.id, to_jsonb(x) from public.treks x where x.id = p.trek_id;
    insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
    select '64-price-reconciliation', 'trek_pricing', tp.id::text, to_jsonb(tp)
      from public.trek_pricing tp
     where tp.trek_id = p.trek_id and (tp.original_price_paise = p.old_price * 100 or tp.selling_price_paise = p.old_price * 100);

    update public.treks set price = p.new_price, updated_at = now() where id = p.trek_id;
    update public.trek_pricing
       set original_price_paise = case when original_price_paise = p.old_price * 100 then p.new_price * 100 else original_price_paise end,
           selling_price_paise = case when selling_price_paise = p.old_price * 100 then p.new_price * 100 else selling_price_paise end,
           updated_at = now()
     where trek_id = p.trek_id and (original_price_paise = p.old_price * 100 or selling_price_paise = p.old_price * 100);
    get diagnostics v_tiers = row_count;

    insert into public.trek_pricing_history (trek_id, availability_status, currency, price_unit, starting_price_paise, notes, changed_by_email)
    select x.id, coalesce(x.availability_status, 'available'), coalesce(x.currency, 'INR'), coalesce(x.price_unit, 'per_person'),
           p.new_price * 100, 'Step 64: staging reconciled from ₹' || p.old_price || ' to the documented price ₹' || p.new_price || ' (owner-approved).',
           'migration:step64'
      from public.treks x where x.id = p.trek_id;

    perform public._audit('pricing.reconcile', 'treks', p.trek_id, 'success',
      jsonb_build_object('from_rupees', p.old_price, 'to_rupees', p.new_price, 'tiers_updated', v_tiers, 'step', '64'));
    raise notice 'STEP64_CHANGED % : ₹% → ₹% (% pricing tier(s) updated).', p.trek_id, p.old_price, p.new_price, v_tiers;
    v_changed := v_changed + 1;
  end loop;
  raise notice 'STEP64_DONE: % trip(s) changed. Rollback: 64R.', v_changed;
end
$$;

-- Post-check: nothing else changed price.
do $$
begin
  if exists (select 1 from public.catalogue_change_snapshots s
              where s.change_set = '64-price-reconciliation' and s.table_name = 'treks'
                and s.row_id not in ('kudremukh', 'coorg')) then
    raise exception 'ABORTED (step 64): a trip other than Kudremukh or Coorg was snapshotted.';
  end if;
end
$$;

commit;
