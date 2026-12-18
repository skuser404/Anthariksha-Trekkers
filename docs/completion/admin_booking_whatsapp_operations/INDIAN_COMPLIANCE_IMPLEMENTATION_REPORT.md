# Indian compliance implementation report

Date: 2026-12-15. Gemini's report with the same name: `docs/enterprise/INDIAN_COMPLIANCE_IMPLEMENTATION_REPORT.md`.

**This is a technical mapping, not legal advice.** It shows what the system does against each requirement and what only the owner or an Indian lawyer can supply. Legal texts and their commencement dates must be confirmed by counsel before production. Nothing here invents:
- the legal entity, GSTIN, address or grievance officer;
- tax rates, fees or refund timelines;
- licences or insurance.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Grievance redressal with 48-hour and one-month dates (step 74); separate, unticked WhatsApp service and marketing consent with a consent ledger (step 68); booking request never shown as confirmed or paid (step 70); no personal data in ticket QR codes; masked contact data in staff lists; audited customer-360 and manifest views; audited exports with permission and MFA (step 76); message-text retention purge (step 68) |
| Existing functionality preserved | Legal acceptances with policy versions, marketing preferences and suppression list, cookie consent log, guardian consent, privacy requests, `export_my_data`, the unsubscribe flow (stage 4, `01_STAGE4_PRIVACY_CONSENT_MIGRATION.sql`); policy pages; invoice tax settings off by default (step 33) |
| Migration prepared but not executed | Steps 68, 70, 74, 76 on staging |
| Configuration missing | Every `[PENDING BUSINESS CONFIRMATION]` field in `src/config/complianceConfig.js` (§4) |
| Owner approval required | Policy texts. `POLICY_VERSIONS.approvedForPublication` is `false`: the documents are drafts until the owner and an Indian lawyer approve them. |
| Deferred for QA | Grievance flow end to end; consent records after Book Now; data export and deletion requests |
| Deferred for production | Everything, plus legal sign-off |

## 2. Requirement → what the system does

### Consumer Protection Act 2019 and Consumer Protection (E-Commerce) Rules 2020

| Requirement (summary) | Implementation | Gap |
|---|---|---|
| Grievance officer named on the site, with contact details | Field exists in `complianceConfig.js` | **Name, e-mail and phone are owner inputs** |
| Acknowledge a complaint within 48 hours and redress it within one month of receipt | Step 74 sets `ack_due_at` (+48 h) and `resolution_due_at` (+1 month) on every grievance. For a complaint staff log from the contact form, the clock starts at the message's own time. For one received by phone, e-mail, WhatsApp or in person, staff enter when it arrived (`received_at`, not in the future, at most 31 days back); otherwise the logging time is used. Deadline alerts go to staff; overdue items are listed. Customers can follow status and history in their account. | The timer runs on calendar time. Counsel to confirm. |
| Legal name, address and customer-care contact shown | Fields exist | **Legal name, registered address and support e-mail are owner inputs** |
| Consent only by an explicit, affirmative action; no pre-ticked boxes | Booking-form boxes start unticked (`useState(false)`). Marketing choices start all false. A database trigger stops a client pre-setting WhatsApp consent on an enquiry. | — |
| Truthful prices; no manipulation | The price comes from the server's quote. Staff overrides need a reason and step-up and are audited. | — |
| Cancellation and refund terms shown before purchase | Booking requires accepting the Terms and the Cancellation & Refund Policy (versions recorded) | **Fees and refund timelines are owner inputs**; no value was invented |

### CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023

| Pattern | Implementation |
|---|---|
| False urgency | The popup feed returns only the campaign's real end time; there are no fake countdowns |
| Basket sneaking and drip pricing | Coupons are reserved only when a request is saved. Opening a popup or signing in consumes nothing. The quote is computed on the server. |
| Interface interference / disguised status | A booking request is labelled "not a confirmed booking". The stage is the same on customer and staff screens. |
| Nagging | Popup frequency limits (once per session, day, week or campaign) |

### Digital Personal Data Protection Act 2023 and DPDP Rules 2025

The Rules were notified in November 2025 with **phased commencement**. As commonly reported: the Data Protection Board provisions apply at once, consent-manager provisions after about 12 months, and most obligations on data fiduciaries after about 18 months (around May 2027). **Counsel to confirm the dates.** The design below aims at the main obligations now.

