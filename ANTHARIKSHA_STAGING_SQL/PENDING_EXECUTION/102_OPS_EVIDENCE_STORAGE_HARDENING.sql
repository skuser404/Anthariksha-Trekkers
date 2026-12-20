-- =============================================================================
-- STEP 102 — Hardening Private `ops-evidence` Storage Policies (F-SEC-04)
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR MANUAL OWNER REVIEW & EXECUTION — DO NOT AUTO-RUN.
-- DEPENDS ON    : Step 99 committed and verified.
-- PREFLIGHT     : 102P_OPS_EVIDENCE_STORAGE_PREFLIGHT.sql (read-only)
-- VERIFY        : 102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql
--
-- REPAIR NOTE (2026-12-20):
--   Fixed two defects found in the initial draft of fn_ops_evidence_plan_id:
--   1. Replaced invalid `pg_catalog.position(pg_catalog.chr(0) in p_name)`
--      (ERROR 42601: syntax error at or near "p_name") with the regular
--      immutable function `pg_catalog.strpos(p_name, pg_catalog.chr(0))`.
--   2. Replaced `p_name like '%\%'` (where '\' is PostgreSQL's default LIKE
--      escape character even under standard_conforming_strings = on) with
--      `pg_catalog.strpos(p_name, pg_catalog.chr(92)) > 0`.
--   3. Also revokes EXECUTE on fn_ops_evidence_plan_id from `anon` explicitly.
--
-- SAFETY:
--   - Runs inside a single atomic transaction (BEGIN ... COMMIT).
--   - Safe on a fresh post-99 database, after a rolled-back failed 102,
--     after 102R fail-closed rollback, or when rerun idempotently.
--   - Never deletes existing storage objects or database rows.
--   - Never weakens existing security policies or modifies unrelated tables.
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.trek_lead_plans') is null
     or to_regclass('public.trek_lead_profiles') is null
     or to_regclass('public.trek_lead_evidence_photos') is null
     or to_regclass('storage.buckets') is null
     or to_regclass('storage.objects') is null
     or to_regprocedure('public.fn_can_manage_trek_operations()') is null
     or to_regprocedure('public.fn_lead_can_access_plan(uuid)') is null then
    raise exception 'ABORTED (step 102, zero changes): Step 99 tables/functions and storage schema must exist first.';
  end if;
end $$;

-- ── 1. SAFE PATH PARSER (NO UNGUARDED UUID CAST, NO TRAVERSAL) ───────────────
-- Matches the exact upload format in src/trekLead/TrekLeadPortal.jsx:
--   plans/<plan_uuid>/<timestamp>-<safeName>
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

-- ── 2. KEEP `ops-evidence` BUCKET STRICTLY PRIVATE (5 MB MAX) ────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ops-evidence',
  'ops-evidence',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- ── 3. STORAGE OBJECT POLICIES (SELECT / INSERT / UPDATE / DELETE) ───────────
-- Note: `to authenticated` ensures `anon` has no matching policy (default deny).
-- CASE guards prevent PostgreSQL from evaluating fn_lead_can_access_plan on NULL.
drop policy if exists ops_evidence_auth_upload on storage.objects;
create policy ops_evidence_auth_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'ops-evidence'
    and (
      public.fn_can_manage_trek_operations()
      or case
        when public.fn_ops_evidence_plan_id(name) is not null
          then public.fn_lead_can_access_plan(public.fn_ops_evidence_plan_id(name))
        else false
      end
    )
  );

drop policy if exists ops_evidence_auth_read on storage.objects;
create policy ops_evidence_auth_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'ops-evidence'
    and (
      public.fn_can_manage_trek_operations()
      or case
        when public.fn_ops_evidence_plan_id(name) is not null
          then public.fn_lead_can_access_plan(public.fn_ops_evidence_plan_id(name))
        else false
      end
    )
  );

drop policy if exists ops_evidence_admin_update on storage.objects;
create policy ops_evidence_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations())
  with check (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

drop policy if exists ops_evidence_admin_delete on storage.objects;
create policy ops_evidence_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

-- ── 4. HARDEN METADATA POINTER INTEGRITY ON `trek_lead_evidence_photos` ──────
alter table public.trek_lead_evidence_photos enable row level security;

drop policy if exists trek_lead_photos_insert on public.trek_lead_evidence_photos;
create policy trek_lead_photos_insert on public.trek_lead_evidence_photos
  for insert to authenticated
  with check (
    public.fn_can_manage_trek_operations()
    or (
      plan_id is not null
      and public.fn_lead_can_access_plan(plan_id)
      and storage_bucket = 'ops-evidence'
      and public.fn_ops_evidence_plan_id(storage_path) = plan_id
    )
  );

drop policy if exists trek_lead_photos_admin_delete on public.trek_lead_evidence_photos;
create policy trek_lead_photos_admin_delete on public.trek_lead_evidence_photos
  for delete to authenticated
  using (public.fn_can_manage_trek_operations());

commit;
