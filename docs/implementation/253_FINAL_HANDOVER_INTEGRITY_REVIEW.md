# 253 — Final Handover Integrity Review

- **Date:** 2026-12-26 04:33 IST
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / Base Commit:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
- **Staging Supabase:** `uygidabjpzbcmmgwnrku` (PG `17.12.0.002`, **NOT mutated in this review**)
- **Production Supabase:** `nyeuhreixmpajemmhhwb` (PG `17.11.0.003`, **strictly untouched**)
- **Marketing Workspace (Claude):** `D:\AT\anthariksha-marketing-drafts` (**strictly untouched**)
- **Actions Prohibited & Confirmed Not Performed:** Zero Git commits, pushes, resets, cleans, deploys, hosted SQL executions, dependency upgrades, or Production edits.

> **Executive Finding:** Local code, secret scanning, and `GITHUB_COMMANDS.md` explicit staging list **PASS**. **However, this review identified 5 real integrity gaps** that were under-reported or missed in Report 252 — none require reverting app code, and the owner should be aware of them before running rollback scripts or optional migrations:
> 1. **`03_CONTACT_NUMBER_ROLLBACK.sql` — `FAIL`:** Omits `seasonal_campaigns` and `trek_departures`, and unconditionally overwrites `site_settings`/`homepage_settings`/`social_links`/`business_invoice_settings` without checking whether those rows originally held `9902704361`.
> 2. **`05_POST_EXECUTION_VERIFICATION.sql` — `FAIL` (incomplete coverage):** Omits `homepage_settings.whatsapp_phone`, `trek_departures` old-phone count, and `offer_price is null` in the `ok` boolean; lacks `to_regclass` guards.
> 3. **Production-abort guard missing in `119`, `119R`, and `120R` — `FAIL`:** `119` checks only `v_treks < 28` (would NOT stop on Production if Production has ≥28 treks), and `119R`/`120R` have no 7-marker abort guard at all.
> 4. **`npm audit` advisory count corrected:** Reports 246/252 summarized only the 4 vulnerable package entries (`1 critical, 1 high, 2 moderate`). Actual `npm audit --json` contains **14 distinct GHSA advisories** (1 Critical, 2 High, 10 Moderate, 1 Low), including Windows-specific `launch-editor` / `server.fs.deny` advisories.
> 5. **Scope note in Git tree & `GITHUB_COMMANDS.md`:** All 72 modified tracked files are explicitly listed (0 missing, 0 duplicates, 0 secrets), but those 72 files combine **multiple earlier uncommitted passes (Reports 239–252)** — including `operationsOps.ts` (+93 lines Google live token/scope check), `TripStatusView.jsx` (+142 lines), and `ItineraryEditor.jsx` (+136 lines) — and **8 older untracked reports (`160–165, 169–170`)** are excluded from `GITHUB_COMMANDS.md` without being called out there.

---

## Overall Verdict Matrix

| Area | Status | Notes |
| --- | :---: | --- |
| 1. Branch, HEAD, clean index, `git diff --check` | **PASS** | `release/anthariksha-dec-2026` @ `28923aa6…`, 0 staged, `diff --check` exit `0` |
| 1. `GITHUB_COMMANDS.md` explicit list (no `git add .`) | **PASS** | 121/121 unique files exist, 0 dupes, 0 missing modified, 0 secrets/env/dist |
| 1. Secret scan (`npm.cmd run scan:secrets`) | **PASS** | 1,797 files scanned; 0 blocking; 1 `INFO` publishable/anon key in `dist/assets/` |
| 1. Git commit / push | **NOT TESTED** | Owner executes manually |
| 2. `01_STAGING_PRECHECK.sql` | **PASS** | Read-only; minor parse-time guard caveat (see §2) |
| 2. `02_CONTACT_NUMBER_UPDATE.sql` | **PASS** | Transactional, 7-marker abort, idempotent; snapshot prior rows manually first |
| 2. `03_CONTACT_NUMBER_ROLLBACK.sql` | **FAIL** | Missing `seasonal_campaigns` + `trek_departures`; over-broad `WHERE` clauses |
| 2. `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` | **PASS** | Valid vs Step 43 CHECKs; no prior-value snapshot; skips `campaign_treks` |
| 2. `05_POST_EXECUTION_VERIFICATION.sql` | **FAIL** | Incomplete checks (`homepage_settings`, `trek_departures`, `offer_price`) |
| 2. `06_SKANDAGIRI_ROLLBACK.sql` | **BLOCKED** | Commented template only; incomplete column/table coverage |
| 2. `114` + `114V` (referenced in manifest) | **PASS** | 7-marker abort; caveats on `slug` & unknown `trek_id` |
| 2. `119` (optional) | **FAIL** | Uses `v_treks < 28` instead of 7-marker Production abort |
| 2. `119R` (optional rollback) | **FAIL** | Missing 7-marker abort; destructive `DROP TABLE` |
| 2. `120` + `120V` (optional) | **PASS** | 7-marker abort, `'tentative'` default, zero auto-approvals |
| 2. `120R` (optional rollback) | **FAIL** | Missing 7-marker abort; destructive column drop, leaves `approved_by`/`approved_at` |
| 2. Hosted SQL execution | **NOT TESTED** | Owner executes manually in Staging SQL Editor |
| 3. Skandagiri frontend lockdown + built HTML | **PASS** | 6 layers locked; `dist/experiences/skandagiri.html` clean (0 `1899` / `Book Now` / `Year-round`) |
| 3. Skandagiri backend enforcement | **BLOCKED** | Requires owner execution of `04` + verifying/running `114` on live Staging |
| 3. Active contact `+91 91878 76375` (local code) | **PASS** | 0 `99027` hits in `index.html`, `src/`, `supabase/functions/`, `dist/index.html` |
| 3. Customer / third-party phones preserved | **PASS** | Customer bindings & `9876543210` / `98765 43210` placeholders untouched |
| 3. Live `aranyavihaara.karnataka.gov.in` notice check | **BLOCKED** | Owner must verify notice live before posting/deploying |
| 4. Security advisories (`react-router`, `vite`, `esbuild`) | **BLOCKED** | 14 GHSA advisories across 4 packages require SemVer major PR post-Staging |
| 5. Live Staging deploy, Auth, booking, E2E | **NOT TESTED** | Pending owner GitHub push, SQL execution & Staging Preview QA |

