# 103 — Trek Operations & Admin Panel Acceptance Report

**Date:** 24 Dec 2026 · **Scope:** Parts 3 & 4 (`src/admin/AdminRouter.jsx`, `Dashboard.jsx`, 27 `src/admin/modules/*`, 23 `src/admin/editors/*`, `src/trekLead/TrekLeadPortal.jsx`, `operationsOps.ts`, `emailTemplates.ts`).

---

## 1. Local Fixes Completed

| File | Fix | Severity | Result |
|---|---|---|---|
| `src/admin/AdminRouter.jsx:257` | Removed undeclared `!assignmentError` `ReferenceError` on `/control-room/setup` | **P0** | Fixed (`!access.reason`) |
| `src/trekLead/TrekLeadPortal.jsx:223` | Replaced invalid `.catch()` on PostgREST `supabase.rpc('resolve_lead_plan_token')` with `try/catch` | **P0** | Fixed; URL token scrub now executes |
| `src/admin/modules/EmailConfigurationView.jsx:138-156` | Aligned provider options to `resend`, `google_oauth_gmail`, `smtp` (matching `operationsOps.ts:65`) & made verification status read-only | **P1** | Fixed |
| `supabase/functions/admin-secure-ops/operationsOps.ts:256-280` | Moved `is_default: false` clear behind successful upsert (excluding `saved.id`) | **P1** | Fixed |
| `supabase/functions/admin-secure-ops/operationsOps.ts:1153,1057,1357,313,357` | Invalid cert emails marked `'skipped_invalid'` + counted; `sanitizeHeaderText` on subjects; `audit_log` on `ops_send_test_campaign_email` | **P1** | Fixed |
| `supabase/functions/admin-secure-ops/emailTemplates.ts:485-501` | `post_trek_thankyou` now renders `certificate_ref` & `portal_url` when supplied | **P2** | Fixed |
| `src/admin/editors/useAdminCatalogue.js:133-195` | Reordered `trek_itinerary_days` sync to **insert-first + rollback-on-error** before deleting old rows | **P1** | Fixed |
| `src/admin/modules/TrekLeadManagementView.jsx:10,332-339` | Scoped `canMutateFn('bookings','update\|approve')`; fixed bus seat double-counting on reassignment | **P1** | Fixed |
| `src/admin/modules/CertificateManagementView.jsx:35` | Scoped `canMutateFn('bookings','approve') \|\| canMutateFn('reviews','moderate')` | **P1** | Fixed |
| `src/admin/modules/CollectionMonitoringView.jsx:12,171` | Scoped `canMutateFn('bookings','update\|approve')`; surfaced `booking_documents.insert` error | **P1** | Fixed |
| `src/admin/modules/GroupUpdatesView.jsx:40` | Scoped `canMutateFn('bookings','update\|approve')` | **P1** | Fixed |
| `src/admin/editors/ReviewModerationView.jsx:961` | `rel="noreferrer"` → `rel="noopener noreferrer"` (`bareNoreferrer: 0` in `audit_platform_health.mjs`) | **P2** | Fixed |
| `src/admin/Dashboard.jsx:528-533` | Removed internal `'Step 62'` / `'Pending Step 62 RPC'` UI fallback copy | **P2** | Fixed |

---

## 2. Admin Module Status Matrix (Key Operational Modules)

