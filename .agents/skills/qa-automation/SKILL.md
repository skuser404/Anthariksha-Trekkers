---
name: qa-automation
description: >-
  Use this skill when designing, executing, debugging, or expanding automated
  regression, unit, integration, contract, and SQL simulation suites in
  Anthariksha Trekkers scripts/.
---

# QA Automation

## Purpose
Replace false-green static regex assumptions with truthful, repeatable automated unit, contract, SQL-simulation, and regression verification across every Anthariksha Trekkers workflow.

## When to Activate
- Adding or running `scripts/test_*.mjs`, `scripts/check_rpc_contracts.mjs`, or PGlite SQL simulations.
- Verifying bug fixes, refactors, or pre-release readiness.

## Required Inspection Steps
1. Check `package.json` scripts (`13` wired) and all `scripts/test_*.mjs` (`45` scripts total).
2. Classify each test honestly as static source scan, unit/mocked-handler test, PGlite simulation, live Staging test, or browser E2E.
3. Verify whether `validate:sql` actually parsed SQL or skipped due to missing `@libpg-query/parser`.

## Engineering Standards
- Never weaken assertions, skip failing tests, or delete tests to produce green exits.
- Test negative paths (`42501`, `22023`, malformed files, zip-bombs, null fields, duplicate submissions, expired tokens).
- Match real `@supabase/postgrest-js` builder shapes in mocks (no fake `.catch()` on PostgREST builders; support `.in()/.select()/.maybeSingle()`).
- Use zero-dep Node `.mjs` tests while `package.json` remains protected; adopt Vitest once owner approves devDependency changes.

## Security Requirements
- Never use real customer PII, production tokens, or live payment cards in automated tests.
- Never run automated write tests against Production `nyeuhreixmpajemmhhwb`.

## Validation Procedures
1. Run core npm scripts (`test:p0`, `test:iam`, `test:security`, `test:auth`, `test:site`, `test:festival`, `test:destinations`, `test:catalogue`, `test:reviews`, `test:hardening`).
2. Run `node scripts/test_tech_completion_fixes.mjs` and `node scripts/check_rpc_contracts.mjs`.
3. Report exact `passed`, `failed`, `skipped`, and `NOT RUN` counts with exit codes.

## Common Failure Patterns
- Labelling static `readFileSync` checks (`test_e2e_platform.mjs`, `test_sqli_and_rls.mjs`) as live E2E or DB verification.
- Missing `rollback;` after expected abort assertions in PGlite transactions.
- Ignoring pre-existing drift (`test_ny27_static_availability.mjs` `U-1`).

## Acceptance Criteria
- Every claimed fix has a matching executable regression test that actually exercises the changed behavior or invariant.
- Honest ledger distinguishes static, unit, mock, PGlite, Staging, and browser E2E layers.

## References to Official Documentation
- Node.js Test Runner & Assertions: https://nodejs.org/api/assert.html
- PGlite (WASM Postgres): https://pglite.dev/docs/
- Vitest Documentation: https://vitest.dev/guide/
