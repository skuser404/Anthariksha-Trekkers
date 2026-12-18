# 87 — Catalogue, States, Coupons, Campaigns, Homestays: Backend and Admin Delivery

Date: 2026-12-14 · Scope: master development brief, phases 1–10 (backend, admin panel, database, pricing, security).
Environment: **local code + staging SQL files only.** Nothing has been committed, pushed or deployed. No production SQL was run. No staging SQL was run either: I have no database access, so the owner runs the SQL in the staging SQL editor (section 6).

---

## 1. Summary

| Brief item | Status |
|---|---|
| Coupon bug: admin could not delete coupons | **Root cause found and fixed in SQL step 50 + new admin screen.** Simulated, not yet run on staging. |
| Coupons: create / edit / activate / expiry / limits / minimum / trips / % and fixed / duplicates / usage history | Done (server RPCs + new **Coupons** screen). |
| Gokarna Beachside New Year 2027, ₹7,000 → ₹5,499 with ATNEWYEAR2027 (server-validated) | Done in step 50. The banner shows server figures once step 50 is live. |
| New trending treks (Kudremukh, Kurinjal, Gadaikallu, Bandaje + Ballalarayana Durga, Valikunja, Netravati, Gokarna) | Five already existed. Three new records added. All seven sit in an admin-managed **Trending treks** campaign. |
| Draft / published / unavailable / coming-soon states | Supported. An unpublished trip now also hides its built-in frontend copy. |
| States managed in admin, "Currently Unavailable", no booking | Done (**States & Regions** screen, explorer cards, state enquiry form, booking blocked on the server). |
| Reusable seasonal campaign engine | Done (**Seasonal Campaigns** screen + public feed). |
| Reviews: approved reviews not public | Fixed earlier in steps 45/46 (report 82). **Still not run on staging.** |
| Homestays managed in admin | Admin screen done. The public data hook is ready; the public cards are handed to Gemini (section 8). |
| Admin navigation | Coupons, States & Regions, Seasonal Campaigns, Homestays and Trip Extras added. Reviews, Itinerary and Trek Management were already there. |
| Security review | Section 5. |
| Tests | 38/38 repository checks; 100/100 and 101/101 database simulation; 10/10 rollback simulation; all existing suites pass; both builds pass (section 4). |

**Definition of done:** not met yet. "Works against the real staging backend" needs the owner to run steps 50 → 51 on staging and then test the admin actions while signed in (section 6). Until then, the database behaviour is proven only in a PostgreSQL simulation.

---

## 2. What was wrong with coupons (root cause)

1. **The database refused the delete.** Step 09 gave signed-in users SELECT, plus INSERT and UPDATE on listed columns of `coupons`, and no DELETE privilege. A delete therefore failed with "permission denied". The old admin screen had no delete button at all.
2. **A used coupon cannot be deleted safely.** `coupon_redemptions.coupon_id` is `ON DELETE RESTRICT` (stage-3 schema). A coupon that was used is referenced by its redemptions, so a hard delete would fail.
3. **The coupon was never applied to an enquiry.** The booking form showed an "indicative quote", but it never sent the coupon. Enquiries stored no price, so coupons were not validated at submission, not counted and not recorded.
4. **The old screen wrote the table directly**, with no edit, expiry or applicable-trip controls, and no usage history.

**Fix (step 50):**
- `admin_delete_coupon(id, typed_code)` checks the role, then the authenticator step-up, then that the code was typed exactly.
  - A coupon that was never used is **deleted**.
  - A used coupon is **archived** instead: it stops working at once and its history is kept. The admin is told which of the two happened.
- Direct DELETE on the table stays blocked.
- `admin_save_coupon` validates every field on the server:
  - the code cannot be changed after creation, and a code that already exists is refused, including an archived one;
  - usage limits, minimum booking amount, start and expiry dates, maximum discount;
  - the applicable trips must exist;
  - fixed discounts can apply per booking or per person.
- `admin_set_coupon_active` will not activate an expired or archived coupon.
- `admin_coupon_usage` returns the usage history, and `admin_release_coupon_reservation` frees a reserved use.
- **Enquiries now carry a server quote.** `customer_submit_booking_enquiry_quoted` prices the trip and coupon on the server, under a row lock, and stores the quote on the enquiry. It records a "reserved" use and counts it against the limits.
  - The browser sends the coupon **code only**, never an amount.
  - Customers, and staff outside this function, cannot change a stored quote (trigger).
  - An invalid coupon stops the enquiry with the server's reason. The coupon is never silently dropped.

---

## 3. What was built

