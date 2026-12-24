-- =============================================================================
-- STEP 110 — Review Soft-Delete, Deletion Reason & Audit History
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : Steps 45, 96, 98, 103, and 104.
-- PRE-CHECK     : Before running in Supabase SQL Editor (which may not keep
--                 begin..commit as one transaction), run read-only:
--                   select pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure);
--                 Expected Step-45 result:
--                   TABLE(trek_id text, average_rating numeric, review_count integer)
-- PURPOSE       :
--   1. Adds soft-delete audit columns on public.testimonials:
--      deleted_at, deleted_by, deletion_reason, deletion_comment.
--   2. Expands moderation_status CHECK to allow 'deleted'.
--   3. Excludes soft-deleted rows from get_public_trek_reviews(),
--      get_trek_rating_summary() (preserving exact Step-45 TABLE return type,
--      source = 'customer' booking-verified-only rule, and 1-decimal rounding),
--      and testimonials_public_read RLS policy (defense-in-depth).
--   4. Converts admin_delete_trek_review(uuid, text) from hard DELETE to
--      accountable soft DELETE (preserving FK/audit integrity, clearing 24h
--      cooldown, parsing "Reason: Comment", writing audit_log).
--   5. Adds admin_get_deleted_reviews() (MFA-enforced, reviews.moderate only)
--      returning soft-deleted rows + legacy hard-deleted audit_log entries.
--   6. Updates admin_get_review_overview() to exclude soft-deleted rows from
--      active counts/averages and include them in deleted_reviews.
-- =============================================================================

begin;

-- 0. Staging identity & Step-45 signature compatibility gate (refuses Production;
--    fails closed BEFORE any DDL if return type differs from Step 45).
do $$
declare
  v_prod_cnt integer;
  v_result_type text;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 110, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
  if pg_catalog.to_regclass('public.testimonials') is null then
    raise exception 'ABORTED (step 110, zero changes): public.testimonials does not exist.';
  end if;
  if pg_catalog.to_regprocedure('public.get_trek_rating_summary(text)') is null then
    raise exception 'ABORTED (step 110, zero changes): public.get_trek_rating_summary(text) does not exist.';
  end if;
  select pg_catalog.pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure)
    into v_result_type;
  if lower(pg_catalog.regexp_replace(coalesce(v_result_type, ''), '\s+', ' ', 'g'))
     is distinct from 'table(trek_id text, average_rating numeric, review_count integer)' then
    raise exception 'ABORTED (step 110, zero changes): get_trek_rating_summary(text) returns "%" instead of Step-45 TABLE(trek_id text, average_rating numeric, review_count integer). Confirm live Staging signature before applying.', v_result_type;
  end if;
end $$;

-- 1. Additive soft-delete & audit columns
alter table public.testimonials
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null,
  add column if not exists deletion_reason text,
  add column if not exists deletion_comment text;

create index if not exists idx_testimonials_deleted_at
  on public.testimonials (deleted_at desc)
  where deleted_at is not null;

-- 2. Expand moderation_status check constraint to permit 'deleted' (targeted names only)
do $$
declare
  v_cname text;
begin
  for v_cname in
    select c.conname
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.testimonials'::regclass
      and c.contype = 'c'
      and c.conname in ('testimonials_moderation_status_check', 'testimonials_moderation_status_chk')
  loop
    execute pg_catalog.format('alter table public.testimonials drop constraint if exists %I', v_cname);
  end loop;
  alter table public.testimonials
    add constraint testimonials_moderation_status_check
    check (moderation_status in (
      'pending', 'approved', 'rejected', 'needs_clarification',
      'changes_requested', 'archived', 'deleted'
    ));
end $$;

-- 3. Defense-in-depth RLS policy update (anon-only, approved + consented + not deleted)
drop policy if exists testimonials_public_read on public.testimonials;
create policy testimonials_public_read on public.testimonials
  for select to anon
  using (
    is_published = true
    and moderation_status = 'approved'
    and permission_granted = true
    and deleted_at is null
  );

