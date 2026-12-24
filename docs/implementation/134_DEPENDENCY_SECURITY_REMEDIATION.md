# 134 — Dependency Security Remediation

**Date:** 2026-12-25 (IST)  
**Command Evidence:** `npm audit --json` and `npm audit --omit=dev --json` (Node `v26.15.0`, lockfile preserved)

## 1. Exact Audit Findings

| Package | Scope | Direct? | Severity | Installed / Vulnerable Range | Patched Version (`fixAvailable`) | Major Bump? |
| --- | --- | --- | --- | --- | --- | --- |
| `react-router` | Runtime (`dependencies`) | No (via `react-router-dom`) | **High** | `6.0.0 - 7.18.2` | `react-router-dom@7.18.8` | **YES (6 → 7)** |
| `react-router-dom` | Runtime (`dependencies`) | **Yes** | **Moderate** | `6.0.0-alpha.0 - 7.17.0` | `react-router-dom@7.18.8` | **YES (6 → 7)** |
| `vite` | Build / Dev (`devDependencies`) | **Yes** | **Critical** | `<=6.4.5` | `vite@8.4.6` | **YES (5 → 8)** |
| `esbuild` | Build / Dev (`devDependencies`) | No (via `vite`) | **Moderate** | `<=0.24.2` | `vite@8.4.6` | **YES (5 → 8)** |

**Counts:**
- Production runtime (`--omit=dev`): `2` total (`0` critical, `1` high, `1` moderate, `0` low).
- Full dependency tree (incl. `devDependencies`): `4` total (`1` critical, `1` high, `2` moderate, `0` low).

## 2. Advisory-by-Advisory Exposure Analysis

### `react-router` / `react-router-dom` (latest `6.x` is `6.30.6` — still vulnerable)
1. **GHSA-wrjc-x8rr-h8h6** (Open redirect via backslash in `<Link>`/`useNavigate`, `<7.18.0`): Static audit confirms navigation links in `src/` use relative internal paths or validated HTTPS URLs; user-supplied `to=` redirects should continue being rejected if external.
2. **GHSA-337j-9hxr-rhxg** (Constructor injection via `deserializeErrors()` in SSR hydration, `<7.18.0`): **Not reachable** — this repository is a client-side SPA (`appType: 'spa'`) and `deserializeErrors` does not appear anywhere in `src/`.
3. **GHSA-7m2v-44vx-v55w** (Open redirect via tab character in `redirect()` paths, `<7.18.3`): **Low reachability** — `src/` does not import `redirect` from `react-router`/`react-router-dom`.
4. **GHSA-x8j4-g9rr-8j87** (Polynomial-time ReDoS in `matchPath`/`matchRoutes` trailing-slash handling, `<7.18.3`): Static routes only; mitigated operationally by Vercel `trailingSlash: false` + short URL lengths.

### `vite` / `esbuild` (`devDependencies` only — NOT shipped in `dist/`)
- **9 Vite GHSAs** (`<=6.4.5`): `GHSA-4w7w-66w2-5vf9` (`.map` path traversal; `build.sourcemap: false`), `GHSA-v6wh-96g9-6wx3` / `GHSA-698v-4r3x-3vcv` / `GHSA-r825-w8mm-5pxw` / `GHSA-587h-7wmj-h5pm` (Windows `launch-editor`), `GHSA-9jrq-w75r-8gcw` (custom middleware), `GHSA-rq7h-c2jc-7f22` (`server.fs.allow`), `GHSA-fx2h-pf6j-xcff` (`server.fs.deny` Windows), **`GHSA-p4f5-76q4-ffq7` (network-exposed dev server RCE, `>=4.0.0 <6.4.6`)**.
- **`esbuild` GHSA-67mh-4wv8-2f99** (`<=0.24.2`): dev-server CORS read exposure.
- **Concrete Local Mitigation Already Verified in `vite.config.js`:**
  - `server: { host: '127.0.0.1', port: 5173, strictPort: true }` (loopback-only — NOT network-exposed!)
  - `preview: { host: '127.0.0.1', port: 4173, strictPort: true }` (loopback-only)
  - `build.sourcemap: false`
  - Vercel serves static `dist/` assets (Vite dev server never runs in Preview or Production).

## 3. Remediation Decision (No Blind Major Upgrades)
- **Zero SemVer-compatible patches exist** (`react-router-dom@6.30.6` does not patch the 4 advisories; `vite@5.4.x` does not patch the 9 advisories).
- Per release-safety policy, neither `package.json` nor `package-lock.json` was force-upgraded across major versions on the release branch (`vite` 5→8 also impacts `@vitejs/plugin-react@^4.3.1`, and `react-router-dom` 6→7 alters route/future-flag behavior).
- **Recommended Isolated Follow-Up Branch (`chore/deps-vite8-rr7`):**
  1. Upgrade `react-router-dom` to `^7.18.8` (or latest `7.x`) and test all 217 routes + `AppRouter` + `AdminRouter` + `e2e_routes_sweep.mjs`.
  2. Upgrade `vite` to `^8.4.6` + compatible `@vitejs/plugin-react` major, validate `vite.config.js`, `scripts/build.mjs`, `scripts/prerender.mjs`, `scripts/sitemapPlugin.mjs`, and `build:staging` + `build:production`.
  3. Re-run `npm audit`, `npm run quality:gate`, and Chrome E2E before merging.

## 4. Classification
- **Mitigations (loopback binding, `sourcemap: false`, SPA surface audit):** **IMPLEMENTED AND VERIFIED**
- **Major version upgrades (`vite@8.4.6`, `react-router-dom@7.18.8`):** **OWNER ACTION REQUIRED** (dedicated upgrade branch; intentionally not forced into release branch).
