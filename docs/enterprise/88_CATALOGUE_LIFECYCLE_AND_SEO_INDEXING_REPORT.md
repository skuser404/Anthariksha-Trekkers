# 88 — Catalogue lifecycle, booking guard and SEO indexing

Date: 2026-12-15 · Scope: master brief "Backend, catalogue, admin and enterprise SEO implementation" · Builds on reports 84–87.

Status in one line: everything below is **done locally and tested, but not committed, not deployed, and no SQL has been run** on staging or production.

> **Partly superseded by report 89 (same day).** After the owner's corrections, step 54 no longer touches Kudremukh, Netravati or Gokarna (they stay Booking open), verification 53 has 13 checks, and the AP / Rajahmundry itineraries turned out to be already Coming Soon on production. See `89_CONSOLIDATED_RECONCILIATION_REPORT.md` §11 for the list of corrections.

---

## 1. Summary

| Area | Result |
|---|---|
| Trip status (7 states) | New server-side lifecycle: Draft, Under review, Published, Booking open, Coming soon, Temporarily unavailable, Archived. "Published" no longer means "bookable". SQL steps 52/53/52R. |
| Booking enforcement | A database trigger now refuses booking enquiries for any trip that is not Booking open, however the request is sent. This closes a real gap: before, a draft trip could still receive an enquiry through the step 43 function (reproduced in the simulation, test GAP-01). |
| Admin | New **Trip Status** screen in the Control Room (catalogue editors only, MFA step-up, reason recorded, audited). |
| Catalogue | Step 54 sets the brief's Coming Soon trips, publishes Kudremukh and Netravati without opening booking, adds a Merthi Gudda Coming Soon record and fills empty district fields. Every changed row is saved first; 54R restores it. No prices changed. |
| SEO | Unknown URLs now return a real 404 instead of 200. The duplicate `vercel.app` host, the trailing-slash variants and `/refund-policy` now redirect permanently (308) on the server. Customer pages are no longer blocked in robots.txt; they get a `noindex` header instead, so Google can see it and drop them. Hidden and Coming Soon trips are left out of the sitemap. |
| Tests | All 20 local suites pass, including 5 PostgreSQL simulations (details in §12). Nothing was tested against the real staging or production database or on Vercel. |
| Owner input | 15 decisions are needed (§16). The pricing master sheet and itinerary documents named in the brief were **not found** anywhere in the workspace, so no price, date, inclusion or day-wise schedule was written. |

---

## 2. Repository audit

- Branch `main`; last deployed commit `5387d89`. The working tree holds a large amount of uncommitted work from earlier reports (82–87) and from the frontend workstream (Gemini). None of it was reset, discarded or reformatted.
- Files from the frontend workstream that this work had to touch were edited **additively only** (see §18): `src/admin/Dashboard.jsx` (one menu item and one view) and `src/config/seoRoutes.js` (one new export and comments; the uncommitted additions there — alternate origins, `/homestays`, `/new-year-gokarna-2027`, `/booking-policy`, the campaign redirect — are kept as they were).
- The simulation harness lives in the private, git-excluded security folder; it is not part of the public repository.

---

## 3. Brief requirements: existing vs missing

| Requirement | Before | Now | Notes |
|---|---|---|---|
| 7-state trip lifecycle | Partly: `publication_status` (draft/published/archived) + `availability_status` + `is_open` + `bookable`, no single state, no "Under review" | **Done (local)** | `trek_lifecycle()` derives one state from the existing columns; no new columns. |
| Backend enforces availability independently of the browser | Partly: step 50's price quote checks publication; step 43's enquiry function did not | **Done (local)** | Trigger on `booking_enquiries`; also covers state-guide itineraries (booking switch + pricing status). |
| Admin lifecycle control | Missing | **Done (local)** | Trip Status screen. |
| Coming Soon set (Bandaje, Merthi Gudda, Kurinjal, Gangadikal, Kumara Parvatha, Manali, Belum Caves) | Missing | **Done for trips (local, step 54)** | Belum Caves is a state-guide destination/itinerary, not a trip; see §8. "Other unavailable trips" not set — the list is an owner decision. |
| Kudremukh, Netravati "ready for publication, booking only after verification" | Both bookable | **Done (local, step 54)** | Published, not bookable. Opening booking is one action in Trip Status once prices are confirmed. |
| Gokarna NY 2027 (₹7,000 → ₹5,499 with ATNEWYEAR2027; boat ride as admin extra) | Done in step 50 (report 87) | Unchanged | Price still needs confirmation against the pricing sheet. |
| Region / district classification | `district` column exists (step 43), mostly empty | **Partly** | Step 54 fills verified districts only where empty. The brief's region grouping is geographically inaccurate; see §7. |
| AP / Rajahmundry itineraries as Coming Soon | Live on production as published | **Not changed** | Production data; needs owner approval (§16). No day-wise schedules invented. |
| SEO Management module | Missing | **Pending** | Design in §17. |
| Sitemap and indexability management | Build-time sitemap only | **Partly** | Sitemap now respects hidden/Coming Soon trips; an admin view is pending. |
| Regional management UI | States list exists (step 50) | **Pending** | District editing UI not built. |
| Soft 404s, duplicate host, canonicals, robots | Issues found live | **Done (local)** | §10. Needs a Preview deployment check. |
| Structured data | BreadcrumbList (client side) + organisation block in `index.html` | Unchanged | Trip-level structured data waits for approved prices (§17). |
| FAQ, legal content | Pages exist with 20 explicit "pending" markers | Reviewed, not changed | Checklist in §9. |

