# 80 — Admin Panel Complete Audit (All 67 Files in `src/admin/`)

**Date:** `2026-12-24` · **Scope:** All `67` files under `src/admin/` (`11` root, `23` editors, `6` IAM, `27` modules), plus `src/trekLead/TrekLeadPortal.jsx`, `src/services/platform/supabaseAdapter.js`, and `supabase/functions/admin-secure-ops/*.ts`.  
**DOM XSS Check:** Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, or `document.write` sinks in `src/admin/` or `src/trekLead/`.

> [!NOTE]
> Local `supabase/migrations/` only contains 4 stage migrations, so server-side schema verification used `ANTHARIKSHA_STAGING_SQL/` (Steps `01`–`111`, `311` SQL files total). Items marked **FIXED (79)** were repaired and re-verified locally in this directive; items marked **OPEN** are tracked P2/P3 hardening backlog items.

---

## 1. Critical Defects Found & Fixed in This Directive

| Priority | Module / File | Exact Bug | Status |
|---|---|---|---|
| **P0** | `supabaseAdapter.js:32` / `CloudAndBackupView.jsx:134-143` | `repository.list()` ignored `offset` (no `.range()`) — backups duplicated rows `0..999` ×50 and dropped rows ≥1,000 | **FIXED (79)** — `.range(start, start + pageLen - 1)` implemented |
| **P0** | `bookingOps.ts:690` | Called undefined `resolveTransport(...)` instead of `resolveMailTransport(...)` → HTTP 500 retrying `admin_new_enquiry_alert` | **FIXED (79)** |
| **P0** | `AnnouncementManager.jsx:114,147,150` | Raw ISO timestamps blanked `<input type="datetime-local">`, wiping `starts_at`/`ends_at` to `null` on edit save | **FIXED (79)** — `toDatetimeLocal()` added |
| **P0** | `Dashboard.jsx:466` | Selected nonexistent `audit_log.table_name` (`schema.sql` has `entity`) → `recentAudit: []` | **FIXED (79)** — selects `entity` |
| **P0** | `TicketBookingManagementView.jsx:146` | Selected nonexistent `treks.price_inr` (SQL has `price`) → silently failed query | **FIXED (79)** — selects `price` |
| **P0** | `WhatsAppCommunicationView.jsx:211` | Displayed `ev.recipient_email` (`email_events` stores `recipient_masked`) → `undefined` | **FIXED (79)** — `recipient_masked \|\| recipient_email` |
| **P0** | `CatalogueImportView.jsx:227-295` | `itinerary_days`/`pricing` inserted zero rows yet marked `'imported'`/`applied: true`; FAQ `.catch(() => {})` incremented `appliedCount` | **FIXED (79)** — rejects unsupported types; counts only succeeded FAQ inserts |
| **P0** | `TrekLeadParticipantSheetPanel.jsx:212,234-236` | Reset `participant_count` to `0` on save without re-upload; deleted guides ignoring `{ error }` | **FIXED (79)** — preserves count; checks delete error |
| **P0** | `ReviewQrAndExportPanel.jsx:190-191` | Swallowed revoke failure yet incremented `rotatedCount` and toasted revoked | **FIXED (79)** — counts only succeeded revokes, reports failures |
| **P0** | `useAdminCatalogue.js:122-171` / `TrekManagementView.jsx:164` | Silent `.catch(() => {})`/`catch {}` on itinerary day delete/insert; `quickStatus` triggered full itinerary rewrite | **FIXED (79)** — errors surfaced via `warning`; `skipItinerarySync: true` on `quickStatus` |
| **P1** | `adminSessionContext.jsx:150-156` + 5 views (`61` refs) | `canMutate` exported as 0-arg fn ignoring permission keys & overrides; used as boolean (always truthy!) in `TicketBookingManagementView`, `CollectionMonitoringView`, `CertificateManagementView`, `TrekLeadManagementView`, `GroupUpdatesView` | **FIXED (79)** — permission-aware `canMutate(moduleKey, action)` + invoked in all 5 views |
| **P1** | 6 views (`EditorShell` prop typo) | Passed `actions=` instead of `action=`, hiding LiveBadge + Refresh/Sync buttons | **FIXED (79)** — fixed in all 6 views |
| **P1** | `GroupUpdatesView.jsx:137-156` | Did not clear `waInviteUrl` when switching to a departure with no link (cross-departure invite leak) | **FIXED (79)** |
| **P1** | `CollectionMonitoringView.jsx:76-122,247-293,364-410,465-511` | 4× duplicate `exportReconciliationPdf`/`exportRosterPdf` declarations (incl. inside `Stat()`) | **FIXED (79)** — kept single component-level pair |
| **P1** | `TamilNaduTourismView.jsx:135,166,183,210,231,249` | Destructured `{ error }` from throwing `platformClient.repository.*` calls; allowed `http://` source URL | **FIXED (79)** |
| **P1** | `GroupPicturesManager.jsx:80` | Omitted `batch_code` from `batches` SELECT (always `undefined`) | **FIXED (79)** |
| **P1** | `TicketBookingManagementView.jsx:1330` | Displayed `booking.customer_name` instead of `booking.full_name` | **FIXED (79)** |
| **P1** | `adminSessionContext.jsx:282-286` | `ended.current = true` before unguarded `signOut()` deadlock | **FIXED (79)** — resets `ended.current` on rejection |
| **P1** | `AdminRouter.jsx:192,254` | Setup URL missed `/antariksha-control-panel/setup` and routed `assignmentError` to setup screen | **FIXED (79)** |
| **P1** | `CloudAndBackupView.jsx:247-264` | `saveBackupPolicy` lacked `busy` guard | **FIXED (79)** |
| **P1** | `operationsOps.ts:439-477,614,1064,1088,1120,1238-1253` | Fail-open marketing consent, unguarded date parse, swallowed RPC errors, non-atomic cert batch dispatch, premature token revoke | **FIXED (79)** |

