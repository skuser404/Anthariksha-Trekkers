# 273 — Isolated Upgrade Test Results (Baseline vs RR 7.18.8 vs RR 7.18.8 + Vite 6.4.6)

- **Date / Time (IST):** 2026-12-26 11:36 IST
- **Isolated Directory:** `C:\Users\sk903\.gemini\antigravity\brain\a4471444-18a7-4347-ae33-2756932c5a03\scratch\phase3-isolated`
- **Isolation Proof:** `BAD_ITEMS_COUNT=0` (zero `.env*`, `.git`, `supabase/.temp`, `*.pem`, `*.key`); synthetic mock refs (`phase3mockref` / `phase3prodmock`) only.
- **Original Repo Integrity Verified After All Tests:**
  - `package.json` SHA-256: `541F7DD7D511A4041B76533C87E9FDF137C9BB37B6C9441E02842084B00799E9` (**unchanged**)
  - `package-lock.json` SHA-256: `8B13426BA7B7E926446E7B00F0E914F5FE58839B57DEFCFFFE6D1B030BB7D88B` (**unchanged**)
  - Branch / HEAD: `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac` (`STAGED=0 MOD=76 UNTR=85` prior to writing Reports `271`–`275`).

---

## 1. Side-by-Side Comparison Matrix

| Metric | Phase 2 Baseline (`RR 6.30.6` + `Vite 5.4.21` + `esbuild 0.21.5`) | Isolated Phase C (`RR 7.18.8` + `Vite 5.4.21`) | Isolated Phase D (`RR 7.18.8` + `Vite 6.4.6` + `esbuild 0.25.12`) | Delta (D vs Baseline) |
| --- | :---: | :---: | :---: | :---: |
| `npm audit --omit=dev` | `2` (`1H, 1M`) | **`0`** | **`0`** | **`−2` (100% cleared)** |
| `npm audit` (full) | `4` (`1C, 1H, 2M`) | `2` (`1C, 1M`) | **`0`** | **`−4` (14→0 GHSAs)** |
| `build:staging` | PASS (`23.36s`) | PASS (`24.29s`) | PASS (`22.86s` / `19.01s`) | Faster |
| `build:production` (mock) | *(not rerun in baseline)* | *(not rerun)* | PASS (`17.88s`) | **Verified** |
| Modules transformed | `2,185` | `2,191` | `2,190` | `+5` |
| Prerendered HTML / Sitemap | `217` / `217` | `217` / `217` | `217` / `217` | Identical |
| `index.html` | `4.19 kB` (`1.45` gz) | `4.19 kB` (`1.45` gz) | `4.21 kB` (`1.45` gz) | `±0.00 kB` gz |
| `index.css` | `194.41 kB` (`32.27` gz) | `194.41 kB` (`32.27` gz) | `194.36 kB` (`32.26` gz) | `−0.01 kB` gz |
| `react-vendor` | `164.42 kB` (`53.64` gz) | `181.40 kB` (`59.62` gz) | `182.64 kB` (`60.22` gz) | `+6.58 kB` gz |
| `index.js` | `734.38 kB` (`219.18` gz) | `734.38 kB` (`219.18` gz) | `736.31 kB` (`219.26` gz) | `+0.08 kB` gz |
| `supabase-vendor` | `210.49 kB` (`54.55` gz) | `210.49 kB` (`54.55` gz) | `210.50 kB` (`54.55` gz) | `±0.00 kB` gz |
| `AdminRouter` | `144.52 kB` (`42.21` gz) | `144.52 kB` (`42.21` gz) | `144.67 kB` (`42.21` gz) | `±0.00 kB` gz |
| `motion-vendor` | `123.68 kB` (`41.28` gz) | `123.68 kB` (`41.28` gz) | `123.77 kB` (`41.34` gz) | `+0.06 kB` gz |
| `catalogue-data` | `73.59 kB` (`21.91` gz) | `73.59 kB` (`21.91` gz) | `73.93 kB` (`21.91` gz) | `±0.00 kB` gz |
| `quality:gate` | `72/72` *(Phase 2, w/ `.git` & `.temp`)* | `68/72` *(4 harness omissions)* | **`68/72`** *(4 harness omissions)* | **`0` regressions** |
| `test_explore_navigation_e2e.mjs` (Edge) | `25,740 ms` PASS | `30,913 ms` PASS | **`15,966 ms` PASS** | Faster |

---

## 2. Exact Breakdown of the 4 Isolated-Copy Failures (Zero App Regressions)

| Suite | Subtest / Reason | Root Cause in Isolated Copy | Real Regression? |
| --- | --- | --- | :---: |
| `scan:secrets` | `fatal: not a git repository` | `.git` excluded deliberately from `phase3-isolated` | **NO** |
| `test_master_repair_suite.mjs` | `8/9 PASS` — `ENOENT ... supabase/.temp/project-ref` | `supabase/.temp` excluded deliberately so isolated copy cannot reference linked Supabase project | **NO** |
| `test_modal_nav_and_catalogue.mjs` | `7/8 PASS` — #8 runs `git diff --quiet HEAD -- src/lib/explorePlaces.js` | `.git` excluded deliberately | **NO** |
| `test_ny27_static_availability.mjs` | `13/14 PASS` — U-1 runs `git diff --quiet HEAD -- src/lib/explorePlaces.js` | `.git` excluded deliberately | **NO** |

- **Skipped tests:** `0` (`skip=0`).
- **Passing suites in Phase D (all 68):** SQL validation, RPC contracts, platform health, Admin catalogue & pricing, control-room scroll, booking/payment/ticketing/consent/coupons/campaigns/NY27 variants, customer auth, IAM, RBAC, Skandagiri 10-layer lock + `+91 91878 76375` contact, reviews/moderation, festivals/themes/overlays, Edge Explore E2E, SEO `42`/content/performance/sitemap/sprints A & B1, route crawler, SQLi/RLS, WhatsApp/email/invoices/certificates/trek-lead suites.

---

## 3. Limitations & Untested Live Items
- Live hosted Supabase Auth/Google OAuth callback, live DB RPC enforcement, live email delivery, and Vercel Edge runtime (`vercel.json` headers/redirects + Node `20.x`/`22.x`) require re-verification after deploying the upgraded branch to Staging Preview.
- `scan:secrets`, `test_master_repair_suite`, and the two `git diff` assertions must be re-run in the real Git branch once the owner applies the PR (expect **`72/72 PASS`**).
