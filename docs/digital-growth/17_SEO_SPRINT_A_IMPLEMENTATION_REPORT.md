# 17: SEO Sprint A implementation report

**Date:** 22 December 2026
**Status:** code complete for the items that need no owner decision. Not committed, pushed, merged or deployed.

| | |
|---|---|
| Branch | `review/seo-sprint-a`, created from `review/seo-phase-2` at `d778a8e` |
| Worktree | `D:\AT\anthariksha-seo-sprint-a` (its own folder) |
| Specification | `16_PHASE2_RECONCILIATION_REPORT.md`, sections 5, 12 and 13 |
| Test evidence | `18_SEO_SPRINT_A_TEST_RESULTS.md` |
| Owner decisions | `19_SEO_SPRINT_A_OWNER_DECISIONS.md` |

## 1. Safety report, before any change

| Check | Result |
|---|---|
| Main checkout | `main` at `0aabbc8`. Modified: the 5 protected files and `.gitignore`. Untracked: `.claude/`, `CLAUDE.md`, `docs/digital-growth/`, SEO_15, staging SQL 103/104 and their rollbacks, reports 72–77 |
| Phase 2 worktree | `review/seo-phase-2` at `d778a8e`, 3 commits ahead of `main`, 0 behind. Uncommitted: `.gitignore`, SEO_11. Untracked: the SEO_15 runbook, the SEO_16 performance plan, `scripts/seo_preview_check.mjs` |
| Staged files | None in either checkout |
| Verdict | Safe to begin. A new worktree leaves both existing checkouts untouched |

Branch method: `git worktree add -b review/seo-sprint-a D:/AT/anthariksha-seo-sprint-a review/seo-phase-2`. No checkout, switch, reset, stash or clean was run. `node_modules` is a directory junction to the main checkout's folder, as in the Phase 2 worktree.

Builds ran with the staging variables loaded into the build process only. No environment file was copied, created or edited.

**Found later in this run (12:07).** The main checkout now has 61 modified files, 969 lines added and 301 removed. The files were changed between 11:46 and 12:04 today, and new `docs/technology/` and `docs/technology-audit/` folders appeared.

- None of these changes came from this run. No other Claude session is running.
- The changed files include the protected `src/lib/reviews.js` and `src/modules/reviews/ReviewPage.jsx`, plus `vercel.json`, `src/components/BookingModal.jsx`, `src/app/ScrollManager.jsx`, `src/app/AppRouter.jsx`, `src/modules/design_team/pages/HomePage.jsx`, `src/main.jsx`, and the `payment-gateway`, `admin-secure-ops` and `whatsapp-messaging` edge functions.
- This run left all of it alone. It is a merge risk for Sprint A; see section 6, R1.

## 2. Implemented

