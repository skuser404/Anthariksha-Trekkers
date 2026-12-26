# 258 — Comprehensive Staging Acceptance Test Plan

- **Date:** 2026-12-26 04:40 IST
- **Environment:** Live Staging (`uygidabjpzbcmmgwnrku` + Vercel Preview)
- **Current Live Status:** **`BLOCKED` (awaiting owner GitHub push, SQL execution & Preview deploy)** — local unit/prerender equivalents are tracked separately in Report 256.

---

## 1. Customer Experience Suite

| ID | Scenario | Verification Method | Expected Result | Live Staging Status |
| --- | --- | --- | --- | :---: |
| C-01 | Homepage load & festival banner | Manual + Playwright | Loads without console errors; `ALL_INDIA` neutral default; single promo popup per session; `ContactUsFloat` clears bottom nav & countdown. | **BLOCKED** |
| C-02 | Navigation & Explore cards | Automated (`test_explore_navigation_e2e.mjs`) + manual | Every card navigates directly in the **same tab** (no popups, no `target="_blank"`). | **BLOCKED** |
| C-03 | Trek catalogue & state landing pages | Manual (`/` → `/experiences`, `/tamil-nadu`, `/kerala`, `/maharashtra`, `/andhra-pradesh`) | All state hubs link to `/itineraries`; `Bandaje` shows confirmed district; no broken images. | **BLOCKED** |
| C-04 | Trek itinerary pages & Skandagiri | Manual + view-source | Kudremukh shows pricing/transport options; Skandagiri shows `Opening Soon` disabled, `skandagiri-coming-soon-notice`, zero `₹1,899`, zero `Book Now`, zero `Year-round`. | **BLOCKED** |
| C-05 | State itinerary approval alert | Manual (`/tamil-nadu/itineraries/...`) | Shows `TENTATIVE` badge + provisional notice (until approved via Step 120 MFA RPC). | **BLOCKED** |
| C-06 | Search & filters | Manual (`/search`) | Keyword, category, difficulty, and state filters return matching trips; no console errors. | **BLOCKED** |
| C-07 | Login, registration, session persistence, logout | Manual | Email/password sign-up/login/reset work; session persists across refresh; logout clears session & redirects cleanly. | **BLOCKED** |
| C-08 | Google OAuth round-trip | Manual (after Staging Auth URL allow-list) | Redirects back to Preview origin (never `localhost` or Production), hydrates profile & `/my-bookings`. | **BLOCKED** |
| C-09 | Standard & campaign enquiry forms | Manual (`kudremukh`, `gokarna-beachside-new-year-2027`) | Server quote matches UI price; With/Without Transport persists; duplicate submit is idempotent; coupon validation rejects invalid codes. | **BLOCKED** |
| C-10 | Review submission & public visibility | Manual (submit → admin approve → check home + trek page) | Approved + consented review appears on homepage AND exact selected trek page only (never unrelated treks). | **BLOCKED** |
| C-11 | WhatsApp & phone contact links | Manual across Hero, Navbar, Footer, CTABanner, WhatsAppFloat | Every business link uses `+91 91878 76375`, `tel:+919187876375`, `https://wa.me/919187876375`; zero `9902704361`. | **BLOCKED** |
| C-12 | Mobile responsiveness (`360–390px`, `430px`, `768px`, `1440px`) | Real phone + Edge emulation | `0 px` horizontal overflow; sticky nav clears headers; modals scrollable. | **BLOCKED** |

---

## 2. Admin Experience Suite

| ID | Scenario | Expected Result | Live Staging Status |
| --- | --- | --- | :---: |
| A-01 | Admin login + MFA (`aal2`) step-up | Rejects non-admin accounts; prompts MFA before privileged actions. | **BLOCKED** |
| A-02 | RBAC isolation (`AnnouncementManager`, `TamilNaduTourismView`, `MessagesView`, `PlanningRequestsView`, `ReviewModerationView`) | Read-only roles cannot mutate/publish; buttons disabled/hidden with notice. | **BLOCKED** |
| A-03 | Trip Status / Price / Itinerary Skandagiri lock | Attempting to set `skandagiri` to `booking_open`, `published`, or `available` fails with owner-lock error. | **BLOCKED** |
| A-04 | Catalogue & pricing edits (active trek) | Authorized editor updates price/variant atomically (`Step 111`) with audit history entry. | **BLOCKED** |
| A-05 | Announcement & campaign management | Create/toggle announcement with `cms.publish`; expired campaign hides automatically. | **BLOCKED** |
| A-06 | Booking management & emails | Status transition triggers email containing `+91 91878 76375`; refund/cancellation preserves audit log. | **BLOCKED** |
| A-07 | State itinerary approval (`Step 120` optional) | Only `cms.publish` + `aal2` flips `tentative` → `confirmed`; `audit_log` records actor & reason. | **BLOCKED** |
| A-08 | Audit logs & Google Workspace scope check | Every privileged action appears in `audit_log`; `ops_check_google_integration` never leaks secrets. | **BLOCKED** |