---

## 4. Database state and divergence (read-only check)

Checked with anonymous, read-only requests only.

| Object | Staging | Production |
|---|---|---|
| Treks | 28, all published / available / open / bookable | 28 published |
| Step 43 columns (`availability_status`, `bookable`, `state`, `district`) | Present | **Missing** |
| Steps 23–31 (`itineraries`, `itinerary_days`, state destinations) | **Missing** | Present: 29 published itineraries (TN, KL, MH, AP) |
| Step 45 (review visibility) | Missing | Missing |
| Step 50 (states, campaigns, hidden-trip list) | Missing | Missing |
| Steps 52–54 | Missing | Missing |

**The two databases have diverged.** Staging has step 43 but not 23–31; production has 23–31 but not 43. Steps 50 and 52 require step 43, so they cannot run on production as it is. Production needs its own reviewed plan; nothing in this report should be pasted into production.

---

## 5. Database migrations (new, not run)

| Step | Type | Changes |
|---|---|---|
| **52** | Migration | Allows `under_review` in `publication_status`. Adds `trek_lifecycle(treks)`, `admin_set_trek_lifecycle(trip, state, reason)` and the `booking_enquiries` guard trigger. Changes no rows. Re-runnable. Stops with zero changes if step 50 or the admin helpers are missing. |
| **53** | Read-only | 12 PASS/FAIL checks (functions, grants, definer + search path, trigger enabled, constraint, every trip has a state, no Booking open trip without a price, no Coming Soon trip with an active "available" price tier, hidden list matches, at least 28 trips) and a count per state. |
| 52R | Rollback | Removes the trigger and functions and restores the old status list. Refuses while any trip is Under review. Deletes nothing. |
| **54** | Data update | Saves each row it will change in `catalogue_change_snapshots` (closed to the website and to signed-in users), then applies the catalogue changes in §7. No price changes; no deletes. |
| 54R | Rollback | Restores each changed row from its first snapshot; the Merthi Gudda record created by 54 is set to Draft (hidden), not deleted. |

How the admin function changes a trip (always after: catalogue-editor role → MFA step-up → input check → row lock):

| New state | publication | active flag | availability | open | bookable | price tiers |
|---|---|---|---|---|---|---|
| Draft / Under review | draft / under_review | yes* | unchanged | unchanged | unchanged | unchanged |
| Published | published | yes | available | yes | **no** | unchanged |
| Booking open | published | yes | available | yes | yes | set to available only if the tier has a price; otherwise a warning |
| Coming soon | published | yes | coming_soon | no | no | coming_soon |
| Temporarily unavailable | published | yes | closed | no | no | closed |
| Archived | archived | no | unchanged | no | no | closed |

\* The active flag stays on so the trip is not lost, but the public site only shows **published** and active trips, so Draft and Under review are not visible to visitors.

Published and Booking open both require a price above zero.

### SQL execution instructions (staging only)

Order: 45 → 46 → (47 → 48, optional) → 50 → 51 → **52 → 53 → 54 → 53**. Full table in `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`.

