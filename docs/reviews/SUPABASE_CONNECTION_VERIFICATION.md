# Supabase Connection & Integration Verification — Anthariksha Trekkers

| | |
|---|---|
| **Project** | Anthariksha Trekkers |
| **Repository** | `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers` |
| **Verified by** | Antigravity / Gemini (Senior Supabase Integration Engineer) |
| **Verification date** | 26 November 2026 |
| **Connected project ref** | `nyeuhreixmpajemmhhwb` |
| **Status** | **CONNECTED & VERIFIED (Read-only DB audit + local `.env.local` runtime verification complete; no schema mutations performed)** |

---

## 1. Antigravity MCP Integration Status

- **Supabase MCP (`supabase_mcp`):** Authenticated and operational.
- **Organization ID:** `ijktcjjmsiffrciekiha`
- **Projects visible in organization:**
  1. **`nyeuhreixmpajemmhhwb`** — `Anthariksha Trekkers's Project` (`ap-southeast-2`, status `ACTIVE_HEALTHY`, Postgres `17.11.0.003` GA, created `2026-05-21`) — **Target project confirmed.**
  2. **`flvnsahhclwqkonvmplu`** — `Anthariksha Trekkers's TK` (`ap-northeast-1`, status `ACTIVE_HEALTHY`, Postgres `17.11.0.003` GA, created `2026-06-27`).
- **Migrations tracked (`list_migrations`):** `[]` (empty — schema was applied manually via SQL Editor, not CLI migrations).
- **Edge Functions (`list_edge_functions`):** `[]` (none deployed).
- **Extensions (`list_extensions`):** `plpgsql`, `supabase_vault`, `pg_stat_statements`, `pgcrypto`, `uuid-ossp` installed. `postgis`, `pgtap`, `pg_cron`, `pgmq` are available (`installed_version: null`) but not yet enabled.

---

## 2. Website Runtime & Environment Configuration Status