| # | Item | What changed | Files |
|---|---|---|---|
| A1 | Logo click | **Homepage:** the logo scrolls to the top with no new history entry. On `/#…` or `/?…` it goes to a clean `/` and scrolls to the top. **Other pages:** normal navigation to `/`, and `ScrollManager` jumps to the top. **Mobile drawer:** the drawer closes, and the scroll waits until the drawer's scroll lock is released, because releasing the lock restores the old scroll position. **Ctrl-, Cmd-, Shift- and middle-clicks** keep the browser default. **Reduced motion** jumps instantly. Uses Lenis when present. The link stays a real `<a href="/">` with its accessible name. No visual change | `src/app/scrollToTop.js` (new), `src/modules/design_team/header/BrandLogo.jsx` |
| A2 | Campaign logo props | **Gokarna card:** `light showTagline={false}` → `tone="light"`, giving a white wordmark on the dark `#091524` card. **New Year 2027 section:** `light={false} showTagline={false}` → no extra props; the section is light, so it keeps the dark default and nothing changes visually. No commercial content changed | `GokarnaNewYearCampaignBanner.jsx`, `NewYear2027CampaignSection.jsx` |
| A5 | Unknown trek addresses | The app no longer lifts the static `noindex, follow` from an unknown `/experiences/<slug>`. Rules: (1) a published static-catalogue slug, or a page prerendered for that address, is indexable at once; (2) any other slug stays `noindex, follow` until the catalogue answers; (3) the catalogue lists it, including database-only trips → indexable with a self-canonical; (4) the live catalogue loaded without it → `noindex, follow`. If the database can't be read, the safe default stays, so robots never flip while loading. Handled for both the trek page and the in-app trek modal. A page kept mounted behind a modal can't report its stale slug. Unknown `/destinations/<slug>` were already noindex and are unchanged | `src/config/seoRoutes.js` (`experienceSlugOf`), `src/lib/seo.js` (`resolveRouteSeo`, `setTrekPageVerdict`, `syncRouteSeo`), `src/app/useTrekPageSeo.js` (new), `src/app/SeoManager.jsx` (now calls `syncRouteSeo`), `ExperiencesPage.jsx`, `ExperienceModalOverlay.jsx` |
| A7 | Static footer links | Every prerendered sitemap page (217) ends with `<footer><nav aria-label="Policies and contact">`, which links Contact and the 7 legal pages. The labels match the app footer. The footer sits outside the page payload, so page text and word-count tests are unaffected. React's `createRoot().render` replaces `#root` when the app starts, so the footer never appears twice; this was checked in the browser. The 404 page and app shell are unchanged | `scripts/prerender.mjs` (`STATIC_FOOTER_LINKS`, `footerLinksHtml`, 2 CSS rules) |
| A4 (verified part) | One brand entity | The `index.html` TravelAgency block gets `@id` `https://antharikshatrekkers.com/#organization`. The WebSite block gets `@id …/#website` and `publisher` → the brand. Each TouristTrip `provider` now refers to the brand by `@id` instead of repeating it. The ids live in `seoRoutes.js` (`ORGANIZATION_ID`, `WEBSITE_ID`). **No new facts were added:** no `alternateName`, no new `sameAs`, no address, rating, legal name or credential. The existing logo, telephone, locality, Instagram link and `foundingDate` are unchanged | `index.html`, `src/config/seoRoutes.js`, `scripts/prerender.mjs` |
| Tests | Sprint A regression suite | 22 checks: A1 logic (with the scroll lock), A2 props in every `BrandLogo` use, A4 entity and `@id` links, A5 verdict rules, A7 footer, the Phase 2 safeguards, and all built pages when `dist/` exists | `scripts/test_seo_sprint_a.mjs` (new) |

## 3. Deferred: waiting for an owner decision (see doc 19)

| # | Item | Waiting for | Prepared |
|---|---|---|---|
| A3 | Homepage H1 | Wording (B4); whether the CMS may override the homepage SEO title | Three proposals and the implementation plan, in doc 19 §1 |
| A8 | WhatsApp source codes | Code scheme and staff recording procedure (B7) | Proposed scheme, entry-point map and staff procedure, in doc 19 §2 |
| A4 (rest) | `alternateName`, more `sameAs` profiles, logo file, `foundingDate` | B6 | Questions in doc 19 §3 |
| Docs | Rename of the Phase 2 SEO_15 and SEO_16 documents | Approval to change uncommitted files in the Phase 2 worktree (B1a) | Plan in §5 below |

## 4. Phase 2 behaviour preserved

Checked by `test_seo_sprint_a.mjs` and the page comparison:

- The Google Fonts link in `index.html` is kept, and so is the preload placed before it; the build still stops if the link is missing.
- No homepage picture preload.
- The `readTemplate()` double-run guard is kept.
- Device fonts in the prerender CSS are unchanged.
- `CampaignPopup.jsx` is not touched; it still opens only after `load`.
- Phase 2 image variants and `srcSet` are unchanged.
- `/experiences/` URLs are unchanged.
- The SEO_16 plan is untouched and stays the Sprint B specification.

Not modified:
- the 5 protected files, `BookingModal.jsx`, `CampaignPopup.jsx`, `sitemap.mjs`, `vercel.json` and `.gitignore`;
- environment files, SQL and edge functions;
- trek data, prices and claims.

## 5. Document corrections and the rename plan

**Corrected this run (main checkout, untracked documents).** The finding that the sitemap has no `lastmod` was wrong. The live sitemap, re-fetched on 22 Dec 2026, has 217 `<loc>` and 178 `<lastmod>` entries: 25 × 2026-07-17 and 153 × 2026-12-06. A local staging build has 0, because `sitemap.mjs` reads the database only in production builds. Each correction is labelled as live versus staging:

- `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md`: the §2 table, M2 and the test-plan line;
- `01_PROJECT_BASELINE.md`: the live-checks line;
- `03_TECHNICAL_SEO_ROADMAP.md`: the state table and the Sprint A table.

