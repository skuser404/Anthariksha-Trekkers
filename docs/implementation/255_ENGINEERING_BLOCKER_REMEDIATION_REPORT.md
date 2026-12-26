# 255 — Engineering Blocker Remediation & Traceability Report

- **Date:** 2026-12-26 04:40 IST
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / Base Commit:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
- **Rule Observed:** Zero fabricated factual/safety content, zero unauthorized edits to Claude's marketing workspace, zero Production changes.

---

## 1. Report 253 Defect Remediation Traceability Matrix

| Report 253 Finding | Original Status | Remediation Implemented in This Phase | File(s) Modified | Verification | Current Status |
| --- | :---: | --- | --- | --- | :---: |
| `03_CONTACT_NUMBER_ROLLBACK.sql` missing `seasonal_campaigns` + `trek_departures` & over-broad `WHERE` | **FAIL** | Added conditional `9187876375` `WHERE` guards on singleton/social updates + commented snapshot-restore templates for `seasonal_campaigns` (excluding `gokarna-beachside-new-year-2027`) and `trek_departures` | `docs/owner-execution-package/03_CONTACT_NUMBER_ROLLBACK.sql` | Manual SQL audit + `validate:sql` | **PASS (local)** |
| `05_POST_EXECUTION_VERIFICATION.sql` missing `homepage_settings`, `trek_departures`, `offer_price` | **FAIL** | Added `homepage_settings.whatsapp_phone`, `trek_departures` old-phone count, `offer_price IS NULL` inside `ok`, and Step 114 trigger check | `docs/owner-execution-package/05_POST_EXECUTION_VERIFICATION.sql` | Manual SQL audit + `validate:sql` | **PASS (local)** |
| `06_SKANDAGIRI_ROLLBACK.sql` incomplete template | **BLOCKED** | Expanded commented template to cover both `skandagiri` & `skandagiri-trek-bangalore`, `offer_price`, `tag`, `trek_pricing`, and 7-marker abort | `docs/owner-execution-package/06_SKANDAGIRI_ROLLBACK.sql` | Manual SQL audit | **PASS (safe template)** |
| `01_STAGING_PRECHECK.sql` missing `tag` column in snapshot | Minor caveat | Added `tag` to `08_treks_skandagiri` snapshot query | `docs/owner-execution-package/01_STAGING_PRECHECK.sql` | Manual SQL audit | **PASS (local)** |
| `114` checked `id` only (missed `slug`) | Minor caveat | Matched `id OR slug` in `UPDATE treks` and `fn_block_unbookable_trek_enquiries` (`order by (id = new.trek_id) desc limit 1`) | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql` | Manual SQL audit + `validate:sql` | **PASS (local)** |
| `119` lacked 7-marker Production abort | **FAIL** | Added standard 7-marker Production abort guard before `v_treks < 28` | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119_REGIONAL_FESTIVAL_ENGINE.sql` | Manual SQL audit + `validate:sql` | **PASS (local)** |
| `119R` & `120R` lacked 7-marker Production abort | **FAIL** | Added standard 7-marker Production abort guard to both (+ `approved_by`/`approved_at` audit note in `120R`) | `ROLLBACKS/119R_*.sql`, `ROLLBACKS/120R_*.sql` | Manual SQL audit + `validate:sql` | **PASS (local)** |
| Admin editors could attempt reopening Skandagiri | **New gap found** | Hardened `tripLifecycle.js`, `TripStatusView.jsx`, `PriceEditor.jsx`, `ItineraryEditor.jsx`, and shared `useAdminCatalogue.js` persistence helpers against `isLockedComingSoonTrek` | 5 files + `scripts/test_contact_and_skandagiri_lock.mjs` | Automated test 4 in `test_contact_and_skandagiri_lock.mjs` + `quality:gate` | **PASS (local)** |

*(Hosted execution of all SQL scripts remains **`NOT TESTED / BLOCKED`** until the owner runs them manually on Staging `uygidabjpzbcmmgwnrku`.)*

---

