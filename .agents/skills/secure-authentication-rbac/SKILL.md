---
name: secure-authentication-rbac
description: >-
  Use this skill when modifying or auditing authentication, OAuth PKCE, password
  policies, session storage, logout cleanup, TOTP MFA AAL2, admin IAM, or Trek
  Lead role separation in Anthariksha Trekkers.
---

# Secure Authentication & RBAC

## Purpose
Preserve fail-closed identity verification, least-privilege role separation (anonymous, customer, Trek Lead, admin roles, super_admin), and TOTP MFA AAL2 enforcement across all portals.

## When to Activate
- Touching `src/lib/auth.js`, `src/lib/authFlow.js`, `src/admin/AdminRouter.jsx`, `src/admin/iam/`, `src/trekLead/TrekLeadPortal.jsx`, `src/modules/design_team/pages/{AccountPages,ProfilePage}.jsx`, or `supabase/functions/admin-secure-ops/authz.ts`.

## Required Inspection Steps
1. Trace `auth.getUser(token)` → JWT claims → `aal2` → bound `privileged_sessions` → `admin_session_valid()`.
2. Confirm password policy consistency (`customerPasswordProblems()`, `passwordProblemMessage()`, `describeAuthError()`).
3. Check logout cleanup (`anth-auth-*` PKCE keys, server sign-out revocation) and redirect validation (`safeRedirect.js`).

## Engineering Standards
- Keep authentication error messages fixed and non-enumerating (`src/lib/authFlow.js`).
- Enforce identical password rules on signup, reset, and `ProfilePage` password change.
- Validate `body.user_id` matches the target email in Auth (`getUserById`) during privileged role assignment/invites (`ops_invite_trek_lead`).
- Separate customer, Trek Lead, and Admin routes cleanly; registering a Trek Lead never grants Control Room admin permissions.

## Security Requirements
- Never trust decoded JWT claims without verifying the token via `auth.getUser(token)`.
- Never trigger sign-in notifications on `USER_UPDATED`.
- Keep all privileged role grants and MFA checks server-side; evaluate Trek Lead MFA and separate `localStorage` auth keys as explicit security hardening targets.

## Validation Procedures
1. `npm.cmd run test:auth`
2. `npm.cmd run test:iam`
3. `node scripts/test_tech_completion_fixes.mjs`
4. Live Staging multi-account test (customer vs Trek Lead A vs Trek Lead B vs admin) before Production promotion.

## Common Failure Patterns
- Weak `length < 8` password check in profile settings bypassing shared validator.
- Leaving `anth-auth-*` PKCE keys behind on `hardSignOut()`.
- `exchangeCodeForSession()` lacking `.catch()` or unmount guard (infinite spinner).

## Acceptance Criteria
- Server verifies identity, role, and MFA level on every sensitive action.
- Zero privilege escalation paths between customer, Trek Lead, and admin roles.
- Auth and IAM suites pass locally; live OAuth/MFA verified on Staging before Production.

## References to Official Documentation
- Supabase Auth & PKCE: https://supabase.com/docs/guides/auth
- Supabase MFA (AAL1/AAL2): https://supabase.com/docs/guides/auth/auth-mfa
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
