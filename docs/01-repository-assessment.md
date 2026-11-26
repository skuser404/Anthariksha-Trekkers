# Phase 1: Repository Assessment

**Project:** Anthariksha Trekkers
**Audit date:** 2026-11-26
**Status:** Audit complete. No source code, dependencies or database objects were changed.

---

## 1. Repository layout: which copy is canonical

| Path | What it is | Verdict |
|---|---|---|
| `E:\AT WEBSITE\.git` | A git repo with **no commits** ("current branch appears to be broken"). It tracks the whole workspace, including the raw photos and videos. | Accidental. Leave it alone for now; delete it only with the owner's approval. |
| `E:\AT WEBSITE\Anthariksha-Trekkers\` (outer) | A copy of the project with no `.git`. Files are dated Jul 19. | Byte-identical to the nested repo apart from CRLF line endings (checked with `diff -rq --strip-trailing-cr`). This is a stale duplicate. |
| `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers\` (nested) | The real git repo. Remote is `github.com/skuser404/Anthariksha-Trekkers`. Working tree is clean. | **Canonical.** All work happens here. |

**Git state.** Local `main` (`6e05303`) and `origin/main` (`4bc0e0e`) are said to have "diverged" by one commit each. Both commits have the same message and an **identical tree** (`git diff main origin/main` is empty), so the local commit was re-hashed (amended or rebased). Fix: `git reset --hard origin/main` before the next push. Do this only with approval.

**Raw media** (about 70 MB of photos and videos) sits in `E:\AT WEBSITE\` outside the repo. That is correct: it is source material, not site assets.

## 2. Stack and versions (installed and verified)

| Layer | Technology | Installed | Latest | Notes |
|---|---|---|---|---|
| UI | React | 18.3.1 | 19.3.1 | SPA with no router. Admin is selected by `window.location.pathname`. |
| Build | Vite | 5.4.21 | 8.3.8 | Manual vendor chunks are configured. |
| Styling | Tailwind CSS | 3.4.19 | 4.3.5 | Custom tokens: `base`, `cream`, `moss`, `mist`, `ember`, `ink`, `muted`. |
| Motion | framer-motion | 11.18.2 | 14.x | |
| Scroll | @studio-freight/lenis | 1.0.42 | (renamed) | The package is deprecated upstream and is now published as `lenis`. |
| Icons | lucide-react | 0.344.0 | 1.80.0 | |
| Backend | @supabase/supabase-js | 2.106.1 | 2.119.2 | PKCE auth, realtime. |
| Hosting | Vercel | n/a | n/a | SPA rewrite, strict security headers, CSP. |
| Language | JavaScript (JSX) | n/a | n/a | No TypeScript, no ESLint, no Prettier. |
| Runtime (local) | Node 24.18.0 / npm 11.16.0 | n/a | n/a | |

**Baseline build:** `npm ci` then `npm run build` **passes** in 16.5 s.
`npm audit --omit=dev`: **0 vulnerabilities**.

```
index.js          236.34 kB  (gzip 64.55 kB)   ← app code + all admin screens + all trek content
supabase-vendor   210.49 kB  (gzip 54.55 kB)
react-vendor      133.94 kB  (gzip 43.13 kB)
motion-vendor     130.81 kB  (gzip 43.51 kB)
index.css          62.59 kB  (gzip 10.94 kB)
```

## 3. Feature inventory

Legend: ✅ working · 🟡 partial · ❌ missing

### Public site (single long page, `src/App.jsx`)
| Feature | Status | Evidence / gap |
|---|---|---|
| Cinematic hero, marquee, intro, video story, parallax, gallery, testimonials, CTA | ✅ | `components/Hero.jsx`, `VideoStory.jsx`, `Gallery.jsx`, … |
| Navbar | 🟡 | Only 3 anchor links (Treks, Gallery, Explore) plus "Book Now". No Destinations, Experiences, Offers, About, Contact, Wishlist or Login. |
| Category search panel | 🟡 | `SearchWidget.jsx` has 15 DB-driven category tabs and per-category fields. **It does not search.** It prefills the trip-planner lead form and scrolls to it. Destination suggestions are a flat `<datalist>` of strings. |
| Trek catalogue (25 treks and trips) | 🟡 | All content (story, highlights, itinerary, FAQs, policies) is **hard-coded** in `FeaturedTreks.jsx` (1,533 lines). The DB `treks` table can only *override* fields of treks that already exist in code. **A trek added through admin never appears** (`useLiveTreks` maps over the static defaults only). |
| Trek detail | 🟡 | Modal, not a URL. You can't link to it, it isn't indexed by search engines, and there's no back-button support. |
| Difficulty | 🟡 | Free text (`'Moderate'`, `'Difficult'`, …). No controlled taxonomy and no assessment criteria. |
| Upcoming departures | 🟡 | `batches` table, with a fallback that generates "next 5 weekends". **No capacity or seat count.** |
| Booking | 🟡 | `BookingModal.jsx` saves an enquiry (fire-and-forget) and then opens WhatsApp. No availability check, no price calculation, no payment. The UI states "nothing is paid on this site". |
| Trip planner / contact forms | ✅ | Save to `planning_requests` and `contact_messages`, which are visible in admin. |
| Maps | 🟡 | One Google Maps iframe, for the office location only. No coordinates exist for any trek. |
| Customer accounts, wishlist, reviews, offers, coupons | ❌ | Not present. Testimonials are curated content, not verified reviews. |
| Destination hierarchy | ❌ | Flat string lists in `lib/destinations.js`. |
| Payments, refunds, invoices, vouchers, notifications | ❌ | Not present. |
| SEO | 🟡 | `index.html` meta only. One URL for the whole site. No structured data, no sitemap. |

### Admin (`/control-room`, `/antariksha-control-panel`)
| Feature | Status |
|---|---|
| Email/password login, optional TOTP MFA, 30-min idle timeout, client-side throttle, backend health probe | ✅ |
| Price/offer editor, itinerary editor, image/gallery manager, announcements, social links, terms, trek guidelines, trip categories | ✅ |
| Bookings (enquiries), planning requests and messages inboxes | ✅ (read and status only) |
| Dashboard KPIs | 🟡 Four counters only |
| Roles beyond `user` / `admin`, schedules with capacity, payments, coupons, operators/guides, reviews, workstream views | ❌ |

## 4. Database (Supabase project is live: it resolves and returns HTTP 401 without a key)

Schema history: `schema.sql` → `schema_v2…v11` (superseded) → **`SETUP_ALL.sql`** (consolidated, idempotent) → **`UPGRADE_PLATFORM.sql`**. All of these are pasted manually into the SQL editor. There is no migration runner and no record of what has been applied.

**18 tables:** `profiles`, `treks`, `bookings`, `audit_log`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines`, `trip_categories`, `planning_requests`, `contact_messages`.
**Storage:** an images bucket (public read, admin write).
**RLS:** enabled on every table. `public.is_admin()` is `SECURITY DEFINER` (this fixes the earlier recursion bug).

