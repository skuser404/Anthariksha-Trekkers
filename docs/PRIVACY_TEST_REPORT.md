# Privacy & Compliance Verification Report

**Test Date:** 2026-11-26  
**Build Verified:** `npm run build` (`vite v5.4.21`) succeeded in `12.67s`, `1979` modules transformed.  
**Browser Runtime Verified:** Microsoft Edge Headless CDP (`http://127.0.0.1:4175` preview server) — **0 console errors**, **0 page exceptions**.

---

## 1. Automated Browser Checks (Passed)

1. **Cookie Consent Banner & Footer Links (`/`, `1440px` & `390px`):**
   - Initial banner rendered cleanly with `Accept All`, `Reject Optional`, and `Customize Preferences`.
   - Footer `<nav>` links rendered for `Privacy Policy`, `Terms & Conditions`, `Refund Policy`, `Cookie Policy`, `Data Protection`, `Subprocessors`, `Privacy Dashboard`, `Unsubscribe`, `Cookie Settings`, and `Safety Guidelines`.
   - Mobile `390px` viewport horizontal overflow: `0px`.
2. **Real Script & Google Maps Embed Blocking (`/contact`):**
   - **Pre-consent:** `iframeCount === 0`, Privacy Guard card (`Interactive map blocked until Functional consent`) shown, external directions link accessible.
   - **After `Reject Optional`:** `anth:consent:v1` saved `{ necessary: true, functional: false, analytics: false, marketing: false, policyVersion: "2026-11-26.v1", action: "reject_optional" }`; `iframeCount` remained `0`.
   - **After Footer `Cookie Settings` -> enabling `Functional Preferences` -> `Save Preferences`:** accessible dialog opened and saved; Google Maps `<iframe>` mounted dynamically (`iframeCount === 1`).
3. **Public Legal Documents (`1440px` & `390px`):**
   - `/privacy-policy` -> `Privacy Policy`, mobile overflow `0px`.
   - `/terms-and-conditions` -> `Terms & Conditions`, mobile overflow `0px`.
   - `/refund-policy` -> `Refund & Cancellation Policy`, mobile overflow `0px`.
   - `/cookie-policy` -> `Cookie Policy`, mobile overflow `0px`.
   - `/data-protection` -> `Data Protection & Retention Policy`, mobile overflow `0px`.
   - `/subprocessors` -> `Subprocessor Register`, mobile overflow `0px`.
4. **Registration Terms, Age Gate & Optional Marketing (`/register`):**
   - Verified `termsChecked === false`, `adultChecked === false`, `minorChecked === false`, `marketingCheckedCount === 0` on load.
   - Submitting without age/legal checks displayed required validation errors (`Please select your age category` + `accept the Terms`).
   - Selecting `I am under 18 years old` rendered the guardian authorization notice (`Parent / Guardian Consent Required`) and disabled `"Create account"`.
5. **Unsubscribe & Protected Dashboard Routing:**
   - `/unsubscribe` rendered `"Unsubscribe from marketing"` on mobile (`390px` overflow `0px`).
   - Unauthenticated access to `/account/privacy` redirected safely to `/login`.

## 2. Live Supabase Anon REST Probes (`nyeuhreixmpajemmhhwb`)

- `profiles`: HTTP `200`, `0` rows returned (RLS active).
- `bookings`: HTTP `200`, `0` rows returned (RLS active).
- `coupons`, `privacy_requests`, `user_legal_acceptances`, `user_marketing_preferences`, `guardian_consents`: HTTP `404` (`PGRST205` — expected until owner approves and executes Stage 3 & Stage 4 SQL migrations).

## 3. Not Tested End-to-End Against Live DB (Blocked Pending Owner SQL Approval)

- Server-side `privacy_requests`, `user_legal_acceptances`, `user_marketing_preferences`, `guardian_consents`, `marketing_suppression_list`, `unsubscribe_marketing_email()`, and `export_my_data()` writes/reads await applying [`20261126_stage4_privacy_consent_compliance.sql`](../supabase/migrations/20261126_stage4_privacy_consent_compliance.sql).
- Stage 3 `preview_booking_pricing` / `submit_booking_with_coupon` and Google OAuth round-trip await Stage 3 SQL execution and Google Cloud OAuth configuration.

## 4. Visual Evidence Captures

- [`docs/reviews/redesign/privacy/home-cookie-banner.png`](./reviews/redesign/privacy/home-cookie-banner.png)
- [`docs/reviews/redesign/privacy/contact-blocked.png`](./reviews/redesign/privacy/contact-blocked.png)
- [`docs/reviews/redesign/privacy/contact-map-enabled.png`](./reviews/redesign/privacy/contact-map-enabled.png)
- [`docs/reviews/redesign/privacy/privacy-policy.png`](./reviews/redesign/privacy/privacy-policy.png)
- [`docs/reviews/redesign/privacy/register-compliance.png`](./reviews/redesign/privacy/register-compliance.png)
