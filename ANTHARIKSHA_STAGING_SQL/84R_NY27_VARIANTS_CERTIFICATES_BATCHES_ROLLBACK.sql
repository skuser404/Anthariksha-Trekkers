-- ============================================================================
-- CLASSIFICATION : DATA-PRESERVING ROLLBACK FOR STEP 84 (STAGING ONLY)
-- SCRIPT         : 84R_NY27_VARIANTS_CERTIFICATES_BATCHES_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NOTE           : Never drops tables or deletes historical bookings/certificates.
--                  Removes Step 84 RPCs, restores list_visible_group_pictures (Step 13),
--                  restores ATNEWYEAR2027 destinations if untouched elsewhere, and pauses NY27 campaign.
-- ============================================================================

begin;

drop function if exists public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text);
drop function if exists public.preview_booking_pricing_variant(text, integer, text, text, text, date);
drop function if exists public.admin_issue_trek_certificate(uuid, text, text);
drop function if exists public.admin_revoke_trek_certificate(uuid, text);
drop function if exists public.verify_trek_certificate(text);
drop function if exists public.admin_create_trek_batch(text, text, date, date);

create or replace function public.list_visible_group_pictures(p_trek_id text default null, p_limit integer default 48, p_offset integer default 0)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(r order by r.trek_date desc nulls last, r.display_order, r.created_at desc), '[]'::jsonb)
  from (
    select g.id, g.trek_id, g.trek_date, g.storage_path, g.caption, g.description,
           g.width, g.height, g.display_order, g.created_at,
           (g.publication_status = 'published') as is_public
    from public.trek_group_pictures g
    where (p_trek_id is null or g.trek_id = p_trek_id)
      and public.can_view_group_picture(g.storage_path)
      and (
        g.publication_status = 'published'
        or not public.has_admin_role(array['super_admin', 'content_admin'])
      )
    order by g.trek_date desc nulls last, g.display_order, g.created_at desc
    limit least(greatest(coalesce(p_limit, 48), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

update public.seasonal_campaigns
   set is_enabled = false, status = 'draft'
 where slug = 'new-year-2027';

update public.coupons
   set eligible_destinations = array['gokarna-beachside-new-year-2027'],
       updated_at = now()
 where code = 'ATNEWYEAR2027'
   and eligible_destinations = array[
     'gokarna-beachside-new-year-2027',
     'kudremukh-new-year-2027',
     'kyatanamakki-new-year-2027'
   ];

commit;
