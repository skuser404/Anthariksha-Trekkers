---
name: supabase-postgresql-engineering
description: >-
  Use this skill when designing, authoring, reviewing, or validating PostgreSQL 17
  migrations, RPC functions, triggers, constraints, indexes, or PostgREST queries
  for Anthariksha Trekkers Staging or Production SQL packages.
---

# Supabase & PostgreSQL Engineering

## Purpose
Produce safe, repeatable, least-privilege PostgreSQL 17 migrations with strict Staging-vs-Production isolation and verified rollback scripts.

## When to Activate
- Authoring or reviewing files in `ANTHARIKSHA_STAGING_SQL/`, `ANTHARIKSHA_PRODUCTION_SQL/`, or `supabase/migrations/`.
- Modifying PostgREST queries, RPC signatures, triggers, indexes, or Storage policies.

## Required Inspection Steps
1. Check `supabase/.temp/project-ref` (Staging `uygidabjpzbcmmgwnrku`) and never assume Production (`nyeuhreixmpajemmhhwb`) matches Staging schema.
2. Run `node scripts/check_rpc_contracts.mjs` to locate callers and existing SQL definitions.
3. Inspect existing `PENDING_EXECUTION/` preflight, forward, verify (`*V`), and rollback (`*R`) patterns (e.g., `105_*`, `106_*`).

## Engineering Standards
- Pair every forward migration with a verification script (`*V`) and rollback script (`*R`).
- Include a Production identity abort gate on Staging-only SQL scripts checking the 7 co-hosted other-app marker tables.
- Prefer explicit column lists over `SELECT *`, bind FK constraints, add `CHECK` constraints, and keep idempotency/unique indexes explicit.
- Always check `{ error }` on PostgREST queries and never call `.catch()` on PostgREST builders (`PostgrestBuilder.prototype.catch === undefined`).
- Avoid `BEGIN; ... COMMIT;` SQL Editor footguns where Supavisor/editor statement splitting breaks temp tables.

## Security Requirements
- Never execute SQL against Production without explicit owner approval and downloaded `00S` snapshot/backup confirmation.
- Set `SET search_path = pg_catalog, pg_temp` on every `SECURITY DEFINER` function and explicitly `REVOKE ALL ... FROM public, anon`.
- Validate `auth.uid()` and RBAC inside RPCs; enforce `anth.via_ticketing_rpc` or equivalent guard triggers on protected tables.

## Validation Procedures
1. Syntax-parse all SQL changes with PostgreSQL 17 parser (`@libpg-query/parser` when available; note repo `validate:sql` skips if parser absent).
2. Test migrations, denial paths (`42501`/`22023`), verification queries, rollback, and identity gates in isolated PGlite simulation.
3. Run `node scripts/check_rpc_contracts.mjs`.

## Common Failure Patterns
- Calling `adminClient.rpc()` for RPCs requiring `auth.uid()` (`42501`).
- Temp tables (`_s64_plan`, `_s54_priority_ids`) vanishing across SQL Editor statements.
- Missing `anon` revocation or leaving direct table `UPDATE` grants open on RPC-governed workflow tables.

## Acceptance Criteria
- Forward, verification, and rollback SQL pass PG 17 parse and PGlite simulation.
- Production identity gate aborts cleanly on Production marker tables with zero changes.
- Zero unverified claims of live DB execution.

## References to Official Documentation
- Supabase Postgres Docs: https://supabase.com/docs/guides/database/overview
- PostgreSQL 17 Documentation: https://www.postgresql.org/docs/17/
- Supabase PostgREST JS: https://supabase.com/docs/reference/javascript/
