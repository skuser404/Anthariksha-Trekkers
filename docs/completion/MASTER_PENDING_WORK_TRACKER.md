# Master pending work tracker

Date: 2026-12-15. One row per open item. IDs link to the detailed reports. Parties: **Owner**, **Backend** (Claude), **Frontend** (Gemini), **QA** (separately authorised).

Status categories: Implemented locally · Existing implementation preserved · Configuration required · Owner action required · Database migration prepared but not executed · Waiting for testing · Waiting for deployment.

| ID | Area | Item | Status | Party | Depends on |
|---|---|---|---|---|---|
| T-01 | Security | Step 65: hide unverified research accommodation rows from the public | Database migration prepared but not executed | Owner (run) | AP-01 |
| T-02 | Catalogue | Step 54: Coming soon set and Merthi Gudda record; then 53 | Database migration prepared but not executed | Owner | AP-02 |
| T-03 | Catalogue | Step 58/59: research review workflow | Database migration prepared but not executed | Owner | AP-04 |
| T-04 | Catalogue | Research review screen (replace direct draft import) | Not built | Frontend | T-03 |
| T-05 | Catalogue | Research seed and steps 55–57 on hold; route imports through 58 | Owner action required | Owner, Frontend | OD-03 |
| T-06 | Catalogue | Mark 31 existing trips verified | Owner action required | Owner | OD-01 |
| T-07 | Catalogue | Remove or keep staging research rows | Owner action required | Owner | OD-02 |
| T-08 | Catalogue | Review `catalogue_regions` text for copied content | Owner action required | Owner, Frontend | OD-04 |
| T-09 | Pricing | Step 64: Kudremukh and Coorg on staging | Database migration prepared but not executed | Owner | AP-03 |
| T-10 | Payments | Step 60/61 and the `payment-gateway` function | Implemented locally; database migration prepared but not executed | Backend, Owner | EC-01, AP-05 |
| T-11 | Payments | Provider account, secrets, webhook | Configuration required | Owner, Developer | EC-01 to EC-03 |
| T-12 | Payments | Pay-online button and payment status in My bookings | Not built | Frontend | T-10 |
| T-13 | Payments | Advance or part-payment rule | Owner action required | Owner | OD-05 |
| T-14 | Operations | Step 62/63: dashboard summary and reports | Database migration prepared but not executed | Owner | AP-04 |
| T-15 | Operations | Dashboard cards and CSV report screens | Not built | Frontend | T-14 |
| T-16 | Operations | Online payment attempts screen | Not built | Frontend | T-10 |
| T-17 | Notifications | SMTP provider, DNS, function secrets, Auth SMTP | Configuration required | Owner, Developer | EC-04 to EC-07 |
| T-18 | Notifications | Departure reminders (scheduled) | Not built (waits for SMTP and templates) | Backend | T-17 |
| T-19 | Notifications | WhatsApp | Disabled; owner action required | Owner | EC-09 |
| T-20 | Auth | Google brand verification | Owner action required | Owner | EC-08 |
| T-21 | Auth | Legacy read wildcards for `admin` tier | Owner action required | Owner | OD-08 |
| T-22 | Legal | Cancellation fees, refund timelines, GST | Owner action required | Owner, lawyer | OD-06, OD-07 |
| T-23 | SEO | Deploy the 404, redirect and `noindex` fixes; resubmit sitemap | Waiting for deployment | Owner | AP-07 to AP-09 |
| T-24 | SEO | Search Console URL exports | Owner action required | Owner | OD-11 |
| T-25 | Auth | Sign-in fixes from reports 85/86 | Waiting for deployment | Owner | AP-07, AP-08 |
| T-26 | Database | Production reconciliation package (steps 43+) | Not prepared; needs approval | Backend, Owner | AP-06 |
| T-27 | Git | Review and commit both workstreams' local work in groups | Owner action required | Owner, Backend, Frontend | AP-07 |
| T-28 | Git | Branch protection on `main` | Owner action required | Owner | EC-11 |
| T-29 | Privacy | Old personal email in commit history | Owner action required | Owner | OD-12 |
| T-30 | QA | Every case in `DEFERRED_TESTING_AND_QA_PLAN.md` | Waiting for testing | QA | T-01 to T-17 |
| T-31 | Release | Production deployment | Not ready | Owner | T-26, T-27, T-30 |
