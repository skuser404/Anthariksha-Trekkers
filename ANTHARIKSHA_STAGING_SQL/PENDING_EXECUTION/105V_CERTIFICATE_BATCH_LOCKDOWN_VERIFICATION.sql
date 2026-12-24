-- =============================================================================
-- STEP 105V — Read-Only Certificate Batch Lockdown Verification
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

with checks as (
  select
    '01_staging_identity'::text as check_name,
    '0 of 7 Production marker tables'::text as expected,
    pg_catalog.format('%s of 7 present', count(*) filter (where pg_catalog.to_regclass('public.' || t) is not null)::text) as actual,
    count(*) filter (where pg_catalog.to_regclass('public.' || t) is not null) = 0 as ok
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t

  union all

  select
    '02_status_update_revoked',
    'authenticated cannot UPDATE status/approved_by/approved_at/dispatched_at directly',
    pg_catalog.format(
      'status=%s, approved_by=%s, approved_at=%s, dispatched_at=%s',
      pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'status', 'UPDATE')::text,
      pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'approved_by', 'UPDATE')::text,
      pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'approved_at', 'UPDATE')::text,
      pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'dispatched_at', 'UPDATE')::text
    ),
    not pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'status', 'UPDATE')
      and not pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'approved_by', 'UPDATE')
      and not pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'approved_at', 'UPDATE')
      and not pg_catalog.has_column_privilege('authenticated', 'public.certificate_batches', 'dispatched_at', 'UPDATE')

  union all

  select
    '03_approval_guard_trigger',
    'trg_certificate_batches_approval_guard present',
    case when exists (
      select 1 from pg_catalog.pg_trigger
      where tgrelid = pg_catalog.to_regclass('public.certificate_batches')
        and tgname = 'trg_certificate_batches_approval_guard'
        and not tgisinternal
    ) then 'present' else 'missing' end,
    exists (
      select 1 from pg_catalog.pg_trigger
      where tgrelid = pg_catalog.to_regclass('public.certificate_batches')
        and tgname = 'trg_certificate_batches_approval_guard'
        and not tgisinternal
    )

  union all

  select
    '04_review_id_fk_present',
    'certificate_batch_items_review_id_fkey exists',
    case when exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = pg_catalog.to_regclass('public.certificate_batch_items')
        and conname = 'certificate_batch_items_review_id_fkey'
    ) then 'present' else 'missing' end,
    exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = pg_catalog.to_regclass('public.certificate_batch_items')
        and conname = 'certificate_batch_items_review_id_fkey'
    )

  union all

  select
    '05_approve_rpc_validates_email',
    'admin_approve_certificate_batch checks recipient_email and sets anth.cert_batch_rpc',
    coalesce((
      select pg_catalog.format(
        'email_chk=%s, rpc_flag=%s',
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'recipient_email') > 0)::text,
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'anth.cert_batch_rpc') > 0)::text
      )
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.admin_approve_certificate_batch(uuid,text)')
    ), 'missing'),
    coalesce((
      select pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'recipient_email') > 0
        and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'anth.cert_batch_rpc') > 0
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.admin_approve_certificate_batch(uuid,text)')
    ), false)

  union all

  select
    '06_items_guard_blocks_move_to_approved',
    'trg_certificate_batch_items_approval_guard present and checks new.batch_id on UPDATE',
    coalesce((
      select pg_catalog.format(
        'trigger=%s, new_batch_chk=%s',
        exists (
          select 1 from pg_catalog.pg_trigger
          where tgrelid = pg_catalog.to_regclass('public.certificate_batch_items')
            and tgname = 'trg_certificate_batch_items_approval_guard'
            and not tgisinternal
        )::text,
        (pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'v_new_parent_status') > 0)::text
      )
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.fn_certificate_batch_items_approval_guard()')
    ), 'missing'),
    coalesce((
      select exists (
          select 1 from pg_catalog.pg_trigger
          where tgrelid = pg_catalog.to_regclass('public.certificate_batch_items')
            and tgname = 'trg_certificate_batch_items_approval_guard'
            and not tgisinternal
        )
        and pg_catalog.strpos(pg_catalog.pg_get_functiondef(p.oid), 'v_new_parent_status') > 0
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.fn_certificate_batch_items_approval_guard()')
    ), false)
)
select check_name, expected, actual, ok from checks order by check_name;
