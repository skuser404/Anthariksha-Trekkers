# 248 — Functional Regression and Accessibility Report

- **Date:** 2026-12-26 IST
- **Environment:** Local `dist/` built via `npm.cmd run build:staging` (`26.08s`, `2,185` modules, `217` prerendered pages, `217` sitemap URLs) + real headless Edge CDP.
- **Honest Scope:** These results verify **local code and built `dist/`**. Authenticated live Staging journeys (real customer Google OAuth login, live DB persistence, Admin AAL2 MFA writes) remain **unverified** until owner SQL & Staging deployment proceed.

---

## 1. Automated Quality Gate Execution (Fresh Run — 2026-12-26)

`npm.cmd run quality:gate` → **`QUALITY_GATE SUMMARY: total=71 pass=71 fail=0 skip=0`** (`exit 0`)

Key domain suites verified in this exact run:
- **Security & Hygiene:** `scan:secrets`, `validate:sql`, `check_rpc_contracts`, `audit_platform_health`, `test_security.mjs`, `test_sqli_and_rls.mjs`, `test_phase2_tech_security.mjs`, `test_iam.mjs`, `test_security_mascot_seasonal_protection.mjs`, `test_security_remediation_sprint.mjs` — **all PASS**.
- **Customer & Public Flows:** `test_site.mjs`, `test_route_crawler.mjs`, `test_explore_navigation_e2e.mjs` (real Edge CDP, **`8/8 PASS`**, `15.9s`), `test_destination_explorer.mjs`, `test_phase2_trek_discovery.mjs`, `test_mobile_and_ui_redesign.mjs`, `test_modal_nav_and_catalogue.mjs`, `test_responsive_overlay_sequencing.mjs` (**`4/4 PASS`**).
- **Booking, Payments, Coupons & Integrity:** `test_booking_consent_hardening.mjs`, `test_booking_payment_journey.mjs`, `test_booking_ticketing.mjs`, `test_campaign_packages.mjs`, `test_catalogue_coupons_campaigns.mjs`, `test_itinerary_and_coupon.mjs`, `test_payment_gateway.mjs`, `test_kyatanamakki_ny27_static.mjs`, `test_ny27_static_availability.mjs`, `test_ny27_variants_certificates_batches.mjs`.
- **Reviews & Consent:** `test_review_moderation.mjs`, `test_enterprise_review_system.mjs`, `test_phase4_open_reviews.mjs`, `test_phase11_reviews_and_group_photos.mjs`, `test_reviews_routes_transport.mjs`, `test_master_repair_suite.mjs`.
- **Festivals, Themes & Itinerary Approval:** `test_itinerary_approval_alert.mjs` (**`8/8 PASS`**), `test_regional_festival_engine.mjs` (**`10/10 PASS`**), `test_festival_scenes.mjs`, `test_seasonal_experience_engine.mjs`, `test_theme_scheduler.mjs`, `test_phase13_christmas_announcements.mjs`.
- **Admin, Operations, Comms & SEO:** `test_admin_catalogue_and_pricing.mjs`, `test_admin_control_room_scroll.mjs`, `test_email_and_leads.mjs`, `test_whatsapp_messaging.mjs`, `test_phase5_trek_lead_suite.mjs`, `test_phase6_group_email_booking_invoices.mjs`, `test_phase7_certificate_batches.mjs`, `test_seo_42.mjs` (`dist`), `test_seo_content.mjs`, `test_seo_performance.mjs`, `test_seo_sitemap.mjs`, `test_seo_sprint_a.mjs`, `test_seo_sprint_b1.mjs`.

*(Note: `test_admin_control_room_scroll.mjs` + all RBAC suites verified cleanly after adding `ADM-RBAC-03` guards to `AnnouncementManager.jsx`.)*

---

## 2. Responsive & Multi-Viewport Verification (Headless Edge, Local `dist/`)

