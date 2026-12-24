# 18: SEO Sprint A test results

**Date:** 22 December 2026
**Where:** worktree `D:\AT\anthariksha-seo-sprint-a`, branch `review/seo-sprint-a`, uncommitted changes on top of `d778a8e`
**Machine:** Windows 10 Pro 19045, Node v26.15.0, Chrome (installed), `playwright-core` 1.66.1. Playwright was installed in the session scratch folder only; `package.json` was not changed.

Every result below was executed in this run. Phase 2's results (SEO_11, the SEO_15 runbook: 45/45 scripts) are historical evidence only and are not reused here.

## 1. Builds

| Build | Command | Result |
|---|---|---|
| Baseline (unchanged `d778a8e`) | `npx vite build --mode staging`, with `.env.staging.local` values loaded into the process environment only | Exit 0. 217 static pages, sitemap 217 URLs (static catalogue). Main chunk 833.25 kB / gzip 245.52 kB |
| Sprint A | Same command | Exit 0. 217 pages, 217 URLs. Main chunk 834.82 kB / gzip 246.13 kB |

A local staging build writes no `lastmod`, by design. The live sitemap has 178/217 (fetched 22 Dec 2026).

## 2. Test suites

| Suite | Command | Baseline | Sprint A |
|---|---|---|---|
| Sprint A regression (new) | `node scripts/test_seo_sprint_a.mjs` | n/a | **22/22** (including the built-page check of all 217 pages) |
| SEO sitemap | `npm run test:seo` (`node scripts/test_seo_sitemap.mjs`) | 16/16 | **16/16** |
| SEO sitemap with dist | `SEO_CHECK_DIST=1 node scripts/test_seo_sitemap.mjs` | not run | **18/18** |
| SEO content | `node scripts/test_seo_content.mjs` | 12/12 | **12/12** |
| SEO performance (page-weight rules) | `node scripts/test_seo_performance.mjs` | 10/10 | **10/10** |
| Site | `node scripts/test_site.mjs` | 23 passed, 1 failed | 23 passed, **1 failed (same failure)** |
| Security | `node scripts/test_security.mjs` | 7/7 | **7/7** |
| Hardening | `node scripts/test_booking_consent_hardening.mjs` | 13/13, 1 skipped | **13/13, 1 skipped** |
| Secret scan | `node scripts/scan_secrets.mjs` | exit 0 | **exit 0**; only public publishable/anon keys reported as INFO; no values printed |
| Festival scenes | `node scripts/test_festival_scenes.mjs` | 16/16 | **16/16** |
| Gokarna campaign | `node scripts/test_trending_gokarna_campaign.mjs` | 8 passed, 1 failed (no `dist/` yet) | **9/9** |
| Route crawler | `node scripts/test_route_crawler.mjs` | 7/7 | **7/7** |
| Modal navigation | `node scripts/test_modal_nav_and_catalogue.mjs` | 8/8 | **8/8** |
| Mobile and UI | `node scripts/test_mobile_and_ui_redesign.mjs` | 10/10 | **10/10** |
| **All test scripts** | each `scripts/test_*.mjs` with a 180 s limit | not run | **43/46 scripts exit 0** |

**The 3 failing scripts are environmental. None is caused by Sprint A.**
- `test_site`, "Step 22 SQL…": the expected text has LF line endings and this Windows worktree has CRLF. The failure is identical to the baseline's (`diff` of the FAIL lines is empty).
- `test_backend_steps_66_76` (2 checks) and `test_iam` (1 check): `ENOENT … ANTHARIKSHA_PRODUCTION_SQL\…`. That folder is git-ignored and absent from worktrees.

The SEO_15 runbook lists the same three. They were not forced to pass: no production SQL was copied, and no test was edited.

## 3. All 217 prerendered pages: baseline versus Sprint A

**Method:** a page scanner (session scratch folder `scan_pages.mjs`) read every sitemap URL's HTML in each `dist/`. It recorded title, description, canonical, robots, H1s, JSON-LD types and `@id`s, links, images, alt text, word count, preloads and the fonts link.

| Field | Baseline | Sprint A | Change |
|---|---|---|---|
| Pages | 217 | 217 | — |
| Self-canonical | 217 | 217 | none |
| Exactly one H1 | 217 | 217 | none (H1 text unchanged on all pages) |
| `noindex` on sitemap pages | 0 | 0 | none |
| Title / description | — | — | unchanged on all 217 |
| Images / images without alt | 258 / 0 | same | none |
| Picture preloads, fonts link | — | — | unchanged on all 217 (fonts link 217/217) |
| JSON-LD blocks | 623 | 623 | same count; `@id`s added on all 217 |
| Links | — | +8 per page | the static footer, all 217 |
| Words | — | +17 per page | the footer labels |

