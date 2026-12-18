# New Year 2027: test and build results

**Run:** 2026-12-16, locally, on the final code.

**What was not done:**
- No database was contacted.
- No SQL was sent to staging or production.
- No tests were changed to make them pass. The test files written in this work are `test_campaign_packages.mjs`, `test_kyatanamakki_ny27_static.mjs` and `test_ny27_static_availability.mjs`.
- Three checks in `test_kyatanamakki_ny27_static.mjs` (7, 7b and 11) were rewritten to expect the owner-approved F4 and F5 behaviour. They used to record the old behaviour; see section 2.

## 1. Database simulations (PGlite, PostgreSQL 17 in memory)

These apply the real staging SQL files, in order, to an empty database built from the repository's migrations, and then exercise them as visitor, customer and staff.

- **Location:** `docs/security/test_harness/catalogue50/`, run from the repository root (git-excluded).
- **Saved output:** `results/t_step90.out`, `results/t_step92.out` and `results/t_step94.out`.
- **Runner log lines:** lines that read "RUNNER LOG (expected refusal…)" are refusals the test expects. They are not failures.

| Simulation | Result | What it proves |
|---|---|---|
| `t_step90.mjs` | **74 / 74 passed** | **Pricing**<br>• Only the server sets the price; prices sent by the browser are ignored.<br>• The coupon unlocks the campaign price and is never subtracted a second time.<br>• Every coupon rule still applies: expiry, usage limits, per-customer limit, sign-in.<br>**Booking**<br>• Seat limits hold under row locks.<br>• Opening the offer does not use the coupon.<br>• The option is copied from the request to the booking.<br>**Admin**<br>• Changes need a step-up and are audited.<br>• Pending review items block opening.<br>**Safety and rollback**<br>• Gokarna's output is byte-identical.<br>• 90R restores the step 70 and step 50 texts exactly.<br>• Step 90 refuses when step 84 is present. |
| `t_step92.mjs` | **56 / 56 passed** | **Certificates**<br>• None for a booking that is not completed, or whose trek date is in the future.<br>• One per participant, and never more than attendance.<br>• Issuing again returns the same certificate.<br>• Re-issue is linked to the old one; revoke keeps the record.<br>• History is append-only.<br>• Public verification shows no e-mail, phone or booking ID.<br>**Batches and gallery**<br>• A batch code cannot move to another trek.<br>• Featuring a photo needs publish permission.<br>• The gallery keeps the step 17 rules.<br>**Rollback**<br>• 92R restores step 17 exactly. |
| `t_step94.mjs` | **46 / 46 passed** (run again after F4/F5: 46 / 46) | **Seed**<br>• Steps 47–82 apply first, including the 78/80/82 remediation, so the two SQL sets work together.<br>• The seed refuses without an approved Kudremukh itinerary.<br>• It copies the itinerary exactly and leaves normal trips and coupons unchanged.<br>• Nothing is visible or bookable afterwards.<br>**Configuration**<br>• Admin can price the options, resolve the review items, add a departure and publish.<br>**End to end**<br>• Preview: 2 × ₹3,549 = ₹7,098.<br>• Request, then staff confirmation; the booking keeps the option and is **not** marked paid.<br>• The coupon is used once.<br>• It is not valid on the normal Kudremukh trip.<br>• Completion, then two participant certificates, then verification.<br>• A batch photo stays private until it is approved, consented and published.<br>**Rollback**<br>• 94R deletes the seed before any booking exists, and only switches it off after a booking exists.<br>• Gokarna is ₹5,499 throughout. |

**Simulation fixtures.** In the simulation only, the without-transport prices (₹5,200 / ₹2,900), the Kudremukh fixture itinerary, the names and the batch codes are test values. None of them is in the SQL files or the app.

## 2. Repository test suites (`node scripts/test_*.mjs`)

**31 suites, 499 checks passed, 0 failed, 3 skipped.** The skips are existing, environment-dependent checks. Last run 2026-12-16, after the F4 and F5 changes.

| Suite | Result |
|---|---|
| test_admin_catalogue_and_pricing | 9 passed |
| test_backend_steps_58_64 | 10 passed |
| test_backend_steps_66_76 | 16 passed |
| test_booking_consent_hardening | 13 passed, 1 skipped |
| test_booking_ticketing | 6 passed |
| **test_campaign_packages (new)** | **19 passed** |
| test_catalogue_coupons_campaigns | 44 passed |
| test_consolidated_remediation | 16 passed |
| test_customer_auth | 19 passed |
| test_destination_explorer | 22 passed |
| test_email_and_leads | 4 passed |
| test_festival_scenes | 16 passed |
| test_iam | 55 passed |
| **test_kyatanamakki_ny27_static (new)** | **12 passed** |
| test_mobile_and_ui_redesign | 10 passed |
| **test_ny27_static_availability (new, F4/F5)** | **14 passed** |
| test_ny27_variants_certificates_batches (Gemini) | 9 passed |
| test_operations_extension | 4 passed |
| test_operations_whatsapp_campaign | 7 passed |
| test_p0_remediation | 33 passed |
| test_payment_gateway | 24 passed |
| test_review_moderation | 14 passed, 1 skipped |
| test_seasonal_experience_engine | 8 passed |
| test_security | 7 passed |
| test_security_mascot_seasonal_protection | 9 passed |
| test_seo_sitemap | 16 passed |
| test_site | 24 passed |
| test_sqli_and_rls | 6 passed |
| test_theme_scheduler | 27 passed, 1 skipped |
| test_trending_gokarna_campaign | 9 passed |
| test_whatsapp_messaging | 17 passed |

### What `test_campaign_packages.mjs` checks