---

## 1. Git and Code Integrity

### 1.1 Repository Baseline (Verified)
- **Branch:** `release/anthariksha-dec-2026`
- **HEAD:** `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
- **Staged files:** `0` (index clean)
- **Modified tracked files:** `72` (`1,284` insertions, `404` deletions)
- **Untracked files:** `77` (total `git status --porcelain=v1` lines: `121` — note Git folds untracked directories, so `git ls-files --others --exclude-standard` enumerates all `77` individual files)
- **`git diff --check`:** exit `0` (whitespace clean; LF→CRLF notices are informational on Windows)
- **`src/lib/explorePlaces.js`:** Clean vs `HEAD` (zero diff)

### 1.2 Functional Grouping of All 72 Modified Tracked Files
*(Important transparency: this uncommitted working tree combines Reports 239–252, not solely the final contact/Skandagiri turn.)*

| Group | Count | Files | Integrity Review |
| --- | :---: | --- | --- |
| Contact `+91 91878 76375` | 15 | `index.html`, `src/config/complianceConfig.js`, `src/data/seasonalCampaignCatalog.js`, `src/components/{CTABanner,Footer,Hero,Navbar,WhatsAppFloat}.jsx`, `src/lib/{cms,groupTemplates,integrations}.js`, `src/modules/design_team/pages/UnsubscribePage.jsx`, `src/trekLead/TrekLeadPortal.jsx`, `src/admin/modules/{GroupUpdatesView,TrekLeadManagementView}.jsx` | **PASS.** Note: `Footer.jsx` (`-54` lines) also refactored duplicated `STATIC_LINKS`/Supabase fetch onto shared `useSocialLinks()` + `socialIcon()` (clean deduplication; retains `https://wa.me/919187876375` button). `cms.js` also adds `reviewsError`/`reloadReviews`. |
| Skandagiri 6-layer lock | 6 | `src/lib/{pricingRules,pricing,treks,unifiedCatalog}.js`, `src/components/BookingModal.jsx`, `src/lib/bookingService.js` (+ `TrekItineraryPage.jsx`) | **PASS.** `skandagiri: 1899` removed; `LOCKED_COMING_SOON_IDS` blocks UI, pricing, unified catalogue, modal dispatch, and enquiry submission. |
| Edge Functions | 3 | `supabase/functions/admin-secure-ops/{bookingOps,emailTemplates,operationsOps}.ts` | **PASS (flag for review).** `bookingOps.ts` (10 lines) and `emailTemplates.ts` (4 lines) are contact-number-only. **`operationsOps.ts` (+93 lines)** adds `oauth_client_id`/domain validation + live Google OAuth token/scope probe (`verify_live: true`) — safe behind admin auth & returns scope status only (no secrets), but **must be deployed to Staging Edge separately** from frontend Vercel deploys. |
| Tests & E2E | 6 | `scripts/e2e/e2e_routes_sweep.mjs`, `scripts/test_{booking_ticketing,phase_final_local,security_mascot_seasonal_protection,site,trending_gokarna_campaign}.mjs` | **PASS.** Updated assertions from `9902704361` to `9187876375` (preserving non-hardcode checks in `test_site.mjs` and `test_security_mascot_seasonal_protection.mjs`). |
| SEO & Performance | 2 | `src/config/seoMeta.js`, `src/modules/design_team/pages/TrekItineraryPage.jsx` | **PASS.** `SEO-P1` + `SEO-P2` (`cutDescriptions: 176 → 0`); `sizes="(max-width: 640px) 260px, 100vw"` (`EH-05` mobile hero −267 KB). Minor harmless unused `AlertCircle` import in `TrekItineraryPage.jsx`. |
| Admin RBAC, TripStatus, Reviews & Google | 15 | `src/admin/Dashboard.jsx`, `src/admin/editors/{AnnouncementManager,CategoryManager,ItineraryEditor,MessagesView,PlanningRequestsView,ReviewModerationView,SocialLinksEditor,TamilNaduTourismView}.jsx`, `src/admin/modules/{GoogleIntegrationsPanel,SupportAndPermitsView,ThemeStudioView,TripStatusView}.jsx`, `src/lib/{googleIntegrations,socialLinks}.js` | **PASS (flag large diffs).** `TripStatusView.jsx` (+142) adds schema-tier fallback for missing columns + filters; `ItineraryEditor.jsx` (+136) adds dual trek + state itinerary approval controls; `ReviewModerationView.jsx` (+43) clarifies non-public review states; `GoogleIntegrationsPanel.jsx` (+60) pairs with `operationsOps.ts`; `AnnouncementManager`, `TamilNaduTourismView`, `MessagesView`, `PlanningRequestsView` add RBAC guards; `SupportAndPermitsView` fixes stale `migrationMissing` dep; `Dashboard`/`SocialLinksEditor`/`socialLinks.js` add LinkedIn validation; `CategoryManager` removes emoji label. |
| Explore navigation, Festivals, Overlays & UI | 25 | `src/components/{AnnouncementBanner,CampaignPopup,ContactUsFloat,CookieConsent,ExploreAround,Marquee,NearbyExplore,RotatingTags,SearchWidget,Testimonials,VideoStory}.jsx`, `src/components/reviews/TrekReviews.jsx`, `src/index.css`, `src/lib/{announcements,stateTourism,themeCatalog}.js`, `src/modules/design_team/cards/ExperienceCard.jsx`, `src/modules/design_team/header/MainHeader.jsx`, `src/modules/design_team/pages/{GokarnaNewYearPage,HomePage,HomestaysPage}.jsx`, `src/modules/reviews/ReviewPage.jsx`, `src/modules/state_tourism/pages/StateItineraryDetailPage.jsx`, `src/modules/themes/{FestivalSceneHero,ThemeHeroLayouts}.jsx` | **PASS.** Dedicated page navigation (Explore rebuild), overlay sequencing (`PROMO_MODAL_SHOWN_SESSION_KEY`), mobile FAB clearance, `ItineraryApprovalAlert` wiring, `StateItineraryDetailPage` status badge, regional festival integration. |

