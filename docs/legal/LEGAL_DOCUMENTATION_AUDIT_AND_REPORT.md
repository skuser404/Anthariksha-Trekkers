# Legal & Privacy Documentation — Audit, Implementation and Review Report

Prepared 30 November 2026 for the Anthariksha Trekkers owner and the reviewing Indian lawyer.
Status: **DRAFT. Not approved for publication.** Nothing has been committed, pushed or deployed.

The policy text itself lives in the website (one source of truth). To review it, open the pages
below and use **Print / Save PDF** at the top of each.

| Document | Route | Version |
|---|---|---|
| Privacy Policy | `/privacy-policy` | 2026-11-30.v2 |
| Terms & Conditions | `/terms-and-conditions` | 2026-11-30.v2 |
| Cancellation & Refund Policy (with the fee structure, section 5) | `/cancellation-refund-policy` | 2026-11-30.v2 |
| Cookie Policy | `/cookie-policy` | 2026-11-30.v2 |

The old address `/refund-policy` now redirects to `/cancellation-refund-policy`.
The existing `/data-protection` and `/subprocessors` pages were kept; one outdated line about staff MFA was corrected.

---

## 1. Audit findings (before any change)

### What the website actually does (verified in code)

| Area | Finding |
|---|---|
| Accounts | Supabase Auth: email + password (email confirmation required on staging) and Google sign-in. Profile: name, phone, optional date of birth and gender. |
| Registration | Already had an **unticked** required Terms + Privacy checkbox, an 18+ age confirmation, and **separate unticked** marketing choices. Acceptances are stored in `user_legal_acceptances` with version, time and source. |
| Booking | "Request a booking" collects name, phone, date, people, pickup, notes, coupon; saves via `submit_booking_with_coupon`; then opens WhatsApp. **No payment and no confirmation on the website.** No policy acceptance existed at booking. |
| Payments | **No payment gateway** anywhere in the code (no Razorpay, Stripe, PayU, Cashfree, PhonePe, Paytm). |
| Other forms | Contact form (`contact_messages`), trip planner (`planning_requests`), reviews (rating, text, display name, publish permission), guardian consent requests, privacy requests (export, deletion, correction, grievance, consent withdrawal). |
| Uploads | Customers cannot upload files. Group photos are admin-only, in a private bucket, shown only with recorded consent. |
| Location | No device location; `Permissions-Policy: geolocation=()` blocks it. |
| Emergency contact / medical / ID | Not collected by the website. |
| Trackers | **None.** No Google Analytics, GTM, Meta Pixel, PostHog or similar in `index.html`, `package.json` or source. The CSP `script-src 'self' 'unsafe-inline'` blocks third-party scripts. |
| Third-party requests | Google Fonts loads on every page (before consent). The Google Maps iframe on the Contact page is blocked until Functional consent. |
| Cookie consent | Already built: 4 categories, opt-in, versioned, logged to `cookie_consent_logs`, reopenable from the footer. |
| Storage | The site sets no cookies of its own; it uses local/session storage (`anth-auth`, `anth:consent:v1`, wishlist, etc.). |

### Existing policies discovered

1. Six coded legal pages from 26 Nov 2026 (short, partly inaccurate, e.g. "optional TOTP MFA").
2. **Conflicting cancellation rules — neither is approved company policy:**
   - Earlier `/refund-policy` page: 7+ days full refund minus charges; 3–6 days partial; under 48 h non-refundable; 7–10 working days to refund.
   - Seed text in the database table `terms_documents` (from `supabase/SETUP_ALL.sql`) and in the `TermsModal` fallback: 60+ days 10%, 30–60 days 25%, 15–30 days 50%, 7–15 days 75%, 0–7 days 100%, "no cash refund" for weather.
3. **Staging has three published seed documents** (terms, cancellation, privacy, 281–562 characters) in `terms_documents`. The page layout used them **instead of** the full coded pages, so `/privacy-policy`, `/terms-and-conditions` and `/refund-policy` showed only a few lines. Production probably has the same seed rows (not checked: production must not be contacted).
4. `complianceConfig.js` already marks legal name, address, GSTIN and grievance officer as `[PENDING BUSINESS CONFIRMATION]`. No official support email exists anywhere (`site_settings.contact_email` is empty on staging).

---

## 2. Changes made to the application

