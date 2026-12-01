-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 11 committed
-- PURPOSE        :
--   1. Public review visibility requires ALL of: is_published, moderation
--      'approved', and explicit permission_granted.
--   2. Booking-verified customer reviews (one per eligible booking) submitted
--      only through SECURITY DEFINER RPCs that check booking ownership,
--      status = 'confirmed' and a past trek_date on the server.
--   3. Separate, explicit publication permission that only the reviewer can
--      grant; reviewer or admin can revoke it.
--   4. Moderation RPC (approve / reject / request_changes / publish /
--      unpublish / revoke_permission / record_offline_permission) and an
--      audited admin delete; every decision is written to audit_log.
--   5. Dynamic trek ratings from approved, consented, published reviews only.
--   6. Anonymous readers get safe columns only (no user_id / booking_id /
--      moderation notes).
-- ELIGIBILITY    : The bookings table has statuses new/contacted/confirmed/
--                  cancelled (no 'completed'). A booking is review-eligible when
--                  status = 'confirmed' AND trek_date IS NOT NULL AND
--                  trek_date < current_date — the same rule My Bookings uses
--                  for "Completed Bookings".
-- DATA SAFETY    : No rows are deleted or rewritten. Existing testimonials keep
--                  their content; any that lack permission_granted = true are no
--                  longer public until permission is recorded and they are
--                  approved (this is the required consent behaviour). treks.rating
--                  is NOT modified.
-- ROLLBACK       : See the ROLLBACK block at the end of this file (manual).
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.admin_mfa_satisfied()') is null then
    raise exception 'ABORTED (step 12, zero changes): run 11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql first.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'testimonials' and column_name = 'permission_granted') then
    raise exception 'ABORTED (step 12, zero changes): testimonials.permission_granted missing (Stage 5).';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'bookings' and column_name = 'user_id') then
    raise exception 'ABORTED (step 12, zero changes): bookings.user_id missing (Stage 3).';
  end if;
end $$;

-- ── 1. COLUMNS ───────────────────────────────────────────────────────────────
alter table public.testimonials
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists booking_id uuid references public.bookings(id) on delete set null,
  add column if not exists submitted_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists moderation_reason text,
  add column if not exists moderated_by uuid references auth.users(id) on delete set null,
  add column if not exists moderated_at timestamptz,
  add column if not exists permission_granted_at timestamptz,
  add column if not exists permission_revoked_at timestamptz,
  add column if not exists permission_source text;

comment on column public.testimonials.user_id is 'Reviewer account for booking-verified customer reviews (source = customer). NULL for legacy/editorial testimonials.';
comment on column public.testimonials.permission_source is 'customer = granted by the reviewer in-app; offline_recorded = admin recorded written permission for a legacy testimonial.';

do $$
begin
  alter table public.testimonials drop constraint if exists testimonials_moderation_status_chk;
  alter table public.testimonials
    add constraint testimonials_moderation_status_chk
    check (moderation_status in ('pending', 'approved', 'rejected', 'changes_requested'));

  if not exists (select 1 from pg_constraint where conname = 'testimonials_permission_source_chk') then
    alter table public.testimonials
      add constraint testimonials_permission_source_chk
      check (permission_source is null or permission_source in ('customer', 'offline_recorded'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'testimonials_moderation_reason_len_chk') then
    alter table public.testimonials
      add constraint testimonials_moderation_reason_len_chk
      check (moderation_reason is null or char_length(moderation_reason) <= 500);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'testimonials_customer_link_chk') then
    alter table public.testimonials
      add constraint testimonials_customer_link_chk
      check (source <> 'customer' or user_id is not null);
  end if;
end $$;

create unique index if not exists testimonials_booking_uidx
  on public.testimonials (booking_id) where booking_id is not null;
create index if not exists testimonials_user_idx
  on public.testimonials (user_id, created_at desc) where user_id is not null;
create index if not exists testimonials_public_trek_idx
  on public.testimonials (trek_id)
  where is_published = true and moderation_status = 'approved' and permission_granted = true;

