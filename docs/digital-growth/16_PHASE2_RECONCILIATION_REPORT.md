# 16 — SEO Phase 2 reconciliation report

**Prepared:** 22 December 2026 · **Type:** audit and reconciliation only. No application code, configuration, database, environment variable or existing document was changed. No SQL, commit, merge, push or deployment.
**Inputs read:** `CLAUDE.md`; all nine skills in `.claude/skills/`; `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md`; digital-growth documents 01–15 (all present); Phase 2 branch reports SEO_09–SEO_14; Phase 2 worktree's uncommitted SEO_11 update, `SEO_15_PREVIEW_EXECUTION_RUNBOOK.md`, `SEO_16_STARTUP_PERFORMANCE_PLAN.md`, `scripts/seo_preview_check.mjs`.

**Labels:** **[V]** verified in this session · **[R]** reported in an earlier document, not re-checked · **[A]** assumption · **[Rec]** recommendation. Severity: CRITICAL / HIGH / MEDIUM / LOW.

---

## 1. Executive summary

- **[V]** SEO Phase 2 is branch `review/seo-phase-2` at `d778a8e`, three commits on top of `main` (`0aabbc8`, the live Production commit). It is **fully implemented for its scope but not merged** (status **A**). `main` has not moved since, so Phase 2 would merge as a fast-forward with no textual conflicts.
- **[V]** Phase 2 has **never been reviewed on a Vercel Preview**: its preview build failed. Phase 2's runbook attributes this, as the most likely cause, to the Preview environment's Supabase settings, which the staging guard rejects. Every preview since 18 December has failed.
- **[V]** The Phase 2 SEO suites pass in its worktree: sitemap 16/16, content 12/12, performance 10/10.
- **[V]** The three overlapping files (`HomeHero.jsx`, `CampaignPopup.jsx`, `prerender.mjs`) do **not** conflict with Sprint A. Phase 2 changes picture loading, popup timing and page-generation safety; Sprint A changes the H1, brand data and footer links in different parts of the same files.
- **[V]** **Correction to earlier documents:** the live sitemap **does** carry `<lastmod>` on 178 of 217 URLs, taken from database `updated_at` in Production builds. SEO_15 M2 and digital-growth docs 01 and 03 were wrong, because they were based on a staging build, which uses static data. Sprint A no longer needs the sitemap item.
- **[V]** The live trek content makes regulated claims that conflict with current reports, above all a camp or rest-house night on **Kumara Parvatha** and "permits included" on **Netravati**. These must be confirmed with the Forest Department before any promotion.
- **[V]** The earlier secret-file risk is mitigated: the client-secret file is no longer in the project root, and `.gitignore` in `main`'s working tree now ignores `client_secret*.json` (an uncommitted change). Whether the secret was replaced in Google Cloud is unknown.
- **Verdict [Rec]:** Sprint A **can begin** on a branch created from `review/seo-phase-2`, after owner approval, without waiting for the merge. Production release of Phase 2 must wait for a passing Preview and owner sign-off.

---

## 2. Current Git branch assessment [V]

| Item | Value |
|---|---|
| Current branch (main checkout) | `main` at `0aabbc8` "Update official organisational structure and team designations" (20 Dec 2026 20:08 IST), tracking `origin/main` (same commit) |
| Local branches | `main` 0aabbc8 · `review/seo-phase-2` d778a8e (worktree `D:/AT/anthariksha-seo-phase2`) · `review/team-structure-and-ui-2026-12` 0aabbc8 · `review/public-ui-security-2026-12` 7819831 · `review/security-sql-ui-qa-2026-12` 7819831 |
| Remote branches | `origin/main` 0aabbc8 · `origin/review/seo-phase-2` d778a8e (in sync with local: 0 ahead / 0 behind) · `origin/release-preview` aca4894 (1 Dec 2026) · `origin/review/ny27-security-ui-qa` 2a2b449 · the three other review branches above |
| Merge-base `main` ↔ Phase 2 | `0aabbc8` (= `main` HEAD) |
| Divergence | `main` 0 commits ahead of base; Phase 2 3 commits ahead → **fast-forward possible** |
| Phase 2 merged into `main`? | **No** (`git merge-base --is-ancestor` false) |

### Uncommitted work to preserve

| Location | File | State | Notes |
|---|---|---|---|
| main checkout | `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx` | Modified | **Protected.** Phase 2 does not touch any of them [V] |
| main checkout | `.gitignore` | Modified | Adds `client_secret*.json` (user change, 22 Dec) |
| main checkout | `.claude/`, `CLAUDE.md`, `docs/digital-growth/` (now 16 files), `docs/seo/SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md`, staging SQL `PENDING_EXECUTION/103*`, `104*`, rollbacks `103R`, `104R`, reports `docs/implementation/FINAL_PENDING_WORK/72–77` | Untracked | Preserve; none collide with Phase 2 paths [V] |
| Phase 2 worktree | `.gitignore` | Modified | Adds `.vercel` and `.env*` |
| Phase 2 worktree | `docs/seo/SEO_11_VERCEL_PREVIEW_VALIDATION.md` | Modified | Records the failed preview |
| Phase 2 worktree | `docs/seo/SEO_15_PREVIEW_EXECUTION_RUNBOOK.md`, `docs/seo/SEO_16_STARTUP_PERFORMANCE_PLAN.md`, `scripts/seo_preview_check.mjs` | Untracked | Preview runbook, Sprint-B-level performance plan, automated preview checker |