1. Open the Supabase SQL editor and confirm the address bar shows the **staging** project. Stop if it shows production.
2. Run one file per editor tab. Read the result before the next file.
3. 53 must show PASS on every row, both after 52 and again after 54.
4. Run 54 only after the owner has answered OI-02, OI-05, OI-06, OI-07 and OI-12 (§16), because it changes which trips can take bookings.

---

## 6. Admin: Trip Status screen

- Menu: Control Room → **Trip Status** (needs the `treks` permission to open).
- Shows every trip with its derived status, filter chips with counts, and search.
- **Change** is shown only to users who can edit the catalogue. Every change asks for the status and an optional reason (up to 300 characters), then requests MFA step-up, then calls the server. The server repeats every check; the screen is only a convenience.
- Server warnings (for example "no priced tier") are shown after the change.
- If step 52 has not been run, the screen says so instead of failing.

Not tested yet with a real signed-in administrator; this is in the staging acceptance list (§13).

---

## 7. Catalogue report

### Changes made by step 54 (staging only, after approval)

| Trip id | Name | New status | District (only if empty) |
|---|---|---|---|
| bandaje | Bandaje Falls | Coming soon | Dakshina Kannada |
| bandaje-ballalarayana-durga | Bandaje + Ballalarayana Durga | Coming soon | — |
| kurinjal | Kurinjal ("Kirenjal" in the brief) | Coming soon | Chikkamagaluru |
| gangadikal | Gangadikal | Coming soon | Chikkamagaluru |
| gadaikallu | Gadaikallu | Coming soon | — |
| kumara-parvatha | Kumara Parvatha | Coming soon | Dakshina Kannada |
| manali | Manali | Coming soon | Kullu |
| merthi-gudda | Merthi Gudda (new record, no price) | Coming soon | Chikkamagaluru |
| kudremukh | Kudremukh | Published (not bookable) | Chikkamagaluru |
| netravati | Netravati | Published (not bookable) | Chikkamagaluru |
| gokarna, gokarna-beachside-new-year-2027 | Gokarna | Unchanged (still Booking open) | Uttara Kannada |

All 28 existing trips are kept. Coming Soon trips stay visible, show no booking button, and are left out of the sitemap.

### Geography check (OWNER INPUT REQUIRED)

The brief groups Gokarna, Netravati, Bandaje, Merthigutta, Kirenjal and Gangadikal under Dakshina Kannada, and Kudremukh under Chikmagalur. Public trekking sources disagree:

| Place | Verified district | Brief says |
|---|---|---|
| Gokarna | Uttara Kannada | Dakshina Kannada ✗ |
| Merthi Gudda | Chikkamagaluru (near Kalasa) | Dakshina Kannada ✗ |
| Gangadikal | Chikkamagaluru (Kudremukh National Park) | Dakshina Kannada ✗ |
| Kurinjal | Chikkamagaluru (Kudremukh National Park; one source says South Kanara) | Dakshina Kannada ? |
| Netravati peak | Trail starts at Samse, Chikkamagaluru; the peak is on the Belthangady (Dakshina Kannada) border | Dakshina Kannada ? |
| Bandaje | Belthangady, Dakshina Kannada | Dakshina Kannada ✓ |
| Kudremukh | Chikkamagaluru | Chikmagalur ✓ |

Step 54 uses the verified districts. If the brief's grouping is meant as a **marketing region** (for example "Western Ghats near Mangaluru") rather than an administrative district, it should be a separate label, not the district field.

---

## 8. Pricing and itinerary reconciliation

The pricing master sheet and itinerary documents were **not found** in the workspace. Nothing below was changed; these are the figures the databases hold today.

| Trip | Database price seen | Issue |
|---|---|---|
| Kudremukh | Staging ₹2,000 · Production ₹4,499 | **Conflict** — must be settled before Booking open |
| Coorg | Staging ₹7,997 · Production ₹6,999 | **Conflict** |
| Netravati | ₹4,499 | Confirm before Booking open |
| Gokarna NY 2027 | ₹7,000; ATNEWYEAR2027 → ₹5,499 per person | Confirm against the sheet |
| Gokarna (regular) | ₹4,899 | — |
| Bandaje | ₹4,100 | Coming soon; price kept, not offered |
| Gangadikal | ₹3,999 | Coming soon |
| Kurinjal | ₹3,899 | Coming soon |
| Kumara Parvatha | ₹4,999 | Coming soon |
| Manali | ₹18,999 | Coming soon |
| Merthi Gudda | none | New record, no price until approved |