**Rename plan (not executed; needs B1a).** The files are untracked in the Phase 2 worktree, and a rename can't be undone from git.

| Step | Action |
|---|---|
| 1 | Copy the two files to a dated backup folder outside the repository |
| 2 | Rename `docs/seo/SEO_15_PREVIEW_EXECUTION_RUNBOOK.md` → `SEO_17_PREVIEW_EXECUTION_RUNBOOK.md` and `docs/seo/SEO_16_STARTUP_PERFORMANCE_PLAN.md` → `SEO_18_STARTUP_PERFORMANCE_PLAN.md` (the Phase 2 worktree only) |
| 3 | Update the links: `SEO_11_VERCEL_PREVIEW_VALIDATION.md` (line 3 links `SEO_15_PREVIEW_EXECUTION_RUNBOOK.md`), the cross-references inside both files, and any mention in `scripts/seo_preview_check.mjs`. Check with `grep -rn "SEO_15_PREVIEW\|SEO_16_STARTUP" docs scripts` → 0 hits |
| 4 | Update the references in docs 16–19 (main checkout) to SEO_17 and SEO_18 |
| 5 | Commit with the SEO_11 update and the script, after approval (doc 16 §11 step 2) |

The Phase 1 audit keeps the name SEO_15, because 16 documents link to it.

## 6. Remaining risks

| ID | Risk | Severity |
|---|---|---|
| R1 | **Concurrent uncommitted changes in the main checkout** (61 files, including 2 protected files and `ScrollManager.jsx`, `AppRouter.jsx`, `HomePage.jsx`, `vercel.json`, `BookingModal.jsx` and the edge functions). These are not from this run. Merging Phase 2 and Sprint A later will need a careful three-way review of these files. Whoever made them must commit them to a branch of their own before any release | HIGH |
| R2 | The Preview build has never been verified. The pulled Preview settings (`.env.branch-preview`, 21 Dec 09:13) **pass the staging guard** (staging project, publishable key, matching ref), so the "wrong Preview settings" cause in SEO_15 and doc 16 is **not confirmed**. The build log is needed (doc 19 §5) | HIGH |
| R3 | Regulated trek claims T1–T12 are still live. Sprint A did not change them, as required | CRITICAL (business, not code) |
| R4 | Database-only trips have no prerendered page and no sitemap entry. The static shell says noindex, so Google may never render them. This existed before; Sprint A keeps the app behaviour (indexable after verification) | MEDIUM |
| R5 | The main JS chunk grew by +1.57 kB raw / +0.61 kB gzip (833.25 → 834.82 kB; gzip 245.52 → 246.13 kB; local staging build). No runtime performance claim is made | LOW |
| R6 | The drawer's "Home" menu item on `/` still does nothing (same cause as A1, not in Sprint A scope). Seen in the browser probe | LOW |
| R7 | `.env.branch-preview` (holds `VERCEL_OIDC_TOKEN`) sits in the Phase 2 worktree. It is ignored only by that worktree's uncommitted `.env*` line | MEDIUM |

## 7. Preview and production readiness

- **Preview readiness:** the code and local tests are ready. Not pushed (needs approval). No Preview URL exists, so `seo_preview_check.mjs` has **not** been run against Sprint A.
- **Production readiness: not ready.** Phase 2 must pass its Preview and be merged first. A3, A8 and the rest of A4 are waiting for decisions. Sprint A itself needs a passing Preview and owner approval. There is no release between about 24 Dec and 1 Jan without explicit approval. R1 needs resolving first.

## 8. Exact next steps

1. Owner: answer doc 19, sections 1–4.
2. Owner: read the failed Preview build log (doc 19 §5) and fix the cause.
3. With approval: Phase 2 housekeeping (renames, commit, `.gitignore`), then push `review/seo-phase-2` → Preview → `seo_preview_check.mjs`.
4. With approval: commit Sprint A on `review/seo-sprint-a` (named files only), push → Preview → `seo_preview_check.mjs` and `node scripts/test_seo_sprint_a.mjs` on a fresh build.
5. Implement A3 and A8 (and the rest of A4) after the decisions, and re-run doc 18's suites.
6. Resolve R1 (the concurrent main-checkout changes) before any merge to `main`.
7. Release only after both Previews pass, with written approval, outside the campaign peak.

Sprint A does not complete the SEO work. Still separate: Sprint B (SEO_16), Sprint C, Search Console verification, indexing validation and ongoing measurement.
