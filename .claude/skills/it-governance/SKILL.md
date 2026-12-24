---
name: it-governance
description: IT governance for Anthariksha Trekkers — change control and release approval, Production/Staging separation, Supabase migration discipline (preflight, snapshot, verify, rollback), access control and MFA for staff, secrets management, backups, incident response, vendor/subprocessor management and privacy compliance under India's DPDP Act 2023. Use before any Production change, when preparing SQL for the owner, reviewing access, handling an incident, onboarding a vendor or auditing policies.
---

# IT Governance — Anthariksha Trekkers

## Purpose

Keep Production safe and changes accountable: every change is planned, approved, reversible and verified; customer data is protected; responsibilities are clear.

## Project context

- Environments: local dev (staging mode, `127.0.0.1:5173`), Staging Supabase (Vercel Preview builds), Production Supabase (Vercel Production). Guarded by `scripts/envGuard.mjs` and `scripts/build.mjs`.
- **The Production database is shared with another application** (foreign tables such as `attendance_*`, `rotation_*`, `institution_holidays`). Scope every change to our objects only.
- SQL packages: `ANTHARIKSHA_PRODUCTION_SQL/` (git-ignored; e.g. `REVIEW_ROLLOUT/` with `00` preflight, `00S` snapshot, `01` change, `01V`/`01P` verification, `ROLLBACKS/01R`), `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`.
- Lesson recorded (Dec 2026): the Supabase SQL Editor did not keep a `begin … commit` script as one transaction; the changes committed but the in-script self-check failed. Design scripts so each statement is safe and self-checks are single read-only statements.
- Staff security: admin MFA, admin session registry, IAM roles/permissions (`src/admin/iam`, `src/lib/adminIam.js`, `supabase/functions/admin-secure-ops`).
- Policies and records: `docs/security/INCIDENT_RESPONSE_PLAN.md`, `VERCEL_SECURITY_CHECKLIST.md`, `SUPABASE_SECURITY_REVIEW.md`, `GITHUB_SECURITY_CHECKLIST.md`, `docs/DATA_RETENTION_POLICY.md`, `docs/SUBPROCESSOR_REGISTER.md`, `docs/DATA_PROCESSING_AGREEMENTS.md`, `MASTER_PENDING_WORK_TRACKER.md`.
- Tooling: `npm run scan:secrets`, `npm run validate:sql`, `npm run test:security`, `npm run test:iam`, and `node scripts/test_sqli_and_rls.mjs` (no npm alias).

## Hard limits

- Claude **never** executes SQL on Staging or Production, links Supabase projects, changes credentials or environment variables, deploys, merges, pushes, or rewrites git history. Claude prepares; the owner approves and executes.
- Never reset databases, drop tables, truncate, or disable RLS/policies/triggers to make something work.
- Never display, copy or store secrets or customer personal data in docs, tickets, logs or chat.
- Never mark a control "done" without evidence (command output, screenshot reference, query result supplied by the owner).
- Never make a security or privacy policy decision on the owner's behalf; list it as an owner decision with options and risks.

## Workflow — Production change (database or app)

1. **Request** — what, why, who asked, affected users, urgency.
2. **Impact assessment** — objects touched, dependencies (frontend calls, RPCs, policies), data affected, shared-database risk, privacy impact.
3. **Package** (in the right folder, never auto-run):
   - `00` read-only preflight (identity gate: confirm this is the intended project by marker objects; required columns/functions present)
   - `00S` read-only snapshot (definitions, policies, grants, row fingerprints)
   - `01` change — idempotent where possible, scoped to our objects, `if not exists` / guarded, no destructive statements unless explicitly approved
   - `01V` read-only verification (single statement result set, `ok` column)
   - `01R` rollback with documented limits (what it cannot undo)
4. **Isolated test** — run the whole package on a local PostgreSQL/PGlite copy: success path, forced failure, double run, rollback then re-apply, verification negative tests.
5. **Approval** — owner signs off: change, timing, rollback trigger, who executes.
6. **Execution** (owner) — preflight → snapshot (save output) → change → verification; paste outputs back.
7. **Post-change review** — compare outputs to expectations; record outcome, deviations and lessons in `docs/implementation/…`.
8. **Frontend coupling** — deploy frontend that depends on new RPCs only after the migration is verified (root cause of the Dec 2026 review-page outage).

## Workflow — access review (quarterly or on staff change)

- List admin users, roles and permissions (owner runs a read-only query); confirm MFA for every admin; remove leavers; least privilege for trek leads; rotate shared secrets after staff exits; record date and reviewer.

## Workflow — incident

Follow `docs/security/INCIDENT_RESPONSE_PLAN.md`: contain (owner actions), preserve evidence, assess personal-data impact, decide DPDP notification obligations with the owner/legal adviser, fix root cause, write a blameless post-incident report.

## Quality checklist

- [ ] Change has request, impact assessment, package, isolated test evidence, approval and post-change record
- [ ] Every Production script is read-only except the approved change and rollback
- [ ] Rollback exists and its limits are documented
- [ ] Shared-database scope confirmed (no foreign objects touched)
- [ ] No secrets or personal data in any artefact
- [ ] Owner decisions listed explicitly, not assumed
- [ ] Evidence attached for every "done" control
- [ ] No execution, deployment, push or merge performed by Claude
