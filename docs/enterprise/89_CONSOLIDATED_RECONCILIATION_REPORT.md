# 89 — Consolidated reconciliation: owner corrections, step 54, staging validation and both workstreams

Date: 2026-12-15 · Follows report 88 and the owner's corrections of the same day.
Audience: the owner, and the frontend workstream (Gemini) for §8–§9.

Status: nothing committed, nothing pushed, no production SQL. No SQL was run on staging by this workstream; staging was only **read** (anonymous, read-only requests).

---

## 1. Summary

| Owner correction | Result |
|---|---|
| Gokarna, Kudremukh and Netravati are the main priority products and must keep their booking. | **Done.** Step 54 no longer touches them at all. It freezes the complete rows (trip and price tiers) of Gokarna, Gokarna NY 2027, Kudremukh and Netravati and aborts with zero changes if anything differs at the end. Verification 53 has a new check V-13: all four must be Booking open. Step 52 now also refuses to install if any published trip that takes bookings today would lose them. |
| Coming Soon: Bandaje Falls, Merthigutta, Kirenjal/Kurinjal, Gangadikal, Kumara Parvatha, Manali, Belum Caves — no duplicates. | **Done.** Existing records are used. Only Merthi Gudda gets a new record (none exists anywhere). Belum Caves is already shown as Coming Soon by the Andhra Pradesh state guide, so nothing is created. Step 54 stops if a place matches two catalogue records. |
| Verify the three name pairs; keep districts accurate; marketing regions separate. | **Done** (§3). Gangadikal ≠ Gadaikallu; Kirenjal = Kurinjal; Merthigutta = Merthi Gudda. |
| Do not change prices; investigate Kudremukh and Coorg. | **Investigated** (§4). No price is changed anywhere. The owner-approved pricing sheet is still needed. |
| Step 54R must restore exactly; run all simulations and staging verification. | **Done.** 54R now restores every changed row exactly, including timestamps. Proven by a full-row comparison in three simulations, one of them a replica of staging's **live** trip rows (§6). |
| Coordinate with Gemini; do not rebuild the same screens. | Reconciliation in §7; backend contract and coordination rules in §8–§9. Admin screens are left to the frontend workstream. |
| No commit to main, no push, no production SQL. | Respected. |

**Important findings while reconciling** (details in §7):
1. **Staging changed while this work was running.** Steps 45, 50 and 52 are now installed on staging (seen 2026-12-15 ≈ 01:08 IST). Step 54 has not been run. On staging, all four priority experiences are Booking open today.
2. **The frontend workstream is building a large research import** (steps 55–57). Its trip, itinerary, FAQ and price data comes from a competitor website. It also creates hidden draft **duplicates** of existing trips, including Kudremukh, Netravati and Gokarna. This needs an owner decision before those files are run (§7.3).
3. **Report 88 contained an error:** the Andhra Pradesh and Rajahmundry itineraries on production are **already Coming Soon with booking off** (all 29 state-guide itineraries are). No production change is needed for them.

---

## 2. What changed in this round

| File | Change |
|---|---|
| `ANTHARIKSHA_STAGING_SQL/54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` | Rewritten. Never touches the four priority experiences and proves it by comparing their full rows. Resolves each Coming Soon place to an existing record and stops on duplicates. Ignores research-import drafts (reports them instead). Creates Merthi Gudda only if no record exists under any spelling. Fills districts only for the Coming Soon trips. Changes no prices. |
| `ANTHARIKSHA_STAGING_SQL/54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql` | Rewritten. Restores status, visibility, booking switches, district and `updated_at` from the first snapshot, and the availability and `updated_at` of price tiers. Removes the Merthi Gudda record **only** if it is exactly as step 54 created it and nothing refers to it; otherwise it hides it as a draft and prints why. |
| `ANTHARIKSHA_STAGING_SQL/52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql` | Adds a no-regression check: aborts if a published, bookable trip would lose booking. Prints the state of the priority experiences. Re-running on staging is safe. |
| `ANTHARIKSHA_STAGING_SQL/53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` | New check V-13 (priority experiences Booking open). 13 checks in total. |
| `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` | Steps 52–54 section updated (staging status, run order, new behaviour). |
| `scripts/test_catalogue_coupons_campaigns.mjs` | New check 6.1b (priority never touched, no duplicates, guarded rollback delete). 6.3 now expects 13 checks. 6.6 leaves the menu to the frontend workstream. 5.1 can also run the staging-replica simulation. |
| `src/admin/Dashboard.jsx` | **No net change by this workstream in this round.** I removed the Trip Status menu item to hand the screen over; the frontend workstream then saved its own version of the file, which keeps the item and adds its own. That version is left as it is (§7.2). |

