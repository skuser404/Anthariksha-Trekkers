# 58 · Team Roles and Responsibility Matrix

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels as in [54](54_BUSINESS_OPERATING_MODEL.md) §0.

**Boundaries.**
- This doc does not assign any person to an admin role and does not grant access.
- Which accounts hold which roles today was **not** inspected; that needs a database query and is owner-only (D-T2).
- Published job titles come from `src/config/complianceConfig.js` (`leadership`). Responsibilities are taken only from their published "discipline" text.

## 1. Access model that exists (verified)

| Layer | What it is | Evidence |
|---|---|---|
| Admin role tiers | `super_admin`, `admin`, `editor`, `viewer` | CODE `src/admin/iamPolicy.js` `ROLE_TIERS` |
| Legacy roles (still assignable) | `root_infra_admin`, `security_admin`, `content_admin`, `booking_admin`, `finance_admin`, `support_admin`, `read_only_auditor` | CODE `LEGACY_ROLES`, `ALL_ROLES` |
| Permissions | 31 keys over treks, bookings, reviews, gallery, cms, members, analytics, security, audit. **No** finance, refund, expense or customer-PII key | CODE `PERMISSIONS` |
| Finance permissions (in progress) | `finance.view/create/edit/approve/export/configure`. `approve` granted to `super_admin` only; MFA required for writes | SCHEMA-PENDING Step 113 |
| Enforcement | Postgres is authoritative (`has_admin_permission`, MFA via `admin_mfa_satisfied`, session via `admin_session_valid`); UI mirrors it | CODE `iamPolicy.js` header; SCHEMA 15–17 |
| Protected actions | Only super-admins invite, suspend or change roles; the primary super-admin is protected; no one changes their own role | CODE `roleChangeDenial` |
| Exports | Server export needs `bookings.export` or `analytics.export` plus MFA. Personal-data reports need `bookings.export`. Every export is audited | SCHEMA 76 `admin_export_report` |
| Field staff | `trek_lead_profiles.role_tier` = `trek_lead` or `operations_manager`; access expiry; portal isolated from admin | SCHEMA 35, 72; CODE `TrekLeadPortal.jsx` |
| Step-up (re-authentication) | Required for SMTP tests, test e-mails, backup manifests, sender identity, test campaign e-mail | CODE `supabase/functions/admin-secure-ops/authz.ts` `STEP_UP_REQUIRED_ACTIONS` |

## 2. Findings: where least privilege is not met

| # | Finding | Evidence | Risk | Fix |
|---|---|---|---|---|
| S-1 | **Refund decisions need only `bookings.update` or `bookings.approve`**, with no step-up and no rule that the approver differs from the requester | SCHEMA 33 `fn_can_manage_ticketing` gating `admin_process_cancellation_refund` | One person can create a cancellation and approve their own refund | AG-SEC-01 |
| S-2 | `support_admin` template = bookings view, update **and approve** | CODE `ROLE_TEMPLATES.support_admin` | Support can confirm bookings and approve refunds | AG-SEC-02 |
| S-3 | `finance_admin` template includes `treks.edit/publish` and `cms.edit/publish` | CODE `ROLE_TEMPLATES.finance_admin` | Finance can change prices and the public website | AG-SEC-02 |
| S-4 | Money reports (revenue, payments, outstanding, refunds, collections) are visible with `bookings.view` **or** `analytics.view`, so the `admin` tier and `booking_admin` see all finance data | SCHEMA 62 `admin_report`; 76 `admin_operations_report` (`fn_can_view_ticketing`) | Wider exposure than needed | Gate these reports on `finance.view` once Step 113 exists (AG-SEC-02) |
| S-5 | Full customer contact details are visible to any `bookings.view` holder in the Customers tab (browser query) | CODE `BusinessFinanceView.jsx` customers tab | PII exposure | `customers.view_pii` + audited RPC (AG-OPS-02) |
| S-6 | Eleven assignable roles, seven of them "legacy" with overlapping templates | CODE `ALL_ROLES` | Mis-assignment | Retire legacy roles once members have migrated (AG-SEC-03; OWNER) |
| S-7 | The SQL 113 self-approval override lets a super-admin approve their own expense, audited | SCHEMA-PENDING 113 `admin_decide_expense` | Acceptable only if more than one super-admin exists or the founder reviews the audit | OWNER D-T3 |

## 3. Business roles mapped to system roles (PROPOSED; OWNER APPROVAL REQUIRED)

