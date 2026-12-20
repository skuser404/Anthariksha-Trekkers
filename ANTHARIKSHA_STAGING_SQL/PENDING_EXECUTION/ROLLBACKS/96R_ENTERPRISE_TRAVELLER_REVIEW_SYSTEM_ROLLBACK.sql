-- =============================================================================
-- STEP 96R — Complete Transactional Rollback (STAGING ONLY)
-- =============================================================================
-- Restores step-12/17/45 review RPCs, triggers, and anon column grants verbatim
-- while keeping existing review rows in public.testimonials intact.
-- =============================================================================

begin;

drop policy if exists review_photos_authorized_read on storage.objects;
drop policy if exists review_photos_author_upload on storage.objects;

drop function if exists public.can_view_review_photo(text);
drop function if exists public.resolve_review_qr_token(text);
drop function if exists public.admin_upsert_trek_leader(uuid, text, boolean, integer);
drop function if exists public.admin_issue_review_qr_token(uuid, text, text, text, boolean, integer);
drop function if exists public.admin_issue_review_qr_token(uuid, text, text, text, boolean);
drop function if exists public.admin_revoke_review_qr_token(uuid, text);
drop function if exists public.admin_moderate_review_photos(uuid, text, text);
drop function if exists public.admin_get_review_overview();
drop function if exists public.admin_export_certificate_reviews(text);
drop function if exists public.submit_detailed_trek_review(jsonb);
drop function if exists public._submit_review_core(
  uuid, integer, text, boolean, boolean, text, text, text, uuid,
  boolean, integer, jsonb, text,
  boolean, integer, jsonb, text,
  boolean, integer, jsonb, text,
  integer, jsonb, text,
  boolean, integer, jsonb, text,
  text, text, text, jsonb, boolean
);

drop table if exists public.review_account_cooldowns cascade;
drop table if exists public.review_qr_tokens cascade;
drop table if exists public.trek_leaders cascade;

-- Restore step-12 fn_testimonials_guard
create or replace function public.fn_testimonials_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  new.updated_at := now();

  if tg_op = 'UPDATE' and new.source = 'customer' and v_uid is not null and v_uid is distinct from old.user_id then
    if new.rating is distinct from old.rating
       or new.body is distinct from old.body
       or new.user_id is distinct from old.user_id
       or new.booking_id is distinct from old.booking_id
       or new.trek_id is distinct from old.trek_id
       or new.reviewer_name is distinct from old.reviewer_name then
      raise exception 'Customer review content can only be changed by its author.' using errcode = '42501';
    end if;
    if new.permission_granted and not old.permission_granted then
      raise exception 'Only the reviewer can grant publication permission for a customer review.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' and new.source = 'customer' and v_uid is not null and v_uid is distinct from new.user_id then
    raise exception 'Customer reviews can only be created by the reviewer.' using errcode = '42501';
  end if;

  if new.source <> 'customer' and new.permission_granted
     and (tg_op = 'INSERT' or not old.permission_granted)
     and coalesce(new.permission_source, '') <> 'offline_recorded' then
    raise exception 'Publication permission for editorial testimonials must be recorded as offline_recorded with a reason.' using errcode = '22023';
  end if;

  if new.permission_granted and (tg_op = 'INSERT' or not old.permission_granted) then
    new.permission_granted_at := now();
    new.permission_revoked_at := null;
  elsif not new.permission_granted and tg_op = 'UPDATE' and old.permission_granted then
    new.permission_revoked_at := now();
  end if;

  if new.moderation_status <> 'approved' or not new.permission_granted then
    new.is_published := false;
  end if;

  return new;
end;
$$;

-- Restore step-12 customer eligibility and 5-arg submit_trek_review
create or replace function public.get_my_review_eligibility()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'booking_id', b.id,
           'booking_ref', b.booking_ref,
           'trek_id', b.trek_id,
           'trek_date', b.trek_date,
           'review_id', t.id,
           'review_status', t.moderation_status,
           'is_published', t.is_published,
           'permission_granted', t.permission_granted
         ) order by b.trek_date desc), '[]'::jsonb)
  from public.bookings b
  left join public.testimonials t on t.booking_id = b.id
  where auth.uid() is not null
    and b.user_id = auth.uid()
    and b.status = 'confirmed'
    and b.trek_date is not null
    and b.trek_date < current_date;
$$;

