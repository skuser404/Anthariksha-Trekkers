# Authentication Integration Report — Anthariksha Trekkers

| | |
|---|---|
| **Project** | Anthariksha Trekkers (`nyeuhreixmpajemmhhwb`) |
| **Date** | 26 November 2026 |
| **Auth files inspected** | `src/lib/supabase.js`, `src/lib/auth.js`, `src/modules/design_team/pages/AccountPages.jsx`, `src/modules/design_team/header/ProfileMenu.jsx`, `src/modules/design_team/header/MainHeader.jsx`, `src/app/AppRouter.jsx`, `src/admin/AdminRouter.jsx` |

---

## 1. Supabase Auth Configuration Observed (`GET /auth/v1/settings`)

| Setting | Value | Implication |
|---|---|---|
| `external.email` | `true` | Email + password auth is enabled. |
| `external.google` | `false` | Google OAuth is **not** enabled yet (pending decision D5). |
| `external.phone` | `false` | Phone OTP is **not** enabled. |
| `disable_signup` | `false` | Self-service sign-up is open on the project. |
| `mailer_autoconfirm` | `false` | **Email confirmation is required.** `signUp()` returns `session: null` until the user clicks the email confirmation link. |
| `flowType` (client) | `pkce` | `detectSessionInUrl: false`; `/login` exchanges `?code=` via `supabase.auth.exchangeCodeForSession(code)`. |
| `storageKey` (client) | `anth-auth` | Shared between customer `/login` and admin `/control-room`. |

---

## 2. Implementation & Verification Matrix

| Capability | Code Location | Status | Observed Evidence / Notes |
|---|---|---|---|
| **Env & Client Initialization** | `src/lib/supabase.js`, `.env.local` | ✅ Verified | `supabaseEnabled = true`; `GET /auth/v1/health` returns `200` (`GoTrue v2.199.0`). |
| **Login UI (`/login`)** | `AccountPages.jsx` | ✅ Verified | Renders Sign in / Register tabs (no `"Accounts aren't available here yet"`). |
| **Register Route (`/register`)** | `AppRouter.jsx`, `AccountPages.jsx` | ✅ Verified | Fixed Claude L1: `/register` now opens the `Register` tab (`Create account`) instead of 404. |
| **Form Validation** | `AccountPages.jsx:82-99` | ✅ Verified | Empty submission shows `"Enter a valid e-mail address."` and `"Enter your password."`; signup requires name >= 2 chars and password >= 8 chars. |
| **Invalid Login Error Handling** | `src/lib/auth.js:signIn` | ✅ Verified (live) | Submitting `nonexistent-test@example.invalid` / `WrongPass123!` returned `"That e-mail and password don't match."` with `0` console errors. |
| **Password Recovery UI** | `src/lib/auth.js:resetPassword`, `updatePassword` | ✅ UI Verified / ⚠ Email link not run | `"Forgot password?"` toggles `"Reset password"` form (`resetPasswordForEmail` → `/login?mode=recovery`), and `PASSWORD_RECOVERY` event switches to `"Set a new password"`. Live email delivery not executed. |
| **Duplicate-Email Signup Notice** | `AccountPages.jsx` | ✅ Fixed (H2) | Updated confirmation banner to avoid misleading already-registered users when `session === null`. |
| **Profile Menu Accessibility** | `ProfileMenu.jsx` | ✅ Code Verified (L5) | Added `ArrowDown` / `ArrowUp` / `Home` / `End` keyboard navigation and focus return on `Escape`. |
| **Protected Routes** | `AdminRouter.jsx`, `AppRouter.jsx` | ✅ Code Inspected | Admin routes (`/control-room`, `/antariksha-control-panel`) gate on `public.profiles.role === 'admin'`. There are no customer-only protected routes yet (`/wishlist` works locally without login; `/account/*` routes do not exist yet). |
| **Registration → Email Confirmation → Login → Session Persistence → Logout** | `auth.js` | ⚠ **Not Executed End-to-End** | **Blocker:** `mailer_autoconfirm = false` requires confirming a real email inbox link, and test user creation was avoided against the live project (`nyeuhreixmpajemmhhwb`) until a staging project / dedicated test account and Auth Redirect URLs allow-list are confirmed. |

---

## 3. Exact Blockers & Next Steps for Live Auth Sign-Off

1. **Confirm Supabase Dashboard Redirect URLs:** Ensure `http://localhost:5173/login`, `http://localhost:5173/login?mode=recovery`, and the production Vercel `/login` URLs are added under **Authentication → URL Configuration → Redirect URLs** (cannot be read/modified via MCP).
2. **Owner Decision D5 (`docs/02 §1`):** Confirm whether customer auth remains Email+Password or adds Email OTP / Google OAuth.
3. **End-to-End Test on Staging:** Once a staging project (or approved test account) is designated, run:
   - Sign up → click confirmation email in same browser → verify PKCE `?code=` exchange signs the user in and displays `ProfileMenu` in header.
   - Reload page → verify `useSession()` (`getSession()`) restores session.
   - Click `Sign out` → verify session clears and header returns to `Login / Register`.
   - Test `"Forgot password?"` email link → verify `PASSWORD_RECOVERY` updates password.
   - Verify a customer account (`role = 'user'`) is denied access on `/control-room`.