---

## 3. Phase 2 identification and status [V]

| Commit | Date (IST) | Content |
|---|---|---|
| `9d1cbc9` | 21 Dec 01:54 | "SEO phase 2: lighter pages, steadier layout, safer page generation" — code |
| `d9acc3c` | 21 Dec 01:57 | Reports SEO_09–SEO_14 |
| `d778a8e` | 21 Dec 07:38 | Test fix: U-1 in `test_ny27_static_availability.mjs` |

**Files changed:** 100 in total: 70 new WebP images under `public/images/`, 6 reports, `index.html`, `scripts/prerender.mjs`, 2 test scripts (`test_seo_performance.mjs` new, `test_ny27_static_availability.mjs`), and 20 source files: `AnnouncementBanner`, `CampaignPopup`, `DriveImage`, `FeaturedTreks`, `NearbyExplore`, `TrekSlideshow`, `drive.js`, `media.js`, `DestinationExplorerCards`, `HomeHero`, `ExplorerPhoto`, 4 state-tourism pages, `TamilNaduImage`, 4 theme components.

**Status: A — fully implemented, not merged.** Evidence:

- **Tests:** SEO suites pass (16/16, 12/12, 10/10, run 22 Dec 2026 in the worktree) [V]. The runbook reports 45 of 45 scripts passing on 21 Dec [R].
- **Reports:** the acceptance report (SEO_09) and the release checklist (SEO_14) are committed [V].
- **Preview not done:** build `dpl_HathcnZ4oyDoQCtvbhuYLp5ZGzo4` failed. The likely cause is the Preview environment's Supabase settings, which the staging guard rejects (not confirmed: the log needs a Vercel sign-in) [R].
- **Content items open:** SEO_09 Part B, the trek facts [R].

**Not abandoned or superseded:** the branch is pushed and in sync, its follow-up work (runbook, SEO_16) is in progress, and nothing on `main` replaces it [V].

---

## 4. Overlapping file comparison

### 4.1 `src/modules/design_team/home/HomeHero.jsx`

| Aspect | Content |
|---|---|
| `main` | Hero `<img>` with built-in `srcSet` (800/1600 WebP) and theme `heroOverride` without `srcSet`. H1 renders CMS `settings.hero_headline`; the default "Born to Trek. Built to Explore." is split into two lines [V] |
| Phase 2 | Only change: `srcSet` for `heroOverride` via `localVariants()` (import from `src/lib/media.js`) [V] |
| Phase 1 (SEO_15 H4) | H1 lacks location terms and differs from the static H1 in `seoMeta.js` (`'/'.h1`) |
| Digital growth (docs 02, 03) | Descriptive H1, slogan kept as a styled tagline, identical static and rendered H1 |
| Overlap | Same file, different elements (image vs heading) → no conflict |
| Incompatible assumptions | None. Phase 1 must not change the picture loading Phase 2 set up |
| Regression risks | Changing H1 markup can alter the hero's line wrapping and height (CLS) and the festival hero layouts in `src/modules/themes/ThemeHeroLayouts.jsx` (Phase 2 also changed that file) |
| Dependencies | Owner wording (B4); CMS `hero_headline` is database content — the code change must not require editing it |
| **Final behaviour [Rec]** | Keep Phase 2's `srcSet`. Render one H1 with the owner-approved descriptive text. Fall back to that text when CMS text is empty or is still the slogan. Show the CMS headline/slogan as a visual tagline, not as a second H1. Keep the same H1 text in `seoMeta.js` so static and rendered H1 match. Add a test that the two match |

### 4.2 `src/components/CampaignPopup.jsx`

| Aspect | Content |
|---|---|
| `main` | Opens 1.6 s after the effect runs on unsuppressed public routes, frequency stored in session/local storage [V] |
| Phase 2 | The 1.6 s timer starts only after `window` `load`; the popup image gets `width=800`, `sizes`, `loading="eager"`; the redeem button is full width on phones [V] |
| Phase 1 (SEO_15 H3) / digital growth (doc 11 F2) | Auto-open on mobile is an intrusive interstitial; owner decides scroll-triggered, second-page, inline banner or keep |
| Overlap | Same `useEffect`. Phase 1 behaviour change would edit Phase 2's new scheduling code |
| Incompatible assumptions | Phase 2 keeps auto-open "behaviour unchanged" by design; Phase 1 questions auto-open itself. Not a code conflict, a product decision |
| Regression risks | Breaking frequency capping or the redeem flow (`PENDING_REDEEM_KEY`), suppression on staff routes, and the live **Gokarna New Year 2027** campaign during its peak booking days |
| Dependencies | Owner decision B2; **not Sprint A** (Sprint B) |
| **Final behaviour [Rec]** | Keep Phase 2 as the base (after-load scheduling, image sizing). In Sprint B, per decision: on phones open after the first meaningful scroll or on the second page view; desktop may keep the post-load delay; never on the first screen of trek pages. Keep frequency capping and redeem logic unchanged. Do not change during 24 Dec – 1 Jan without explicit approval (campaign peak) |

### 4.3 `scripts/prerender.mjs`