Itineraries (Andhra Pradesh: Srisailam, Ahobilam, Belum Caves, Gandikota, Lepakshi; Rajahmundry: Papikondalu, Maredumilli, Coringa, Konaseema):

- Production already **publishes** state-guide itineraries covering these areas, including `ap-itn-godavari-papikondalu-konaseema` and `ap-itn-rayalaseema-canyons-srisailam-lepakshi`, and the Belum Caves destination. Staging has no itineraries table.
- Marking them Coming Soon is a production data change and needs owner approval. The step 52 guard already refuses bookings for any itinerary whose pricing status is Coming soon or Temporarily unavailable, or whose booking switch is off.
- No day-wise schedule was written.

Source and approval record: every price change from now on should be made through the admin screens, which write to the audit log (who, when, before, after). The pricing sheet version that approves each price should be named in the change reason.

---

## 9. Legal review checklist

The legal pages already mark every unconfirmed clause; none of them states an invented number. Before publication, the owner and a lawyer need to settle:

- [ ] **Cancellation charges** for all five notice tiers (`src/config/cancellationPolicy.js`, currently empty and shown as "[CONFIGURABLE FEE]"), late-arrival wait, refund processing time and transfer cutoff; then set `approved: true`.
- [ ] Payment method and advance/full-payment rule and deadline.
- [ ] Credit validity period; whether date changes are free and until when.
- [ ] Full refund vs deduction of documented non-recoverable third-party costs when the company cancels; whether extra compensation is payable.
- [ ] Liability cap (whether any monetary cap is appropriate).
- [ ] Insurance (none is promised now).
- [ ] Forest permit handling and the personal details collected for it.
- [ ] Minimum age and accompaniment rules per trek.
- [ ] Standard inclusions, exclusions and whether taxes are included.
- [ ] Partners and the details shared with them; hosting region for the privacy notice.
- [ ] Grievance officer name and contact.
- [ ] Remaining "[PENDING LEGAL REVIEW]" notes in the privacy and terms pages (3 general + 2 specific).

These pages are **live now** with the markers visible. That is honest but looks unfinished; settling the list above is the fastest way to remove them.

---

## 10. SEO indexing report

Search Console reports 14 "Crawled — currently not indexed", 6 "Duplicate — Google chose different canonical" and 1 "Indexed, though blocked by robots.txt". The URL lists were not available, so causes were found by checking the live site (14–15 December 2026):

| Finding (live) | Likely Search Console effect | Fix (local) |
|---|---|---|
| Any unknown URL (e.g. `/this-page-does-not-exist-xyz`, `/treks/not-a-real-trek`) returned **200** with the app | Soft 404s; "crawled, not indexed" | Only real routes are rewritten to the app; everything else gets `404.html` with a real **404** status. |
| `anthariksha-trekkers.vercel.app` served the full site with 200 and no noindex | Duplicate host; "Google chose different canonical" | Permanent redirect to `https://antharikshatrekkers.com` (that exact host only; preview URLs are unaffected). |
| `/treks/kudremukh/` (trailing slash) returned 200 | Duplicate URL variant | `trailingSlash: false` → permanent redirect to the version without the slash. |
| `/refund-policy` returned 200 and redirected only in the browser | Duplicate of the cancellation policy | Server-side permanent redirect to `/cancellation-refund-policy`. |
| Customer pages (`/login`, `/register`, `/search`, …) disallowed in robots.txt | "Indexed, though blocked by robots.txt" — Google cannot see a noindex it is not allowed to fetch | Customer pages are crawlable again but send `X-Robots-Tag: noindex, nofollow`. Staff portals stay disallowed **and** noindex. |
| Sitemap listed every trip | Coming Soon / hidden trips listed for indexing | Sitemap leaves out trips the database marks hidden (step 50 list) and Coming Soon trips. |
| `www` → apex 308 | — | Already correct; unchanged. |

### Canonical and robots report

- Canonical, `og:url`, `hreflang="en-IN"` and the breadcrumb data are set per route in the browser (`src/app/SeoManager.jsx`, `src/lib/seo.js`). Public routes get a canonical on the production domain; anything else gets `noindex` and no canonical. `index.html` ships no canonical, so there is never a second, conflicting one.
- robots.txt now disallows only `/antariksha-control-panel`, `/control-room`, `/trek-lead`, `/lead-portal`, and keeps the absolute sitemap line.
- Sitemap: 250 URLs in both builds (20 pages, 25 trips, 44 explorer pages, 8 state guides, 124 state destinations, 29 itineraries). The live sitemap has 247; the 3 extra are pages added by the frontend workstream.

