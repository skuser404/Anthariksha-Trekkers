# Stage 4 Audit — Privacy, Consent & Compliance

**Stage Source:** [`supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`](../supabase/migrations/20261126_stage4_privacy_consent_compliance.sql)  
**Migration Wrapper:** [`sql/04_STAGE4_MIGRATION.sql`](./sql/04_STAGE4_MIGRATION.sql) (`MIGRATION — manual approval required`)  
**Verification Script:** [`sql/04_STAGE4_VERIFICATION.sql`](./sql/04_STAGE4_VERIFICATION.sql) (`READ ONLY`)  
**Current Staging Status:** **`BLOCKED` / `REQUIRES MANUAL APPROVAL` (All 7 tables and 2 RPCs currently missing on Staging)**

---

## 1. Alternate Table Name Reconciliation (Important)

Some external checklists refer to generic names **`privacy_consents`** or **`data_export_requests`**. Repository search across `src/`, `supabase/`, and `docs/` confirmed zero occurrences of those two names; the actual implemented schema in `20261126_stage4_privacy_consent_compliance.sql`, [`src/lib/privacy.js`](../src/lib/privacy.js), and [`src/lib/consent.js`](../src/lib/consent.js) uses:
- **`privacy_consents` → Reconciled to 5 dedicated Stage 4 tables:**
  1. `public.user_legal_acceptances` (versioned legal document acceptances)
  2. `public.user_marketing_preferences` (opt-in/unsubscribe consent flags)
  3. `public.marketing_suppression_list` (global unsubscribe suppression emails)
  4. `public.cookie_consent_logs` (anonymous + authenticated cookie preference audit trail)
  5. `public.guardian_consents` (verifiable minor/guardian consent records & withdrawal)
- **`data_export_requests` → Reconciled to:**
  6. `public.privacy_requests` (`request_type IN ('export', 'deletion', 'correction', 'grievance', 'consent_withdrawal', 'guardian_withdrawal')`)
  7. `public.export_my_data()` (`SECURITY DEFINER` RPC compiling the caller's profile, bookings, legal acceptances, marketing prefs, guardian consents, and privacy requests)
- Plus governance table `public.compliance_settings` (`id = 1` singleton) and `public.unsubscribe_marketing_email(text, text)`.

**Conclusion:** Do **not** create duplicate `privacy_consents` or `data_export_requests` tables.

---

## 2. Functional, RLS & Pre-Remediation Security Findings

1. **Dependencies:** Requires Stage 1 (`auth.users`, `public.profiles`, `public.bookings`, `public.is_admin()`). Zero changes to existing rows.
2. **Unsubscribe & Edge Function Integration:** [`supabase/functions/admin-secure-ops/handler.ts`](../supabase/functions/admin-secure-ops/handler.ts#L326-L370) queries `marketing_suppression_list` and `user_marketing_preferences` before sending marketing emails; `unsubscribe_marketing_email()` updates both atomically for `anon` and `authenticated`.
3. **Temporary `pg_default_acl` Risk Until Remediation `09`:** Creating Stage 4 tables/RPCs before Remediation `09` grants temporary broad table ACLs via `postgres` defaults and leaves `export_my_data()` callable by `anon` (`revoke ... from public` without `anon`), mitigated because `export_my_data()` enforces `if auth.uid() is null then raise exception`. Must still follow Stage 6 immediately with Remediation `09`.