| Aspect | Content |
|---|---|
| `main` | Builds static HTML per sitemap URL; strips the homepage preload from inner pages with a regex (`HOME_PRELOAD`); brand fonts in prerender CSS; `WEBSITE_LD`; TouristTrip `provider` TravelAgency blocks; utility shells (404, app-shell) [V] |
| Phase 2 | Picture preload placed **before the Google Fonts link** (anchor `FONTS_LINK`; throws if missing). Wikimedia `srcset` preloads. No homepage preload. `readTemplate()` refuses an already-prerendered template (double-run guard). Device fonts in prerender text CSS (CLS fix) [V] |
| Phase 1 / digital growth | Organization data (`alternateName`, `sameAs`, logo, `contactPoint`) — site-level block lives in `index.html`, provider blocks here; legal links in the static footer (L1); later: FAQ Q&A, internal links, Article for `/guides` |
| Overlap | Same file, different functions (`heroPreload`, `injectHeadAndRoot` preload section, CSS string vs. LD objects and body template) |
| Incompatible assumptions | Phase 1 must keep the fonts `<link>` in `index.html` (Phase 2 throws without it) and must not reintroduce the homepage preload |
| Regression risks | Duplicate Organization blocks (index.html + per page); breaking the double-run guard; changing link counts expected by `test_seo_content.mjs` (orphan/link tests) |
| **Final behaviour [Rec]** | Keep all Phase 2 behaviour. Add (Sprint A) a static footer list with the legal pages and contact page; keep one site-level Organization/TravelAgency block (in `index.html`, carried into every page) and reference it from `provider` by `@id` instead of repeating details. Update tests for the new footer links |

### 4.4 Also shared: `index.html`

Phase 2 removes the global homepage picture preload line [V]. Sprint A edits the TravelAgency JSON-LD block, which is a different part of the file. No conflict. Keep Phase 2's removal.

---

## 5. Sprint A requirement matrix

| # | Requirement | State on `main` [V] | In Phase 2? [V] | Status | Conflicts with Phase 2 | Business input | Code | Config | Files / functions | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| A1 | Logo and brand-name click on the homepage | `BrandLogo` is `<Link to="/">`. `ScrollManager` scrolls to the top only when the pathname changes or a hash is present, so the click does nothing on `/`. The drawer's `BrandLogo onClick={onClose}` only closes the menu | No | Missing | None (files untouched) | No (optional: confirm "scroll to top" behaviour) | Yes | No | `src/modules/design_team/header/BrandLogo.jsx` (`BrandLogo`); possibly `src/app/ScrollManager.jsx`; `src/modules/design_team/header/MainHeader.jsx` (drawer usage) | HIGH |
| A2 | Gokarna banner logo | `<BrandLogo size="sm" light showTagline={false} />`; `light` and `showTagline` are not props of `BrandLogo` (it accepts `tone`, `onClick`, `size`) → dark wordmark on the dark card | No | Missing | None | Whether the banner stays after the campaign ends (New Year 2027) | Yes | No | `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx`; used by `HomePage.jsx`, `OffersPage.jsx` | MEDIUM (time-limited value) |
| A3 | Homepage H1 and location relevance | Static H1 "Curated Treks Across the Western Ghats & Beyond" (`seoMeta.js` `'/'`); rendered H1 = CMS `hero_headline`; `usePageTitle` lets a CMS title override the homepage title | No (only `srcSet` changed in `HomeHero`) | Missing | Same file as Phase 2, different element | **Yes**: H1 wording (B4); whether CMS may override the SEO title | Yes | No | `src/config/seoMeta.js` (`STATIC_PAGE_META['/']`), `src/modules/design_team/home/HomeHero.jsx` (`HomeHero`), `src/app/usePageTitle.js` (`usePageTitle`); check `src/modules/themes/ThemeHeroLayouts.jsx` / `FestivalSceneHero.jsx` for their own H1s | HIGH |
| A4 | Brand structured data | `index.html` TravelAgency: name, url, logo (`/images/logo.png`, 1.5 MB), telephone `+91-9902704361`, locality address, `sameAs` Instagram only, `foundingDate` 2024; `WEBSITE_LD` in `prerender.mjs` | No | Partial | Same files as Phase 2, different blocks | **Yes**: `alternateName` variants, which profiles go in `sameAs` (LinkedIn is not in the published `social_links`; the GBP link is a `share.google` redirect — a canonical Maps URL is preferable), confirm `foundingDate`, logo choice | Yes (+ new optimised logo file) | No | `index.html` (JSON-LD), `scripts/prerender.mjs` (`WEBSITE_LD`, `provider` objects), new `public/images/web/logo-512.*` | MEDIUM |
| A5 | Unknown trek addresses | Static HTML (`app-shell`) sends `noindex, follow` [V live]. In the app, `routeSeo()` treats any well-formed slug under `/experiences/` and `/destinations/` as public, so `applyRouteSeo()` removes robots and sets a self-canonical while `ExperiencesPage` shows the list | No (SEO_09 lists it as a "developer option") | Missing | None | No | Yes | No | `src/config/seoRoutes.js` (`routeSeo`, `isIndexablePath`), `src/lib/seo.js` (`applyRouteSeo`), `src/app/SeoManager.jsx`, `src/modules/design_team/pages/ExperiencesPage.jsx` (`findExperience`, `usePageTitle` call), `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx`. Must wait for the catalogue to load (database-only treks are valid) | MEDIUM (Google obeys the static noindex) |
| A6 | Sitemap `lastmod` | **Already implemented.** `scripts/sitemap.mjs` `lastmodOf(updated_at)` for database-backed treks, destinations and itineraries. Live: 178/217 URLs have it (25 × `2026-07-17`, 153 × `2026-12-06`) | Unchanged | **Implemented** (39 static or explorer URLs have none) | None | Optional: should static pages get a date? | Optional | No | `scripts/sitemap.mjs` | LOW. Note: the dates reflect database row updates, not content edits in the static catalogue, so their accuracy is limited |
| A7 | Footer links in prerendered pages | Static `<main>` has a site nav, but no links to the 7 legal pages (0 inbound static links) | No | Missing | Same file as Phase 2, different template part | No | Yes | No | `scripts/prerender.mjs` (body template in `injectHeadAndRoot` / page payload rendering); tests in `scripts/test_seo_content.mjs` | LOW |
| A8 | WhatsApp enquiry attribution codes | No source code in any prefilled text. Live entry points: `ContactUsFloat` (in `AppRouter`), `MainHeader`, `MainFooter`, `navConfig` `CONTACT`, `ContactSection` and `PlanTrip` (via `InfoPages`), `MyBookingsPage`, the error boundary in `AppRouter`, and the booking hand-off `buildTemplateWhatsAppHandoffUrl` in `BookingModal` | No | Missing | None | **Yes**: code scheme (e.g. `WEB-<page>`, `IG`, `GBP`), and how staff record the code | Yes | No | New helper in `src/lib/contactChannels.js` or `src/lib/whatsappTemplates.js`; call sites above. **Exclude `BookingModal`**: its hand-off already carries the booking reference, and the booking workflow should not change | MEDIUM |

