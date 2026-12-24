# 70 — Structured Data Validation

**Date:** `2026-12-23` · **Verified Live (`217 / 217` Production HTML pages) + `test_seo_content.mjs` (`12/12 PASS`)**

## 1. Live Production JSON-LD Inventory (`0` Parse Errors, `0` Missing Pages)

| Schema `@type` | Live Page Count | Notes |
|---|---:|---|
| **`TravelAgency`** | `217` | Emitted via `index.html` on every page (`name`, `url`, `logo`, `telephone`, `address`, `sameAs` Instagram, `foundingDate: "2024"`) |
| **`BreadcrumbList`** | `216` | Every non-home canonical page; matches real visible route names |
| **`TouristDestination`** | `135` | Destination & state-guide detail pages |
| **`TouristTrip`** | `54` | Trek & itinerary pages (`provider` TravelAgency; **no fabricated `Offer`, `price`, `availability`, or `AggregateRating`**) |
| **`WebSite`** | `1` | Homepage (`url`, `name`, `inLanguage: "en-IN"`) |

## 2. Compliance & Google Eligibility Check

- **Zero fabricated claims:** No invented `AggregateRating`, `Review`, `Offer` price/stock, or fake `Event` dates (`test_seo_content.mjs` explicitly enforces this).
- **`FAQPage` eligibility note:** Google restricted `FAQPage` rich results in August 2023 to authoritative government and health sites. Adding `FAQPage` JSON-LD to commercial trekking pages is **not** recommended solely for rich-result chasing (keep visible FAQs on-page for users and AI/snippet clarity).
- **Entity consolidation (in Sprint A, pending merge):** Sprint A adds `@id: "https://antharikshatrekkers.com/#organization"` and `@id` `BRAND_REF` links in `scripts/prerender.mjs` so `TravelAgency` details live once instead of being repeated inside `provider`.
- **Owner-confirmed data still pending before updating `TravelAgency`:**
  1. Logo optimization: switch JSON-LD `logo` from `1.5 MB` `/images/logo.png` → `/images/web/logo-192.png` (`66 KB`) or a crisp `512×512` WebP/PNG.
  2. **`sameAs` profiles:** Add official LinkedIn URL / canonical Google Maps Business URL only once verified/published on-site.
  3. **Phone mismatch:** Site/JSON-LD uses `+91-9902704361`, while the Gokarna campaign card displays a different number — confirm intended contact before altering.
  4. **LocalBusiness / `geo` / `openingHours`:** Add only after owner confirms exact published business address and hours (do not invent).

## 3. External Tool Verification Status

- **JSON syntax & schema policy (automated live crawl + unit suite):** **PASS** (`0` parse errors across `217/217` pages).
- **Google Rich Results Test / Schema Markup Validator (external web tool):** **NOT TESTED** in this CLI session (owner/QA should spot-check `/`, `/experiences/kudremukh`, `/destinations/dst-gokarna`, and `/tamil-nadu` after merging Phase 2 + Sprint A).
