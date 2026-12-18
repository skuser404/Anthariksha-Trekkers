# What I need from you before the New Year 2027 campaign can go live

Nothing below is guessed in the code or the SQL. Until you answer:
- prices, dates and seats are empty;
- unverified places are kept off the trip pages;
- the campaign stays switched off.

Answers marked **(admin)** can be entered by you in Admin after the staging SQL has run; nobody needs to edit code. The others need a reply.

## A. Prices and coupon

| # | Question | Where it goes |
|---|---|---|
| A1 | **Which option do the supplied prices belong to?** I have assumed:<br>• Kudremukh ₹6,499 → ₹3,549 is **with transport**.<br>• Kyatanamakki ₹5,999 → ₹3,499 is **with transport**.<br>Please confirm. | (admin) Transport options and prices |
| A2 | **Without-transport prices** (original and campaign) for both treks. None were supplied, so none were entered. | (admin) |
| A3 | Should ATNEWYEAR2027 be **required** to get the campaign price, as it is for Gokarna? Or should the campaign price be shown to everyone? Each option has a "Campaign price needs the coupon" switch. It is **on** by default. | (admin) |
| A4 | ATNEWYEAR2027 needs three decisions:<br>• **Expiry date**<br>• **Total usage limit**<br>• **Per-customer limit**<br>Step 50 created the coupon with none of these, unless one was added later in Admin. Any limit you set is shared by Gokarna and both new treks, because it is one coupon. | (admin) Coupons |
| A4b | The coupon's title and description say **"Gokarna New Year 2027 offer"**, and customers see the title when they apply it on Kudremukh or Kyatanamakki. Should it become, for example, "New Year 2027 offer"? I did not change it, because the coupon row is yours to edit. | (admin) Coupons |
| A5 | Seat limit per option, if any. If you leave it empty, only the departure seats limit bookings. | (admin) |

## B. Dates and campaign window

| # | Question |
|---|---|
| B1 | Departure date(s) and seats for each trek. These are created as departures in Admin. The public card shows "dates to be announced" until one exists. |
| B2 | Campaign start and end date and time. |
| B3 | The Kudremukh approved itinerary is labelled **Friday to Sunday**. Which New Year dates does that correspond to? |

## C. Kyatanamakki: 15 items to verify

Each item appears in Admin as a review item. Bookings for the trip cannot be opened until each one is marked **Verified** or **Removed from trip**.

1. Hanging bridge on the route.
2. Samse Tea Estate stop.
3. Belur Temple visit.
4. Trek distance of about 14 km. The normal Kyatanamakki trip says 5 km: is this a different, longer route?
5. Duration and day-by-day plan.
6. Reporting point, reporting time and departure time.
7. Return time and route.
8. Difficulty level and fitness requirement.
9. Homestay name, location and meals included. The brief says "as in the Kudremukh package": is it the same homestay?
10. Inclusions and exclusions: trek leader, permits, entry fees.
11. Permission to use the route (forest or private land).
12. Stream crossing and waterfall safety arrangements.
13. Wording: "hidden waterfalls" (plural) and "one waterfall" (singular) both appear in the brief. Which is correct?
14. Campaign photos. The normal Kyatanamakki photo is used for now.
15. With-transport option: pickup point and vehicle.

## D. Kudremukh campaign: 4 items to verify

1. With-transport option: pickup point and vehicle.
2. Without-transport option: start point and reporting time.
3. Day labels (Friday to Sunday) against the New Year dates (same as B3).
4. The New Year celebration details shown on the campaign page. Party vibes and campfire appear only on the campaign page, never on the normal Kudremukh page.

## E. Certificates, batches and the gallery

| # | Question | Current default |
|---|---|---|
| E1 | On the public verification page, how should the participant's name appear? | First name + last initial ("Asha R."). The full name is shown only to the customer and to staff. |
| E2 | Batch number format | `AT-<trek>-<number>`, for example `AT-KUD-001`. Codes are 3–32 characters, capital letters, digits and hyphens, and one code belongs to one trek. |
| E3 | Should a certificate be issued to everyone on the booking roster, or only to people marked present? | Staff choose each person. The server stops at the attendance recorded for the departure, or the party size if attendance was not recorded. |

## F. Design (frontend: Gemini's files)

| # | Question |
|---|---|
| F1 | The two handwritten reference images mentioned in the brief were **not attached**. In Gemini's Gokarna banner, the box height is already reduced (minimum height 280 px on desktop) and the sparkle icon is removed. Please send the images, or confirm that the sparkle icon was the symbol you meant and that the new height is right. |
| F3 | **Done (owner approved, 2026-12-16).** The Kyatanamakki New Year entry in `src/data/seasonalCampaignCatalog.js` now states only your supplied facts: about 14 km, hidden waterfalls, one stream and one waterfall, Western Ghats panoramic scenery, party vibes, campfire, and food and homestay based on the Kudremukh package. Everything else reads "To be confirmed", and the entry is unavailable, not bookable and not featured. Its location ("Kalasa · Chikmagalur") is reused from the existing regular Kyatanamakki trip. |
| F4 | **Done (owner approved, 2026-12-16).** The Kyatanamakki New Year trip page shows no "Explore Nearby" block. A trip-specific catalogue flag (`hideExploreNearby`) does this. It is not a database column, so it stays in force after the trip is published. The shared `src/lib/explorePlaces.js` is unchanged, and every other trip keeps its Explore Nearby block. |
| F5 | **Done (owner approved, 2026-12-16).** The static Kudremukh New Year entry is unavailable, not open, not bookable and not featured until the server publishes the trip. It shows "Bookings Closed", with no price and no Book button. The approved itinerary is byte-for-byte unchanged, and ₹6,499 and ₹3,549 are kept as configured. Once the database row is published and enabled, its values take over and the trip becomes bookable through the existing flow. The campaign card still appears only when the server feed shows the campaign live and the option open. |
| F2 | The campaign "Trips" panel in Admin still shows step 84's **Without Transport Original / Offer / Slots / Booking Open** fields. They do not save with step 90. May they be removed, so that prices are entered in one place only ("Transport options and prices")? |

## G. Already decided, recorded here so they are not changed by accident

- Gokarna, Gokarna NY 2027, Kudremukh and Netravati remain priority products and are never disabled.
- ATNEWYEAR2027 stays limited to the New Year campaign treks. It is never site-wide, and Gokarna keeps ₹7,000 → ₹5,499.
- Razorpay stays deferred, and the WhatsApp API stays off.
- A booking is never marked paid without a verified payment. A certificate is never issued just because a booking is paid or a ticket exists.