### Remaining SEO risk (not fixed)

- **The site renders in the browser.** Before JavaScript runs, every URL has the same title and description. Google does render JavaScript, but this is the most likely remaining cause of "crawled — currently not indexed" for thin or similar pages. The fix is build-time head pre-rendering (§17, PW-04).
- Production publishes the AP itineraries the brief wants as Coming Soon, so they remain in the production sitemap until that data changes.

### After deployment: what to do in Search Console

Do not request indexing for every URL. Instead:
1. Re-submit `https://antharikshatrekkers.com/sitemap.xml`.
2. Open each of the three issue groups and click **Validate fix**.
3. Use **URL Inspection → Request indexing** only for the home page, the experiences list and the 5–10 most important trip pages.
4. Export the three URL lists and share them; any URL still listed after validation gets a specific fix.

---

## 11. Security review of this change

| Check | Result |
|---|---|
| Can the browser bypass trip status? | No. The trigger runs inside the database on every insert into `booking_enquiries`, whichever function, role or direct request is used. Tested with the quoted path, the old enquiry function and a raw insert. |
| Can a customer or viewer change trip status? | No. Anonymous visitors cannot call the function (permission revoked). Signed-in users without catalogue-edit rights are refused (`42501`), and editors need a fresh MFA step-up. Tested. |
| Can the guard be called or switched off from the browser? | No. Execute is revoked from all browser roles; it is `SECURITY DEFINER` with a fixed `search_path`. |
| Prices or discounts from the browser? | Not accepted. The admin function takes only the trip id, state and reason. Prices still come from step 50's server quote. |
| Secrets | None in any new file (automated check 4.5). No environment values printed in this report. |
| Audit | Every status change writes the old and new state, the requested state and the reason to the audit log. |
| Input | State is checked against a fixed list; the reason is limited to 300 characters with no `<` or `>`; there is no dynamic SQL built from user input. |

Accepted or open items:
- An enquiry with a trip id that is neither a trip nor an itinerary is still accepted as a custom enquiry (step 43 behaviour, by design).
- The trigger also refuses enquiries that staff add by hand for a trip that is not Booking open (OI-13).
- Enquiry rate limiting exists only after step 47.
- **Production enforcement is unchanged** until a production plan runs (§4). This report does not claim production is protected.

---

## 12. Testing report

All runs are local. Nothing ran against the real staging or production database, and nothing ran on Vercel.

| Suite | Result |
|---|---|
| `test_catalogue_coupons_campaigns` (with PostgreSQL simulation) | **44 / 44** |
| · simulation: step 50 | 100 / 100 |
| · simulation: step 50, step 47 applied after | 101 / 101 |
| · simulation: rollback 50R | 10 / 10 |
| · simulation: steps 52/53/54/54R/52R | 53 / 53 |
| · simulation: same, step 47 applied first | 54 / 54 |
| `test_seo_sitemap` | 15 / 15 |
| `test_site` | 24 / 24 (one test updated, see below) |
| `test_iam` | 55 / 55 |
| `test_p0_remediation` | 33 / 33 |
| `test_theme_scheduler` | 27 passed, 1 skipped (needs its own simulation setting) |
| `test_destination_explorer` | 22 / 22 |
| `test_customer_auth` | 19 / 19 |
| `test_festival_scenes` | 16 / 16 |
| `test_review_moderation` | 14 passed, 1 skipped (database simulation not configured for this run) |
| `test_booking_consent_hardening` | 13 passed, 1 skipped (database simulation not configured for this run) |
| `test_mobile_and_ui_redesign` | 10 / 10 |
| `test_admin_catalogue_and_pricing` | 9 / 9 |
| `test_trending_gokarna_campaign` | 8 / 8 |
| `test_seasonal_experience_engine` | 8 / 8 |
| `test_security` | 7 / 7 |
| `test_booking_ticketing` | 6 / 6 |
| `test_sqli_and_rls` | 6 / 6 |
| `test_email_and_leads` | 4 / 4 |
| `test_operations_extension` | 4 / 4 |
| Build, staging mode | OK; `404.html` produced (identical to `index.html`); sitemap 250 URLs |
| Build, production mode | OK; same |

