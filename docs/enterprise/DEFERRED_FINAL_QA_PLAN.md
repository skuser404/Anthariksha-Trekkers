# Deferred Final Formal QA Plan

**Date:** 2026-12-15  
**Scope:** End-to-end Staging & Pre-Production verification plan held pending owner SQL execution and credentials configuration.

> [!NOTE]
> Per Section A & Section L rules, the final formal interactive live-environment QA phase and remote database mutations were **not** executed during this local implementation pass.

## 1. Prerequisites Before Launching Final QA

1. Owner reviews and manually executes pending approved SQL scripts in **Staging (`uygidabjpzbcmmgwnrku`)** via Supabase SQL Editor (starting with any unapplied steps in `45`, `47`, `50`, `52`, `54`, `60`, `62`, `66`).
2. Edge Functions (`admin-secure-ops`, `public-catalogue` if used) redeployed on Staging with updated allowed origins.
3. Staging Vercel Preview deployment updated from verified branch commit.
4. Super Admin account bootstrapped with hardware/TOTP MFA (`AAL2`) + recovery codes.

## 2. Staging QA Execution Matrix (Deferred)

1. **Authentication & OAuth QA:** Customer registration, email sign-in, Google OAuth return preserving pending trek & pending campaign popup `?redeemCoupon=...` redirect without consuming coupon on login.
2. **Booking & WhatsApp Channel QA:** Submit enquiry choosing `Continue via WhatsApp` (+91 & international country code validation) and `Continue via Email`; confirm `[Follow-up channel: ...]` persistence, non-mandatory promotional opt-in (`false` default), enquiry PDF download, and official CMS `wa.me` handoff.
3. **Campaign Popup & Server Coupon QA:** Enable a seasonal campaign popup via Admin SQL/Editor (`popup_enabled = true`), verify single display per cooldown window, verify coupon reservation only on enquiry submission, verify conversion to `applied` upon `admin_create_ticket`.
4. **Admin Step 62 Reporting & Customer 360 QA:** Load Control Centre `LiveStatsRow` (`admin_dashboard_summary`), run all 9 server reports + Customer/Trek Lead/Communication tabs in `OperationsReportsView`, verify formula-safe CSV downloads, verify Trek/Status/Date filters and `AT-TKT|` QR string in `TicketBookingManagementView`, and inspect Customer 360 history/consent view in `BusinessFinanceView`.
5. **Trek Lead Portal QA:** Verify Trek Lead sees strictly assigned departures (`trek_lead_assignments`), attendance/pickup updates, and collection report submission (`collection_reports`).
6. **Responsive & Accessibility QA:** Inspect `1440×900`, `768×1024`, and `375×812` viewports (public site, popup sheet, booking modal, Control Room) with `prefers-reduced-motion: reduce`.
