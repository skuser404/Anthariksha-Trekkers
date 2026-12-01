# Stage 2 — Enterprise Security Threat Model & RBAC Matrix

**Date:** 2026-11-26  
**Framework:** Zero Trust, Least Privilege, Defense in Depth, Fail-Safe Defaults, Auditable Privileged Actions

---

## 1. Administrative Role-Based Access Control (8 Roles)

| Capability / Module | `super_admin` | `root_infra_admin` | `security_admin` | `content_admin` | `booking_admin` | `finance_admin` | `support_admin` | `read_only_auditor` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| View Dashboard Overview & KPIs | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Edit Draft Content (Treks, Pages, FAQs, Themes, Media) | Yes | — | — | Yes | — | — | — | Read |
| Approve & Publish Standard Changes | Yes | — | — | Dual w/ Peer | — | — | — | — |
| Approve High-Risk Changes (Pricing, Legal, Themes) | Dual Approval | — | Yes (Sec) | — | — | Dual (Pricing) | — | — |
| Manage Bookings & Batch Schedules | Yes | — | — | — | Yes | Read | Read / Notes | Read |
| View Revenue, Coupons & Financial Reports | Yes | — | — | — | — | Yes | — | Read |
| Issue Coupons / Edit Pricing Rules | Yes | — | — | — | — | Yes + Approval | — | Read |
| View Customers & Handle Privacy Requests / Support | Yes | — | Yes (Privacy) | — | Read | — | Yes | Read |
| Security Centre, Incident Containment, Revoke Sessions | Yes | — | **Yes** | — | — | — | — | Read |
| Manage Admin Roles & Privileges | Dual + MFA | Yes (Infra) | **Yes (MFA)** | — | — | — | — | — |
| Cloud Migration, Provider Switch, DB Backups, Restore | Dual + Root | **Yes (Step-Up)** | Monitor | — | — | — | — | Audit |
| SMTP / Email Provider Configuration | Yes + Step-Up | **Yes (Step-Up)** | Audit | — | — | — | — | — |

---

## 2. Step-Up Verification & Dual Approval Policy

1. **Step-Up Authentication Required (`STEP_UP_OPS`):**
   - Triggered for: Cloud provider preparation/cutover, database backup/full export/restore, SMTP configuration updates, security policy changes, RBAC role changes, high-risk pricing/legal/theme publishing, and destructive deletions.
   - **Enforcement:** Requires current password re-entry + TOTP (`aal2` via Supabase MFA) creating a time-bounded `privileged_sessions` token (`15 minutes` TTL). **Never** generates OTPs client-side, never exposes plaintext credentials, and requires a distinct second approver (`approver_id <> submitted_by`) inside Postgres for `high` risk publish workflows.
2. **Primary Threats & Countermeasures:**
   - **Unauthorized API/RLS Bypass:** Enforced at Postgres RLS (`public.has_admin_role(...)`) and `SECURITY DEFINER` RPC search-path pinning; browser checks only improve UX.
   - **XSS / Script Injection in Theme Studio Uploads:** Only structured JSON design tokens + sanitized CSS validated against `javascript:`, `expression(`, `<script`, `@import`, `behavior:`, and external executable URLs. Zero `eval()` or dynamic `<script>` injection.
   - **Source-Code Exposure:** `vite.config.js` disables production source maps (`sourcemap: false`); CSP restricts script sources; private secrets stay server-side in Edge Functions / Secret Manager.
   - **Brute-Force & Account Takeover:** TOTP MFA enforcement, 5-attempt lockout, leaked-password protection recommendation, 30-minute idle timeout, and one-click session revocation / emergency account disablement in the Security Operations Centre.