**Sprint A after reconciliation:** A1, A2, A3, A4, A5, A7, A8. A6 is dropped, or reduced to an optional static-page date.

---

## 6. Technical SEO findings (current state)

| Area | Finding | Severity |
|---|---|---|
| robots.txt | Correct; staff portals blocked; customer pages crawlable with `X-Robots-Tag: noindex` [V] | — |
| Sitemap | 217 URLs, 178 with `lastmod` [V]; sitemap-index logic exists for >50k entries (test) [V] | LOW |
| Canonicals | 217/217 self-canonical, production host [V, 22 Dec scan] | — |
| Redirects | Single-hop 308 for `www`, `http`, `vercel.app`, trailing slash, legacy paths [V] | — |
| `antharikshatrekkers.in` | Listed in `ALTERNATE_ORIGINS`, does not resolve [V] | MEDIUM |
| Status codes | Unknown paths 404; unknown `/experiences/<slug>` 200 + static noindex (A5) [V] | MEDIUM |
| Pre-rendering | 217 pages; Phase 2 adds the double-run guard [V] | — |
| Titles/descriptions | Unique; 27 state-guide titles 61–65 chars; 31 descriptions > 160 chars (raw) [V] | LOW |
| H1 | One per page; homepage static ≠ rendered (A3) [V] | HIGH |
| Structured data | Valid; no fabricated offers/ratings (test) [V]; brand block thin (A4) | MEDIUM |
| Breadcrumbs | 216 pages [V] | — |
| Image alt | 258/258 static images [V]; SEO_09 reports all images have alt after app start [R] | — |
| Internal links | No orphans (test) [V]; 10 trek pages with 1–4 inbound static links [V] | MEDIUM (Sprint C) |
| Duplicate content | None among sitemap pages [V] | — |
| Trek titles | "… Itinerary & Price" while pages show no price [V] | MEDIUM (owner decision B5) |
| `/experiences/` URLs | Preserve; no `/treks/` duplicates [Rec] | — |

### `/guides` section — required changes (Sprint C, not now)

| Layer | Change |
|---|---|
| React Router | `src/app/AppRouter.jsx`: `guides` and `guides/:slug` routes with a lazy page component |
| Data | New `src/data/guides.js` (static, reviewed content; author, published, updated dates, sources) |
| Route classification | `src/config/seoRoutes.js`: indexable `/guides` and `/guides/<slug>` (slug pattern); unknown guide slug → noindex |
| Page generation | `scripts/prerender.mjs`: guide payload (title, description, H1, body, Article + BreadcrumbList JSON-LD), links to related treks |
| Sitemap | `scripts/sitemap.mjs`: guides group with `lastmod` = updated date |
| Metadata | `src/config/seoMeta.js`: hub meta, `breadcrumbTrail` label for "Guides" |
| Vercel | `vercel.json`: add `guides` to the top-level SPA rewrite pattern and a `/guides/:slug` rewrite (configuration change — explicit approval) |
| Tests | `scripts/test_seo_sitemap.mjs` (router ↔ routes ↔ sitemap parity), `scripts/test_seo_content.mjs` (links, schema types — add `Article` to allowed types) |

---

## 7. Performance dependencies

