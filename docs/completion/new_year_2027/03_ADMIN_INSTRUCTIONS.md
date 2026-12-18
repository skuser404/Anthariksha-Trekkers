# New Year 2027: how to set up and run the campaign from Admin

**Before you start**
- Staging steps 90, 92 and 94 must be installed (see `02_SQL_RUN_ORDER_AND_ROLLBACK.md`). Until then the screens below say "needs staging step 90 / 92", and the normal prices apply.
- No code needs to change for any step here.
- Every price or seat change is checked again on the server and recorded in the audit log.
- Saving prices and issuing certificates asks for your authenticator code.

## 1. Enter prices and seats for each transport option

Go to **Admin → Seasonal Campaigns → New Year 2027 Mountain Expeditions**. Below the trip list is a section called **Transport options and prices**.

Each trip has two cards, **With transport** and **Without transport**. Fill in:

| Field | What it means |
|---|---|
| Label shown to customers | For example "With transport from Bengaluru". Leave it empty to use the default. |
| Original price (₹ / person) | The struck-through price, for example ₹6,499 for Kudremukh. Whole rupees. |
| Campaign price (₹ / person) | The offer price, for example ₹3,549. It must be lower than the original price. |
| Seat limit | Optional. Leave it empty for no limit on the option; departure seats still apply. It cannot be set below the seats already held. |
| Inclusions / Exclusions | One per line. They are shown on the campaign card. |
| Accept ATNEWYEAR2027 | Lets the coupon be used on this option. |
| Campaign price needs the coupon | **On** (default): customers pay the campaign price only after applying ATNEWYEAR2027, as with Gokarna. **Off**: everyone pays the campaign price. |
| Show on the website | Makes the option visible. |
| Open for booking | Lets customers submit requests. It needs "Show on the website" and an original price, and it stays blocked while any item in step 2 is pending. |

Press **Save** and enter your authenticator code. The line under the switches shows what a customer will pay.

> The **Trips** panel above still has fields named "Without Transport Original / Offer / Slots / Booking Open". They were added for step 84, and with step 90 they do not change what customers pay. Use **Transport options and prices** only.

## 2. Resolve the items waiting for verification

Under each trip, **To verify before bookings open** lists the open questions: 15 for Kyatanamakki and 4 for Kudremukh. For each one:
- **Verified**: you have confirmed it. A short note is required, for example "Hanging bridge confirmed by trek lead, Dec 2026".
- **Remove from trip**: it is not part of the trip. A note is required.

After you resolve an item, update the trip text to match in **Itinerary Editor** and **Trek Management**. For example, add the hanging bridge only after marking it verified. Kyatanamakki's itinerary has "to be confirmed" placeholders to replace. The Kudremukh campaign itinerary is an exact copy of the approved one; change it only if you mean to.

## 3. Add departure dates and seats

1. **Admin → Trek Leads, Pickups & Buses → departures.** Choose the trip (**Kudremukh Trek — New Year 2027** or **Kyatanamakki Hill Trek — New Year 2027**), set the date and reporting time, and save.
2. Back in **Seasonal Campaigns → Transport options and prices**, each trip now lists its **departure dates**. For each date:
   - set **Seats on this date**;
   - switch on **Listed on the website**;
   - press **Save date**.

   This needs booking-manager permission. Customers can book only dates that are listed and open.
3. The campaign card shows real seats left, counted from requests and bookings. It never shows an invented number.

## 4. Coupon

In **Admin → Coupons → ATNEWYEAR2027**, set the expiry date and the per-customer limit (see `05_OWNER_CONFIRMATIONS.md` A4).
- Do **not** add the two new trips to the coupon's destination list. The coupon reaches them through the campaign and the "Accept ATNEWYEAR2027" switch.
- Adding them to the list would also make the normal discount rule apply, and the discount would be counted twice.

## 5. Publish

1. **Trip Status**: make both trips published and bookable. Their trip price (₹6,499 and ₹5,999) is already set.
2. **Seasonal Campaigns**: set the campaign start and end, set the status to published, and switch the campaign on.
3. On each option, switch on **Show on the website** and **Open for booking**.

To stop bookings at any time, switch off **Open for booking** on an option, or switch the campaign off. Requests already received are kept.

## 6. Bookings

- A customer chooses a trip, an option and a date. If they enter ATNEWYEAR2027, the server checks it.
- The request appears in **Ticket & Booking Management** with the option name, for example "With transport". When staff confirm it, the booking, the ticket and the customer's "My bookings" show the same option.
- The coupon is used only when the request is submitted. Opening the offer or pre-filling the code does not use it.
- Nothing is marked paid automatically. Razorpay is still deferred, so record payments as you do today.

## 7. Certificates (all eligible treks, not only this campaign)

1. After the trek, select the bookings in **Ticket & Booking Management** and mark them **Completed**.
2. Under **Completed Trek Archive & Completion Certificates**, press **Issue** on a booking.
3. Optionally type or pick the **batch number**, for example `AT-KUD-001`.
4. Below it, **Certificates per participant** lists the lead booker and every traveller on the booking. Press **Issue** for each person who completed the trek. Each person gets their own reference, for example `AT-CERT-2027-7K4M9QX2PH`.
5. The server refuses a certificate in these cases:
   - the booking is not completed;
   - the trek date has not arrived;
   - the person is not on the booking;
   - the batch belongs to another trek;
   - more people would be certified than attended. Attendance is the recorded count for the departure, or the party size when no attendance was recorded.
6. **Revoke** asks for a reason. The record is kept and shows as revoked on the verification page.
7. The customer who made the booking sees and downloads every participant's certificate in **My bookings**, one button per person. Anyone can check a reference on `/verify-certificate`, which shows the first name and last initial, the trek, the date, the batch and the status.

## 8. Batches and group photos

1. **Admin → Group Pictures → Create Trek Batch**: choose the trek, the batch number (capital letters, digits and hyphens, for example `AT-KUD-001`) and the start date. A batch number belongs to one trek and cannot be reused for another. Batches made here are for the gallery only; they never appear as bookable dates.
2. Upload the photos, choose the batch, and add a caption.
3. Each photo goes through the same steps as today: **Approve**, then participant consent, then **Publish**. Photos stay private until they are published.
4. **Featured** puts a published photo first in the About section and the gallery. It needs gallery-publish permission.
5. The public gallery groups photos by trek and batch. The storage location of each photo is never shown.

## Who can do what

| Action | Permission needed |
|---|---|
| Option prices, seats, review items | Catalogue editor, plus the authenticator code for prices |
| Departure seats and listing | Booking manager |
| Issue or revoke certificates | Booking manager, plus the authenticator code |
| Create batches | Catalogue editor or gallery upload |
| Publish or feature photos | Gallery publish |