| Obligation | Implementation | Gap |
|---|---|---|
| Notice and purpose | Privacy notice accepted with version at booking; WhatsApp consent records purpose and policy version | Notice text is a draft (not approved) |
| Consent: free, specific, unconditional, withdrawable | Service and marketing consent are separate; STOP withdraws marketing; customers change preferences any time; each change is a ledger row | — |
| Data minimisation | QR holds only a random code. Ticket snapshot shows a masked phone. Staff lists mask contact details. The Trek Lead manifest has no e-mail. Incident notes tell staff not to record medical history. Message text can be purged. | Retention periods for bookings, grievances and messages: **owner and counsel decision** (message purge defaults to 365 days, minimum 30) |
| Security safeguards | RLS everywhere; client roles have no write grants; MFA for staff writes; audit log; append-only histories; secrets only in Edge Function secrets | — |
| Rights: access, correction, erasure, grievance | `export_my_data`, `privacy_requests` (stage 4); grievances (step 74) with category `privacy_data` | The erasure workflow and its exceptions (tax and booking records) need a counsel-approved retention schedule |
| Processors | Subprocessor register in `complianceConfig.js` | The register describes Meta only as a customer-opened chat. **When the WhatsApp API is switched on, Meta processes messages the business sends; update the register and the privacy notice.** |
| Children | Guardian consent table (stage 4); the sign-up panel refers to the children's section of the policy | Process to be confirmed by counsel |
| Breach notification | Not automated | Owner process: who informs the Board and the people affected, and how fast |

### IT Act 2000 and related rules

| Item | Note |
|---|---|
| IT (Reasonable Security Practices…) Rules 2011 | Still relevant until the DPDP obligations commence. The safeguards above apply. |
| CERT-In directions (2022) | They require incident reporting within 6 hours and keeping logs for 180 days. Supabase and Vercel log retention is a hosting-plan matter; **owner to confirm**. |

### GST

`business_invoice_settings` (step 33) has `gst_number` empty, `tax_enabled = false` and `tax_rate_bps = 0`. **No rate, GSTIN or place-of-supply rule is set or assumed.** The applicable GST treatment for tour services is for the owner's chartered accountant to decide. A static check refuses any GST rate, advance percentage or cancellation-fee constant in the new SQL (`scripts/test_backend_steps_66_76.mjs`).

### WhatsApp Business policy

- Opt-in is recorded before any business-started message.
- Approved templates are required outside the 24-hour window. Nothing is sent before approval.
- Marketing needs separate consent and carries a STOP opt-out.
- Opt-outs are honoured (`suppressed`).

See `WHATSAPP_INTEGRATION_COMPLETION_REPORT.md` §8.

## 3. Findings in current files (not edited; frontend files)

| File | Finding |
|---|---|
| `src/config/complianceConfig.js` | `websiteUrl` is the `vercel.app` host, not `https://antharikshatrekkers.com` |
| same | Subprocessor entry for Meta needs updating before the WhatsApp API is used |
| `src/components/BookingModal.jsx` | The channel choice and WhatsApp number are written into the free-text `special_requests` field. That is not a consent record and spreads a phone number into notes. After step 70, use `customer_submit_booking_request`. |
| `src/admin/modules/OperationsReportsView.jsx` | The customer report exports full names, e-mails and phones from the browser without a permission check or audit. Use the step 76 export. |

## 4. Owner inputs needed (nothing invented)

1. Registered legal entity name, and the registration number (CIN, LLPIN or Udyam).
2. GSTIN, if registered, and the GST treatment, from the CA.
3. Registered office address.
4. Official support e-mail and privacy e-mail. A business mailbox, not a personal one; the repository is public.
5. Grievance officer: name, designation, e-mail, phone.
6. Cancellation fees and refund timelines for the published policy.
7. Retention periods for bookings, invoices, grievances, messages and logs.
8. Tourism, forest or trek permits and licences that apply to each trip.
9. Insurance cover, if any, and what may be said about it.
10. Lawyer's approval of Terms, Privacy, Refund, Cookie and Data Protection pages. Then set `approvedForPublication` and the effective date.
11. Supabase region and signed DPAs (Supabase, Vercel, Meta).
