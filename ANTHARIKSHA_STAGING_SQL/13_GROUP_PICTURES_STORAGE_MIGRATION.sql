-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 13_GROUP_PICTURES_STORAGE_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 12 committed
-- PURPOSE        : Trek group pictures with a consent-gated publication workflow.
--
-- DATA MODEL DECISIONS (from the existing schema):
--   * treks.id is TEXT  -> trek_id text FK.
--   * A batch entity EXISTS (public.batches: id uuid, trek_id, start_date,
--     end_date) -> optional batch_id FK; a trigger enforces batch.trek_id = trek_id.
--   * bookings carry trek_id + trek_date (no batch_id) -> participants are matched
--     on trek_id + trek_date, so trek_date is stored on the picture (copied from
--     the batch's start_date when a batch is chosen and no date is given).
--
-- PRIVACY MODEL:
--   * Images live in a PRIVATE bucket `group-pictures`. No public URLs exist.
--   * Visitors receive short-lived signed URLs, and Storage only signs objects
--     whose row is published AND approved AND has recorded participant consent.
--   * Optional `share_with_participants`: signed-in customers with a confirmed
--     booking for the same trek_id + trek_date can view an APPROVED picture
--     before it is public (unless consent was withdrawn).
--   * Content admins (super_admin, content_admin) manage everything.
--   * A CHECK constraint makes "published without approval + consent" impossible.
--
-- STORAGE NOTE   : storage.objects / storage.buckets may be owned by
--                  supabase_storage_admin. Section 6 is wrapped so the table part
--                  still commits; if it emits STEP13_STORAGE_NOTICE, apply the
--                  same bucket settings + 4 policies in Dashboard → Storage
--                  (exact SQL is repeated in 00_README_EXECUTION_GUIDE.md).
-- ROLLBACK       : See the ROLLBACK block at the end of this file (manual).
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.get_trek_rating_summary(text)') is null then
    raise exception 'ABORTED (step 13, zero changes): run 12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql first.';
  end if;
  if to_regclass('public.batches') is null or to_regclass('public.bookings') is null or to_regclass('public.treks') is null then
    raise exception 'ABORTED (step 13, zero changes): treks/batches/bookings missing.';
  end if;
end $$;

-- ── 1. TABLE ─────────────────────────────────────────────────────────────────
create table if not exists public.trek_group_pictures (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete restrict,
  batch_id uuid references public.batches(id) on delete set null,
  trek_date date,
  storage_bucket text not null default 'group-pictures',
  storage_path text not null,
  mime_type text not null,
  file_size_bytes integer not null,
  width integer not null,
  height integer not null,
  caption text,
  description text,
  uploaded_by uuid references auth.users(id) on delete set null default auth.uid(),
  moderation_status text not null default 'pending',
  moderation_reason text,
  moderated_by uuid references auth.users(id) on delete set null,
  moderated_at timestamptz,
  consent_status text not null default 'not_recorded',
  consent_notes text,
  consent_recorded_by uuid references auth.users(id) on delete set null,
  consent_recorded_at timestamptz,
  share_with_participants boolean not null default false,
  publication_status text not null default 'private',
  published_at timestamptz,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trek_group_pictures_bucket_chk check (storage_bucket = 'group-pictures'),
  constraint trek_group_pictures_path_uq unique (storage_path),
  constraint trek_group_pictures_path_chk check (
    storage_path ~ '^group/[a-z0-9_-]{1,80}/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ),
  constraint trek_group_pictures_mime_chk check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  constraint trek_group_pictures_ext_mime_chk check (
    (mime_type = 'image/jpeg' and storage_path like '%.jpg')
    or (mime_type = 'image/png' and storage_path like '%.png')
    or (mime_type = 'image/webp' and storage_path like '%.webp')
  ),
  constraint trek_group_pictures_size_chk check (file_size_bytes between 1 and 5242880),
  constraint trek_group_pictures_dims_chk check (width between 200 and 10000 and height between 200 and 10000),
  constraint trek_group_pictures_caption_chk check (caption is null or char_length(caption) <= 160),
  constraint trek_group_pictures_desc_chk check (description is null or char_length(description) <= 1000),
  constraint trek_group_pictures_reason_chk check (moderation_reason is null or char_length(moderation_reason) <= 500),
  constraint trek_group_pictures_consent_notes_chk check (consent_notes is null or char_length(consent_notes) <= 500),
  constraint trek_group_pictures_moderation_chk check (moderation_status in ('pending', 'approved', 'rejected')),
  constraint trek_group_pictures_consent_chk check (consent_status in ('not_recorded', 'all_participants_consented', 'withdrawn')),
  constraint trek_group_pictures_publication_chk check (publication_status in ('private', 'published')),
  constraint trek_group_pictures_publish_gate_chk check (
    publication_status <> 'published'
    or (moderation_status = 'approved' and consent_status = 'all_participants_consented')
  )
);

comment on table public.trek_group_pictures is
  'Trek group photographs. Private by default; public only when approved AND all participants consented AND published.';

create index if not exists trek_group_pictures_trek_idx
  on public.trek_group_pictures (trek_id, trek_date desc, display_order);
create index if not exists trek_group_pictures_public_idx
  on public.trek_group_pictures (trek_id)
  where publication_status = 'published';
create index if not exists trek_group_pictures_batch_idx
  on public.trek_group_pictures (batch_id) where batch_id is not null;

alter table public.trek_group_pictures enable row level security;

-- ── 2. GUARD TRIGGER ─────────────────────────────────────────────────────────
create or replace function public.fn_trek_group_pictures_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_batch record;
  v_uid uuid := auth.uid();
begin
  new.updated_at := now();

  if new.batch_id is not null then
    select b.trek_id, b.start_date into v_batch from public.batches b where b.id = new.batch_id;
    if not found then
      raise exception 'Selected batch does not exist.' using errcode = '23503';
    end if;
    if v_batch.trek_id <> new.trek_id then
      raise exception 'Selected batch belongs to a different trek.' using errcode = '22023';
    end if;
    if new.trek_date is null then
      new.trek_date := v_batch.start_date;
    end if;
  end if;

  -- Path must live under this trek's folder.
  if split_part(new.storage_path, '/', 2) <> lower(new.trek_id) then
    raise exception 'Storage path must be inside group/<trek_id>/.' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.uploaded_by := coalesce(v_uid, new.uploaded_by);
    new.moderation_status := 'pending';
    new.publication_status := 'private';
    new.published_at := null;
    new.moderated_by := null;
    new.moderated_at := null;
  else
    -- Replacing the image file sends it back through moderation and makes it private.
    if new.storage_path is distinct from old.storage_path then
      new.moderation_status := 'pending';
      new.publication_status := 'private';
      new.published_at := null;
      new.moderation_reason := 'Image replaced — awaiting re-review';
    end if;
    if new.moderation_status is distinct from old.moderation_status then
      new.moderated_by := v_uid;
      new.moderated_at := now();
    end if;
    if new.consent_status is distinct from old.consent_status then
      new.consent_recorded_by := v_uid;
      new.consent_recorded_at := now();
    end if;
  end if;

  -- Withdrawn consent or rejection always forces the picture private.
  if new.consent_status = 'withdrawn' or new.moderation_status <> 'approved' then
    new.publication_status := 'private';
  end if;

  if new.publication_status = 'published' and new.consent_status <> 'all_participants_consented' then
    raise exception 'Record that all identifiable participants consented before publishing this picture.' using errcode = '22023';
  end if;

  if new.publication_status = 'published' and (tg_op = 'INSERT' or old.publication_status <> 'published') then
    new.published_at := now();
  elsif new.publication_status = 'private' then
    new.published_at := null;
  end if;

  return new;
end;
$$;

revoke all on function public.fn_trek_group_pictures_guard() from public, anon, authenticated;

drop trigger if exists trg_trek_group_pictures_guard on public.trek_group_pictures;
create trigger trg_trek_group_pictures_guard
  before insert or update on public.trek_group_pictures
  for each row execute function public.fn_trek_group_pictures_guard();

-- ── 3. AUDIT TRIGGER ─────────────────────────────────────────────────────────
create or replace function public.fn_trek_group_pictures_audit()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row record;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_row := old; v_action := 'group_picture_deleted';
  elsif tg_op = 'INSERT' then
    v_row := new; v_action := 'group_picture_uploaded';
  else
    v_row := new;
    if new.storage_path is distinct from old.storage_path then
      v_action := 'group_picture_replaced';
    elsif new.moderation_status is distinct from old.moderation_status
       or new.publication_status is distinct from old.publication_status
       or new.consent_status is distinct from old.consent_status
       or new.share_with_participants is distinct from old.share_with_participants then
      v_action := 'group_picture_status_changed';
    else
      return new; -- caption/description/order edits are not audited
    end if;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (auth.uid(), v_action, 'trek_group_pictures', v_row.id::text,
    jsonb_build_object(
      'trek_id', v_row.trek_id,
      'trek_date', v_row.trek_date,
      'storage_path', v_row.storage_path,
      'old_storage_path', case when tg_op = 'UPDATE' then old.storage_path end,
      'moderation_status', case when tg_op <> 'DELETE' then new.moderation_status end,
      'publication_status', case when tg_op <> 'DELETE' then new.publication_status end,
      'consent_status', case when tg_op <> 'DELETE' then new.consent_status end,
      'reason', case when tg_op <> 'DELETE' then new.moderation_reason end
    ));

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.fn_trek_group_pictures_audit() from public, anon, authenticated;

drop trigger if exists trg_trek_group_pictures_audit on public.trek_group_pictures;
create trigger trg_trek_group_pictures_audit
  after insert or update or delete on public.trek_group_pictures
  for each row execute function public.fn_trek_group_pictures_audit();

-- ── 4. ACCESS RULE (single source of truth for table + Storage) ──────────────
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
        or public.has_admin_role(array['super_admin', 'content_admin'])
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

revoke all on function public.can_view_group_picture(text) from public;
grant execute on function public.can_view_group_picture(text) to anon, authenticated;

-- Public / participant listing with safe columns only.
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
        or not public.has_admin_role(array['super_admin', 'content_admin']) -- admins use the admin view
      )
    order by g.trek_date desc nulls last, g.display_order, g.created_at desc
    limit least(greatest(coalesce(p_limit, 48), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

revoke all on function public.list_visible_group_pictures(text, integer, integer) from public;
grant execute on function public.list_visible_group_pictures(text, integer, integer) to anon, authenticated;

-- ── 5. TABLE POLICIES & GRANTS ───────────────────────────────────────────────
drop policy if exists tgp_admin_select on public.trek_group_pictures;
create policy tgp_admin_select on public.trek_group_pictures
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists tgp_admin_insert on public.trek_group_pictures;
create policy tgp_admin_insert on public.trek_group_pictures
  for insert to authenticated
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists tgp_admin_update on public.trek_group_pictures;
create policy tgp_admin_update on public.trek_group_pictures
  for update to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

drop policy if exists tgp_admin_delete on public.trek_group_pictures;
create policy tgp_admin_delete on public.trek_group_pictures
  for delete to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']));

-- Step 09 removed default grants for new tables: grant explicitly.
revoke all on table public.trek_group_pictures from public, anon;
grant select, insert, update, delete on table public.trek_group_pictures to authenticated;
grant all on table public.trek_group_pictures to postgres, service_role;

-- ── 6. STORAGE: PRIVATE BUCKET + POLICIES (non-fatal if not storage owner) ───
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('group-pictures', 'group-pictures', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update
    set public = false,
        file_size_limit = 5242880,
        allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

  execute 'drop policy if exists "Group pictures read" on storage.objects';
  execute $p$create policy "Group pictures read" on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'group-pictures' and public.can_view_group_picture(name))$p$;

  execute 'drop policy if exists "Group pictures admin insert" on storage.objects';
  execute $p$create policy "Group pictures admin insert" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'group-pictures'
      and public.has_admin_role(array['super_admin', 'content_admin'])
      and name ~ '^group/[a-z0-9_-]{1,80}/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    )$p$;

  execute 'drop policy if exists "Group pictures admin update" on storage.objects';
  execute $p$create policy "Group pictures admin update" on storage.objects
    for update to authenticated
    using (bucket_id = 'group-pictures' and public.has_admin_role(array['super_admin', 'content_admin']))
    with check (bucket_id = 'group-pictures' and public.has_admin_role(array['super_admin', 'content_admin']))$p$;

  execute 'drop policy if exists "Group pictures admin delete" on storage.objects';
  execute $p$create policy "Group pictures admin delete" on storage.objects
    for delete to authenticated
    using (bucket_id = 'group-pictures' and public.has_admin_role(array['super_admin', 'content_admin']))$p$;

  -- Existing public image buckets: re-assert the hardened limits (idempotent).
  update storage.buckets
  set file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id in ('trek-images', 'gallery-images', 'hero-images');

  raise notice 'STEP13_STORAGE_APPLIED: private bucket group-pictures + 4 storage.objects policies.';
exception when insufficient_privilege then
  raise notice 'STEP13_STORAGE_NOTICE: storage changes skipped under role % — apply them via Dashboard → Storage (see 00_README_EXECUTION_GUIDE.md, step 13B).', current_user;
end $$;

-- ── 7. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.trek_group_pictures'::regclass) then
    raise exception 'ABORTED (step 13): RLS is not enabled on trek_group_pictures.';
  end if;
  if has_table_privilege('anon', 'public.trek_group_pictures', 'SELECT')
     or has_table_privilege('anon', 'public.trek_group_pictures', 'INSERT') then
    raise exception 'ABORTED (step 13): anon holds direct privileges on trek_group_pictures.';
  end if;
  if not has_function_privilege('anon', 'public.list_visible_group_pictures(text,integer,integer)', 'EXECUTE') then
    raise exception 'ABORTED (step 13): anon cannot execute list_visible_group_pictures.';
  end if;
  raise notice 'STEP13_MIGRATION_COMMITTED (trek_group_pictures + consent gate + audit).';
end $$;

commit;

-- Summary readout
select
  (select count(*) from public.trek_group_pictures) as group_pictures_total,
  (select count(*) from public.treks) as treks_preserved,
  (select public from storage.buckets where id = 'group-pictures') as group_bucket_is_public_should_be_false;

-- ============================================================================
-- ROLLBACK (manual — Staging only; removes the feature, not other data):
--   1. Export rows first:  select * from public.trek_group_pictures;
--   2. Delete objects in bucket group-pictures via Dashboard → Storage (or keep).
--   3. drop policy if exists "Group pictures read" on storage.objects;
--      drop policy if exists "Group pictures admin insert" on storage.objects;
--      drop policy if exists "Group pictures admin update" on storage.objects;
--      drop policy if exists "Group pictures admin delete" on storage.objects;
--   4. drop table if exists public.trek_group_pictures;
--      drop function if exists public.list_visible_group_pictures(text, integer, integer),
--        public.can_view_group_picture(text), public.fn_trek_group_pictures_audit(),
--        public.fn_trek_group_pictures_guard();
--   5. delete from storage.buckets where id = 'group-pictures';  (only once empty)
-- ============================================================================
