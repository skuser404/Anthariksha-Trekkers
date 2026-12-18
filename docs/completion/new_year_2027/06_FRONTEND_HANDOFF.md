# Frontend hand-off: New Year 2027, certificates and batches

The frontend for this brief was written mostly by Gemini, in parallel. I changed Gemini's files only where they conflicted with the brief's rules: server-side pricing, no invented details, and scarcity only from real inventory. Every change is listed below, so Gemini can keep working on the same files.

## Changes made to Gemini's files

| File | Change | Reason |
|---|---|---|
| `src/modules/design_team/home/NewYear2027CampaignSection.jsx` | The section renders only when the live server feed contains the campaign and its trips. | Before this, it showed static prices, an invented date and unverified places on the Home and Offers pages, even with the campaign switched off. |
| same | Prices, seats left, open/closed status, option label and inclusions come from the step 90 packages in the feed. The static ₹ fallbacks (`cfg.originalPriceInr`, `cfg.campaignPriceInr`, `exp.price`, `exp.offerPrice`) were removed. | "Never hardcode discount amounts in frontend code"; the server decides the price. |
| same | Removed the invented departure fallback `[{ date: '2026-12-30' }]` and `durationDays: 2`. Duration, difficulty and location now come only from the server (`srv.duration`, `srv.difficulty`, `srv.region`). | No invented dates, durations or places. |
| same | Removed the option texts "Bangalore campaign transport" and "Own travel to Kalasa/Mullodi base". The option's own inclusions (entered in Admin) are shown instead, or "Inclusions are listed once confirmed by Admin". | Pickup and base points are still unverified (review items). |
| same | Removed the public notice that named Hanging Bridge, Samse Tea Estate and Belur Temple. | Unverified places must not be published, even as "pending". |
| same | "N slot(s) configured" is now "N seat(s) left", using the selected option's real `seats_left`. Booking starts only when that option's status is `open`. The closed button reads Sold Out, Dates To Be Announced or Bookings Closed. | Scarcity only from real inventory. |
| `src/admin/modules/TicketBookingManagementView.jsx` | Issuing and revoking certificates first ask for the authenticator code (`requestStepUp`). | The server requires a step-up; without it every attempt failed. |
| same | The certificate dialog includes the new **Certificates per participant** panel. | One certificate per person, as the brief requires. |
| same | The missing-backend message now names step 92 and says not to run 84_NY27. | Avoids running the conflicting file. |
| `src/modules/design_team/pages/CertificateVerifyPage.jsx` | The public error message no longer tells visitors to apply "Step 84 SQL". | Visitors should not see internal instructions. |
| `src/modules/design_team/pages/MyBookingsPage.jsx` | Shows every issued certificate of a completed booking, one PDF button per participant, instead of only the first. | Certificates are per participant. |
| `src/admin/modules/CampaignManagerView.jsx` | Mounts **Transport options and prices** below the Trips panel, and corrects the save toast. | Admin can manage prices, seats and dates without code changes. |

## Kyatanamakki New Year static correction (2026-12-16, owner approved)

| File | Change |
|---|---|
| `src/data/seasonalCampaignCatalog.js`, `SEASONAL_EXPERIENCES` → `kyatanamakki-new-year-2027` | **Kept, as supplied by the owner:** about 14 km, hidden waterfalls, 1 stream and 1 waterfall, Western Ghats panoramic scenery, New Year party vibes, campfire, food and homestay based on the Kudremukh package.<br>**Now "To be confirmed":** duration, difficulty, altitude, departure schedule, route, reporting and return times, pickup, homestay and meals details, trek leader, permits, entry fees and safety. The distance reads "Approx. 14 km (to be confirmed)".<br>**Removed:**<br>• "2 Days / 1 Night", "Moderate", "1,400 m"<br>• "Day 0" night departure and overnight journey<br>• "perennial", "meadows", "ridgelines"<br>• the "reusable lunchbox required" rule<br>• the three unverified stops from all visible text<br>**Flags:** `availabilityStatus: 'unavailable'`, `isOpen: false`, `bookable: false`, `featured: false`, and the badge "New Year 2027 · Details to be confirmed".<br>**Location:** reused from the regular Kyatanamakki trip.<br>**Internal checklist:** `reviewPendingItems` keeps the items to verify. |
| same, `NEW_YEAR_2027_CAMPAIGN` → Kyatanamakki fallback | Removed `location`, `duration`, `difficulty` and `highlights`. |
| `src/components/FeaturedTreks.jsx` (trip page) | The "Pending Admin / Field Verification" box listed the checklist, naming the unverified stops, to visitors. It now shows a neutral "Details being confirmed" note. |

