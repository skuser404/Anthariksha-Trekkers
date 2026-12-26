# 271 — React Router v7 Compatibility Report (Isolated Experiment)

- **Date / Time (IST):** 2026-12-26 11:35 IST
- **Scope:** Isolated compatibility and security evaluation of upgrading `react-router-dom` `6.30.6` → `7.18.8` (resolving transitive `react-router@6.30.6` → `7.18.8`). **Original repository untouched.**
- **Isolated Directory:** `C:\Users\sk903\.gemini\antigravity\brain\a4471444-18a7-4347-ae33-2756932c5a03\scratch\phase3-isolated`
- **Runtime:** `Node v26.15.0` · `npm 11.21.3` · `React 18.3.1` · `Vite 5.4.21` (during Phase C)

---

## 1. Methodology & Advisory Verification

1. Verified `6.30.6` is the **final release on the React Router 6.x line** (`npm view react-router-dom versions` → `[6.30.2 .. 6.30.6]`; **zero 6.x security backports exist**).
2. Verified all 4 official `react-router` advisories and first patched versions:

| Advisory ID | CVE | Affected Range | First Patched | Severity | Exploit Prerequisites & Exposure in This SPA |
| --- | --- | --- | :---: | :---: | --- |
| `GHSA-x8j4-g9rr-8j87` | `CVE-2026-139998` | `6.0.0 – 7.18.2` | **`7.18.3`** *(and `8.3.1`)* | **HIGH** | Polynomial ReDoS in `matchPath`/`matchRoutes` trailing-slash handling. No shared Node SSR server here; crafted URL can stall one visitor's browser tab only. |
| `GHSA-7m2v-44vx-v55w` | `CVE-2026-139997` | `6.4.0 – 7.18.2` | **`7.18.3`** | MODERATE | Open redirect via tab character in `redirect()` paths. This app has `0` calls to `redirect()`. |
| `GHSA-wrjc-x8rr-h8h6` | `CVE-2026-53669` | `6.0.0 – 7.17.x` | **`7.18.0`** | MODERATE | Backslash open redirect in `<Link>`/`useNavigate`. Partially mitigated by `safeInternalPath` (`src/lib/safeRedirect.js`); upgrade closes framework gap. |
| `GHSA-337j-9hxr-rhxg` | `CVE-2026-53666` | `6.4.0 – 7.17.x` | **`7.18.0`** | MODERATE | Constructor injection via `deserializeErrors()` in SSR hydration. Not used (pure CSR + static HTML prerender). |

3. Installed `react-router-dom@7.18.8` (latest 7.x patch) in the isolated copy (`npm install react-router-dom@7.18.8 --no-audit --no-fund`). **Zero source-code edits made.**

---

## 2. Commands Executed & Actual Results

```powershell
npm.cmd install react-router-dom@7.18.8 --no-audit --no-fund
npm.cmd ls react-router react-router-dom --depth=2
npm.cmd audit --omit=dev --json
npm.cmd audit --json
npm.cmd run build:staging   # mock env: phase3mockref
npm.cmd run quality:gate
```

- **Install:** `added 2 packages, removed 1 package, and changed 2 packages in 4s` (`exit 0`). Resolved: `react-router-dom@7.18.8` → `react-router@7.18.8`.
- **Prod Audit (`--omit=dev`):** **`{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}`** (down from `2`: `1 High + 1 Moderate`).
- **Full Audit:** `{"info":0,"low":0,"moderate":1,"high":0,"critical":1,"total":2}` (`['esbuild', 'vite']` only — all React Router advisories cleared!).
- **Staging Build (mock env):** **PASS** (`24.29s`, `2,191` modules vs `2,185` baseline, `217` prerendered pages, `217` sitemap URLs).
  - `react-vendor`: `164.42 kB` (`53.64 kB` gz) → **`181.40 kB` (`59.62 kB` gz)** (`+16.98 kB` raw / `+5.98 kB` gz).
  - `index.js`: `734.38 kB` → `734.38 kB` (`±0.00 kB`).
- **Quality Gate:** **`68/72 PASS, 4 FAIL`** — **zero React Router regressions!** All 4 failures were strictly missing `.git` / `supabase/.temp/project-ref` inside the isolated copy (`scan:secrets`, `test_master_repair_suite.mjs`, `test_modal_nav_and_catalogue.mjs` #8, `test_ny27_static_availability.mjs` U-1).

---

## 3. Compatibility Checklist

| Area | Verification Evidence | Result |
| --- | --- | :---: |
| Declarative route definitions (`<BrowserRouter>`, `<Routes>`, `<Route>`, `<Outlet>`, `<Navigate>`) | `AppRouter.jsx`, `build:staging`, `test_route_crawler.mjs` (`PASS`), `test_seo_sitemap.mjs` (`PASS`) | **PASS** |
| Loaders / actions / SSR hydration | Confirmed `0` occurrences (`createBrowserRouter`, `useLoaderData`, `redirect(`, `deserializeErrors`) | **N/A** |
| Auth, IAM, admin permissions, protected routes | `test_customer_auth.mjs` (`PASS`), `test_iam.mjs` (`PASS`), `test_phase2_tech_security.mjs` (`PASS`), `test_admin_catalogue_and_pricing.mjs` (`PASS`) | **PASS** |
| `MemoryRouter` test imports (`4` suites) | `test_kyatanamakki_ny27_static.mjs`, `test_modal_nav_and_catalogue.mjs` (7/8, #8 only failed on missing `.git`), `test_ny27_static_availability.mjs` (13/14, U-1 only failed on missing `.git`), `test_phase2_trek_discovery.mjs` | **PASS** |
| Direct URLs, nested routes, Explore navigation (Edge browser) | `test_explore_navigation_e2e.mjs` (`30,913 ms`, **PASS**), `test_seo_42.mjs` (`PASS`) | **PASS** |
| Code changes required for migration | **None** (`0` files edited) | **PASS** |
| Google OAuth live callback & real browser refresh | Not testable offline with mock Supabase ref — must be smoke-tested on Staging Preview after PR merge | **LIMITATION** |

---

## 4. Failures, Limitations & Outstanding Risks
- **Isolated-copy limitation:** Live Google OAuth callback, real Supabase session refresh, and Vercel edge routing (`vercel.json`) were NOT exercised against a hosted server in this offline test.
- **Node engine requirement:** `react-router-dom@7.18.8` requires `node >= 20.0.0` (local is `v26.15.0`; owner must confirm Vercel Project Settings uses Node `20.x` or `22.x`).
- **Bundle delta:** `+5.98 kB` gzip on `react-vendor` (negligible).
- **Security residual (if deferred):** Keeping `6.30.6` leaves 1 High + 3 Moderate advisories on production builds.

## 5. Recommendation
**`UPGRADE REQUIRED BEFORE PRODUCTION`** (and strongly recommended right after the Staging baseline commit lands, as a clean 1-line `package.json` PR). Zero code changes were needed, all production advisories dropped to `0`, and zero application regressions occurred.
