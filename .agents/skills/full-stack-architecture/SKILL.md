---
name: full-stack-architecture
description: >-
  Use this skill when designing, modifying, or auditing cross-layer architecture
  in Anthariksha Trekkers across React/Vite modules, platformClient adapters,
  Supabase RPCs, Deno Edge Functions, and Staging/Production isolation.
---

# Full-Stack Architecture

## Purpose
Preserve modular boundaries, clean data flow, and strict Staging/Production separation across the Anthariksha Trekkers React + Vite + Supabase + Vercel ecosystem.

## When to Activate
- Adding or refactoring modules spanning `src/`, `src/services/platform/`, `src/lib/`, `supabase/functions/`, or SQL migrations.
- Evaluating state ownership, portal boundaries (`/`, `/control-room`, `/trek-lead`), or external provider abstraction.

## Required Inspection Steps
1. Read `src/app/AppRouter.jsx`, `src/App.jsx`, and `src/services/platform/platformClient.js` plus `supabaseAdapter.js`.
2. Verify whether the target feature crosses portal boundaries (public, customer, admin, Trek Lead) or touches protected files (`package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`).
3. Confirm environment separation via `scripts/envGuard.mjs` and `src/lib/environment.js`.
4. Run `node scripts/check_rpc_contracts.mjs` to check UI-to-SQL RPC compatibility.

## Engineering Standards
- Reuse existing `src/modules/*`, `src/admin/*`, `src/trekLead/*`, `src/lib/*`, and `src/services/platform/*` layers instead of creating parallel systems.
- Never alter Claude-owned SEO/marketing artifacts (`docs/seo/`, `docs/digital-growth/`, `.claude/`, SEO worktrees).
- Keep all privileged mutations server-side (Supabase RPC or Deno Edge Function).
- Route admin/CMS/security/cloud operations through `platformClient` wherever supported; document any direct `supabase.from()`/`supabase.rpc()` exceptions.

## Security Requirements
- Enforce least privilege across anonymous visitors, authenticated customers, Trek Leads, and MFA-verified admins.
- Maintain strict environment isolation: Staging (`uygidabjpzbcmmgwnrku`) vs Production (`nyeuhreixmpajemmhhwb`, shared DB with 7 other-app tables).
- Keep secrets strictly in Edge Function/Vercel server environments; never bundle private keys into `VITE_*`.

## Validation Procedures
1. `node scripts/check_rpc_contracts.mjs`
2. `npm.cmd run build:staging`
3. `$env:SITEMAP_OFFLINE='1'; npm.cmd run build:production; Remove-Item Env:SITEMAP_OFFLINE`
4. `npm.cmd run scan:secrets` and `git diff --check`.

## Common Failure Patterns
- Deploying frontend calling RPCs missing on Production (`GAP-C04` `/review` outage).
- Creating duplicate authentication, review, or booking services instead of extending existing ones.
- Using `createGatewayAdapter` without Bearer auth/storage support and assuming live multi-cloud portability.

## Acceptance Criteria
- Single authoritative code path per domain workflow.
- Zero broken RPC contracts between `src/` and SQL definitions.
- Staging and production builds pass with zero blocking secret-scan findings.

## References to Official Documentation
- React Docs: https://react.dev/
- Vite Guide: https://vite.dev/guide/
- Supabase Architecture: https://supabase.com/docs/guides/getting-started/architecture
- Vercel Docs: https://vercel.com/docs
