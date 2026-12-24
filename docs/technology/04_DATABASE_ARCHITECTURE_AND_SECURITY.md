# 04 — Database Architecture and Security

**Date:** 2026-12-22 · **Engine:** Supabase PostgreSQL 17

## 1. Environment Reality (CRITICAL SHARED-DB SAFETY)

| Environment | Project Ref | PG Version | Local Link | Blast Radius |
| --- | --- | --- | :---: | --- |
| **Staging** | `uygidabjpzbcmmgwnrku` | `17.12.0.002` | `supabase/.temp/project-ref` | Dedicated Anthariksha (`0` of 7 other-app tables) |
| **Production** | `nyeuhreixmpajemmhhwb` | `17.11.0.003` | Unlinked | **SHARED with another application** (`7` marker tables: `attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`) + `other-app-bucket` |

> [!CAUTION]
> Zero SQL was executed against Staging or Production in this programme. Never execute Production SQL without explicit owner approval, verified PITR/backup timestamp, and downloaded `00S` snapshot.

## 2. Schema & Static Security Baseline

- **Static baseline across 96 forward SQL files `[PRIOR-DOC]`:** `145` tables, **100% RLS enabled**, `0` `SECURITY DEFINER` missing `search_path`, `0` `auth.role()`, `0` `user_metadata` auth checks, `0` `WITH CHECK (true)`, `0` views lacking `security_invoker`.
- **RPC contract audit (`node scripts/check_rpc_contracts.mjs` `[EXECUTED]`):** `71` unique RPCs called in code, `406` SQL functions defined across `296` SQL files, `105` in Production SQL, **`53` Staging-only RPCs** (`0` missing across repo).
- **SQL directory state:** `supabase/migrations/` holds only `4` files (`stage3`–`stage6`); `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/` holds `51` forward/verify/preflight + `21` rollback SQL files (`72` total). `ANTHARIKSHA_PRODUCTION_SQL/` (git-ignored) holds `28` forward/verify + `1` rollback (`17` forward files still contain `BEGIN; ... COMMIT;`).

## 3. Newly Prepared Staging Security Migrations (`PENDING_EXECUTION/`)

| Migration | Purpose | PGlite Verification (`sim_105_106.mjs`) | Hosted Status |
| --- | --- | --- | :---: |
| `103` / `103V` / `103R` | Review submission hardening & `get_review_submission_policy()` | `12/12` validated on Staging `[PRIOR-DOC]` | Staging executed |
| `104` / `104V` / `104R` | Review guard & body length fix | PG 17 parsed `[PRIOR-DOC]` | Pending Staging |
| `105` / `105V` / `105R` | Revokes direct `UPDATE` on `certificate_batches` approval cols, adds guard trigger, `review_id` FK, requires valid non-blank `recipient_email` in `admin_approve_certificate_batch` | `105V` `5/5`, direct `UPDATE` → `42501`, blank email → `22023`, `105R` clean, Prod gate aborts `P0001` | Pending Staging |
| `106` / `106V` / `106R` | Owner-scoped `customer_set_enquiry_contact_channel(...)` respecting `anth.via_ticketing_rpc` and logging `whatsapp_consents` | `106V` `2/2`, cross-user → `42501`, missing consent → `22023`, logs service+marketing rows, `106R` clean, Prod gate aborts `P0001` | Pending Staging |

## 4. Production Review Rollout Package (`ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/`)

Prepared and isolated-PGlite tested `[PRIOR-DOC]` (`70/70` behavior, `01V` `33/33`, `00S` byte-identical snapshot restore):
- `00_PROD_REVIEW_PREFLIGHT.sql` → `00B_PROD_DEEP_READONLY_AUDIT.sql` → `00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql` → `01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` → `01V_PROD_REVIEW_READINESS_VERIFICATION.sql`
- Optional post-frontend locks: `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` (Decision E), `03_PROD_LOCK_CUSTOMER_PRIVATE_COLS_OPTIONAL.sql` (Decision D)
- Rollback: `ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql`

## 5. Open Database Risks & Recommendations

1. **Live Production `/review` outage (`GAP-C04`):** Frontend expects `get_review_submission_policy()` / `submit_open_trek_review()` / 5 review tables / `review-photos` bucket absent on Production until `01_PROD` runs.
2. **53 Staging-only RPCs & 5 missing admin RPCs** (`admin_set_review_trek`, `admin_issue_review_qr_token`, `admin_revoke_review_qr_token`, `admin_upsert_trek_leader`, `admin_review_plan_report`) + undocumented `bookings.booking_code`/`trek_name` drift.
3. **Migration reproducibility:** `supabase db push` cannot rebuild Stages `09`–`106` from `supabase/migrations/` alone; consolidate into a canonical versioned baseline.
4. **Legacy policy hygiene:** `197` `FOR ALL` policies in historical forward SQL; `stage3` `search_path = public` (without `pg_temp`); explicit `REVOKE ... FROM anon` audit needed on older helper functions.
5. **No DB-level IP rate limiting** for anonymous endpoints (`submit_open_trek_review`, `contact_messages`, `cookie_consent_logs`).
6. **`validate:sql` skip:** `@libpg-query/parser` is not in repo `package.json`, causing `npm.cmd run validate:sql` to exit `0` without parsing.
