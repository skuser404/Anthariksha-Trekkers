# Anthariksha Trekkers — Complete Project Audit & Fix Log

**Audit Date:** 2026-11-26  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Supabase Project Ref:** `nyeuhreixmpajemmhhwb` (Region: `ap-southeast-2`, Postgres `17`, Org Plan: `free` / `tier_free`)

---

## 1. Phase 1 Codebase & Infrastructure Audit

### Routes & Pages Audited
- Public routes verified in [`src/app/AppRouter.jsx`](../src/app/AppRouter.jsx): `/`, `/search`, `/experiences`, `/experiences/:slug`, `/destinations`, `/destinations/:placeId`, `/packages`, `/pricing`, `/gallery`, `/faq`, `/explore`, `/offers`, `/about`, `/contact`, `/wishlist`, `/profile`, `/my-bookings`, `/account/privacy`, `/privacy-policy`, `/terms-and-conditions`, `/refund-policy`, `/cookie-policy`, `/data-protection`, `/subprocessors`, `/unsubscribe`, `/login`, `/register`, `*` (`404`).
- Admin routes ([`src/admin/AdminRouter.jsx`](../src/admin/AdminRouter.jsx)): `/control-room` and `/antariksha-control-panel` (`noindex, nofollow, no-store` in `vercel.json`). Preserved cleanly — untouched for Phase 10.

### Issues Identified & Fixed at Source
1. **Non-interactive Review Filter Tabs & Missing Live Review Integration ([`src/components/Testimonials.jsx`](../src/components/Testimonials.jsx)):**
   - **Defect:** Category pills (`All Reviews`, `Western Ghats`, `Sunrise / Night`, `Beach / Falls`) were rendered as non-clickable `<span>` elements and never read `public.testimonials`.
   - **Fix:** Converted pills to accessible `<button type="button" aria-pressed={on}>` controls with working category filtering and wired live moderated reviews from `useCms()` (`approvedReviews`) without fabricating verification badges.
2. **Duplicate Supabase Realtime Channel Subscriptions ([`src/components/Gallery.jsx`](../src/components/Gallery.jsx), [`src/components/AnnouncementBanner.jsx`](../src/components/AnnouncementBanner.jsx), [`src/components/TrekGuidelines.jsx`](../src/components/TrekGuidelines.jsx)):**
   - **Defect:** Hardcoded static channel topics (`realtime:gallery_images`, `realtime:announcements`, `realtime:trek_guidelines`) risked topic collision across React StrictMode mounts or shared public pages (like `/about` mounting `<Gallery />`).
   - **Fix:** Added incrementing per-subscription sequence suffixes (`gallerySeq++`, `annSeq++`, `guidelineSeq++`) and defensive `try/catch` guards mirroring `src/lib/treks.js`.
3. **Inline vs Authoritative Price & Discount Calculations ([`src/lib/pricing.js`](../src/lib/pricing.js), [`src/modules/design_team/cards/ExperienceCard.jsx`](../src/modules/design_team/cards/ExperienceCard.jsx), [`src/components/FeaturedTreks.jsx`](../src/components/FeaturedTreks.jsx)):**
   - **Defect:** `TrekModal` computed percentage discounts inline (`Math.round((1 - trek.offerPrice / trek.price) * 100)`) separately from `ExperienceCard` and `BookingModal`.
   - **Fix:** Centralized display pricing inside `computeDisplayPricing()` using integer paise (`inrToPaise`, `formatPaise`), consumed across `CatalogProvider`, `ExperienceCard`, `TrekModal`, and `/pricing`.
4. **Missing Public Routes (`/faq`, `/gallery`, `/pricing`, `/packages`):**
   - **Defect:** Navigating directly to `/faq`, `/gallery`, `/pricing`, or `/packages` resulted in 404 despite all concepts existing in navigation/footer copy.
   - **Fix:** Added [`PublicCmsPages.jsx`](../src/modules/design_team/pages/PublicCmsPages.jsx) implementing full editorial pages mapped in `AppRouter.jsx` and linked in `MainFooter.jsx`.
5. **Hardcoded Public Site Identity, Hero, Story & Contact Strings:**
   - **Defect:** Hero copy, About story, phone, WhatsApp, office city, map query, promotional banners, trek itinerary fields, inclusions/exclusions, and FAQs were hardcoded directly inside JSX components instead of reading an authoritative CMS layer.
   - **Fix:** Built [`src/lib/cms.js`](../src/lib/cms.js) (`CmsProvider`, `useCms()`, `useSiteSettings()`) + additive schema [`supabase/migrations/20261126_stage5_public_cms_architecture.sql`](../supabase/migrations/20261126_stage5_public_cms_architecture.sql) and wired public components seamlessly with non-breaking fallbacks.
6. **Metadata Canonical / OG Domain Conflict ([`index.html`](../index.html)):**
   - **Defect:** `og:url` pointed to `https://anthariksha-trekkers.com` while `<link rel="canonical">` and JSON-LD Schema.org pointed to `https://anthariksha-trekkers.vercel.app/`, and `og:image`/`twitter:image` used relative paths.
   - **Fix:** Aligned `og:url`, `og:image`, and `twitter:image` cleanly to `https://anthariksha-trekkers.vercel.app/`.
7. **Pre-existing Legacy Components (`src/components/*.jsx`):**
   - Identified legacy v1 components not imported by the active redesigned router (`Batches.jsx`, `CTABanner.jsx`, `Cursor.jsx`, `Footer.jsx`, `Hero.jsx`, `Journal.jsx`, `Marquee.jsx`, `Navbar.jsx`, `ParallaxBreak.jsx`, `RotatingTags.jsx`, `SearchWidget.jsx`). Kept untouched rather than deleting in bulk to avoid breaking standalone references cleanly.

---

## 2. Secret & Environment Hygiene (`Phase 2D`)

- `.env.local` verified ignored by `.gitignore:5` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` only — **no** `service_role`, DB password, or OAuth secret in client repo).
- `.env.example` contains only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_GOOGLE_AUTH_ENABLED`.
- Git grep across tracked repository (`service_role|BEGIN PRIVATE KEY|sk_live|GOCSPX|eyJhbGci`) returned zero secrets (`NO_SECRETS_IN_TRACKED_FILES`).