| Item | Current evidence | Dependency | Plan source |
|---|---|---|---|
| JS bundle | Entry 830.6 kB / 244.7 kB gzip (local build 22 Dec) [V]; 833 KB / 245 KB on Phase 2 [R SEO_16] | Lazy dialogs touch booking and sign-in → full test run | SEO_16 Part B2 |
| Homepage rendering | 2,845 elements, 20 sections drawn at once; 2.4–2.8 s main-thread freeze (lab) [R SEO_16] | Placeholder heights (CLS risk), Theme Studio/CMS section order | SEO_16 Part A |
| `AnnouncementBanner` layout read | ~1.17 s forced layout (lab) [R SEO_16] | — | SEO_16 Part B1 |
| Popup | Phase 2 delays after load [V] | Owner decision B2 | §4.2 |
| Trek detail rendering | LCP element is a paragraph inside `TrekModal` dialog; LCP 7.0–7.5 s (lab) [R SEO_16] | Visible change for direct visitors → owner approval; keep in-app modal navigation | SEO_16 Part C |
| Loading screen | Hides page until ~5.35–6.5 s (lab) [R SEO_16] | Owner design decision B3 | SEO_16 Part B4 |
| Images | Phase 2 adds 68–70 WebP variants; phone downloads −8 to −76 % (lab) [R SEO_10] | Merge Phase 2 first | Phase 2 |
| Fonts | Google Fonts stylesheet with `display=swap`; prerender text uses device fonts in Phase 2 [V] | Self-hosting would change CSP/`index.html` (optional) | Backlog |
| LCP / INP / CLS field data | **Unknown** — Search Console not confirmed | Owner (Stage 1) | doc 10 |

**[Rec]** Adopt SEO_16 (Phase 2 worktree, uncommitted) as the Sprint B specification. It replaces the less detailed Sprint B in docs 03 and 13. No performance improvement is claimed without new measurements, and no media is deleted.

---

## 8. Trek information verification requirements

No trek is declared open or closed here. The "Site claim" column quotes `src/data/trekCatalog.js` (rendered on the live trek pages and in prerendered HTML).

| # | Trek | Site claim [V] | Category | Evidence | Severity | Required action |
|---|---|---|---|---|---|---|
| T1 | Kumara Parvatha | 2 days; "Camp / rest house night near Shesha base"; "forest permits" at breakfast; season Oct–Feb | **Conflicting** | 2025 guideline report: overnight stays at Girigadde prohibited, trek in a single day; Mar 2026 reports: overnight stays banned, online booking, 150/day, 5:30 am start, closed in monsoon and summer (Asianet, Inshorts, Udayavani); Karnataka Tourism text still mentions camping with permission [R in SEO_09; news re-found 22 Dec] | CRITICAL | Official confirmation; stop promoting the 2-day format until confirmed |
| T2 | Netravati | "Camping, meals, **permits** & jeep ride included in both" packages; tent stay | **Needs official confirmation** | July 2026 report: bookings and payments only through Aranya Vihaara, original ID of the booker, revised refunds to curb resale by agents (NewsKarnataka) | CRITICAL | Confirm how group permits are legally obtained; reword "permits included" if needed |
| T3 | Gangadikal | "Forest-guide-led batch (permits + guide arranged by us)" | Needs official confirmation | Same as T2 | HIGH | Same as T2 |
| T4 | Kudremukh-division and nearby treks: Kudremukh (Sept–Feb), Netravati (Aug–Feb), Kurinjal (Sept–Feb), Gangadikal, Valikunja, Seethabumi (Oct–May), Kodachadri, Narasimha Parvatha (Oct–Feb) | Listed seasons include Jan–May | **Historical + needs confirmation** | 2026: routes in Kudremukh NP, Someshwara WLS and Mookambika WLS closed from 14 Jan "until further notice" (Deccan Herald, Devdiscourse); 2025: reopenings 1 May / 1 June reported. **No 2027 order found (search 22 Dec 2026)** | HIGH | Trek leads confirm which protected area each trek is in; check for a 2027 order before promoting Jan–May departures |
| T5 | Skandagiri | "Trek begins 1:30 AM", "Year-round" | **Conflicting** | Karnataka Tourism: mandatory online permits, ~150–200 per slot, 4:00–4:15 AM start [R SEO_09] | HIGH | Official confirmation; correct timings |
| T6 | Kunti Betta | Night trek, "lakeside camp", "bonfire + camp dinner", "Year-round" | **Unverified** | Night-trek restrictions near Bengaluru reported generally; no specific current rule found [R SEO_09] | HIGH | Confirm night trekking, camping and fires are permitted |
| T7 | Bandaje, Ballalarayana Durga | "Bandaje grassland camp", "camp dinner under the stars", "Camp on the meadow" (Charmadi) | **Unverified** | No source checked for camping permission | HIGH | Confirm camping permission and permit route |
| T8 | Mullayanagiri, Baba Budangiri and Chikkamagaluru trips | No mention of booking/registration | **Reported rule not reflected** | Online booking for Mullayanagiri/Baba Budangiri from 1 Sep 2025 (Deccan Herald) [R SEO_09]; Chikkamagaluru mandatory online registration and app tracking (Asianet) | MEDIUM | Confirm 2027 status; add booking note |
| T9 | Kurinjal, Valikunja, Seethabumi | "mandatory forest guide", "Forest guide with every batch", "Official Forest Department permit trail" | Consistent with reports; **status unconfirmed** | Guide SOP: certified nature guides mandatory, 1 per 10, max 150 per batch (Outlook Traveller, Deccan Chronicle) — official SOP not retrieved | MEDIUM | Confirm trail status and guide arrangement |
| T10 | Kodachadri | "Hidlumane Falls mid-route swim stop" | **Unverified (safety)** | No rule checked | MEDIUM | Confirm swimming is permitted and safe; otherwise remove |
| T11 | All forest treks | "Experienced trek lead" wording | Incomplete | Guide SOP (T9) | MEDIUM | State the certified forest guide arrangement where required |
| T12 | Aranya Vihaara rules generally | — | **Reported** (portal terms not retrieved) | 30-day window, ID, anti-resale (July 2026); Indiahikes guide still says 15 days (outdated) | CRITICAL (business model) | Owner/legal confirm with the Forest Department |

