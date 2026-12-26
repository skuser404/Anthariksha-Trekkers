# 254 — Security & Dependency Remediation Plan

- **Date:** 2026-12-26 04:40 IST
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Release Branch:** `release/anthariksha-dec-2026` (**NO major upgrades executed on this branch**)
- **Local Node Runtime:** `v26.15.0`
- **Installed Versions:** `react-router@6.30.6`, `react-router-dom@6.30.6`, `vite@5.4.21`, `esbuild@0.21.5`, `@vitejs/plugin-react@4.7.0`, `react@18.3.1`, `@supabase/supabase-js@2.106.1`
- **Status:** **`BLOCKED — SEPARATE POST-STAGING UPGRADE PRs REQUIRED`**

---

## 1. Complete Advisory Inventory (`npm audit --json` — 14 Distinct GHSAs)

`npm audit --json` reports `4` vulnerable packages (`1 critical, 1 high, 2 moderate`) spanning **`14` distinct GHSA advisories** (`prod: 23`, `dev: 183`, `total: 205` packages):

| # | Package | Path / Scope | Installed | Advisory | Severity | CWE / CVSS | Exploitability in This Architecture |
| --- | --- | --- | :---: | --- | :---: | --- | --- |
| 1 | `react-router` | `react-router-dom` → `react-router` (**Prod**) | `6.30.6` | `GHSA-x8j4-g9rr-8j87` | **HIGH** | CWE-400/1333 | Polynomial ReDoS in `matchPath`/`matchRoutes` trailing-slash handling. **SPA (no Node SSR server):** cannot DoS a shared server; crafted URL could stall a single visitor's browser tab. |
| 2 | `react-router` | transitive (**Prod**) | `6.30.6` | `GHSA-337j-9hxr-rhxg` | MODERATE | CWE-470 / **6.1** | Arbitrary constructor injection via `deserializeErrors()` in SSR hydration. **Not exploited:** this app uses pure CSR + static HTML prerender (zero SSR hydration / `deserializeErrors`). |
| 3 | `react-router` | transitive (**Prod**) | `6.30.6` | `GHSA-wrjc-x8rr-h8h6` | MODERATE | CWE-601 | Open redirect via backslash in `<Link>`/`useNavigate` (CVE-2025-68470 bypass). Partially mitigated by `safeInternalPath` (`src/lib/safeRedirect.js`); upgrade closes framework gap. |
| 4 | `react-router` | transitive (**Prod**) | `6.30.6` | `GHSA-7m2v-44vx-v55w` | MODERATE | CWE-601 | Open redirect via tab character in `redirect()` (bypass of CVE-2026-53669 / CVE-2026-40181). **Not used directly:** `redirect(` count = `0` in `src/`. |
| 5 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-p4f5-76q4-ffq7` | **CRITICAL** | CWE-116 | Network-exposed dev server permits RCE (`>=4.0.0 <6.4.6`). **Not shipped to Vercel `dist/`.** Locally mitigated by `server.host: '127.0.0.1'` (`vite.config.js:31`). **CRITICAL if `--host` is ever passed.** |
| 6 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-587h-7wmj-h5pm` | **HIGH** | CWE-77 | `launch-editor` `fs.existsSync()` bypass **on Windows**. **Relevant locally** (this dev machine runs Windows) when clicking error-overlay editor links. |
| 7 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-v6wh-96g9-6wx3` | MODERATE | CWE-73/522 | `launch-editor` NTLMv2 hash disclosure via UNC path **on Windows**. |
| 8 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-698v-4r3x-3vcv` | MODERATE | CWE-78 | `launch-editor` `escapeCmdArgs()` omits `%` escaping **on Windows**. |
| 9 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-r825-w8mm-5pxw` | MODERATE | CWE-88 | `launch-editor` CLI flag misinterpretation / command execution. |
| 10 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-4w7w-66w2-5vf9` | MODERATE | CWE-22/200 | Path traversal in optimized deps `.map` handling (dev server only; `build.sourcemap: false`). |
| 11 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-fx2h-pf6j-xcff` | MODERATE | CWE-22/200 | `server.fs.deny` bypass **on Windows** alternate paths (dev server only). |
| 12 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-rq7h-c2jc-7f22` | MODERATE | CWE-22/284 | `server.fs.allow` bypass on non-Windows. |
| 13 | `vite` | **Direct (Dev)** | `5.4.21` | `GHSA-9jrq-w75r-8gcw` | LOW | CWE-80 | Cross-origin script execution via Vite custom middleware (dev server only). |
| 14 | `esbuild` | `vite` → `esbuild` (**Dev**) | `0.21.5` | `GHSA-67mh-4wv8-2f99` | MODERATE | CWE-346 / **5.3** | Any website can send requests to dev server and read response (`<=0.24.2`). |

