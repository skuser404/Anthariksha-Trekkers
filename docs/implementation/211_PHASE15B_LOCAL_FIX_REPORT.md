# 211 — Phase 15B-1 Local Fix, Exit-1 Audit & Review Security Report

- **Date:** `2026-12-25`
- **Branch / HEAD:** `release/anthariksha-dec-2026` @ **`02e4365`** (local commit, not pushed)
- **Hosted Writes:** **NONE** (strictly preflight & read-only)

## 1. Investigation of Every Previous `exit 1` Command (Task 1)

| Command / Call | Actual Error | Classification | Status |
|---|---|---|---|
| `supabase db query --remote=<ref> "SELECT ..."` (without `--read-only`) | `HostedMutationConsentRequiredError` | Expected safety gate | **Resolved** — re-run with `--read-only` exited `0` |
| `STG DETAIL` subquery probe | `ERROR 21000: more than one row returned by a subquery` (`pg_constraint` matched 2 constraints) | Probe query bug | **Resolved** — replaced with `jsonb_agg` |
| `PRD DETAIL` / `PRD REVIEW & 102-116 MARKERS` | `ERROR 42703: column "bookable" / "availability_status" does not exist` | **Real schema gap** (`public.treks` on Prod lacks those Staging columns) | **Resolved** — re-run without absent columns exited `0` |
| `STG submit_open_trek_review` regex probe (`{0,300}`) | `ERROR 2201B: invalid repetition count(s)` (PG max is 255) | Probe query bug | **Resolved** — dumped full `pg_get_functiondef` read-only (`STG_DEF_EXIT=0`) |
| `102V`, `103V`, `104V`, `110V`, `115V` via CLI `--read-only` | `ERROR 42501: permission denied for function ...` | Expected role limit (`supabase_read_only_user` lacks `EXECUTE` on non-catalog fns) | **Explained** — verified directly via `pg_proc`/`pg_constraint`/`pg_policies`; run `*V` as `postgres` in SQL Editor after execution |
| `111V`, `113V`, `115V` missing objects | `ERROR 42883` / `42P01` (`_booking_quote_variant`, `expense_categories`, `admin_set_trek_itinerary_status`) | **Expected negative result** confirming migrations are `MISSING` on Staging | **Documented** in `196` / `202` |
| `MFA_STG` first probe (`string_agg(auth.factor_type, ',')`) | `ERROR 42883: function string_agg(auth.factor_type, unknown) does not exist` | Probe query bug (enum cast missing) | **Resolved** — re-run with `f.factor_type::text` exited `0` (`totp`, `verified=1`) |
| `git rev-parse --short main origin/main release/anthariksha-dec-2026` | `fatal: Needed a single revision` | CLI usage error (`--short` takes 1 arg) | **Resolved** — run individually (`main=0aabbc8`, `origin/main=0aabbc8`, `HEAD=4ba4fa3→02e4365`) |
| `npm.cmd audit --json \| node ...` | `SyntaxError: Unexpected token '﻿'` | PowerShell UTF-8 BOM | **Resolved** — run via `cmd /c` + BOM strip |
| `vercel.cmd ls` under `2>&1` | `NativeCommandError` (progress headers on stderr) | PowerShell stderr quirk, not a Vercel failure | **Explained** — deployments printed `● Ready` |

## 2. Step 116 `publication_status` Local Defect Fix (Task 2)
Verified live against `trek_group_pictures` (`CHECK (publication_status IN ('private', 'published'))` — column `is_published` does **not** exist). All 4 files corrected locally in commit **`02e4365`**:
- [116_OPERATIONAL_ALERTS_AND_HEALTH.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116_OPERATIONAL_ALERTS_AND_HEALTH.sql) — `publication_status <> 'published'` / `publication_status = 'published'`.
- [Dashboard.jsx](../../src/admin/Dashboard.jsx) — selects and renders `publication_status`.
- [adminAlerts.js](../../src/lib/adminAlerts.js) — filters `p.publication_status !== 'published'`.
- [test_phase14_ops_monitoring_continuity.mjs](../../scripts/test_phase14_ops_monitoring_continuity.mjs) — added explicit regression check forbidding `is_published` in Step `116`.
- Re-scan of `src/` and `116*.sql` confirmed **0 remaining `is_published` references** on `trek_group_pictures`.

## 3. Live Staging `submit_open_trek_review(jsonb)` Security Audit (Task 3)
Full live definition (`10,646` chars, `SECURITY DEFINER`, `search_path = 'pg_catalog', 'pg_temp'`) inspected read-only and compared against local `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql`:

| Security Property | Live Staging (`step-103`) | Local Step `104` SQL | Frontend (`src/lib/reviews.js`) |
|---|---|---|---|
| `SECURITY DEFINER` + safe `search_path` | **YES** | **YES** | N/A |
| Login gate (`require_customer_login_for_reviews`) | **YES** | **YES** | Enforced + draft preserved |
| Spam rate limit + `extensions.digest` | **YES** | **YES** | N/A |
| **Max 5 photos enforced server-side** | **NO** (line 229 accepts any JSON array!) | **YES** (line 402 raises `22023` when `> 5`) | **YES** (`MAX_REVIEW_PHOTOS = 5`) |
| **Photo path prefix (`reviews/<uid>/...`) check** | **NO** (unchecked on server) | **YES** (`^reviews/<uid>/[A-Za-z0-9_-]...\.(jpg\|jpeg\|png\|webp)$`, len `<= 200`, blocks `..`) | **YES** (`reviews/${uidSeg}/${fileId}.${ext}` — exact match verified!) |
| Scoped idempotency key check | **NO** (line 82 unscoped `where idempotency_key = v_idem`) | **YES** (scoped so guests cannot probe user keys) | N/A |
| Safe int/bool parsing (`22023` vs `22P02`) | **NO** (raw `::integer` / `::boolean` casts) | **YES** | N/A |
| Leftover `10..600` `body` CHECK removed | **NO** (`testimonials_body_check` still active) | **YES** | Client allows `10..1200` |
| Private `review-photos` bucket + RLS | **YES** (5 MB, jpeg/png/webp, 2 policies) | Preserved | Uses signed URLs |

**Conclusion:** **Five-photo server-side enforcement is NOT live on Staging yet** (frontend enforces it; server enforcement arrives when **Step `104`** executes).
