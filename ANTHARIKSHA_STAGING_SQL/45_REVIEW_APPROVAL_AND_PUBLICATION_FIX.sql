-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb) — a production copy needs
--                  separate owner review after staging verification (step 46).
-- DEPENDS ON     : Steps 12 (reviews), 15 (IAM permissions), 17 (permission
--                  policies) committed. Steps 43/44 are NOT required.
-- REPORT         : docs/enterprise/82_BACKEND_SECURITY_AUDIT_AND_REVIEW_FIX_REPORT.md
--
-- PROBLEM (reported): an administrator approves a review and it never appears
-- on the public site.
--
-- ROOT CAUSE (verified in code; see report §3):
--   moderate_trek_review('approve') sets moderation_status = 'approved' but
--   publishes only when BOTH the reviewer's publication permission exists AND
--   the moderator holds reviews.publish. Otherwise the review is stored as
--   "approved, not public" and the function still returns ok = true. The admin
--   screen then shows "Approve: done", so the admin reasonably believes the
--   review is live. Editorial testimonials (added by an admin) start with no
--   recorded permission, so approving one NEVER publishes it. The public
--   queries (get_public_trek_reviews, RLS) correctly hide such rows.
--
-- WHAT THIS STEP CHANGES (no rows are inserted, updated or deleted by it):
--   1. moderate_trek_review(uuid, text, text) — same signature, same role, MFA
--      and consent rules. Its result now says whether the review is public and,
--      if not, why (not_public_reasons), plus the trek it is published under.
--      Repeating a decision that is already in effect is a no-op (unchanged =
--      true): no second write, no duplicate audit entry. New decision
--      'approve_with_offline_permission' (editorial testimonials only) records
--      the written permission and approves in ONE transaction.
--   2. admin_set_review_trek(uuid, text, text) — NEW. Corrects the trek of an
--      editorial testimonial (reason required, audited). A booking-verified
--      customer review stays locked to the trek on its booking.
--   3. fn_testimonials_audit() — also audits trek changes (old/new trek id).
--   4. get_trek_rating_summary(text) — star averages and counts now use
--      booking-verified customer reviews only, so admin-entered testimonials
--      cannot raise a trek's rating.
--   5. get_public_trek_reviews(...) — same columns; is_verified is reported
--      true only for booking-verified customer reviews.
--   Public visibility rules are unchanged: approved + permission + published.
--
-- PRE-CHECKS     : section 0 aborts with zero changes if prerequisites are
--                  missing.
-- VERIFY         : run 46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql.
-- ROLLBACK       : 45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql restores the
--                  step 12 / 17 function bodies and drops admin_set_review_trek.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT (zero changes on failure) ──────────────────────────────────
do $$
begin
  if to_regprocedure('public.has_admin_permission(text,text)') is null then
    raise exception 'ABORTED (step 45, zero changes): run step 15 (IAM core) first.';
  end if;
  if to_regprocedure('public.admin_mfa_satisfied()') is null then
    raise exception 'ABORTED (step 45, zero changes): run step 11 first.';
  end if;
  if to_regprocedure('public.moderate_trek_review(uuid,text,text)') is null
     or to_regprocedure('public.get_public_trek_reviews(text,integer,integer)') is null
     or to_regprocedure('public.get_trek_rating_summary(text)') is null then
    raise exception 'ABORTED (step 45, zero changes): review RPCs from step 12 are missing.';
  end if;
  if not exists (select 1 from pg_proc where oid = to_regprocedure('public.moderate_trek_review(uuid,text,text)')
                 and prosrc like '%has_admin_permission%') then
    raise exception 'ABORTED (step 45, zero changes): moderate_trek_review is not the step 17 version. Run step 17 first.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'testimonials' and column_name = 'permission_source') then
    raise exception 'ABORTED (step 45, zero changes): testimonials.permission_source missing (step 12).';
  end if;
  if to_regprocedure('public.admin_set_review_trek(uuid,text,text)') is not null then
    raise notice 'Step 45 appears to have run before; functions will be replaced with the same definitions.';
  end if;
end $$;