The test rule "no DELETE in rollbacks" was narrowed to allow exactly one guarded `DELETE` in 54R, because an exact rollback has to remove the one row step 54 itself created. Every other script still has no DELETE.

---

## 3. Names and geography

| Question | Answer | Evidence |
|---|---|---|
| Are Gangadikal and Gadaikallu the same? | **No.** Gangadikal is a peak in Kudremukh National Park (Chikkamagaluru). Gadaikallu is the local name of **Jamalabad Fort** near Belthangady (Dakshina Kannada). | Public sources on Jamalabad / Gadaikallu (Wikipedia, Karnataka Tourism, Deccan Herald); the existing `gadaikallu` record already says "Gadaikallu (Jamalabad Fort)". |
| Are Kirenjal and Kurinjal the same? | **Yes.** "Kirenjal" returns only Kurinjal results; Kurinjal Peak is in Kudremukh National Park, Chikkamagaluru. The existing record is `kurinjal`. | Indiahikes, Fastest Known Time, several operator listings. |
| Are Merthigutta and Merthi Gudda the same? | **Yes**, very likely. Merthi Gudda is also written Meruthi Gudda / Merthi Peak; it is near Kalasa, Chikkamagaluru. No source uses a separate peak called "Merthigutta". No record exists in the code or either database. | Trek operator pages and trek blogs for Merthi / Meruthi Gudda near Kalasa. |
| Belum Caves | An Andhra Pradesh **state-guide destination** (Nandyal district), not a trek. Production: destination `ap-dst-belum-caves` is published; its itinerary is already `coming_soon` with booking off, and the pages show "Online Booking Coming Soon". | Read-only check of production; state-guide page code. |

Districts used by step 54 (administrative, only filled where empty): Bandaje → Dakshina Kannada; Kurinjal, Gangadikal, Merthi Gudda → Chikkamagaluru; Kumara Parvatha → Dakshina Kannada (trailhead at Kukke Subramanya; the summit is on the Kodagu border); Manali → Kullu. Priority experiences are not touched, so their empty district fields stay empty until an administrator fills them (Gokarna → Uttara Kannada; Kudremukh, Netravati → Chikkamagaluru).

**Marketing regions** (for example "Coastal Karnataka", "Kudremukh range") should be a separate field. The frontend workstream's step 55 adds a `catalogue_regions` table and `treks.region_id`. That is a good place for marketing regions, provided it stays separate from `district` (§8.4).

---

## 4. Pricing investigation

| Trip | Staging | Production | Code fallback (`src/lib/pricingRules.js`) | Original seeds | Finding |
|---|---|---|---|---|---|
| Kudremukh | ₹2,000 | ₹4,499 | ₹4,499 | ₹4,499 | No file in the repository ever set ₹2,000. The staging value already existed on 2026-12-08 (it appears in the research inventory of that date). Most likely a manual staging edit made during testing. |
| Coorg | ₹7,997 | ₹6,999 | ₹6,999 | ₹6,999 | Same pattern: no file sets ₹7,997. |
| Gokarna NY 2027 | ₹7,000; ATNEWYEAR2027 → ₹5,499 per person | not present (step 50 not run there) | — | step 50 | Preserved exactly; proven again on the staging replica (₹5,499 quote). |

All staging trip rows share one "last changed" time (2026-11-27, when step 43 ran), so the database cannot say when the two prices were edited. The owner can check the audit log on staging, read-only:

```sql
select * from public.audit_log where entity_id in ('kudremukh', 'coorg');
```

**Recommendation:** treat ₹4,499 and ₹6,999 as the current published prices. Production, the code and every seed agree on them, and production is what customers see. Do not change either database until the owner-approved pricing sheet confirms the figure. The research folder used by the frontend workstream is **not** a pricing sheet: its prices come from a competitor website (§7.3).

