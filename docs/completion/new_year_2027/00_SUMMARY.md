# New Year 2027 campaign, trek itineraries and admin management: summary

**Status:** built and tested locally.
- Not committed, pushed or deployed.
- No SQL executed; no database connection made.
- Razorpay stays deferred, and the WhatsApp API stays off.

## What you get once the staging SQL is run

| Brief item | Result |
|---|---|
| 1. Campaign UI | Two trek cards: side by side on desktop, stacked on mobile (Gemini's layout). Each card has a With / Without transport selector, the original price struck through next to the campaign price, and seats left from real requests and bookings. The section stays hidden until the campaign is live on the server. The Gokarna box is already shorter, with the sparkle icon removed (Gemini); still to confirm against the missing images. |
| 2. Kudremukh campaign | Trip `kudremukh-new-year-2027` is an exact copy of the approved Kudremukh content and itinerary; the copy is checked. ₹6,499, with ₹3,549 entered in Admin. Party vibes appear only on the campaign page. The normal Kudremukh trip is unchanged and stays published. |
| 3. Kyatanamakki | Trip `kyatanamakki-new-year-2027` contains only the supplied facts: about 14 km, hidden waterfalls, one stream and one waterfall, Western Ghats views, New Year party vibes, campfire, and food and homestay as in Kudremukh. ₹5,999 → ₹3,499. Hanging bridge, Samse Tea Estate and Belur Temple are **not** published. They are three of 15 review items that block bookings until each is verified or removed. |
| 4. Variants | Each transport option has its own original and campaign price, coupon switch, seat limit, inclusions and exclusions, and shown/open switches. The server calculates every price. The option is stored on the request and the booking, and shown on the ticket, in My bookings and in the staff queue. |
| 5. ATNEWYEAR2027 | It works on the two campaign treks through the campaign, never site-wide. Gokarna stays ₹7,000 → ₹5,499.<br>• It is checked on the server and needs sign-in.<br>• It is counted once, when a request is submitted; opening the offer or pre-filling the code does not use it.<br>• Simultaneous requests are safe, because the option and coupon rows are locked. |
| 6. Admin price management | **Seasonal Campaigns → Transport options and prices** manages prices, seats, coupon use, visibility, the booking switch, departure seats and listing, and review items. Changes are validated and audited, and saving prices needs the authenticator code. No code changes are needed. |
| 7. Certificates (all treks) | One certificate per participant. It is issued only after the booking is marked completed and the trek date has passed, within recorded attendance. References look like `AT-CERT-YYYY-XXXXXXXXXX`. Customers can view and download them, and anyone can check one at `/verify-certificate` (first name and last initial only). Revoking needs a reason and keeps the record. Issue and revoke are audited. |
| 8. Batches and photos | Batch numbers such as `AT-KUD-001`, one trek each. Multi-photo upload with captions (Gemini), a featured flag (needs publish permission), and publish/unpublish through the existing approval and consent steps. The About section and gallery are grouped by trek and batch, and storage stays private. |
| 9. End-to-end flow | Simulated end to end: preview → request → staff confirm → booking with option and price → coupon applied → not marked paid → completed → certificates → verification → batch photo. |
| 10. Database safety | Reuses the existing campaign, coupon, enquiry, booking, departure, batch and gallery tables. Adds only the tables needed: options, review items, certificates and certificate history. Foreign keys, RLS and server-side checks are kept. Every step has a rollback and a verification, and production is not touched. |
| 11. Tests | All 29 suites pass, as do 3 new database simulations (176 checks) and the build. See `04_TEST_RESULTS.md`. |

## Gemini's parallel step 84: do not run it

Gemini wrote `84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql` for the same brief. **Do not run it**, nor its 84R and 85. It has these problems:
- the coupon would be subtracted twice (₹3,549 → ₹2,048);
- every existing booking would be labelled "with transport";
- it goes live immediately with invented Kyatanamakki details;
- there is one certificate per booking, not per participant;
- its rollback is incomplete.

Steps 90–95 replace it and keep the function names its frontend uses. Details: `01_STEP84_REVIEW.md`.

## What happens next

1. Review and run the staging SQL in order: S02 → 90 → 91 → 92 → 93 → 94 → 95 (`02_SQL_RUN_ORDER_AND_ROLLBACK.md`).
2. Answer the owner confirmations (`05_OWNER_CONFIRMATIONS.md`):
   - without-transport prices, coupon expiry and limits;
   - departure dates and seats;
   - the 19 review items;
   - the missing reference images;
   - the static-catalogue decision.
3. Configure and publish in Admin (`03_ADMIN_INSTRUCTIONS.md`).
4. Gemini's open items: `06_FRONTEND_HANDOFF.md`.
5. Production stays untouched until it has been reconciled on its own. No production migration has been prepared.

## Reports in this folder

| File | Contents |
|---|---|
| `01_STEP84_REVIEW.md` | Why step 84 must not run |
| `02_SQL_RUN_ORDER_AND_ROLLBACK.md` | Run order, expected results, rollback |
| `03_ADMIN_INSTRUCTIONS.md` | Step-by-step admin setup |
| `04_TEST_RESULTS.md` | Test and build results |
| `05_OWNER_CONFIRMATIONS.md` | Decisions and facts still needed |
| `06_FRONTEND_HANDOFF.md` | Changes made to Gemini's files, and open frontend items |
| `FILE_CHANGE_REPORT.md` | Every file created or changed |