- **Price rules:** whole rupees, campaign price below the original, a price before opening, a reachable coupon-only price.
- **Seat limits and labels.**
- **Booking calls:** no price is sent in the booking call.
- **Function names:** every RPC and argument name used by the frontend exists in SQL 90, 92 or 72.
- **SQL files:** all 10 are labelled "PREPARED FOR MANUAL REVIEW — NOT EXECUTED", use the staging ref and never the production ref.
- **Seed:** no price, departure, seat number or unverified stop.
- **Certificates:** issued per participant, with step-up before issue and revoke, and no "Step 84 SQL" instruction anywhere.
- **Customer view:** the customer sees every participant's certificate.
- **Departure settings:** they use the real step 72 function.
- **New Year section:**
  - hidden until live;
  - no static price, duration or location fallback;
  - no invented date;
  - no unverified place names;
  - seats from real inventory;
  - booking only when the selected option is open.

## 3. Build

Both builds were run after F4 and F5, with the sitemap offline.

| Build | Result |
|---|---|
| **Staging:** `SITEMAP_OFFLINE=1 npx vite build --mode staging` (same as `npm run build:staging`) | **Exit 0**, built in 1 min 17 s. The sitemap has 250 URLs, all from the static catalogue.<br>The bundle points only at the staging project: 6 staging URL references, 0 production URLs. |
| **Default:** `SITEMAP_OFFLINE=1 node scripts/build.mjs` | **Exit 0**, 250 sitemap URLs. This was a production-mode build; see the note below. |

**Two notes on the builds.**
- **`npm run build` is always a production build on a local machine.** It ignores `--mode` and chooses the mode from Vercel's environment. For a staging build, use `npm run build:staging`.
- **The production project ID appears twice in the staging bundle, as plain text.** Both are descriptive notes that were already in the last commit (`src/config/complianceConfig.js` and `src/services/platform/contracts.js`). They are not a connection address; the bundle contains no production URL.

`dist/` now holds the staging build. Vercel builds its own copy, so this only matters if `dist/` is ever uploaded by hand.

**Why offline.** In production mode the build's sitemap step normally reads the public trip list from the production database using the public key (read-only). The earlier builds during this work did this, before I noticed and switched it off. They only read the public trip list, which any visitor can see, and wrote nothing. The final builds used the offline switch, so they made no connection.

### What `test_kyatanamakki_ny27_static.mjs` checks

- **The entry itself:** unavailable, not open, not bookable, not featured. Duration, difficulty and altitude read "To be confirmed", as do the schedule, route, stay, meals and safety.
- **Owner facts only:** only the owner-supplied facts appear in visible text. None of the invented details remain, and the three unverified stops appear only on the internal checklist.
- **Run through the real public code** (browser-only clients stubbed):
  - catalogue, search and offers show the trip as closed, with no price, no offer and booking not allowed;
  - the listing card shows "Bookings Closed" with no price;
  - the trip page has no Book button, no price and no stop names in the trip content, and shows the "Details being confirmed" note.
- **Sitemap:** the page is not listed.
- **Booking buttons:** every one that reads this catalogue is gated.
- **New Year fallback:** it holds no Kyatanamakki duration, location, difficulty or highlights.
- **Left alone:** the regular Kyatanamakki trip, the Kudremukh approved itinerary and prices, and Gokarna are unchanged.
- **Updated for F4 and F5 (owner approved):**
  - Check 7 now requires the whole Kyatanamakki New Year page to have no "Explore Nearby" block and none of the unverified place names.
  - Check 7b now checks the trip's `hideExploreNearby` flag, and that the shared Explore Nearby default is unchanged for other trips.
  - Check 11 now expects the Kudremukh New Year entry to be not bookable, with ₹6,499 and ₹3,549 unchanged.

### What `test_ny27_static_availability.mjs` checks (F4 and F5)

It runs the real catalogue, pricing, database-merge, listing card, trip page and New Year section code, with browser-only clients stubbed.

- **Kudremukh New Year, before the server publishes it:**
  - unavailable, not open, not bookable, not featured;
  - itinerary byte-for-byte equal to the approved text;
  - ₹6,499 and ₹3,549 kept, including in the campaign settings;
  - catalogue shows it closed with no price or offer;
  - the card says "Bookings Closed" and shows no price, and the trip page has no Book button and no price;
  - the New Year section shows nothing without a live server feed, or when the feed says the campaign is off.
- **The server decides:**
  - a draft or switched-off database row hides the static copy;
  - a database row that says closed, not open or not bookable wins over a permissive static entry.
- **After the server publishes it:**
  - a published, enabled row makes the trip available and bookable through the existing flow, with the approved itinerary;
  - the campaign card shows ₹3,549 and ₹6,499 and the real seat count only when the server says the option is open, and shows "Bookings Closed" or "Dates To Be Announced" otherwise.
- **Kyatanamakki New Year page:**
  - no "Explore Nearby" block, no stored nearby place names and none of their images;
  - still hidden after a published database row is merged in.
- **Other trips keep Explore Nearby:** the regular Kyatanamakki, the regular Kudremukh and the Kudremukh New Year trip, and no other campaign entry has the flag.
- **Unchanged files:** `src/data/trekCatalog.js` and `src/lib/explorePlaces.js` match the last commit; the static Gokarna New Year entry stays available, bookable and featured, with its trip price of ₹7,000.

## 4. Secret scan

`node scripts/scan_secrets.mjs`: **exit 0**, no blocking findings, after both builds (1,135 files scanned). The only finding is the known INFO note about the public (publishable) key.

## 5. Not tested

- **Staging and production:** nothing was run against either; that is your manual step.
- **Browser and visual QA:** the campaign cards, admin panels and certificate PDF were not checked in a browser. The source and build compile, and the logic is covered by the checks above.
- **Payments and WhatsApp:** Razorpay is deferred and the WhatsApp API is off.