*(Reconciliation: `15 + 6 + 3 + 6 + 2 + 15 + 25 = 72` modified tracked files.)*

### 1.3 Secrets, Build Artifacts & Untracked File Audit
- `npm.cmd run scan:secrets`: **PASS** — scanned `1,797` files, `0` blocking (`CRITICAL`/`HIGH`), `1` `INFO` (`supabase_publishable_key`, `fp=8b9c1ed425` in `dist/assets/` — public anon key by design; `dist/` is gitignored).
- Pattern check across all `72` modified + `77` untracked files for `.env*`, `dist/`, `node_modules/`, `.pem`, `.key`, `.log`, `id_rsa`, `credentials`: **`0` matches**.
- **`GITHUB_COMMANDS.md` programmatic verification:**
  - Exact files listed: **`121`** (`72` modified + `49` untracked)
  - Duplicates: **`0`**
  - Missing modified tracked files: **`0`**
  - Listed files missing on disk / nonexistent: **`0`**
  - Broad `git add .` / `git add -A` used: **`NO`**
- **28 intentionally unlisted untracked files:**
  1. `docs/implementation/evidence/` (`18` PNGs + `phase7_requirement_register.csv` + `responsive_sweep_905f75e.json` = **10.26 MB**) — explicitly mentioned as optional/excluded in `GITHUB_COMMANDS.md`.
  2. **8 older untracked reports not mentioned in `GITHUB_COMMANDS.md`:** `docs/implementation/160_FINAL_TOTAL_PROJECT_ACCEPTANCE.md` through `165_FINAL_OWNER_ACTION_REGISTER.md`, `169_FINAL_LAYOUT_ACCEPTANCE.md`, and `170_CI_CD_RELEASE_VERIFICATION.md` (created 25 Dec 2026). *(Note: `166`, `167`, `168` are already tracked.)* Not risky; owner should decide whether to leave untracked or commit in a separate docs commit.
- **Note for next turn:** `docs/implementation/253_FINAL_HANDOVER_INTEGRITY_REVIEW.md` (this newly created file) is not yet listed in `GITHUB_COMMANDS.md` Stage B2; add it explicitly if you want Report 253 committed too.

---

## 2. SQL Integrity Audit (`docs/owner-execution-package/` + Referenced Scripts)

Every table and column referenced below was cross-checked against actual repository DDL (`03_STAGE5_CMS_MIGRATION.sql`, `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql`, `35_OPERATIONS_MANAGEMENT_MIGRATION.sql`, `43_UNIFIED_CATALOGUE_AND_PRICING_MIGRATION.sql`, `50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql`, `supabase/schema.sql`, `supabase/schema_v2_additions.sql`, `supabase/schema_v6_admin.sql`, `supabase/UPGRADE_PLATFORM.sql`).

**Target project for ALL scripts below:** **`uygidabjpzbcmmgwnrku`** (Anthariksha Trekkers **Staging ONLY**). **Never run on Production (`nyeuhreixmpajemmhhwb`).**

### 2.1 Detailed Per-Script Integrity Table