**How the public site now handles the entry**
- **Catalogue, search, cards, trip page:** shown as **Bookings Closed**, with no price.
- **Offers:** not on the Offers page or the "On offer" filter, because closed trips have no offer price.
- **Featured lists and sitemap:** not in featured lists, and not in the sitemap (which lists only core trips).
- **Booking buttons:** every booking button that reads this catalogue checks `bookingAllowed`, and the New Year section is hidden until the campaign is live on the server.
- **After step 94:** the database row is a draft, which hides the static entry entirely.
- **After the owner publishes:** the database values (`bookable`, `isOpen`, availability, content) take over. Empty database fields fall back to the corrected static text.

## F4 and F5 (2026-12-16, owner approved)

| File | Change |
|---|---|
| `src/data/seasonalCampaignCatalog.js` | **Kudremukh New Year entry:** `availabilityStatus: 'unavailable'`, `isOpen: false`, `bookable: false`, `featured: false`. The price (6499), offer price (3549), itinerary and every other field are unchanged (hash-checked).<br>**Kyatanamakki New Year entry:** `hideExploreNearby: true`. |
| `src/components/FeaturedTreks.jsx` | `<NearbyExplore>` is rendered unless `trek.hideExploreNearby === true`. |
| `src/lib/treks.js` | No behaviour change. The row-to-override mapping, the "row hides the built-in copy" rule and the merge rule were moved out of `useLiveTreks` into exported pure functions (`trekOverrideFromRow`, `isTrekRowHidden`, `mergeTrekWithOverride`), so tests can run the real merge. The field lines were moved unchanged. |

**The server stays authoritative.** The merge always takes `bookable`, `isOpen`, `price` and `offerPrice` from a published database row, and any non-empty `availability_status`. So a static flag can only make a trip *more* restricted, never less.
- A draft or switched-off row hides the static copy completely.
- Booking a campaign trip still goes through the server price and package checks (steps 90 and 94).

## Still open for Gemini (not changed)

1. **Static catalogue: done (owner approved).** In `src/data/seasonalCampaignCatalog.js`, I corrected only the Kyatanamakki New Year entry and its `NEW_YEAR_2027_CAMPAIGN` fallback (see the next section). The other entries are byte-for-byte unchanged, checked with a hash before and after. Gemini's test `test_ny27_variants_certificates_batches.mjs` still passes unchanged.
2. **Trips panel in `CampaignManagerView.jsx`.** It still shows the step 84 fields (Without Transport Original / Offer, Slots, Booking Open), which do not save with step 90. Recommendation: remove them so prices are entered in one place.
3. **`canMutate` used as a value.** `TicketBookingManagementView.jsx` uses `if (!canMutate)` and `{canMutate && …}` in many places. `canMutate` is a function, so these checks are always true. The server still enforces permissions, but read-only staff see buttons that fail. Use `canMutate()`.
4. **Admin certificate archive table.** It shows only one certificate per booking (`certificates.find(c => c.booking_id === b.id)`). The per-participant panel shows them all; the archive table could too.
5. **Attendance screen.** Step 72's `admin_record_attendance` has no screen yet. Until it does, the certificate limit is the booking's party size.
6. **Comments.** `src/lib/bookingService.js:232` and `src/lib/pricing.js:145` still mention "Step 84" in comments only. Harmless; they could be renamed to step 90.

## How the frontend talks to the backend

**Booking modal (Gemini).**
- Preview: `preview_booking_pricing_variant(p_trek_id, p_party_size, p_coupon_code, p_category, p_variant, p_departure_date)`.
- Submit: `customer_submit_booking_enquiry_variant(…, p_package_variant)`.
- The server ignores any price, trek name or transport text sent by the browser.

**Campaign feed:** `get_live_campaigns(boolean)`. For each trip that has options it returns:
- `has_packages` and `packages[]`, each with `package_key`, `label`, `list_price_paise`, `offer_price_paise`, `coupon_price_paise`, `seats_left`, `status` (`open`, `closed`, `no_departure` or `sold_out`) and `inclusions`;
- `available_slots`, which is null when there is no limit.

**Admin.**
- Options: `admin_get_campaign_packages(p_campaign_slug)` and `admin_save_campaign_package(p jsonb)`.
- Review items: `admin_add_campaign_review_item(…)` and `admin_resolve_campaign_review_item(…)`.
- Departures: `admin_save_departure_settings(p_departure_id, p)` (step 72).

**Certificates.**
- Admin: `admin_list_certificate_candidates(p_booking_id)`, `admin_issue_trek_certificate(p_booking_id, p_batch_code, p_participant_name, p_traveller_id)` and `admin_revoke_trek_certificate(p_certificate_id, p_reason)`.
- Public: `verify_trek_certificate(p_certificate_ref)`.
- Customer: reads `trek_certificates` (row-level security limits it to their own).

**Gallery.** `admin_create_trek_batch(p_trek_id, p_batch_code, p_start_date, p_end_date)`, and `list_visible_group_pictures(p_trek_id, p_limit, p_offset)` with `batch_code`, `batch_label` and `is_featured`.