-- ── 2. GUARD TRIGGER (consent + integrity invariants on EVERY write path) ────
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
    -- Non-owners (admins) may not rewrite a customer's words or links.
    if new.rating is distinct from old.rating
       or new.body is distinct from old.body
       or new.user_id is distinct from old.user_id
       or new.booking_id is distinct from old.booking_id
       or new.trek_id is distinct from old.trek_id
       or new.reviewer_name is distinct from old.reviewer_name then
      raise exception 'Customer review content can only be changed by its author.' using errcode = '42501';
    end if;
    -- Only the reviewer can grant publication permission for their review.
    if new.permission_granted and not old.permission_granted then
      raise exception 'Only the reviewer can grant publication permission for a customer review.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' and new.source = 'customer' and v_uid is not null and v_uid is distinct from new.user_id then
    raise exception 'Customer reviews can only be created by the reviewer.' using errcode = '42501';
  end if;

  -- Non-customer (legacy/editorial) rows: permission must be explicitly recorded.
  if new.source <> 'customer' and new.permission_granted
     and (tg_op = 'INSERT' or not old.permission_granted)
     and coalesce(new.permission_source, '') <> 'offline_recorded' then
    raise exception 'Publication permission for editorial testimonials must be recorded as offline_recorded with a reason.' using errcode = '22023';
  end if;

  -- Permission timestamps.
  if new.permission_granted and (tg_op = 'INSERT' or not old.permission_granted) then
    new.permission_granted_at := now();
    new.permission_revoked_at := null;
  elsif not new.permission_granted and tg_op = 'UPDATE' and old.permission_granted then
    new.permission_revoked_at := now();
  end if;

  -- A review can never be published without approval AND permission.
  if new.moderation_status <> 'approved' or not new.permission_granted then
    new.is_published := false;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_testimonials_guard on public.testimonials;
create trigger trg_testimonials_guard
  before insert or update on public.testimonials
  for each row execute function public.fn_testimonials_guard();

-- ── 3. AUDIT TRIGGER (moderation, publication, permission, deletion) ────────
create or replace function public.fn_testimonials_audit()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_reason text := nullif(current_setting('anth.audit_reason', true), '');
  v_action text;
  v_row record;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_action := 'review_deleted';
  else
    v_row := new;
    if tg_op = 'INSERT' then
      v_action := 'review_created';
    elsif new.moderation_status is distinct from old.moderation_status
       or new.is_published is distinct from old.is_published
       or new.permission_granted is distinct from old.permission_granted
       or new.body is distinct from old.body
       or new.rating is distinct from old.rating then
      v_action := 'review_updated';
    else
      return new; -- cosmetic change (display_order, is_featured) — not audited
    end if;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    auth.uid(), v_action, 'testimonials', v_row.id::text,
    jsonb_build_object(
      'reviewer_user_id', v_row.user_id,
      'booking_id', v_row.booking_id,
      'trek_id', v_row.trek_id,
      'source', v_row.source,
      'old_moderation_status', case when tg_op = 'UPDATE' then old.moderation_status end,
      'new_moderation_status', case when tg_op <> 'DELETE' then new.moderation_status end,
      'is_published', case when tg_op <> 'DELETE' then new.is_published end,
      'permission_granted', case when tg_op <> 'DELETE' then new.permission_granted end,
      'reason', v_reason
    )
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.fn_testimonials_audit() from public, anon, authenticated;
revoke all on function public.fn_testimonials_guard() from public, anon, authenticated;

drop trigger if exists trg_testimonials_audit on public.testimonials;
create trigger trg_testimonials_audit
  after insert or update or delete on public.testimonials
  for each row execute function public.fn_testimonials_audit();

-- ── 4. POLICIES & COLUMN-SAFE PUBLIC READ ────────────────────────────────────
drop policy if exists testimonials_public_read on public.testimonials;
create policy testimonials_public_read on public.testimonials
  for select
  using (is_published = true and moderation_status = 'approved' and permission_granted = true);

drop policy if exists testimonials_self_read on public.testimonials;
create policy testimonials_self_read on public.testimonials
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Stage 6 keeps testimonials_admin_select (any admin) and testimonials_admin_write
-- (super_admin, content_admin). The guard trigger above constrains admin writes.

revoke select on table public.testimonials from anon;
grant select (
  id, reviewer_name, trek_id, rating, body, review_date, display_order, created_at,
  avatar_url, category, source, is_verified, is_featured, is_published,
  moderation_status, permission_granted
) on table public.testimonials to anon;

-- ── 5. CUSTOMER RPCs ─────────────────────────────────────────────────────────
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

