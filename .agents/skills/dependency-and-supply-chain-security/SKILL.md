---
name: dependency-and-supply-chain-security
description: >-
  Use this skill when running npm audit, evaluating package upgrades, auditing
  Deno/Edge remote imports, reviewing lockfiles, or managing supply-chain risk
  in Anthariksha Trekkers without modifying protected package files unapproved.
---

# Dependency & Supply-Chain Security

## Purpose
Identify, prioritize, and safely remediate vulnerable, deprecated, or out-of-lockfile dependencies across npm and Deno Edge Functions.

## When to Activate
- Reviewing `npm audit`, `package.json`, `package-lock.json`, `supabase/functions/**/index.ts` `npm:` imports, GitHub Actions, or third-party scripts.

## Required Inspection Steps
1. Run `npm.cmd audit --json` (read-only) and record exact GHSA IDs, severities, affected ranges, and fix versions.
2. Check out-of-lockfile imports (`npm:nodemailer@...` in `supabase/functions/admin-secure-ops/index.ts`, Deno `jsr:`/`https:` pins).
3. Respect protection on `package.json` and `package-lock.json` — never run `npm install`/`npm audit fix` without owner approval while protected.

## Engineering Standards
- Separate safe minor/patch fixes from breaking major upgrades (`vite` 5→8, `react-router-dom` 6→7, `@studio-freight/lenis` → `lenis`).
- Always evaluate real reachability (build-time dev server vs shipped browser runtime vs Deno Edge Function).
- Pin exact versions for Edge remote imports and verify lockfile integrity (`npm ci` in CI).

## Security Requirements
- Never blindly run `npm audit fix --force`.
- Verify package identity and official maintainer repositories before proposing new tools/plugins.
- Avoid packages with suspicious install scripts or unnecessary broad privileges.

## Validation Procedures
1. `npm.cmd audit --json`
2. After any approved upgrade: full test suite + `build:staging` + offline `build:production` + route smoke tests + documented rollback commit.

## Common Failure Patterns
- Missing vulnerabilities in Deno Edge `npm:` imports because `npm audit` scans only `package-lock.json`.
- Leaving loose caret floors (`^6.28.0`) or deprecated packages (`@studio-freight/lenis`) undocumented.
- Breaking SPA routing or Vite prerender scripts via unverified major bumps.

## Acceptance Criteria
- Complete inventory of known CVEs, out-of-lockfile imports, deprecated packages, and safe upgrade/rollback plans maintained in `docs/technology/15_DEPENDENCY_AND_SUPPLY_CHAIN_AUDIT.md`.

## References to Official Documentation
- npm Audit Docs: https://docs.npmjs.com/cli/v11/commands/npm-audit
- GitHub Advisory Database: https://github.com/advisories
- OpenSSF Scorecard: https://scorecard.dev/
