# 01 — Complete Technical Architecture

**Date:** 2026-12-22 · **Mode:** Evidence-based (`[SOURCE]`, `[EXECUTED]`, `[PRIOR-DOC]`)

## 1. Platform Topology

```mermaid
flowchart LR
  U["Users (Public / Customer / Trek Lead / Admin)"] --> V["Vercel Edge CDN & SPA Hosting"]
  V --> R["React 18 + Vite 5 SPA (52 Routes)"]
  R -->|"Anon Key + User JWT (PKCE)"| S["Supabase PostgREST / Auth / Realtime / Storage"]
  R -->|"Bearer JWT"| E1["Edge: admin-secure-ops (verify_jwt=true)"]
  R -->|"Bearer JWT (prepared/off)"| E2["Edge: payment-gateway (verify_jwt=false)"]
  W1["Razorpay Webhook (HMAC)"] --> E2
  W2["Meta Webhook (HMAC)"] --> E3["Edge: whatsapp-messaging (verify_jwt=false)"]
  E1 & E2 & E3 --> PG["Supabase PostgreSQL 17 (145 tables, RLS 100%)"]
  E1 --> SMTP["SMTP / Resend Email Provider"]
  E2 -.->|"Disabled until approved"| RZP["Razorpay API"]
  E3 -.->|"Disabled until approved"| META["Meta WhatsApp Cloud API"]
```

## 2. Technology Stack & Tooling Inventory (Phase 0 Verified)

| Layer | Verified Component & Version | Notes |
| --- | --- | --- |
| **OS / Shell** | Windows 10 Pro `10.0.19045` (64-bit), PowerShell `5.1.19041.7940` | Use `npm.cmd`, `npx.cmd`, `vercel.cmd` |
| **Runtime / CLI** | Node `v26.15.0`, npm `11.21.3`, Git `2.56.1.windows.2`, `gh 2.108.0` (`skuser404`), Supabase CLI `3.7.0`, Vercel CLI `69.6.1` | Chrome & Edge installed; `deno`, `playwright`, `docker`, `python`, `rg` NOT installed |
| **Frontend** | React `18.3.1`, Vite `5.3.1` (resolved `5.4.21`), Tailwind CSS `3.4.4` (`3.4.19`), Framer Motion `11.0.8` (`11.18.2`), React Router DOM `6.28.0` (`6.30.6`), `@studio-freight/lenis` `1.0.42`, `lucide-react` `0.344.0`, `@supabase/supabase-js` `2.106.1` | Protected `package.json` / `package-lock.json` untouched |
| **Backend / Edge** | Supabase PostgreSQL 17 (Staging `17.12.0.002`, Prod `17.11.0.003`), 3 Deno Edge Functions (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) | `admin-secure-ops` uses `npm:nodemailer@6.10.1` |
| **MCP & Skills** | `supabase_mcp` configured; `20` Antigravity skills in `.agents/skills/`; `9` `.claude/skills/` preserved untouched | Least-privilege; no Production writes |

## 3. Complete Discovered Module Map (`src/` — 10 Top-Level Directories)

| Directory | Responsibility |
| --- | --- |
| `src/app/` | `AppRouter.jsx` (52 `<Route>` entries), `ScrollManager.jsx`, `SeoManager.jsx` (Claude-owned), `AuthReturnForwarder.jsx`, `experienceNav.js`, `usePageTitle.js` |
| `src/modules/design_team/` | Public homepage, search, explore, experiences, offers, Gokarna NY27 campaign, FAQ/Gallery/Pricing/Packages/Homestays, About/Contact, CertificateVerify, AccountPages, Profile, MyBookings, PrivacyDashboard, Unsubscribe, header/footer/nav |
| `src/modules/destination_discovery/` | Destination Explorer UI, filter drawer, cards, adapter |
| `src/modules/state_tourism/` | State landing/destination/itinerary pages (`TN`, `KL`, `MH`, `AP` — 124 destinations, 29 itineraries) |
| `src/modules/tamil_nadu/` | Tamil Nadu media/components |
| `src/modules/themes/` | Theme Studio atmosphere/seasonal overlays (`11` presets) |
| `src/modules/legal/` | Versioned Privacy, Terms, Refund/Cancellation, Booking, Cookie, Data Protection, Subprocessors pages |
| `src/modules/reviews/` | Open & booking-linked Traveller Review page (`/review`) — protected file |
| `src/admin/` | Control Room (`/control-room`), `AdminRouter.jsx`, `Dashboard.jsx` (~38 lazy-loaded screens), `iam/`, `editors/`, `modules/` (bookings, tickets, Trek Leads, certificates, group updates, WhatsApp, coupons, campaigns, Theme Studio, cloud/backups, finance, reports, privacy, security ops) |
| `src/trekLead/` | Dedicated least-privilege Trek Lead Portal (`/trek-lead`, `/lead-portal`) |
| `src/components/` | Shared `Modal`, `BookingModal`, `CustomerAuthPanel`, `AnnouncementBanner`, `CampaignPopup`, `CookieConsent`, `ContactUsFloat`, `reviews/`, legacy `Footer.jsx` |
| `src/lib/` | 79 shared libs (auth, authFlow, bookingService, catalog, customer, consent, privacy, pricing, reviews, spreadsheetImport, pdfDocument, xlsxExport, markdown, groupTemplates, imageValidation, resilience, safeRedirect, environment, hooks, ticketPayload) |
| `src/services/platform/` | `contracts.js`, `platformClient.js`, `supabaseAdapter.js` (single live adapter today: `supabase`; `createGatewayAdapter` HTTP stub) |
| `src/config/`, `src/data/`, `src/design/` | `complianceConfig.js` (draft), static trek/state datasets, `scrollLock.js` + design primitives |

## 4. Portal Separation & Environment Isolation

- **4 Portals:** Public website (`/`), Customer account (`/profile`, `/my-bookings`, `/account/privacy`, `/wishlist`), Trek Lead Portal (`/trek-lead`, `/lead-portal`), Admin Control Room (`/control-room`, `/antariksha-control-panel`).
- **Build-Time & Runtime Guard:** `scripts/envGuard.mjs` + `src/lib/environment.js` hard-block Staging/Preview builds from targeting Production (`nyeuhreixmpajemmhhwb`) and vice versa.
- **Architectural Debt:** `createGatewayAdapter` is not yet backed by a deployed BFF (`GAP-L04`); direct `supabase.from()`/`supabase.rpc()` calls remain alongside `platformClient` (exact live count recorded by `scripts/audit_platform_health.mjs`).
