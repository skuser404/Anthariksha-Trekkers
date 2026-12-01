# Public Content Management Architecture (`Stage 5`)

**Migration:** [`supabase/migrations/20261126_stage5_public_cms_architecture.sql`](../supabase/migrations/20261126_stage5_public_cms_architecture.sql)  
**Client Layer:** [`src/lib/cms.js`](../src/lib/cms.js) (`CmsProvider`, `useCms`, `useSiteSettings`) + [`src/lib/catalog.js`](../src/lib/catalog.js) + [`src/lib/pricing.js`](../src/lib/pricing.js)

---

## 1. Entity Relationship & Reuse Map

| Entity | Purpose | Reused / New Table | RLS Policy Summary |
|---|---|---|---|
| `site_settings` | Singleton brand tagline, contact phone, WhatsApp, email, Instagram, office city/address, map query, Hero & About copy, Footer note, default SEO | **New** (extends `homepage_settings` cleanly) | Public `SELECT (true)`; Admin `ALL (is_admin())` |
| `destinations` | Hierarchical editable destinations with cover image, alt, descriptions, season, featured/pub flags, SEO fields | **New** | Public `SELECT (publication_status = 'published')`; Admin `ALL` |
| `treks` | Core catalogue extended additively with `slug`, `short_description`, `full_description`, `starting_point`, `ending_point`, `inclusions`, `exclusions`, `important_info`, `cancellation_policy`, `safety_info`, `featured`, `publication_status`, SEO | **Extended existing** | Public `SELECT (is_active AND publication_status = 'published')`; Admin `ALL` |
| `trek_pricing` | Authoritative integer-paise tiers (`original_price_paise`, `selling_price_paise`, `weekend_price_paise`, `seasonal_price_paise`, `group_price_paise`, `additional_charges_paise`, `tax_rate_bps`, `coupon_compatible`, `availability_status`, validity window) | **New** | Public `SELECT` only for published active treks; Admin `ALL` |
| `trek_images` | Normalized per-trek cover/featured photos with captions, alt text & ordering | **New** (alongside `gallery_images` extended with `alt_text`, `is_featured`, `publication_status`) | Public `SELECT (publication_status = 'published')`; Admin `ALL` |
| `trek_itinerary_days` | Normalized day-by-day itinerary with description, activities, start/end spots, distance, duration, elevation, meals, stay, notes, image | **New** | Public `SELECT (publication_status = 'published')`; Admin `ALL` |
| `testimonials` | Moderated traveller feedback extended with `avatar_url`, `category`, `source`, `is_verified`, `moderation_status`, `is_featured`, `permission_granted` | **Extended existing** | Public `SELECT (is_published AND moderation_status = 'approved')`; Admin `ALL` |
| `faqs` | Global & trek-specific FAQ accordion records (`category`, `trek_id`, `question`, `answer`, ordering) | **New** | Public `SELECT (publication_status = 'published')`; Admin `ALL` |
| `homepage_sections` | Editable section eyebrows, titles, intros, CTAs & visibility flags | **New** | Public `SELECT (published AND is_visible)`; Admin `ALL` |
| `promotional_banners` | Scheduled campaign cards rendered on homepage Special Offers & `/offers` | **New** | Public `SELECT (published AND active AND inside validity window)`; Admin `ALL` |

---

## 2. Single Source of Truth for Pricing (`computeDisplayPricing`)

- `src/lib/pricing.js` converts INR or reads `trek_pricing.*_paise` strictly in **integer paise**.
- `computeDisplayPricing()` yields `{ hasPrice, originalPaise, sellingPaise, discountPaise, discountPercent, hasDiscount, additionalChargesPaise, taxRateBps, weekendPaise, seasonalPaise, groupPaise, availabilityStatus, couponCompatible }`.
- Consumed identically by `CatalogProvider` ([`src/lib/catalog.js`](../src/lib/catalog.js)), `ExperienceCard`, `FeaturedTreks` (`TrekModal`), `/pricing`, and `BookingModal`. Authoritative final discounts continue validating server-side inside `preview_booking_pricing` / `submit_booking_with_coupon`.

## 3. Ready for Phase 10 Admin CMS Transformation

Once you approve moving to Phase 10, every public screen (`HomeHero`, `Intro`, `AboutPage`, `ExperiencesPage`, `TrekModal`, `DestinationsRoutePage`, `PricingPage`, `PackagesPage`, `GalleryPage`, `FaqPage`, `OffersPage`, `Testimonials`, `ContactSection`, `MainFooter`, and Legal/Privacy settings) already reads from these tables cleanly without touching UI templates again.
