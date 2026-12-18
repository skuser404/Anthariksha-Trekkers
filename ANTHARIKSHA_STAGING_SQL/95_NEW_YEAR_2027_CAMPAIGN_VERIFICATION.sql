-- =============================================================================
-- STEP 95 — Verify step 94 (New Year 2027 campaign) and show what is left to configure
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). READ-ONLY. Changes nothing.
-- PASS / FAIL rows are safety checks. INFO rows are the configuration checklist: run this
-- again after configuring the campaign in admin, before switching it on.
-- =============================================================================

with c as (select * from public.seasonal_campaigns where slug = 'new-year-2027'),
k as (select k.* from public.campaign_trek_packages k join c on c.id = k.campaign_id),
r as (select r.* from public.campaign_review_items r join c on c.id = r.campaign_id),
checks as (
  select 'NY-01' id, 'Campaign exists and uses ATNEWYEAR2027' item,
    case when (select count(*) from c) = 1
          and (select coupon_id from c) = (select id from public.coupons where code = 'ATNEWYEAR2027')
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'NY-02', 'ATNEWYEAR2027 still applies only to Gokarna on normal pricing (campaign trips use packages)',
    case when (select eligible_destinations from public.coupons where code = 'ATNEWYEAR2027') = array['gokarna-beachside-new-year-2027']
         then 'PASS' else 'FAIL' end,
    (select coalesce(array_to_string(eligible_destinations, ', '), '(all trips)') from public.coupons where code = 'ATNEWYEAR2027')
  union all
  select 'NY-03', 'Kudremukh campaign itinerary is exactly the normal Kudremukh itinerary',
    case when (select itinerary::text from public.treks where id = 'kudremukh-new-year-2027')
              = (select itinerary::text from public.treks where id = 'kudremukh')
          and exists (select 1 from public.campaign_treks ct join c on c.id = ct.campaign_id
                       where ct.trek_id = 'kudremukh-new-year-2027' and ct.base_trek_id = 'kudremukh')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-04', 'Unverified stops (hanging bridge, Samse Tea Estate, Belur Temple) are not on the Kyatanamakki trip unless verified',
    case when not exists (select 1 from public.treks t where t.id = 'kyatanamakki-new-year-2027'
                            and concat_ws(' ', t.highlights::text, t.itinerary::text, t.inclusions::text, t.important_info::text,
                                          t.short_description) ~* '(hanging bridge|samse|belur)')
          or not exists (select 1 from r where r.trek_id = 'kyatanamakki-new-year-2027' and r.status = 'pending'
                           and r.item ~* '(hanging bridge|samse|belur)')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-05', 'No package is open for booking while review items of its trip are pending',
    case when not exists (select 1 from k where k.booking_open
                            and exists (select 1 from r where r.trek_id = k.trek_id and r.status = 'pending'))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-06', 'Every open package has an original price; campaign prices are below the original',
    case when not exists (select 1 from k where k.booking_open and k.list_price_inr is null)
          and not exists (select 1 from k where k.campaign_price_inr >= k.list_price_inr)
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-07', 'Normal Kudremukh trip is still published and has no packages',
    case when exists (select 1 from public.treks where id = 'kudremukh')
          and not exists (select 1 from public.campaign_trek_packages where trek_id = 'kudremukh')
         then 'PASS' else 'FAIL' end,
    (select format('normal kudremukh: %s, price %s', publication_status, price) from public.treks where id = 'kudremukh')
  union all
  select 'NY-08', 'Gokarna campaign unchanged in shape (no packages on Gokarna)',
    case when not exists (select 1 from public.campaign_trek_packages where trek_id = 'gokarna-beachside-new-year-2027')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'IN-01', 'Campaign status (INFO)', 'INFO',
    (select format('status %s, switched %s, starts %s, ends %s, homepage %s', status,
                   case when is_enabled then 'on' else 'off' end, coalesce(starts_at::text, '-'), coalesce(ends_at::text, '-'),
                   featured_on_homepage) from c)
  union all
  select 'IN-02', 'Trips (INFO)', 'INFO',
    (select string_agg(format('%s: %s, lifecycle %s', t.id, t.publication_status, public.trek_lifecycle(t)), '; ' order by t.id)
       from public.treks t where t.id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027'))
  union all
  select 'IN-03', 'Packages (INFO): original / campaign price, coupon, seats, shown, open', 'INFO',
    (select string_agg(format('%s/%s: %s / %s, coupon %s%s, seats %s, %s, %s', k.trek_id, k.package_key,
                              coalesce(k.list_price_inr::text, 'NO PRICE'), coalesce(k.campaign_price_inr::text, '-'),
                              case when k.coupon_eligible then 'yes' else 'no' end,
                              case when k.campaign_price_requires_coupon then ' (needed)' else ' (not needed)' end,
                              coalesce(k.seat_limit::text, 'no limit'),
                              case when k.is_enabled then 'shown' else 'hidden' end,
                              case when k.booking_open then 'OPEN' else 'closed' end), '; ' order by k.trek_id, k.display_order)
       from k)
  union all
  select 'IN-04', 'Review items still pending (INFO)', 'INFO',
    (select format('%s pending: %s', count(*), coalesce(string_agg(r.trek_id || ' — ' || r.item, ' | ' order by r.trek_id, r.item), '-'))
       from r where r.status = 'pending')
  union all
  select 'IN-05', 'Departures listed for the campaign trips (INFO)', 'INFO',
    (select coalesce(string_agg(format('%s %s (%s, listed %s, capacity %s)', d.trek_id, d.departure_date, d.status,
                                       d.listed_publicly, coalesce(d.capacity::text, '-')), '; ' order by d.departure_date), 'none yet')
       from public.trek_departures d where d.trek_id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027'))
  union all
  select 'IN-06', 'ATNEWYEAR2027 limits (INFO)', 'INFO',
    (select format('active %s, starts %s, expires %s, usage %s/%s, per customer %s', is_active, coalesce(starts_at::text, '-'),
                   coalesce(expires_at::text, '-'), usage_count, coalesce(usage_limit::text, 'no limit'),
                   coalesce(per_user_limit::text, 'no limit')) from public.coupons where code = 'ATNEWYEAR2027')
  union all
  select 'IN-07', 'Normal Kyatanamakki trip (INFO: the campaign trip is separate; it says about 14 km)', 'INFO',
    (select coalesce((select format('kyatanamakki: %s, %s, distance %s', publication_status, coalesce(duration, '-'), coalesce(distance::text, '-'))
                        from public.treks where id = 'kyatanamakki'), 'not in the database'))
)
select id, item, status, detail from checks order by id;