| Script | Target / Guard | Tables & Columns Affected | Preconditions | Mode | Expected Row Count | Idempotent? | Dependencies / Order | Rollback Limitations | Verification Query | Status |
| --- | --- | --- | --- | :---: | --- | :---: | --- | --- | --- | :---: |
| `01_STAGING_PRECHECK.sql` | Staging (`safe_is_staging` SELECT check; 7-marker) | Reads `site_settings`, `homepage_settings`, `social_links`, `business_invoice_settings`, `seasonal_campaigns`, `trek_departures`, `treks`, `trek_pricing`, `booking_enquiries`, `planning_requests` | Tables exist (note: `WHERE to_regclass(...) IS NOT NULL` does **not** avoid parse-time `42P01` if a table is missing) | **READ-ONLY** | Multi-result sets; zero PII | Yes | **#1** (first) | N/A | Built-in (`safe_is_staging = true`) | **PASS** |
| `02_CONTACT_NUMBER_UPDATE.sql` | Staging (**7-marker `RAISE EXCEPTION` abort**) | Writes `site_settings(id=1)` (`support_phone`, `whatsapp_phone`); `homepage_settings(id=1)` (`whatsapp_phone`); `social_links` (`url`, `handle` for `whatsapp`/`phone`); `business_invoice_settings(id=1)` (`support_phone`, `updated_at`); `seasonal_campaigns` (`contact_phone`); `trek_departures` (`emergency_contact`) | Run `01` first & **save output as backup**; `seasonal_campaigns_phone_chk` allows `'9187876375'` | **MUTATES DATA** | `0–1` `site_settings`, `0–1` `homepage_settings`, `0–2` `social_links`, `0–1` `business_invoice_settings`, `0+` `seasonal_campaigns` (excluding NY27 which already holds `9187876375`), `0+` `trek_departures` | **Yes** (2nd run updates 0 rows) | **#7** (after read-only phase) | **No automatic snapshot** of prior rows; `social_links.url` checks literal `%9902704361%` (won't catch spaced URL if any) | `05_POST_EXECUTION_VERIFICATION.sql` **plus** manual checks for `homepage_settings` & `trek_departures` | **PASS** |
| `03_CONTACT_NUMBER_ROLLBACK.sql` | Staging (**7-marker abort**) | Rewrites `site_settings(id=1)`, `homepage_settings(id=1)`, `social_links` (`platform IN ('whatsapp','phone')`), `business_invoice_settings(id=1)` | Only if reverting `02` | **MUTATES DATA** | Always touches `1+1+N+1` rows even if untouched by `02` | Yes (but destructive to pre-existing non-`99027` values) | Emergency only | **INCOMPLETE & OVER-BROAD:** Omits `seasonal_campaigns` and `trek_departures` completely; lacks `WHERE` check against rows actually modified by `02` (could clobber a pre-existing `9187876375` row) | Re-run `01` sections 2–7 | **FAIL** |
| `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` | Staging (**7-marker abort**) | Writes `treks` (`availability_status='coming_soon'`, `is_open=false`, `bookable=false`, `price=null`, `offer_price=null`, `best_season`, `tag`); `trek_pricing` (`availability_status='coming_soon'`, `is_active=false`) | **Step 43 applied** (`treks_availability_status_chk` allows `'coming_soon'`, `trek_pricing_availability_status_check` allows `'coming_soon'`, `treks_available_requires_price_chk` allows `price=null` when not `'available'`) | **MUTATES DATA** | `1–2` `treks` rows (`skandagiri` / `skandagiri-trek-bangalore`); `0+` `trek_pricing` rows | **Yes** | **#8** (after `01`) | Overwrites `price`, `offer_price`, `tag`, `best_season`, `trek_pricing.is_active` with **no snapshot**; deliberately does **not** remove Skandagiri from `campaign_treks` (check manually) | `05` section 2 **plus** `offer_price IS NULL` check | **PASS** |
| `05_POST_EXECUTION_VERIFICATION.sql` | Staging (no abort needed — SELECT only) | Reads `site_settings`, `social_links`, `business_invoice_settings`, `seasonal_campaigns`, `treks`, `trek_pricing`, `site_regional_festivals`, `information_schema.columns` | Run after `02` & `04` (lacks `to_regclass` guards on optional tables) | **READ-ONLY** | Expect `ok = true` on every check | Yes | **#12** (last) | N/A | **MISSING:** `homepage_settings.whatsapp_phone`, `trek_departures` old-phone count, `offer_price IS NULL` in `ok` boolean | **FAIL** |
| `06_SKANDAGIRI_ROLLBACK.sql` | None (fully commented) | Template only (`treks` `id = 'skandagiri'`) | Explicit owner reopening approval + Aranya Vihaara verification | **NO-OP** (commented) | `0` | N/A | Emergency / reopening only | **Incomplete template:** omits `skandagiri-trek-bangalore`, `offer_price`, `tag`, and `trek_pricing` restoration | Re-run `01` sections 8–9 | **BLOCKED** |
| `114` + `114V` *(referenced in `07`)* | Staging (**7-marker abort**) | Restores `moderate_trek_review` diagnostics; locks `treks`/`trek_pricing` `skandagiri` (`by id only`); adds `trg_block_unbookable_trek_enquiries` on `booking_enquiries`; hardens `svc_payment_prepare_order` | Steps 45, 50, 60, 96, 98, 103, 104, 110 | **DDL + DATA** | `114V` all `PASS` | Yes (`CREATE OR REPLACE` + `DROP/CREATE TRIGGER`) | **#9** (if `01` shows trigger missing) | Trigger drops cleanly via `114R`; trigger checks `treks.id` (not `slug`) and returns `new` if `trek_id` not found | `114V` | **PASS** |
| `119` *(optional, in `07`)* | **NO 7-marker abort** (only `v_treks < 28`!) | Creates `public.site_regional_festivals`, RLS, 2 admin RPCs | Step 41 helpers (`_theme_publisher_ok`, `_require_admin_step_up`, `_audit`) | **DDL** | 1 table + 2 RPCs | Yes | **#10** (optional) | **Weak Staging guard:** `v_treks < 28` would NOT abort on Production if Prod also has ≥28 treks | `119V` (6/6 `ok = true`) | **FAIL** |
| `119R` *(optional rollback)* | **NO abort guard** | Drops RPCs & **`DROP TABLE site_regional_festivals`** | Emergency only | **DESTRUCTIVE DDL** | Drops table + all custom festival rows | Yes | Undo `119` | **Irreversible data loss** of rows saved in `site_regional_festivals` | Check table absent | **FAIL** |
| `120` + `120V` *(optional, in `07`)* | Staging (**7-marker abort**) | Adds `itineraries.itinerary_status` (default `'tentative'`), CHECK, index, `admin_set_state_itinerary_status` RPC | Steps 23, 32 (`fn_can_publish_tourism_cms`, `admin_mfa_satisfied`) | **DDL** | Existing rows remain `'tentative'` (0 auto-approvals) | Yes | **#11** (optional) | `120R` drops column irreversibly | `120V` (5/5 `ok = true`) | **PASS** |
| `120R` *(optional rollback)* | **NO abort guard** | Drops RPC, index, constraint, **`DROP COLUMN itinerary_status`** | Emergency only | **DESTRUCTIVE DDL** | Loses all operational statuses | Yes | Undo `120` | **Irreversible loss** of `itinerary_status` values; leaves `approved_by`/`approved_at` populated if any row was confirmed | Check column absent | **FAIL** |

