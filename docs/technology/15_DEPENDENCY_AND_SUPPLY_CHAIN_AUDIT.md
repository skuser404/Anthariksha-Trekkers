# 15 — Dependency and Supply-Chain Audit

**Date:** 2026-12-22 · **Mode:** Read-only `npm.cmd audit --json` (protected `package.json` and `package-lock.json` **NOT** modified).

## 1. Live `npm audit` Results (`{"info":0,"low":0,"moderate":2,"high":1,"critical":1,"total":4}`)

| Package | Severity | Direct? | Affected Range | Advisories | Fix Target (Breaking?) | Reachability & Mitigation |
| --- | :---: | :---: | --- | --- | --- | --- |
| **`vite`** | **Critical** | Yes (`^5.3.1`) | `<=6.4.5` | `GHSA-p4f5-76q4-ffq7` (Critical: dev-server RCE), `GHSA-587h-7wmj-h5pm` (High) + 6 Mod | `vite@8.4.5` (**Major**) | Build/dev-time only (not shipped in `dist/`); mitigated locally by `host: '127.0.0.1'` |
| **`react-router`** | **High** | No (via `react-router-dom`) | `6.0.0 - 7.18.2` | `GHSA-x8j4-g9rr-8j87` (High: ReDoS in `matchPath`/`matchRoutes`), 2 open-redirect, 1 SSR N/A | `react-router-dom@7.18.8` (**Major**) | **Browser runtime exposure**; requires v6 → v7 branch + 52-route regression/Playwright QA |
| **`react-router-dom`** | **Moderate** | Yes (`^6.28.0`) | `6.0.0-alpha.0 - 7.17.0` | Transitive via `react-router` | `react-router-dom@7.18.8` (**Major**) | See above |
| **`esbuild`** | **Moderate** | No (via `vite`) | `<=0.24.2` | `GHSA-67mh-4wv8-2f99` (dev-server CORS read) | `vite@8.4.5` (**Major**) | Dev-server only |

## 2. Out-of-Lockfile, Deprecated & Notable Packages

| Package | Location | Status | Recommended Action |
| --- | --- | --- | --- |
| `npm:nodemailer@6.10.1` | `supabase/functions/admin-secure-ops/index.ts` | **Patched on 6.x** (upgraded from `6.9.15`) | Evaluate `7.x/10.x` major upgrade with live Staging SMTP test |
| `@studio-freight/lenis@^1.0.42` | `package.json` | **Deprecated** (renamed to `lenis`) | Migrate to `lenis` in dedicated upgrade branch |
| `lucide-react@^0.344.0` | `package.json` | Older 2024 release | Optional controlled update during major upgrade window |
| `supabase@^3.7.0` | `package.json` (uncommitted prior addition) | Current CLI devDep | Preserve owner's existing change |

## 3. Recommended Controlled Upgrade Plan (Pending Owner Approval)

1. Never run `npm audit fix --force` on `main`.
2. Create an isolated branch (e.g., `chore/deps-vite-router-upgrade`) with rollback tag `pre-major-deps`.
3. **Batch A:** `react-router-dom` `6.x` → `7.18.8+` (note `AppRouter.jsx` already opts into `v7_startTransition` & `v7_relativeSplatPath`!), verify all 52 routes, modal background navigation, builds, and Playwright smoke tests.
4. **Batch B:** `vite` `5.x` → `8.x` (verify `@vitejs/plugin-react`, `vite.config.js`, `envGuard.mjs`, prerender script, `build:staging`, `build:production`).
5. **Batch C:** `@studio-freight/lenis` → `lenis` (verify `scrollLock.js` Lenis state restoration).
6. **Batch D (Dev Tooling):** Add `@libpg-query/parser` (activates `validate:sql`), ESLint, and `@playwright/test` to `devDependencies`.
