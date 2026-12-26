---
name: database-security
description: >-
  Use this skill when auditing or tightening PostgreSQL RLS policies, Storage
  bucket policies, column privileges, SECURITY DEFINER functions, audit logs,
  or Production/Staging shared-database safety controls.
---

# Database Security

## Purpose
Ensure defense-in-depth authorization directly inside PostgreSQL and Supabase Storage, guaranteeing tenant/user isolation and zero bypass of approval/audit workflows.

## When to Activate
- Reviewing RLS policies, `GRANT`/`REVOKE`, `storage.objects` policies, `SECURITY DEFINER` RPCs, `audit_log` triggers, or Production rollout packages (`ANTHARIKSHA_PRODUCTION_SQL/`).

## Required Inspection Steps
1. Verify RLS is enabled (`relrowsecurity = true`) on every Anthariksha table (`145` tables in forward SQL baseline).
2. Inspect `GRANT`s for `anon` and `authenticated` — check for direct `INSERT`/`UPDATE`/`DELETE` bypassing governed RPCs (e.g., `101` `certificate_batches`).
3. Inspect every `SECURITY DEFINER` function for `search_path = pg_catalog, pg_temp`, `auth.uid()` validation, and explicit `REVOKE ALL ... FROM public, anon`.
4. Confirm zero impact on the 7 other-app tables co-hosted on Production `nyeuhreixmpajemmhhwb`.

## Engineering Standards
- Scope `storage.objects` policies tightly by bucket, path prefix, and ownership helper (`fn_ops_evidence_plan_id` + `fn_lead_can_access_plan`; 2-segment `review-photos` paths).
- Prefer narrow command-specific policies (`SELECT`/`INSERT`/`UPDATE`/`DELETE`) over broad `FOR ALL` policies for new tables.
- Record privileged state transitions in `audit_log` server-side inside governed RPCs/triggers.

## Security Requirements
- Never weaken RLS or grants to make UI or tests pass.
- Never allow customers, anon, or unrelated Trek Leads to read private evidence, invoices, PII, or `internal_moderation_notes`.
- Never execute Production DB changes without owner approval + `00S` snapshot + backup timestamp.

## Validation Procedures
1. Run `test:reviews`, `test:hardening`, `test:iam`, `test_sqli_and_rls.mjs`, and `test_tech_completion_fixes.mjs`.
2. Run isolated PGlite multi-role verification (`42501`/`22023` negative tests) on new SQL packages.
3. Verify hosted Staging Storage isolation across Lead A, Lead B, Customer, and Admin accounts.

## Common Failure Patterns
- Direct table `UPDATE` granted alongside an approval RPC (`GAP-H04`).
- `testimonials_self_read` exposing `internal_moderation_notes` to customers.
- Revoking from `PUBLIC` without explicit `REVOKE ... FROM anon` where default privileges exist.

## Acceptance Criteria
- Every sensitive table and private bucket denies cross-user and unauthenticated access at the database/Storage API level.
- Zero `SECURITY DEFINER` functions missing safe `search_path` or role checks.

## References to Official Documentation
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Storage Access Control: https://supabase.com/docs/guides/storage/security/access-control
- PostgreSQL Security Definer Best Practices: https://www.postgresql.org/docs/17/sql-createfunction.html
