# 60 — Security & Auth Final Acceptance Report

**Live Staging Security Advisors (`get_advisors` on `uygidabjpzbcmmgwnrku`, `2026-12-23`):**
1. `INFO: rls_enabled_no_policy` (`1` lint group — intentional server-only fail-closed tables)
2. `WARN: function_search_path_mutable` (`public._mask_email_safe(text)` — **remediated by pending SQL `107`**)
3. `WARN: anon_security_definer_function_executable` (intentional public RPCs)
4. `WARN: authenticated_security_definer_function_executable` (standard RBAC-inside-RPC pattern)
5. `WARN: auth_leaked_password_protection` (**OFF** on Staging Auth — owner Dashboard toggle required; zero breaking impact on existing passwords, checks only new signups/resets)

**Local Security Acceptance:**
- `164/164` live Staging public tables RLS-enabled.
- `0` dangerous DOM sinks, `0` legacy vercel refs, `scan:secrets` clean (`1,449` files, `0` blocking).
- `test:security`, `test:auth`, `test:iam` (`55/55`), `test_phase2_hardening` (`13/13`) ALL **PASS**.
- **Closed in Final Sprint:** PDF relay phishing in `customer_enquiry_notify`, template injection in `send_booking_email`, pre-authz rate-limit DoS in `resend_invitation`, `X-Correlation-ID` reflection, `TrekLeadPortal` login lockout + non-enumerating errors, pre-read 5 MB upload caps on all 3 spreadsheet importers.

**Open Blockers Before Production:**
1. Execute `102A` (active live `chr(0)` bug on Staging) + `107` (`_mask_email_safe`).
2. Toggle **Auth Leaked Password Protection ON**.
3. Run live multi-account RBAC/RLS/IDOR tests across all 11 admin roles + `trek_lead` + 2 customer accounts.
4. Separate major-upgrade branches for `vite@8` (Critical dev-only; mitigated locally by `127.0.0.1`) and `react-router-dom@7` (High; SSR hydration N/A in SPA mode, auth redirects guarded by `safeInternalPath`).
