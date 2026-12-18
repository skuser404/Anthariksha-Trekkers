# Deferred testing and QA plan

Date: 2026-12-15. **Formal testing has not started.** It needs separate authorisation.

## 1. What has been checked so far (implementation-level only, not QA)

- Static test suites in `scripts/` (22 suites) pass locally, and the secret scan found nothing blocking.
- PostgreSQL simulations in memory (PGlite) applied the real migration chain and exercised steps 58, 60, 62, 64 and 65 with their rollbacks. These prove the SQL compiles and that the main rules hold in isolation. They do **not** prove behaviour on staging data, signed-in screens, Edge Functions or provider integrations.
- Read-only anonymous checks on both projects (which steps are installed, which rows are public).

## 2. Test cases to run on staging (in this order)

### A. Database steps (SQL editor, staff account)
| ID | Case | Pass condition |
|---|---|---|
| QA-DB-01 | Run 65 | Signed out, `accommodations` returns only verified or approved rows; staff screens are unchanged |
| QA-DB-02 | Run 53 | All checks PASS; the four priority trips are Booking open |
| QA-DB-03 | Run 54 (after approval), then 53 | Six Coming soon changes as listed; priority trips unchanged; Merthi Gudda created once |
| QA-DB-04 | Run 58, then 59 | R-01 to R-12 PASS |
| QA-DB-05 | Run 62, then 63 | RP-01 to RP-05 PASS |
| QA-DB-06 | Run 64 (after approval) | Only Kudremukh and Coorg change; pricing history and audit rows added; 64R restores exactly |
| QA-DB-07 | Run 60, then 61 | P-01 to P-11 PASS; INFO row shows online payments disabled |
| QA-DB-08 | Each R file, on staging only, if a rollback is rehearsed | Objects removed; data tables kept when they hold rows |

### B. Booking and ticketing (signed in as a customer, then as staff)
- QA-BK-01: Submit an enquiry with consent, for a Booking open trip; refused for Coming soon trips.
- QA-BK-02: Server-side price and coupon: ATNEWYEAR2027 on Gokarna NY 2027 gives ₹5,499; an invalid coupon is refused; the browser price is ignored.
- QA-BK-03: Staff create a ticket, record a manual payment (receipt and invoice created), and a duplicate idempotency key is a no-op.
- QA-BK-04: Customer cancellation request → staff refund decision → credit or refund recorded; no payment can be recorded against a cancelled booking.
- QA-BK-05: Booking documents can be downloaded by their owner only.

### C. Online payments (provider test mode only)
- QA-PAY-01: While switched off: `config` reports not configured; `create_order` is refused; the website still shows "Online Payment Coming Soon".
- QA-PAY-02: Switched on in test mode: an order for the outstanding amount only; a tampered amount from the browser is ignored.
- QA-PAY-03: Test card succeeds → webhook applies once; the checkout callback for the same payment returns already applied; the ledger has one row.
- QA-PAY-04: Webhook replay, bad signature (401 and nothing stored) and wrong amount (needs review).
- QA-PAY-05: Another customer's booking id is refused.
- QA-PAY-06: Order expiry, and payment against a cancelled booking (needs review).

### D. Email and notifications
- QA-EM-01: Test SMTP from the admin screen.
- QA-EM-02: Booking confirmation and ticket emails reach a test inbox, with links to the production domain.
- QA-EM-03: Unsubscribe link works; marketing emails respect consent.
- QA-EM-04: Supabase Auth emails use the custom SMTP sender.

### E. Research workflow (after step 58)
- QA-RS-01: Import a small batch with a source URL; exact duplicates of existing trips are skipped; forbidden fields (prices, policies, long text) are refused.
- QA-RS-02: Walk the states: Research candidate → Data verification pending → Commercial verification pending → Approved → Promote. The promoted trip is a draft, closed and not bookable, with no price.
- QA-RS-03: A viewer can list but not change; every change needs step-up; review events cannot be edited.

### F. Admin panel and access control
- QA-AD-01: Each module in `ADMIN_PANEL_COMPLETION_REPORT.md` opens for the correct role and is refused for others (test with editor, viewer, operations and super admin).
- QA-AD-02: Step-up prompt appears for every write that needs it; MFA is enforced.
- QA-AD-03: Reports and dashboard figures match a hand count on a few bookings.

### G. Public site and SEO (Preview deployment)
- QA-SEO-01: Every route in the sitemap returns 200; an unknown path returns a real 404.
- QA-SEO-02: The `vercel.app` host and `/refund-policy` redirect with 308.
- QA-SEO-03: Customer pages send `noindex`; canonical tags are correct.
- QA-UI-01: Mobile layouts of home, trip page, booking form and My bookings.

## 3. Exit criteria before production

All A–G cases pass on staging, with failures fixed and re-tested and the results recorded. Then the owner signs off on `PRODUCTION_DEPLOYMENT_READINESS_REPORT.md`.
