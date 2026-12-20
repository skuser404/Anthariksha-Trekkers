-- =============================================================================
-- REMEDIATION 06R — ROLLBACK FOR 06_NEW_YEAR_CAMPAIGN_FIX.sql (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- SAFETY  : Preserves bookings/enquiries/departures/batches if present (closes & hides);
--           otherwise cleanly removes the NY27 seed and restores kudremukh.itinerary
--           only if it was backfilled from empty by 06_NEW_YEAR_CAMPAIGN_FIX.sql.
-- =============================================================================

begin;

do $$
declare
  v_campaign uuid;
  v_used boolean;
  r_snap record;
begin
  select id into v_campaign from public.seasonal_campaigns where slug = 'new-year-2027';

  if v_campaign is not null then
    v_used := exists (select 1 from public.booking_enquiries e
                       where e.trek_id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027')
                          or e.package_id in (select id from public.campaign_trek_packages where campaign_id = v_campaign))
           or exists (select 1 from public.bookings b
                       where b.trek_id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027')
                          or b.package_id in (select id from public.campaign_trek_packages where campaign_id = v_campaign))
           or exists (select 1 from public.trek_departures d where d.trek_id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027'))
           or exists (select 1 from public.batches b where b.trek_id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027'));

    if v_used then
      update public.seasonal_campaigns set status = 'draft', is_enabled = false where id = v_campaign;
      update public.campaign_trek_packages set booking_open = false, is_enabled = false where campaign_id = v_campaign;
      update public.treks set publication_status = 'draft'
       where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027');
      raise notice 'STEP94R: bookings/departures use NY27 — switched off and hidden without deletion.';
    else
      delete from public.campaign_review_items where campaign_id = v_campaign;
      delete from public.campaign_trek_packages where campaign_id = v_campaign;
      delete from public.campaign_treks where campaign_id = v_campaign;
      delete from public.seasonal_campaigns where id = v_campaign;
      delete from public.treks where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027');
      raise notice 'STEP94R: NY27 campaign, trips, packages and review items removed.';
    end if;
  end if;

  if to_regclass('public.catalogue_change_snapshots') is not null then
    select before_row, after_row into r_snap
      from public.catalogue_change_snapshots
     where change_set = '94-kudremukh-itinerary-backfill' and table_name = 'treks' and row_id = 'kudremukh'
     order by id limit 1;

    if found and r_snap.before_row is not null then
      update public.treks
         set itinerary = r_snap.before_row -> 'itinerary',
             updated_at = (r_snap.before_row ->> 'updated_at')::timestamptz
       where id = 'kudremukh'
         and to_jsonb(treks) = r_snap.after_row;
      if found then
        raise notice 'STEP94R: restored prior empty kudremukh.itinerary from snapshot.';
      end if;
    end if;
  end if;
end
$$;

commit;
