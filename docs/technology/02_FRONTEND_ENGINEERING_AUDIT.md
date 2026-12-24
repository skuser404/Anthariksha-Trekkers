# 02 — Frontend Engineering Audit

**Date:** 2026-12-22 · **Scope:** `src/` React 18.3.1 application (excluding protected `ReviewPage.jsx`, `ReviewModerationView.jsx`, `reviews.js`, and SEO-owned logic).

## 1. Architecture, Routing & State Controls

- **Strengths `[SOURCE]`:** Modular domain split across 10 directories; 52 routes with inner-page `React.lazy()`; shared stacked-dialog coordinator (`src/design/scrollLock.js` + `Modal.jsx` with reference counting, Lenis state restoration, topmost Escape, focus trap/restoration); `@media (prefers-reduced-motion: reduce)` and `focus-visible` rings; zero `eval`/`new Function`/`innerHTML`/`outerHTML`/`document.write`.
- **Error Boundaries & Deploy-Skew Recovery (Fixed Locally):**
  - `src/app/AppRouter.jsx`: `PublicErrorBoundary` wraps the global shell (`root-shell-boundary`), main route outlet, and `ExperienceModalOverlay` (`exp-modal-boundary`).
  - `src/App.jsx`: Dedicated `"The Trek Lead Portal"` boundary/loader text (no longer reuses Control Room text).
  - `src/main.jsx`: `vite:preloadError` listener triggers a guarded single reload (`sessionStorage`) on post-deploy chunk mismatch.
  - `src/app/AppRouter.jsx` *(fixed in this programme)*: `ProtectedCustomerRoute` now preserves `location.pathname + location.search + location.hash` across login redirects (validated by `safeInternalPath()`).

## 2. Remediated Frontend Defects (Across Audit + CTO Programme)

| File | Defect | Fix Applied | Status |
| --- | --- | --- | --- |
| `src/admin/Dashboard.jsx` | All ~38 admin views eagerly imported (`1,009.6 KiB` chunk); wildcard Realtime storm | Converted to `React.lazy()` + `<Suspense>`; scoped Realtime to 4 tables, `1000ms` debounce | Tested locally |
| `src/admin/modules/GroupUpdatesView.jsx` | Dropped 100% of Trek Lead plan participants (`trek_id` omitted); unsandboxed HTML preview | Selects `trek_lead_plans(trek_id)` & flattens; preview sandboxed in `<iframe sandbox="">` | Tested locally |
| `src/admin/modules/WhatsAppCommunicationView.jsx` | Regex-only channel filter misclassified new WhatsApp enquiries | Prefers `e.preferred_contact_channel === 'whatsapp'` | Tested locally |
| `src/admin/modules/TicketBookingManagementView.jsx` | Silent error swallowing across 18 core queries | Displays error toast count when any query fails | Tested locally |
| `src/admin/Login.jsx` | Unassociated email/password `<label>` tags | Added `htmlFor`/`id` (`admin-login-email`, `admin-login-password`) | Tested locally |
| `src/admin/modules/ThemeStudioView.jsx` | `window.open(..., '_blank')` missing `noopener` | Added `'noopener,noreferrer'` | Tested locally |
| `src/trekLead/TrekLeadPortal.jsx` | Refetch loop on participant click; spoofable MIME check; silent errors | Broke `selectedParticipantId` dep loop; magic-byte `validateImageFile()`; `cancelled`/`.catch()`; load error UI | Tested locally |
| `src/modules/design_team/pages/ProfilePage.jsx` | Weak `length < 8` password check | Enforces `customerPasswordProblems()`, `passwordProblemMessage()`, `describeAuthError()` | Tested locally |
| `src/modules/design_team/pages/MyBookingsPage.jsx` | Crash on `null` `p.payment_method.toUpperCase()` | Null-guarded method & reference | Tested locally |
| `src/modules/design_team/pages/AccountPages.jsx` | `exchangeCodeForSession()` lacked `.catch()`; uncancelled redirect timer; inaccurate "GST invoices" copy | Added `.catch()` + `cancelled`; `adminTimerRef` cleanup on unmount; updated copy to "invoices" | Tested locally |
| `src/modules/design_team/pages/PrivacyDashboardPage.jsx` | Synchronous `URL.revokeObjectURL()`; uncaught export errors | `try/catch` + `3000ms` delayed revoke | Tested locally |
| `src/modules/design_team/pages/CertificateVerifyPage.jsx` | Exposed raw `rpcErr.message` / `err.message` | Routed through `sanitizeUserErrorMessage()` | Tested locally |
| `src/modules/design_team/pages/UnsubscribePage.jsx` | Missed async `user.email` hydration; raw `err.message` | `useEffect` hydrates if untouched/empty; `sanitizeUserErrorMessage()` | Tested locally |
| `src/modules/design_team/pages/HomePage.jsx` | Duplicate `withExplorerSection(ordered)` call | Removed dead duplicate call | Tested locally |
| `src/components/BookingModal.jsx` | Closable while `submitBusy`; duplicate `setWhatsappOptIn(false)` | Blocks `closeAll()` when busy; removed duplicate reset | Tested locally |
| `src/components/auth/CustomerAuthPanel.jsx` | Uncancelled auth/Google fallback timeouts; missing explicit `noopener` | Tracked timer refs cleared on unmount; `rel="noopener noreferrer"` | Tested locally |
| `src/lib/hooks.js` | Stale `busy` closure & uncancelled cooldown timer in `useGuardedSubmit` | Synchronous `busyRef` lock + `mountedRef` + `clearTimeout` cleanup | Tested locally |
| `src/app/ScrollManager.jsx` | Uncaught `decodeURIComponent` `URIError`; uncancelled `rAF`/`setTimeout` | `try/catch` + full unmount cleanup | Tested locally |
| `10` public/admin components (`13` sites) | `rel="noreferrer"` without explicit `noopener` | Upgraded to `rel="noopener noreferrer"` *(protected `ReviewModerationView.jsx:879` left untouched)* | Tested locally |

## 3. Remaining Frontend Backlog

- **Monolithic file decomposition:** `ThemeStudioView.jsx` (`~94 KB`), `themeCatalog.js` (`~93 KB`), `ReviewPage.jsx` (`~75 KB`, protected), `TicketBookingManagementView.jsx` (`~74 KB`), `LegalPages.jsx` (`~72 KB`), `TrekLeadPortal.jsx` (`~60 KB`).
- **Shared `SessionProvider` Context:** `useSession()` (`src/lib/auth.js`) still creates one auth listener per consumer.
- **Full accessibility audit (axe-core + NVDA/keyboard):** Roster placeholder-only inputs in `BookingModal.jsx`, remaining live regions, and real browser focus verification at `375×812` & `1280×800`.
- **Pagination:** `TicketBookingManagementView.jsx` still runs concurrent initial queries with `limit(200..500)` rather than per-tab server-side pagination.
- **Error hygiene sweep:** Remaining `rawErrMessageSites` count tracked automatically by `scripts/audit_platform_health.mjs`.
