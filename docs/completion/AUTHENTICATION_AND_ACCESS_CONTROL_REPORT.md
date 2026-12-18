# Authentication and access control report

Date: 2026-12-15.

## 1. Customers

| Item | Status |
|---|---|
| Email/password sign-up with email confirmation; password reset | Existing implementation preserved |
| Google sign-in | Working live (owner confirmed on 2026-12-14). Production Site URL and redirect allowlist corrected. |
| Shared sign-in panel for the modal and `/login`; return to the booking after sign-in; recovery-link handling | Implemented locally (reports 85 and 86). **Waiting for deployment**; not committed. |
| Customer data access: own profile, bookings, enquiries, invoices, payments, cancellations only (RLS) | Existing implementation preserved |
| Customer payment status | `customer_payment_status` (step 60). Owner of the booking only. |
| Google consent-screen branding (the chooser shows the project id) | **Owner action:** brand verification in Google Cloud. |

## 2. Staff (admin portal at `/control-room`)

| Item | Status |
|---|---|
| Role tiers with granular permissions, member onboarding, invitations, recovery codes (steps 15–18) | Existing implementation preserved. Installed on staging and production. |
| MFA (TOTP, `aal2`) required for admin sessions; app session registry | Existing implementation preserved |
| Step-up ("privileged session") for sensitive changes | Existing implementation preserved. Used by every new write RPC in this brief: research import, review and promotion; the online-payments switch. |
| Permission checks in the database, not just the UI | Every new function checks permission itself: `_can_edit_catalogue`, `_can_view_catalogue_admin`, `fn_can_view_ticketing`, and `has_admin_role(['super_admin'])` for the payment switch. |
| Trek-lead access limited to assigned departures and bookings | Existing implementation preserved (`fn_lead_can_access_*`) |
| Service role used only by Edge Functions; `svc_payment_*` callable by the service role only | Implemented locally (step 60) |

## 3. Open items

- Owner decision carried from report 59: whether the `admin` tier keeps the legacy read wildcards.
- Signed-in admin checks of the new screens on staging (QA, when authorised).
- The production database lacks step 43 and later, so new admin screens that rely on them will not work on production until the production package is approved.