*(Also referenced as read-only in `07`: `117`, `118`, `81`, `83`, `113AV` — not modified in this sprint; `113AR` already carries a 7-marker abort.)*

### 2.2 Destructive / Irreversible Operations Flagged
- **`03_CONTACT_NUMBER_ROLLBACK.sql`:** Could overwrite rows not originally set to `9902704361` — **do NOT run blindly**; restore from `01_STAGING_PRECHECK.sql` saved output instead.
- **`04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql`:** Clears `price`/`offer_price` and replaces `tag`/`best_season` without archiving prior values (save `01` section 8–9 output first!).
- **`119R_REGIONAL_FESTIVAL_ROLLBACK.sql`:** Permanently deletes all custom festival rows.
- **`120R_STATE_ITINERARY_APPROVAL_ROLLBACK.sql`:** Permanently drops `itinerary_status` column and history.
- **Note on `01_STAGING_PRECHECK.sql`:** Run `01` **and export/copy its exact output** before running `02` or `04`, because `01` is your exact rollback snapshot.

---

## 3. Skandagiri and Contact Verification

### 3.1 Skandagiri `COMING SOON` Restriction
- **Frontend & Built HTML — `PASS`:**
  - `src/lib/pricingRules.js:40` exports `LOCKED_COMING_SOON_IDS = Object.freeze(['skandagiri', 'skandagiri-trek-bangalore'])`; `skandagiri: 1899` removed (remaining `1899` hits in `src/` are `manali: 18999` and Excel epoch `Date.UTC(1899, 11, 30)` in `spreadsheetImport.js:319`).
  - `src/lib/pricing.js`, `src/lib/treks.js`, `src/lib/unifiedCatalog.js` override stale DB/cache flags to `coming_soon`, `bookable: false`, `isOpen: false`, `price: null`, `bestSeason: 'Upcoming — Dates TBA'`.
  - `src/components/BookingModal.jsx:131-132` and `src/lib/bookingService.js:207-208` block direct modal dispatch and enquiry submission.
  - `src/modules/design_team/pages/TrekItineraryPage.jsx:356,411,1007` renders disabled `Opening Soon` CTA and `data-testid="skandagiri-coming-soon-notice"` (no July 1 auto-reopen).
  - `src/data/trekCatalog.js:259-272` has `availabilityStatus: 'coming_soon'`, `isOpen: false`, `bookable: false`, `bestSeason: 'Upcoming — Dates TBA'`.
  - `dist/experiences/skandagiri.html` (13,286 bytes): `title = "Skandagiri Sunrise Trek from Bangalore: Coming Soon"`, `has1899: false`, `hasBookNow: false`, `hasYearRound: false`, `hasComingSoon: true`.