| Module | CRUD / Filters / Page | RBAC Status | Remaining Open Gaps |
|---|---|---|---|
| `Dashboard.jsx` | Live KPI RPC + audit log | Nav cap | Overview count queries run regardless of cap; fallback label wording (`:512`) |
| `TrekManagementView.jsx` | Create/Edit/Archive, filter, no page | Scoped `canMutate('treks'\|'cms','edit')` | Ignores `useAdminCatalogue().error`; missing form fields (`offerPrice`, `featured`, `displayOrder`, `fromBangalore`, `highlights`, `importantInfo`, `badge`, `maxGroupSize`/cutoff); no confirm on archive |
| `TripStatusView.jsx` | Lifecycle RPC + search | Zero-arg `canMutate()` (`:49`) | Tighten to `('treks','publish')` |
| `TicketBookingManagementView.jsx` (A–J) | Full booking/pay/cancel/cert tabs; `.limit(200-500)` | **Fixed** (scoped) | No pagination; client KPI truncation; raw `<div>` modals lack focus trap/Esc; `window.prompt` (`:320`); Step 70 RPCs unwired |
| `TicketCreationForm.jsx` | Create ticket + PDF | Inherits scoped prop | Tax checkbox mismatch vs server; `booking_documents` error now surfaced |
| `BookingsView.jsx` | Read-only latest 50 | Nav cap only | Ignores query `error` (`:4`) |
| `TrekLeadManagementView.jsx` | Dep/pickup/lead/bus/pax | **Fixed** (scoped) | Ignores 8/9 query errors; no trek/date filter on booking dropdown (`:647`); no `departure_incidents`/`booking_cutoff_at` UI; no revoke confirm |
| `TrekLeadParticipantSheetPanel.jsx` | Plans/guides/pax/review | Inherits scoped prop | Ignores 7 detail errors; delete-before-insert `trek_lead_plan_guides` (`:235`); `href='#'` signed URL fallback (`:699`) |
| `CollectionMonitoringView.jsx` | Verify/reject + CSV/PDF | **Fixed** (scoped) | Ignores 7 load errors; no reject confirm / required reason; capped client KPIs |
| `GroupUpdatesView.jsx` | Campaigns/templates/import/send | **Fixed** (scoped) | Ignores 8 load errors; `trekOptions.slice(0,12)` truncates selector (`:574`); non-atomic counters (`operationsOps.ts:404`) |
| `CertificateManagementView.jsx` | Batches/approve/dispatch/revoke | **Fixed** (scoped) | Ignores 5 load errors; orphan batch if items insert fails; handler-level `canMutate` guard; confirm dialogs |
| `EmailConfigurationView.jsx` | Sender identity upsert | Owner + step-up | Ignores load error (`:26`); contract **fixed** |
| `OperationsReportsView.jsx` | Server RPC + audited CSV | Nav + RPC | **PASS** (clean error & migration banners) |
| `BusinessFinanceView.jsx` | Finance + Customer 360 | Nav cap | No loading indicator; `.limit(200)` KPI truncation |
| `ReviewModerationView.jsx` | Full CRUD/mod/QR/XLSX, `PAGE=25` | Properly scoped | `bareNoreferrer` **fixed** |
| Other 15 zero-arg `canMutate()` editors/modules | See audit list | Zero-arg `canMutate()` | `PrivacyComplianceView`, `CampaignManagerView`, `CloudAndBackupView`, `EmailSmtpView`, `EnterpriseCmsViews`, `HomestayManagerView`, `RevisionsApprovalsView`, `SecurityOperationsView`, `StateManagerView`, `ThemeStudioView`, `TrekExtrasView`, `CertificateParticipantsPanel`, `SocialLinksEditor`, `TrekGuidelinesEditor`, `TripStatusView` |

---

## 3. Trek Permits, Notifications & Trek Lead Isolation Gaps (Documented, Not Altered Hosted)
- **Permits:** No structured permit upload/number/authority/expiry workflow exists — only free-text `permits_and_restrictions`.
- **Notifications missing:** `docs_required` (no template/trigger), `permit_update` (no template/trigger), `departure_reminder` (allowlisted, no `emailTemplates.ts` case/scheduler).
- **Over-broad baseline RLS (`35_...sql:408-422`):** `bookings_assigned_lead_read` returns full financial/email columns to assigned leads (masked client-side only); `passenger_assign_lead_read` returns all pickups (unfiltered when `"All Pickups"` selected in `TrekLeadPortal.jsx:323`).
- **Single-use token (`99_...sql:424-448`):** `resolve_lead_plan_token` is `STABLE` and never marks `used_at`; reusable until expiry/revoke.
- **Recommended next PR:** Atomic lead-outbox claim (`operationsOps.ts:906`), revoke prior token only after `deliveryStatus === 'sent'` (`:1296`), SQL `112_` view/RPC column scoping for Trek Leads, and `VOLATILE` single-use token update.
