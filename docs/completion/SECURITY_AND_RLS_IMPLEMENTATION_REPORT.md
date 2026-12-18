# Security and RLS implementation report

Date: 2026-12-15.

This report is written to be safe in a public repository. Detailed findings stay in the private security folder, which is not pushed.

## 1. Rules applied to all new backend work in this brief

| Rule | How it is met |
|---|---|
| Row-level security on every new table | Research tables (5), payment tables (3): RLS on, every privilege revoked from visitors and signed-in users; access only through functions. |
| Permission checks on the backend | Every new function checks permission before reading or writing. Write functions also require MFA step-up. |
| `security definer` functions are pinned | `set search_path = pg_catalog, pg_temp` with fully qualified names (verified by checks 59 R-05, 61 P-05, 63 RP-03). |
| Service-only operations | `svc_payment_*` are granted to the service role only; verification 61 P-03 fails if a browser role can call them. |
| Append-only history | Research review events and payment provider events cannot be deleted or rewritten (triggers). Paid orders are immutable. |
| No secrets in code | Provider and SMTP secrets are read from Edge Function secrets only. Tests confirm no secret names appear in frontend code or `VITE_` variables. The repository secret scan reports 0 blocking findings. |
| Input validation | Length and format checks on every text field; no `<` or `>` in names and notes; URL scheme checks; provider id formats checked before use. |
| No weakened access | No policy was loosened. The only policy change (step 65) **tightens** visitor access. |

## 2. Fixes prepared in this brief

| ID | Finding | Fix | Status |
|---|---|---|---|
| RS-01 | Step 55 made all active accommodation rows public. 112 unverified third-party research rows are readable through the public API on staging. | Step 65: visitors see verified or approved rows only. | Database migration prepared but not executed. **Recommended now.** |
| RS-02 | Risk that a forged webhook pre-claims a provider event id | Unsigned events are refused and not stored (step 60 plus function) | Implemented locally |
| RS-03 | Research rows mixed into the trips table | Separate research tables (step 58); check 59 R-07 watches for any research row that becomes open, bookable or published | Database migration prepared but not executed |

## 3. Existing protections preserved

These were left as they are:

- IAM tiers with MFA and step-up (15–18);
- least-privilege grants (09);
- booking and consent hardening (47);
- the booking-open guard (52);
- the review publication fix (45);
- the lead-form throttling proposal (32);
- the strict CSP and security headers in `vercel.json`;
- the secret scanner.

## 4. Open owner actions (security)

- The repository is public and `main` is unprotected. Enable branch protection and review `docs/security` handling.
- Dashboard settings: Vercel firewall, CAPTCHA on sign-up, leaked-password protection, storage bucket limits, uptime monitoring.
- The owner's personal email remains in old commit history. Removing it requires a history rewrite (explicit approval).
- Review the 40 public `catalogue_regions` descriptions for copied text.
