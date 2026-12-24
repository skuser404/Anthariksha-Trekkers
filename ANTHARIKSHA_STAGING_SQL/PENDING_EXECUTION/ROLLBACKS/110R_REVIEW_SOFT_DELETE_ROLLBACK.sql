-- =============================================================================
-- STEP 110R — Full Safe Idempotent Rollback for Review Soft-Delete & Audit
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- SAFETY        :
--   1. Restores ALL 4 pre-110 review RPC definitions FIRST (matching Step 96
--      and exact Step-45 TABLE return type / source='customer' / 1-dp rounding
--      on get_trek_rating_summary) so no function references dropped deleted_at.
--   2. Restores Step-96 testimonials_public_read anon-only RLS policy.
--   3. Safe on REPEATED rollback even when soft-deleted rows remain: checks
--      moderation_status = 'deleted' directly (never gated on deleted_at).
--   4. Preserves all review rows and audit_log records.
-- =============================================================================

begin;

-- 0. Staging identity gate (refuses Production shared database)
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 110R): Production markers detected.';
  end if;
end $$;

-- 1. Restore pre-110 Step-96 public.get_public_trek_reviews(text, integer, integer)
create or replace function public.get_public_trek_reviews(
  p_trek_id text default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(r order by r.featured desc, r.display_order, r.review_date desc nulls last, r.created_at desc), '[]'::jsonb)
  from (
    select
      t.id,
      case when coalesce(t.public_name_consent, false) then coalesce(nullif(btrim(t.reviewer_name), ''), 'Verified trekker') else 'Anonymous' end as reviewer_name,
      t.trek_id,
      t.rating,
      t.body,
      t.review_date,
      t.category,
      (t.source = 'customer' and coalesce(t.is_verified, false)) as is_verified,
      coalesce(t.is_featured, false) as featured,
      t.display_order,
      t.created_at,
      t.homestay_name,
      t.homestay_rating,
      t.homestay_feedback,
      t.bus_provider_name,
      t.bus_rating,
      t.bus_feedback,
      t.jeep_provider_name,
      t.jeep_rating,
      t.jeep_feedback,
      t.trek_leader_name,
      t.trek_leader_rating,
      t.trek_leader_feedback,
      t.food_rating,
      t.food_feedback,
      case
        when t.photo_permission_granted = true and t.photo_moderation_status = 'approved' then t.photo_paths
        else '[]'::jsonb
      end as photo_paths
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

revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;

-- 2. Restore exact Step-45 public.get_trek_rating_summary(text)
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
    and t.source = 'customer'          -- booking-verified only; editorial rows never move ratings
    and t.is_published = true
    and t.moderation_status = 'approved'
    and t.permission_granted = true
    and (p_trek_id is null or t.trek_id = p_trek_id)
  group by t.trek_id;
$$;

revoke all on function public.get_trek_rating_summary(text) from public;
grant execute on function public.get_trek_rating_summary(text) to anon, authenticated;

-- 3. Restore pre-110 Step-96 public.admin_delete_trek_review(uuid, text)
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

  perform pg_catalog.set_config('anth.audit_reason', v_reason, true);

  delete from public.review_account_cooldowns where active_review_id = p_review_id;

  delete from public.testimonials where id = p_review_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'deleted', true, 'cooldown_cleared', true);
end;
$$;

revoke all on function public.admin_delete_trek_review(uuid, text) from public, anon;
grant execute on function public.admin_delete_trek_review(uuid, text) to authenticated;

-- 4. Restore pre-110 Step-96 public.admin_get_review_overview()
create or replace function public.admin_get_review_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted integer := 0;
  v_stats jsonb;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'view') then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;

  select count(*)::integer into v_deleted
  from public.audit_log
  where entity = 'testimonials' and action = 'review_deleted';

  select jsonb_build_object(
    'total_reviews', count(*)::integer,
    'pending_reviews', count(*) filter (where moderation_status = 'pending')::integer,
    'approved_reviews', count(*) filter (where moderation_status = 'approved')::integer,
    'rejected_reviews', count(*) filter (where moderation_status = 'rejected')::integer,
    'deleted_reviews', v_deleted,
    'awaiting_photo_approval', count(*) filter (where photo_moderation_status = 'pending')::integer,
    'new_last_24h', count(*) filter (where created_at >= now() - interval '24 hours')::integer,
    'overall_avg', round(avg(rating)::numeric, 2),
    'homestay_avg', round(avg(homestay_rating)::numeric, 2),
    'bus_avg', round(avg(bus_rating)::numeric, 2),
    'jeep_avg', round(avg(jeep_rating)::numeric, 2),
    'leader_avg', round(avg(trek_leader_rating)::numeric, 2),
    'food_avg', round(avg(food_rating)::numeric, 2)
  )
  into v_stats
  from public.testimonials
  where moderation_status <> 'deleted';

  return v_stats;
end;
$$;

revoke all on function public.admin_get_review_overview() from public, anon;
grant execute on function public.admin_get_review_overview() to authenticated;

-- 5. Restore Step-96 testimonials_public_read policy (without deleted_at reference)
drop policy if exists testimonials_public_read on public.testimonials;
create policy testimonials_public_read on public.testimonials
  for select to anon
  using (is_published = true and moderation_status = 'approved' and permission_granted = true);

-- 6. Drop Step 110 audit RPC, index, and additive columns (preserve rows/audit_log)
drop function if exists public.admin_get_deleted_reviews();
drop index if exists public.idx_testimonials_deleted_at;

-- ALWAYS check moderation_status = 'deleted' directly (NOT gated on deleted_at column
-- existence) so repeated rollback runs stay safe when soft-deleted rows remain retained.
do $$
declare
  v_soft_count integer := 0;
begin
  select count(*)::integer into v_soft_count
  from public.testimonials
  where moderation_status = 'deleted';

  if v_soft_count = 0 then
    alter table public.testimonials drop constraint if exists testimonials_moderation_status_check;
    alter table public.testimonials
      add constraint testimonials_moderation_status_check
      check (moderation_status in ('pending', 'approved', 'rejected', 'needs_clarification', 'changes_requested', 'archived'));
  else
    raise notice 'NOTICE (step 110R): % soft-deleted row(s) retained; keeping deleted status in CHECK to remain safe on repeated rollback.', v_soft_count;
  end if;
end $$;

alter table public.testimonials
  drop column if exists deletion_comment,
  drop column if exists deletion_reason,
  drop column if exists deleted_by,
  drop column if exists deleted_at;

notify pgrst, 'reload schema';

commit;