---

## 3. Security Suite

| ID | Scenario | Expected Result | Live Staging Status |
| --- | --- | --- | :---: |
| S-01 | Unauthorized direct access (`/control-room`, `/trek-lead`) | Redirects to login; zero admin data fetched without session. | **BLOCKED** |
| S-02 | Role escalation attempt (customer JWT calls admin RPC) | Denied with HTTP `403` / SQL `42501`. | **BLOCKED** |
| S-03 | Direct Skandagiri RPC bypass (`customer_submit_booking_enquiry`) | Rejected with SQL `22023` (`Coming Soon`) once `04` + `114` are installed. | **BLOCKED** |
| S-04 | Direct payment prepare bypass (`svc_payment_prepare_order`) | Revoked from `anon`/`authenticated`; returns `trek_not_bookable` for `coming_soon` treks. | **BLOCKED** |
| S-05 | RLS verification (`booking_enquiries`, `profiles`, `coupons`, `accommodations`, `site_regional_festivals`) | Cross-user reads return `0` rows; unverified accommodations hidden; direct anon writes blocked. | **BLOCKED** |
| S-06 | Input validation & XSS probes | `<script>`/`javascript:` rejected in forms, social URLs, festival names, review text. | **BLOCKED** |
| S-07 | Rate limiting & duplicate-submit idempotency | Reused `client_request_id` returns existing enquiry without duplicating row. | **BLOCKED** |
| S-08 | Session expiration & cookie/storage hygiene | Expired token forces re-auth; zero service-role keys or secrets in browser bundle/Network tab. | **BLOCKED** |
| S-09 | Sensitive data exposure (`health.json`, errors, `logger.js`) | Zero stack traces, SQL errors, PII, emails, or tokens in responses or logs. | **BLOCKED** |

---

## 4. SEO, Performance & Accessibility Suite

| ID | Scenario | Expected Result | Live Staging Status |
| --- | --- | --- | :---: |
| P-01 | View-source metadata on `/`, `/experiences/kudremukh`, `/experiences/skandagiri`, 1 state itinerary | Unique `<title>`, complete non-truncated description, single canonical, `<h1>` count = `1`. | **BLOCKED** |
| P-02 | `/sitemap.xml` & `/robots.txt` | HTTP `200`, `217` URLs, valid XML, staff portals disallowed, customer routes crawlable w/ `X-Robots-Tag: noindex`. | **BLOCKED** |
| P-03 | JSON-LD `TravelAgency` | `"telephone": "+91-9187876375"`, `sameAs` includes Instagram & LinkedIn. | **BLOCKED** |
| P-04 | Open Graph previews | No `logo.png` fallback on trek/state pages; external Wikimedia images load HTTP `200`. | **BLOCKED** |
| P-05 | True 404 vs soft-404 | `/nonexistent-page` returns HTTP `404`; record `/experiences/nonexistent-slug` status (`EH-03`). | **BLOCKED** |
| P-06 | Core Web Vitals (Lighthouse mobile & desktop on Preview) | Record real LCP (target `<2.5s`), CLS (`<0.1`), INP (`<200ms`), verify Kudremukh hero downloads `~65 KB` once on mobile (`EH-05`). | **BLOCKED** |
| P-07 | Accessibility (keyboard nav, focus trap, contrast, alt text, ARIA) | All interactive controls keyboard-reachable, modal focus managed, `missingImgAlt = 0`. | **BLOCKED** |

### Reusable Automated Commands Against Staging URL (Owner Runs After Deploy)
```powershell
# Substitute actual Vercel Preview URL once deployed:
$env:BASE_URL = 'https://staging.antharikshatrekkers.com'
curl.exe -sI "$env:BASE_URL/health.json"
curl.exe -sI "$env:BASE_URL/robots.txt"
curl.exe -sI "$env:BASE_URL/sitemap.xml"
curl.exe -sI "$env:BASE_URL/nonexistent-page-check"   # expect HTTP 404
curl.exe -sI "$env:BASE_URL/control-room"             # expect X-Robots-Tag: noindex, nofollow
```
*(Do not run destructive booking/auth probes against Production.)*