*(Note: `npm audit` reports `react-router-dom` as Moderate because it re-exports `react-router`; upgrading `react-router-dom` resolves both.)*

---

## 2. Verified Official Compatibility Matrix (`npm view` — Read-Only)

| Target Package | `peerDependencies` | `dependencies.esbuild` | `engines.node` | `@vitejs/plugin-react` Compat | Risk Tier |
| --- | --- | :---: | :---: | --- | :---: |
| `react-router-dom@7.18.8` | `react >= 18`, `react-dom >= 18` | N/A | `>=20.0.0` | N/A | **LOW–MED** |
| **`vite@6.4.6`** *(Recommended first step)* | optional CSS/terser only | **`^0.25.0`** *(fixes `GHSA-67mh-4wv8-2f99`!)* | `^18.0.0 \|\| ^20.0.0 \|\| >=22.0.0` | **`@vitejs/plugin-react@4.7.0` ALREADY compatible** (`^4.2\|\|^5\|\|^6\|\|^7`) | **LOW** |
| `vite@7.3.8` | optional CSS/terser only | `^0.27.0 \|\| ^0.28.0` | `^20.19.0 \|\| >=22.12.0` | `@vitejs/plugin-react@4.7.0` compatible | MED |
| `vite@8.4.6` *(reported by `npm audit fix --force`)* | optional CSS/terser + `@vitejs/devtools` | `^0.27.0 \|\| ^0.28.0` | `^20.19.0 \|\| >=22.12.0` | **Forces `@vitejs/plugin-react@6.4.0` (Rolldown/oxc!)** | **HIGH** |

> **Key Architectural Discovery:** Do **NOT** blindly run `npm audit fix --force` to jump from Vite 5 → Vite 8 (Rolldown + `@vitejs/plugin-react@6`). **`vite@6.4.6` resolves ALL 9 Vite advisories AND upgrades `esbuild` to `^0.25.0` (closing `GHSA-67mh-4wv8-2f99`) while preserving Rollup `manualChunks`, `@vitejs/plugin-react@4.7.0`, Tailwind 3.4, PostCSS 8, and Node 18/20/22+ compatibility!**

---

## 3. Codebase React Router API Audit (Zero Data-Router / SSR APIs)

Scanned all files in `src/` and `scripts/` importing `react-router-dom`:
- **Used APIs:** `BrowserRouter` (`3`), `Routes` (`27`), `Route` (`213`), `Outlet` (`3`), `Navigate` (`8`), `useLocation` (`42`), `useNavigate` (`20`), `useSearchParams` (`13`), `useParams` (`10`), `Link`/`NavLink`, and `MemoryRouter` (`4` test scripts).
- **NOT Used:** `createBrowserRouter`, `createHashRouter`, `RouterProvider`, `useLoaderData`, `useActionData`, `useRouteError`, `redirect()`, `deserializeErrors`, loaders, or actions.
- **Implication:** Auth/RBAC guards, `ErrorBoundary`, `AppRouter.jsx`, `ScrollManager.jsx`, `SeoManager.jsx`, and `AuthReturnForwarder.jsx` do not depend on React Router data-router semantics.