| File | Change |
|---|---|
| `src/modules/legal/LegalPages.jsx` | Privacy Policy, Terms, Cancellation & Refund and Cookie Policy rewritten in full (19, 22, 18 and 8 numbered sections, with definitions, plain-language summaries, contact card and a storage inventory). |
| `src/modules/legal/LegalDocumentLayout.jsx` | Shows the versioned coded document only (CMS seed text can no longer replace it); effective date + last-updated date; draft notice until approved; support email in the footer; phone-width layout fix. |
| `src/config/complianceConfig.js` | Versions bumped to `2026-11-30.v2`; `effectiveDateDisplay`, `approvedForPublication: false`, `supportEmail` placeholder; refund route renamed; Google Fonts added to the SDK inventory. |
| `src/config/cancellationPolicy.js` (new) | Fee tiers with `chargePercent: null` (configurable), labels, and a refund calculation that refuses to run on unset values. |
| `src/app/AppRouter.jsx` | `/cancellation-refund-policy` route; `/refund-policy` redirects. |
| `src/modules/design_team/footer/MainFooter.jsx` | Footer link renamed to Cancellation & Refund Policy (all four pages + Cookie Settings in the footer). |
| `src/components/BookingModal.jsx` | Required, **unticked** checkbox for Terms + Cancellation & Refund Policy, reset every time the form opens. Signed-in users: acceptance recorded in `user_legal_acceptances` (`source: 'booking'`). Guests: the accepted versions are written into the WhatsApp message. |
| `src/components/CookieConsent.jsx`, `src/lib/consent.js` | Buttons: Accept all / Reject non-essential / Customize / Save Preferences; accurate category descriptions (analytics and marketing switches have no effect because no tool is installed). |
| `src/components/TermsModal.jsx` | Removed the conflicting seed cancellation table; the popup now only points to the full pages and no longer loads terms/privacy/cancellation from the database. |
| `src/components/ContactSection.jsx`, `src/components/PlanTrip.jsx` | Short privacy notice with a link at the point of collection. |
| `src/admin/editors/TermsEditor.jsx` | Note to staff that the public policy pages are versioned in code. |
| `scripts/test_site.mjs` | 5 new legal regression tests. |

No database change, no SQL, no deployment. All 28 trek records untouched. No new tracking scripts, dependencies or credentials.

---

## 3. Tests and verification

| Check | Result |
|---|---|
| `npm run test:site` | 13/13 pass (5 new legal tests) |
| `npm run test:iam` | 53/53 pass |
| `npm run test:p0` | 26/26 pass |
| Staging build (to a scratch folder) | Succeeds |
| Headless Chromium, mocked Supabase: four routes + `/refund-policy` redirect | All load, correct heading, every contents link has a target, draft notice shown, seed text **not** shown |
| Internal links in the documents | 9/9 resolve to real pages |
| Footer links | All four open the right page |
| Cookie consent | Banner shows 3 equal buttons; before consent, no map iframe and the only third-party requests are Google Fonts; Reject → stored all-false, banner stays gone after reload; reopen from footer → allow Functional → map loads; withdraw → map removed |
| Booking | Checkbox starts unticked; submit is blocked with an error and focus moves to the checkbox; ticked → WhatsApp opens with "Accepted: Terms 2026-11-30.v2, Cancellation & Refund Policy 2026-11-30.v2"; unticked again on reopen |
| Registration | Terms checkbox and all marketing boxes unticked by default; links to Terms and Privacy |
| Phone width (375 px) | No page-level overflow; wide tables scroll inside their own box |

Not tested: real Supabase writes of the booking acceptance (`user_legal_acceptances` upsert as a signed-in customer on staging), real email delivery, and the live production site.

---

## 4. Proposed cancellation fee structure (for owner decision)

All values are placeholders in `src/config/cancellationPolicy.js`. Nothing is calculated until the owner sets them and `approved` is set to `true`.

| Cancellation request received | Proposed charge (retained) | Refund calculation |
|---|---|---|
| More than 7 days before the trek | [CONFIGURABLE FEE] | Amount paid − (trek fee × fee %) − permitted third-party costs |
| 4–7 days before the trek | [CONFIGURABLE FEE] | same formula |
| 2–3 days before the trek | [CONFIGURABLE FEE] | same formula |
| Less than 48 hours before the trek | [CONFIGURABLE FEE] | same formula |
| No-show | [CONFIGURABLE FEE] | same formula |

Rules built into the policy text:
- Notice is counted from the WhatsApp/email timestamp (IST) to the scheduled departure from Bangalore.
- The company cancellation charge is shown separately from third-party costs. Gateway fees apply only if online payment is introduced and the fee was disclosed before payment. Other deductions are limited to documented, non-recoverable third-party costs, such as a permit issued in the participant's name.
- The refund is never negative and never exceeds the amount paid.
- A credit instead of a refund is always optional.
- No booking is labelled non-refundable by default.

