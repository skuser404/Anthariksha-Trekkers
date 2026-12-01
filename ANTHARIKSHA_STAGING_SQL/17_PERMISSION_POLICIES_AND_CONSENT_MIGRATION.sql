-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 16 committed
-- DESIGN         : docs/enterprise/57_ADMIN_IAM_INSPECTION_AND_DESIGN.md (B2, B10)
-- PURPOSE        :
--   1. ADDITIVE permission-based RLS policies for the brief's modules (treks,
--      bookings, reviews, gallery, cms, audit, security). Existing Stage 6
--      role policies are untouched, so legacy roles keep exactly their access;
--      new tiers (admin / editor / viewer) and per-member grants get access
--      ONLY through these policies (deny by default).
--   2. Server-checked "publish" and "approve" (direct API writes): without
--      <module>.publish a new row is always created as a draft, a row cannot be
--      made live, and a LIVE row cannot be edited. Confirming a booking needs
--      bookings.approve; group-picture moderation / consent needs gallery.approve.
--      Approving a review publishes it only if the moderator also holds
--      reviews.publish. Replacing a group-picture file resets its consent.
--   3. Review moderation RPCs and group-picture visibility use permissions.
--   4. Storage: additive permission-based policies (non-fatal if the SQL
--      editor role does not own storage.objects; then apply README step 17B).
--      group-pictures: upload (gallery.upload), delete (gallery.delete, or the
--      uploader's own file that no record references), read-for-delete. No
--      in-place overwrite for permission tiers: replacing always uploads a new
--      path, which sends the picture back through moderation and consent.
--   5. Consent: server-set created_at on cookie_consent_logs; configurable
--      cookie policy version (re-consent) and aggregated consent statistics.
-- DATA SAFETY    : Additive policies + triggers. No rows changed or deleted.
-- ROLLBACK       : Manual block at end of file.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.admin_set_member_role(uuid,text,text)') is null then
    raise exception 'ABORTED (step 17, zero changes): run 16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql first.';
  end if;
end $$;

-- ── 1. ADDITIVE PERMISSION POLICIES ──────────────────────────────────────────
do $$
declare
  v_spec record;
begin
  for v_spec in
    select * from (values
      -- table, module, select, insert, update, delete  (NULL = no policy for that command)
      ('treks',               'treks',    'view', 'create', 'edit',   'delete'),
      ('trek_images',         'treks',    'view', 'create', 'edit',   'delete'),
      ('trek_itinerary_days', 'treks',    'view', 'create', 'edit',   'delete'),
      ('trek_pricing',        'treks',    'view', 'create', 'edit',   'delete'),
      ('batches',             'treks',    'view', 'create', 'edit',   'delete'),
      ('bookings',            'bookings', 'view', null,     'update', null),
      ('testimonials',        'reviews',  'view', null,     null,     null),
      ('gallery_images',      'gallery',  'view', 'upload', 'upload', 'delete'),
      ('trek_group_pictures', 'gallery',  'view', 'upload', 'upload', 'delete'),
      ('visual_pages',        'cms',      'view', 'create', 'edit',   'publish'),
      ('site_settings',       'cms',      'view', null,     'edit',   null),
      ('homepage_sections',   'cms',      'view', 'create', 'edit',   'publish'),
      ('promotional_banners', 'cms',      'view', 'create', 'edit',   'publish'),
      ('faqs',                'cms',      'view', 'create', 'edit',   'publish'),
      ('destinations',        'cms',      'view', 'create', 'edit',   'publish'),
      ('audit_log',           'audit',    'view', null,     null,     null),
      ('security_incidents',  'security', 'view', 'manage', 'manage', null),
      ('privileged_sessions', 'security', 'view', null,     null,     null)
    ) as t(tbl, module, sel, ins, upd, del)
  loop
    if to_regclass('public.' || v_spec.tbl) is null then
      raise exception 'ABORTED (step 17): table public.% missing.', v_spec.tbl;
    end if;
    if v_spec.sel is not null then
      execute format('drop policy if exists %I on public.%I', v_spec.tbl || '_perm_select', v_spec.tbl);
      execute format('create policy %I on public.%I for select to authenticated using ((select public.has_admin_permission(%L, %L)))',
                     v_spec.tbl || '_perm_select', v_spec.tbl, v_spec.module, v_spec.sel);
    end if;
    if v_spec.ins is not null then
      execute format('drop policy if exists %I on public.%I', v_spec.tbl || '_perm_insert', v_spec.tbl);
      execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_admin_permission(%L, %L)))',
                     v_spec.tbl || '_perm_insert', v_spec.tbl, v_spec.module, v_spec.ins);
    end if;
    if v_spec.upd is not null then
      execute format('drop policy if exists %I on public.%I', v_spec.tbl || '_perm_update', v_spec.tbl);
      execute format('create policy %I on public.%I for update to authenticated using ((select public.has_admin_permission(%L, %L))) with check ((select public.has_admin_permission(%L, %L)))',
                     v_spec.tbl || '_perm_update', v_spec.tbl, v_spec.module, v_spec.upd, v_spec.module, v_spec.upd);
    end if;
    if v_spec.del is not null then
      execute format('drop policy if exists %I on public.%I', v_spec.tbl || '_perm_delete', v_spec.tbl);
      execute format('create policy %I on public.%I for delete to authenticated using ((select public.has_admin_permission(%L, %L)))',
                     v_spec.tbl || '_perm_delete', v_spec.tbl, v_spec.module, v_spec.del);
    end if;
  end loop;
