# 60 — Step 102 Corrected Migration Specification

**Date:** 2026-12-20  
**Files:**
- [102_OPS_EVIDENCE_STORAGE_HARDENING.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102_OPS_EVIDENCE_STORAGE_HARDENING.sql)
- [99_TREK_LEAD_OPERATIONS_SUITE.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql) (synced so fresh installs are defect-free)

**Status:** `CODE CORRECTED` | `SQL PARSER VALIDATED` | `OWNER EXECUTION REQUIRED` | `STAGING MIGRATION VERIFIED`: **NO (Pending Owner Run)** | `LOCAL DATABASE TESTED`: **NO (No live PG instance locally)**

---

## 1. Repaired Function: `public.fn_ops_evidence_plan_id(p_name text) returns uuid`

```sql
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

  -- Reject leading slash, backslash (chr 92), double slash, and control chars (NUL/LF/CR).
  if pg_catalog.left(p_name, 1) = '/'
     or pg_catalog.strpos(p_name, pg_catalog.chr(92)) > 0
     or pg_catalog.strpos(p_name, '//') > 0
     or pg_catalog.strpos(p_name, pg_catalog.chr(0)) > 0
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
```

### Why Every Operation Is Safe & Genuinely `IMMUTABLE`
- `pg_catalog.btrim(text)`, `pg_catalog.left(text, int)`, `pg_catalog.strpos(text, text)`, `pg_catalog.chr(int)`, `pg_catalog.string_to_array(text, text)`, `pg_catalog.array_length(anyarray, int)`, `text ~* text`, and `text::uuid` are all pure, deterministic, `IMMUTABLE` built-ins with zero database reads, zero timezone/session dependence, and zero dynamic SQL.
- `search_path = pg_catalog, pg_temp` prevents shadowing attacks.
- **No `SECURITY DEFINER`** is needed because the function parses only its `text` argument.
- **No `pg_catalog.position(... in ...)`** (eliminates `ERROR 42601`).
- **No `LIKE '%\%'`** (eliminates backslash-escape defect using `chr(92)` with `strpos`).
- **No unsafe cast:** `v_parts[2]::uuid` runs inside a procedural `IF` branch only after `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$` matches; invalid inputs return `NULL` without raising exceptions.
- Explicitly revokes `EXECUTE` from both `public` and `anon`; grants only to `authenticated` (required for `storage.objects` RLS evaluation).

---

## 2. Storage Policy Access Matrix (`ops-evidence`)

| Actor | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| --- | :---: | :---: | :---: | :---: |
| Anonymous (`anon`) | DENY | DENY | DENY | DENY |
| Customer (no lead/ops role) | DENY | DENY | DENY | DENY |
| Assigned active Trek Lead (unexpired) | Own plan `plans/<uuid>/<file>` ONLY | Own plan `plans/<uuid>/<file>` ONLY | DENY | DENY |
| Unassigned / expired / inactive Trek Lead | DENY | DENY | DENY | DENY |
| Authorized Operations Manager / Admin (`fn_can_manage_trek_operations()`) | ALLOW | ALLOW | ALLOW | ALLOW |

- Bucket `ops-evidence` stays `public = false`, `file_size_limit = 5242880` (5 MB), `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']`.
- `CASE WHEN public.fn_ops_evidence_plan_id(name) IS NOT NULL THEN public.fn_lead_can_access_plan(...) ELSE false END` prevents PostgreSQL planner reordering from passing `NULL` into `fn_lead_can_access_plan`.
- `public.trek_lead_evidence_photos` keeps RLS enabled; `INSERT` binds `storage_bucket = 'ops-evidence'` and `fn_ops_evidence_plan_id(storage_path) = plan_id` for non-admin callers; `DELETE` is restricted to `fn_can_manage_trek_operations()`.

---

## 3. Idempotency & Rerun Safety
- Single atomic `BEGIN; ... COMMIT;` transaction — any failure rolls back completely.
- Safe on a fresh post-`99` database, after a failed/rolled-back `102`, after `102R` (`ROLLED_BACK_FAIL_CLOSED`), or when rerun after already applied.
- Never deletes storage objects, rows, or unrelated policies.
- If a preflight `ABORTED (step 102, zero changes)` error occurs, resolve the missing Step `99` prerequisite rather than retrying blindly.
