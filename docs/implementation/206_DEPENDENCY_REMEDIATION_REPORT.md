# 206 — Dependency Remediation Report (Phase 15)

- **Date:** `2026-12-25`
- **Dedicated Branch Status:** `chore/deps-vite8-rr7` does **not** exist locally or on `origin` yet (`git branch -a`). **No major upgrades were forced onto `release/anthariksha-dec-2026`.**

## 1. Exact `npm audit --json` Findings (Observed 2026-12-25)
- **Production dependencies (`--omit=dev`):** `total=2` (`info=0`, `low=0`, `moderate=1`, `high=1`, `critical=0`)
- **All dependencies (incl. dev):** `total=4` (`info=0`, `low=0`, `moderate=2`, `high=1`, `critical=1`)

| Package | Range | Severity | Direct? | Fix Available | Advisory Summary |
|---|---|---|---|---|---|
| `esbuild` | `<=0.24.2` | `moderate` | No (via `vite`) | `vite@8.4.6` (**SemVer-major**) | Dev server cross-origin request exposure (dev-only) |
| `react-router` | `6.0.0 - 7.18.2` | **`high`** | No (via `react-router-dom`) | `react-router-dom@7.18.8` (**SemVer-major**) | Open redirect via backslash/tab bypasses (`CVE-2025-68470` / `CVE-2026-53669` / `CVE-2026-40181`), `deserializeErrors()` constructor injection (SSR), `matchPath` ReDoS |
| `react-router-dom` | `6.0.0-alpha.0 - 7.17.0` | `moderate` | Yes | `react-router-dom@7.18.8` (**SemVer-major**) | Pulls vulnerable `react-router` |
| `vite` | `<=6.4.5` | **`critical`** | Yes (devDep) | `vite@8.4.6` (**SemVer-major**) | Dev-server Windows path traversal / `launch-editor` / `server.fs.deny` / `.map` path traversal (build/dev tool, not shipped in browser bundle) |

## 2. Production Exposure Assessment
- **`vite` (`critical`) & `esbuild` (`moderate`):** **Dev/build-time only** (`devDependencies`); mitigated operationally by never exposing Vite dev server to untrusted networks.
- **`react-router` (`high`) / `react-router-dom` (`moderate`):** Ships in client bundle. SSR `deserializeErrors()` does not apply to this client-rendered SPA, and internal redirects are guarded by `safeInternalPath()`; however, upgrading to `react-router-dom@7.18.8` should still be completed in isolation to eliminate the `high` CVE findings.

## 3. Safe Isolated Migration Plan (`chore/deps-vite8-rr7`)
1. Branch cleanly from `release/anthariksha-dec-2026`: `git checkout -b chore/deps-vite8-rr7` (do **not** mix with database rollout).
2. Upgrade `react-router-dom` (`6 -> 7`) first and verify route guards, `useSearchParams`, `Link`, `/experiences/*`, `/login`, `/control-room`, and `test_route_crawler.mjs` + `e2e_routes_sweep.mjs`.
3. Upgrade `vite` (`5 -> 8`) + `@vitejs/plugin-react` compatibility and verify `scripts/build.mjs`, `scripts/envGuard.mjs`, `dist/sitemap.xml` (`217` URLs), and `test_seo_42.mjs dist`.
4. Re-run `npm.cmd audit`, `quality:gate`, and headless Chromium responsive + route sweep before opening a dedicated PR.
