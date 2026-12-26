---
name: production-readiness-review
description: >-
  Use this skill when performing final release-gate assessments, compiling
  go/no-go production readiness decisions, building weighted scorecards, or
  listing owner approval blockers for Anthariksha Trekkers.
---

# Production Readiness Review

## Purpose
Prevent premature Production releases by enforcing an objective, evidence-based Go/No-Go checklist across architecture, security, DB parity, testing, observability, DR, and approvals.

## When to Activate
- Before any Vercel Production deployment, Production SQL execution, Edge Function promotion, or final milestone sign-off.

## Required Inspection Steps
1. Verify all 23 acceptance criteria in the CTO program brief against live evidence (no assumptions).
2. Confirm exact Staging (`uygidabjpzbcmmgwnrku`) vs Production (`nyeuhreixmpajemmhhwb`) status using `check_rpc_contracts.mjs` and owner-executed verification logs.
3. Check open Critical/High items across security, dependencies, DB drift, monitoring, backup/DR, legal config, and tests.

## Engineering Standards
- Separate maturity stages explicitly: `Not implemented`, `Partially implemented`, `Implemented but untested`, `Tested locally`, `Validated in staging`, `Approved for production`, `Production verified`.
- Never issue a `GO` decision when a Critical control is unverified, a live outage persists without rollback proof, or owner approvals are missing.
- Provide a concrete, ordered Staging-first → Production rollout plan with paired rollbacks.

## Security Requirements
- Verify `0` blocking `scan:secrets` findings, confirmed Production backup/PITR timestamp + `00S` snapshot, owner Decisions A–G signed, and explicit Production DB blast-radius awareness (7 other-app tables).

## Validation Procedures
1. Confirm latest post-edit builds (`build:staging`, `build:production`), `scan:secrets`, `git diff --check`, `check_rpc_contracts.mjs`, and regression suites.
2. Cross-check every percentage in the scorecard to verify weighted math and evidence links.

## Common Failure Patterns
- Marking code-complete modules as `Production verified`.
- Ignoring unexecuted SQL migrations or undeployed Edge fixes during release sign-off.
- Omitting shared-database risks on Production `nyeuhreixmpajemmhhwb`.

## Acceptance Criteria
- Objective `GO`, `CONDITIONAL GO`, or `NO-GO` decision issued with exact blocking items, owner approvals required, and rollback procedures.

## References to Official Documentation
- Google SRE Production Readiness Review: https://sre.google/sre-book/evolving-sre-switching-to-prr/
- Supabase Going Into Production: https://supabase.com/docs/guides/deployment/going-into-prod