end $$;

-- ── 2. SERVER-CHECKED PUBLISH / APPROVE ──────────────────────────────────────
-- Applies to direct API writes (current_user = authenticated). Audited SECURITY
-- DEFINER procedures (revision restore / approval) keep their own role checks.
create or replace function public.fn_require_publish_permission()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_module text := tg_argv[0];
begin
  if current_user <> 'authenticated' or auth.uid() is null then
    return new;
  end if;
  if public.has_admin_permission(v_module, 'publish') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- publication_status defaults to 'published' on these tables. Without
    -- <module>.publish a new row is always stored as a draft, never live.
    if new.publication_status = 'published' then
      new.publication_status := 'draft';
    end if;
    return new;
  end if;
  if new.publication_status = 'published' and old.publication_status is distinct from 'published' then
    raise exception 'Permission denied: %.publish is required to publish. Save as draft instead.', v_module
      using errcode = '42501';
  end if;
  if old.publication_status = 'published' then
    raise exception 'Permission denied: this item is live. Editing or unpublishing live content requires %.publish.', v_module
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.fn_require_publish_permission() from public, anon, authenticated;

do $$
declare
  v_spec record;
begin
  for v_spec in
    select * from (values
      ('treks', 'treks'), ('trek_images', 'treks'), ('trek_itinerary_days', 'treks'),
      ('destinations', 'cms'), ('faqs', 'cms'), ('homepage_sections', 'cms'),
      ('promotional_banners', 'cms'), ('visual_pages', 'cms'),
      ('gallery_images', 'gallery')
    ) as t(tbl, module)
  loop
    execute format('drop trigger if exists %I on public.%I', 'trg_' || v_spec.tbl || '_publish_perm', v_spec.tbl);
    -- Every UPDATE (not only "update of publication_status"): edits to live rows are checked too.
    execute format('create trigger %I before insert or update on public.%I
                    for each row execute function public.fn_require_publish_permission(%L)',
                   'trg_' || v_spec.tbl || '_publish_perm', v_spec.tbl, v_spec.module);
  end loop;
end $$;

create or replace function public.fn_require_booking_approval()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user = 'authenticated' and auth.uid() is not null
     and new.status = 'confirmed' and old.status is distinct from 'confirmed'
     and not public.has_admin_permission('bookings', 'approve') then
    raise exception 'Permission denied: bookings.approve is required to confirm a booking.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.fn_require_booking_approval() from public, anon, authenticated;
drop trigger if exists trg_bookings_approval_perm on public.bookings;
create trigger trg_bookings_approval_perm
  before update of status on public.bookings
  for each row execute function public.fn_require_booking_approval();

-- Group pictures: moderation/consent/sharing need gallery.approve, publication gallery.publish.
-- Fires before trg_trek_group_pictures_guard (alphabetical), i.e. on the caller's requested change.
create or replace function public.fn_tgp_permission_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user <> 'authenticated' or auth.uid() is null then
    return new;
  end if;
  if (new.moderation_status is distinct from old.moderation_status
      or new.consent_status is distinct from old.consent_status
      or new.share_with_participants is distinct from old.share_with_participants)
     and not public.has_admin_permission('gallery', 'approve') then
    raise exception 'Permission denied: gallery.approve is required to moderate pictures or record consent.' using errcode = '42501';
  end if;
  if new.publication_status is distinct from old.publication_status
     and not public.has_admin_permission('gallery', 'publish') then
    raise exception 'Permission denied: gallery.publish is required to publish or unpublish pictures.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.fn_tgp_permission_guard() from public, anon, authenticated;