### Content calendar gating (doc 08, 4 Jan – 4 Apr 2027) [Rec]

| Item | Gate |
|---|---|
| W2 permits article, Reel R2, Carousel C1 | Publish only with official-portal citations and a "last checked" date; informational, no booking push for affected treks |
| W5 Chikkamagaluru, W7 Mullayanagiri, W9 Kyatanamakki updates | T8 confirmed first |
| W6 season and fire closures, Carousel C4 | Cite the 2027 order if one exists; otherwise describe the 2026 pattern as historical |
| W12 Kudremukh or Netravati, W13 Netravati guide | Informational only; **no promotion of Kudremukh-division departures from mid-January until a 2027 order is checked** |
| Reel R1 (hook uses the Kudremukh 9:30 PM Majestic pickup) | Switch to a trip confirmed to run in January |
| Kumara Parvatha | **No promotion** until T1 is resolved |
| Gokarna items (W3, W10, R4) | Not a forest-permit trek; normal fact check |

---

## 9. Analytics and security dependencies

| Item | Finding | Severity |
|---|---|---|
| Existing tags | None (GA4, GTM, pixels, Vercel Analytics) in code or `index.html` [V, 22 Dec]. No duplicates possible | — |
| CSP | `script-src 'self'`; `connect-src` Supabase only [V] → Stage 3 needs a reviewed `vercel.json` change | MEDIUM |
| Consent | Analytics/Marketing categories exist; `runWithConsent()` unused [V] | — |
| Stage 1 (Search Console) | DNS TXT, owner action; no code, no package | HIGH (blocking measurement) |
| Stage 2 (UTM + WhatsApp codes) | No cookies, no third party; codes must be non-personal (page/channel only); visible to the user in the prefilled text | MEDIUM |
| Stage 3 (Vercel Analytics) | Adds `@vercel/analytics` → modifies protected `package.json`/`package-lock.json` → blocked until explicit approval; ideally after the review changes in those files are committed | MEDIUM |
| Stage 3 (GA4) | Needs CSP change, consent gating, Subprocessor Register and privacy-policy updates, DPDP review | MEDIUM |
| Environment variables | Vercel Preview Supabase settings must be corrected by the owner (Phase 2 preview blocker); Claude does not change them | HIGH |
| OAuth credential | File removed from the root and `client_secret*.json` ignored (uncommitted `.gitignore` change) [V]; never committed [V, earlier check]. Secret replacement status unknown | MEDIUM (residual) |
| Preview bypass secret | `seo_preview_check.mjs` reads `VERCEL_AUTOMATION_BYPASS_SECRET` from the environment and redacts output (per its header) [V] — never paste it into chat or files | LOW |
| Customer data | No analytics plan sends personal data; Search Console holds no customer data | — |

---

## 10. Risks and conflicts

| ID | Risk / conflict | Evidence | Severity |
|---|---|---|---|
| X1 | Regulated trek claims (T1, T2, T12) live on Production | §8 | CRITICAL |
| X2 | **[A]** Pushing or merging to `main` deploys to Production automatically (Vercel Git integration). Basis: `0aabbc8` built as Production minutes after it was pushed (SEO_15 runbook) | [R] | HIGH |
| X3 | Phase 2 not validated on a Preview; Preview environment misconfigured | §3 | HIGH |
| X4 | Document numbering collision: `SEO_15_PHASE1_COMPREHENSIVE_AUDIT.md` (main checkout, untracked) vs `SEO_15_PREVIEW_EXECUTION_RUNBOOK.md` and `SEO_16_STARTUP_PERFORMANCE_PLAN.md` (Phase 2 worktree, untracked) | [V] | MEDIUM |
| X5 | `.gitignore` edited in both checkouts (different appended lines) — a trivial text conflict when both are committed | [V] | LOW |
| X6 | Campaign-peak release risk: Phase 2 changes `CampaignPopup` and theme components while the Gokarna New Year 2027 campaign is live | [V] files; [Rec] timing | MEDIUM |
| X7 | Earlier documents contain a wrong statement (no `lastmod`) and a superseded risk (secret file) | §1 | LOW |
| X8 | Sprint A on `main` before the Phase 2 merge would create avoidable conflicts in `HomeHero.jsx`, `prerender.mjs` and `index.html` | §4 | MEDIUM |
| X9 | Review-system changes (the 5 protected files) are uncommitted on `main`'s working tree; any branch operation in that checkout must not disturb them | [V] | HIGH |

---

## 11. Recommended merge strategy [Rec]

1. **Keep `main`'s checkout untouched.** Do all branch work in the existing Phase 2 worktree, or in a new worktree for Sprint A. The protected files and untracked documents in the main checkout stay as they are.
2. **Finish Phase 2 housekeeping (owner approval):**
   - **Rename the uncommitted Phase 2 documents.** `SEO_15_PREVIEW_EXECUTION_RUNBOOK.md` becomes `SEO_17_…`, and `SEO_16_STARTUP_PERFORMANCE_PLAN.md` becomes `SEO_18_…`. Update their cross-references and the SEO_11 link. This is cheaper than renaming the Phase 1 audit, which 16 documents reference.
   - **Commit them to `review/seo-phase-2`** together with the SEO_11 update and `scripts/seo_preview_check.mjs`.
   - **Decide the `.gitignore` lines.** Use one combined change: `client_secret*.json`, `.vercel`, `.env*`. Check that `.env*` does not hide the tracked `.env*.example` files; the existing `!.env*.example` rule must stay after it.
