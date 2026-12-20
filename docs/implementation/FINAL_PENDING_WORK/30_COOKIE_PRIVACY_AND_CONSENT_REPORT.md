# 30 — Cookie, Privacy & Consent Compliance Report

**Date:** 2026-12-20  
**Scope:** Strictly opt-in cookie consent governance, third-party embed blocking, server-versioned policy invalidation, DPDP / user consent withdrawal, and legal acceptance immutability.

---

## 1. Opt-In & Equal-Prominence Controls Verified in Code

- **Default Opt-In (`src/lib/consentCore.js`, `src/lib/consent.js`):**
  - `OPTIONAL_CATEGORIES = ['functional', 'analytics', 'marketing']` remain strictly `false` unless explicitly accepted via `accept_all` or `custom` (`=== true` strict equality in `normalizeConsent`).
  - Malformed, array, tampered, or version-mismatched `localStorage` values (`anth:consent:v1`) return `null` so the banner re-prompts automatically.
  - Server-side `consent_policy_settings.cookie_policy_version` overrides build-time `POLICY_VERSIONS.cookies` via `syncServerPolicyVersion()` so publishing a new legal policy version immediately invalidates stale local choices.
- **Equal-Prominence UI (`src/components/CookieConsent.jsx`):**
  - Non-intrusive bottom bar (`role="region"`) renders **Reject non-essential**, **Customize**, and **Accept all** side-by-side without dark-pattern asymmetry.
  - `Modal`-based customization dialog lets visitors toggle optional categories individually while keeping Strictly Necessary storage clearly marked as Required.
- **Instant Withdrawal & Access Points:**
  - Visitors can reopen settings via `openCookieSettings()` (`anth:open-cookie-settings`) from `MainFooter.jsx`, `LegalDocumentLayout.jsx`, `LegalPages.jsx`, `ContactSection.jsx`, and `/account/privacy` (`PrivacyDashboardPage.jsx`).
  - `withdrawOptionalConsent()` zeroes `functional`, `analytics`, and `marketing` immediately and dispatches `anth:consent-change` + inserts an audit log row to `cookie_consent_logs` (gracefully non-blocking if Stage 4 table is pending).

---

## 2. Third-Party SDK & Embed Inventory (`src/config/complianceConfig.js`)

| Integration | Category | Loads Before Consent? | Enforcement Mechanism |
| --- | --- | --- | --- |
| `@supabase/supabase-js` (`anth-auth`) | Strictly Necessary | Yes | Required for session auth, bookings, and admin RLS |
| Google Fonts (`fonts.googleapis.com` / `gstatic.com`) | Strictly Necessary (content delivery) | Yes | Static stylesheet typography (documented for owner decision on self-hosting) |
| Google Maps `<iframe>` (`/contact`) | Functional Preferences | **No** | Blocked in `ContactSection.jsx` behind `{hasFunctional ? ... : Privacy Guard Active}` until explicit opt-in |
| Google Analytics / Meta Pixel / Error Trackers | Analytics / Marketing | **No (Not Installed)** | Absent from `package.json` & `index.html`; `runWithConsent(category, fn)` required for any future script |

---

## 3. Server Consent & Privacy Test Results

- `node scripts/test_booking_consent_hardening.mjs`: `13 passed, 0 failed, 1 skipped` (`PGlite` DB simulation skipped in standalone Node run; static SQL/RLS/trigger and client `ON CONFLICT DO NOTHING` repeat-acceptance checks all passed).