drop trigger if exists trg_tgp_permission_guard on public.trek_group_pictures;
create trigger trg_tgp_permission_guard
  before update on public.trek_group_pictures
  for each row execute function public.fn_tgp_permission_guard();

-- Replacing a group picture's file: consent recorded for the previous photo does
-- not carry over. Runs after trg_trek_group_pictures_guard (alphabetical), which
-- already resets moderation and makes the picture private.
create or replace function public.fn_tgp_replace_resets_consent()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.storage_path is distinct from old.storage_path then
    new.consent_status := 'not_recorded';
    new.share_with_participants := false;
    new.consent_recorded_by := null;
    new.consent_recorded_at := null;
    new.consent_notes := 'File replaced — record consent again for the new photo';
    new.publication_status := 'private';
    new.published_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.fn_tgp_replace_resets_consent() from public, anon, authenticated;
drop trigger if exists trg_tgz_replace_resets_consent on public.trek_group_pictures;
create trigger trg_tgz_replace_resets_consent
  before update of storage_path on public.trek_group_pictures
  for each row execute function public.fn_tgp_replace_resets_consent();

-- ── 3. REVIEWS & GROUP PICTURES USE PERMISSIONS (bodies from steps 12/13) ────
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

create or replace function public.can_view_group_picture(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.trek_group_pictures g
    where g.storage_path = p_storage_path
      and (
        (g.publication_status = 'published'
          and g.moderation_status = 'approved'
          and g.consent_status = 'all_participants_consented')
        or public.has_admin_permission('gallery', 'view')
        or (
          auth.uid() is not null
          and g.share_with_participants = true
          and g.moderation_status = 'approved'
          and g.consent_status <> 'withdrawn'
          and g.trek_date is not null
          and exists (
            select 1 from public.bookings b
            where b.user_id = auth.uid()
              and b.trek_id = g.trek_id
              and b.trek_date = g.trek_date
              and b.status = 'confirmed'
          )
        )
      )
  );
$$;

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

-- ── 4. STORAGE: PERMISSION POLICIES (non-fatal) ──────────────────────────────
-- Supabase Storage needs: upload = INSERT; remove = DELETE, and the DELETE's
-- WHERE/RETURNING also requires the row to pass a SELECT policy. The step 13
-- read policy only matches files that a trek_group_pictures row references, and
-- the app removes/repoints the row BEFORE deleting the file — so without a
-- read-for-delete policy every file deletion silently does nothing.
-- Deliberately NO in-place UPDATE policy for permission tiers: overwriting a
-- referenced file would bypass moderation and consent.

-- True when any group-picture record references the path (used by storage policies).
create or replace function public.group_picture_path_in_use(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.trek_group_pictures g where g.storage_path = p_storage_path);
$$;

revoke all on function public.group_picture_path_in_use(text) from public, anon;
grant execute on function public.group_picture_path_in_use(text) to authenticated;

do $$
declare
  v_owner text;