### React Router v7 Breaking-Change Checks Required in PR 1
1. Trailing-slash & wildcard (`*`) matching changes in `<Routes>`.
2. `useNavigate()` / `<Navigate>` state and relative path resolution (especially `../` and `AuthReturnForwarder.jsx`).
3. `MemoryRouter` import path stays valid in `react-router-dom` v7 (verify all 4 SSR/render test scripts: `test_kyatanamakki_ny27_static.mjs`, `test_modal_nav_and_catalogue.mjs`, `test_ny27_static_availability.mjs`, `test_phase2_trek_discovery.mjs`).
4. Verify Vercel Node runtime is `>= 20.x` (matches `engines.node`).
5. Confirm `package.json` `manualChunks['react-vendor']` bundles cleanly (`react-router-dom@7.18.8`).

### Vite 6.4.6 Breaking-Change Checks Required in PR 2
1. Confirm `scripts/build.mjs`, `scripts/envGuard.mjs`, `scripts/devOrigin.mjs`, `scripts/devPortGuard.mjs`, `scripts/sitemapPlugin.mjs`, and `scripts/prerender.mjs` work with Vite 6's `build()` / Environment API compatibility.
2. Verify `vite.config.js` `rollupOptions.output.manualChunks` produces identical chunk layout and no circular-chunk warnings.
3. Verify `tailwindcss@3.4.4` + `postcss@8.4.38` + `autoprefixer@10.4.19` CSS output matches Report 247.
4. Verify `esbuild` resolved version in `package-lock.json` is `>= 0.25.0` (closing `GHSA-67mh-4wv8-2f99`).

---

## 4. Recommended Two-PR Sequence & Regression Procedure (Post-Staging Approval)

*(Do NOT execute on `release/anthariksha-dec-2026`.)*

### PR 1 — `upgrade/react-router-v7` (Priority 1 — Production Dependency)
```powershell
git checkout -b upgrade/react-router-v7 release/anthariksha-dec-2026
npm install react-router-dom@7.18.8
npm run build:staging
npm run build:production   # only in CI / env with prod vars
npm run quality:gate
npm audit --omit=dev --json   # expect 0 prod vulnerabilities!
```
- **Manual Smoke:** `/`, `/experiences/kudremukh`, `/experiences/skandagiri`, `/tamil-nadu/itineraries/...`, `/unknown-slug`, browser back/forward, `/login` Google OAuth return, `/my-bookings`, `/control-room` auth redirect, `/trek-lead`.

### PR 2 — `upgrade/vite-6-4-6` (Priority 2 — Dev/Build Dependency)
```powershell
git checkout -b upgrade/vite-6-4-6 upgrade/react-router-v7
npm install -D vite@6.4.6
npm run build:staging
npm run quality:gate
npm audit --json   # expect 0 vulnerabilities across prod + dev!
```
- **Safety Until PR 2 Merges:** Never run `vite --host` or expose port `5173`/`4173` on a LAN/public network; do not click untrusted stack-trace editor links on Windows.

---

## 5. Disposable Proof-of-Compatibility Status & Remaining Risks
- **Compatibility proof executed on release branch?** **No** (strictly prohibited by owner rule; `package.json` & `package-lock.json` remain untouched).
- **Static compatibility proof completed?** **Yes** (`npm view` peerDeps/engines/esbuild + full `src/` API usage grep).
- **Disposable test-copy build proof:** **`NOT TESTED`** (deferred until owner approves branching `upgrade/react-router-v7` and `upgrade/vite-6-4-6` after Staging release candidate is pushed, avoiding duplicate 200 MB `node_modules` installs on the working drive).
- **Remaining Risks:** Until PR 1 & PR 2 land, `npm audit --omit=dev` retains `1 High` + `3 Moderate` (`react-router`), and full `npm audit` retains `1 Critical` + `1 High` + `7 Moderate` + `1 Low` (`vite`/`esbuild` dev-only).