create or replace function public.update_my_trek_review(p_review_id uuid, p_rating integer, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_uid is null then
    raise exception 'Sign in to edit your review.' using errcode = '42501';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5 stars.' using errcode = '22023';
  end if;
  if char_length(v_body) < 10 or char_length(v_body) > 600 then
    raise exception 'Review text must be between 10 and 600 characters.' using errcode = '22023';
  end if;

  select id, user_id, source, moderation_status into v_row
  from public.testimonials where id = p_review_id for update;
  if not found or v_row.user_id is distinct from v_uid or v_row.source <> 'customer' then
    raise exception 'Review not found for this account.' using errcode = '42501';
  end if;
  if v_row.moderation_status = 'rejected' then
    raise exception 'This review was rejected and can no longer be edited. Contact support if you believe this is a mistake.' using errcode = '22023';
  end if;

  -- Any edit returns the review to moderation and removes it from public view.
  update public.testimonials
  set rating = p_rating,
      body = v_body,
      moderation_status = 'pending',
      is_published = false,
      moderation_reason = null
  where id = p_review_id;

  return jsonb_build_object('ok', true, 'review_id', p_review_id, 'moderation_status', 'pending');
end;
$$;

create or replace function public.set_my_review_permission(p_review_id uuid, p_granted boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
begin
  if v_uid is null then
    raise exception 'Sign in to change review permission.' using errcode = '42501';
  end if;
  select id, user_id, source into v_row from public.testimonials where id = p_review_id for update;
  if not found or v_row.user_id is distinct from v_uid or v_row.source <> 'customer' then
    raise exception 'Review not found for this account.' using errcode = '42501';
  end if;

  update public.testimonials
  set permission_granted = coalesce(p_granted, false),
      permission_source = case when coalesce(p_granted, false) then 'customer' else permission_source end
  where id = p_review_id;

  return jsonb_build_object('ok', true, 'review_id', p_review_id, 'permission_granted', coalesce(p_granted, false));
end;
$$;

create or replace function public.delete_my_trek_review(p_review_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Sign in to delete your review.' using errcode = '42501';
  end if;
  perform set_config('anth.audit_reason', 'Deleted by reviewer', true);
  delete from public.testimonials
  where id = p_review_id and user_id = v_uid and source = 'customer';
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Review not found for this account.' using errcode = '42501';
  end if;
  return jsonb_build_object('ok', true, 'deleted', true);
end;
$$;

-- ── 6. ADMIN MODERATION RPCs ─────────────────────────────────────────────────
create or replace function public.moderate_trek_review(p_review_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_decision text := lower(btrim(coalesce(p_decision, '')));
begin
  if v_uid is null or not public.has_admin_role(array['super_admin', 'content_admin']) then
    raise exception 'Permission denied: review moderation requires super_admin or content_admin.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required for review moderation.' using errcode = '42501';
  end if;
  if v_decision not in ('approve', 'reject', 'request_changes', 'publish', 'unpublish', 'revoke_permission', 'record_offline_permission') then
    raise exception 'Unknown moderation decision.' using errcode = '22023';
  end if;
  if v_decision in ('reject', 'request_changes', 'revoke_permission', 'record_offline_permission')
     and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'A reason of at least 5 characters is required for this decision.' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer.' using errcode = '22023';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  perform set_config('anth.audit_reason', coalesce(v_reason, v_decision), true);

  if v_decision = 'approve' then
    update public.testimonials
    set moderation_status = 'approved',
        is_published = permission_granted,  -- published only when permission exists
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'reject' then
    update public.testimonials
    set moderation_status = 'rejected', is_published = false,
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'request_changes' then
    if v_row.source <> 'customer' then
      raise exception 'Change requests apply only to customer-submitted reviews.' using errcode = '22023';
    end if;
    update public.testimonials
    set moderation_status = 'changes_requested', is_published = false,
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'publish' then
    if v_row.moderation_status <> 'approved' or not v_row.permission_granted then
      raise exception 'Only approved reviews with publication permission can be published.' using errcode = '22023';
    end if;
    update public.testimonials
    set is_published = true, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'unpublish' then
    update public.testimonials
    set is_published = false, moderation_reason = coalesce(v_reason, moderation_reason),
        moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'revoke_permission' then
    update public.testimonials
    set permission_granted = false, is_published = false,
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  elsif v_decision = 'record_offline_permission' then
    if v_row.source = 'customer' then
      raise exception 'Customer reviews receive permission only from the reviewer.' using errcode = '22023';
    end if;
    update public.testimonials
    set permission_granted = true, permission_source = 'offline_recorded',
        moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
    where id = p_review_id;
  end if;

  return (
    select jsonb_build_object('ok', true, 'review_id', t.id, 'moderation_status', t.moderation_status,
                              'is_published', t.is_published, 'permission_granted', t.permission_granted)
    from public.testimonials t where t.id = p_review_id
  );
end;
$$;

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
  if v_uid is null or not public.has_admin_role(array['super_admin', 'content_admin']) then
    raise exception 'Permission denied: deleting reviews requires super_admin or content_admin.' using errcode = '42501';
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

-- ── 7. PUBLIC READ RPCs (safe columns only) ──────────────────────────────────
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
           t.is_verified, coalesce(t.is_featured, false) as featured, t.display_order, t.created_at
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

create or replace function public.get_trek_rating_summary(p_trek_id text default null)
returns table (trek_id text, average_rating numeric, review_count integer)
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select t.trek_id,
         round(avg(t.rating)::numeric, 1) as average_rating,
         count(*)::integer as review_count
  from public.testimonials t
  where t.trek_id is not null
    and t.is_published = true
    and t.moderation_status = 'approved'
    and t.permission_granted = true
    and (p_trek_id is null or t.trek_id = p_trek_id)
  group by t.trek_id;
$$;

-- ── 8. EXECUTE GRANTS (step 09 removed default EXECUTE for new functions) ────
revoke all on function public.get_my_review_eligibility() from public, anon;
grant execute on function public.get_my_review_eligibility() to authenticated;

revoke all on function public.submit_trek_review(uuid, integer, text, boolean, text) from public, anon;
grant execute on function public.submit_trek_review(uuid, integer, text, boolean, text) to authenticated;

revoke all on function public.update_my_trek_review(uuid, integer, text) from public, anon;
grant execute on function public.update_my_trek_review(uuid, integer, text) to authenticated;

revoke all on function public.set_my_review_permission(uuid, boolean) from public, anon;
grant execute on function public.set_my_review_permission(uuid, boolean) to authenticated;

revoke all on function public.delete_my_trek_review(uuid) from public, anon;
grant execute on function public.delete_my_trek_review(uuid) to authenticated;

revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;

revoke all on function public.admin_delete_trek_review(uuid, text) from public, anon;
grant execute on function public.admin_delete_trek_review(uuid, text) to authenticated;

revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;

revoke all on function public.get_trek_rating_summary(text) from public;
grant execute on function public.get_trek_rating_summary(text) to anon, authenticated;

-- ── 9. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
declare
  v_qual text;
begin
  select qual into v_qual from pg_policies
  where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_public_read';
  if v_qual is null or v_qual not like '%permission_granted%' or v_qual not like '%approved%' then
    raise exception 'ABORTED (step 12): testimonials_public_read does not enforce approval + permission.';
  end if;
  if has_column_privilege('anon', 'public.testimonials', 'user_id', 'SELECT')
     or has_column_privilege('anon', 'public.testimonials', 'booking_id', 'SELECT') then
    raise exception 'ABORTED (step 12): anon can still read reviewer identifiers.';
  end if;
  if has_table_privilege('anon', 'public.testimonials', 'INSERT')
     or has_table_privilege('anon', 'public.testimonials', 'UPDATE') then
    raise exception 'ABORTED (step 12): anon holds write privileges on testimonials.';
  end if;
  if exists (select 1 from public.testimonials
             where is_published and (moderation_status <> 'approved' or not permission_granted)) then
    -- The guard only acts on writes; unpublish legacy rows that are public without consent.
    raise notice 'Unpublishing legacy testimonials that lacked approval or permission.';
  end if;
  raise notice 'STEP12_MIGRATION_COMMITTED (consent-gated public reviews, booking-verified submissions, audited moderation, dynamic ratings).';
end $$;

-- Rows that were published before consent rules existed are hidden by the
-- policy already; also set is_published = false so admin views are truthful.
-- (Data content is unchanged; this only flips the publication flag.)
select set_config('anth.audit_reason', 'Step 12 consent enforcement: unpublished without approval/permission', true);
update public.testimonials
set is_published = false
where is_published = true and (moderation_status <> 'approved' or permission_granted = false);

commit;

-- Summary readout
select
  (select count(*) from public.testimonials) as testimonials_total,
  (select count(*) from public.testimonials where is_published and moderation_status = 'approved' and permission_granted) as publicly_visible,
  (select count(*) from public.testimonials where source = 'customer') as customer_reviews;

-- ============================================================================
-- ROLLBACK (manual — Staging only):
--   drop trigger if exists trg_testimonials_audit on public.testimonials;
--   drop trigger if exists trg_testimonials_guard on public.testimonials;
--   drop function if exists public.fn_testimonials_audit(), public.fn_testimonials_guard(),
--     public.get_my_review_eligibility(), public.submit_trek_review(uuid, integer, text, boolean, text),
--     public.update_my_trek_review(uuid, integer, text), public.set_my_review_permission(uuid, boolean),
--     public.delete_my_trek_review(uuid), public.moderate_trek_review(uuid, text, text),
--     public.admin_delete_trek_review(uuid, text), public.get_public_trek_reviews(text, integer, integer),
--     public.get_trek_rating_summary(text);
--   drop policy if exists testimonials_self_read on public.testimonials;
--   grant select on table public.testimonials to anon;
--   (Keep testimonials_public_read with the permission requirement — reverting it
--    would publish reviews without consent.)
--   Added columns are left in place: dropping them would delete review data.
-- ============================================================================
