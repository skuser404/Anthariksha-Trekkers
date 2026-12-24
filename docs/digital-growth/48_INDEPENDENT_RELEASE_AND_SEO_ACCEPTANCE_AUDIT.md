# 48 — Independent Release & SEO Acceptance Audit

**Date:** 24 Dec 2026 (audit run 19:15–21:30 IST) · **Auditor:** Claude (read-only)
**Scope:** Antigravity Technology Reports 75, 76, 88–95 and Digital Growth 43–47; Claude doc 42 and patch `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`; the main checkout's committed and uncommitted changes; both SEO worktrees.

> **This audit changed nothing in any checkout, worktree, database, Vercel project or GitHub setting.** All builds and tests ran in a scratch copy of the main working tree (`<scratchpad>/audit48/main`, no `.git`, no `.env` files; env values were sourced into the build process only and never printed). The SEO 42 patch was applied **only to that scratch copy**. This report is the only file written into the repository.

---

## 1. Executive verdict

| Question | Verdict |
|---|---|
| Antigravity's December release changes (code level) | **CONDITIONAL PASS.** The claimed fixes are present and reproduce locally. 3 new UI/data findings and 2 SQL edge findings below. Hosted behaviour is unverified by anyone. |
| Claude SEO 42 patch | **PASS.** Applies cleanly to the current main tree, fixes a defect that still exists in main, removes no valid page, changes nothing else. |
| Release to a Preview / PR stage | **GO**, after the Vercel env-var scoping fix (owner) and the SEO 42 patch. |
| Release to Production (`main` / live site) | **NO-GO** today. Blocked by: Vercel Preview never built green; remote CI not re-run; hosted Staging SQL `102A → 111` not executed or verified; Edge Functions not redeployed to Staging; no live Preview QA; open P1 security items `SEC-O1`, `SEC-O2`. |

---

## 2. Repository state at audit time (verified)