## 2. Outstanding Engineering & Content Blockers (Report 252 + Claude Handover)

| ID | Exact Source Location(s) | Classification | Authorized Action Taken | Verification Procedure | Unresolved Dependency / Owner Action | Status |
| --- | --- | :---: | --- | --- | --- | :---: |
| **`D-M7`** | `src/data/trekCatalog.js:87, 89, 94, 300, 598` (4 swim lines + Kodachadri `"dangerously awesome"`) | **Business / Safety Copy** | Audited exact lines; **NOT edited** (requires owner approval of doc 16 replacement copy) | `git grep -n -i "swim\|dangerously awesome" src/data/trekCatalog.js` | Owner approves wording in doc 16, then 1-file content PR | **BLOCKED (Owner)** |
| **`D-M21`** | `src/data/trekCatalog.js:138, 143-144` (Kumara Parvatha `"Camp / rest house night near Shesha base"` & `"2 Days"`) | **Business / Permit Fact** | Audited exact lines; **NOT edited** (must not invent official Forest Dept rules) | Check `aranyavihaara.karnataka.gov.in` + Kukke beat officer | Owner + trek team confirm closure window & day-only vs overnight rule in writing | **BLOCKED (Owner)** |
| **`D-M27`** | `src/lib/cms.js:53` (`Netravati` listed as `"Easy-Moderate"`) vs `src/data/trekCatalog.js:153` (`Difficult`) | **Business / Safety Fact** | Audited exact contradiction (`cms.js:33,37` also says `"certified trek leads"`) — **NOT edited** | `git grep -n -i "easy-moderate\|netravati" src/lib/cms.js` | Trek lead confirms one grade & distance; update FAQ & listing together | **BLOCKED (Owner)** |
| **`D-M8`** | `src/lib/pricingRules.js:76` (`manali: 18999` fallback vs reported `₹25,999` DB) + Without Transport fares | **Business / Pricing** | Audited; **NOT edited** (do not invent supplier price) | Compare live DB `treks` + `trek_pricing` row for `manali` | Owner confirms supplier fare, start point, flights & season | **BLOCKED (Owner)** |
| **`D-M16`** | `vercel.json` (`/campaigns/gokarna-new-year-2027` → `/new-year-gokarna-2027` 301 currently active) | **Scheduled Owner Decision** | **Preserved** (do NOT retire before 2 Jan 2027 while campaign departs 30 Dec!) | After 2 Jan 2027, add 301 `/new-year-gokarna-2027` → `/experiences/gokarna` | Owner approves retirement on **2027-01-03** | **BLOCKED (Date/Owner)** |
| **Grievance Email** | `src/config/complianceConfig.js:39` (`[PENDING BUSINESS CONFIRMATION — grievance email]`, also lines `25-38`) | **Compliance / Owner** | Audited (`supportPhone` already updated to `+91 91878 76375`); **NOT fabricated** | `Select-String complianceConfig.js PENDING` | Owner supplies official entity name, address, support/privacy/grievance email & DPO name | **BLOCKED (Owner)** |
| **Staging Auth Redirect URLs** | External Supabase Dashboard (`uygidabjpzbcmmgwnrku` → Authentication → URL Configuration) | **External Dashboard** | Documented exact allow-list in Report 257 §3 | Test Google OAuth & password reset on Preview URL | Owner adds Preview domain + `http://localhost:5173` (no Production wildcard mix) | **BLOCKED (External)** |
| **Vercel `http://www` Redirect (`EH-18`)** | External Vercel Project Settings → Domains (`antharikshatrekkers.com`) | **External Hosting Setting** | Verified `vercel.json` redirects `anthariksha-trekkers.vercel.app` → `https://antharikshatrekkers.com/:path` (301) | `curl -sI http://www.antharikshatrekkers.com/` → expect 1-hop 308/301 to apex HTTPS | Owner sets `www` redirect directly in Vercel Domains UI | **BLOCKED (External)** |
| **SEO Soft-404 (`EH-03`)** | `vercel.json:37-65` (`/:section(experiences\|destinations)/:slug` & `/:state/:kind/:slug` → `/app-shell`) | **Architecture / Code Trade-off** | Verified via `test_seo_sitemap.mjs`: unknown top-level paths (`/no-such-page`, `/experiences/a/b`, `/treks/kudremukh`) **already return HTTP `404` (`404.html`)**! Only single-segment unknown slugs under valid sections return HTTP `200` `/app-shell` (with client `NotFound` + `noindex`). | Check `curl -sI` on `/experiences/nonexistent-slug` vs `/nonexistent` | Fix requires Vercel Edge Middleware or explicit slug allow-list generation at build time — schedule as post-Staging SEO PR (low risk today because `noindex` prevents indexing). | **OPEN (P2 — Documented)** |
| **Bandaje District Mapping (`EH-19`)** | `src/data/demo/geography.demo.js:88`, `src/data/destinationGuides.js:56-62`, `dist/experiences/bandaje.html` | **Domain Fact / Content** | Verified actual built `dist/experiences/bandaje.html`: **links to `/destinations/ka-dakshina-kannada` and `/destinations/in-ka`**, matching `destinationGuides.js` (*"approached from Ujire and Belthangady"*). Missing link to `/experiences/ettina-bhuja`. **Did NOT flip to `ka-chikkamagaluru`.** | Inspect `dist/experiences/bandaje.html` anchors | Owner/trek lead confirms Dakshina Kannada vs Chikkamagaluru border attribution + whether to add `ettina-bhuja` nearby link | **BLOCKED (Owner)** |
| **Long SEO Titles (`EH-04`)** | `dist/` (`10` exact unescaped titles `61–68` chars: `5` AP, `3` KL, `2` TN itineraries; `0` core treks!) | **Content / SEO Copy** | Measured exact unescaped lengths (`61–68` chars, full list below); **NOT truncated/altered blindly** | Run `audit_254_255.mjs` | Optional editorial shortening to `≤60` chars in next SEO copy pass | **OPEN (P3 — Low)** |
| **Wikimedia `og:image` (`EH-06`)** | State tourism destination/itinerary pages (`160` URLs using `thumb.wikimedia.org`) | **External Asset / Media** | Verified copyright-safe Wikimedia Commons ledger in Steps 25/26/28/30; external CDN reliability risk only | HTTP HEAD sample check on Staging | Replace progressively with self-hosted optimized WebP assets when Anthariksha owns photos | **OPEN (P3 — External)** |