begin
  -- storage.objects.owner_id (text) on current Storage versions; owner (uuid) on older ones.
  if exists (select 1 from information_schema.columns
             where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner_id') then
    v_owner := 'owner_id = (select auth.uid())::text';
  else
    v_owner := 'owner = (select auth.uid())';
  end if;

  execute 'drop policy if exists "Group pictures perm insert" on storage.objects';
  execute $p$create policy "Group pictures perm insert" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'group-pictures'
      and public.has_admin_permission('gallery', 'upload')
      and name ~ '^group/[a-z0-9_-]{1,80}/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    )$p$;

  -- Read-for-delete: gallery.delete holders see every object (incl. orphans);
  -- uploaders see only objects they uploaded. Public / participant viewing is
  -- still governed by "Group pictures read" (step 13).
  execute 'drop policy if exists "Group pictures perm read" on storage.objects';
  execute format($p$create policy "Group pictures perm read" on storage.objects
    for select to authenticated
    using (
      bucket_id = 'group-pictures'
      and (public.has_admin_permission('gallery', 'delete')
           or (public.has_admin_permission('gallery', 'upload') and %s))
    )$p$, v_owner);

  -- Delete: gallery.delete, or an uploader removing their OWN file that no record
  -- references (failed upload clean-up, or the old file after a replacement).
  execute 'drop policy if exists "Group pictures perm delete" on storage.objects';
  execute format($p$create policy "Group pictures perm delete" on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'group-pictures'
      and (public.has_admin_permission('gallery', 'delete')
           or (public.has_admin_permission('gallery', 'upload') and %s
               and not public.group_picture_path_in_use(name)))
    )$p$, v_owner);

  execute 'drop policy if exists "Images perm insert" on storage.objects';
  execute $p$create policy "Images perm insert" on storage.objects
    for insert to authenticated
    with check (
      bucket_id in ('trek-images', 'gallery-images', 'hero-images')
      and (public.has_admin_permission('gallery', 'upload') or public.has_admin_permission('treks', 'edit')
           or public.has_admin_permission('cms', 'edit'))
    )$p$;
  execute 'drop policy if exists "Images perm delete" on storage.objects';
  execute $p$create policy "Images perm delete" on storage.objects
    for delete to authenticated
    using (
      bucket_id in ('trek-images', 'gallery-images', 'hero-images')
      and (public.has_admin_permission('gallery', 'delete') or public.has_admin_permission('treks', 'delete')
           or public.has_admin_permission('cms', 'publish'))
    )$p$;
  raise notice 'STEP17_STORAGE_APPLIED: 5 permission-based storage.objects policies (owner column: %).', v_owner;
exception when insufficient_privilege then
  raise notice 'STEP17_STORAGE_NOTICE: storage policies skipped under role % — legacy role policies still apply; apply the 5 policies in 00_README step 17B.', current_user;
end $$;

-- ── 5. CONSENT HARDENING + CONFIGURATION ─────────────────────────────────────
-- Clients may no longer choose id / created_at on consent records.
revoke insert on table public.cookie_consent_logs from anon, authenticated;
grant insert (session_id, user_id, policy_version, necessary, functional, analytics, marketing, action)
  on table public.cookie_consent_logs to anon, authenticated;

