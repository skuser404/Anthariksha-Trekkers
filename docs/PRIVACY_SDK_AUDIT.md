# Privacy SDK & Third-Party Tracker Audit

**Audit Date:** 2026-11-26  
**Scope:** [`package.json`](../package.json), [`index.html`](../index.html), [`vercel.json`](../vercel.json), and `src/**`  

## 1. Installed Packages & Script Tags Inspected
- **Observed dependencies:** `react`, `react-dom`, `react-router-dom`, `framer-motion`, `lenis`, `lucide-react`, `@supabase/supabase-js`.
- **Analytics / Advertising / Replay SDKs checked:** Google Analytics (`gtag` / `googletagmanager`), Meta Pixel (`fbq`), PostHog, Mixpanel, Amplitude, Hotjar, Microsoft Clarity, Sentry, OpenAI, Anthropic, Gemini — **NONE PRESENT**.

## 2. Active External Services Inventory

| Service / SDK | Purpose | Personal Data Touched | Storage / Cookies | Consent Category | Pre-Consent Status | Implementation Control |
|---|---|---|---|---|---|---|
| `@supabase/supabase-js` | Customer auth, catalogue reads, booking/contact submits | Session JWT, email, profile, bookings | `localStorage` (`anth-auth`) | Strictly Necessary | Active (Required) | RLS + `fn_profiles_guard` + `fn_bookings_guard` |
| Customer Local Storage (`anth-wishlist`, `anth:consent:v1`) | Device wishlist & saved privacy banner preference | Saved trek slugs, category flags | `localStorage` | Strictly Necessary | Active (Required) | Managed cleanly by `wishlist.js` & `consent.js` |
| Google Maps `<iframe>` ([`ContactSection.jsx`](../src/components/ContactSection.jsx)) | Interactive office map on `/contact` | Visitor IP, HTTP headers, Google cookies when rendered | Third-party Google cookies | Functional Preferences | **Blocked** | Gated via `useCookieConsent().hasFunctional` |
| Google Fonts (`fonts.googleapis.com`) & Drive Media | Display typography (`Fraunces`, `Manrope`) & public images | Standard browser IP / User-Agent headers | HTTP cache | Infrastructure / Public CDN | Documented in Cookie/Subprocessor notices | `referrerPolicy="no-referrer"` on Drive thumbnails |
| WhatsApp Handoff (`wa.me`) | Outbound customer-initiated trek chat | Only what user types in WhatsApp | None on site | Customer-initiated action | Triggered only on user click | Never auto-opened pre-interaction |
| Optional Analytics / Marketing Trackers | Future aggregated analytics / campaigns | None today | None | Analytics / Marketing | **Disabled / Not installed** | Must use `runWithConsent(category, fn)` in `consent.js` |

## 3. Legacy Code Note
- [`src/components/ParallaxBreak.jsx`](../src/components/ParallaxBreak.jsx) (an unimported legacy file) references a `genspark.ai` poster image URL; it is not mounted or imported anywhere in the active application bundle.