-- 4. Update public review reader to strictly exclude soft-deleted rows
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
      and t.deleted_at is null
      and (p_trek_id is null or t.trek_id = p_trek_id)
    order by coalesce(t.is_featured, false) desc, t.display_order, t.review_date desc nulls last, t.created_at desc
    limit least(greatest(coalesce(p_limit, 24), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;

-- 5. Update rating summary RPC: preserves exact Step-45 signature, booking-verified-only
--    (source = 'customer', excluding editorial & guest), and 1-decimal rounding while
--    strictly excluding soft-deleted rows.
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
    and t.source = 'customer'          -- booking-verified only; editorial & guest rows never move ratings
    and t.is_published = true
    and t.moderation_status = 'approved'
    and t.permission_granted = true
    and t.deleted_at is null
    and (p_trek_id is null or t.trek_id = p_trek_id)
  group by t.trek_id;
$$;

revoke all on function public.get_trek_rating_summary(text) from public;
grant execute on function public.get_trek_rating_summary(text) to anon, authenticated;

-- 6. Soft-delete admin RPC (keeps exact 2-arg signature for zero caller breakage)
create or replace function public.admin_delete_trek_review(p_review_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_raw_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reason text;
  v_comment text;
  v_colon_pos integer;
  v_row record;
  v_cooldown_deleted integer := 0;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required to delete reviews.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to delete reviews.' using errcode = '42501';
  end if;
  if v_raw_reason is null or char_length(v_raw_reason) < 5 or char_length(v_raw_reason) > 500 then
    raise exception 'A deletion reason of 5–500 characters is required.' using errcode = '22023';
  end if;

  v_colon_pos := pg_catalog.strpos(v_raw_reason, ':');
  if v_colon_pos > 0 then
    v_reason := nullif(btrim(pg_catalog.substr(v_raw_reason, 1, v_colon_pos - 1)), '');
    v_comment := nullif(btrim(pg_catalog.substr(v_raw_reason, v_colon_pos + 1)), '');
  else
    v_reason := v_raw_reason;
    v_comment := null;
  end if;

  select id, trek_id, source, user_id, booking_id, moderation_status, deleted_at
  into v_row
  from public.testimonials
  where id = p_review_id
  for update;

  if not found or v_row.deleted_at is not null then
    raise exception 'Review not found or already deleted.' using errcode = 'P0002';
  end if;

  perform pg_catalog.set_config('anth.audit_reason', v_raw_reason, true);

  -- Clear the account's 24-hour review cooldown associated with this review
  delete from public.review_account_cooldowns where active_review_id = p_review_id;
  get diagnostics v_cooldown_deleted = row_count;

  update public.testimonials
  set moderation_status = 'deleted',
      is_published = false,
      deleted_at = now(),
      deleted_by = v_uid,
      deletion_reason = coalesce(v_reason, v_raw_reason),
      deletion_comment = v_comment,
      moderation_reason = v_raw_reason,
      moderated_by = v_uid,
      moderated_at = now()
  where id = p_review_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'review_deleted',
    'testimonials',
    p_review_id::text,
    pg_catalog.jsonb_build_object(
      'mode', 'soft_deleted',
      'trek_id', v_row.trek_id,
      'source', v_row.source,
      'reviewer_user_id', v_row.user_id,
      'booking_id', v_row.booking_id,
      'previous_status', v_row.moderation_status,
      'reason', coalesce(v_reason, v_raw_reason),
      'comment', v_comment,
      'cooldown_cleared', (v_cooldown_deleted > 0)
    )
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'deleted', true,
    'soft_deleted', true,
    'review_id', p_review_id,
    'cooldown_cleared', (v_cooldown_deleted > 0)
  );
end;
$$;

revoke all on function public.admin_delete_trek_review(uuid, text) from public, anon;
grant execute on function public.admin_delete_trek_review(uuid, text) to authenticated;

-- 7. Admin-only deleted reviews audit history RPC (MFA-enforced)
create or replace function public.admin_get_deleted_reviews()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_soft jsonb;
  v_legacy jsonb;
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_json order by deleted_at desc), '[]'::jsonb) into v_soft
  from (
    select
      t.deleted_at,
      jsonb_build_object(
        'review_id', t.id,
        'trek_id', t.trek_id,
        'source', t.source,
        'rating', t.rating,
        'deleted_at', t.deleted_at,
        'deleted_by', t.deleted_by,
        'deletion_reason', t.deletion_reason,
        'deletion_comment', t.deletion_comment,
        'mode', 'soft_deleted'
      ) as row_json
    from public.testimonials t
    where t.deleted_at is not null
    order by t.deleted_at desc
    limit 200
  ) s;

  select coalesce(jsonb_agg(row_json order by created_at desc), '[]'::jsonb) into v_legacy
  from (
    select
      a.created_at,
      jsonb_build_object(
        'review_id', a.entity_id,
        'trek_id', a.meta->>'trek_id',
        'source', a.meta->>'source',
        'deleted_at', a.created_at,
        'deleted_by', a.actor,
        'deletion_reason', coalesce(a.meta->>'reason', 'Recorded in audit log'),
        'deletion_comment', a.meta->>'comment',
        'mode', 'hard_deleted_audit'
      ) as row_json
    from public.audit_log a
    where a.entity = 'testimonials'
      and a.action = 'review_deleted'
      and not exists (
        select 1 from public.testimonials t
        where t.id::text = a.entity_id and t.deleted_at is not null
      )
    order by a.created_at desc
    limit 100
  ) l;

  return v_soft || v_legacy;
end;
$$;

revoke all on function public.admin_get_deleted_reviews() from public, anon;
grant execute on function public.admin_get_deleted_reviews() to authenticated;

-- 8. Update overview metrics to exclude soft-deleted rows from active counts/averages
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

  select (
    (select count(*)::integer from public.testimonials where deleted_at is not null) +
    (select count(*)::integer from public.audit_log a
     where a.entity = 'testimonials' and a.action = 'review_deleted'
       and not exists (select 1 from public.testimonials t where t.id::text = a.entity_id and t.deleted_at is not null))
  ) into v_deleted;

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
  where deleted_at is null and moderation_status <> 'deleted';

  return v_stats;
end;
$$;

revoke all on function public.admin_get_review_overview() from public, anon;
grant execute on function public.admin_get_review_overview() to authenticated;

notify pgrst, 'reload schema';

commit;
