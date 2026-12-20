-- =============================================================================
-- STEP 92R — Roll back step 92 (certificates, batch numbers, batch galleries) (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Kind:        data-preserving rollback.
--
--   * Restores the step 17 text of list_visible_group_pictures (verbatim).
--   * Removes the step 92 functions and the feature trigger: no certificate can be issued,
--     revoked or verified and no batch created through step 92 afterwards.
--   * Issued certificates are records customers may already hold: when any exists, the
--     certificate tables are KEPT (read-only to their owner and to staff) and a notice says so.
--   * Batch columns and the featured flag are dropped only when nothing uses them.
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.admin_issue_trek_certificate(uuid, text, text, uuid)') is null
     and to_regclass('public.trek_certificate_events') is null then
    raise exception 'STEP92R REFUSED: step 92 is not installed.';
  end if;
end $$;

-- ── 1. STEP 17 TEXT (verbatim) ───────────────────────────────────────────────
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
        or not public.has_admin_permission('gallery', 'view') -- admins use the admin view
      )
    order by g.trek_date desc nulls last, g.display_order, g.created_at desc
    limit least(greatest(coalesce(p_limit, 48), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

-- ── 2. STEP 92 FUNCTIONS AND TRIGGER ─────────────────────────────────────────
drop function if exists public.admin_issue_trek_certificate(uuid, text, text, uuid);
drop function if exists public.admin_revoke_trek_certificate(uuid, text);
drop function if exists public.admin_list_certificate_candidates(uuid);
drop function if exists public.verify_trek_certificate(text);
drop function if exists public.admin_create_trek_batch(text, text, date, date);
drop function if exists public._is_certificate_eligible_trek(text);
drop function if exists public._certificate_ref(integer);
drop function if exists public._booking_participants(uuid);
drop trigger if exists trg_tgp_feature_guard on public.trek_group_pictures;
drop function if exists public.fn_tgp_feature_guard();

-- ── 3. TABLES AND COLUMNS (only when unused) ─────────────────────────────────
do $$
begin
  if exists (select 1 from public.trek_certificates) then
    raise notice 'STEP92R: % certificate(s) exist; trek_certificates and trek_certificate_events are kept (read-only).',
      (select count(*) from public.trek_certificates);
  else
    drop table public.trek_certificate_events;
    drop function if exists public.fn_trek_certificate_events_append_only();
    drop table public.trek_certificates;
  end if;

  if exists (select 1 from public.batches where batch_code is not null or departure_id is not null or not gallery_published) then
    raise notice 'STEP92R: batches use batch numbers, departure links or gallery switches; those columns are kept.';
  else
    drop index if exists public.batches_batch_code_uq;
    alter table public.batches drop column if exists batch_code, drop column if exists departure_id,
                               drop column if exists gallery_published;
  end if;

  if exists (select 1 from public.trek_group_pictures where is_featured) then
    raise notice 'STEP92R: some pictures are featured; trek_group_pictures.is_featured is kept.';
  else
    alter table public.trek_group_pictures drop column if exists is_featured;
  end if;
end $$;

do $$
begin
  if to_regprocedure('public.admin_issue_trek_certificate(uuid, text, text, uuid)') is not null
     or to_regprocedure('public.verify_trek_certificate(text)') is not null
     or position('step 92' in (select prosrc from pg_proc where oid = to_regprocedure('public.list_visible_group_pictures(text, integer, integer)'))) > 0
     or position('has_admin_permission(''gallery'', ''view'')' in (select prosrc from pg_proc where oid = to_regprocedure('public.list_visible_group_pictures(text, integer, integer)'))) = 0 then
    raise exception 'STEP92R ABORTED: a step 92 function is still installed or the step 17 gallery text was not restored.';
  end if;
  raise notice 'STEP92R_OK: step 92 removed; step 17 gallery listing restored.';
end $$;

commit;
