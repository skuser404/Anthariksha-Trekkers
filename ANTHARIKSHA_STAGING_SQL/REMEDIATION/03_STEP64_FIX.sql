-- =============================================================================
-- REMEDIATION 03 — STEP 64 FIX (ZERO TEMP TABLES, OPTIONAL DATA RECONCILIATION)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET       : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- RUN ONLY IF  : audit_log shows NO deliberate staging price override for kudremukh/coorg.
-- FIXES        : relation "_s64_plan" does not exist (from 64_STAGING_PRICE_RECONCILIATION.sql)
-- CAUSE FIXED  : Eliminated CREATE TEMPORARY TABLE _s64_plan ... ON COMMIT DROP.
--                Uses inline VALUES inside one atomic PL/pgSQL DO $$ block.
-- =============================================================================

begin;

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

do $$
declare
  p record;
  t record;
  v_tiers integer;
  v_changed integer := 0;
begin
  if to_regclass('public.trek_pricing_history') is null
     or to_regclass('public.trek_pricing') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 64 fix): requires step 43 and IAM _audit helper.';
  end if;
  if to_regclass('public.seasonal_campaigns') is null or to_regclass('public.coupons') is null then
    raise exception 'ABORTED (step 64 fix): requires step 50 (campaigns & coupons).';
  end if;
  if to_regprocedure('public.admin_dashboard_summary(date, date)') is null
     or to_regprocedure('public.admin_report(text, date, date)') is null then
    raise exception 'ABORTED (step 64 fix): requires step 62 (operations reporting).';
  end if;

  for p in
    select *
    from (values
      ('kudremukh', 2000, 4499),
      ('coorg',     7997, 6999)
    ) as plan(trek_id, old_price, new_price)
    order by trek_id
  loop
    select id, price, offer_price into t from public.treks where id = p.trek_id for update;
    if not found then
      raise notice 'STEP64_SKIP % : trip not found.', p.trek_id;
      continue;
    end if;
    if t.price = p.new_price then
      raise notice 'STEP64_SKIP % : already Rs % — nothing to do.', p.trek_id, p.new_price;
      continue;
    end if;
    if t.price is distinct from p.old_price or t.offer_price is not null then
      raise notice 'STEP64_SKIP % : current price is Rs % (offer %), not Rs %. Left unchanged for owner review.',
        p.trek_id, t.price, coalesce(t.offer_price::text, 'none'), p.old_price;
      continue;
    end if;

    insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
    select '64-price-reconciliation', 'treks', x.id, to_jsonb(x)
      from public.treks x where x.id = p.trek_id;

    insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
    select '64-price-reconciliation', 'trek_pricing', tp.id::text, to_jsonb(tp)
      from public.trek_pricing tp
     where tp.trek_id = p.trek_id
       and (tp.original_price_paise = p.old_price * 100 or tp.selling_price_paise = p.old_price * 100);

    update public.treks set price = p.new_price, updated_at = now() where id = p.trek_id;

    update public.trek_pricing
       set original_price_paise = case when original_price_paise = p.old_price * 100 then p.new_price * 100 else original_price_paise end,
           selling_price_paise  = case when selling_price_paise  = p.old_price * 100 then p.new_price * 100 else selling_price_paise  end,
           updated_at = now()
     where trek_id = p.trek_id
       and (original_price_paise = p.old_price * 100 or selling_price_paise = p.old_price * 100);
    get diagnostics v_tiers = row_count;

    insert into public.trek_pricing_history (trek_id, availability_status, currency, price_unit, starting_price_paise, notes, changed_by_email)
    select x.id, coalesce(x.availability_status, 'available'), coalesce(x.currency, 'INR'), coalesce(x.price_unit, 'per_person'),
           p.new_price * 100,
           'Step 64 fix: staging reconciled from Rs ' || p.old_price || ' to documented price Rs ' || p.new_price || ' (owner-approved).',
           'migration:step64'
      from public.treks x where x.id = p.trek_id;

    perform public._audit('pricing.reconcile', 'treks', p.trek_id, 'success',
      jsonb_build_object('from_rupees', p.old_price, 'to_rupees', p.new_price, 'tiers_updated', v_tiers, 'step', '64-fix'));

    raise notice 'STEP64_CHANGED % : Rs % -> Rs % (% pricing tier(s) updated).', p.trek_id, p.old_price, p.new_price, v_tiers;
    v_changed := v_changed + 1;
  end loop;

  if exists (select 1 from public.catalogue_change_snapshots s
              where s.change_set = '64-price-reconciliation' and s.table_name = 'treks'
                and s.row_id not in ('kudremukh', 'coorg')) then
    raise exception 'ABORTED (step 64 fix): unexpected trip snapshotted.';
  end if;

  raise notice 'STEP64_FIX_OK: % trip(s) reconciled. Rollback: 03R_STEP64_ROLLBACK.sql.', v_changed;
end
$$;

commit;