- **Backend / Database — `BLOCKED` (pending owner SQL execution):**
  - `supabase/functions/payment-gateway/handler.ts:201` calls `public.svc_payment_prepare_order`, which rejects `coming_soon`/`closed`/`bookable=false` treks with `code = 'trek_not_bookable'` **once Step `114` is installed**.
  - `trg_block_unbookable_trek_enquiries` (Step `114`) blocks **direct RPC calls** to `customer_submit_booking_enquiry*` **once Step `114` is installed**.
  - **Without `04` + `114` on live Staging**, direct Supabase RPC calls could still bypass the frontend! Run `01` to confirm whether `114` trigger exists; run `04` (and `114` if missing) before live QA.
- **Official Notice Wording — `BLOCKED`:** `TrekItineraryPage.jsx:421` references the *"reported 19 Dec 2026 notice for 01-01-2027"* on `aranyavihaara.karnataka.gov.in`; owner must verify the live portal directly before deploying and update wording after 1 Jan 2027 if lifted.
- **Historical Bootstrap SQL Caveat:** `supabase/SETUP_ALL.sql:693` and `supabase/schema.sql:164` still contain legacy seed `1899` / `'Year-round'` / `true` (do NOT run those legacy files on live environments).

### 3.2 Official Contact Number (`+91 91878 76375`)
- **Active Local Code & Edge Functions — `PASS`:**
  - `0` occurrences of `99027` in `index.html`, `src/`, `supabase/functions/`, `public/`, or `dist/index.html` (only negative assertions in test files: `e2e_routes_sweep.mjs`, `test_security_mascot_seasonal_protection.mjs`, `test_site.mjs`).
  - `dist/index.html:33`: `"telephone": "+91-9187876375"`.
  - Confirmed live defaults: `Hero.jsx:155`, `CTABanner.jsx:43`, `Footer.jsx:62`, `Navbar.jsx:114`, `WhatsAppFloat.jsx:12,15,25`, `complianceConfig.js:32-34,39`, `seasonalCampaignCatalog.js:374-375`, `cms.js:20-21`, `groupTemplates.js:210`, `integrations.js:44`, `UnsubscribePage.jsx:38`, `TrekLeadPortal.jsx:768`, `GroupUpdatesView.jsx:71`, `TrekLeadManagementView.jsx:24`, `bookingOps.ts:78,401,461,529,655`, `emailTemplates.ts:92,638`, `operationsOps.ts:875,1025,1435`.
- **Unrelated Customer & Third-Party Numbers Preserved — `PASS`:**
  - `MessagesView.jsx:52` (`m.phone`), `PlanningRequestsView.jsx:39` (`r.phone`), `HomestaysPage.jsx:104` (`h.contact_phone`).
  - Input/URL format placeholders untouched: `SocialLinksEditor.jsx:28,30` (`9876543210`), `socialLinks.js:63`, `bookingRequest.js:19`, `ContactSection.jsx:94`, `PlanTrip.jsx:263`, `ProfilePage.jsx:273` (`98765 43210`).
- **Local Code vs Database Distinction:** Updating `src/` and Edge Functions only updates fallback/template defaults and built HTML; live DB rows (`site_settings`, `homepage_settings`, `social_links`, `business_invoice_settings`, `seasonal_campaigns`, `trek_departures`) remain unchanged until the owner runs **`02_CONTACT_NUMBER_UPDATE.sql`** (and historical DDL files `SETUP_ALL.sql`, `schema_v2_additions.sql`, `schema_v6_admin.sql`, `20261126_stage5*`, `20261126_stage6*`, `03_STAGE5_CMS_MIGRATION.sql`, `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql` remain untouched as historical records).
- **Note:** `src/config/complianceConfig.js:39` still contains `[PENDING BUSINESS CONFIRMATION — grievance email]` (must be replaced before Production).

---

## 4. Security and Dependency Review (`npm audit --json`)

`npm audit --json` metadata: `prod: 23`, `dev: 183`, `total: 205` packages; **`4` vulnerable packages (`1 critical, 1 high, 2 moderate`)**, spanning **`14` distinct GHSA advisories** (correction to Report 246/252 which summarized only package-level counts):

