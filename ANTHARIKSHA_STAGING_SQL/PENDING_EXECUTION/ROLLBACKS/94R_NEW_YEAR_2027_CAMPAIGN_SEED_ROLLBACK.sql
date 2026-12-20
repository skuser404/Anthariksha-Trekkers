-- =============================================================================
-- STEP 94R — Roll back step 94 (New Year 2027 campaign seed) (STAGING ONLY, DATA)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Kind:        data-preserving rollback.
--
--   * No booking request or booking uses the campaign: the campaign, its trips, packages and
--     review items are deleted.
--   * Otherwise nothing is deleted: the campaign is switched off (draft), every package is
--     closed and hidden, and both trips go back to draft — so nothing can be booked or seen,
--     and the existing requests and bookings keep their package and price. A notice says so.
--   * The normal Kudremukh and Kyatanamakki trips and ATNEWYEAR2027 are never touched.
-- =============================================================================

begin;

do $$
declare
  v_campaign uuid;
  v_used boolean;
begin
  select id into v_campaign from public.seasonal_campaigns where slug = 'new-year-2027';
  if v_campaign is null then
    raise exception 'STEP94R REFUSED: the New Year 2027 campaign (step 94) is not installed.';
  end if;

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
    raise notice 'STEP94R: requests, bookings, departures or batches use the campaign; it is switched off and hidden, nothing is deleted.';
  else
    delete from public.campaign_review_items where campaign_id = v_campaign;
    delete from public.campaign_trek_packages where campaign_id = v_campaign;
    delete from public.campaign_treks where campaign_id = v_campaign;
    delete from public.seasonal_campaigns where id = v_campaign;
    delete from public.treks where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027');
    raise notice 'STEP94R: campaign, trips, packages and review items deleted.';
  end if;
end $$;

do $$
begin
  if exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027' and (status <> 'draft' or is_enabled))
     or exists (select 1 from public.campaign_trek_packages k join public.seasonal_campaigns c on c.id = k.campaign_id
                 where c.slug = 'new-year-2027' and (k.booking_open or k.is_enabled)) then
    raise exception 'STEP94R ABORTED: the campaign is still visible or bookable.';
  end if;
  raise notice 'STEP94R_OK: New Year 2027 campaign removed or switched off.';
end $$;

commit;