---

## 5. Step 54: what it does now (staging only, needs owner approval)

1. Freezes the complete rows of the four priority experiences and their price tiers.
2. For each Coming Soon place, finds the existing **catalogue** record by id and by name variants. Research-import drafts are never matched; they are only reported. If a place matches two catalogue records, it stops with zero changes and names both.
3. Saves each row it will change in `catalogue_change_snapshots` (closed to visitors and customers).
4. Sets Bandaje, Kurinjal, Gangadikal, Kumara Parvatha and Manali to Coming Soon: visible, no booking, price kept but not offered.
5. Creates "Merthi Gudda Trek" (Coming Soon, no price, no itinerary) only if no record exists under any spelling.
6. Fills the district for those trips only, and only where it is empty.
7. Checks the four priority rows are byte-identical and stops if not; checks the Coming Soon states; checks at least 28 trips remain.

Already Coming Soon from step 50 and not touched here: Gadaikallu, Bandaje + Ballalarayana Durga.

---

## 6. Verification

### Simulations (PostgreSQL in memory, the real migration chain)

| Run | Result | What it proves |
|---|---|---|
| Steps 50/51 | 100 / 100 | unchanged |
| Steps 50/51 with step 47 after | 101 / 101 | unchanged |
| Rollback 50R | 10 / 10 | unchanged |
| Steps 52/53/54/54R/52R | **58 / 58** | Priority rows and tiers unchanged; Kudremukh, Netravati and Gokarna enquiries accepted; Gokarna NY + ATNEWYEAR2027 = ₹5,499; Bandaje and Merthi Gudda refused; no price changed; one Merthi record even after re-runs; duplicate catalogue record → stop with zero changes; research-draft duplicate → ignored and untouched; 54R restores **every** trip and price-tier row exactly; a created trip that is in use is kept hidden, not deleted. |
| Same, step 47 applied first | **59 / 59** | as above, with the booking hardening of step 47 |
| **Staging replica** (staging's 31 live trip rows, all 56 columns, read on 2026-12-15) | **13 / 13** | Step 52 installs without taking booking from any trip; 53 passes 13/13; step 54 changes exactly six trips (five Coming Soon + Merthi Gudda) and nothing else; the priority experiences are byte-identical and Booking open; 54R restores all 31 rows exactly; 53 passes again. |

### Staging, read-only (what could be checked without running SQL)

- Installed: steps 45, 50 and 52 (and the state-guide tables). Not installed: step 54.
- Trip states on staging now: 29 Booking open, including all four priority experiences; 2 Coming Soon (Gadaikallu, Bandaje + Ballalarayana Durga).
- Kudremukh ₹2,000 and Coorg ₹7,997 on staging (unchanged by anything here).

### Other checks

All 20 local test suites pass on the **combined** working tree, including the frontend workstream's in-progress changes. Both builds succeed, each producing `404.html` and a 250-URL sitemap.

### Still needed on staging (owner, SQL editor)

1. Run **53** now: expect 13 × PASS. Step 52 is already installed; if V-13 fails, stop and send the result.
2. After approving §10 items OI-B1–B3: run **54**, then **53** again (13 × PASS).
3. Signed-in checks: a customer can send an enquiry for Kudremukh, Netravati and Gokarna, and sees Coming Soon (no booking) on Bandaje, Kurinjal, Gangadikal, Kumara Parvatha, Manali and Merthi Gudda.

---

## 7. Reconciliation of both workstreams

### 7.1 Who owns what

| Area | Owner |
|---|---|
| SQL migrations, RLS, server functions, booking guard, pricing rules on the server, security, SEO / routing / sitemap | Backend workstream (Claude) |
| Admin panel screens, catalogue / booking / ticketing / operations interfaces, public pages and design | Frontend workstream (Gemini) |
| Shared files (both touch them) | `src/admin/Dashboard.jsx`, `src/config/seoRoutes.js`, `src/components/BookingModal.jsx`, `src/lib/treks.js`, `src/lib/catalog.js`, `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`, test scripts |

### 7.2 Overlaps and conflicts found

| # | Finding | Risk | Resolution / proposal |
|---|---|---|---|
| C-1 | `Dashboard.jsx` was edited by both workstreams within minutes. The frontend workstream's save at 01:18 re-added the Trip Status menu item I had just removed, and added its own "Research Bulk Import". | Lost edits | Left as the frontend workstream saved it. Whether Trip Status stays in the menu is their call (§8.1). No further edits to `Dashboard.jsx` from this workstream without agreement. |
| C-2 | Admin screens built by this workstream in reports 87–88 (Coupons, Campaigns, Homestays, States, Trip Extras, Trip Status) overlap with the frontend workstream's remit. | Duplicate screens | From now on this workstream delivers **server functions + a small client helper** only; the screens are the frontend workstream's. The existing screens stay in place (they work and are tested) until the frontend workstream decides to keep, restyle or replace them. |
| C-3 | **Research import (steps 55–57, in progress):** 204 draft trips plus itineraries, FAQs and "reference" prices, generated from a research dataset (outside the repository) whose itinerary (≈1,600 rows), FAQ (≈2,100 rows) and pricing rows all cite a competitor website as their source. In the trip rows checked, the competitor's cancellation and refund wording is copied verbatim. On the positive side, every imported trip is a hidden draft (Coming Soon, not bookable, no selling price). | Copyright; invented operational content; legal (cancellation text is not Anthariksha policy) | Do **not** run 55–57 until the owner decides (OI-C1). If kept: store only facts and structure, write original text, never copy cancellation/refund wording, and keep everything draft until reviewed. |
| C-4 | The research import creates **duplicate drafts of existing trips**: Kudremukh, Netravati, Gokarna, Gokarna New Year, Bandaje, Kurinjal, Gangadikal, Kumara Parvatha and Coorg (ids such as `kudremukh-trek-chikmagalur-with-free-jeep-ride`, `…-book-get-upto-50-off`). | Violates "no duplicates"; a later publish would create second Kudremukh/Netravati/Gokarna products | Exclude every place that already has a catalogue record (match on the place, not on the exact id) and drop competitor marketing words from ids. Step 54 already ignores these drafts, so the two do not interfere. |
| C-5 | Step 55 adds `treks.verification_status` with the default `needs_verification`, which labels **every existing trip**, including the priority experiences, as unverified. | A screen or filter that hides "needs verification" would hide the main products | Set the existing catalogue trips to a verified value in the same step, or default to `verified` for rows that are not research imports. |
| C-6 | The research inventory states that production has 0 trips and runs on the static catalogue. Production has 28 published trips (checked read-only). | Decisions based on a wrong baseline | Re-check production before relying on that inventory. |
| C-7 | Step 55's header contains the staging project reference; the repository is public. Earlier guide text has the same pattern. | Low (not a secret) | Prefer `<staging-ref>` in new files. |
| C-8 | Step numbering: 52–54 (backend), 55–57 (frontend) are adjacent and independent. | Low | Reserve numbers before writing (§9). |

---

## 8. Backend contract for the frontend workstream

### 8.1 Trip lifecycle (steps 52 / 53 — installed on staging)

| Item | Contract |
|---|---|
| States | `draft`, `under_review`, `published` (listed, not bookable), `booking_open`, `coming_soon`, `temporarily_unavailable`, `archived`; plus `hidden` (inactive but not archived). |
| Read a trip's state | PostgREST computed column: `GET /rest/v1/treks?select=id,name,trek_lifecycle`. Visitors see published trips only. In the browser: `deriveTripLifecycle(row)` in `src/lib/tripLifecycle.js` (same rules). |
| Change a trip's state | RPC `admin_set_trek_lifecycle(p_trek_id text, p_state text, p_reason text)` → `{ ok, trek_id, before, after, warnings[] }`. Call `requestStepUp('catalogue_management')` first. Helper: `setTripLifecycle(id, state, reason)`. |
| Errors | `42501` not allowed (no catalogue-edit right); a message containing "step-up" means the MFA step-up is needed; `22023` invalid state or reason, or no price for Published / Booking open; `P0002` unknown trip. `describeLifecycleError(err)` turns these into plain sentences. |
| Booking guard | Any insert into `booking_enquiries` for a trip that is not `booking_open` fails with `22023` "This trip is not open for booking (status: …)". For itineraries: "This itinerary is not open for booking." An enquiry with no trip id still works. Show the message as-is; do not retry. |
| Do not | Write `publication_status`, `is_open`, `bookable` or `availability_status` directly to change a trip's status from a screen. Use the RPC, so the change is checked, audited and the price tiers stay in step. |
| Reference screen | `src/admin/modules/TripStatusView.jsx` is a working, tested example. Keep it, restyle it, or fold the control into Trek Management; if it is removed, keep `src/lib/tripLifecycle.js`. |

### 8.2 Step 50 functions (installed on staging)

`get_hidden_trek_ids()` (ids of trips that are not public, used to hide static cards), `catalogue_states`, `get_live_campaigns()`, coupon RPCs, the price preview and the quoted enquiry. See report 87 §8.

### 8.3 Snapshots

`catalogue_change_snapshots` is internal (no browser access). Do not build screens on it.

### 8.4 Schema changes (proposal for step 55)

- Keep `district` = administrative district (verified); put marketing groupings in `catalogue_regions` / `region_id`.
- Research rows: `source_kind = 'research_import'` and `research_package_id` set. Step 54 and future backend steps rely on this to tell research drafts from the real catalogue. Please keep both.
- A research draft must never become `booking_open` until a selling price and departures are approved; `admin_set_trek_lifecycle` already refuses Booking open without a price.

## 9. Coordination rules proposed for both workstreams

1. **Shared files:** announce the change (file and purpose) in the handoff section of your report before editing. Make additive edits only. Re-read the file immediately before saving.
2. **SQL step numbers:** reserve them in `00_README_EXECUTION_GUIDE.md` before writing. Backend proposes 58–64 next; frontend continues from its own reserved block.
3. **Schema:** any new column or table on `treks`, `trek_pricing` or the booking tables goes through the backend workstream (RLS, grants, triggers, rollback, simulation).
4. **Screens:** the frontend workstream. The backend provides RPCs, contracts and tests.
5. **Commits:** separate commits per workstream, by file name; nothing to `main` without the owner's approval.

---

## 10. Owner decisions needed

| # | Decision | Blocks |
|---|---|---|
| OI-B1 | Approve running the revised step 54 on staging (priority experiences untouched; the six Coming Soon changes in §5). | Step 54 |
| OI-B2 | Confirm Merthi Gudda should get a new record (none exists today) named "Merthi Gudda Trek". | Step 54 |
| OI-B3 | Confirm district for Kumara Parvatha: Dakshina Kannada (trailhead) or Kodagu (summit side). | Step 54 |
| OI-B4 | Pricing sheet: confirm Kudremukh (₹4,499?) and Coorg (₹6,999?), and Gokarna NY ₹7,000 / ₹5,499. Then the staging values can be corrected through the admin price editor (audited). | Price consistency |
| OI-C1 | Research import (steps 55–57): approve, revise or stop. Recommended: stop until competitor-sourced text and copied cancellation wording are removed and duplicates of existing trips are excluded (§7.2 C-3, C-4). | Gemini's steps 55–57 |
| OI-C2 | Should the main catalogue be marked "verified" when step 55 adds verification status? (§7.2 C-5) | Step 55 |
| OI-C3 | Adopt the coordination rules in §9. | Both workstreams |
| Still open from report 88 | Search Console URL exports; the `vercel.app` redirect; the legal checklist; the production plan for the database divergence; approval to commit (no push to `main`). | — |

---

## 11. Corrections to report 88

- §7 table: Kudremukh and Netravati are **not** changed by step 54 (they stay Booking open). Gadaikallu and Bandaje + Ballalarayana Durga are not changed by step 54 (already Coming Soon from step 50).
- §8 and OI-08: the AP and Rajahmundry itineraries on production are already Coming Soon with booking off; no change is needed.
- §17 PW-06 / PW-07: the state-guide pages already show "Price Coming Soon · Online Booking Coming Soon". No work needed.
- §6 and §19: whether the Trip Status menu entry exists is the frontend workstream's decision.
- §12: test counts are superseded by §6 of this report.