| Package | Rel / Scope | Installed | Patched / `fixAvailable` | Advisory | Severity | CWE / CVSS | Summary & Real-World Risk |
| --- | --- | :---: | :---: | --- | :---: | --- | --- |
| `react-router` | Transitive (**Prod**) | `6.30.6` | `react-router-dom@7.18.8` (**Major**) | `GHSA-x8j4-g9rr-8j87` | **HIGH** | CWE-400/1333 | Polynomial ReDoS in `matchPath`/`matchRoutes` trailing-slash handling (client-side SPA limits server DoS; crafted URL could freeze tab). |
| `react-router` | Transitive (**Prod**) | `6.30.6` | `7.18.8` (**Major**) | `GHSA-337j-9hxr-rhxg` | MODERATE | CWE-470 / **6.1** | Arbitrary constructor injection via `deserializeErrors()` in SSR hydration (not used in pure CSR/prerender SPA, still worth patching). |
| `react-router` | Transitive (**Prod**) | `6.30.6` | `7.18.8` (**Major**) | `GHSA-wrjc-x8rr-h8h6` | MODERATE | CWE-601 | Open redirect via backslash in `<Link>`/`useNavigate` (CVE-2025-68470 bypass). Mitigated partially by `safeInternalPath`. |
| `react-router` | Transitive (**Prod**) | `6.30.6` | `7.18.8` (**Major**) | `GHSA-7m2v-44vx-v55w` | MODERATE | CWE-601 | Open redirect via tab character in `redirect()` (bypass of CVE-2026-53669 / CVE-2026-40181). |
| `react-router-dom` | **Direct (Prod)** | `6.30.6` | `7.18.8` (**Major**) | *(via `react-router`)* | MODERATE | — | Re-exports vulnerable `react-router`. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-p4f5-76q4-ffq7` | **CRITICAL** | CWE-116 | Network-exposed dev server permits RCE (`>=4.0.0 <6.4.6`). **Dev-only** (not in Vercel `dist/`); locally mitigated by `host: '127.0.0.1'`, **still critical if `--host` is ever used**. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-587h-7wmj-h5pm` | **HIGH** | CWE-77 | `launch-editor` `fs.existsSync()` bypass **on Windows** (relevant on this Windows dev machine if clicking stack-trace editor links). |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-v6wh-96g9-6wx3` | MODERATE | CWE-73/522 | `launch-editor` NTLMv2 hash disclosure via UNC path **on Windows**. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-698v-4r3x-3vcv` | MODERATE | CWE-78 | `launch-editor` `escapeCmdArgs()` omits `%` escaping **on Windows**. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-r825-w8mm-5pxw` | MODERATE | CWE-88 | `launch-editor` CLI flag misinterpretation / command execution. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-4w7w-66w2-5vf9` | MODERATE | CWE-22/200 | Path traversal in optimized deps `.map` handling. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-fx2h-pf6j-xcff` | MODERATE | CWE-22/200 | `server.fs.deny` bypass **on Windows** alternate paths. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-rq7h-c2jc-7f22` | MODERATE | CWE-22/284 | `server.fs.allow` bypass on non-Windows. |
| `vite` | **Direct (Dev)** | `5.4.21` | `8.4.6` (**Major**) | `GHSA-9jrq-w75r-8gcw` | LOW | CWE-80 | Cross-origin script execution via custom middleware. |
| `esbuild` | Transitive (**Dev**) | `0.21.5` | via `vite@8.4.6` (**Major**) | `GHSA-67mh-4wv8-2f99` | MODERATE | CWE-346 / **5.3** | Any website can send requests to dev server and read response (`<=0.24.2`). |

### Recommended Safe Upgrade & Regression Plan (Separate Branch — Post-Staging)
**Do NOT upgrade major versions on `release/anthariksha-dec-2026`.** After Staging acceptance, open two isolated PRs:
1. **PR 1 — `upgrade/react-router-v7`:**
   - Upgrade `react-router-dom` → `7.18.8` (check `package.json` compatibility with `react@18.3.1` and `prerender.mjs` static routing).
   - Enable v7 future flags cleanly first if desired; verify `BrowserRouter`, `useNavigate`, `useParams`, `useSearchParams`, `Navigate`, trailing-slash handling, `404` catch-all, and all `217` prerendered routes.
   - Gate: `build:staging` + `build:prod` + `quality:gate` (`72/72`) + `test_explore_navigation_e2e.mjs` + `test_seo_42.mjs` + manual OAuth redirect & `/my-bookings` smoke.
2. **PR 2 — `upgrade/vite-v8` (never run `vite --host` in the meantime):**
   - Upgrade `vite` → `8.4.6` + compatible `@vitejs/plugin-react` (and check Tailwind 3.4 / PostCSS / Rollup/Rolldown plugin compatibility, `vite.config.js` `manualChunks`, `prerender.mjs` SSR/build scripts, and `esbuild`).
   - Gate: `build:staging` + `build:prod` + `quality:gate` (`72/72`) + bundle-size diff vs Report 247 + Edge visual smoke + `npm audit --json` = `0` vulnerabilities.

---

## 5. Exact Ordered Owner Staging Checklist

*(All live Staging actions below are currently **`NOT TESTED`** until executed by the owner.)*

1. **Read-Only SQL Prechecks (`uygidabjpzbcmmgwnrku` SQL Editor ONLY — URL must contain `uygidabjpzbcmmgwnrku`, NOT `nyeuhreixmpajemmhhwb`):**
   - Run `docs/owner-execution-package/01_STAGING_PRECHECK.sql` → confirm `safe_is_staging = true` (`prod_marker_tables_found = 0`). **Save/copy every result grid** as your rollback snapshot before step 2!
   - Run `117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql`, `118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql`, `81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql`, `83_COUPON_WRITE_PATHS_VERIFICATION.sql`, `113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` (expect `7/7 ok = true`).
   - Review `11`/`12` Kaiwara/Skandagiri `2027-01-01` counts and re-open `https://aranyavihaara.karnataka.gov.in/` live.
