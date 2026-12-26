# System Architecture — Anthariksha Trekkers

**Last Updated:** 25 Dec 2026 (Phase 2)  
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Production Domain:** `https://antharikshatrekkers.com/`

---

## 1. High-Level Topology

```
Browser (React 18 + Vite 5 SPA + Prerendered 217 SEO Shells)
  │
  ├─► Vercel Edge CDN (static HTML/assets, CSP, HSTS, redirects, rewrites, /health.json)
  │
  └─► Supabase Managed Platform (Project isolated per environment)
        ├── Auth (PKCE, Email + Google OAuth, TOTP MFA AAL2)
        ├── PostgREST (PostgreSQL 17 with RLS + SECURITY DEFINER RPCs)
        ├── Storage (private buckets: booking-documents, ops-evidence, review-photos, group-pictures)
        └── Deno Edge Functions
              ├── admin-secure-ops (IAM, SMTP/Resend, group comms, certificates, leads, backups)
              ├── payment-gateway (Razorpay orders, checkout verify, HMAC-SHA256 webhook)
              └── whatsapp-webhook (Meta Cloud API webhook, if configured)
```

---

## 2. Frontend Architecture

| Layer | Implementation | Notes |
|---|---|---|
| Core Runtime | React `18.3.1`, Vite `5.3.1`, Tailwind CSS `3.4.4`, Framer Motion `11.0.8`, Lenis `1.0.42`, React Router `6.28.0` | All 7 runtime dependencies are actively used. |
| Build & Env Guard | `vite.config.js`, `scripts/envGuard.mjs`, `scripts/build.mjs`, `scripts/prerender.mjs`, `scripts/sitemap.mjs` | Refuses staging builds targeting the Production Supabase project reference. Emits `217` prerendered HTML pages + `sitemap.xml` + `app-shell.html`. |
| Route Splitting | `src/App.jsx` lazy-loads `AdminRouter` (`/control-room`, `/antariksha-control-panel`) and `TrekLeadPortal` (`/trek-lead`, `/lead-portal`). `src/app/AppRouter.jsx` lazy-loads inner public pages, `BookingModal`, `CampaignPopup`, and `CustomerAuthModal`. | Public visitors never download admin or Trek Lead portal bundles. |
| PDF Lazy Split | `src/lib/bookingService.js` dynamically imports `./pdfDocument.js` inside `submitBookingEnquiry` instead of eagerly at boot. | Reduces main boot bundle; admin/MyBookings views load PDF helpers on route demand. |
| Client Services | `src/lib/*` (Supabase client, booking, pricing, transport options, consent, IAM, SEO, resilience, structured logger) | Runtime backstop `src/lib/supabase.js` disables client if env mismatch occurs (`environmentBlocked`). |
| Observability | `src/lib/logger.js` + `src/lib/resilience.js` | Structured JSON logs with correlation IDs and automatic redaction of emails, phones, Bearer tokens, JWTs, and sensitive keys. Wired into `PublicErrorBoundary`, `AdminErrorBoundary`, and `AdminLoadBoundary`. |
| Admin Control Room | `src/admin/AdminRouter.jsx` → `Dashboard.jsx` → lazy modules (`src/admin/modules/*`, `src/admin/editors/*`, `src/admin/iam/*`) | Fail-closed sequence: URL link consumption → Auth session → profile + `admin_role_assignments` → onboarding → MFA (AAL2) → server `admin_sessions` registry → module RBAC (`20/20` admin views use explicit `canMutate(module, action)`). |
| Trek Lead Portal | `src/trekLead/TrekLeadPortal.jsx` | Least-privilege isolated portal (`/trek-lead`). Scrubs `?token=` from URL prior to calling single-use `resolve_lead_plan_token`. |

---

## 3. Environment Separation

| Environment | Supabase Project Ref | Hosting / Mode | Safety Rule |
|---|---|---|---|
| **Staging** | `uygidabjpzbcmmgwnrku` | Local dev (`vite --mode staging`) & Vercel Preview (`VERCEL_ENV=preview`) | Exclusive target for all prepared pending SQL (`102A → 112`). |
| **Production** | `nyeuhreixmpajemmhhwb` | Vercel Production (`https://antharikshatrekkers.com/`, `main`) | Shared database with another application; **7-marker abort gate** blocks all Staging scripts from running on Production. |

---

## 4. Known Architectural Constraints
1. **Direct PostgREST Usage:** `audit_platform_health.mjs` reports `147` direct `supabase.from(...)` calls and `37` direct `supabase.rpc(...)` calls across `src/`, with all security enforced server-side via RLS and `SECURITY DEFINER` RPCs rather than hiding UI controls.
2. **Client-Side State Only (No Global Store):** React Context powers `ThemeProvider`, `CmsProvider`, `CatalogProvider`, and `AdminControlProvider`.
3. **Static SPA Liveness Only:** `public/health.json` reports CDN/SPA availability only; database, Auth, and Edge Function health must be verified separately against Supabase.
4. **JavaScript + JSDoc (No `tsconfig.json`):** Frontend is pure ES modules (`.js`/`.jsx`), while Edge Functions use `.ts` executed by Deno on Supabase and loaded directly by Node 24/26 in test scripts.
