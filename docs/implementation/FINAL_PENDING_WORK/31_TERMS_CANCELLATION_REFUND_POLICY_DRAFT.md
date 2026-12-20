# 31 — Terms, Cancellation & Refund Policy Draft & Owner Sign-Off Checklist

**Date:** 2026-12-20  
**Publication Status:** **DRAFT / FAIL-CLOSED (`approvedForPublication: false`, `CANCELLATION_POLICY.approved: false`)**

---

## 1. Fail-Closed Legal Safeguards Verified

- `src/config/complianceConfig.js`: `POLICY_VERSIONS.approvedForPublication` is `false`; legal identity, CIN/Udyam/GSTIN, official email addresses, Grievance Officer details, and effective date retain `[PENDING BUSINESS CONFIRMATION ...]` markers so unapproved details are never displayed as live company policy.
- `src/config/cancellationPolicy.js`: `CANCELLATION_POLICY.approved` is `false`. All five notice tiers (`gt7`, `4to7`, `2to3`, `lt48h`, `noshow`) have `chargePercent: null`, returning `[CONFIGURABLE FEE]` via `chargeLabel()` and `null` via `computeRefundPaise()` rather than calculating refunds from invented percentages.
- `src/modules/legal/LegalPages.jsx`: Publishes structured sections covering:
  - `/privacy-policy` (DPDP Act rights, data minimization, Supabase/Vercel/Google/WhatsApp disclosures, grievance redressal),
  - `/terms-and-conditions` (Account eligibility, request-based booking confirmation model, fitness/forest rules, IP protection, Consumer Protection Act 2019),
  - `/cancellation-refund-policy` (5 notice tiers, written official channel timestamping IST, third-party permit cost rules, operator/weather cancellations, refund timing),
  - `/cookie-policy`, `/data-protection`, `/subprocessors`, `/booking-policy`.

---

## 2. Explicit Owner Confirmations Required Prior to Setting `approved = true`

Per project compliance rules, no pricing, legal percentages, third-party policy clauses, or statutory registrations were invented or published without explicit owner authorization:

1. **External Benchmark Structure (`https://www.thrillophilia.com/`):**  
   - **Action Needed:** Owner must confirm whether `https://www.thrillophilia.com/` terms/cancellation structure is approved as the baseline structural reference for final legal redlining, alongside formal Indian legal counsel review (`[PENDING LEGAL REVIEW]` items in `LegalPages.jsx`).
   - Note: Automated research validator `src/lib/researchCatalogueValidator.js` actively scrubs competitor brand strings from imported catalogue descriptions; no third-party legal prose was copied into Anthariksha Trekkers policies.
2. **Commercial Cancellation Percentages & Operational Cutoffs (`src/config/cancellationPolicy.js`):**  
   - Exact `chargePercent` (0–100) for:
     - `gt7` (> 7 days before departure),
     - `4to7` (4–7 days before departure),
     - `2to3` (2–3 days before departure),
     - `lt48h` (< 48 hours before departure),
     - `noshow` (no-show at pickup point).
   - Exact `lateArrivalWaitMinutes`, `refundProcessingWorkingDays`, and `transferCutoffHours`.
   - Confirmation on Section 6 advance-cap rule, credit validity duration, and Section 12 weather cancellation deduction handling (full refund vs. documented non-recoverable permits).
3. **Registered Entity, Tax & Official Contact Fields (`src/config/complianceConfig.js`):**  
   - `legalEntityName`, `registrationNumber` (CIN / LLPIN / Udyam), `gstNumber` (or exempt status), `registeredAddress`.
   - Official corporate `supportEmail`, `privacyEmail`, `grievanceOfficerName`, and grievance email address.
   - Advance vs. full payment settlement deadline rules (`TermsConditionsPage` Section 5 & Section 6 inclusions/GST statement) and forest permit ID collection policy (`PrivacyPolicyPage` Section 3.5).
