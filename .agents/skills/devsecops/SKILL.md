---
name: devsecops
description: >-
  Use this skill when configuring GitHub Actions CI/CD, branch protection,
  pre-deploy gates, secret scanning, SQL validation pipelines, or release
  workflows for Anthariksha Trekkers.
---

# DevSecOps

## Purpose
Automate reproducible build, security, contract, and test gates in CI/CD while preventing accidental cross-environment deploys or secret leaks.

## When to Activate
- Updating `.github/workflows/ci.yml`, `scripts/build.mjs`, `scripts/envGuard.mjs`, `scripts/scan_secrets.mjs`, `scripts/validate_sql.mjs`, or `scripts/check_rpc_contracts.mjs`.

## Required Inspection Steps
1. Read `.github/workflows/ci.yml`, `scripts/build.mjs`, `scripts/envGuard.mjs`, and `scripts/scan_secrets.mjs`.
2. Confirm PowerShell 5.1 compatibility locally (`npm.cmd`, `;`) and Linux runner compatibility in GitHub Actions.
3. Check that CI workflows use read-only permissions (`contents: read`) and never expose secrets on forked PRs.

## Engineering Standards
- Enforce sequential gates: install (`npm ci`) → `scan:secrets` → `validate:sql` → `check_rpc_contracts.mjs` → core tests → build → audit report.
- Pin GitHub Actions carefully and keep `npm audit` visible in CI output.
- Verify Staging vs Production env targeting via `envGuard.mjs` on every build (`VERCEL_ENV=preview` must never target `nyeuhreixmpajemmhhwb`).

## Security Requirements
- Never commit `.env.local`, `.env.staging.local`, service-role keys, SMTP passwords, or private tokens.
- Never auto-deploy Production or execute SQL from CI without explicit environment approval gates.
- Document scan blind spots (`scan_secrets.mjs` skips `> 5 MB` files and git-ignored paths).

## Validation Procedures
1. `npm.cmd run scan:secrets`
2. `node scripts/check_rpc_contracts.mjs`
3. `npm.cmd run build:staging`
4. Review `.github/workflows/ci.yml` YAML syntax and permissions.

## Common Failure Patterns
- Treating `validate:sql` `EXIT=0` as verified when `@libpg-query/parser` is missing (silent skip).
- Setting Production Supabase env vars in Vercel Preview builds.
- Deploying frontend changes ahead of required database migrations.

## Acceptance Criteria
- Every PR executes automated security, contract, test, and build checks.
- Rollback artifact/tag and DB-before-UI rollout sequence are documented before every release.

## References to Official Documentation
- GitHub Actions Security Hardening: https://docs.github.com/en/actions/security-for-github-actions
- Vercel Environment Variables: https://vercel.com/docs/projects/environment-variables
- Supabase CLI Deployments: https://supabase.com/docs/guides/deployment