| Viewport | Horizontal Overflow | `ContactUsFloat` vs `CountdownPill` | `ContactUsFloat` vs `MobileBottomNav` | Default Region |
| --- | :---: | :---: | :---: | :---: |
| `320 × 720` | `0 px` | `0 px²` (`33 px` gap) | `0 px²` | `ALL_INDIA` |
| `360 × 800` | `0 px` | `0 px²` (`52 px` gap) | `0 px²` | `ALL_INDIA` |
| `390 × 844` | `0 px` | `0 px²` (`68 px` gap) | `0 px²` (`13 px` gap) | `ALL_INDIA` |
| `430 × 932` | `0 px` | `0 px²` | `0 px²` | `ALL_INDIA` |
| `768 × 1024` | `0 px` | `0 px²` | N/A (desktop nav) | `ALL_INDIA` |
| `1440 × 900` | `0 px` | `0 px²` | N/A (desktop nav) | `ALL_INDIA` |

Screenshots captured in `docs/implementation/evidence/` (`243_first_visit_xmas_popup_390.png`, `243_home_320..1440.png`, `243_state_itinerary_tn_1440.png`).

---

## 3. Accessibility & UX Verification Checklist

| Area | Status | Evidence |
| --- | :---: | --- |
| Semantic `<h1>` hierarchy (exactly 1 `<h1>` per page) | **PASS** | `217/217` prerendered HTML pages (`pagesWithH1NotOne = 0`). |
| Image `alt` attributes | **PASS** | `0` `<img>` missing `alt` across `217` HTML pages. |
| Mobile touch targets (`ContactUsFloat`) | **PASS** | `44 × 44 px` circular mobile FAB (`h-11 w-11`) with `aria-label` & `title`. |
| Keyboard Escape / focus trap / scroll lock (`Modal`, `AnnouncementBanner`, `RightAlertDrawer`) | **PASS** | `registerOverlayLayer({ trapTab: true, onEscape })` + `restoreFocusSafely`. |
| Screen-reader safety for typewriter greeting (`FestivalGreetingRotator`) | **PASS** | `aria-live="off"` on animated characters + `.sr-only` static full greeting + Pause/Play & Prev/Next controls. |
| Reduced motion (`prefers-reduced-motion`) | **PASS** | `useReducedMotion()` respected in `AnnouncementBanner`, `Modal`, `FestivalGreetingRotator`; `.fx-typewriter-cursor` gated under `@media (prefers-reduced-motion: no-preference)`. |
| Non-intrusive Itinerary Approval Alert | **PASS** | `role="note"`, zero buttons/links/dismiss/modals/emojis on `TrekItineraryPage`, `GokarnaNewYearPage`, and `StateItineraryDetailPage`. |
| Cookie Consent non-destructive overlay coordination | **PASS** | Equal-prominence `Reject non-essential` / `Accept all`; pauses only while promo modal is open and reappears cleanly upon dismiss. |
| Color theme & brand consistency | **PASS** | Forest green / sand / amber brand palette preserved; dark Admin UI uses high-contrast `cream`/`amber-100` tokens. |
| Screen-reader live NVDA/VoiceOver manual check & real physical phone keyboard check | **UNVERIFIED** | Recommended during live Staging QA. |

---

## 4. Edge-Case Coverage

- **Invalid/unknown URLs:** Client renders Not Found experience with `noindex`; server HTTP status code soft-404 fix tracked under `EH-03`.
- **Coming Soon (`skandagiri`):** `dist/experiences/skandagiri.html` + live DOM render `"Opening Soon"` (`disabled: true`), zero `₹1,899`, zero `"Year-round"`.
- **Missing optional DB tables (`site_regional_festivals` SQL `119`, `admin_set_state_itinerary_status` SQL `120`):** Graceful fallback with honest status badges/toasts — zero white-screen crashes.
- **Live authenticated journeys (Customer OAuth, Admin MFA, DB error/timeout on live Supabase):** Marked **UNVERIFIED (Live Staging)** pending deployment.