### 3.1 Database (staging step 50, `BEGIN..COMMIT`, re-runnable, additive)

| Area | Objects |
|---|---|
| States | `catalogue_states`: the 36 states and union territories, plus custom regions. Visibility: automatic, always shown, currently unavailable, or hidden. Each state has a description, hero image and unavailable message. Built-in states cannot be deleted or renamed. A custom region cannot be deleted while trips use it. |
| Pricing | `_booking_quote`, the single pricing routine used by the price preview, enquiries and campaigns. It checks, in order: trip published, open, available, state not unavailable. It then applies the campaign promotional price, then the coupon rules. `preview_booking_pricing` now uses it. |
| Coupons | New columns: `discount_per_person`, `archived_at/by`, `created_by`, `updated_by`. Redemptions can point to an enquiry, with statuses reserved, released, applied and voided. Admin RPCs as in section 2. |
| Enquiries | Quote columns, and a guard trigger so quotes cannot be tampered with. Enquiries for trips in an unavailable state are refused. |
| Campaigns | `seasonal_campaigns` (draft/published/archived, enabled, publish time, offer start/end, banner, coupon, highlights, phone, homepage flag) and `campaign_treks` (per-trip promotional price, highlights, featured, order). Public feed `get_live_campaigns()`. |
| Homestays | `homestays`: draft, published, unavailable or archived. Price and unit, amenities, gallery, contacts, nearby trips. Visitors see published and unavailable stays only. |
| Trip extras | `trek_add_ons`: an extra is either included in the package price, or optional with a price or "confirmed by our team". |
| Hidden trips | `get_hidden_trek_ids()`: ids only of trips an admin unpublished or switched off, so the website can hide its built-in copy of them. |
| Audit | Every admin change to the new tables is written to `audit_log`. Coupon actions are audited by their RPCs. |

**Seed records.** No price, date, meal count, stay standard or cancellation term was invented.