2. **Approved SQL Updates (Staging ONLY):**
   - Run `docs/owner-execution-package/02_CONTACT_NUMBER_UPDATE.sql` (confirm row counts match `01` snapshot).
   - Run `docs/owner-execution-package/04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql`.
   - If `01` section `10_skandagiri_trigger` returned `false`, run `114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql` + `114V`.
   - **Optional (wait until 7-marker guard is added to `119`!):** `120` + `120V` is ready now; hold `119` until its abort guard is upgraded from `v_treks < 28` to the 7-marker check.
   - Run `docs/owner-execution-package/05_POST_EXECUTION_VERIFICATION.sql`, **plus** run these two extra checks manually until `05` is patched:
     ```sql
     select 'homepage_settings' as tbl, whatsapp_phone from public.homepage_settings where id = 1;
     select 'trek_departures_old_phone_count' as tbl, count(*) from public.trek_departures
       where regexp_replace(coalesce(emergency_contact, ''), '\D', '', 'g') like '%9902704361%';
     select id, offer_price from public.treks where id in ('skandagiri', 'skandagiri-trek-bangalore');
     ```
   - *(Note: If you ever need to revert `02`/`04`, restore from your saved Step 1 snapshot — do **not** run `03` or `06` blindly.)*
3. **Git Review (Local PowerShell — Stage A, B, C from `GITHUB_COMMANDS.md`, NO `git add .`):**
   ```powershell
   Set-Location 'D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers'
   git branch --show-current
   git rev-parse HEAD
   git status --short
   git diff --check
   npm.cmd run scan:secrets
   ```
   - Review the `operationsOps.ts` (+93) & `TripStatusView.jsx` (+142) diffs; run Stages B1 + B2 verbatim (optionally append `docs/implementation/253_FINAL_HANDOVER_INTEGRITY_REVIEW.md` and decide on `160–165, 169–170`).
   - Run Stage C (`git diff --cached --stat`, `git diff --cached --check`) — confirm 0 `.env*`, `dist/`, or secrets.
4. **GitHub Push (Stages D & E — NO force push):**
   - Run `git commit ...` and `git push origin release/anthariksha-dec-2026`.
   - Confirm GitHub Actions CI (`quality-and-security`) turns green.
5. **Staging Deployment:**
   - Confirm Vercel Preview deploys from `release/anthariksha-dec-2026` using Staging env vars (`VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, `VITE_SUPABASE_URL` pointing to `uygidabjpzbcmmgwnrku`).
   - If testing live Google Workspace scope check or updated Edge email templates, separately deploy `supabase/functions/admin-secure-ops` to Staging only (`--project-ref uygidabjpzbcmmgwnrku`, never Production).
6. **Authentication (Live Staging):**
   - Configure Staging Supabase Auth Redirect URLs for the Preview domain + `localhost` only.
   - Test email login, Google OAuth callback, session persistence across refresh, `/my-bookings`, logout, and Admin MFA (`aal2`) step-up.
7. **Booking & Enquiry Tests (Live Staging):**
   - Standard trek (`kudremukh`): With/Without Transport pricing matches server quote, enquiry creates row & emails show `+91 91878 76375`.
   - Campaign trek (`gokarna-beachside-new-year-2027`): variant booking, coupon validation, duplicate-submit idempotency.
   - Review submission → Admin approval → verify public display on Homepage + matching trek page.
8. **Skandagiri Restrictions (Live Staging — UI + Backend):**
   - Visit `/experiences/skandagiri`: confirm `Opening Soon` disabled, `skandagiri-coming-soon-notice` visible, zero `₹1,899`, zero `Book Now`, zero `Year-round`.
   - **Direct RPC bypass probe** (authenticated test user): attempt `customer_submit_booking_enquiry` for `skandagiri` → must fail with SQL error `22023` (`Coming Soon`).
9. **Contact Links (Live Staging):**
   - Click Hero/Footer/CTABanner/WhatsAppFloat/Navbar links → confirm `tel:+919187876375` and `https://wa.me/919187876375` (+91 91878 76375 displayed, zero `9902704361`).
   - Check `/admin` Social Links & Site Settings show `+91 91878 76375`.
10. **SEO & Mobile Tests (Live Staging):**
    - View-source on `/`, `/experiences/kudremukh`, `/experiences/skandagiri`, and 1 state itinerary: confirm clean non-truncated meta descriptions, canonical URLs, JSON-LD `"telephone": "+91-9187876375"`, `sameAs` (Instagram + LinkedIn), and `TENTATIVE` alert on state itineraries.
    - Check real mobile phone (`360–390px`) & desktop (`1440px`): zero horizontal overflow, FAB clears bottom nav & countdown, single promo popup per session, Explore cards navigate directly in same tab.

---

## 6. Owner Action Items Before Moving Forward

1. **SQL rollback hygiene (optional quick patch before running):** Fix `03` (add `seasonal_campaigns` + `trek_departures` + narrow `WHERE`), add missing checks to `05`, add 7-marker Production abort guard to `119`, `119R`, and `120R`. Ask Antigravity to patch those local SQL files if you want them clean before running.
2. **Verify `aranyavihaara.karnataka.gov.in` live** for the `01-01-2027` Skandagiri/Kaiwara notice wording (`TrekItineraryPage.jsx:421`).
3. **Complete compliance & content items before Production:** grievance email (`complianceConfig.js:39`), `D-M7`/`D-M21`/`D-M27`/`D-M8`/`D-M16`, Vercel `http://www` redirect (`EH-18`).
4. **Approve & execute Staging steps 1–10 above**; **Production (`nyeuhreixmpajemmhhwb`) remains `NOT APPROVED`** until Staging passes and dedicated `react-router` v7 / `vite` v8 upgrade PRs are scheduled.