---

## 2. Complete Module-by-Module Matrix

| Module | Files | CRUD | Auth / MFA / RBAC | Validation | Persistence / Refresh | Realtime | Remaining Open Items |
|---|---|---|---|---|---|---|---|
| **Router, Auth & Session** | `AdminRouter`, `Login`, `MfaChallenge`, `MfaEnroll`, `AdminSetup`, `adminAccess`, `adminSessionContext`, `signInErrors`, `EnvironmentNotice` | R/U | Server AAL2 + `admin_session_valid` + step-up; `canMutate` **FIXED** | Client lockouts advisory only | `SessionGuard` **FIXED** | Auth listener | OPEN (P2/P3): `AdminRouter:57` health check ignores `!res.ok`; `Login:21,86,90` unguarded `sessionStorage`; `MfaChallenge:154` uncleared timer |
| **Dashboard Shell** | `Dashboard.jsx` | R | `canAccess` filters cards | — | `audit_log.entity` **FIXED** | Yes | OPEN (P2): inline arrows in `VIEWS` remount Finance/Security/Cloud on shell re-renders; `Dashboard:282` `.catch(() => {})` on step-up; `LiveStatsRow` ignores query errors |
| **Shared Hooks** | `editors/_shared.jsx`, `AdminDialog.jsx` | R | Caller-owned | — | 8s timeout non-aborting | Recreates channel on `:${version}` | OPEN (P2): `_shared.jsx:65-70` stale error, `:94-98` channel churn, `:106` missing `query` dep, `:234-240` `LiveBadge` ignores props |
| **IAM Center** | `IamCenter`, `MembersPanel`, `MfaPanel`, `ActivityPanels`, `IamShared`, `RecoveryCodesGate`, `iamPolicy` | R/C/U/D | Strong DB-first auth via `iam.ts` | Strong | Reloads after actions | No | OPEN (P2): `MembersPanel:260` `resend` missing `busy`; `:87` unguarded `Date`; `MfaPanel:180` ignores AAL error; `:191` `remove` missing `busy` |
| **Trek Catalogue & Itinerary** | `TrekManagementView`, `useAdminCatalogue`, `ItineraryEditor`, `CatalogueFilterBar` | R/C/U | `canMutate` args fixed | `buildTrekSavePayload` solid | `quickStatus` & day-sync errors **FIXED** | Indirect | OPEN (P1/P2): Atomic DB RPC for `treks` + `trek_itinerary_days`; `useAdminCatalogue:33-62` reload seq guard & secondary load errors; `ItineraryEditor:203` double-submit ref + unsaved exit warning |
| **Pricing Editor** | `PriceEditor.jsx`, `useAdminCatalogue.js` | R/U | Atomic Step-111 RPC + `40001` lock | `validatePricingInput` solid | `default` > `standard` aligned | No | OPEN (P3): `PriceEditor:31` ignores `error` from hook; `:142` Cancel enabled during `saving`; `:245` hardcoded `(INR)` |
| **Catalogue Import** | `CatalogueImportView.jsx` | R/C | Server RLS | Validator solid | Unimplemented types blocked, FAQ count **FIXED** | No | OPEN (P2): Add real handlers for `itinerary_days`/`pricing` imports; surface `catalogue_import_rows` error; remove 250/200 silent caps; dup-slug recheck in validator |
| **Campaigns & Packages** | `CampaignManagerView`, `CampaignPackagesPanel` | R/C/U/D | RPC-backed | Strong | Reload resets sibling drafts | No | OPEN (P2): Cancel guards & preserve dirty sibling edits; confirm dialog on `CampaignManagerView:142` `remove()` |
| **Coupons** | `CouponManagerView` | R/C/U/D | RPC-backed | Strong | Solid | No | OPEN (P3): `52` `treks.error` ignored; `167` modal reopen race |
| **Bookings & Tickets** | `TicketBookingManagementView`, `TicketCreationForm`, `BookingsView`, `PlanningRequestsView` | R/C/U | `canMutate` **FIXED**; `action=` **FIXED** | Quote prefill **FIXED** | `price` & `full_name` **FIXED** | Partial | OPEN (P2): `TicketBookingManagementView:153` error tally; `:347,367` `busy` guards; `:419` 300-row revenue sum; `:965` `date_label` vs `batch_code`; `:1407` refund validation; `TicketCreationForm:32` frozen `payment_date` & `:387` UUID check; `PlanningRequestsView:35` null `phone.replace` |
| **Collections** | `CollectionMonitoringView` | R/U | `canMutate` & `action=` **FIXED** | — | Duplicate PDF fns **FIXED** | Partial | OPEN (P2): Check all 7 query errors; avoid summing `outstanding_paise` over `limit(500)`; surface doc/email errors |
| **Certificates** | `CertificateManagementView`, `CertificateParticipantsPanel` | R/C/U | `canMutate` & `action=` **FIXED**; Step `105` queueing **FIXED** | Step `105` email check | Non-transactional batch+item inserts | No | OPEN (P2): Check errors at `:62-96,193,233`; disable approval checkbox when `!canMutate`/dispatched; Edge creation of `certificates` rows + retry selector; `certificateBatch.js` email dedupe note |
| **Reports & Finance** | `OperationsReportsView`, `BusinessFinanceView` | R | Ops RPCs server-enforced | Good | Finance 200-row cap | No | OPEN (P2): `OperationsReportsView:44-72` request seq guard; `BusinessFinanceView:34-48` query error handling & pagination |
| **Reviews & QR** | `ReviewModerationView`, `ReviewQrAndExportPanel` | R/C/U/D | RPC-backed; Step `104`/`110` hardened | Good | Fake revoke count **FIXED** | Yes | OPEN (P2): `ReviewModerationView:142` 500-row cap & `.catch(() => {})` on audit load (`:352`); QR modal cancel during `busy` & stale `tokens` closure |
| **Messages & WhatsApp** | `MessagesView`, `WhatsAppCommunicationView` | R/U | `MessagesView` lacks `canMutate` | — | `recipient_masked` **FIXED** | Yes | OPEN (P2): `MessagesView` `canMutate`/busy/error; `WhatsAppCommunicationView:66` accurate non-live badge |
| **Group Updates & Google** | `GroupUpdatesView`, `GoogleIntegrationsPanel` | R/C/U | `canMutate` & `action=` **FIXED** | Sheet header checks | `waInviteUrl` reset **FIXED** | No | OPEN (P2): Query error checks (`:103-129`); surface Edge batch errors (`:327,465,947`); non-transactional campaign+recipients insert; `ops_process_campaign_batch` atomic counter SQL; `pending_provider_config` retry |
| **Email Config & SMTP** | `EmailConfigurationView`, `EmailSmtpView` | R/C/U | Step-up wired; `action=` **FIXED** | Good | Realtime wipes SMTP form | Yes | OPEN (P2): Guard `EmailSmtpView:32-34` Realtime reset while dirty; `saveTemplate` `busy` guard; `EmailConfigurationView:26` error check |
| **Trek Lead Mgmt & Sheet Panel** | `TrekLeadManagementView`, `TrekLeadParticipantSheetPanel` | R/C/U/D | `canMutate` & `action=` **FIXED** | Bus cap server-side needed | `participant_count` & guide delete **FIXED** | No | OPEN (P2): Remove silent Edge→direct-DB fallbacks (`:166-292`); surface 8/9 query errors; `reviewReport` `busy` guard; clear file input |
| **Media & Galleries** | `ImageManager`, `GalleryManager`, `GroupPicturesManager` | R/C/U/D | `GroupPicturesManager` excludes `editor` | `GalleryManager:42` video check | `batch_code` **FIXED** | Yes | OPEN (P2): Guard Realtime resets in `ImageManager:21-30`; add `canMutate`/`busy` & fix 10–12s unlock timers; multi-upload per-file validation |
| **Enterprise CMS & Legacy Editors** | `EnterpriseCmsViews`, `AnnouncementManager`, `TermsEditor`, `CategoryManager`, `TrekGuidelinesEditor`, `SocialLinksEditor`, `PrivacyComplianceView` | R/C/U/D | `Announcement`/`Terms`/`Category` lack `canMutate`; `Privacy` over-broad | `AnnouncementManager` dates **FIXED** | Realtime wipes `Terms`/Drafts | Yes | OPEN (P2): Guard Realtime form resets; `UnifiedCmsManagerView` inline buttons (`:728,779`) & `busy` state; `AnnouncementManager` `link_url`/`ends_at>=starts_at`; `SocialLinksEditor` accessible modal |
| **State / Homestay / Extras / Trip Status** | `TamilNaduTourismView`, `StateManagerView`, `HomestayManagerView`, `TrekExtrasView`, `TripStatusView` | R/C/U/D | `TamilNaduTourismView` contract **FIXED** | `https://` **FIXED** | Solid | Yes | OPEN (P3): Surface secondary `treks.error`/`states.error`; `handleDeleteImage` `busy` guard; missing `alt_text`/`title` checks |
| **Revisions / Security / Cloud / Theme** | `RevisionsApprovalsView`, `SecurityOperationsView`, `CloudAndBackupView`, `ThemeStudioView` | R/C/U | Backup pagination **FIXED**; `saveBackupPolicy` `busy` **FIXED** | Strong Theme validation | Cloud Realtime wipe open | Yes | OPEN (P2): `SecurityOperationsView:29` empty `catch`, `:66` `busy`; `CloudAndBackupView:45-51` dirty guard; `ThemeStudioView:238-290` load seq guard |
| **Trek Lead Portal (Boundary)** | `src/trekLead/TrekLeadPortal.jsx` | R/C | Isolated `trek_lead_profiles` | Token check | Orphaned `ops-evidence` file on DB fail | No | OPEN (P2): Delete uploaded `ops-evidence` object if DB insert fails; check `bookings` RLS live on Staging; surface `ops_notify_collection_submitted` error |

---

## 3. Refresh / Save Verification Priority
All P0 data-corruption / fake-success / blank-UI bugs are **fixed locally**. Before enabling full live staff operations on Staging, verify every remaining OPEN P2 dirty-form Realtime guard (`ImageManager`, `TermsEditor`, `EmailSmtpView`, `CloudAndBackupView`, `EnterpriseCmsViews`) and atomic itinerary-day RPC during live MFA QA.
