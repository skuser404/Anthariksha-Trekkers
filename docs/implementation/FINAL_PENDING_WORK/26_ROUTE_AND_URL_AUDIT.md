# 26 — Complete Route, URL, Redirect & SEO Audit

**Date:** 2026-12-20  
**Sources Cross-Checked:** `src/app/AppRouter.jsx`, `src/App.jsx`, `src/config/seoRoutes.js`, `public/robots.txt`, `vercel.json`, `scripts/sitemap.mjs`, `scripts/prerender.mjs`.  
**Baseline SEO Suite:** `node scripts/test_seo_sitemap.mjs` passed **16 / 16** tests; `npm.cmd run build:staging` generated **250** prerendered routes and `dist/sitemap.xml`.

---

## 1. Public Storefront Routes (`src/app/AppRouter.jsx`)

| Route Pattern | Component | Indexing Rule (`seoRoutes.js`) | Notes / Navigation Observations |
|---|---|---|---|
| `/` | `HomePage` | Indexable (canonical `https://antharikshatrekkers.com/`) | Displays featured treks, explorer, campaigns, festival scenes |
| `/experiences`, `/experiences/:slug` | `ExperiencesPage` + optional `ExperienceModalOverlay` | Indexable (valid slug `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`) | **BUG FOUND:** `routeBoundaryKey = displayLocation.pathname` causes `PublicErrorBoundary` remount when closing modal without `backgroundLocation`; `HomestaysPage.jsx:299` omits `experienceModalLinkState` |
| `/destinations`, `/destinations/:placeId` | `DestinationsPage` | Indexable (`placeId` slug pattern) | Geographic explorer (India + International) |
| `/explore` | `ExplorePage` | Indexable | Explorer categories & guidelines anchor (`#guidelines`) |
| `/packages` | `PackagesPage` | Indexable | Tour & trek package listings |
| `/homestays` | `HomestaysPage` | Indexable | Homestay experiences (**link at L299 needs modal state**) |
| `/pricing` | `PricingPage` | Indexable | Tariff comparison matrix |
| `/offers` | `OffersPage` | Indexable | Seasonal deals & promo overview |
| `/new-year-gokarna-2027` | `GokarnaNewYearPage` | Indexable | NY27 Gokarna campaign landing page |
| `/gallery` | `GalleryPage` | Indexable | Expedition photography & group photos |
| `/faq` | `FaqPage` | Indexable | FAQ accumulator |
| `/about` | `AboutPage` | Indexable | Company overview & leadership |
| `/contact` | `ContactPage` | Indexable | Enquiry form & consent-gated Google Map |

---

## 2. State Tourism Routes (Preserved SEO Hierarchy)

| State | Landing Route | Sub-Routes | Indexing |
|---|---|---|---|
| Tamil Nadu (`TN`) | `/tamil-nadu` | `/tamil-nadu/destinations/:slug`, `/tamil-nadu/itineraries`, `/tamil-nadu/itineraries/:slug` | Indexable |
| Kerala (`KL`) | `/kerala` | `/kerala/destinations/:slug`, `/kerala/itineraries`, `/kerala/itineraries/:slug` | Indexable |
| Maharashtra (`MH`) | `/maharashtra` | `/maharashtra/destinations/:slug`, `/maharashtra/itineraries`, `/maharashtra/itineraries/:slug` | Indexable |
| Andhra Pradesh (`AP`) | `/andhra-pradesh` | `/andhra-pradesh/destinations/:slug`, `/andhra-pradesh/itineraries`, `/andhra-pradesh/itineraries/:slug` | Indexable |

*(All 4 state prefixes match `vercel.json` SPA rewrites lines 29, 41, and 45.)*

---

## 3. Legal & Compliance Routes

| Route | Component | Indexing | Draft Status |
|---|---|---|---|
| `/privacy-policy` | `PrivacyPolicyPage` | Indexable | Draft notice (`LegalDocumentLayout.jsx`) |
| `/terms-and-conditions` | `TermsConditionsPage` | Indexable | Draft notice; pending legal sign-off |
| `/cancellation-refund-policy` | `RefundPolicyPage` | Indexable | Fail-closed (`cancellationPolicy.approved = false`); pending owner fee + Thrillophilia confirmation |
| `/booking-policy` | `BookingPolicyPage` | Indexable | Policy draft |
| `/cookie-policy` | `CookiePolicyPage` | Indexable | Essential / Functional / Analytics preferences documented |
| `/data-protection` | `DataProtectionPage` | Indexable | DPDP retention schedule |
| `/subprocessors` | `SubprocessorsPage` | Indexable | Third-party vendor disclosure |

---

## 4. Customer Account, Utility & Review Routes (`noindex`)

| Route | Auth Guard | `vercel.json` Header | `robots.txt` Rule |
|---|---|---|---|
| `/login`, `/register` | Public | `X-Robots-Tag: noindex, nofollow` | Allowed (so crawler reads `noindex`) — **Note: `AccountPages.jsx:207` broken `/images/mist-ridge.jpg` path** |
| `/profile` | `ProtectedCustomerRoute` | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/my-bookings` | `ProtectedCustomerRoute` | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/account/privacy` | `ProtectedCustomerRoute` | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/wishlist` | Public | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/search` | Public | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/verify-certificate` | Public | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/unsubscribe` | Public | `X-Robots-Tag: noindex, nofollow` | Allowed |
| `/review` | Public / optional login or QR token | `X-Robots-Tag: noindex, nofollow` + `Referrer-Policy: no-referrer` | Allowed (referrer stripped to protect QR token) |

---

## 5. Staff Portals (`src/App.jsx` & `vercel.json`)

| Portal Path Pattern | Entry | Indexing & Cache Headers | `robots.txt` |
|---|---|---|---|
| `/antariksha-control-panel`, `/antariksha-control-panel/*` | `AdminRouter` (lazy) | `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Cache-Control: no-store, max-age=0` | `Disallow: /antariksha-control-panel` |
| `/control-room`, `/control-room/*` | `AdminRouter` (lazy) | `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Cache-Control: no-store, max-age=0` | `Disallow: /control-room` |
| `/trek-lead`, `/trek-lead/*` | `TrekLeadPortal` (lazy) | `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` | `Disallow: /trek-lead` |
| `/lead-portal`, `/lead-portal/*` | `TrekLeadPortal` (lazy) | `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` | `Disallow: /lead-portal` |

*(Wait: note that `admin-portal` / `staff` cache headers `no-store` exist on Admin panels, while `/trek-lead` & `/lead-portal` currently lack explicit `Cache-Control: no-store, max-age=0` — flagged for Phase G Security Hardening!)*

---

## 6. Permanent Redirects & Unknown URLs

- Host consolidation: `anthariksha-trekkers.vercel.app/*` -> `308` permanent redirect to `https://antharikshatrekkers.com/:path` (`vercel.json` lines 6–14).
- `/refund-policy` -> `308` permanent redirect to `/cancellation-refund-policy` (`vercel.json` lines 17–19 + client `<Navigate replace />`).
- `/campaigns/gokarna-new-year-2027` -> `308` permanent redirect to `/new-year-gokarna-2027` (`vercel.json` lines 22–24 + client `<Navigate replace />`).
- `*` catch-all renders `NotFoundPage` with HTTP fallback and `noindex`.
