-- =============================================================================
-- STEP 102A — Minimal Function-Only Runtime Patch (Remove Fatal `chr(0)`)
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- WHEN TO RUN   : Run ONCE on Staging BEFORE running 102V.
-- WHY NEEDED    : PostgreSQL forbids NUL bytes inside TEXT and raises:
--                   ERROR 54000: null character not permitted
--                 whenever pg_catalog.chr(0) is called at runtime.
--                 The previously executed Step 102 created fn_ops_evidence_plan_id
--                 with `pg_catalog.strpos(p_name, pg_catalog.chr(0)) > 0`, which
--                 passes CREATE FUNCTION parsing but crashes every invocation.
-- SAFETY        : Does NOT rerun migration 102, does NOT modify buckets,
--                 storage policies, or table rows. Replaces only the pure
--                 path-parser helper function inside an atomic transaction.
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
    raise exception 'ABORTED (step 102A, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

create or replace function public.fn_ops_evidence_plan_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_parts text[];
begin
  if p_name is null or pg_catalog.btrim(p_name) = '' then
    return null;
  end if;

  -- Note: PostgreSQL TEXT natively forbids NUL bytes (ERROR 54000/22021), so
  -- pg_catalog.chr(0) must NOT be called inside a TEXT helper function.
  -- Reject leading slash, backslash (chr 92), double slash, and LF/CR (chr 10/13).
  if pg_catalog.left(p_name, 1) = '/'
     or pg_catalog.strpos(p_name, pg_catalog.chr(92)) > 0
     or pg_catalog.strpos(p_name, '//') > 0
     or pg_catalog.strpos(p_name, pg_catalog.chr(10)) > 0
     or pg_catalog.strpos(p_name, pg_catalog.chr(13)) > 0 then
    return null;
  end if;

  v_parts := pg_catalog.string_to_array(p_name, '/');
  if coalesce(pg_catalog.array_length(v_parts, 1), 0) <> 3 then
    return null;
  end if;

  if v_parts[1] <> 'plans' then
    return null;
  end if;

  if v_parts[3] is null
     or pg_catalog.btrim(v_parts[3]) = ''
     or pg_catalog.btrim(v_parts[3]) <> v_parts[3]
     or v_parts[3] in ('.', '..') then
    return null;
  end if;

  -- Procedural IF guarantees ::uuid is never evaluated for invalid strings.
  if v_parts[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_parts[2]::uuid;
  end if;

  return null;
end;
$$;

revoke all on function public.fn_ops_evidence_plan_id(text) from public, anon;
grant execute on function public.fn_ops_evidence_plan_id(text) to authenticated;

commit;
