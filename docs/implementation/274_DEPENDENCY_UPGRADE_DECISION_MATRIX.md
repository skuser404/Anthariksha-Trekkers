# 274 — Dependency Upgrade Decision Matrix

- **Date / Time (IST):** 2026-12-26 11:35 IST
- **Scope:** Authoritative remediation decision per vulnerable package based on official advisory research (Phase A) + isolated compatibility & regression execution (Phases B–E).
- **Original Repo Status:** Unchanged (`release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`).

---

## 1. Decision Matrix

| Dependency | Current Version | Vulnerable? | Proposed Patched Version | Compatibility (Isolated Test) | Recommendation |
| --- | :---: | :---: | :---: | :---: | --- |
| `react-router` *(transitive via `react-router-dom`)* | `6.30.6` | **YES** (1 High, 3 Moderate; 6.x EOL) | **`7.18.8`** *(first patched: `7.18.3`)* | **PASS** — `0` code changes, `0` app regressions, `+5.98 kB` gz | **UPGRADE REQUIRED BEFORE PRODUCTION** |
| `react-router-dom` *(direct, Prod)* | `6.30.6` | **YES** (re-exports vulnerable `react-router`) | **`7.18.8`** *(React `>=18`, Node `>=20`)* | **PASS** — `audit --omit=dev` = **`0`**, `build:staging` + `build:production` + Edge E2E PASS | **UPGRADE REQUIRED BEFORE PRODUCTION** |
| `vite` *(direct, Dev/Build)* | `5.4.21` | **YES** (1 Critical, 1 High, 6 Moderate, 1 Low; 5.x EOL) | **`6.4.6`** *(smallest safe patched release; avoids Vite 8/Rolldown!)* | **PASS** — `@vitejs/plugin-react@4.7.0` compatible, `0` code changes, faster builds, `0` app regressions | **UPGRADE REQUIRED BEFORE PRODUCTION** |
| `esbuild` *(transitive via `vite`)* | `0.21.5` | **YES** (1 Moderate, `GHSA-67mh-4wv8-2f99`, `<=0.24.2`) | **`0.25.12`** *(auto-resolved via `vite@6.4.6`'s `^0.25.0`)* | **PASS** — full `npm audit` = **`0`**, zero overrides needed | **UPGRADE REQUIRED BEFORE PRODUCTION** *(resolved automatically by `vite@6.4.6`)* |
| `@vitejs/plugin-react` *(direct, Dev)* | `4.7.0` | **NO** | Keep `4.7.0` | **PASS** — peerDeps `vite: ^4.2 \|\| ^5 \|\| ^6 \|\| ^7` | **NO UPGRADE REQUIRED** |
| `react` / `react-dom` | `18.3.1` | **NO** | Keep `18.3.1` | **PASS** — compatible with `react-router-dom@7.18.8` | **NO UPGRADE REQUIRED** |
| `@supabase/supabase-js` | `2.106.1` | **NO** | Keep `2.106.1` | **PASS** | **NO UPGRADE REQUIRED** |

---

## 2. Technical Reasoning

1. **Why NOT stay on `6.x` / `5.x`?** Both `react-router-dom@6.30.6` and `vite@5.4.21` are literally the final releases on their major lines with **no security backports**.
2. **Why `vite@6.4.6` instead of `vite@8.4.6`?** `npm audit fix --force` suggests `vite@8.4.6`, which switches the bundler to Rolldown and forces `@vitejs/plugin-react@6.4.0` (high risk). **`vite@6.4.6`** is the **smallest patched release**, closes all 9 Vite advisories **and** pulls `esbuild@0.25.12` (closing `GHSA-67mh-4wv8-2f99`), keeps `@vitejs/plugin-react@4.7.0`, preserves Rollup `manualChunks`, and supports Node `18/20/22+`.
3. **Why Staging can proceed conditionally vs Production requiring upgrade?**
   - **Staging (non-production):** `vite`/`esbuild` never enter the deployed Vercel bundle (and local `vite.config.js` binds strictly to `127.0.0.1`); `react-router`'s 4 advisories are constrained in a pure CSR/prerendered SPA (`0` SSR hydration, `0` `redirect()`, `safeInternalPath` guard).
   - **Production:** Production should ship with **`0` known `CRITICAL`/`HIGH` advisories** — especially since Phase 3 just proved the combined `react-router-dom@7.18.8` + `vite@6.4.6` upgrade requires **zero code edits** and brings **both `npm audit` and `npm audit --omit=dev` to `0`**.

---

## 3. Exact Safe Upgrade Commands (Post-Staging, on a New Branch Only)

```powershell
# Only AFTER the owner approves and pushes the current Staging baseline commit:
git checkout -b chore/security-deps-rr7-vite6 release/anthariksha-dec-2026
npm install react-router-dom@7.18.8
npm install -D vite@6.4.6
npm audit --json           # expect 0 total vulnerabilities
npm run build:staging
npm run quality:gate       # expect 72/72 PASS (with .git & supabase/.temp present)
```
*(Verify Vercel Project Settings uses Node `20.x` or `22.x` before merging `react-router-dom@7.18.8`.)*