Structural observations:
- `treks.id` is a **text slug** (`'kudremukh'`). `bookings.trek_id` and `batches.trek_id` reference it.
- Facts such as `altitude`, `distance` and `duration` are **free text**, so they can't be filtered or computed on.
- Itinerary, highlights and gallery are stored as `jsonb` on `treks`.
- `public.bookings` is **an enquiry log**, not a transactional booking table. Its name collides with the target `bookings` entity (see plan §5.3).

## 5. Security findings

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| S1 | **Medium** | `bookings`, `planning_requests` and `contact_messages` allow anonymous insert `WITH CHECK (true)`. An anonymous caller can set **any column**, including `status = 'confirmed'` and `ip_hash`, and there is no rate limit, so spam is easy. | Restrict the insertable columns (column-level `GRANT INSERT (…)`), force `status` with a trigger, and route public writes through a rate-limited server function with a bot challenge. |
| S2 | Low | `public/diag.html` hard-codes the project URL and the **publishable** key and is deployed publicly. An older `.env.example` in git history also held them. The publishable key is designed to be public, so this is not a credential leak, but the page advertises backend internals. | Remove `diag.html` from `public/`, or move it behind admin auth. |
| S3 | Low | The admin login throttle is client-side only. Supabase Auth's server limits are the real control. | Keep it, and document that the server-side limits are the control. Check them in the Supabase dashboard. |
| S4 | Low | The CSP allows `script-src 'unsafe-inline'`. | Remove it once inline scripts are gone (check `index.html`). |
| S5 | Info | Single `role` text column. No least-privilege staff roles. | RBAC (plan §5.2). |
| S6 | Info | `Permissions-Policy: geolocation=()` and a CSP `connect-src` limited to Supabase will **block** GPS, map tiles and the payment gateway. | Update deliberately, in the phases that need them. |
| ✅ | n/a | No service-role key anywhere in code or history. `.env` is git-ignored. PKCE is used. HSTS, X-Frame DENY, COOP and noindex on admin are in place. | Keep. |