3. **Fix the Preview (owner):** set the Vercel Preview environment's Supabase URL and key to the staging project (SEO_15 runbook steps). Rebuild the Preview.
4. **Validate the Preview:** run `scripts/seo_preview_check.mjs` (HTTP and `--browser`), check by eye on a phone and desktop, and confirm the Gokarna campaign, booking request, sign-in and review flows.
5. **Owner approval, then merge Phase 2 into `main` by fast-forward**, with no rewrite and no squash. That push deploys to Production (X2), so treat it as the Production release.
6. **Sprint A** branches from `review/seo-phase-2`, now or after step 5. If Phase 2 merges first, Sprint A rebases onto nothing and fast-forwards after it. If Phase 2 is abandoned, re-create Sprint A from `main` and drop the Phase 2-dependent assumptions (fonts link anchor, preload behaviour).
7. **Never** merge Sprint A before Phase 2, and never combine both into one release without both Previews passing.

**Release window [Rec]:** avoid Production releases from about 24 Dec to 1 Jan, the Gokarna New Year campaign peak, unless the owner explicitly accepts the risk.

---

## 12. Recommended Sprint A implementation order

| Order | Item | Reason |
|---|---|---|
| 1 | A1 logo/brand navigation | No dependencies, visible fix |
| 2 | A2 banner logo | Tiny; only valuable while the campaign runs (may ship with Phase 2 if owner wants it before 1 Jan) |
| 3 | A5 unknown slugs noindex after load | Isolated to routing/SEO helpers; needs careful loading-state handling |
| 4 | A7 static footer links | Prerender template; test updates |
| 5 | A4 brand structured data | After owner input (variants, profiles, logo) |
| 6 | A3 homepage H1 | After owner wording; check theme hero layouts |
| 7 | A8 WhatsApp source codes | After owner code scheme and staff logging process |

---

## 13. Exact files expected to change in Sprint A

| File | Item | Also changed by Phase 2? |
|---|---|---|
| `src/modules/design_team/header/BrandLogo.jsx` | A1 | No |
| `src/app/ScrollManager.jsx` (only if the fix is placed there) | A1 | No |
| `src/modules/design_team/header/MainHeader.jsx` | A1 (drawer), A8 (WhatsApp links) | No |
| `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx` | A2 | No |
| `src/config/seoRoutes.js` | A5 | No |
| `src/lib/seo.js` | A5 (if the fix lives in `applyRouteSeo`) | No |
| `src/app/SeoManager.jsx` (if needed) | A5 | No |
| `src/modules/design_team/pages/ExperiencesPage.jsx` | A5 | No |
| `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx` | A5 | No |
| `scripts/prerender.mjs` | A4 (`provider` `@id`), A7 (footer) | **Yes** (different functions) |
| `index.html` | A4 (JSON-LD) | **Yes** (different block) |
| `public/images/web/logo-512.webp` (new) | A4 | No |
| `src/config/seoMeta.js` | A3 | No |
| `src/modules/design_team/home/HomeHero.jsx` | A3 | **Yes** (different element) |
| `src/app/usePageTitle.js` | A3 | No |
| `src/modules/themes/ThemeHeroLayouts.jsx`, `FestivalSceneHero.jsx` (only if they render their own H1) | A3 | **Yes** |
| `src/lib/contactChannels.js` or `src/lib/whatsappTemplates.js` (helper) | A8 | No |
| `src/components/ContactUsFloat.jsx`, `src/modules/design_team/footer/MainFooter.jsx`, `src/modules/design_team/header/navConfig.js`, `src/components/ContactSection.jsx`, `src/components/PlanTrip.jsx` | A8 | No |
| Tests: `scripts/test_seo_sitemap.mjs`, `scripts/test_seo_content.mjs`, new `scripts/test_brand_navigation.mjs`, new `scripts/test_whatsapp_source_codes.mjs` (or extend `scripts/test_site.mjs`) | All | No |

**Not changed in Sprint A:** `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`, `src/components/BookingModal.jsx`, `src/components/CampaignPopup.jsx`, `scripts/sitemap.mjs`, `vercel.json`, `.gitignore`, environment files, SQL, edge functions.

---

## 14. Test plan

| Level | Checks |
|---|---|
| Existing suites | `npm run test:seo`, `node scripts/test_seo_content.mjs`, `node scripts/test_seo_performance.mjs`, `npm run test:site`, `npm run test:security`, `npm run test:hardening`, `npm run scan:secrets`; Phase 2's full set (45 scripts per runbook) before merge |
| New unit tests | A1: click on `/` scrolls to top and clears the hash; on other routes navigates home; drawer closes. A2: banner passes only supported props. A3: static H1 equals rendered H1 for the default CMS state. A4: one Organization block, `sameAs` matches published profiles, logo under 100 KB, no `offers`/`aggregateRating`. A5: unknown slug keeps `noindex` after the catalogue loads; a database-only trek stays indexable; loading state never flips robots. A7: every prerendered page links the legal pages. A8: codes contain only `[A-Z0-9-]`, no personal data, and the wa.me number is unchanged |
| Build scan | Staging build to a scratch folder, compare all 217 pages with the 22 Dec baseline (titles, descriptions, canonical, H1, JSON-LD types, alt text, links, word counts) |
| Rendered | Headless browser on the local preview: phone 390 px and desktop 1366 px; keyboard navigation of the header and drawer; `prefers-reduced-motion`; festival theme variants |
| Performance | SEO_10 lab method, before/after, three runs, median — no claims without it |
| Preview | `scripts/seo_preview_check.mjs` against the Vercel Preview; Rich Results Test; owner review |
| Post-release | HTTP checks on Production (217 URLs 200, canonical, noindex pages), Search Console URL Inspection of the homepage and two trek pages |

