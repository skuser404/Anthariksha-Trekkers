-- ============================================================================
-- CLASSIFICATION : ROLLBACK — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- PURPOSE        : Undo step 45. Restores the step 17 moderate_trek_review and the
--                  step 12 fn_testimonials_audit / get_trek_rating_summary /
--                  get_public_trek_reviews bodies (copied verbatim from those
--                  files by a script), drops admin_set_review_trek and the
--                  internal _review_visibility helper.
-- DATA SAFETY    : No rows are changed. Trek corrections and moderation decisions
--                  made while step 45 was installed stay as they are (they were
--                  audited); only the functions revert.
-- AFTER ROLLBACK : the admin screen still works (it falls back to the old result
--                  shape), but "Approve & record permission" and "Change trek"
--                  will report that the database function is missing.
-- ============================================================================

begin;

drop function if exists public.admin_set_review_trek(uuid, text, text);

-- Restored from step 17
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
  if v_uid is null or not public.has_admin_permission('reviews',
       case v_decision when 'publish' then 'publish' when 'unpublish' then 'unpublish' else 'moderate' end) then
    raise exception 'Permission denied: reviews.% is required for this decision.',
      case v_decision when 'publish' then 'publish' when 'unpublish' then 'unpublish' else 'moderate' end
      using errcode = '42501';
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
    -- Published only when the reviewer's permission exists AND the moderator
    -- holds reviews.publish (reviews.moderate alone never makes a review live).
    update public.testimonials
    set moderation_status = 'approved',
        is_published = permission_granted and public.has_admin_permission('reviews', 'publish'),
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

-- Restored from step 12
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

-- Restored from step 12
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

-- Restored from step 12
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

drop function if exists public._review_visibility(uuid);

revoke all on function public.fn_testimonials_audit() from public, anon, authenticated;
revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;
revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;
revoke all on function public.get_trek_rating_summary(text) from public;
grant execute on function public.get_trek_rating_summary(text) to anon, authenticated;

do $$
begin
  if to_regprocedure('public.admin_set_review_trek(uuid,text,text)') is not null then
    raise exception 'ROLLBACK FAILED: admin_set_review_trek still exists.';
  end if;
  raise notice 'STEP45_ROLLBACK_COMMITTED';
end $$;

commit;
