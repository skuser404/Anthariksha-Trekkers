# Deferred final QA plan — steps 66 → 77, WhatsApp, operations, SEO

Date: 2026-12-15. The brief: *"Do not run the final formal QA phase."* This is the plan only; **none of it has been run.**
Gemini's plan: `docs/enterprise/DEFERRED_FINAL_QA_PLAN.md`. Previous plan: `docs/completion/DEFERRED_TESTING_AND_QA_PLAN.md`.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | This plan only; the implementation-level checks in §2 |
| Existing functionality preserved | The regression list (§4 I) protects existing flows |
| Migration prepared but not executed | Steps 66 → 76 must run on staging before QA starts |
| Configuration missing | Staging test accounts; a Meta test number; the frontend screens |
| Owner approval required | Starting QA; the exit sign-off |
| Deferred for QA | Everything in §4 |
| Deferred for production | Production QA, after production scripts exist from R00 |

## 2. What has been checked already, and what has not

| Done (implementation-level) | Not done (needs real QA) |
|---|---|
| PGlite simulations of each step on the staging chain: 66 (45), 68 (58), 70 (84), 72 (47), 74 (48), 76 (40), S00 (12), R00 (10) | Running anything on the real staging database |
| Static checks (16), WhatsApp handler mocks (17), sitemap and SEO tests (16) | Real browsers, phones, Meta, Google |
| Existing npm suites re-run | Several people using the system at once |

A simulation uses a stub of Supabase auth and storage. Real Supabase can differ: PostgREST, storage policies, `auth.uid()` from real tokens, extensions.

## 3. Entry criteria

1. Owner approves QA on staging.
2. Steps 66 → 76 are run on staging, each verification (67 … 77) reads all PASS/INFO, and the CSVs are saved.
3. The frontend screens for these functions exist (Gemini).
4. Test accounts exist **on staging only**, with made-up data: one per role (super_admin, admin, booking_admin, finance_admin, support_admin, content_admin, read_only_auditor, viewer), two Trek Leads, two customers, and an anonymous browser. No real customer data.
5. For WhatsApp: a Meta test number and one staff phone that has opted in.

## 4. Test areas

### A. Campaign popup and coupons (step 66)

1. A popup appears only on the listed pages, respects frequency, and never appears in the admin or lead portals.
2. Opening the popup and signing in consume nothing: check `coupon_validation_events`.
3. Coupon at the boundary dates of a departure window; first-booking-only with a returning customer.
4. Changing the price in the browser's developer tools does not change the quote saved.
5. A closed request releases its coupon.

### B. Booking requests, stages, tickets (step 70)

1. Book Now creates a request labelled "not a confirmed booking", with both consent boxes unticked.
2. The customer and staff see the same stage at each of the 12 steps.
3. Confirmation at the server price. An override without a reason or step-up is refused.
4. Two staff confirming the same request at the same time: exactly one booking is created.
5. Each ticket rule (staff confirmation, advance, full payment): the ticket appears at the right moment.
6. QR on a phone: staff and the departure's Trek Lead can verify. Another Trek Lead and customers cannot. After a reissue, the old QR fails.
7. The admin "create ticket" form works (step 33 defect fixed).

### C. Communications and WhatsApp (step 68 and the Edge Function)

1. With the API off, messages read "held", never "sent".
2. Click-to-chat shows "Opened in WhatsApp", never "Delivered".
3. With the API on, using a test number:
   - one template reaches `sent` then `delivered` from Meta's signed callback;
   - a request with a wrong signature is refused.
4. STOP from the test phone withdraws marketing consent; service messages continue.
5. A customer without consent gets `suppressed`.
6. No token appears in browser network traffic or page source.

### D. Operations (step 72)

1. Capacity: overbooking is refused, and capacity cannot drop below the seats booked.
2. Listing: unlisted dates are invisible to the public, and the seat count is right.
3. Trek Lead on a phone during a mock departure: manifest (own pickups only), attendance, an incident, transport status.
4. Reschedule: bookings move, tickets are reissued, customers are told.
5. Cancel: bookings are **not** cancelled, and staff get the list.

### E. Grievances and customers (step 74)

1. A customer files a grievance and sees its reference and dates.
2. Staff acknowledge, reply, resolve and close it. The customer sees only customer-visible entries.
3. Staff log a phone complaint with `received_at` two days ago: the dates run from then.
4. The deadline scan flags overdue items once, not twice.
5. Search results are masked. The 360 view writes an audit row.

### F. Reports and exports (step 76)

1. Each of the 20 reports loads for `bookings.view`.
2. Export by finance admin works and is audited. Export by a booking admin is refused. `analytics.export` alone cannot export customers or outstanding balances.
3. Open each CSV in Excel: the rupee columns, Indian characters, and a cell starting with `=` stays text.

### G. SEO (after deployment approval)

1. Unknown URL → 404.
2. `vercel.app` → 308 to `.com`.
3. Customer pages send `X-Robots-Tag: noindex`.
4. The sitemap has 250 URLs, including the four priority pages.
5. URL Inspection of the priority pages shows the rendered content.

### H. Compliance

1. No pre-ticked box anywhere in sign-up, booking or preferences.
2. The grievance officer and business identity are shown once the owner supplies them.
3. Data export works. A privacy request reaches staff.

### I. Regression (must not break)

1. Manual payment, cancellation request, refund processing, invoices and receipts.
2. Google sign-in and e-mail sign-in; MFA for staff.
3. Priority products Gokarna, Gokarna NY 2027, Kudremukh and Netravati stay listed and bookable.
4. Existing npm suites: `test:p0`, `test:iam`, `test:site`, `test:catalogue`, `test:auth`, `test:security`, `test:seo` and the others.
5. Rollbacks: on a staging copy, run 76R → 66R and re-apply, to prove they work on real data.

## 5. Evidence to keep

For each case: date, tester, role, steps, expected and actual result, a screenshot or CSV, and the defect id if it failed. Never store real personal data or secrets in the evidence.

## 6. Exit criteria (gate before any production script)

1. No open critical or high defect.
2. All staging verifications PASS.
3. The regression list passes.
4. The owner signs off.
5. R00 has been run on production and reviewed, and the production scripts are written from it.