| Business role | Holder (published) | Proposed system role | Notes |
|---|---|---|---|
| Business owner | Founder & Lead Organizer | `super_admin` (primary) | Sole approver of refunds above the threshold, expenses and role changes |
| Technology & operations lead | Technology & Operations Lead | `admin` + `security.manage` grant, or a second `super_admin` | Owner decides (D-T2). A second super-admin removes the single point of failure but widens power |
| Operations manager | Not published (OWNER) | `booking_admin` + `trek_lead_profiles.role_tier = operations_manager` | MFA aal2 is required for the ops-manager tier after Step 112 |
| Finance team | Finance & Accounts Coordinator | `finance_admin` **trimmed** to bookings.view + finance.view/create/edit/export + analytics.view | No treks or cms permissions |
| Marketing team | Not published | `editor` (content) or `content_admin` | No bookings or finance |
| Customer support | Not published | `support_admin` **trimmed** to bookings.view/update | Cannot approve bookings or refunds |
| Trek coordinators | Data & Operations Coordinator | `booking_admin` (view/update/approve bookings) | Cannot decide refunds |
| Trek leaders | Field staff | Trek Lead portal only (`trek_lead_profiles`), **no admin role** | Own departures only; access expires |
| Admin users (other) | — | `viewer` / `read_only_auditor` | Read-only |

## 4. Responsibility matrix: who can do what (target state)

Key: **V** view · **C** create · **E** edit · **A** approve · **—** no access · **own** = own departures only.

| Action | Owner | Tech & ops lead | Ops manager | Finance | Marketing | Support | Trek coordinator | Trek leader | Viewer |
|---|---|---|---|---|---|---|---|---|---|
| View bookings and customers (masked) | V | V | V | V | — | V | V | own (manifest) | V |
| View customer full contact details | V | V | V | — | — | V | V | own (manifest) | — |
| Create or edit bookings and enquiries | C/E | C/E | C/E | — | — | C/E | C/E | — | — |
| Confirm bookings | A | A | A | — | — | — | A | — | — |
| Cancel bookings | A | A | A | — | — | request | request | — | — |
| Approve refunds | A (above threshold) | A (below threshold) | — | **records payout only** | — | — | — | — | — |
| Record payments | V | V | C | C | — | — | C | collections (own) | — |
| Verify payments / collections | A | — | — | A | — | — | — | — | — |
| Record expenses | C | C | C | C | — | — | C | claim (own) | — |
| Approve expenses | A | — | — | A (below threshold, not own) | — | — | — | — | — |
| View financial reports | V | V | — | V | — | — | — | — | — |
| Export data (audited, MFA) | ✓ | ✓ | bookings only | finance | — | — | — | — | — |
| Edit prices and catalogue | A | E | — | — | E (content only) | — | — | — | — |
| Publish marketing content | A | — | — | — | E (draft) | — | — | — | — |
| Manage users and permissions | ✓ (super-admin only) | — | — | — | — | — | — | — | — |
| Log incidents | V | V | C/E | — | — | — | C | C (own) | — |

**Separation-of-duties rules.**
1. The requester and the approver of a refund must be different people.
2. The recorder and the approver of an expense must be different people (Step 113 does this).
3. Whoever records a payment does not verify it, once two finance-capable users exist; until then the founder reviews the payment audit weekly.
4. Role changes are made only by the primary super-admin (existing).

## 5. RACI for key processes (PROPOSED)

| Process | Responsible | Accountable | Consulted | Informed |
|---|---|---|---|---|
| Enquiry response | Support / trek coordinator | Tech & ops lead | Operations manager | — |
| Booking confirmation | Trek coordinator | Operations manager | Finance (payment) | Customer |
| Departure readiness (checklist) | Operations manager | Founder | Trek leader | Finance |
| Permits | Trek coordinator | Operations manager | — | Trek leader |
| Vendor booking (transport, stay) | Founder (published remit) | Founder | Operations manager | Finance |
| Cash collection on trek | Trek leader | Finance | — | Founder |
| Refund | Finance (payout) | Founder | Support | Customer |
| Expense recording and approval | Recorder (any) | Finance / Founder | — | — |
| Departure P&L | Finance | Founder | Operations manager | — |
| Incident (high/critical) | Trek leader | Founder | Operations manager | Customer / family as appropriate |
| Grievance | Support | Tech & ops lead | Founder (if refund or safety) | Customer |