-- ── 1. VISIBILITY HELPER (internal; used by the RPC results) ─────────────────
-- Explains why a review is or is not public. Never exposed to anon/authenticated.
create or replace function public._review_visibility(p_review_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'review_id', t.id,
    'moderation_status', t.moderation_status,
    'is_published', t.is_published,
    'permission_granted', t.permission_granted,
    'is_public', (t.is_published and t.moderation_status = 'approved' and t.permission_granted),
    'trek_id', t.trek_id,
    'trek_name', tr.name,
    'trek_listed', case when t.trek_id is null then null else coalesce(tr.is_active, false) end,
    'not_public_reasons', to_jsonb(array_remove(array[
      case when t.moderation_status <> 'approved' then 'not_approved' end,
      case when not t.permission_granted and t.source = 'customer' then 'reviewer_permission_missing' end,
      case when not t.permission_granted and t.source <> 'customer' then 'written_permission_not_recorded' end,
      case when t.moderation_status = 'approved' and t.permission_granted and not t.is_published
                and not public.has_admin_permission('reviews', 'publish') then 'publish_permission_missing' end,
      case when t.moderation_status = 'approved' and t.permission_granted and not t.is_published
                and public.has_admin_permission('reviews', 'publish') then 'unpublished' end
    ], null))
  )
  from public.testimonials t
  left join public.treks tr on tr.id = t.trek_id
  where t.id = p_review_id;
$$;

revoke all on function public._review_visibility(uuid) from public, anon, authenticated;

-- ── 2. MODERATION RPC (same signature; explicit result; idempotent) ─────────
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
  v_action text;
  v_unchanged boolean := false;
  v_can_publish boolean;
begin
  v_action := case v_decision when 'publish' then 'publish' when 'unpublish' then 'unpublish' else 'moderate' end;
  if v_uid is null or not public.has_admin_permission('reviews', v_action) then
    raise exception 'Permission denied: reviews.% is required for this decision.', v_action using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required for review moderation.' using errcode = '42501';
  end if;
  if v_decision not in ('approve', 'approve_with_offline_permission', 'reject', 'request_changes', 'publish',
                        'unpublish', 'revoke_permission', 'record_offline_permission') then
    raise exception 'Unknown moderation decision.' using errcode = '22023';
  end if;
  if v_decision in ('reject', 'request_changes', 'revoke_permission', 'record_offline_permission', 'approve_with_offline_permission')
     and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'A reason of at least 5 characters is required for this decision.' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer.' using errcode = '22023';
  end if;

  -- Row lock: concurrent moderators are serialised, so a decision is applied once.
  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;

  v_can_publish := public.has_admin_permission('reviews', 'publish');
  perform set_config('anth.audit_reason', coalesce(v_reason, v_decision), true);

  if v_decision = 'approve' then
    if v_row.moderation_status = 'approved' then
      v_unchanged := true;
    else
      -- Published only when publication permission exists AND the moderator
      -- holds reviews.publish (reviews.moderate alone never makes a review live).
      update public.testimonials
      set moderation_status = 'approved',
          is_published = permission_granted and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'approve_with_offline_permission' then
    if v_row.source = 'customer' then
      raise exception 'Customer reviews receive publication permission only from the reviewer.' using errcode = '22023';
    end if;
    if v_row.moderation_status = 'approved' and v_row.permission_granted then
      v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          moderation_status = 'approved',
          is_published = v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'reject' then
    if v_row.moderation_status = 'rejected' then
      v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'rejected', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'request_changes' then
    if v_row.source <> 'customer' then
      raise exception 'Change requests apply only to customer-submitted reviews.' using errcode = '22023';
    end if;
    if v_row.moderation_status = 'changes_requested' then
      v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'changes_requested', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'publish' then
    if v_row.moderation_status <> 'approved' or not v_row.permission_granted then
      raise exception 'Only approved reviews with publication permission can be published.' using errcode = '22023';
    end if;
    if v_row.is_published then
      v_unchanged := true;
    else
      update public.testimonials
      set is_published = true, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'unpublish' then
    if not v_row.is_published then
      v_unchanged := true;
    else
      update public.testimonials
      set is_published = false, moderation_reason = coalesce(v_reason, moderation_reason),
          moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'revoke_permission' then
    if not v_row.permission_granted then
      v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = false, is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;

  elsif v_decision = 'record_offline_permission' then
    if v_row.source = 'customer' then
      raise exception 'Customer reviews receive permission only from the reviewer.' using errcode = '22023';
    end if;
    if v_row.permission_granted then
      v_unchanged := true;
    else
      -- An already-approved testimonial goes live once permission is recorded
      -- (if the moderator may publish), so "approve" then "record permission"
      -- works in either order.
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          is_published = (moderation_status = 'approved') and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  end if;

  return public._review_visibility(p_review_id)
         || jsonb_build_object('ok', true, 'decision', v_decision, 'unchanged', v_unchanged);