**Test changed, and why.** `test_site` asserted the exact old catch-all rewrite, so it failed once the catch-all was removed on purpose. It now checks the same intent more strictly: real routes still reach the app; `/assets/…` files and unknown pages do not. It was not loosened.

The simulation also reproduced the original gap before step 52 (GAP-01: an enquiry for a draft trip succeeded), so the guard is shown to fix a real problem, not a hypothetical one.

Not tested: the Vercel routing on a real deployment, the Trip Status screen with a real signed-in administrator, and a live page render audit.

---

## 13. Staging acceptance checklist

- [ ] Run 45 → 46 → (47 → 48) → 50 → 51 → 52 → 53 on staging; every check says PASS.
- [ ] After owner answers (§16): run 54, then 53 again — all PASS; the state counts match §7.
- [ ] Deploy the frontend to a **Vercel Preview** (not production). Check:
  - [ ] `/this-page-does-not-exist` → status **404**, page shows "not found".
  - [ ] `/experiences/kudremukh`, `/kerala/itineraries`, `/control-room` → 200 and load normally, also on page refresh.
  - [ ] `/refund-policy` → 308 to `/cancellation-refund-policy`.
  - [ ] `/about/` → 308 to `/about`.
  - [ ] `/login` response has `X-Robots-Tag: noindex, nofollow`; `/experiences/kudremukh` has no such header.
  - [ ] `/sitemap.xml` and `/robots.txt` load.
- [ ] Control Room (administrator, staging): open Trip Status; change a test trip Draft → Under review → Published → Booking open → Coming soon; MFA step-up is requested; the audit log shows each change.
- [ ] Signed in as a customer: a Coming Soon trip shows no booking button, and sending an enquiry for it is refused.
- [ ] Gokarna NY 2027 still accepts an enquiry, and the server quote applies ATNEWYEAR2027.
- [ ] Rollback rehearsal: 54R, then 53 still passes; optionally 52R then 52 again.

## 14. Production deployment checklist (owner approval needed at each step)

1. Approve the commit of the files in §18 (by name; no bulk add).
2. Approve the production plan for the database divergence (§4). Until then, deploy **only** the SEO and routing changes; they do not depend on any SQL. The Trip Status screen shows "step 52 not installed" on production without breaking anything else.
3. Before the `vercel.app` redirect goes live, confirm in Supabase Auth that no sign-in redirect URL uses the `vercel.app` host (sign-in currently uses the main domain).
4. Push → Vercel builds → repeat the Preview checks in §13 on the production domain.
5. Search Console steps in §10.

## 15. Rollback

| What | How |
|---|---|
| Frontend / SEO / redirects | Vercel → Deployments → previous deployment → **Instant rollback**; then revert the commit in git. |
| Step 54 | Run `54R`. Restores every changed row exactly; nothing is deleted. |
| Step 52 | Move any Under review trip to Draft or Published, then run `52R`. |
| Step 50 | `50R` (report 87). |

Order if everything must be undone: 54R → 52R → 50R.

---

## 16. Owner input required

| # | Decision | Blocks |
|---|---|---|
| OI-01 | Share the pricing master sheet and the itinerary documents (not found in the workspace). | All price confirmations; itinerary content |
| OI-02 | Kudremukh price: ₹2,000 (staging) or ₹4,499 (production)? | Opening Kudremukh for booking |
| OI-03 | Coorg price: ₹7,997 (staging) or ₹6,999 (production)? | Price consistency |
| OI-04 | Confirm Gokarna NY 2027: ₹7,000, ₹5,499 with ATNEWYEAR2027, boat ride as optional extra. | Campaign accuracy |
| OI-05 | Which "other unavailable trips" should be Coming Soon? (Step 54 sets only the named ones.) | Step 54 scope |
| OI-06 | Region grouping: use the verified districts (§7), or add a separate marketing-region label? | Step 54 districts |
| OI-07 | Are "Gangadikal" and "Gadaikallu" different trips? Is "Kirenjal" the existing "Kurinjal" trip? | Step 54 targets |
| OI-08 | Mark the published AP / Rajahmundry itineraries on production as Coming Soon? (Production data change.) | Brief §itineraries |
| OI-09 | Export the three Search Console URL lists (14 / 6 / 1). | Targeted SEO fixes |
| OI-10 | Approve the permanent redirect from the `vercel.app` address to the main domain. | Deploying the SEO fix |
| OI-11 | Settle the legal checklist (§9), starting with the cancellation charges. | Removing placeholders |
| OI-12 | Confirm that after step 54 Kudremukh and Netravati accept **no booking enquiries** until set to Booking open. | Step 54 |
| OI-13 | Should staff be able to add an enquiry by hand for a trip that is not Booking open? (Currently refused.) | Guard behaviour |
| OI-14 | Approve preparing a production reconciliation plan (production lacks step 43; staging lacks 23–31). | Any production SQL |
| OI-15 | Approve commits and pushes, including the still-open sign-in fix from reports 85–86. | Deployment |