create table if not exists public.consent_policy_settings (
  id integer primary key default 1 check (id = 1),
  cookie_policy_version text not null default '2026-11-26.v1' check (cookie_policy_version ~ '^[0-9A-Za-z._-]{3,64}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.consent_policy_settings (id) values (1) on conflict (id) do nothing;
alter table public.consent_policy_settings enable row level security;
revoke all on table public.consent_policy_settings from public, anon, authenticated;
grant select (id, cookie_policy_version, updated_at) on table public.consent_policy_settings to anon, authenticated;
grant all on table public.consent_policy_settings to postgres, service_role;
drop policy if exists consent_policy_public_read on public.consent_policy_settings;
create policy consent_policy_public_read on public.consent_policy_settings for select using (true);

create or replace function public.admin_update_consent_policy(p_version text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_old text;
begin
  if not public.has_admin_permission('security', 'manage') then
    raise exception 'Permission denied: security.manage is required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_version is null or p_version !~ '^[0-9A-Za-z._-]{3,64}$' then
    raise exception 'Version must be 3–64 characters (letters, digits, dot, underscore, hyphen).' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'A reason of at least 5 characters is required.' using errcode = '22023';
  end if;
  select cookie_policy_version into v_old from public.consent_policy_settings where id = 1 for update;
  if v_old = p_version then
    raise exception 'That is already the current version.' using errcode = '22023';
  end if;
  update public.consent_policy_settings set cookie_policy_version = p_version, updated_at = now(), updated_by = auth.uid() where id = 1;
  perform public._audit('consent_policy_version_changed', 'consent_policy_settings', '1', 'success',
                        jsonb_build_object('old', v_old, 'new', p_version, 'reason', left(p_reason, 500)));
  return jsonb_build_object('ok', true, 'version', p_version);
end;
$$;

create or replace function public.get_consent_stats(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when not public.has_admin_permission('security', 'view') then null else (
    select jsonb_build_object(
      'days', least(greatest(coalesce(p_days, 30), 1), 365),
      'total', count(*),
      'accept_all', count(*) filter (where action = 'accept_all'),
      'reject_optional', count(*) filter (where action = 'reject_optional'),
      'custom', count(*) filter (where action = 'custom'),
      'withdraw', count(*) filter (where action = 'withdraw'),
      'functional_on', count(*) filter (where functional),
      'analytics_on', count(*) filter (where analytics),
      'marketing_on', count(*) filter (where marketing),
      'current_version', (select cookie_policy_version from public.consent_policy_settings where id = 1)
    )
    from public.cookie_consent_logs
    where created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365))
  ) end;
$$;

revoke all on function public.admin_update_consent_policy(text, text) from public, anon;
grant execute on function public.admin_update_consent_policy(text, text) to authenticated;
revoke all on function public.get_consent_stats(integer) from public, anon;
grant execute on function public.get_consent_stats(integer) to authenticated;

-- ── 6. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
begin
  if (select count(*) from pg_policies where schemaname = 'public' and policyname like '%\_perm\_%' escape '\') <> 58 then
    raise exception 'ABORTED (step 17): expected exactly 58 permission policies, found %.',
      (select count(*) from pg_policies where schemaname = 'public' and policyname like '%\_perm\_%' escape '\');
  end if;
  -- Publish triggers: 9, row-level BEFORE INSERT OR UPDATE (all columns), bound to the right function.
  if (select count(*) from pg_trigger t
      where t.tgname like 'trg\_%\_publish\_perm' escape '\'
        and t.tgfoid = 'public.fn_require_publish_permission()'::regprocedure
        and not t.tgisinternal
        and (t.tgtype & 1) = 1 and (t.tgtype & 2) = 2      -- ROW, BEFORE
        and (t.tgtype & 4) = 4 and (t.tgtype & 16) = 16    -- INSERT, UPDATE
        and pg_get_triggerdef(t.oid) not like '%UPDATE OF%') <> 9 then  -- every column, not UPDATE OF
    raise exception 'ABORTED (step 17): the 9 publish-permission triggers are missing or malformed.';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_tgz_replace_resets_consent'
                 and tgrelid = 'public.trek_group_pictures'::regclass) then
    raise exception 'ABORTED (step 17): replacement consent-reset trigger missing.';
  end if;
  if has_column_privilege('anon', 'public.cookie_consent_logs', 'created_at', 'INSERT') then
    raise exception 'ABORTED (step 17): anon can still set consent created_at.';
  end if;
  if (select count(*) from public.treks) <> 28 then
    raise exception 'ABORTED (step 17): expected 28 treks.';
  end if;
  raise notice 'STEP17_MIGRATION_COMMITTED (% permission policies, publish/approve triggers, consent hardening).',
    (select count(*) from pg_policies where schemaname = 'public' and policyname like '%\_perm\_%' escape '\');
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only):
--   Drop every policy named <table>_perm_select/_insert/_update/_delete (legacy
--   role policies remain and keep working), e.g.:
--     do $$ declare r record; begin for r in select tablename, policyname from pg_policies
--       where schemaname = 'public' and policyname like '%\_perm\_%' escape '\' loop
--       execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop; end $$;
--   ORDER: roll back 18 first if it ran (it does not depend on 17). Do this BEFORE rolling back 16/15:
--   these policies call has_admin_permission(), so step 15 cannot drop it while they exist.
--   drop trigger trg_<table>_publish_perm on each of the 9 tables; drop trigger trg_bookings_approval_perm on public.bookings;
--   drop trigger trg_tgp_permission_guard on public.trek_group_pictures;
--   drop trigger trg_tgz_replace_resets_consent on public.trek_group_pictures;
--   drop function public.fn_require_publish_permission(), public.fn_require_booking_approval(),
--     public.fn_tgp_permission_guard(), public.fn_tgp_replace_resets_consent();
--   Re-run moderate_trek_review / admin_delete_trek_review from step 12 and
--   can_view_group_picture / list_visible_group_pictures from step 13.
--   As the storage owner: drop policy "Group pictures perm insert", "Group pictures perm read",
--     "Group pictures perm delete", "Images perm insert", "Images perm delete" on storage.objects;
--   then drop function public.group_picture_path_in_use(text);
--   grant insert on table public.cookie_consent_logs to anon, authenticated;   (re-opens client created_at)
--   drop function public.admin_update_consent_policy(text, text), public.get_consent_stats(integer);
--   drop table public.consent_policy_settings;
-- ============================================================================