end;
$$;

-- ── 3. TREK ASSOCIATION (editorial testimonials only; audited) ───────────────
create or replace function public.admin_set_review_trek(p_review_id uuid, p_trek_id text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_trek text := nullif(btrim(coalesce(p_trek_id, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_uid is null or not public.has_admin_permission('reviews', 'moderate') then
    raise exception 'Permission denied: reviews.moderate is required to change a review''s trek.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required for review moderation.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception 'A reason of 5–500 characters is required to change a review''s trek.' using errcode = '22023';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  if v_row.source = 'customer' then
    raise exception 'A booking-verified review stays linked to the trek on its booking and cannot be moved.' using errcode = '22023';
  end if;
  if v_trek is not null and not exists (select 1 from public.treks where id = v_trek) then
    raise exception 'Unknown trek: %.', v_trek using errcode = '22023';
  end if;

  if v_row.trek_id is not distinct from v_trek then
    return public._review_visibility(p_review_id) || jsonb_build_object('ok', true, 'unchanged', true);
  end if;

  perform set_config('anth.audit_reason', v_reason, true);
  update public.testimonials
  set trek_id = v_trek, moderated_by = v_uid, moderated_at = now()
  where id = p_review_id;

  return public._review_visibility(p_review_id) || jsonb_build_object('ok', true, 'unchanged', false);
end;
$$;

-- ── 4. AUDIT TRIGGER: also record trek changes ──────────────────────────────
-- Body identical to step 12 except the trek_id condition and old/new trek ids.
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
       or new.rating is distinct from old.rating
       or new.trek_id is distinct from old.trek_id then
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
      'old_trek_id', case when tg_op = 'UPDATE' then case when new.trek_id is distinct from old.trek_id then old.trek_id end end,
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

-- ── 5. PUBLIC READS: ratings from booking-verified reviews only ──────────────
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

-- ── 6. EXECUTE GRANTS ───────────────────────────────────────────────────────
revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;

revoke all on function public.admin_set_review_trek(uuid, text, text) from public, anon;
grant execute on function public.admin_set_review_trek(uuid, text, text) to authenticated;

revoke all on function public.get_public_trek_reviews(text, integer, integer) from public;
grant execute on function public.get_public_trek_reviews(text, integer, integer) to anon, authenticated;

revoke all on function public.get_trek_rating_summary(text) from public;
grant execute on function public.get_trek_rating_summary(text) to anon, authenticated;

-- ── 7. POST-CONDITIONS (abort → whole step rolls back) ──────────────────────
do $$
declare
  v_qual text;
begin
  if has_function_privilege('anon', 'public.moderate_trek_review(uuid,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.admin_set_review_trek(uuid,text,text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public._review_visibility(uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public._review_visibility(uuid)', 'EXECUTE') then
    raise exception 'ABORTED (step 45): moderation functions are executable by anon, or the internal helper is exposed.';
  end if;
  if not has_function_privilege('anon', 'public.get_public_trek_reviews(text,integer,integer)', 'EXECUTE') then
    raise exception 'ABORTED (step 45): public review list is no longer readable by visitors.';
  end if;
  if exists (select 1 from pg_proc p
             where p.oid in (to_regprocedure('public.moderate_trek_review(uuid,text,text)'),
                             to_regprocedure('public.admin_set_review_trek(uuid,text,text)'),
                             to_regprocedure('public._review_visibility(uuid)'))
               and (not p.prosecdef or coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path=pg_catalog, pg_temp%')) then
    raise exception 'ABORTED (step 45): a SECURITY DEFINER function lacks the pinned search_path.';
  end if;
  select qual into v_qual from pg_policies
  where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_public_read';
  if v_qual is null or v_qual not like '%permission_granted%' or v_qual not like '%approved%' then
    raise exception 'ABORTED (step 45): testimonials_public_read no longer enforces approval + permission.';
  end if;
  raise notice 'STEP45_MIGRATION_COMMITTED (explicit review visibility, idempotent moderation, audited trek correction, verified-only ratings).';
end $$;

commit;

-- Summary readout (counts only; no reviewer data)
select
  (select count(*) from public.testimonials) as reviews_total,
  (select count(*) from public.testimonials where moderation_status = 'approved') as approved,
  (select count(*) from public.testimonials where moderation_status = 'approved' and not is_published) as approved_not_public,
  (select count(*) from public.testimonials where is_published and moderation_status = 'approved' and permission_granted) as publicly_visible,
  (select count(*) from public.treks) as treks_total;