| Item | Value |
|---|---|
| Main checkout | `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`, branch `release/anthariksha-dec-2026`, `HEAD 9c5dda3` (on top of `027c8a3` "Integrate Dec 2026 engineering remediation, SQL 102A-111, and SEO Phase 2 / Sprint A / B1"). `origin/main` at `0aabbc8` (= live site). |
| Uncommitted in main | 52 entries: 35 modified (CI, `build_production_sql.mjs`, 6 SQL, 4 admin, 3 booking/pricing, 15 UI, 2 Edge Functions, docs 35/41) + 17 untracked (reports 88–95, 43–48, Claude's patch, drafts, calendar CSV). No `scripts/test_*.mjs` is modified in the working tree. |
| Stash | Empty. |
| `D:\AT\anthariksha-seo-phase2` | `review/seo-phase-2 @ d778a8e`, 5 entries. 4 files are byte-identical to main; `.gitignore` differs (see §5). |
| `D:\AT\anthariksha-seo-sprint-a` | `review/seo-sprint-a @ d778a8e`, 23 entries. See §5 for the file-by-file comparison. |

---

## 3. Antigravity fixes: independent verification

**Legend:** **Verified** = reproduced by this audit with my own commands or probes. **Code-verified** = present in source, not executed. **Not reproduced** = I could not run it independently. **Discrepancy** = the report is wrong or incomplete.

| Claim (report) | Result | Evidence |
|---|---|---|
| Regular treks never call the campaign-only `customer_submit_booking_enquiry_variant`; no silent `22023` fallback (75 P0 → 76) | **Code-verified** | `src/lib/bookingService.js:258,288` gate on `isCampaignVariantTrek()` (`src/lib/transportOptions.js:30`); no `22023` catch. |
| Unconfigured "Without Transport" cannot be checked out (75 P1 → 76, 94) | **Verified** | Code: `bookingService.js:261-276`, `BookingModal.jsx:359,1103`, `TrekItineraryPage.jsx:352,915`. My 25-trek probe: on the production-mode build every trek shows "Without Transport — On enquiry", the sidebar button is `disabled` and no "Book Now" exists. On the staging build 20 treks show the same and 5 (`kumara-parvatha`, `bandaje`, `kurinjal`, `gangadikal`, `manali`) show "Opening Soon [disabled]" from the staging database. Checkout is blocked on all 25. |
| 25/25 full-page trek routes, no modal (91) | **Verified** | `audit48_treks.mjs` against the production-mode build: **25/25** HTTP 200, H1 present, `0` `[role=dialog]`, self-canonical, no robots meta, `0` horizontal overflow at 375 px, `0` page errors. |
| Unknown trek slugs stay `noindex` after hydration (91) | **Verified** | `/experiences/no-such-trek-xyz` → `noindex, follow`, no canonical, no `og:url`, no hreflang, global JSON-LD only. Already true in main without the SEO 42 patch. |
| 110/110 route × viewport checks with no overflow (92) | **Verified** | `audit48_responsive.mjs`: same 10 routes × 11 viewports → `checks=110 failing=0 pageErrors=0`. |
| Sticky nav aligned, 0 px overlap (92) | **Verified for the jump navs**; **Discrepancy for sidebars** | The jump navs on `/experiences/kudremukh` and `/new-year-gokarna-2027` stick at exactly 159 px under a 159 px header. Report 92 did not measure the pricing sidebars; see findings **N-2** and **N-3**. |
| CI root cause (89) | **Verified** | On a clean tree, `node scripts/build_production_sql.mjs --check` → `MISSING …` ×18, **exit 1**. After `node scripts/build_production_sql.mjs` (exit 0), `--check` → "up to date (18 files)", **exit 0**. `ANTHARIKSHA_PRODUCTION_SQL/` is ignored (`.gitignore:77`). |
| `actions/checkout@v7` and `actions/setup-node@v7` run on Node 24 (89) | **Verified** | Public GitHub API: both `refs/tags/v7` exist; `action.yml` → `using: node24`. |
| Remote CI green on PR #5 | **Not reproduced** | The changes are uncommitted; only a push can test this. |
| Vercel Preview fails on env-var scoping (90) | **Verified (names and scopes only)** | `vercel env ls --project anthariksha-trekkers` (read-only, run from scratch; no values shown): `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are scoped to **Production, Preview** (212 days old); the four staging variables are scoped to **Preview (review/seo-phase-2)** only. The guard in `scripts/envGuard.mjs` fails closed as designed. |
| Staging and production builds, 217 pages / 217 URLs (88–90, 95) | **Verified** | See §11. Also verified a **production database-mode** build (not only offline). |
| 54/54 regression scripts (95) | **Verified, with caveats** | 51/54 pass directly in the scratch copy. The other 3 are environment-dependent and were verified separately (§11): 2 need a git `HEAD`, and their one assertion passes on main; 1 reads a local-only file `ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql` and passes 16/16 when that file is present. |
| Test edits are legitimate, not masking regressions | **Verified** | The 7 tests modified in `027c8a3`: assertions inverted to match the intentional modal removal (`test_e2e_platform`, `test_modal_nav_and_catalogue`, with stronger positive route checks); exact-HEAD equality after the Kyatanamakki image was committed (`test_ny27_static_availability`); regex follows the `crypto.randomUUID()` upload path (`test_security_remediation_sprint` ↔ `src/trekLead/TrekLeadPortal.jsx:572`); mock fidelity (`test_operations_extension`: `.lt()`, chained update filters); the `test_iam` mock now returns the `profiles` row that `admin-secure-ops/handler.ts:415` really reads. Authorisation still fails closed (`authz.ts:94-101`), and negative suspended/deactivated tests exist (`test_p0_remediation.mjs:396,548`). |
| Admin Control Room fixes (93) | **Code-verified** | `Dashboard.jsx:577` uses `ev.entity`; `CatalogueImportView.jsx` uses `appliedKeys` with no `.catch()` on the builder; `TicketBookingManagementView.jsx:298` passes `p_traveller_id: null`; `CertificateManagementView.jsx:194,207` check `{ error }`. Open as stated: zero-argument `canMutateFn()` in 5 views, `SEC-O1`, `SEC-O2`. |
| Edge Function changes (93) | **Code-verified** | `bookingOps.ts:690` returns `pending_provider_config` when the mail transport is not ready. `operationsOps.ts` now surfaces revoke and queue errors, counts `failed`, sanitises the certificate subject, and stamps `assignment_sent_at` only on `sent`. No authorisation logic changed. Ordering dependency: see **N-6**. |
| SQL parse 13/13 + 6/6 (93, 95) | **Verified, broader** | `@libpg-query/parser` over **all 87** files in `PENDING_EXECUTION/` (forward, verification and rollback scripts): **87/87 parse**. |
| PGlite round-trips `sim_110_111_full` 10/10, `sim_79_new_fixes` 4/4 (93–95) | **Not reproduced** | Antigravity's scripts live in its private scratch folder (`~/.gemini/antigravity/.../scratch`), not the repo. I ran my own targeted 105 simulation instead (§6). |
| 110/111 hosted behaviour, Razorpay, live coupons | **Not tested by anyone** | Hosted. |

### New findings in Antigravity's area

| ID | Severity | Finding | Evidence | Suggested owner |
|---|---|---|---|---|
| **N-2** | P2 (campaign page) | The Gokarna NY27 pricing sidebar sticks **under** the fixed header. `GokarnaNewYearPage.jsx:391` uses `lg:sticky lg:top-24` (96 px) while the header ends at 159 px and the jump nav at 217 px, so about 120 px of the "Campaign tariff" card is covered on desktop and laptop. | `audit48_sticky2.mjs`, 1366×768 and 1024×768: `ASIDE top=96` vs `headerBottom=159`. Not visible on mobile (no sticky). | Antigravity: use the same `calc(var(--ann-h)+var(--anth-header-h)+64px)` offset that `TrekItineraryPage.jsx:740` uses. |
| **N-3** | P2 (conversion) | The trek pricing sidebar is taller than the viewport (860–945 px), so on laptops its booking button sits below the fold for most of the scroll. | `audit48_cta_vis.mjs` on `/experiences/kudremukh`: the button is in view on 14/14 scroll samples at 1920×1080, but only 3/15 at 1440×900 and 1366×768, 2/15 at 1280×720, 2/16 at 1152×720 and 3/16 at 1024×768. The hero CTA remains. | Antigravity: drop `sticky` when the sidebar is taller than the viewport, or make only the price and CTA block sticky. |
| **N-4** | Data (owner) | The production database prices differ from the static fallback that Report 94's matrix lists: **Kyatanamakki ₹4,499 (DB) vs ₹3,299 (static)**, **Manali ₹25,999 (DB) vs ₹18,999 (static)**. The other 23 match. | 25-trek probe on the production database-mode build vs `TREK_PRICES` (`src/lib/pricingRules.js:44`). | Owner: confirm the correct fares (D-31). Report 94's table reflects the static and staging data only. |

---

## 4. Claude SEO 42 patch: independent verification

**Patch:** `docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` (sha256 `172a4166d2124b9f…`), 9 files.

| Check (brief §2) | Result | Evidence |
|---|---|---|
| Applies to the current main tree | **Pass** | `git apply --check -v` → all 9 files OK. None of the 7 existing target files is modified in main's working tree; their last commits are `027c8a3` / `7819831`. |
| Patch equals the reviewed worktree code | **Pass** | Applying it to copies of main's 7 files gives exactly sprint-a's 9 files (line endings ignored). |
| **Defect still exists in main without the patch** | **Confirmed** | Baseline hydration (staging and production builds): `/tamil-nadu/destinations/no-such-place`, `/kerala/itineraries/no-such-trail`, `/maharashtra/destinations/zz-unknown` → robots **NONE** (indexable), self-**canonical**, self-**`og:url`**, hreflang, and a page-level **JSON-LD** block carrying the unknown URL. |
| Unknown state slugs `noindex` after hydration | **Pass** | Patched (both builds): all 3 → `noindex, follow`, canonical NONE, `og:url` NONE, hreflang 0, global JSON-LD only. |
| Unknown trek slugs `noindex` after hydration | **Pass** (unchanged) | `/experiences/no-such-trek-xyz` → `noindex, follow`, nothing else; identical to the baseline. |
| SPA navigation valid → unknown → valid → trek → Back | **Pass** (baseline **fails**) | `audit48_spa.mjs`: patched `SPA_SUMMARY PASS`; baseline `FAIL`. Canonical is restored on return to a valid page. |
| No valid page removed or altered | **Pass** | In all 3 build modes the sitemap `<loc>` set is identical (217 = 217) and no build logged a "dropped" warning. HTML changed only on the 4 state itinerary index pages (body: 2 headings and 2 links); their `<head>` is byte-identical (md5 `7f88…fc20`). The 8 valid control pages give an identical post-hydration head with and without the patch. |
| Sitemap = built pages only | **Pass** | In every build, every sitemap URL has a prerendered file and **0** of those files contain `noindex`. |
| Canonical, hreflang, robots, structured data unchanged for valid pages | **Pass** | Identical control rows (`/`, `/experiences`, `/experiences/kudremukh`, `/experiences/kyatanamakki`, `/tamil-nadu`, `/tamil-nadu/destinations/gingee-fort-villupuram`, `/kerala/itineraries`, `/destinations/dst-kudremukh`). |
| `lastmod` | **Pass** | Production database mode: 8 more `<lastmod>` entries (state hubs and indexes), all `2026-12-06` = newest item date from the database. Offline builds add none; nothing is invented. |
| No conflict with Antigravity's routing, catalogue or SEO | **Pass** | Trek SEO stays on Antigravity's `useTrekPageSeo` in `TrekItineraryPage`; the patch only widens the verdict map to state items. The full suite on the patched copy matches the baseline plus `test_seo_42` (§11). |
| Tests | **Pass** | `node scripts/test_seo_42.mjs dist` → **14 passed, 0 failed**; `test_seo_sitemap` 16/16, `test_seo_sprint_a` 22/22, `test_seo_sprint_b1` 12/12, `test_seo_content` 12/12, `test_site` 24/24, `test_route_crawler` 7/7, `test_destination_explorer` 22/22. |

### Correction to my own doc 42 (N-8)

Doc 42 called the missing-prerender sitemap gap the "root-cause candidate" for Search Console's *"Excluded by 'noindex' tag"* alert (24 Dec 02:36 UTC). Today's evidence does **not** support it as a current cause:

- The production database-mode sitemap = the static set = the **live** sitemap (217 identical URLs).
- All 217 are prerendered.
- All 217 live URLs return 200 with no `X-Robots-Tag` and no robots meta.
- The live rendered crawl (24 Dec 09:28) shows 0 noindex.

The guard is therefore a **safeguard for future database-only URLs**, not a proven fix. The alert most likely reflects earlier crawls; only the URL-level export (D-02) can confirm it. Doc 42's wording should be read with this correction.

---

## 5. File-level conflicts and integration risks

| File | Claude SEO 42 patch | Antigravity (main, uncommitted) | Sprint-A worktree vs main | Phase-2 worktree vs main | Risk / action |
|---|---|---|---|---|---|
| `src/config/seoRoutes.js` | Adds `catalogueItemOf` | — | Differs = patch | — | None; apply via patch. |
| `src/lib/seo.js` | State-item verdicts | — (Antigravity's `og:url` line already in main and in the patch base) | Differs = patch | — | None. |
| `src/modules/state_tourism/pages/StateDestinationDetailPage.jsx`, `StateItineraryDetailPage.jsx` | Hook call | — | Differs = patch | — | None. |
| `scripts/sitemap.mjs`, `scripts/sitemapPlugin.mjs` | Guard + lastmod | — | Differs = patch | — | None. |
| `scripts/prerender.mjs` | 3 lines (H2 and links) | — (Antigravity's `chunk: 'TrekItineraryPage'` already in base) | Differs = patch | — | None. |
| `src/app/useCatalogueItemSeo.js`, `scripts/test_seo_42.mjs` | New | — | Present only in sprint-a | — | None. |
| `src/modules/design_team/pages/ExperiencesPage.jsx` | — | Modified (sr-only H2) | **Stale** (62 lines; still has the modal) | — | **Never copy from sprint-a**: it would restore the modal. |
| `src/modules/design_team/home/NewYear2027CampaignSection.jsx` | — | — (changed in `027c8a3`) | **Stale** (16 lines; modal link state) | — | Same. |
| `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx` | — | Modified (`openBooking` pricing props) | **Stale** (4 lines) | — | Same. |
| `scripts/test_seo_sprint_a.mjs` | — | — (retargeted to `TrekItineraryPage` in `027c8a3`) | **Stale** (2 lines) | — | Main's version is correct. |
| `.gitignore` | — | — | — | Adds `.vercel` and blanket `.env*` | Main already ignores `.env.local`, `.env.*.local` and `.vercel/` (`.gitignore:71,72,83`). A blanket `.env*` would also catch new `*.example` files; keep main's. |
| Other sprint-a files (`index.html`, `SeoManager.jsx`, `seoMeta.js`, `useTrekPageSeo.js`, `scrollToTop.js`, `BrandLogo.jsx`, `ExperienceModalOverlay.jsx`, 3 state pages, `test_seo_sprint_b1.mjs`) | — | — | Identical to main | — | Already integrated. |
| Phase-2 docs `SEO_11/15/16`, `scripts/seo_preview_check.mjs` | — | — | — | Identical to main | Already integrated. |

**Integration rules:**

1. Integrate SEO 42 **only** through the patch file, never by merging either worktree.
2. Neither worktree should be merged into the release branch.
3. After the release is merged, both can be retired by the owner.
4. **Duplicate fixes:** none found.
5. **Missing piece:** `test_seo_42.mjs dist` is not in `.github/workflows/ci.yml`. Add it to the post-build SEO step alongside `npm run test:seo`.

---

## 6. SQL and rollback safety

| Item | Result | Evidence |
|---|---|---|
| Parse, all 87 pending files | **87/87 OK** | `sqltools/parse_all.mjs` (libpg_query). Parsing does not validate PL/pgSQL bodies. |
| Statements forbidden inside a transaction (`CONCURRENTLY`, `VACUUM`, `ALTER TYPE … ADD VALUE`) in 105–111 and rollbacks | **None** | grep. |
| 107R / 108R / 109R transactional wrappers | **Verified by reading** | Each now starts `begin;` and ends `notify pgrst, 'reload schema'; commit;`. Production-marker abort blocks kept. Not round-trip simulated, by me or (per Report 93: parse-only) by Antigravity. |
| 109R data impact | **Note** | It drops `email_events.payment_id`, `group_communication_campaigns.category/is_marketing` and `email_campaign_recipients.claimed_at/updated_at`. Values written there after 109 are lost on rollback. Constraints are restored `NOT VALID`, so existing rows do not block it. |
| **N-6** 109R vs new Edge Functions | **P2 ordering risk** | 109 allows `email_events.status` values `delivered`, `bounced` and `skipped_invalid`, and the updated `operationsOps.ts` writes `skipped_invalid` inside `safeAwait` (errors swallowed). 109R restores a constraint without them, so after a 109R the outbox would silently fail to mark rows and retry them. **Deploy Edge Functions only after 109; rolling back 109R must be paired with an Edge Function rollback.** |
| 105 item guard, PGlite (synthetic schema; §1b text extracted verbatim) | **Mostly pass** | Insert into approved batch → **blocked 42501**; insert into draft → allowed; update/delete of an approved item → **blocked 42501**; 105R drop leaves 0 triggers. |
| **N-5** 105 gap | **P2** | **Moving a draft item INTO an approved batch (`update … set batch_id = <approved>`) is ALLOWED.** The guard reads only `old.batch_id`, and `authenticated` holds full UPDATE on `certificate_batch_items` (`101:72`), so an admin who passes RLS could add a participant to an approved batch. Fix: on UPDATE, also check `new.batch_id`'s parent status. Cascade delete of an approved batch is also allowed, but clients hold no DELETE grant (`101:69-72`), so it is reachable only by `service_role`. |
| 111 changes (overflow guard, `is_enabled`, replay payload, persisted audit values) | **Code-verified** | Diff matches Report 93/94. Not executed by me. |
| 110 / 110R / 111 / 111R round-trips | **Not reproduced** | Antigravity's `sim_110_111_full.mjs` is outside the repo. |
| Production SQL package | **Verified** | Generated from reviewed sources; `--check` behaves as Report 89 describes. In CI the job now **generates and then checks** the package, so the staleness check always passes there; content assertions in `test_iam` still run. `test_backend_steps_66_76.mjs` depends on a hand-kept, ignored `R00` file and is **not** in CI, so it only passes on the owner's machine. |
| Hosted SQL | **None executed** by this audit. |

---

## 7. CI and Vercel Preview blockers

| # | Blocker | Owner action |
|---|---|---|
| C-1 | The local CI fix is unpushed; remote PR #5 has not re-run | Approve commit and push of the release fixes (with the SEO 42 patch) to `release/anthariksha-dec-2026`. |
| C-2 | Vercel Preview fails with the staging-isolation guard | Vercel → Settings → Environment Variables: set the two older `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` to **Production only**, and widen the four staging variables to **all Preview**. Then redeploy the branch. (Verified scoping: §3.) |
| C-3 | `test_seo_42` missing from CI | Add `node scripts/test_seo_42.mjs dist` after `npm run build:staging`. |

---

## 8. SEO and indexing blockers

| # | Item | Status |
|---|---|---|
| S-1 | Unknown state slugs indexable with canonical, `og:url` and JSON-LD after hydration (live and current main) | **Fixed in the SEO 42 patch**, not applied. Highest-value SEO change in this release. |
| S-2 | Search Console URL-level exports (94 URLs, "noindex in sitemap" alert) | **Blocked on the owner (D-02).** No current-sitemap cause reproduces (§4 N-8). |
| S-3 | Database-only treks `/experiences/gadaikallu`, `/experiences/bandaje-ballalarayana-durga`: static shell `noindex`, runtime **indexable** with self-canonical and JSON-LD, not in the sitemap | **Owner decision D-27.** Either add them to the static catalogue (prerendered + sitemap) or keep them hidden at runtime. |
| S-4 | `sameAs` LinkedIn/GBP, `?viewAsMember=true` link, OG image 1200×630, legal `[PENDING]` fields (Report 43/46) | Owner confirmation; not verified further here. |
| S-5 | Production goes live only from `main`; today live = `0aabbc8` (modal routing, F-14 defect) | Release dependency. |

---

## 9. Owner decisions still required

| ID | Decision |
|---|---|
| **D-28** | Approve applying `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` to the main checkout (by Antigravity or Claude, one agent only) before the next push. |
| **C-2** | Vercel env-var rescoping (above). |
| **D-02** | Export Search Console "Why pages aren't indexed" CSVs per reason (method in doc 44 §4). |
| **D-27** | Gadaikallu and Bandaje-Ballalarayana-Durga: indexable static pages, or hidden. |
| **D-31** *(new)* | Confirm the fares: Kyatanamakki ₹4,499 vs ₹3,299, Manali ₹25,999 vs ₹18,999 (production DB vs static fallback). |
| **H-1** | Staging backup/PITR confirmation and written approval to run `102A → 109`, `110`, `111` on Staging, plus the `admin_issue_trek_certificate` overload check (Report 93). |
| **H-2** | Approval for the Edge Function redeploy to Staging **after** 109 (N-6). |
| D-29, D-24, D-07, legal sign-off | Unchanged from docs 42–47. |

---

## 10. Recommended integration order

1. **Owner:** rescope the Vercel env vars (C-2). No code involved.
2. **One agent, with approval:** apply the SEO 42 patch in main (`git apply docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`). Run `node scripts/test_seo_42.mjs dist` after a staging build and the full `scripts/test_*.mjs` suite. Add `test_seo_42` to CI (C-3).
3. **Antigravity, with approval:** fix N-2 (Gokarna sidebar offset) and N-5 (105 `new.batch_id` check). N-3 can follow in a later pass.
4. **Owner-approved:** commit and push to `release/anthariksha-dec-2026`. Confirm PR #5 CI green and the Preview `● Ready`.
5. **Preview QA** on the real URL:
   - unknown state and trek slugs are noindex;
   - 25 treks;
   - sticky and zoom;
   - booking without transport is blocked;
   - check that no Preview page calls the Production Supabase project.
6. **Owner:** Staging backup/PITR, then run `102A → 109` on Staging, then deploy the Edge Functions, then `110` and `111`. Run each `*V` script and keep each `*R` paired (109R ↔ Edge rollback).
7. **Hosted Staging E2E:** Razorpay test mode, coupons, PDF quotation, reviews.
8. Close `SEC-O1` / `SEC-O2` (P1), or record an explicit owner risk-acceptance.
9. **Production:** merge to `main`, deploy, then the Search Console sitemap resubmit and validation requests. No indexing outcome is guaranteed.

## 11. Command log (exact; run in the scratch copy unless stated)

| # | Command | Exit / result |
|---|---|---|
| 1 | `git apply --check -v SEO_42_…patch` | 9/9 "Checking patch … ok", no errors |
| 2 | `SITEMAP_OFFLINE=1 npx vite build --mode staging` (staging env sourced) — baseline | **0**; 217 pages, 217 URLs |
| 3 | `SITEMAP_OFFLINE=1 npx vite build --mode production` — baseline | **0**; 217 / 217 |
| 4 | `npx vite build --mode production` (database mode, anon read) — baseline | **0**; 217 / 217 "static catalogue + production database" |
| 5 | Sitemap ↔ file ↔ noindex check, 3 baseline builds | 217/217 files, 0 missing, 0 noindex |
| 6 | `curl` all 217 live sitemap URLs | 217 × HTTP 200, 0 `X-Robots-Tag`, 0 robots meta; live set = database-mode build set |
| 7 | `node pw/audit48_hydration.mjs` baseline, production / staging | unknown state ×3 **indexable** (defect); trek unknown OK; valid 8/8 OK |
| 8 | `node scripts/build_production_sql.mjs --check` (clean) / generate / `--check` | **1** (MISSING ×18) / **0** / **0** |
| 9 | `bash run_all_tests.sh` baseline (54 scripts) | 51 pass; 3 environment-dependent → resolved by #10–11 |
| 10 | `GIT_OPTIONAL_LOCKS=0 git diff --quiet HEAD -- src/lib/explorePlaces.js` / `src/data/trekCatalog.js` (main, read-only) | **0** / **0** |
| 11 | `node scripts/test_backend_steps_66_76.mjs` with local `R00` file | **0**; 16 passed |
| 12 | `node parse_all.mjs PENDING_EXECUTION` | 87/87 OK |
| 13 | `node sim_105_guard.mjs` (PGlite) | as §6 |
| 14 | Patch applied to scratch copy; builds #2–4 repeated | **0 / 0 / 0**; 217 / 217; no URL dropped |
| 15 | Base vs patched sitemap and HTML diff | loc diff 0; 4 HTML bodies changed; heads identical |
| 16 | `node pw/audit48_hydration.mjs` patched, production / staging | unknown state ×3 + trek → noindex, no canonical, `og:url` or hreflang; valid rows identical to baseline |
| 17 | `node pw/audit48_spa.mjs` patched / baseline | **PASS** / **FAIL** |
| 18 | `bash run_all_tests.sh` patched (55 scripts) | 53 pass; the same 2 git-environment assertions (verified by #10); `test_seo_42 dist` 14/14 |
| 19 | `node pw/audit48_treks.mjs` baseline staging / production | 25/25 checkout blocked (staging: 20 "On enquiry" + 5 "Opening Soon"); production 25/25 pass, 2 price differences (N-4) |
| 20 | `node pw/audit48_responsive.mjs` baseline production | 110 checks, 0 failing, 0 page errors; sticky see N-2 |
| 21 | `node pw/audit48_cta_vis.mjs` | N-3 figures |
| 22 | `vercel env ls --project anthariksha-trekkers --scope …` (read-only, from scratch) | names and scopes as §3 |
| 23 | `npm run scan:secrets` (main, after writing this report) | **0**; 1,560 files, 0 blocking (1 INFO publishable key) |

**Concurrent work noted:** Antigravity created `docs/technology/96_RELEASE_CHANGE_INVENTORY_AND_INTEGRATION_PLAN.md` at 19:23 IST, during this audit (untouched). Its §4 independently reports `git apply --check` exit 0 and zero overlap for the SEO 42 patch, and that unknown-state `noindex` is not yet implemented in main. That is consistent with §4 and §5 here.

**Not independently reproduced:** remote GitHub Actions; Vercel Preview; any hosted Staging or Production SQL; Edge Function runtime; Razorpay; `sim_110_111_full` / `sim_79_new_fixes` (Antigravity scratch); physical-laptop and Safari checks; 107R/108R/109R/110R/111R execution.

## 12. GO / NO-GO

- **GO** for steps 1–5 of §10 (patch, CI, Preview), with owner approval at each gated step.
- **NO-GO** for Production until steps 6–8 are complete and evidenced.

## 13. Owner next actions (priority order)

1. Rescope the Vercel env vars (C-2).
2. Approve **D-28**: apply the SEO 42 patch in main, and name which agent applies it.
3. Approve Antigravity's fixes for N-2 and N-5 (small; N-3 optional now).
4. Approve the commit and push to the release branch, then confirm CI and the Preview.
5. Export the Search Console reason CSVs (D-02).
6. Decide D-27 (two database-only treks) and D-31 (two fares).
7. Confirm the Staging backup and approve hosted Staging SQL, then the Edge deploy (H-1, H-2).
8. Schedule `SEC-O1` / `SEC-O2`.

*Nothing will be implemented by Claude without explicit approval.*
