# 294 — Final Owner Blockers and Actions Register

- **Date / Time (IST):** 2026-12-26 20:52 IST
- **Rule:** Every item below genuinely requires owner credentials, external dashboard access, business/legal decisions, or explicit written execution approval. Zero items here were fabricated or bypassed.

---

## 1. Immediate Ordered Owner Actions (Before Demo / Staging Sign-Off)

| Priority | Action | Exact Reference / Target | Why Owner Must Do It |
| :---: | --- | --- | --- |
| **P0** | Execute **Staging Read-Only Pre-Check** (`01`) + save every result grid as rollback baseline, then run read-only `117`, `118`, `81`, `83`, `113AV` | Supabase Dashboard → **`uygidabjpzbcmmgwnrku`** (SQL Editor) | Agent is strictly prohibited from running hosted SQL |
| **P0** | Execute **`02_CONTACT_NUMBER_UPDATE.sql`** *(replaces live `+91 99027 04361` → `+91 91878 76375`)* | **`uygidabjpzbcmmgwnrku`** | **Confirmed live defect:** Edge `1440x900` audit saw `+91 99027 04361` hydrated from Staging DB! |
| **P0** | Execute **`04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql`** *(+ `114`/`114V` if `01` shows trigger missing)* | **`uygidabjpzbcmmgwnrku`** | Prevents backend booking/pricing drift on Skandagiri |
| **P1** | Execute **`05_POST_EXECUTION_VERIFICATION.sql`** (expect `ok = true` on every row); optionally run `119`+`119V` & `120`+`120V` | **`uygidabjpzbcmmgwnrku`** | Proves DB contact, Skandagiri lock & optional features clean |
| **P1** | Run Stages A → E in [GITHUB_COMMANDS.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/owner-execution-package/GITHUB_COMMANDS.md) | `release/anthariksha-dec-2026` (`174` explicit files, **no `git add .`**) | Agent prohibited from committing/pushing |
| **P1** | Confirm Vercel Preview **Node `20.x` or `22.x`** & Staging env vars (`uygidabjpzbcmmgwnrku`) | Vercel Dashboard → Project Settings | `react-router@7.18.8` requires Node `20+`; confirm Preview deploys cleanly |
| **P1** | Add Staging Preview URLs (`staging.antharikshatrekkers.com`, Vercel Preview) to Supabase **Auth Redirect URLs** | Supabase Staging Auth Settings | Required for live Google OAuth & password reset tests |
| **P1** | Run live Staging QA checklist (Report `258`): confirm `+91 91878 76375` desktop header, Skandagiri RPC `22023`, OAuth, booking, reviews, admin `aal2` MFA, Lighthouse `/` mobile | Live `staging.antharikshatrekkers.com` | Completes Live Verification score (`35% → 90%+`) |

---

## 2. Owner Copyright, Content & External Decisions (Non-Blocking for Staging, Review Before Production)

| # | Item | Exact Location | Owner Decision Required |
| :---: | --- | --- | --- |
| 1 | **`InternationalAdventures` Wikimedia photos without `<PhotoCredit>`** | `src/modules/design_team/home/HomepageSections.jsx:274` | Choose: (a) replace with Anthariksha-owned photography / gradient cards, or (b) restore CC BY attribution labels. *(Also clarify if you had 2 additional screenshots not attached to the 20:40/20:42 prompts.)* |
| 2 | **`D-M7` Safety/Copy Audit** | `src/data/trekCatalog.js:87,89,94,300,598` | Confirm edits to 4 swim phrases + Kodachadri `"dangerously awesome"`. |
| 3 | **`D-M21` KP Overnight Copy** | `src/data/trekCatalog.js:138,143-144` | Confirm official Kumara Parvatha overnight/tent guidance. |
| 4 | **`D-M27` Netravati Difficulty** | `src/lib/cms.js:53` vs `trekCatalog.js:153` | Reconcile `Easy-Moderate` vs `Difficult`. |
| 5 | **`D-M8` Manali Price** | Catalogue `₹18,999` vs hosted DB | Confirm authoritative published Manali tariff. |
| 6 | **`D-M16` Gokarna NY27 Sunset** | `/new-year-gokarna-2027` | Auto-expires `2026-12-30T23:59:59+05:30` IST; retire route after 2 Jan 2027. |
| 7 | **`aranyavihaara.karnataka.gov.in` Notice** | `TrekItineraryPage.jsx:421` | Confirm official Skandagiri Forest Dept reopening status before ever touching `06_SKANDAGIRI_ROLLBACK.sql`. |
| 8 | **Legal / Compliance Placeholders** | `src/config/complianceConfig.js:25-39` | Supply verified grievance officer / compliance email & postal fields. |
| 9 | **`EH-19` Bandaje District Link** | `ka-dakshina-kannada` vs `ettina-bhuja` | Confirm authoritative district mapping. |
| 10 | **`EH-04` / `EH-06` / `EH-03` / `EH-18`** | 10 state itinerary titles `61–68` chars; 160 Wikimedia OGs; single-segment soft-404; `http://www` redirect | Optional post-Staging SEO & domain polish. |

---

## 3. Separate Production Gate (`NOT APPROVED` Until ALL Checked)
1. Live Staging QA (`uygidabjpzbcmmgwnrku`) passes completely.
2. Razorpay sandbox/live credentials & webhook verified (if online payment is enabled at launch).
3. External uptime monitoring enabled + hosted Supabase backup/PITR & logical backup verified.
4. Separate explicit written owner approval per file in [docs/production-execution-package/](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/production-execution-package/README_PRODUCTION_EXECUTION.md) on shared Production DB **`nyeuhreixmpajemmhhwb`**.
