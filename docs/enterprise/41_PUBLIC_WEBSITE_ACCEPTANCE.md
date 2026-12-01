# Public Website & Customer Flows Acceptance Report (E9) — Anthariksha Trekkers

**Verification Date:** 2026-11-27  
**Preview Environment Tested:** `vite preview --mode staging --port 4175` (`http://localhost:4175`) wired cleanly to Staging `uygidabjpzbcmmgwnrku`  
**Status:** **STATIC & CONSENT/ROUTING QA VERIFIED IN BROWSER / LIVE DB-DEPENDENT ACCOUNT & BOOKING FLOWS PENDING E5**  

---

## 1. Live Headless Browser Smoke Verification (`http://localhost:4175`)

Verified via Chromium browser automation (`visited_origins: http://localhost:4175`, `blocked_origins: none`):

| Area / Route | Outcome | Observed Evidence |
|---|---|---|
| **Visual Theme & Typography (`/`)** | **PASS** | Warm off-white background (`bg-mist-50`) + deep forest-green accents (`#14251E` / `#315B43`); `Fraunces` display & `Manrope` sans webfonts loaded cleanly; header (`1272x72.8`) & footer (`1272x729.95`) rendered cleanly. |
| **Responsive Layout (`1280x800` & `375x812`)** | **PASS** | `0` horizontal overflow on Desktop (`html/body width = 1272px`) and Mobile `375x812` (`width = 367.2px <= 375px`); mobile menu button (`40x40`) toggled `"Site menu"` cleanly on `/` and `/destinations`. |
| **Media & Performance Loading** | **PASS** | `14/14` initial image requests returned `HTTP 200` with `0` failed image requests; off-screen trek card images lazy-loaded smoothly on scroll. |
| **Cookie Banner & Map Consent Gate (`/`, `/contact`)** | **PASS** | Banner displayed `Reject Optional`, `Customize Preferences`, and `Accept All`. On `/contact` before consent, `iframeCount = 0` and `"Privacy Guard Active / Interactive map blocked until Functional consent"` rendered; after `Accept All`, Google Maps `<iframe>` rendered visibly (`604x280`). |
| **Core Public Routes (`200 OK`, zero white-screen crashes)** | **PASS** | Verified `/`, `/destinations` (`107 destinations found`), `/search` (`23 experiences found`), `/pricing`, `/faq`, `/about`, `/privacy-policy`, `/login`, `/unsubscribe`. *(Note: `/about` counter labels show `0` until scrolled into view / hydrated.)* |
| **Protected Customer Route (`/profile` signed out)** | **PASS** | Cleanly redirected unauthenticated navigation from `/profile` to `/login`. |
| **Admin Route Isolation (`/control-room` signed out)** | **PASS** | Rendered `"Control Room / Restricted access"` login gate with lockout/inactivity protections and zero unauthenticated admin bypass. |
| **Network Origin Check** | **PASS** | Every backend call targeted `https://uygidabjpzbcmmgwnrku.supabase.co` (**zero calls to Production**); `404` (`PGRST205`) table-missing responses match expected pre-E5 Staging DB state cleanly with static graceful fallbacks. |

---

## 2. Code-Level Customer Flow Verification (`Pending E5 Live Execution`)

| Domain | Files Audited & Implemented Controls | What Requires E5 Live Execution Before Acceptance |
|---|---|---|
| **Authentication & OAuth** | `src/lib/auth.js`, `AccountPages.jsx`: email signup/login, forgot password, recovery mode, PKCE `?code=` exchange, `/auth/v1/settings` Google availability check (`external.google = true` confirmed on `uygidabjpzbcmmgwnrku`). | Live user signup, login, password reset email delivery, session expiry, and Google OAuth redirect roundtrip on Staging. |
| **Customer Profile & Bookings** | `ProfilePage.jsx`, `MyBookingsPage.jsx`, `customer.js`: edits customer fields while Stage 3 `trg_profiles_guard` locks `role`, `account_status`, `email`; reads owned bookings cleanly (`bookings_self_select`). | Live profile update & cross-user ownership denial verification against Staging Postgres. |
| **Booking, Pricing & Coupons** | `BookingModal.jsx`, `pricing.js`: integer-paise (`inrToPaise`, `formatPaise`), `validateCouponServer` (`preview_booking_pricing`), `submitBookingRequest` (`submit_booking_with_coupon` with idempotent `client_request_id`), WhatsApp enquiry handoff (**no fabricated payment gateway**). | Live coupon tests (percentage, fixed, expired, min-amount, usage_limit, concurrent submit, invalid coupon) after E5. |
| **Privacy, Consent & Accessibility** | `PrivacyDashboardPage.jsx`, `UnsubscribePage.jsx`, `consent.js`, `privacy.js`, `LegalPages.jsx`, `AppRouter.jsx` (`MotionConfig reducedMotion="user"`), `index.css`. | Live DB writes for `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `privacy_requests`, and `export_my_data()` RPC after E5. |
