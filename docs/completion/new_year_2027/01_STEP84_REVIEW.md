# Review of `84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql`: do not run it

**Status:** do not run 84, 84R or 85. Steps 90–95 replace them, and step 90 refuses to install while step 84 is present.

**Why this review exists.** Step 84 (with `84R_…_ROLLBACK.sql` and `85_…_VERIFICATION.sql`) was written in parallel with this brief. Nothing in it has been changed; it is kept only so you can see what it would have done.

## Findings

| # | Area | Step 84 behaviour | Why it matters | Step 90–95 replacement |
|---|---|---|---|---|
| 1 | Price | The coupon is subtracted again from a price that is already discounted. Step 84 does three things together:<br>1. Sets the campaign offer price (₹3,549 and ₹3,499, lines 157–168).<br>2. Widens ATNEWYEAR2027 to both new trips by editing the coupon row directly (lines 169–183).<br>3. Uses the step 66 quote, which starts from the offer price and then applies the coupon. The without-transport path does the same (lines 246–261).<br>ATNEWYEAR2027 takes ₹1,501 off per person, so ₹3,549 becomes ₹2,048 and ₹3,499 becomes ₹1,998. | Customers would pay less than the advertised campaign price. The coupon row is also changed outside the audited coupon functions. | The coupon **unlocks** the campaign price; it is not subtracted again. The server calculates every amount (`_package_quote`). The coupon row is not changed, so Gokarna keeps ₹7,000 → ₹5,499. |
| 2 | Price | The submit function (lines 286–312) books through the standard quote and only writes a label afterwards. The without-transport price is never charged. | The stored amount does not match the option the customer chose. | Each option is its own row in `campaign_trek_packages`, and the quote and the request use that row's price. |
| 3 | Data | `package_variant text not null default 'with_transport'` is added to `booking_enquiries` and `bookings` (lines 61, 66). | Every existing enquiry and booking, including Gokarna and normal treks, would be labelled "With Transport". Nothing copies the option from the enquiry to the booking. | Nullable `package_id`, `package_key` and `package_label` columns, set only for campaign options. A trigger copies them to the booking when staff confirm. |
| 4 | Publishing | The campaign is inserted as `'published', true` (lines 142–156), so it goes live immediately with highlights that mention unverified stops. | Unconfirmed claims appear on the public site straight away. | Step 94 creates the campaign switched off, the trips as drafts, and the options hidden, closed and unpriced. |
| 5 | Invented details | The Kyatanamakki row is given `2 Days / 1 Night`, `Moderate`, `1,400 m` and an image (lines 125–133). | None of these were supplied or verified. | Step 94 uses only the facts you supplied. Duration and difficulty are left empty, and the gaps are listed as review items. |
| 6 | Itinerary | No Kudremukh campaign itinerary is created. | The brief requires the approved itinerary, exactly. | Step 94 copies the `kudremukh` itinerary exactly and checks that the copy is identical. |
| 7 | Seats | `available_slots` is stored but never checked when a booking is made, and `variant_booking_open` defaults to `true`. | Overbooking is possible, and a number shown to customers would not reflect real inventory. | The seat limit for each option is enforced on submit, with row locks. Seats left are calculated from real requests and bookings. |
| 8 | Certificates | One certificate per booking (`booking_id … unique`, line 322). | A group booking would get one certificate for the lead only. | One certificate per participant (lead booker plus roster), with a partial unique index on issued certificates. |
| 8 | Certificates | Re-issuing overwrites the old row. | The history of what was issued is lost. | A re-issue is a new row linked to the old one with `reissue_of`. |
| 8 | Certificates | The reference is 8 hex characters (line 412). | Short, easily guessed references weaken public verification. | `AT-CERT-YYYY-` followed by 10 random characters from a 32-character alphabet. |
| 8 | Certificates | Verification may describe a revoked certificate as `not_found`. | A revoked certificate is reported as if it never existed. | It is reported as revoked. |
| 9 | Batches | The batch upsert (`on conflict (batch_code) do update`, line 562) silently moves another trek's batch dates to the new trek. | One trek's batch could be overwritten from another trek's screen. | A batch code belongs to one trek and is never moved. Gallery batches are stored inactive, so they never appear as bookable dates. |
| 10 | Gallery | `list_visible_group_pictures` switches from `has_admin_permission('gallery','view')` to role names (line 596). | Staff on permission-based roles lose the admin view. | The step 17 permission check is kept; only the batch fields are added. |
| 10 | Gallery rollback | 84R does not restore the step 17 version of the gallery function. | Rolling back leaves the database different from before. | 92R restores the step 17 text exactly. |
| 11 | Rollback | 84R leaves the inserted trips bookable. | After a rollback, customers could still book them. | 94R deletes the seed, or switches it off once it is in use. |
| 12 | Verification | Step 85 checks mostly that objects exist. | It would not catch findings 1–11. | Steps 91, 93 and 95 check behaviour and the safety post-conditions. |

## Frontend written against step 84

The frontend that was written for step 84 calls these functions:
- `preview_booking_pricing_variant`
- `customer_submit_booking_enquiry_variant`
- `admin_issue_trek_certificate`
- `admin_revoke_trek_certificate`
- `verify_trek_certificate`
- `admin_create_trek_batch`
- `list_visible_group_pictures`

Steps 90 and 92 provide all of them with **the same names and argument names**, so that frontend works unchanged. The prices and labels it sends are ignored; the server uses the stored option.