**Gokarna Beachside New Year 2027** (`gokarna-beachside-new-year-2027`, the address Gemini's pages use):
- Published and available, ₹7,000 per person, 2 Days / 1 Night.
- Highlights as supplied. Itinerary Day 0–2 as supplied.
- Inclusions: exactly Transport, Meals, Stay and Tour guide.
- "Departure date, meal plan and stay details are confirmed by our team when you enquire."

**Honnavara backwater boat ride:**
- Set up as an *optional extra, not included, charge confirmed by the team*.
- Configurable in **Trip Extras**: mark it included, or set a charge.

**Coupon ATNEWYEAR2027:**
- ₹1,501 off **per person**, Gokarna only, active, no start or expiry date (set these in admin).
- Server check: 1 person ₹7,000 → **₹5,499**; 3 people ₹21,000 → ₹16,497.

**Campaigns:**
- **Gokarna New Year 2027**: the poster as banner, the 8 campaign highlights, phone 9187876375, homepage.
- **Trending treks**: the 7 trips. The mountain treks carry **no** bonfire, DJ or party highlights.

**Gadaikallu and Bandaje Falls & Ballalarayana Durga Fort:**
- Published as **coming soon**: no price, not bookable.
- They use the images Gemini's pages already show for them.
- An admin adds the price, itinerary and dates, then sets them to available.

**Existing data.** The only change to existing rows: an empty `treks.state` is filled from the "… · State" suffix of `treks.region`, so state availability can work. The migration aborts unless all 28 existing treks are still there afterwards.

### 3.2 Admin panel (new screens in the existing style)

| Screen | Menu group | What it does |
|---|---|---|
| **Coupons** (`CouponManagerView`) | Business & Finance (also the Coupons tab in Finance) | Filters for active, scheduled, paused, expired, limit reached and archived, plus search. Create and edit with amounts in ₹, per-person option, dates, limits and applicable trips. Pause or activate. Delete with a typed-code dialog that says whether the coupon will be deleted or archived. Usage history with "release reserved use". Every action asks for step-up if needed, then reloads from the database. |
| **States & Regions** | Trek & Travel Catalog | Visibility per state (quick selector and editor), unavailable message, description, hero image upload. Shows the trips in each state. Add and delete custom regions. |
| **Seasonal Campaigns** | Trek & Travel Catalog | Create, edit and delete campaigns. Status, enabled, publish time, offer start and end, banner upload, coupon, highlights, phone, homepage. **Trips** dialog: add or remove trips, per-trip promotional price, highlights, featured, order. |
| **Homestays** | Trek & Travel Catalog | Full create, edit and delete. Status, location, map link, price and unit, availability, amenities, cover and gallery uploads, contacts, nearby trips. |
| **Trip Extras** | Trek & Travel Catalog | Optional extras per trip: included, or charged separately. |

**Who can use them:**
- Super admin and the Admin tier can manage coupons; so can the legacy finance and booking roles.
- Catalogue editors (`treks.edit` / `cms.edit`) can manage states, campaigns, homestays and extras.
- A viewer sees the screens without create buttons.
- The server enforces every rule regardless of what the screen shows.

### 3.3 Public website

**Changes in my own files:**
- **Booking enquiry** (`bookingService.js`) sends the applied coupon code to the quoted RPC. If step 50 is missing:
  - without a coupon, it falls back to the old RPC, as before;
  - with a coupon, it says coupons cannot be applied yet instead of dropping the coupon.
- **The enquiry PDF** uses the server's quoted total when there is one.
- **States:**
  - The explorer page and the homepage explorer cards apply the admin's state settings.
  - An unavailable state shows **"Currently Unavailable"** with no links and no "Plan a trip" button. A hidden state is not listed.
  - The state guide enquiry form is replaced by an unavailable notice.
  - Trips in an unavailable state are marked not bookable.
- **New public hooks:**
  - `useLiveCampaigns` / `useLiveCampaign`: server prices and the coupon, only while it is live;
  - `usePublicHomestays`;
  - `useTripExtras`.

**Minimal additions in Gemini's files** are listed in section 8.

---

## 4. Tests and evidence

| Test | Result | What it proves |
|---|---|---|
| `npm run test:catalogue` (new, `scripts/test_catalogue_coupons_campaigns.mjs`) | **38/38 PASS** (37 checks + the optional simulation run, 5.1) | SQL files are re-runnable, non-destructive and free of secrets. Coupon delete is RPC-only, and role + step-up are checked before input. The quote RPC takes no amount. Gokarna figures and the seeds contain no invented dates. RLS and grants. Rollback deletes nothing. Admin helpers send codes and form values only. Validation refuses HTML and unsafe links. Enquiry sends the coupon code only, with the before-step-50 fallback. State, explorer, campaign, homestay and extras helpers work. All five admin screens render, and a viewer has no create actions. Menu, role and public wiring are in place. |
| PostgreSQL simulation of step 50 (PGlite, full chain 01→43 + 45) | **100/100 PASS** | Every scenario above against a real Postgres engine: the coupon bug reproduced before step 50, delete and archive, price tampering by customers and staff, idempotent enquiry, all coupon limits, states blocking booking, campaign schedule, homestay RLS, audit rows, and verification 51 at 19/19. |
| Same, with step 47 run before or after 50 | **101/101 PASS** each | Steps 47 and 50 work in either order. |
| Rollback 50R simulation | **10/10 PASS** | Step 43's preview restored exactly. Nothing that existed before is lost. New tables closed to visitors with their data kept. 50 can be re-applied. |
| Existing suites | All pass (iam 55, security 7, site 24, destinations 22, reviews 14, hardening 13, seo 14, auth 19, festival 16, p0 33, email 4, admin catalogue 9, Gemini trending/Gokarna 8, mobile 10) | No regression. |
| `vite build --mode staging` and `--mode production` | Both pass (output written outside the repository) | — |
| Browser check, staging build served locally, **before** step 50 (headless Edge, read-only) | No script errors | Homepage Gokarna banner shows ₹7,000 / ₹5,499 / ₹1,501 from its fallback. Trending section and explorer render. Gadaikallu shows "coming soon" with no booking button. The new feeds return "not found" (404) and the site falls back silently. |

**One existing test was changed**, and only for wiring. In `scripts/test_destination_explorer.mjs`, two text matches checked the exact line `availableIndiaRegions(buildIndiaExplorer(...))`. That line now also applies the state settings, so the match was updated to the new line. The behavioural checks in the same test (Haryana and others hidden, Goa listed only once it has a trip) are unchanged and pass.

**Not tested against the real staging database:** everything in step 50. It has not been run there yet.

---

## 5. Security

| Area | What is in place | Evidence |
|---|---|---|
| Admin authorisation | Coupon RPCs check the coupon-manager roles, then the MFA step-up session bound to the current sign-in, **before** reading any input. New tables are writable only through policies that require the catalogue-editor check. | Simulation SEC/CPN/DEL/STA/CMP/HOM checks; test 1.5, 1.10 |
| Customers never get admin access | Customer and visitor writes to every new table refused; customers cannot set promotional prices or edit quotes. | CMP-09, HOM-06, ENQ tamper checks |
| Price and coupon manipulation | Prices computed only on the server (one routine); the enquiry RPC takes no amount; stored quotes cannot be changed; coupon limits counted under a row lock. | GOK/ENQ/CPN checks; test 1.6, 2.11 |
| Validation / XSS | CHECK constraints refuse `<` `>` in text and allow only `https://` or `/images/` image links; the forms repeat the checks; no raw HTML rendering in the new files. | STA-12, HOM-05, CMP-10; tests 2.6, 4.5 |
| SQL injection | No step-50 function builds SQL from input; inputs are typed parameters or JSON read into typed variables. The only dynamic SQL is a one-time setup loop that creates triggers on a fixed list of the five new table names. | Code review of step 50 |
| Audit | All admin changes to the new tables and all coupon actions write `audit_log`. | SEC/STA-13/HOM-07 |
| Visitor exposure | Visitors read states, published campaigns, visible extras and published/unavailable homestays only; the hidden-trip list returns ids only. | test 1.11, 1.12; CAT-08 |
| Rate limiting | The quoted enquiry function wraps the existing enquiry function, so its checks still apply (sign-in, trip status, duplicate-submission key, traveller list). The enquiry rate limit exists only after step 47 has been run. No new rate limiter was added; the new admin functions require a role and step-up. | Simulation with 47 before/after (101/101) |
| Backups | Not changed or verified in this work. | — |
| Staging / production | All SQL targets staging; production needs owner approval. No credentials, roles or production data were touched. | — |

---

## 6. What the owner needs to do (staging)

Run these in the **staging** SQL editor, in this order. Every verification check must say PASS.

1. `45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql`, then `46_…_VERIFICATION.sql`. This fixes approved reviews not appearing (brief phase 6).
2. Optional but recommended: `47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql`, then `48_…_VERIFICATION.sql`.
3. `50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql`, then `51_…_VERIFICATION.sql` (19 checks). Run 51 only after 50.

Then, in the staging admin panel, signed in with your authenticator:

- **Coupons:**
  - create a test coupon, then edit it, pause it and activate it;
  - delete it (type its code); it should say **deleted**;
  - delete ATNEWYEAR2027 only if you really want to. If it has been used, it is archived, not deleted.
- **Gokarna price:** on the staging site, open the Gokarna package, apply ATNEWYEAR2027 for 1 person, and check that it shows ₹5,499. Send a test enquiry, then see it under Coupons → ATNEWYEAR2027 → Usage.
- **States:** set a state (e.g. Kerala) to *Currently unavailable*. Refresh the explorer and the Kerala guide page. The card shows "Currently Unavailable" and the enquiry form is replaced. Set it back to *Automatic*.
- **Campaigns:** switch the Gokarna campaign off. The homepage banner should disappear after a refresh. Switch it on again.
- **Unpublish:** set a test trip to draft in Trek Management, then check it disappears from the public site after a refresh.
- **Homestays and Trip Extras:** create a draft homestay and publish it. Mark the Honnavara boat ride included, or give it a price.

After that, I can re-check what visitors see on staging with the public key only (feed, prices, states) and record the results.

---

## 7. Limitations and open decisions

- **Not yet on the real backend:** all step-50 behaviour is simulated only, until step 6 above is done.
- **Gokarna dates and terms:** no departure date, meal count, stay standard or cancellation terms are stored. Gemini's pages show "30 December night from Bangalore" as the departure reference; the brief did not supply that date. Please confirm it, or have it changed.
- **Coupon dates:** ATNEWYEAR2027 has no start or expiry date. Set them in Coupons if the offer should end.
- **Before step 50**, the browser logs 404s for the three new public lookups. The site works around them, and they stop once step 50 is run.
- **Production:**
  - The query in the SQL guide lists treks that are already unpublished in the database. Those disappear from the public site once the new frontend is live, because the site now respects the admin's unpublish. Run the query and review the list first.
  - Production SQL for steps 43 and 50 needs your explicit approval and a separate package.
- **State tourism planning requests** (TN/KL/MH/AP forms) are hidden in the browser for an unavailable state. The server does not yet refuse them, because they are planning requests, not bookings.
- **Booking form:** if the traveller count changes after a coupon is applied, the indicative discount shown is the one from when it was applied. The amount stored on submission is always recalculated by the server.

---

## 8. Handoff to Gemini (visual work; no design changes were made)

**Minimal, additive changes I made in Gemini's files**, all data wiring with no layout or style changes:

| File | Change |
|---|---|
| `src/admin/Dashboard.jsx` | Imports. Four menu items (Trip Extras, States & Regions, Seasonal Campaigns, Homestays). Five view entries. `coupons` now opens `CouponManagerView`. |
| `src/components/BookingModal.jsx` | One property: `couponCode` (the applied code) passed to `submitCustomerEnquiry`. |
| `src/lib/treks.js` | Calls `get_hidden_trek_ids()` and adds the ids to `hiddenIds`, so an admin's unpublish also hides the built-in copy of a trip. Silent if step 50 is missing. |
| `src/lib/catalog.js` | Wraps each experience in `applyStateAvailability(...)`: trips in an unavailable state are not bookable. |
| `GokarnaNewYearCampaignBanner.jsx` | Reads `useLiveCampaign('gokarna-beachside-new-year-2027')`: regular price, coupon code, "₹X/person (Save ₹Y)" and phone come from the server. The banner hides when the admin disables or ends the campaign. It falls back to the old static values before step 50. |
| `TrendingSeasonalTreks.jsx` | Uses the trips and order of the admin's `trending-treks` campaign. Falls back to `TRENDING_EXPERIENCE_CONFIG` before step 50. |

**Still static, for Gemini to connect:**
1. `GokarnaNewYearPage.jsx` and the Gokarna card in `TrendingSeasonalTreks.jsx` still show the coupon code and the ₹1,501 saving from `GOKARNA_NY27_CAMPAIGN`. Use `useLiveCampaign(...)` (`campaign.coupon`, `trip.coupon_price_paise`, `trip.coupon_savings_paise`).
2. **Homestays page:** render `usePublicHomestays()` (from `src/lib/homestays.js`). Use `homestayBookable(h)` to decide whether booking actions are shown. Unavailable stays should show their `availability_note` and no booking.
3. **Trip page:** list `useTripExtras(trek.id)` (from `src/lib/tripExtras.js`) with `describeTripExtra(a)`. Never add an extra's price to a total.
4. **Seasonal static records** in `src/data/seasonalCampaignCatalog.js` remain as fallback content. Database rows override them, and an admin unpublish now hides them. Please don't add prices, dates or meal counts there.
5. **`BookingModal`** ignores the `prefilledCoupon` value the Gokarna banner and page pass to `openBooking`. If you want it pre-filled, put it into the coupon input, not into `couponState.applied`, so the customer still presses Apply and the server validates it.
6. **State lists:** `src/lib/stateAvailability.js` (footer) keeps its own list of 12 states. To avoid two sources, read `useCatalogueStates()` (from `src/lib/catalogueStates.js`) for visibility and the unavailable message.
7. In `HomePage.jsx`, `gokarna_ny27` and `trending_seasonal` are section keys Gemini added. Their visibility is still controlled there; the campaign "featured on homepage" flag is available in the feed if you want to use it.

---

## 9. Files

**New:**
- SQL: `ANTHARIKSHA_STAGING_SQL/50_…_MIGRATION.sql`, `51_…_VERIFICATION.sql`, `50R_…_ROLLBACK.sql`
- Libraries: `src/lib/couponAdmin.js`, `catalogueAdmin.js`, `catalogueStates.js`, `campaigns.js`, `homestays.js`, `tripExtras.js`
- Admin: `src/admin/editors/AdminDialog.jsx`, and in `src/admin/modules/`: `CouponManagerView.jsx`, `StateManagerView.jsx`, `CampaignManagerView.jsx`, `HomestayManagerView.jsx`, `TrekExtrasView.jsx`
- Tests: `scripts/test_catalogue_coupons_campaigns.mjs`
- This report.

**Modified (my files):**
- `src/admin/modules/BusinessFinanceView.jsx`: the coupon tab now uses the new manager; the direct table writes are removed.
- `src/admin/iamPolicy.js` and `src/admin/adminSessionContext.jsx`: new screen permissions; coupons for the Admin tier and the booking role.
- `src/lib/bookingService.js`
- `src/modules/destination_discovery/data/explorerData.js`, `pages/DestinationExplorerPage.jsx`, `components/RegionCard.jsx`
- `src/modules/design_team/home/DestinationExplorerCards.jsx`
- `src/modules/state_tourism/components/StateEnquiryForm.jsx`
- `package.json`: adds `test:catalogue`.
- `scripts/test_destination_explorer.mjs`: two wiring matches (section 4).
- `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`: steps 50/51/50R.

**Modified (Gemini's files):** section 8.

**Production readiness:** not ready to release until:
1. steps 45, 50 and 51 pass on staging;
2. the owner's admin checks in section 6 pass;
3. the owner reviews the list of already-unpublished treks;
4. the owner approves the commit, the production SQL package and the deploy.