The built-page check in `test_seo_sprint_a.mjs` also confirms, on every page:
- one footer with all 8 links;
- exactly one top-level TravelAgency block, with the shared `@id`;
- every `provider` refers to it by `@id`;
- one H1;
- the correct canonical;
- no robots meta.

`app-shell.html` and `404.html` keep `noindex` and have no footer.

## 4. Browser tests (headless Chrome, local build)

**Server:** a scratch static server that copies `vercel.json`: files first, then the app-shell rewrites, otherwise `404.html` with HTTP 404.

Spot checks with `curl`:
- `/experiences/no-such-trek-xyz` → 200 with `noindex, follow`;
- `/no-such-page` → 404 with `noindex`.

**Viewports:** desktop 1366×900; phone 390×844 (touch, DPR 3). The app reads the **staging** database with the public key, read-only.

Command: `node sprint_a_browser.mjs http://127.0.0.1:4180 <out>`, from the scratch folder. **Result: 18/18 passed.**

| Check | Desktop | Phone |
|---|---|---|
| A1: logo on `/` after scrolling 2400 px → top, URL `/`, history length unchanged (2→2) | PASS | PASS |
| A1: keyboard (focus the logo, Enter) → top | PASS | PASS |
| A1: logo on `/about` → `/` at the top, H1 present | PASS | PASS |
| A1: logo on `/?tab=treks#search` → clean `/` at the top | PASS | PASS |
| A1: drawer logo (phone): drawer closes, page at the top, page scrolls again afterwards (+199 px) | — | PASS |
| A2: Gokarna card wordmark is `rgb(255,255,255)` on the dark card; screenshot checked by eye | PASS | PASS |
| A7: after the app starts, 0 prerendered nodes and 1 footer, with all 7 legal links | PASS | PASS |
| No script errors on the homepage | PASS | PASS |
| A5: `/experiences/no-such-trek-xyz` after 6 s: `noindex, follow`, no canonical, no hreflang, "isn't listed" shown | PASS | — |
| A5: `/experiences/kudremukh` and `/experiences/netravati`: no robots, self-canonical, hreflang | PASS | — |

**Before, on live production** (`main` without Sprint A), the same A5 checks with `--a5-only`, read-only: `/experiences/no-such-trek-xyz` → **FAIL as expected**. Robots `[]`, self-canonical, hreflang 1, while the page says "isn't listed". This confirms the bug Sprint A fixes. Valid treks pass on live too.

**Browser-test corrections made during the run (test code only):**
- The popup selector was too broad, so it now targets "Maybe Later" inside the popup.
- The drawer-logo locator is scoped to the drawer panel.
- The drawer assertion "body `overflow` is not `hidden`" was wrong. The probe showed the body is `overflow: hidden` **before** the drawer opens, and the page still scrolls after every close method (Close button, logo, menu link). It was replaced with a real "page scrolls after closing" check.

**Screenshots** (scratch folder `browser_after/`): `desktop-home-after-logo.png`, `mobile-home-after-logo.png`, `mobile-drawer-open.png`, `desktop-gokarna-banner.png`, `mobile-gokarna-banner.png`.

## 5. Not executed, and why

| Check | Status |
|---|---|
| `seo_preview_check.mjs` against a Vercel Preview | **Not run:** no Preview exists, because nothing was pushed (needs approval) |
| Rich Results Test | Not run (needs a public URL or manual paste by the owner) |
| Festival theme variants in the browser | Not forced. Themes are calendar and database driven; the live theme during the run was the Christmas + New Year one, as the screenshots show. `test_festival_scenes.mjs` 16/16 covers the theme code |
| `prefers-reduced-motion` in the browser | Covered by a unit test (instant jump), not by an emulated browser run |
| Performance (Lighthouse, three runs) | Not run. Sprint A makes no performance claim; bundle sizes above are build output only |
| A3 and A8 tests | Not written: the items are waiting for decisions |

## 6. Reproduce

```text
cd D:\AT\anthariksha-seo-sprint-a
(load the staging variables into the shell, never into a file) npx vite build --mode staging
node scripts/test_seo_sprint_a.mjs
npm run test:seo && node scripts/test_seo_content.mjs && node scripts/test_seo_performance.mjs
npm run test:security && npm run test:hardening && npm run scan:secrets
```

The browser and page-scan scripts live in the session scratch folder, which a reboot may clear. If you want them kept, they can be added to the branch as optional `scripts/seo_sprint_a_browser_check.mjs`; they need `playwright-core` installed outside the project.
