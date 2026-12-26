# 96 — Release Change Inventory & Integration Plan

**Date:** 2026-12-24 (freshly verified at `19:14–19:22 IST`)  
**Role:** Primary engineering implementation agent (change-control freeze round; zero code changes, zero patch applications, zero Git staging/commits/pushes, zero hosted SQL/Edge/Vercel mutations).  
**Companion Audit:** Prepared to pair with Claude's independent read-only audit before any integration, commit, push, or hosted rollout.

**Status Labels Used Below:**
- `Locally implemented` — present in the current working tree.
- `Locally tested` — freshly executed during this round (`2026-12-24 19:14–19:22 IST`).
- `Independently verified` — confirmed by separate read-only inspection (not yet signed off by Claude's new audit round).
- `Hosted Staging verified` — executed & verified against `uygidabjpzbcmmgwnrku`.
- `Production verified` — executed & verified against `nyeuhreixmpajemmhhwb` / `https://antharikshatrekkers.com/`.
- `Blocked / Awaiting approval` — cannot proceed until an external prerequisite or explicit owner approval is satisfied.

---

## 1. Verified Repository State

| Field | Reported | Verified Live (`2026-12-24`) | Match? |
|---|---|---|---|
| Repository Root | `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` | `D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers` | Exact match |
| Active Branch | `release/anthariksha-dec-2026` | `release/anthariksha-dec-2026` (tracking `origin/release/anthariksha-dec-2026`) | Exact match |
| `HEAD` Commit | `9c5dda3350de68f2ec9eac688228a34c51873d4e` | `9c5dda3350de68f2ec9eac688228a34c51873d4e` | Exact match |
| `origin/release/anthariksha-dec-2026` | `9c5dda3…` | `9c5dda3350de68f2ec9eac688228a34c51873d4e` | Exact match |
| `origin/main` | `0aabbc8…` | `0aabbc870d21992ea209b6af5de8d0b00e285cc6` (untouched) | Exact match |
| Staged files (`git diff --cached`) | `0` | **`0`** (nothing staged) | Exact match |
| Modified tracked files | `35` (`223+ / 56-`) | **`35`** (`223 insertions(+), 56 deletions(-)`) — `33` from this engineering pass + `2` concurrent Claude SEO docs | Exact match |
| New untracked report files | `13` (`88`–`95` + `43`–`47`) | **`13`** engineering/digital-growth reports + `4` concurrent Claude SEO entries (`42_`, `drafts/`, `patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`, `templates/social_calendar_30d.csv`) | Exact match |
| Preserved Worktrees | `2` | `D:/AT/anthariksha-seo-phase2` (`d778a8e [review/seo-phase-2]`), `D:/AT/anthariksha-seo-sprint-a` (`d778a8e [review/seo-sprint-a]`) | Exact match |

*(Zero destructive Git commands used. Zero files modified outside creating this report `96_`.)*

---

## 2. Complete Changed-File Inventory

### A. Modified Tracked Files — This Engineering Pass (`33` files)

| Group | Count | Files |
|---|---:|---|
| CI & Build Tooling | 2 | `.github/workflows/ci.yml` (+13/-2), `scripts/build_production_sql.mjs` (+3/-2) |
| Staging SQL & Rollbacks *(local only — NOT executed)* | 6 | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql`, `111_TREK_TRANSPORT_VARIANT_PRICING.sql`, `ROLLBACKS/105R_CERTIFICATE_BATCH_LOCKDOWN_ROLLBACK.sql`, `ROLLBACKS/107R_SECURITY_ADVISOR_HARDENING_ROLLBACK.sql`, `ROLLBACKS/108R_COUPON_DIAGNOSTICS_ROLLBACK.sql`, `ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql` |
| Edge Functions *(local only — NOT deployed)* | 2 | `supabase/functions/admin-secure-ops/bookingOps.ts`, `supabase/functions/admin-secure-ops/operationsOps.ts` |
| Admin Control Room | 4 | `src/admin/Dashboard.jsx`, `src/admin/modules/CatalogueImportView.jsx`, `src/admin/modules/CertificateManagementView.jsx`, `src/admin/modules/TicketBookingManagementView.jsx` |
| Booking & Pricing Core | 3 | `src/lib/bookingService.js`, `src/lib/pricing.js`, `src/components/BookingModal.jsx` |
| Full-Page Trek, Sticky, Zoom & `openBooking` Callers | 11 | `src/index.css`, `src/modules/design_team/header/MainHeader.jsx`, `src/modules/design_team/footer/MainFooter.jsx`, `src/modules/design_team/home/HomeHero.jsx`, `src/modules/design_team/home/DestinationExplorerCards.jsx`, `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx`, `src/modules/design_team/home/TrendingSeasonalTreks.jsx`, `src/modules/design_team/pages/TrekItineraryPage.jsx`, `src/modules/design_team/pages/GokarnaNewYearPage.jsx`, `src/modules/design_team/pages/HomestaysPage.jsx`, `src/modules/design_team/pages/PublicCmsPages.jsx` |
| Technical SEO / Accessibility | 5 | `src/components/Gallery.jsx`, `src/modules/design_team/home/HomepageSections.jsx`, `src/modules/design_team/pages/ExperiencesPage.jsx`, `src/modules/design_team/pages/InfoPages.jsx`, `src/modules/design_team/pages/AccountPages.jsx` |

### B. Modified Tracked Files — Concurrent Claude SEO Work (`2` files, UNTOUCHED)
- `docs/digital-growth/35_SEARCH_CONSOLE_94_URL_RECOVERY_TRACKER.md` (+7)
- `docs/digital-growth/41_FINAL_SEO_SMO_ACCEPTANCE_CHECKLIST.md` (+11)

### C. New Untracked Files — This Engineering Pass (`14` files incl. this report)
- **Technology (`9`):** `docs/technology/88_MASTER_EXECUTION_AND_RELEASE_RECOVERY_REPORT.md` through `95_FINAL_RELEASE_ACCEPTANCE_CHECKLIST_DEC2026.md` + **`96_RELEASE_CHANGE_INVENTORY_AND_INTEGRATION_PLAN.md` (this file)**
- **Digital Growth (`5`):** `docs/digital-growth/43_TECHNICAL_SEO_IMPLEMENTATION_REPORT.md` through `47_LINKEDIN_PERSONAL_AND_COMPANY_BRANDING_KIT.md`

### D. New Untracked Files / Directories — Concurrent Claude SEO Work (UNTOUCHED)
- `docs/digital-growth/42_MASTER_SEO_AI_SEARCH_SMO_EXECUTION_AND_ACCEPTANCE_REPORT.md`
- `docs/digital-growth/drafts/how-to-check-a-trekking-operator-is-genuine.md` (`5,114` bytes)
- `docs/digital-growth/patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` (`29,386` bytes; **NOT applied**)
- `docs/digital-growth/templates/social_calendar_30d.csv` (`12,628` bytes)
- *(Also pre-existing in `docs/digital-growth/patches/`: `SEO_SPRINT_B1_ONLY.patch`, `34,416` bytes — tracked/preserved.)*

### E. Existing Edge Functions Inventory (`supabase/functions/`)
- `admin-secure-ops` *(2 files modified locally — NOT deployed)*
- `payment-gateway` *(unchanged in this pass — redeploy pending prior sprint)*
- `whatsapp-messaging` *(unchanged in this pass — redeploy pending prior sprint)*

---

## 3. P0 / P1, Website & CI Verification Matrix (Freshly Executed `2026-12-24`)

### A. P0 / P1 Code & SQL Implementation Status

| Item | Location(s) | Locally Implemented | Locally Tested (Fresh) | Hosted Staging | Production | Notes / Remaining Risk |
|---|---|---|---|---|---|---|
| `CatalogueImportView` error handling | `CatalogueImportView.jsx:228,283,299,308-318` | Yes (`appliedKeys` + `{ error: auditErr }`) | Yes (`54/54` + builds) | Blocked / Not tested | No | Removed fatal `PostgrestBuilder.catch()` runtime crash |
| `Dashboard` audit-log field mapping | `Dashboard.jsx:577` | Yes (`ev.entity`) | Yes (`54/54` + builds) | Blocked / Not tested | No | Matches line `466` `select` |
| `CertificateManagementView` errors | `CertificateManagementView.jsx:195,235-244` | Yes (`{ error }` checked on both updates) | Yes (`54/54` + builds) | Blocked / Not tested | No | Still uses 0-arg `canMutateFn()` (backlog) |
| `TicketBookingManagementView` traveller ID | `TicketBookingManagementView.jsx:298` | Yes (`p_traveller_id: null`) | Yes (`check_rpc_contracts` + builds) | Blocked (`pg_proc` check) | No | Owner must check/drop 3-arg `admin_issue_trek_certificate` overload on Staging |
| `bookingService` routing & fallback | `bookingService.js:294-297` | Yes (fails closed on missing campaign variant RPC for `without_transport`) | Yes (`54/54`) | Blocked | No | Regular treks never call campaign-only RPC |
| `pricing.js` & `BookingModal` carryover | `pricing.js:187,220`, `BookingModal.jsx:190-198` | Yes (`normVariant` + resets `packageVariant`) | Yes (`54/54` + `25/25` E2E) | Blocked | No | Prevents stale `without_transport` across trek switches |
| `openBooking` callers (`11` grep matches) | `PublicCmsPages:235`, `DestinationExplorerCards:149`, `TrendingSeasonalTreks:165`, `HomestaysPage:303`, `GokarnaNewYearPage:158`, `GokarnaNewYearCampaignBanner:52`, `TrekItineraryPage:247`, `NewYear2027CampaignSection:137` *(updated/consistent)* | **Partial** (`Batches.jsx:116` legacy caller still passes `{ id, name, price }` only; `FeaturedTreks.jsx:872` is inside unmounted `TrekModal`) | Yes (`54/54` + builds) | Blocked | No | Note `Batches.jsx:116` for post-audit cleanup if component is still reachable |
| Edge Functions authz & mutation handling | `bookingOps.ts:690`, `operationsOps.ts:900-965,1214,1337` | Yes (`!transport.ready`, `revokeError`, `failed`, subject sanitize, `sent` timestamp) | Yes (`54/54`; Deno runtime not run) | Blocked (not deployed) | No | **Open backlog:** `SEC-O2`, `SEC-O3`, `SEC-O7`, `SEC-O8`, atomic lead-outbox claim, `ops_invite_trek_lead` fallback, `bookingOps` `23505` race check |
| Transport options & checkout guards | `transportOptions.js`, `TrekItineraryPage.jsx`, `BookingModal.jsx` | Yes (`0/25` invent `Without Transport` fares) | Yes (`25/25` Chrome E2E) | Blocked (SQL `111`) | No | All 25 `Without Transport` remain honestly `On enquiry` |
| SQL `105` & `105R` | `105_*.sql`, `ROLLBACKS/105R_*.sql` | Yes (`INSERT/UPDATE/DELETE` guard + matching drops; `gate/begin/commit/notify=True`) | Yes (PG 17.8 parse OK; `sim_79` `4/4`) | Blocked (backup/PITR) | No | `105R` preserves note not to re-grant unconstrained UPDATE |
| SQL `107R`–`109R` | `ROLLBACKS/107R`–`109R` | Yes (`gate/begin/commit/notify=True` on all 3) | Yes (PG 17.8 parse `6/6` OK) | Blocked (backup/PITR) | No | All 3 rollbacks now transactional |
| SQL `111` pricing validation | `111_*.sql` | Yes (`bigint` overflow check, `is_enabled = true`, replay payload, persisted `'closed'` audit values) | Yes (PG 17.8 parse OK; `sim_110_111_full` `10/10`) | Blocked (**NOT authorized yet**) | No | Separate approval required beyond `102A`–`109` |
| Open security / admin backlog | `99:49-56`, `authz.ts`, `35:371-489`, `useAdminCatalogue.js:134`, `ReviewModerationView.jsx` | **Not fixed (tracked)** | `audit_platform_health` flags `bareNoreferrer: 1` (`ReviewModerationView.jsx`) | Blocked | No | Includes `SEC-O1`–`O11`, 0-arg `canMutateFn()` in 5 views, non-atomic delete-before-insert itinerary/guide sync |

### B. Fresh Website, Build & CI Command Log (`2026-12-24 19:14–19:22 IST`)

| Exact Command | Exit | Fresh Result |
|---|---|---|
| `node scripts/build_production_sql.mjs --check` | `0` | `production SQL package up to date (18 files)` |
| `npm.cmd run scan:secrets` | `0` | `Scanned 1558 files. 1 distinct finding(s); 0 blocking (CRITICAL/HIGH).` (`INFO` publishable key only) |
| `node scripts/check_rpc_contracts.mjs` | `0` | `334 code files, 311 SQL files; 122 unique RPCs called, 414 SQL functions defined (105 in Prod SQL, 66 Staging-only); PASS` |
| `node scripts/audit_platform_health.mjs` | `0` | `dangerousSinks: 0`, `legacyVercelRefs: 0`, `bareNoreferrer: 1` (`ReviewModerationView.jsx`), `publicTotalMB: 171.67`, `PASS` |
| `node scripts/backup_verify_local.mjs` | `0` | `5 passed, 0 failed` (HKDF-SHA256 + AES-256-GCM v2) |
| `npm.cmd run validate:sql` | `0` | **`SKIPPED`** (`@libpg-query/parser` not installed in repo `node_modules`) |
| All `scripts/test_*.mjs` (`54` scripts) | `0` | **`54 PASS, 0 FAIL`** (optional skips in `test_backend_steps_58_64` [1], `test_booking_consent_hardening` [2], `test_catalogue_coupons_campaigns` [1], `test_phase7_certificate_batches` [1], `test_review_moderation` [2], `test_theme_scheduler` [2]) |
| PG 17.8 WASM (`parse_78.mjs` + extra rollback check) | `0` | **`13 OK, 0 FAIL`** + **`6 OK, 0 FAIL`** (`105`, `105R`, `107R`, `108R`, `109R`, `111`) |
| PGlite PG 17 (`sim_110_111_full.mjs`) | `0` | **`10 passed, 0 failed`** |
| PGlite PG 17 (`sim_79_new_fixes.mjs`) | `0` | **`4 passed, 0 failed`** |
| `SITEMAP_OFFLINE=1 npm.cmd run build:staging` | `0` | `217 static SEO pages → dist/`, `217 URLs → dist/sitemap.xml` (`21.31s`) |
| `node e2e_78_full.mjs` (offline Chrome, `dist/`) | `0` | **`25/25` treks PASS**, **`4/4` offline unknown-trek `noindex, follow` checks**, `mobileOverflow=0`, `pageErrors=0`, `unverifiedClaims=0` |
| `node e2e_zoom_and_nav.mjs` (offline Chrome, `10` routes × `11` viewports) | `0` | **`nav=5/5`**, **`sticky=2/2`** (`headerBottom: 159`, `stickyTop: 159`, **`overlapPx: 0`** on Kudremukh & Gokarna NY27), **`overflow=0`**, **`headerOverflow=0`**, **`pageErrors=0`** (`110/110` checks) |
| `SITEMAP_OFFLINE=1 npm.cmd run build:production` | `0` | `217 static SEO pages → dist/`, `217 URLs → dist/sitemap.xml` (`44.75s`) |
| Remote GitHub Actions PR #5 (`.github/workflows/ci.yml`) | — | **Not tested remotely** (changes uncommitted locally; remote `51514745647` / `51514583883` still show old failure until pushed) |
| Vercel Preview deployment (`release/anthariksha-dec-2026`) | — | **Blocked** (`dpl_7F8XBZK2gQtxFXvsYFaYyLsJZ8iv` failed on env-var scoping — see §6) |

*(Note: Unknown **state** destination/itinerary `noindex` protection is NOT implemented yet — it resides in Claude's unapplied `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`; see §4.)*

---

## 4. `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` Overlap Matrix (NOT Applied)

**Read-only dry-run:** `git apply --check docs\digital-growth\patches\SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch` → **`EXIT 0` (applies cleanly; `OVERLAP_COUNT=0` against all 35 modified files)**.

| # | Patch Target File | Action | Overlaps Current 35 Modified Files? | Already Implemented by Engineering? | Routing / Canonical / Sitemap Conflict? | Safe Integration Order |
|---:|---|---|---|---|---|---|
| 1 | `src/config/seoRoutes.js` | Modify | **No** | No (`catalogueItemOf` missing) | None (`experienceSlugOf` preserved) | Step 1 |
| 2 | `src/lib/seo.js` | Modify | **No** | No (only treks guarded today; state places unguarded) | None (reuses `UNCONFIRMED_TREK_SEO` pattern + adds `UNCONFIRMED_ITEM_SEO`) | Step 2 |
| 3 | `src/app/useCatalogueItemSeo.js` | **New** | **No** | No | None | Step 3 |
| 4 | `src/modules/state_tourism/pages/StateDestinationDetailPage.jsx` | Modify | **No** | No | None (calls hook before `if (loading)`) | Step 4 |
| 5 | `src/modules/state_tourism/pages/StateItineraryDetailPage.jsx` | Modify | **No** | No | None (calls hook before `if (loading)`) | Step 5 |
| 6 | `scripts/sitemap.mjs` | Modify | **No** | No (`partitionByPrerenderedPage` & hub `lastmod` missing) | None — **verify `test_seo_sitemap.mjs` + `test_seo_sprint_b1.mjs` after apply** | Step 6 |
| 7 | `scripts/sitemapPlugin.mjs` | Modify | **No** | No | None — drops DB-only URLs lacking prerendered HTML | Step 7 |
| 8 | `scripts/prerender.mjs` | Modify | **No** | No (adds `<h2>` & hub cross-links on state itinerary index) | None — verify `TrekItineraryPage` chunk preload unchanged | Step 8 |
| 9 | `scripts/test_seo_42.mjs` | **New** | **No** | No | None (adds regression tests for T-03/T-04/T-05) | Step 9 |

**Integration rule:** Wait for Claude's independent audit + owner approval **before** applying `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`. After applying (in a separate commit or reviewed PR update), run `build:staging`, `build:production` (`SITEMAP_OFFLINE=1`), `node scripts/test_seo_42.mjs dist`, `test:seo`, `test_seo_sprint_a.mjs`, `test_seo_sprint_b1.mjs`, and `test_reviews_routes_transport.mjs`.

---

## 5. SQL Migration Dependency, Verification & Rollback Matrix (STAGING ONLY — NOT Executed)

**CRITICAL BLOCKER:** Previous Staging backup check on `uygidabjpzbcmmgwnrku` reported **no available PITR recovery point and no listed physical backups**. **Do NOT execute ANY hosted SQL** until a verified recovery point / backup procedure is confirmed and explicit written approval is granted.

**Authorization Boundary:** Earlier conditional approval for `102A`–`109` does **NOT** automatically authorize `110` or `111`. Production (`nyeuhreixmpajemmhhwb`) is strictly **out of scope**.

| Step | Forward SQL (`PENDING_EXECUTION/`) | Dependencies | Gate / Txn / Notify | Verification Script | Rollback Script (`ROLLBACKS/`) | Approval Tier | Edge Deploy Needed? |
|---|---|---|---|---|---|---|---|
| `102A` | `102A_FIX_CHR0_RUNTIME_BUG.sql` | Step `102` installed | `gate=Y begin=Y commit=Y notify=N` | `102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql` | `102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql` | Batch 1 (`102A`–`109`) — re-confirm after backup | No |
| `104` | `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` | Steps `96`, `98`, `103` | `gate=Y begin=Y commit=Y notify=Y` | `104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql` | `104R_STAGING_REVIEW_GUARD_AND_BODY_ROLLBACK.sql` | Batch 1 (`102A`–`109`) | No |
| `105` | `105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql` *(modified locally)* | Step `101` | `gate=Y begin=Y commit=Y notify=Y` | `105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql` | `105R_CERTIFICATE_BATCH_LOCKDOWN_ROLLBACK.sql` *(modified locally)* | Batch 1 (`102A`–`109`) | `admin-secure-ops` |
| `106` | `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` | Step `68` canonical 7-arg RPC | `gate=Y begin=Y commit=Y notify=Y` | `106V_VARIANT_ENQUIRY_CONTACT_CONSENT_VERIFICATION.sql` | `106R_VARIANT_ENQUIRY_CONTACT_CONSENT_ROLLBACK.sql` | Batch 1 (`102A`–`109`) | `whatsapp-messaging` *(check)* |
| `107` | `107_SECURITY_ADVISOR_HARDENING.sql` | Prior schema | `gate=Y begin=Y commit=Y notify=Y` | `107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql` | `107R_SECURITY_ADVISOR_HARDENING_ROLLBACK.sql` *(modified locally)* | Batch 1 (`102A`–`109`) | No |
| `108` | `108_COUPON_DIAGNOSTICS_AND_GUARDS.sql` | Steps `50`, `66`, `82` | `gate=Y begin=Y commit=Y notify=Y` | `108V_COUPON_DIAGNOSTICS_VERIFICATION.sql` | `108R_COUPON_DIAGNOSTICS_ROLLBACK.sql` *(modified locally)* | Batch 1 (`102A`–`109`) | No |
| `109` | `109_PHASE2_BACKEND_SCHEMA_FIXES.sql` | Steps `60`, `100` | `gate=Y begin=Y commit=Y notify=Y` | `109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql` | `109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql` *(modified locally)* | Batch 1 (`102A`–`109`) | `admin-secure-ops`, `payment-gateway` |
| **`110`** | `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql` | Steps `45`, `96`, `98`, `103`, `104` + read-only `get_trek_rating_summary` check | `gate=Y begin=Y commit=Y notify=Y` | `110V_REVIEW_SOFT_DELETE_VERIFICATION.sql` | `110R_REVIEW_SOFT_DELETE_ROLLBACK.sql` | **SEPARATE APPROVAL REQUIRED** | No |
| **`111`** | `111_TREK_TRANSPORT_VARIANT_PRICING.sql` *(modified locally)* | Steps `43`, `50`, `66`, `68`, `70`, (optional `90`) | `gate=Y begin=Y commit=Y notify=Y` | `111V_TREK_TRANSPORT_VARIANT_PRICING_VERIFICATION.sql` | `111R_TREK_TRANSPORT_VARIANT_PRICING_ROLLBACK.sql` | **SEPARATE APPROVAL REQUIRED** | `admin-secure-ops` (`bookingOps`/`operationsOps`) |

**Required Edge Function Redeploys (Separate Approval, After SQL):** `admin-secure-ops` (modified locally), `payment-gateway` (prior sprint), `whatsapp-messaging` (prior sprint).  
**Additional Read-Only Checks Before Execution:** Staging `pg_proc` check for `admin_issue_trek_certificate` (3-arg `84` vs 4-arg `92` overload) and `get_trek_rating_summary` (confirm `TABLE` return type before `110`).

---

## 6. Vercel Preview Configuration Comparison (Read-Only, Zero Values Exposed)

Verified via `vercel.cmd env ls -p anthariksha-trekkers` (`2026-12-24 19:16 IST`):

| Variable Name | Type | Current Scope | Age | Expected Target Scope | Change Production Value? |
|---|---|---|---|---|---|
| `VITE_SUPABASE_URL` | `Secret` | **`Production, Preview`** | `212d ago` | **`Production` only** | **NO — keep value unchanged** |
| `VITE_SUPABASE_ANON_KEY` | `Secret` | **`Production, Preview`** | `212d ago` | **`Production` only** | **NO — keep value unchanged** |
| `VITE_APP_ENV` | `Config` | `Preview (review/seo-phase-2)` | `3d ago` | **`Preview`** (all preview branches) | N/A (Staging only) |
| `VITE_EXPECTED_SUPABASE_REF` | `Config` | `Preview (review/seo-phase-2)` | `3d ago` | **`Preview`** (all preview branches) | N/A (Staging only) |
| `VITE_SUPABASE_URL` | `Config` | `Preview (review/seo-phase-2)` | `3d ago` | **`Preview`** (all preview branches) | N/A (Staging only) |
| `VITE_SUPABASE_ANON_KEY` | `Config` | `Preview (review/seo-phase-2)` | `3d ago` | **`Preview`** (all preview branches) | N/A (Staging only) |

*(Because `scripts/build.mjs` runs `vite build --mode staging` when `VERCEL_ENV=preview`, any preview branch other than `review/seo-phase-2` inherits the 212d-old Production Supabase URL and is correctly halted by `envGuard.mjs`.)*

---

## 7. Remaining Business & Owner Dependencies

- **`Without Transport` fares (all 25 treks):** Remain unconfigured (`On enquiry`). Do **not** invent prices or inclusions.
- **Search Console 94-URL recovery:** Real per-reason CSV exports are still missing; `S-1` (18 Dec: `65`/`193`) and undated `S-2` (`167`/`94`) remain strictly separated.
- **Gadaikallu & Bandaje indexability:** `/experiences/gadaikallu` and `/experiences/bandaje-ballalarayana-durga` live in `src/data/seasonalCampaignCatalog.js` (NOT `trekCatalog.js`, which lists `bandaje` and `ballalarayana-durga` separately). Owner direction required: index as standalone catalogue routes or keep seasonal / redirect to avoid cannibalizing `/experiences/bandaje` & `/experiences/ballalarayana-durga`.
- **Destination facts:** Owner decisions pending on `D-03` (Skandagiri `bestSeason` vs `01-01-2027` 1-day suspension), `D-04` (Kyatanamakki `1 Day` vs `2 Day`), `D-05` (Netravati Samse vs Charmadi), `D-07` (Gokarna phone `9187876375` vs `+91 99027 04361`), `C-14` (seasons), and `C-15` (swim/cliff-jump copy).
- **Legal & business claim approvals:** `POLICY_VERSIONS.approvedForPublication = false`; legal entity, CIN/Udyam/GSTIN, official email, registered address, and `"Certified trek leads"` (`D-24`) remain pending.
- **LinkedIn & social content:** Personal/company copy in Report `47`, removing `?viewAsMember=true`, confirming GBP/FB/YT handles, and adding verified URLs to `index.html` `sameAs` await approval.
- **Review test record (`74be9b35-9957-44e7-b54b-c040e44e2194`):** Must remain hidden unless valid reviewer publication consent exists.

---

## 8. Staging & Production Release Prerequisites & Recommended Sequence

### Staging Prerequisites
1. Resolve Staging backup/PITR recovery point on `uygidabjpzbcmmgwnrku` (or approve documented logical `pg_dump` backup + restore verification).
2. Fix Vercel Preview env-var scopes (§6) without touching Production values.
3. Complete Claude's independent read-only audit of the 33 modified files and decide on applying `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`.
4. Commit & push reviewed batch to `release/anthariksha-dec-2026` (PR #5); confirm green remote GitHub Actions CI + green Vercel Preview build.
5. Inspect Staging `pg_proc` for `get_trek_rating_summary` and `admin_issue_trek_certificate`.
6. Execute approved Staging migrations one-by-one (`102A → 109`, then separately approved `110`, `111`) with immediate `*V` verification after each step.
7. Redeploy `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging` to Staging; run live Preview + Staging E2E QA (auth, bookings, `With`/`Without` transport, coupons, Razorpay test mode, certificates, reviews, Trek Lead portal, 150%-zoom physical laptop check).

### Production Prerequisites (ALL Required Before Merging to `main`)
1. Green Staging acceptance + green Preview QA + green PR #5 CI.
2. Separate written Production SQL plan & owner approval for shared DB `nyeuhreixmpajemmhhwb` (foreign-app fingerprint preserved, read-only inventory first).
3. Resolution of P1 security backlog (`SEC-O1`, `SEC-O2`, 0-arg `canMutateFn()` in 5 views, non-atomic itinerary sync, `bareNoreferrer` in `ReviewModerationView.jsx`).
4. Owner business/legal approvals (§7), Search Console exports classified, and `SEO_42` patch verified in Preview.
5. Post-merge live smoke check on `https://antharikshatrekkers.com/`.

---

## 9. Concise Engineering GO / NO-GO Recommendation

- **Production merge / deploy (`main`):** **NO-GO** — blocked by Staging PITR/backup gap, unexecuted hosted migrations (`102A`–`111`), failing Vercel Preview env-var scoping, open P1 security items (`SEC-O1`, `SEC-O2`), and pending owner/legal approvals.
- **Controlled PR #5 / Staging preparation:** **CONDITIONAL GO** — all local code, CI, SQL syntax, PGlite, build, security-scan, 25-trek E2E, and 110-viewport responsive/sticky checks pass freshly today. **Wait for Claude's independent audit + owner approval** before staging/committing, applying `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`, adjusting Vercel Preview env scopes, or executing any hosted SQL.
