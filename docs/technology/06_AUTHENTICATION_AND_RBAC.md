# 06 — Authentication and RBAC

**Date:** 2026-12-22 · **Identity Provider:** Supabase Auth (GoTrue PKCE + Google OAuth + TOTP MFA)

## 1. Role Hierarchy & Portal Isolation

| Role | Portal / Entry | Authentication | Authorisation Enforcement |
| --- | --- | --- | --- |
| **Anonymous Visitor** | Public site, `/review` (open mode), `/verify-certificate` | None | Public `SELECT` RLS + governed RPCs (`submit_open_trek_review`, `verify_trek_certificate`) |
| **Customer** | `/login`, `/register`, `/profile`, `/my-bookings`, `/account/privacy` | Email/password or Google OAuth (PKCE), lockout after 5 failures | `auth.uid()` RLS ownership policies; `customer_set_enquiry_contact_channel` (`42501` cross-user deny) |
| **Trek Lead** | `/trek-lead`, `/lead-portal` | Scoped account invite (`ops_invite_trek_lead`) + plan token | `fn_lead_can_access_plan()` + `fn_ops_evidence_plan_id()` (`ops-evidence` private bucket); **zero Control Room admin privileges** |
| **Admin / Moderator / Ops** | `/control-room`, `/antariksha-control-panel` | Email/password + **TOTP MFA (`aal2`)** | `admin_role_assignments`, bound `privileged_sessions`, `admin_session_valid()`, `auth.getUser()` inside `admin-secure-ops/authz.ts` |

## 2. Hardened Controls (Verified Locally)

- **PKCE & safe return paths:** `safeInternalPath()` (`src/lib/safeRedirect.js`) blocks `//`, `\`, control chars, cross-origin URLs, and paths `> 2048` chars; `ProtectedCustomerRoute` (`src/app/AppRouter.jsx`) now preserves `pathname + search + hash` safely.
- **Fixed non-enumerating errors:** `src/lib/authFlow.js` prevents account enumeration and `?error_description=` phishing.
- **Unified password policy:** `ProfilePage.jsx`, signup, and password reset all enforce `customerPasswordProblems()` / `passwordProblems()` (admin).
- **Safe callback & timer handling:** `AccountPages.jsx` handles `exchangeCodeForSession()` rejections with `.catch()`, `cancelled` guard, and `adminTimerRef` cleanup; `CustomerAuthPanel.jsx` clears auth/Google timers on unmount.
- **Hard sign-out cleanup:** `AdminRouter.jsx` `hardSignOut()` clears `anth-auth-*` PKCE keys alongside session revocation.
- **Anti-hijack lead invite:** `ops_invite_trek_lead` validates `body.user_id` matches the target email via `getUserById()`.
- **No spurious sign-in emails:** `USER_UPDATED` no longer triggers `triggerCustomerSignInNotification` (`src/lib/auth.js`).
- **Authenticated payment config:** `payment-gateway` verifies `auth.getUser(token)` **before** serving `action === 'config'`.

## 3. Open Auth / RBAC Decisions & Improvements

1. **Trek Lead MFA Policy:** Currently lacks an enforced AAL2 MFA gate; owner must decide whether to require MFA for Trek Leads handling participant PII/collections.
2. **Shared `localStorage` Key (`anth-auth`):** Customer and Admin shells share the same origin `localStorage` auth key; evaluate dedicated storage keys/subdomains in a controlled auth release.
3. **`SessionProvider` Context:** Refactor `useSession()` (`src/lib/auth.js`) to a single React Context listener to eliminate duplicate listeners across components.
4. **Admin reviewer-email / moderation notes lock (Prod):** Execute `02_PROD` (Decision E) and `03_PROD` (Decision D) **only after** deploying `get_my_reviews()` frontend to Production.
5. **Live OAuth + MFA E2E:** Run live Google OAuth PKCE + TOTP enrollment/challenge/recovery tests on Staging with real test accounts.