---

## 15. Production release safeguards

1. Release only after a passing Preview (§11 step 4) and written owner approval.
2. Treat any push to `main` as a Production deployment (X2).
3. **Rollback:** promote the previous Production deployment in Vercel (instant), then `git revert` the merge commits on a branch if needed. Never force-push `main`.
4. No release during the campaign peak without explicit acceptance (X6).
5. No database, RLS, edge-function or environment change in Phase 2 or Sprint A.
6. Post-deploy checks within 1 hour (§14 post-release); owner keeps the Vercel deployment id of the last good release.
7. Do not promote regulated treks (T1–T12) in content or ads until confirmed.

---

## 16. Owner decisions required

| # | Decision | Blocks |
|---|---|---|
| B1 | Approve Phase 2 for Preview validation and later fast-forward merge | Release of Phase 2 |
| B1a | Rename and commit the Phase 2 worktree's uncommitted documents and script; combined `.gitignore` lines | Phase 2 housekeeping |
| B1b | Fix the Vercel Preview Supabase settings (owner action in Vercel) | Phase 2 Preview |
| B2 | Popup behaviour on mobile | Sprint B |
| B3 | Loading screen | Sprint B |
| B4 | Homepage H1 wording; may the CMS override the homepage SEO title? | A3 |
| B5 | Show verified prices on trek pages, or retitle without "Price" | Content |
| B6 | Brand data: `alternateName` variants, profiles for `sameAs` (publish LinkedIn?), canonical GBP URL, `foundingDate`, logo | A4 |
| B7 | WhatsApp source-code scheme and staff logging | A8 |
| B8 | Keep the Gokarna banner after 1 Jan 2027? | A2 |
| B9 | Release window (campaign peak) | Phase 2 release |
| B10 | Trek facts T1–T12 confirmed with the Forest Department / trek leads | All trek promotion, content calendar |
| B11 | Permit handling for group packages (T2, T3, T12) | Trek page wording, ads |
| B12 | Search Console verification (Stage 1) | Measurement |
| B13 | Replace the Google OAuth client secret if it was ever shared | Security |
| B14 | Approve Sprint A start on a branch from `review/seo-phase-2` | Sprint A |

---

## 17. Corrections to earlier documents (not edited in this run)

| Document | Statement | Correction |
|---|---|---|
| SEO_15 M2, §2 table; digital-growth 01 §3; 03 §1A, Sprint A | "sitemap has no `lastmod`" | Live sitemap has `lastmod` on 178/217 URLs (database `updated_at`); the 39 static/explorer URLs have none |
| Digital-growth 01 §1, 13 week 0 O1, 15 R1 | Secret file in the project root, not ignored | File removed and `client_secret*.json` ignored (22 Dec, uncommitted); residual: secret replacement unknown |
| Digital-growth 03 / 13 Sprint B | Sprint B outline | Superseded by SEO_16 (Phase 2 worktree) |
| Digital-growth 08 R1 | Hook uses the Kudremukh pickup | Use a trip confirmed to run in January |

## Sources (accessed 22 Dec 2026)
- Kudremukh division 2026 closure: https://www.deccanherald.com/india/karnataka/trekking-temporarily-banned-in-kudremukh-wildlife-division-to-prevent-forest-fires-3862929 · https://www.devdiscourse.com/article/science-environment/3770272-temporary-trekking-ban-enforced-to-prevent-forest-fires-in-kudremukh
- 2025 reopenings: https://newskarnataka.com/karnataka/trekkers-rejoice-as-karnataka-reopens-five-major-trails-from-may-1/29042025/ · https://newsable.asianetnews.com/gallery/karnataka-news/kudremukh-trekking-reopens-june-1-advance-booking-mandatory-szpe3rg
- Kumara Parvatha: https://newsable.asianetnews.com/karnataka-news/kumara-parvatha-trek-from-kukke-subramanya-now-requires-online-booking-overnight-stays-banned-articleshow-cdgrnes · https://inshorts.com/en/news/online-booking-for-kumara-parvatha-trek-now--overnight-stay-banned-1773405759553 · https://udayavani.com/english-news/new-guidelines-for-kumaraparvatha-trekkers
- Aranya Vihaara rules (July 2026): https://newskarnataka.com/karnataka/mangaluru/karnataka-forest-department-revises-trekking-booking-rules/23072026/
- Nature-guide SOP: https://www.outlooktraveller.com/News/karnataka-makes-certified-nature-guides-mandatory-for-all-official-trekking-routes · https://www.deccanchronicle.com/amp/southern-states/karnataka/trekking-without-nature-guide-wont-be-allowed-karnataka-forest-minister-releases-sop-1951020
- Chikkamagaluru registration: https://newsable.asianetnews.com/amp/karnataka-news/karnataka-chikkamagaluru-trekking-rules-tightened-mandatory-registration-app-tracking-introduced-articleshow-8zg31pe
- Mullayanagiri and Skandagiri items: as cited in SEO_09 (branch `review/seo-phase-2`)
