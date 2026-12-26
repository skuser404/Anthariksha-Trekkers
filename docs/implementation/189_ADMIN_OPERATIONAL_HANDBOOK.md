# 189 — Admin Operational Handbook (Phase 14)

- **Admin Portal Route:** `/control-room` (MFA/AAL2 protected, independent left-sidebar + main workspace scroll containers).
- **Audience:** Authorized Anthariksha Trekkers staff (Founder, Tech & Ops Lead, Data & Ops Coordinator, Finance & Accounts Coordinator).

## 1. Daily Operations Checklist (10 Minutes)
1. **Sign in to `/control-room`** and verify your role badge in the top bar.
2. **Check Live System Health Strip (Overview):**
   - `Operational` = live endpoint responded normally (`< 1800ms`).
   - `Degraded` = slow or partial response — click **Cloud & DB →** to inspect which service degraded and copy correlation ID if reporting.
   - `Unavailable` = immediate escalation to Technology & Operations Lead.
   - `Not verified` = optional external integration (e.g., online payments off) or unauthenticated check — **not** an outage, do not panic or fake green.
3. **Clear Operational Alerts Panel (Overview):**
   - Click **Open** on each item to jump straight to the owning module:
     - *New Enquiry / Cancellation* → **Ticket & Booking Management** / **Bookings & Enquiries**
     - *Review Awaiting Approval* → **Reviews & Ratings**
     - *Group Photo Upload* → **Group Pictures**
     - *Open Refund / Payment Failure* → **Collection Monitoring**
     - *Security Incident* → **Security Centre & SOC**
     - *System / Integration Issue* → **Cloud & Database**
   - After reviewing Step 68 persisted alerts, click **Mark all read**.
4. **Check KPI Cards & Executive KPIs (Overview):**
   - Every number comes from live Postgres RPCs (`admin_dashboard_summary`, `admin_executive_dashboard_kpis`, `admin_system_health_snapshot`) or head-count queries. `—` or `Unavailable` means a migration is pending or permission is restricted — never manually fabricate figures.
   - Use **From / To date** and **Trek ID filter** then click **Apply** to scope Executive KPIs.

## 2. Core Workflow Procedures
- **Bookings & Enquiries:** Never mark a booking confirmed or paid unless the backend transaction succeeded and verified payment evidence exists. Record Cash/UPI proofs under **Collection Monitoring**.
- **Reviews Moderation (`/control-room → Reviews & Ratings`):** Check rating, text, 0–5 photos (open lightbox), and publication consent. Only `approved` + consented reviews publish to the homepage carousel and trek detail page. Soft-deleted reviews require a reason.
- **Group Photos (`/control-room → Group Pictures`):** Confirm participant consent AND link a **real batch number** before publishing (publish is blocked without a batch). Published photos appear on Homepage *Recent Group Photos* and `/about#group-photos`.
- **Announcements & Itinerary Status (`/control-room → Announcements`):** Temporary festival campaigns (like Christmas 2026, expires `2026-12-27T00:00:00+05:30`) auto-hide past expiry. Popups only show on `/`, never `/review`. Keep itinerary status truthful (`Tentative` / `Under Review` / `Confirmed` / `Updated`).
- **Backups (`/control-room → Backup & Recovery`):** Run Step-Up Root Unlock before exporting verified JSON/CSV or AES-256-GCM v2 encrypted archives. Store `BACKUP_ENCRYPTION_KEY` separately from exported files.

## 3. Incident Escalation Matrix
| Severity | Example | First Responder Action | Escalation |
|---|---|---|---|
| **Critical** | Site down, DB unavailable, active security incident, `needs_review` payment anomaly | Open SOC incident; capture timestamp, affected route, correlation ID (`hlth-*`, `revsub-*`, `pay-*`); do **not** run destructive SQL | Immediate escalation to Technology & Operations Lead + Founder |
| **Warning** | Slow API (`>= 1800ms`), failed payment order, cancellation/refund backlog | Verify in Cloud & DB or Collection Monitoring; check external status pages | Same business day |
| **Action** | Pending reviews, new enquiries, unlinked group photos | Process in owning module | Within 24h |

## 4. Privacy & Security Hygiene
- Never paste customer emails, phones, Aadhaar/PAN, JWTs, or screenshots containing personal details into public issues or chat logs.
- Never share admin logins or disable MFA; revoke lost devices via **Security Centre & SOC → Sign Out My Other Devices** or **Identity & Access**.
- Customer-facing failures never expose raw Postgres internals — ask customers for the `(Ref: ...)` correlation ID shown in the error toast.
