# New Year 2027: staging SQL run order and rollback

**Status:** every file below is **PREPARED FOR MANUAL REVIEW — NOT EXECUTED**. None has been run against any database.

**Where:** staging only, project `uygidabjpzbcmmgwnrku`. None of these files references production, and no production migration is prepared. Production must be reconciled on its own first.

**How:** run each file yourself in the staging SQL editor, one at a time.
- Every migration runs inside `BEGIN … COMMIT`. If it hits an error, nothing changes.
- At the first error or `FAIL`, stop and copy the exact message.

## Before you start

1. Steps 78–83 (consolidated remediation) can run before or after this set. They replace different functions, so neither set undoes the other.
2. Run `S02_NEW_YEAR_2027_STATUS_READ_ONLY.sql`. It is one read-only SELECT. Expect:
   - Row `84_NY27 (DO NOT RUN; must read "no")`: `installed` = **no**. If it shows `YES`, stop: step 84 must be rolled back first, and its 84R is incomplete (see `01_STEP84_REVIEW.md`).
   - Rows 90, 92 and 94 show `no` the first time.
   - Row `ATNEWYEAR2027 trips`: `detail` = `gokarna-beachside-new-year-2027`.

## Run order

| Order | File | Needs | Expect |
|---|---|---|---|
| 1 | `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql` | Steps 50, 52, 66, 68, 70 and 72. Step 84 absent. | `COMMIT`. The preflight names any missing step and changes nothing. |
| 2 | `91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql` | Step 90 | PK-01 … PK-12 = `PASS`. PK-13 … PK-15 = `INFO`. Before step 94, PK-14 and PK-15 show 0 rows. |
| 3 | `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` | Steps 13, 17, 33 and 72. The gallery function must be the step 17 version. | `COMMIT` |
| 4 | `93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql` | Step 92 | CE-01 … CE-08, BA-01 and GA-01 … GA-03 = `PASS`. IN-01 … IN-03 = `INFO`. |
| 5 | `94_NEW_YEAR_2027_CAMPAIGN_SEED.sql` | Step 90, the ATNEWYEAR2027 coupon, and the `kudremukh` trip **with a non-empty itinerary** | `COMMIT`. It refuses if the campaign or either trip already exists. |
| 6 | `95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql` | Step 94 | NY-01 … NY-08 = `PASS`. IN-01 … IN-07 = `INFO`. Right after the seed, IN-03 shows four hidden, closed, unpriced options and IN-04 shows 19 pending items. |

Steps 92 and 93 can run before step 90, but steps 94 and 95 must come after step 90.

## What each migration changes

### Step 90: transport options and server pricing

**New tables**
- `campaign_trek_packages`: one row per option, for example "With transport" and "Without transport". Each row holds:
  - original price and campaign price;
  - whether the coupon is accepted, and whether the campaign price requires it;
  - seat limit;
  - inclusions and exclusions;
  - shown and open switches.
- `campaign_review_items`: the verification checklist.

**New columns**
- `campaign_treks`: `base_trek_id`, `image_url`, `gallery`, `activities`, `celebration_note`.
- `booking_enquiries` and `bookings`: `package_id`, `package_key`, `package_label`, all nullable. Existing rows are untouched.

**Pricing and booking**
- `_package_quote` is the only place a campaign option's price is calculated.
- `customer_submit_campaign_booking_request` locks the option and coupon rows, re-quotes the price and checks the seats.
- The frontend's names `preview_booking_pricing_variant` and `customer_submit_booking_enquiry_variant` call the same internals.

**Public feed**
- `get_live_campaigns` adds the option prices, seats left and status to trips that have options.
- Gokarna's output is byte-for-byte unchanged.

**Admin**
- `admin_save_campaign_package` asks for the authenticator code and is audited.
- It refuses to open bookings while any review item for that trip is still pending, and it refuses a seat limit below the seats already held.

**Not changed:** `_booking_quote`, `preview_booking_pricing`, `customer_submit_booking_request`, any coupon row, any normal trek.

### Step 92: certificates, batches and the gallery

**New tables**
- `trek_certificates`: one issued certificate per participant per booking.
- `trek_certificate_events`: append-only history.

**Issuing a certificate.** `admin_issue_trek_certificate` checks, in order:
1. booking-management permission;
2. the authenticator code;
3. the booking is `completed`;
4. the trek date has passed;
5. the person is on the booking;
6. the batch belongs to the same trek;
7. the attendance limit.

**Other functions**
- `admin_revoke_trek_certificate` requires a reason; the record is kept.
- `verify_trek_certificate` is public. It shows the first name and last initial, the trek, the date, the batch and the status.
- `admin_create_trek_batch` creates a batch with a code such as `AT-KUD-001`. A code belongs to one trek and is never moved.

**Gallery**
- `batches` gains `batch_code`, `departure_id` and `gallery_published`; `trek_group_pictures` gains `is_featured`. Featuring a picture needs `gallery.publish`.
- `list_visible_group_pictures` is the step 17 text with batch fields added. The permission rules are unchanged.

### Step 94: campaign seed (data only)

**Trips, both drafts:**
- `kudremukh-new-year-2027`: the normal Kudremukh content and itinerary copied exactly; price ₹6,499.
- `kyatanamakki-new-year-2027`: only the facts you supplied; about 14 km; price ₹5,999. Duration and difficulty are empty, and the itinerary has "to be confirmed" placeholders.

**Campaign:** `new-year-2027`, draft and switched off, linked to ATNEWYEAR2027, with no dates and no contact phone.

**Options:** four rows, with and without transport for each trip. They have **no prices**, are hidden and closed, and accept the coupon.

**Review items:** 19 (see `05_OWNER_CONFIRMATIONS.md`).

**Post-conditions.** The seed aborts if any of these fails:
- the coupons are unchanged;
- the normal `kudremukh` and `kyatanamakki` trips are unchanged;
- the itinerary copy is identical;
- no hanging bridge, Samse or Belur appears in trip content;
- nothing is visible, open or priced.

## Rollback

Roll back in this order: **94R → 92R and 90R**. 92R and 90R have no ordering constraint between them.

| File | What it does | When it refuses |
|---|---|---|
| `94R_NEW_YEAR_2027_CAMPAIGN_SEED_ROLLBACK.sql` | If no request, booking, departure or batch uses the campaign, it deletes everything the seed created. Otherwise it only switches the campaign off, hides and closes the options, and sets both trips to draft, and nothing is deleted. | Never. It always chooses the safe path. |
| `92R_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_ROLLBACK.sql` | Restores the step 17 gallery function and drops the step 92 functions and the feature trigger. It drops the certificate tables, batch columns and `is_featured` only if they are unused. Otherwise it keeps them and prints a notice. | Step 92 is not installed. |
| `90R_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_ROLLBACK.sql` | Restores the step 70 and step 50 function texts exactly, with their grants. It drops the step 90 functions, and drops columns and tables only while they are unused. | Step 90 is not installed, or campaign `new-year-2027` still exists (run 94R first). |

After a rollback, run `S02` again: the rolled-back step should show `no`.

## Emergency switch, without rolling back

To hide the campaign immediately, set it to off in Admin → Seasonal Campaigns. You can also switch off each option's "Open for booking". Requests already submitted stay as they are; nothing is deleted.
