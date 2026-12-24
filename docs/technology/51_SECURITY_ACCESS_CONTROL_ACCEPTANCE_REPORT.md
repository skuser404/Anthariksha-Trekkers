# 51 — Security & Access Control Acceptance Report

**Scope:** Auth, 11-role + `trek_lead` RBAC, RLS, API/Edge security, secrets, headers, and dependency advisories.
**Final Status:** **`PARTIALLY COMPLETE`** *(local code hardening & tests PASS; live Auth Dashboard toggle, Edge deploys, and major dependency upgrades remain open blockers for Production).*

## Defects Fixed in Final Sprint
1. **`customer_enquiry_notify` PDF relay phishing vector (`bookingOps.ts`):** Restricted caller-supplied PDF attachment & `enquiry.customer_email` dispatch to verified `actorEmail === enquiry.customer_email`.
2. **`send_booking_email` arbitrary template injection (`bookingOps.ts`):** Enforced `ALLOWED_BOOKING_TEMPLATES` allowlist.
3. **`resend_invitation` pre-authz rate-limit DoS (`iam.ts`):** Moved `iam:invite-target` check after `admin_refresh_invitation` succeeds.
4. **`X-Correlation-ID` header reflection (`handler.ts`):** Enforced strict `/^[A-Za-z0-9._-]{1,64}$/` allowlist.
5. **`TrekLeadPortal.jsx` auth UX:** Added 5-attempt 60s lockout cooldown & non-enumerating error message.
6. **Pre-read 5 MB upload caps** added in `GroupUpdatesView.jsx`, `TrekLeadParticipantSheetPanel.jsx`, and `CatalogueImportView.jsx`.
7. *(Preserved: `use_recovery_code` `profiles` check & revocation error guard, `GroupPicturesManager` `'admin'` tier parity, `ThemeStudioView` `noopener,noreferrer`, `emailTemplates` post-render CRLF strip, `vercel.json` `no-referrer` on `/review`/`/trek-lead`/`/lead-portal`, HKDF-SHA256 backup v2.)*

## Verification Evidence
- `test:security`: **PASS** · `test:auth`: **PASS** · `test:iam`: **`55/55` PASS** · `test_phase2_hardening`: **`13/13` PASS**.
- `audit_platform_health.mjs`: **`0` dangerous DOM sinks**, `0` legacy vercel refs, `1` bare `rel="noreferrer"` (inside protected `ReviewModerationView.jsx:879`).
- Live Staging RLS check: **`164 / 164` public tables have `rowsecurity = true`**.
- `scan:secrets`: clean (only expected `INFO` `supabase_publishable_key`).

## Open Security Blockers / Exceptions (Honest Disclosure)
- **Live Staging `s102a_still_has_chr0=true`** until owner runs `102A`.
- **Live Staging Auth Leaked Password Protection is OFF** (owner Dashboard toggle).
- **`npm audit` (`4` advisories, `package.json` protected):** `vite` Critical (dev-only; mitigated locally by `host: '127.0.0.1'`), `react-router` High (`4` GHSAs; SSR hydration N/A in SPA mode, auth redirects guarded by `safeInternalPath`, ReDoS pending major `react-router-dom@7.18.8`), `react-router-dom` Moderate, `esbuild` Moderate (dev-only).
- **Live multi-account Staging isolation QA** (Customer A vs B, Lead A vs B, Admin roles) pending deploy approval.
