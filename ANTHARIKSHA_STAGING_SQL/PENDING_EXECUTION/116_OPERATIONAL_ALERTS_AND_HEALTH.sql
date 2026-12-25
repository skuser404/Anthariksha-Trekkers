-- =============================================================================
-- STEP 116 — Operational Alert Deduplication, Triggers & Health Snapshot RPC
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : Step 68 (`public.staff_notifications`), `public.testimonials`,
--                 `public.trek_group_pictures`, admin auth helpers.
-- VERIFY        : 116V_OPERATIONAL_ALERTS_AND_HEALTH_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/116R_OPERATIONAL_ALERTS_AND_HEALTH_ROLLBACK.sql
--
-- PURPOSE (reuses existing Step 68 tables — ZERO duplicate tables created):
--   1. Adds nullable `dedup_key` column + partial unique index on
--      `public.staff_notifications` to prevent duplicate alert spam.
--   2. Adds PII-free server-side triggers (guarded by to_regclass checks) for:
--        - pending customer review submission -> staff_notifications ('review_pending')
--        - new group photo upload             -> staff_notifications ('group_photo_new')
--        - failed payment gateway order       -> staff_notifications ('payment_failure')
--   3. Adds read-only staff-scoped RPC `public.admin_system_health_snapshot()`
--      returning live aggregate operational counts & latest backup timestamp
--      (zero customer PII, zero secrets, never claims green without real queries).
-- =============================================================================

begin;

-- 0. Staging identity gate (7-marker Production abort)
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 116, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
  if pg_catalog.to_regclass('public.staff_notifications') is null then
    raise exception 'ABORTED (step 116, zero changes): public.staff_notifications missing. Run Step 68 first.';
  end if;
end $$;

-- 1. Extend existing Step 68 public.staff_notifications with deduplication key
alter table public.staff_notifications
  add column if not exists dedup_key text;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint where conname = 'staff_notifications_dedup_key_chk'
  ) then
    alter table public.staff_notifications
      add constraint staff_notifications_dedup_key_chk
      check (dedup_key is null or char_length(btrim(dedup_key)) between 4 and 160);
  end if;
end $$;

create unique index if not exists staff_notifications_dedup_uidx
  on public.staff_notifications (dedup_key)
  where dedup_key is not null;

