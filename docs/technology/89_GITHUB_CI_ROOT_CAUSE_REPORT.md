# 89 — GitHub Actions CI Root-Cause Report

**Date:** 2026-12-24  
**Repository:** `https://github.com/skuser404/Anthariksha-Trekkers.git`  
**Pull Request:** `#5` — *Integrate Dec 2026 engineering remediation, SQL 102A-111, and SEO Phase…* (`release/anthariksha-dec-2026` → `main`)  
**Workflow:** `.github/workflows/ci.yml` — job `quality-and-security`  
**Affected Commits:** `027c8a3089f00e26dbc0d1348527e48d536da082` (run `51514583883`) and `9c5dda3350de68f2ec9eac688228a34c51873d4e` (run `51514745647`)

## 1. Exact Check Annotations (Fetched via GitHub API)

| Level | Path / Line | Exact Message |
|---|---|---|
| `failure` | `.github` (line 184) | `Process completed with exit code 1.` |
| `warning` | `.github` (line 2) | `Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4. For more information see: https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/` |

*(GitGuardian Security Checks and Vercel Preview Comments both passed on PR #5.)*

## 2. Exact Root Cause

1. **Failure (`npm run test:iam`, run `51514745647` & `51514583883`):**
   - `scripts/test_iam.mjs:894` runs `node scripts/build_production_sql.mjs --check`.
   - In `test_iam.mjs`: **54 passed, 1 failed** — the sole failing assertion was:
     `FAIL: Production admin-recovery SQL package is generated from the reviewed sources and is fail-closed`
   - `build_production_sql.mjs` exited `1` printing `STALE PRODUCTION_ADMIN_RECOVERY_00_READ_ONLY_INVENTORY.sql` through `17_EDITOR_VERIFICATION.sql` (`18 production SQL file(s) are out of date. Run: node scripts/build_production_sql.mjs`).
   - **Why it passed locally but failed on GitHub:** `.gitignore:77` ignores `ANTHARIKSHA_PRODUCTION_SQL/` (generated drafts must not be committed to the public repo). On a clean GitHub Actions checkout, `ANTHARIKSHA_PRODUCTION_SQL/` does not exist, and `build_production_sql.mjs:797` checked `fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null`, printing the misleading label `STALE` instead of `MISSING` for every absent file.
   - Because the step uses `bash -e`, failing at `npm run test:iam` stopped the remaining 19 test commands and `npm run build:staging` from executing in CI.
2. **Warning (Node.js 20 deprecation):**
   - `.github/workflows/ci.yml` pinned `actions/checkout@v4` and `actions/setup-node@v4`.
   - Verified via GitHub API that `actions/checkout@v7.0.1` (`using: node24`) and `actions/setup-node@v7.2.0` (`using: 'node24'`) natively run on Node 24.

## 3. Fixes Applied (Zero Security Weakening)

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | Added step `Generate production SQL package (offline, gitignored)` running `node scripts/build_production_sql.mjs` right before `Core verification suites`, so `npm run test:iam` still runs **every** fail-closed, no-email, no-key, identity-gate, and single-transaction assertion on all 18 generated SQL files on a clean checkout. |
| `.github/workflows/ci.yml` | Upgraded `actions/checkout@v4` → `actions/checkout@v7` and `actions/setup-node@v4` → `actions/setup-node@v7` (verified `node24` runtime). |
| `.github/workflows/ci.yml` | Added `test_reviews_routes_transport.mjs`, `test_remediation_78.mjs`, `test_seo_sprint_a.mjs` to `Core verification suites`, plus post-build `npm run test:seo` and `node scripts/test_seo_sprint_b1.mjs`. |
| `scripts/build_production_sql.mjs` | Updated `--check` diagnostics to print `MISSING` when a generated file is absent and `STALE` only when an existing file differs. |

*(Security checks remain 100% intact. `ANTHARIKSHA_PRODUCTION_SQL/` remains gitignored and is never committed or uploaded.)*

## 4. Verification Status

| Check | Status | Evidence |
|---|---|---|
| Local `node scripts/build_production_sql.mjs --check` | **LOCALLY TESTED — PASS** | `production SQL package up to date (18 files)` |
| Local `npm.cmd run test:iam` + all `54/54` scripts | **LOCALLY TESTED — PASS** | `54 PASS, 0 FAIL` (with optional skips documented in 6 scripts) |
| Local `scan:secrets` | **LOCALLY TESTED — PASS** | `1,545` files, `0` blocking findings |
| Local `check_rpc_contracts` / `audit_platform_health` / `backup_verify_local` | **LOCALLY TESTED — PASS** | `122` RPCs / `414` SQL fns; `0` dangerous sinks; `5/5` HKDF v2 backup checks |
| Local `build:staging` (`SITEMAP_OFFLINE=1`) | **LOCALLY TESTED — PASS** | `2,167` modules, `217` prerendered pages, `217` sitemap URLs |
| Remote GitHub Actions re-run on PR #5 | **NOT TESTED (Owner Action Required)** | Changes are uncommitted locally per safety rules (no automatic commit/push). Push after owner approval to verify green PR #5 workflow. |

## 5. Remaining Risks

- `npm run validate:sql` returns `SKIPPED` in repos where `@libpg-query/parser` is not installed (`package.json`); SQL syntax is validated locally with PG 17.8 WASM in scratch (`13/13` + `6/6` OK). Consider adding `@libpg-query/parser` to `devDependencies` in a separate dependency PR if desired.
- Remote `ci.yml` cannot be marked **PASS** until committed, pushed, and completed green on GitHub Actions.