### Exact 10 Unescaped Titles `>60` Chars (`dist/` Verified)
1. `68` chars — `dist/andhra-pradesh/itineraries/vijayawada-kondapalli-undavalli-amaravati-ethipothala-loop.html`
2. `64` chars — `dist/kerala/itineraries/trivandrum-kovalam-varkala-ashtamudi-south-kerala-trail.html`
3. `63` chars — `dist/andhra-pradesh/itineraries/srisailam-ahobilam-belum-gandikota-lepakshi-trail.html`
4. `63` chars — `dist/andhra-pradesh/itineraries/visakhapatnam-araku-coringa-vijayawada-coastal-highway-open-jaw.html`
5. `63` chars — `dist/kerala/itineraries/athirappilly-parambikulam-silent-valley-rainforest-loop.html`
6. `63` chars — `dist/tamil-nadu/itineraries/grand-tamil-nadu-heritage-hills-coast-expedition.html`
7. `62` chars — `dist/andhra-pradesh/itineraries/rajahmundry-papikondalu-maredumilli-coringa-konaseema.html`
8. `62` chars — `dist/kerala/itineraries/kumarakom-vagamon-idukki-slow-retreat.html`
9. `62` chars — `dist/tamil-nadu/itineraries/valparai-topslip-anamalai-rainforest-drive.html`
10. `61` chars — `dist/andhra-pradesh/itineraries/tirupati-tirumala-chandragiri-talakona-horsley-srikalahasti.html`

*(Notice: `0` trek pages, `0` core pages, and `0` state destination pages exceed 60 unescaped characters!)*
