# Anthariksha Trekkers — Stage 3 Completion Report
**Authentication (Google OAuth + Email/Password) · Customer Profile · My Bookings · Discount Coupons & Checkout Pricing**

| | |
|---|---|
| **Project** | Anthariksha Trekkers (`nyeuhreixmpajemmhhwb`) |
| **Stage** | Stage 3 — Customer Account, Bookings, Coupons & Security |
| **Date** | 26 November 2026 |
| **Admin Scope** | Untouched (`src/admin/**` preserved intact) |
| **Git State** | Uncommitted and unpushed; `.env.local` preserved & git-ignored (`.gitignore:5`) |

---

## 1. Google OAuth & Environment Configuration (`Modules 1 & 13`)

### 1.1 Implementation Status
- Added live Supabase Auth provider detection (`useAuthProviders()` inspecting `${VITE_SUPABASE_URL}/auth/v1/settings` alongside optional `VITE_GOOGLE_AUTH_ENABLED`) and genuine PKCE OAuth entry (`signInWithGoogle()`) in [src/lib/auth.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/auth.js).
- Wired Google OAuth callback PKCE exchange (`?code=`) and `error_description` handling on `/login` & `/register` in [AccountPages.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/AccountPages.jsx).
- **Honest Live Status:** Live `GET /auth/v1/settings` on `nyeuhreixmpajemmhhwb` reports `external.email = true` and `external.google = false`. Because Google OAuth is **not yet activated** on Supabase, `/login` does **not** render a fake clickable Google button; instead, it renders an informational notice until Google credentials are configured server-side in Supabase (at which point the button enables automatically).
- Added `<ProtectedCustomerRoute>` in [src/app/AppRouter.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/app/AppRouter.jsx) guarding `/profile` and `/my-bookings` (`Navigate` to `/login` preserving `state.from`).

### 1.2 Environment Variables & Google Cloud / Supabase Setup Guide
- Updated [`.env.example`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/.env.example) with `VITE_SUPABASE_URL=`, `VITE_SUPABASE_ANON_KEY=`, and `VITE_GOOGLE_AUTH_ENABLED=false` (`.env.local` contains only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, preserved untouched).
- **Google Cloud Secret Security:** Google OAuth Client Secret must **NEVER** appear in `.env.local`, `.env.example`, `VITE_*` variables, or browser code.
- **Exact Owner Setup Steps to Activate Google Login:**
  1. **Google Cloud Console → APIs & Services → Credentials → Create OAuth 2.0 Client ID** (`Web application`):
     - **Authorized JavaScript origins:** `http://localhost:5173` (and your production domain).
     - **Authorized redirect URI:** `https://nyeuhreixmpajemmhhwb.supabase.co/auth/v1/callback`
     - Copy **Client ID** and **Client Secret**.
  2. **Supabase Dashboard (`nyeuhreixmpajemmhhwb`) → Authentication → Sign In / Providers → Google:**
     - Enable Google provider, paste **Client ID** and **Client Secret** server-side, and save.
  3. **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs:**
     - Add `http://localhost:5173/login`, `http://localhost:5173/login?mode=recovery`, and production `https://<your-domain>/login`.

---

## 2. Customer Profile Dropdown & `/profile` Page (`Modules 2 & 3`)

- **Profile Dropdown ([ProfileMenu.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/ProfileMenu.jsx) & [MainHeader.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/MainHeader.jsx)):**
  - Displays circular Google avatar photo (with `referrerPolicy="no-referrer"` + graceful image error fallback) or forest-green initials bubble, shortened display name, and animated chevron.
  - Forest-green (`#14251E`) & cream header showing avatar, full name, and email; WAI-ARIA menu links for **My Profile** (`/profile`), **My Bookings** (`/my-bookings`), **Wishlist** (`/wishlist`), **Browse Experiences** (`/experiences`), and **Sign Out**; supports click-outside, `Escape` focus return, ArrowUp/ArrowDown/Home/End, and mobile drawer quick actions.
- **My Profile Page ([ProfilePage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/ProfilePage.jsx) & [customer.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/customer.js)):**
  - Protected `/profile` route displaying avatar, Full Name, Email, Phone Number, Date of Birth (if provided), Gender (optional), Auth Provider (`Google OAuth` / `Email & Password`), Account Created Date, and Account Status.
  - Edit form with client validation (`Update Profile`, `Save Changes`, `Cancel`), self-scoped DB save (`profiles.eq('id', user.id)` + auth metadata sync), and `Change Password` form when password sign-in is supported.

---

## 3. My Bookings (`/my-bookings`) & Checkout Coupon Integration (`Modules 4–10`)