## 6. Performance findings

- **`public/` is 132 MB** and ships with every deploy: MP4s up to **20.8 MB** (`Kudremukh Trek.mp4`), PNGs of about 3 MB, a WebP of **7.1 MB**. Many filenames contain spaces. These files need transcoding (H.264/AV1 at web bitrates, posters), responsive `srcset` images, and a move to Storage/CDN.
- All trek content and all admin screens are in the main bundle (no `React.lazy`).
- There's no image lazy-loading strategy beyond the browser default, and no `width`/`height`, so layout shifts.

## 7. Engineering gaps

- **No tests** of any kind. No lint. No CI.
- No migration tooling. **Docker, Deno and the Supabase CLI are not installed** on this machine, so local Supabase and Edge Function testing need either installation or a separate *staging* Supabase project.
- Business data is duplicated in three places (static JSX, `TREK_PRICES`, DB overrides).

## 8. Dependency upgrade assessment

| Action | Packages | Risk | When |
|---|---|---|---|
| Patch/minor (safe) | supabase-js → 2.119.2, postcss, autoprefixer, caniuse-lite | Low | Phase 3, stage 1 |
| Rename | `@studio-freight/lenis` → `lenis` | Low (API compatible, imports change) | Phase 3 |
| **Deferred majors** | React 19, Vite 8, Tailwind 4, framer-motion → `motion`, lucide 1.x, plugin-react 6 | Medium to high (Tailwind 4 rewrites its config; React 19 changes refs and types) | A separate, isolated stage **after** the platform features are stable. Not mixed with feature work. |

## 9. Gap summary against the acceptance criteria

| Criterion | Today |
|---|---|
| Core navigation categories work | 🟡 Tabs exist, but they open a lead form rather than search results |
| Relational destination selectors | ❌ |
| Experiences discoverable and filterable | 🟡 Client-side filter over hard-coded data |
| Structured trek detail pages | 🟡 Modal only, unverified facts |
| Route maps with verified data | ❌ |
| Availability validated | ❌ |
| Bookings recorded consistently | 🟡 Enquiries only, fire-and-forget |
| Payments verified securely | ❌ |
| Backend coupon rules | ❌ |
| Shared data contracts | ❌ |
| Permission-controlled admin | 🟡 Admin vs non-admin only |
| Error/loading states | 🟡 Partial |
| Desktop/tablet/mobile | ✅ Responsive today |
| Automated tests | ❌ |
| Production build | ✅ |
| Secrets protected | ✅ (S2 is hygiene) |
| Known gaps documented | ✅ This document |

## 10. Inputs referenced by the brief but not yet available

- The **MakeMyTrip screenshot** mentioned in the brief was not attached.
- **Firecrawl research** (Montura guide, operators, permits, docs) has **not been run yet**. It is scheduled as Phase 2 so that research findings can feed requirements before UI work starts.