Also to set: late-arrival wait time, refund processing days and transfer cut-off.

For context only, these are the two unapproved drafts found (section 1). Neither is adopted.

---

## 5. Items requiring owner confirmation

1. Official support email (a business mailbox, not a personal one) and `site_settings.contact_email`.
2. Registered legal entity name, registration/Udyam number, GSTIN (if any), registered address.
3. Grievance Officer name and contact (required under the E-Commerce Rules and the IT Rules).
4. How payments are taken (UPI, bank transfer, provider); advance versus full payment and deadline.
5. Every cancellation value in section 4; whether weather cancellations are refunded in full (proposal) or less documented third-party costs; credit validity period; date-change rule.
6. Whether Anthariksha books forest permits (e.g. the Aranya Vihaara portal) for participants, and which details are collected and shared.
7. Transport and stay partners, and what participant details they receive.
8. Insurance: whether any cover exists. The documents promise none.
9. Minimum age per trek and accompaniment rules for minors.
10. Standard price inclusions and exclusions; whether prices include GST.
11. Supabase project region (for the transfers section).
12. Whether to self-host the two Google Fonts so no request goes to Google before consent.
13. When approved: set `effectiveDateDisplay`, set `approvedForPublication: true`, and bump the cookie policy version in Control Room → consent settings so visitors are asked again.
14. Optionally unpublish the old seed rows in `terms_documents` (they are no longer displayed, but remain in the database).

## 6. Items for review by a qualified Indian lawyer

1. **DPDP timing.** The DPDP Act 2023 and Rules 2025 were notified on 13 Nov 2025. Consent-manager provisions apply from 13 Nov 2026, and most Data Fiduciary duties from 13 May 2027 (a proposal to shorten this was reported but not confirmed). Until then, IT Act s.43A and the SPDI Rules 2011 apply. Please confirm the wording in Privacy Policy section 17.
2. **E-Commerce Rules 2020.** Does the website + WhatsApp model make Anthariksha an "e-commerce entity"? If so:
   - the operator details and grievance officer must be displayed;
   - complaints must be acknowledged within 48 hours and resolved within one month;
   - **cancellation charges may be imposed only if similar charges are borne by the entity when it cancels unilaterally.** This affects Cancellation & Refund section 11; compensation is marked pending.
3. Limitation of liability: whether any monetary cap is lawful and appropriate. No cap is currently stated.
4. Governing law and jurisdiction clause (Bengaluru courts) alongside consumer forum rights (National Consumer Helpline 1915, e-Daakhil).
5. No refund on removal for misconduct; partial refunds for interrupted treks.
6. Health information shared with trek leads: consent wording and SPDI treatment.
7. Retention periods for booking, financial and consent records, and log retention under the DPDP Rules.
8. Children: verifiable parental consent process and the minimum trek age.
9. Breach reporting: CERT-In 6-hour reporting and DPDP notification wording.
10. Karnataka trekking requirements: online permit booking in the trekker's own name, ID checks, certified nature guides, group limits. Confirm how they should be reflected.
11. Marketing claims elsewhere on the site, such as "Certified leads" in `index.html`, need evidence or removal. The legal documents make no certification, licence or insurance claims.

## 7. Sources consulted (secondary; verify against the Gazette)

- PIB, "DPDP Rules, 2025 Notified" — https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- DPDP timeline summaries — https://dpdpa.support/articles/dpdp-act-timeline-2025-2026-2027/ , https://protectcomply.com/blog/dpdp-rules-2025-timeline/
- E-Commerce Rules 2020 commentary — https://www.ondc.org/legal-compliance-handbook/ANNEXURE-%E2%80%93-E.1086291982.html , https://khaitanco.com/sites/default/files/2020-08/Stricter%20Regulations%20on%20E-Commerce%20%E2%80%93%20The%20Consumer%20Protection%20(E-Commerce)%20Rules,%202020.pdf
- Karnataka trekking rules (news reports) — https://www.outlooktraveller.com/travelnews/whats-new/going-trekking-in-karnataka-read-these-new-rules-first , https://www.deccanherald.com/india/karnataka/following-recent-incidents-karnataka-rolls-out-trekking-sop-with-mandatory-guides-gps-tracking-3971081

This report and the documents are drafts to support legal review. They are not legal advice.