- **My Bookings ([MyBookingsPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/MyBookingsPage.jsx)):**
  - Protected `/my-bookings` route querying real `public.bookings` rows owned strictly by `user.id` (never fabricating rows or showing other users' bookings).
  - Organizes bookings into **Upcoming Bookings**, **Pending Bookings** (`new` / `contacted`), **Completed Bookings**, and **Cancelled Bookings**.
  - Cards show trek photo & title, booking reference (`booking_ref`), created & departure dates, participant count, customer name, honest booking + payment status badges (`Pending Review` / `WhatsApp Enquiry (Not Paid)`), original subtotal, coupon discount, final payable amount, and **View Details** modal + WhatsApp/Call coordinator support.
  - Empty state: `"You haven't booked any adventures yet."` with CTA **`Explore Treks`** -> `/experiences`.
- **Checkout Price Breakdown & Coupons ([BookingModal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx), [pricing.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/pricing.js)):**
  - Exact integer-paise arithmetic (`inrToPaise`, `formatPaise`) with live `BOOKING SUMMARY` (Trek, Price per person, Participants, Subtotal, Coupon, Discount, Final Amount) updating immediately on participant +/- changes, coupon application, and coupon removal.
  - Validates coupons strictly on the server via `supabase.rpc('preview_booking_pricing', ...)` (`Invalid coupon code.`, `Coupon expired.`, `Minimum booking amount not reached.`, `Coupon not applicable to this trek.`, `Usage limit reached.`, `Coupon applied successfully.`), never trusting client prices or silently allowing fake discounts.
  - Submits enquiries atomically via `submit_booking_with_coupon` (locking the coupon row `FOR UPDATE`, guarding idempotency with `client_request_id`, recording `coupon_redemptions`), while preserving the existing WhatsApp hand-off (`wa.me/919902704361`) and honest non-paid/enquiry disclosure.
  - **No Sample Coupons Auto-Activated:** Zero coupons (`TREK10`, `TREK20`, `WELCOME15`, `ADVENTURE500`) were activated in the database per project rules.

---

## 4. Additive Database Migration Prepared (`Module 9`)

- Authored complete additive, idempotent SQL migration: [`supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql).
  - **`public.profiles`:** Additive columns `full_name`, `avatar_url`, `phone`, `date_of_birth`, `gender`, `auth_provider`, `account_status`, `updated_at`; updated `handle_new_user()` trigger; `fn_profiles_guard()` locking `role`, `account_status`, and `email` from non-admin modification; `profiles_self_insert` & `profiles_self_update` RLS policies (`(select auth.uid()) = id`).
  - **`public.coupons` & `public.coupon_redemptions`:** Full discount rules (`percentage`/`fixed` integer paise, min booking paise, max cap paise, `starts_at`/`expires_at`, global & per-user limits, category/destination eligibility arrays, `is_active` defaulting `false`), unique per-booking redemption audit ledger, strict RLS.
  - **`public.bookings`:** Additive `user_id`, `booking_ref`, `client_request_id` idempotency index, `category`, `currency`, `unit_price_paise`, `subtotal_paise`, `coupon_id`, `coupon_code`, `discount_paise`, `final_amount_paise`, `payment_status`; `bookings_self_select` RLS (`(select auth.uid()) = user_id`); `fn_bookings_guard()` protecting direct inserts against status/discount/user spoofing.
  - **Authoritative Server RPCs:** `preview_booking_pricing(...)` and `submit_booking_with_coupon(...)` (`SECURITY DEFINER`, pinned `search_path = public`, `FOR UPDATE` coupon locking).
- **Important Pending Action:** When MCP attempted `apply_migration`, the confirmation prompt was auto-cancelled (`"The client cancelled this confirmation 0.2 s after it was sent. Nothing was run."`), leaving `stage3RpcStatus: 404` on `nyeuhreixmpajemmhhwb`. Run [`20261126_stage3_profiles_bookings_coupons.sql`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql) once in Supabase Dashboard → SQL Editor to activate live coupon validation, extended profile DB columns, and `My Bookings` history persistence.

---

## 5. Build, Security & Verification Results (`Module 12`)

- **`npm run build`:** Passed cleanly (`1970 modules transformed`, built in `18.28s`; `ProfilePage` `13.56 kB`, `MyBookingsPage` `13.10 kB`, `index` `208.53 kB` / `63.85 kB` gzip).
- **Live Anon RLS & Auth Probes (`stage3-verify.cjs`):**
  - `GET /rest/v1/profiles?select=id` (anon): `200`, `0` rows returned (RLS blocks unauthenticated reads).
  - `GET /rest/v1/bookings?select=id` (anon): `200`, `0` rows returned (RLS blocks unauthenticated reads).
  - `googleProviderEnabled: false`, `emailProviderEnabled: true`, `stage3RpcStatus: 404` (pre-migration).
- **Browser Functional & Responsive Verification (Headless Edge on `vite preview`):**
  - Unauthenticated `/profile` and `/my-bookings` both redirected cleanly to `/login` (`"Welcome back"`).
  - Booking Modal checkout on `/experiences/kudremukh` computed `2` participants = `₹8,998` and immediately recalculated `3` participants = `₹13,497` with zero overflow on `1440px` desktop and `390px` mobile.
  - Submitting invalid coupon `BADCODE99` returned honest server-status feedback (`"Coupon service requires running the Stage 3 SQL migration in Supabase."`) without altering payable total.
  - `0` console errors, `0` uncaught exceptions, `0` failed local requests.
- **Screenshots (`docs/reviews/redesign/stage3/`):**
  - `01-stage3-booking-checkout-desktop.png`, `02-stage3-booking-checkout-mobile-390.png`, `03-stage3-protected-redirect-login.png` visually inspected and verified.