## 17. Pending-work register

| # | Item | Status | Depends on |
|---|---|---|---|
| PW-01 | SEO Management module: per-page title, description and index switch stored in a new table (RLS, editors only, audited) and read by the sitemap build. | Not started | OI-14 for production |
| PW-02 | Sitemap and indexability view: every URL with its state (indexable / noindex / hidden / Coming Soon) from the same rules the build uses. | Not started | — |
| PW-03 | District / regional management in the admin (the column exists). | Not started | OI-06 |
| PW-04 | Build-time head pre-rendering: write route-specific title, description and canonical into static HTML for public routes. | Not started | Recommended next SEO step |
| PW-05 | Trip structured data (TouristTrip / Offer) — only after prices are approved, so structured prices always match visible prices. | Not started | OI-01–04 |
| PW-06 | Show "Coming Soon" on state-guide itineraries whose pricing status is coming soon. | Not started | OI-08 |
| PW-07 | AP / Rajahmundry itinerary records as Coming Soon (no schedules until documents arrive). | Not started | OI-01, OI-08 |
| PW-08 | FAQ content (table exists, no public rows). | Not started | Owner-approved answers |
| PW-09 | Preview-deployment verification of the 404 and redirect behaviour. | Not started | OI-15 |
| PW-10 | Live render audit after deployment. | Not started | Deployment |
| PW-11 | Production reconciliation plan. | Not started | OI-14 |
| PW-12 | Staging run of steps 45–54. | Not started | Owner runs SQL |

---

## 18. Changed files

New:
- `ANTHARIKSHA_STAGING_SQL/52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql`
- `ANTHARIKSHA_STAGING_SQL/53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/52R_TRIP_LIFECYCLE_AND_BOOKING_GUARD_ROLLBACK.sql`
- `ANTHARIKSHA_STAGING_SQL/54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql`
- `ANTHARIKSHA_STAGING_SQL/54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql`
- `src/lib/tripLifecycle.js`
- `src/admin/modules/TripStatusView.jsx`
- `docs/enterprise/88_CATALOGUE_LIFECYCLE_AND_SEO_INDEXING_REPORT.md` (this file)

Modified:
- `vercel.json` — explicit route rewrites, `trailingSlash: false`, three permanent redirects, noindex headers for customer pages; all existing security headers kept.
- `public/robots.txt` — staff portals only.
- `scripts/sitemap.mjs`, `scripts/sitemapPlugin.mjs` — hidden / Coming Soon trips excluded; `404.html` written at build time.
- `src/config/seoRoutes.js` — new `ROBOTS_DISALLOW_PREFIXES` export and comments (frontend workstream file; additive).
- `src/admin/Dashboard.jsx` — Trip Status menu item and view (frontend workstream file; additive).
- `scripts/test_seo_sitemap.mjs`, `scripts/test_catalogue_coupons_campaigns.mjs`, `scripts/test_site.mjs` — tests.
- `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` — steps 52–54.

Uncommitted work from earlier reports (82–87) and from the frontend workstream is not part of this change and should be committed separately.

## 19. Handoff notes for the frontend workstream

- **New pages need a `vercel.json` rewrite.** The catch-all rewrite is gone (it caused the soft 404s). A new route in `src/app/AppRouter.jsx` that is not added to the `rewrites` list will return 404 on a direct visit or refresh. `node scripts/test_seo_sitemap.mjs` fails if a router path is missing from the rewrites, so run it after adding a page.
- Do not re-add `/((?!assets/).*)` or any other catch-all rewrite.
- Trip visibility and bookability come from the database. Use `deriveTripLifecycle()` in `src/lib/tripLifecycle.js` rather than reading `bookable` or `is_open` directly, so the site and the server agree.
- Customer-only pages should stay out of robots.txt; add them to the noindex header list in `vercel.json` instead.