- **`src/lib/supabase.js`:** Uses `import.meta.env.VITE_SUPABASE_URL` and `import.meta.env.VITE_SUPABASE_ANON_KEY`, configured with PKCE auth (`flowType: 'pkce'`, `detectSessionInUrl: false`, `persistSession: true`, `storageKey: 'anth-auth'`).
- **`.env.local`:** Configured locally with `VITE_SUPABASE_URL=https://nyeuhreixmpajemmhhwb.supabase.co` and the project's publishable key (`sb_publishable_...`). No `service_role` key or PostgreSQL connection string is used in frontend code.
- **`.gitignore`:** Verified via `git check-ignore -v .env.local` (excluded at line 5: `.env.local`).
- **`.env.example`:** Updated with placeholders only (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and instructions pointing to `.env.local` / `.env`.
- **Direct API probe (read-only):**
  - `GET /auth/v1/health` → **HTTP 200** (`GoTrue v2.199.0`)
  - `GET /auth/v1/settings` → **HTTP 200**
  - `GET /rest/v1/treks?select=id,is_active&limit=5` → **HTTP 200**
  - `GET /rest/v1/batches?select=id,trek_id,is_active&limit=5` → **HTTP 200** (`[]` upcoming)
  - `GET /rest/v1/social_links?select=platform,is_active&limit=5` → **HTTP 200** (4 rows)
  - `GET /rest/v1/announcements?select=id,title&limit=5` → **HTTP 200** (`[]`)

---

## 3. Critical Bug C1 — Reproduction & Remediation

### Root Cause
In the earlier uncommitted Sector 01 code:
- `src/lib/treks.js` (`useLiveTreks`) registered `supabase.channel('treks-live').on('postgres_changes', ...).subscribe()` on every hook mount.
- `src/lib/catalog.js` (`useCatalog`) invoked `useLiveTreks` and `useUpcomingDepartures` per consumer (`HomePage`, `AdventureSearchPanel`, `SearchPage`, `ExperiencesPage`, etc.).
- With `@supabase/realtime-js@2.106.1`, calling `supabase.channel('treks-live')` a second time returns the existing `joining`/`joined` channel, and calling `.on('postgres_changes', ...)` throws:
  `cannot add postgres_changes callbacks for realtime:treks-live after subscribe()`.
- Because `PublicLayout` had no Error Boundary (`H3`), this crashed the public app to a blank page whenever Supabase env vars were present.

### Remediation Implemented
1. **Single `CatalogProvider` (`src/lib/catalog.js` + `src/app/AppRouter.jsx`):** Wrapped `<Routes>` in `<CatalogProvider>` so the entire public app shares **one** `treks` query, **one** Realtime subscription, and **one** `batches` query (resolving both **C1** and **M5**). `useCatalog()` reads `CatalogContext` with a safe static fallback if called outside the provider.
2. **Defensive Realtime Lifecycle (`src/lib/treks.js` + `src/components/AnnouncementBanner.jsx`):**
   - `useLiveTreks` now generates a unique topic suffix (`treks-live-${++channelSeq}`) per subscriber instance, wraps `fetchAll()` and `.channel().on().subscribe()` in `try/catch`, exposes `error`, and safely cleans up `removeChannel` on unmount.
   - `AnnouncementBanner.jsx` now subscribes once on mount (`[]`) instead of tearing down and re-subscribing whenever `dismissed` state updates.
3. **Public Error Boundary (`H3`, `src/app/AppRouter.jsx`):** Added `PublicErrorBoundary` around `<Outlet />` with reload, WhatsApp, and phone fallback UI.
4. **Verification:**
   - Node reproduction with `@supabase/supabase-js`: two simultaneous subscriptions (`realtime:treks-live-1`, `realtime:treks-live-2`) initialize and tear down cleanly without throwing.
   - Live Supabase-enabled production preview (`http://127.0.0.1:4173`): `0` console/page errors across `/`, `/search`, `/destinations`, `/destinations/dst-kudremukh`, `/experiences`, `/experiences/kudremukh`, `/about`, `/login`, and `/register`.

---

## 4. Database Schema Inspection (`nyeuhreixmpajemmhhwb`)

### 4.1 Anthariksha Tables in `public` (all `rls_enabled: true`)
| Domain | Table | Observed Row Count | Notes |
|---|---|---|---|
| **Auth / Users** | `public.profiles` | 2 (`2` admin, `0` customer) | Linked to `auth.users` (`2` rows) via FK + `handle_new_user()` trigger. |
| **Catalogue** | `public.treks` | 28 (all `is_active = true`) | `offer_treks = 0`, `rated_treks = 0`. Note: `trekCatalog.js` has 25 entries; 3 DB-only rows are not rendered by `useLiveTreks` (which only merges onto static defaults). |
| **Departures** | `public.batches` | 5 active (`0` with `start_date >= current_date`) | Explains `"Dates on request"` across UI cards. No `capacity` / seat-hold columns yet. |
| **Bookings (Enquiries)** | `public.bookings` | 1 | Lead/enquiry log (`status: new/contacted/confirmed/cancelled`), not transactional bookings. |
| **Site Config / Content** | `public.trip_categories` | 15 | Powers legacy category metadata. |
| | `public.social_links` | 4 | Active links read by `MainFooter`. |
| | `public.nearby_places` | 8 | Present in DB; `ExploreAround` / Sector 02 currently read static `explorePlaces.js`. |
| | `public.terms_documents` | 3 | Policy modals in footer. |
| | `public.trek_guidelines` | 1 | Trail etiquette guidelines. |
| | `public.announcements` | 0 | Banner/popup announcements (Realtime enabled). |
| | `public.testimonials` | 0 | Empty; `Testimonials.jsx` does not query it yet. |
| | `public.gallery_images` | 0 | Empty; fallback gallery used. |
| | `public.contact_messages` | 0 | Contact form & temporary newsletter target. |
| | `public.planning_requests` | 0 | Trip planner form target. |
| | `public.audit_log`, `homepage_settings`, `park_info`, `park_trails`, `park_wildlife` | Present | Admin audit & park reference tables. |

### 4.2 Storage Buckets (`storage.buckets`)
- `trek-images` (public, 5 MB limit, jpeg/png/webp)
- `gallery-images` (public, 5 MB limit, jpeg/png/webp)
- `hero-images` (public, 5 MB limit, jpeg/png/webp)

### 4.3 Realtime Publication (`supabase_realtime`)
20 tables enabled, including `treks`, `batches`, `announcements`, `bookings`, `contact_messages`, `planning_requests`, `social_links`, `trip_categories`, `testimonials`, `nearby_places`, `gallery_images`, `terms_documents`, `trek_guidelines`, `homepage_settings`, `park_info`, `park_trails`, `park_wildlife`.

### 4.4 Missing Structures (for `DATABASE` Sector)
- Normalized geography tables (`countries`, `states`, `districts`, `destinations`, `attractions`) — Sector 02 currently uses `src/data/demo/geography.demo.js` (`DEMO`).
- `wishlists` table (wishlist is device-only `localStorage`).
- `coupons` / `promotions` / `offers` tables.
- `newsletter_subscribers` table (currently falls back to `contact_messages`).
- Transactional `schedules`, `bookings`, `payments`, `payment_events`, `refunds`, and `trek_routes` tables (`docs/02 §5.1`).

### 4.5 Unexpected / Unrelated Tables Found in `public`
The following 7 tables (plus `public.fn_attendance_audit()`) exist in `public` and appear unrelated to Anthariksha Trekkers:
- `institution_holidays`, `attendance_logs`, `rotation_extensions`, `extension_completion_logs`, `attendance_audit`, `rotation_schedule_imports`, `rotation_schedule_import_rows`

---

## 5. RLS & Security Observations (`get_advisors` + `pg_policies`)

1. **Unrelated Tables Readable by Authenticated Users:** `attendance_logs`, `attendance_audit`, `institution_holidays`, `rotation_extensions`, `extension_completion_logs`, `rotation_schedule_imports`, `rotation_schedule_import_rows` have `SELECT` policies with `qual = true` for `authenticated`. Any signed-in Anthariksha customer could query those tables unless they are moved or removed.
2. **Overly Permissive Anonymous Inserts (Finding S1):** `bookings_anon_insert`, `contact_anon_insert`, and `plan_anon_insert` use `WITH CHECK (true)` for `{public}`, allowing anonymous callers to set arbitrary columns (such as `status = 'confirmed'`).
3. **`SECURITY DEFINER` Functions in Exposed Schema (`WARN`):** Supabase Security Advisor flags `public.is_admin()`, `public.handle_new_user()`, and `public.fn_attendance_audit()` as `SECURITY DEFINER` functions executable by `anon` and `authenticated` via `/rest/v1/rpc/...`. (`handle_new_user` is a trigger function and should have `EXECUTE` revoked from `anon`/`authenticated`; `is_admin()` is used by RLS policies.)
4. **Leaked Password Protection Disabled (`WARN`):** Supabase Auth `auth_leaked_password_protection` (HIBP check) is currently off.
5. **RLS Performance Advisors (`WARN`):**
   - `profiles_self_read` and `profiles_self_select` use `auth.uid() = id` instead of `(select auth.uid()) = id` (`auth_rls_initplan`).
   - 90 `multiple_permissive_policies` warnings because `*_admin_all` policies target `{public}` (`FOR ALL`) alongside `*_public_read` (`FOR SELECT`) and `profiles` has duplicate read policies (`profiles_self_read` + `profiles_self_select`, `profiles_admin_read` + `profiles_admin_read_all`).

---

## 6. Authentication Verification Summary

See [AUTHENTICATION_INTEGRATION_REPORT.md](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/reviews/AUTHENTICATION_INTEGRATION_REPORT.md) for the full auth matrix. Summary:
- **Connected & Verified:** Email/password provider active (`external.email = true`), `/login` and `/register` render connected UI, client validation, `"Forgot password?"` mode toggle, and live invalid-credentials rejection (`POST /auth/v1/token?grant_type=password` → `"That e-mail and password don't match."`) verified.
- **Not Executed / Blocked:** End-to-end new registration + email confirmation link + PKCE `exchangeCodeForSession` + authenticated session/logout/admin-panel login were **not executed** because `mailer_autoconfirm = false` requires a real email inbox confirmation and production `auth.users` should not be polluted with synthetic accounts before a staging project and Auth Redirect URLs allow-list are confirmed.

---

## 7. Remaining Blockers Before Schema / Backend Sectors
1. **Owner Approval on Architecture Decisions (`docs/02 §1`):** Separate staging Supabase project (D8 — note `flvnsahhclwqkonvmplu` exists in the org), customer auth method (D5: Email OTP/Google vs Email+Password), and handling of the 7 unrelated attendance/rotation tables in `nyeuhreixmpajemmhhwb`.
2. **Supabase Auth Dashboard Settings:** Verify `/login` and `/login?mode=recovery` (both localhost/preview and production Vercel URLs) are in **Authentication → URL Configuration → Redirect URLs**, and enable Leaked Password Protection.
3. **Baseline Migration Capture:** `list_migrations` is currently `[]`; `DATABASE` sector should capture the baseline before applying additive migrations.