create or replace function public.submit_trek_review(
  p_booking_id uuid,
  p_rating integer,
  p_body text,
  p_permission_granted boolean default false,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_booking record;
  v_body text := btrim(coalesce(p_body, ''));
  v_name text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in to write a review.' using errcode = '42501';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5 stars.' using errcode = '22023';
  end if;
  if char_length(v_body) < 10 or char_length(v_body) > 600 then
    raise exception 'Review text must be between 10 and 600 characters.' using errcode = '22023';
  end if;

  select b.id, b.user_id, b.trek_id, b.trek_date, b.status
    into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found or v_booking.user_id is distinct from v_uid then
    raise exception 'Booking not found for this account.' using errcode = '42501';
  end if;
  if v_booking.status <> 'confirmed' or v_booking.trek_date is null or v_booking.trek_date >= current_date then
    raise exception 'Reviews open after your confirmed trek date has passed.' using errcode = '22023';
  end if;
  if exists (select 1 from public.testimonials t where t.booking_id = p_booking_id) then
    raise exception 'You have already reviewed this booking. Edit your existing review instead.' using errcode = '23505';
  end if;

  v_name := nullif(btrim(coalesce(p_display_name, '')), '');
  if v_name is null then
    select nullif(btrim(p.full_name), '') into v_name from public.profiles p where p.id = v_uid;
  end if;
  v_name := left(coalesce(v_name, 'Verified trekker'), 60);
  if char_length(v_name) < 2 then
    v_name := 'Verified trekker';
  end if;

  insert into public.testimonials (
    reviewer_name, trek_id, rating, body, review_date,
    is_published, moderation_status, source, is_verified,
    user_id, booking_id, submitted_at,
    permission_granted, permission_source
  ) values (
    v_name, v_booking.trek_id, p_rating, v_body, current_date,
    false, 'pending', 'customer', true,
    v_uid, p_booking_id, now(),
    coalesce(p_permission_granted, false),
    case when coalesce(p_permission_granted, false) then 'customer' end
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'review_id', v_id, 'moderation_status', 'pending');
exception
  when unique_violation then
    raise exception 'You have already reviewed this booking.' using errcode = '23505';
end;
$$;

-- Restore step-17 admin_delete_trek_review
create or replace function public.admin_delete_trek_review(p_review_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_count integer;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required to delete reviews.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to delete reviews.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception 'A deletion reason of 5–500 characters is required.' using errcode = '22023';
  end if;
  perform set_config('anth.audit_reason', v_reason, true);
  delete from public.testimonials where id = p_review_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true, 'deleted', true);
end;
$$;

-- Restore step-45 get_public_trek_reviews
create or replace function public.get_public_trek_reviews(p_trek_id text default null, p_limit integer default 24, p_offset integer default 0)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(r order by r.featured desc, r.display_order, r.review_date desc nulls last, r.created_at desc), '[]'::jsonb)
  from (
    select t.id, t.reviewer_name, t.trek_id, t.rating, t.body, t.review_date, t.category,
           (t.source = 'customer' and coalesce(t.is_verified, false)) as is_verified,
           coalesce(t.is_featured, false) as featured, t.display_order, t.created_at
    from public.testimonials t
    where t.is_published = true
      and t.moderation_status = 'approved'
      and t.permission_granted = true
      and (p_trek_id is null or t.trek_id = p_trek_id)
    order by coalesce(t.is_featured, false) desc, t.display_order, t.review_date desc nulls last, t.created_at desc
    limit least(greatest(coalesce(p_limit, 24), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

-- Restore original step-12 execute grants and anon SELECT column set
revoke all on function public.get_my_review_eligibility() from public, anon;
grant execute on function public.get_my_review_eligibility() to authenticated;
revoke all on function public.submit_trek_review(uuid, integer, text, boolean, text) from public, anon;
grant execute on function public.submit_trek_review(uuid, integer, text, boolean, text) to authenticated;
revoke all on function public.admin_delete_trek_review(uuid, text) from public, anon;
grant execute on function public.admin_delete_trek_review(uuid, text) to authenticated;
revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;

drop policy if exists testimonials_public_read on public.testimonials;
create policy testimonials_public_read on public.testimonials
  for select
  using (is_published = true and moderation_status = 'approved' and permission_granted = true);

revoke select on table public.testimonials from anon;
grant select (
  id, reviewer_name, trek_id, rating, body, review_date, display_order, created_at,
  avatar_url, category, source, is_verified, is_featured, is_published,
  moderation_status, permission_granted
) on table public.testimonials to anon;

commit;