-- 2. Deduplicated PII-free staff alert helper (reuses existing table)
create or replace function public._notify_staff_dedup(
  p_dedup_key text,
  p_kind text,
  p_title text,
  p_body text default null,
  p_severity text default 'info',
  p_entity_type text default null,
  p_entity_id text default null,
  p_module text default 'bookings',
  p_action text default 'view'
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  insert into public.staff_notifications (
    dedup_key, kind, severity, title, body, permission_module, permission_action, entity_type, entity_id
  )
  values (
    left(nullif(btrim(p_dedup_key), ''), 160),
    p_kind,
    case when p_severity in ('info', 'action', 'warning', 'critical') then p_severity else 'info' end,
    left(btrim(p_title), 160),
    left(p_body, 600),
    coalesce(p_module, 'bookings'),
    coalesce(p_action, 'view'),
    p_entity_type,
    left(p_entity_id, 80)
  )
  on conflict (dedup_key) where dedup_key is not null do nothing;
end;
$$;

revoke all on function public._notify_staff_dedup(text, text, text, text, text, text, text, text, text) from public, anon, authenticated;

-- 3. Trigger: new pending review -> staff notification (no reviewer email/phone)
create or replace function public.fn_testimonials_notify_pending()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.moderation_status = 'pending' then
    perform public._notify_staff_dedup(
      'review_pending:' || new.id::text,
      'review_pending',
      'New customer review awaiting approval',
      'A traveller review was submitted for trek ' || coalesce(new.trek_id, 'general') || '.',
      'action',
      'testimonials',
      new.id::text,
      'reviews',
      'view'
    );
  end if;
  return new;
end;
$$;

revoke all on function public.fn_testimonials_notify_pending() from public, anon, authenticated;

do $$
begin
  if pg_catalog.to_regclass('public.testimonials') is not null then
    drop trigger if exists trg_testimonials_notify_pending on public.testimonials;
    create trigger trg_testimonials_notify_pending
      after insert on public.testimonials
      for each row execute procedure public.fn_testimonials_notify_pending();
  end if;
end $$;

-- 4. Trigger: new group photo upload -> staff notification (no private paths)
create or replace function public.fn_group_pictures_notify_new()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public._notify_staff_dedup(
    'group_photo_new:' || new.id::text,
    'group_photo_new',
    'New trek group photo uploaded',
    'Verify batch link and participant consent before publishing for trek ' || coalesce(new.trek_id, 'unknown') || '.',
    'info',
    'trek_group_pictures',
    new.id::text,
    'group_pictures',
    'view'
  );
  return new;
end;
$$;

revoke all on function public.fn_group_pictures_notify_new() from public, anon, authenticated;

do $$
begin
  if pg_catalog.to_regclass('public.trek_group_pictures') is not null then
    drop trigger if exists trg_group_pictures_notify_new on public.trek_group_pictures;
    create trigger trg_group_pictures_notify_new
      after insert on public.trek_group_pictures
      for each row execute procedure public.fn_group_pictures_notify_new();
  end if;
end $$;

-- 5. Trigger: payment gateway failure / needs_review -> critical staff notification
create or replace function public.fn_payment_orders_notify_failure()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.status in ('failed', 'needs_review')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public._notify_staff_dedup(
      'payment_failure:' || new.id::text || ':' || new.status,
      'payment_failure',
      case when new.status = 'needs_review' then 'Payment order flagged for review' else 'Online payment order failed' end,
      'Check payment gateway reconciliation for order status ' || new.status || '.',
      case when new.status = 'needs_review' then 'critical' else 'warning' end,
      'payment_gateway_orders',
      new.id::text,
      'finance',
      'view'
    );
  end if;
  return new;
end;
$$;

revoke all on function public.fn_payment_orders_notify_failure() from public, anon, authenticated;

do $$
begin
  if pg_catalog.to_regclass('public.payment_gateway_orders') is not null then
    drop trigger if exists trg_payment_orders_notify_failure on public.payment_gateway_orders;
    create trigger trg_payment_orders_notify_failure
      after insert or update of status on public.payment_gateway_orders
      for each row execute procedure public.fn_payment_orders_notify_failure();
  end if;
end $$;

-- 6. Read-only operational health & counts RPC (staff-only, zero PII, zero secrets)
create or replace function public.admin_system_health_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_pending_reviews integer := null;
  v_approved_reviews integer := null;
  v_pending_photos integer := null;
  v_published_photos integer := null;
  v_open_incidents integer := null;
  v_failed_payments integer := null;
  v_last_backup_at timestamptz := null;
  v_backup_count integer := null;
  v_upcoming_departures integer := null;
  v_has_deleted_at boolean := false;
begin
  if not public.has_admin_role(null) then
    raise exception 'Authorized staff access required.' using errcode = '42501';
  end if;

  if pg_catalog.to_regclass('public.testimonials') is not null then
    select exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = pg_catalog.to_regclass('public.testimonials')
        and attname = 'deleted_at' and not attisdropped
    ) into v_has_deleted_at;

    if v_has_deleted_at then
      execute 'select count(*) filter (where moderation_status = ''pending'' and deleted_at is null), ' ||
              'count(*) filter (where moderation_status = ''approved'' and deleted_at is null) ' ||
              'from public.testimonials'
        into v_pending_reviews, v_approved_reviews;
    else
      execute 'select count(*) filter (where moderation_status = ''pending''), ' ||
              'count(*) filter (where moderation_status = ''approved'') ' ||
              'from public.testimonials'
        into v_pending_reviews, v_approved_reviews;
    end if;
  end if;

  if pg_catalog.to_regclass('public.trek_group_pictures') is not null then
    select count(*) filter (where moderation_status = 'pending' or publication_status <> 'published'),
           count(*) filter (where publication_status = 'published' and moderation_status = 'approved')
      into v_pending_photos, v_published_photos
      from public.trek_group_pictures;
  end if;

  if pg_catalog.to_regclass('public.security_incidents') is not null then
    select count(*) into v_open_incidents
      from public.security_incidents
      where stage <> 'closed';
  end if;

  if pg_catalog.to_regclass('public.payment_gateway_orders') is not null then
    select count(*) into v_failed_payments
      from public.payment_gateway_orders
      where status in ('failed', 'needs_review')
        and created_at >= now() - interval '7 days';
  end if;

  if pg_catalog.to_regclass('public.backup_records') is not null then
    select max(created_at), count(*) into v_last_backup_at, v_backup_count
      from public.backup_records;
  end if;

  if pg_catalog.to_regclass('public.trek_departures') is not null then
    select count(*) into v_upcoming_departures
      from public.trek_departures
      where start_date >= current_date
        and start_date <= current_date + 30;
  end if;

  return jsonb_build_object(
    'ok', true,
    'checked_at', now(),
    'pending_reviews', v_pending_reviews,
    'approved_reviews', v_approved_reviews,
    'pending_group_photos', v_pending_photos,
    'published_group_photos', v_published_photos,
    'open_security_incidents', v_open_incidents,
    'failed_payments_7d', v_failed_payments,
    'upcoming_departures_30d', v_upcoming_departures,
    'last_backup_at', v_last_backup_at,
    'backup_manifest_count', v_backup_count
  );
end;
$$;

revoke all on function public.admin_system_health_snapshot() from public, anon;
grant execute on function public.admin_system_health_snapshot() to authenticated;

notify pgrst, 'reload schema';

commit;
