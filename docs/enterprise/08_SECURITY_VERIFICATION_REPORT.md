# Enterprise Security Verification Report

**Updated:** 2026-11-26  
**Target Environment:** Live `nyeuhreixmpajemmhhwb` REST/Auth + Production Build (`dist/`) + Static & Headless Browser Verification

---

## 1. Live Negative API & RLS Bypass Probe Results (`scratch/probe_rls.mjs`)

Re-executed after final P0/P1 edits on `2026-11-26`:

| Attack / Bypass Vector | Expected Behaviour | Observed Live Result | Status |
|---|---|---|---|
| `POST /rest/v1/treks` (anon create trek) | Reject (`401` / `403` RLS) | `HTTP 401` (`42501: new row violates row-level security policy for table "treks"`) | **PASSED** |
| `PATCH /rest/v1/profiles?role=eq.user` (anon escalate) | Reject / 0 rows affected | `HTTP 200` `[]` | **PASSED** |
| `GET /rest/v1/audit_log` (anon read admin logs) | Empty (`[]`) | `HTTP 200` `[]` | **PASSED** |
| `GET /rest/v1/attendance_logs` (anon read clinical table) | Empty (`[]`) | `HTTP 200` `[]` | **PASSED** |
| `POST /rest/v1/gallery_images` (anon inject image) | Reject (`401` RLS) | `HTTP 401` (`42501`) | **PASSED** |
| `POST /rest/v1/rpc/is_admin` (anon privilege check) | Return `false` | `HTTP 200` `false` | **PASSED** |
| `POST /rest/v1/rpc/fn_attendance_audit` (anon call clinical fn) | Excluded by PostgREST | `HTTP 404` (`PGRST202`) | **PASSED** |
| `POST /rest/v1/rpc/handle_new_user` (anon call trigger fn) | Excluded by PostgREST | `HTTP 404` (`PGRST202`) | **PASSED** |
| `POST /rest/v1/rpc/approve_publish_request` (Stage 6 pre-check) | Pending Stage 6 deploy | `HTTP 404` (`PGRST202`) | **Expected (Pending SQL)** |
| Production Source Maps (`dist/assets/*.map`) | `0` public `.map` files | Verified `0` `.map` files in `dist/` | **PASSED** |
| Client Secret Hygiene (`git grep`) | Zero `service_role`, `GOCSPX`, DB passwords, or plaintext SMTP credentials | Verified clean | **PASSED** |

---

## 2. Remediated SQL & Auth Security Controls (In Migration Code)

1. **Dual-Approval Spoofing Blocked (`fn_publish_requests_guard()`):**
   - `BEFORE INSERT OR UPDATE` trigger on `public.publish_requests` overwrites `submitted_by := auth.uid()`, resets initial insert `status := 'pending_approval'`, computes `requires_dual_approval` strictly server-side (`risk_level = 'high' or entity_type in ('site_theme', 'site_settings', 'trek_pricing', 'admin_role_assignments')`), and blocks direct REST transitions out of `'pending_approval'` unless executed inside `approve_publish_request()` via transactional setting `anth.internal_rpc = 'on'`.
   - `approve_publish_request()` rejects self-approval (`submitted_by = v_uid`) when `requires_dual_approval = true`.
2. **Allowlisted Non-Dynamic Write-Back (`fn_apply_revision_payload()`):**
   - Strictly `SECURITY DEFINER` with `EXECUTE` revoked from `public, anon, authenticated`. Accepts only `'visual_page'`, `'site_settings'`, `'site_theme'`, `'treks'` via explicit typed `CASE` statements (zero dynamic SQL string concatenation).
3. **Privileged Session Assurance & Server Revocation (`open_privileged_session()`, `validate_privileged_session()`, `revoke_privileged_session()`):**
   - `open_privileged_session()` queries `auth.mfa_factors` and rejects sessions whose `aal` claim is not `'aal2'` whenever a verified MFA factor exists.
   - `clearPrivilegedSession()` in [`adminSessionContext.jsx`](../../src/admin/adminSessionContext.jsx) calls `revoke_privileged_session()` to mark the server session row `revoked_at = now()`.
   - Edge Function `admin-secure-ops` enforces Bearer JWT + `profiles.role = 'admin'` + AAL2 (when verified MFA exists) + per-actor rate limiting (`10 req/min`).
4. **Pending Live Dashboard Auth Controls (Owner Action Required):**
   - Live Supabase advisor `get_advisors(type='security')` continues to report `auth_leaked_password_protection: WARN` ("Leaked password protection is currently disabled"). Enable HaveIBeenPwned protection in Supabase Auth Dashboard before go-live.
   - Keep `MFA_REQUIRED = false` in [`AdminRouter.jsx`](../../src/admin/AdminRouter.jsx) until admin accounts finish TOTP enrollment + backup recovery verification to prevent sole-admin lockout; then switch to `true`.
