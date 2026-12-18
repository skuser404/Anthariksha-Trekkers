# 08 — Owner confirmations required

Date: 15 December 2026.

These are decisions or facts only you can give. Nothing below was assumed or invented.
- **Never paste passwords, API keys, tokens or `.env` contents** into a chat or a document.
- Where a phone number is involved, answer with its label (A or D), not the number.

**Priority key**
- **Blocker:** needed before the related step runs.
- **Before launch:** needed before public launch.
- **Later:** can wait.

---

## A. Results to send back (read-only queries; staging unless stated)

| ID | What | File or query | Priority |
|---|---|---|---|
| O-01 | Outputs of the verification files you have not reported: 63, 69, 71, 73, 75, 77 | `ANTHARIKSHA_STAGING_SQL/…_VERIFICATION.sql` | **Blocker** for 78 |
| O-02 | Output of the new status check | `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql`. It also answers CD-13 (is step 74 the latest version?) | **Blocker** for 78 |
| O-03 | MFA exemption list (SF-01) | query in 06 §2 (role names and flags only) | Blocker for O-04 |
| O-04 | Session registry settings (SF-02) | query in 06 §2 | Later |
| O-05 | **Production:** policy list (SF-04, SF-05, SF-07 on production) and the legacy-function check (SF-13) | queries in 07 §2 and 02 SF-13 | Before production work |

---

## B. Security decisions

**O-06 — Do security admins need to read customer profiles? (SF-05, step 80)**
- If **no** (recommended): run step 80 as prepared. security_admin and root_infra_admin then see admin-member profiles only.
- If **yes**: tell me, and I will adjust step 80 before you run it.
- Priority: **Blocker** for 80.

**O-07 — MFA policy (SF-01).** Choose one.
- (a) Recommended: require MFA (aal2) for every admin. Admins without an enrolled factor lose admin access until they enrol.
- (b) Keep the per-assignment exemption and review exempt members monthly.

Nothing changes until you choose. Priority: Before launch.

**O-08 — Revoke admin sessions on a role change? (SF-03)** Server checks are already correct; this only forces a fresh sign-in. Priority: Later.

**O-09 — Step-up for coupon activation and reservation release? (SF-08)** Recommended: yes. Staff then confirm MFA again for these two actions. Priority: Before launch.

**O-10 — Export limit (SF-10).** How many personal-data exports per member per day (*N*)? Until then, review the `report.exported` audit rows weekly. Priority: Later.

**O-11 — Phase 3 least-privilege review (SF-09).** Approve the table-by-table method in 03 §7, covering 39 policies. Personal-data tables go first. Priority: Later.

**O-12 — Custom trips (step 78).** Confirm two things:
- staff should be able to ticket trips that are not in the catalogue;
- the trip-name rule (3–160 characters) is acceptable.

If step 78 prints `STEP78 NOTE: a trek row with id 'custom' exists`, tell me what that row is. Priority: **Blocker** for 78.

---

## C. Production

| ID | Decision | Options | Priority |
|---|---|---|---|
| O-13 | CD-12 (production tickets fail) | (a) wait for full reconciliation (07 P-3); (b) prepare an interim md5-guarded production fix of `admin_create_ticket` only | Before staff issue tickets on production |
| O-14 | Backups | Confirm that a recent backup or point-in-time restore exists for production before any production step | **Blocker** for production work |
| O-15 | The seven other-application tables | Which application owns them? Do you agree to move it to its own project (with its owner)? | Before production work |
| O-16 | Frontend deployment | Recommended: staging first; production only after production has steps 68 and 70 (07 §5) | Before deploying |
| O-17 | Interim revoke of the legacy `submit_booking_with_coupon` on production (SF-13) | Yes (a one-statement production file will be prepared for your review) or wait for P-3 | Before launch |

---

## D. Business facts (nothing is invented; the site shows placeholders until you confirm)

**O-18 — Official WhatsApp number (SF-11).** The code uses two different numbers:
- **A**, in 14 files;
- **D**, in the seasonal campaign catalogue.

The database setting `site_settings.whatsapp_phone` was not read. Tell me which label is the official number, and whether D is intentional for campaigns. I will then make the code consistent. Priority: **Before launch**.

**O-19 — Support hours.** "09:00 AM – 09:00 PM IST (Mon–Sun)" in the WhatsApp configuration is unconfirmed. Priority: Before launch.

**O-20 — Which WhatsApp template list is authoritative?** There are 32 browser drafts (`whatsappTemplates.js`) and 33 database templates (step 68). Neither is Meta-approved. The WhatsApp API stays **off**. Priority: Later.

**O-21 — Compliance details** (`src/config/complianceConfig.js`, 14 placeholders). Needed before launch:
- registered legal entity name;
- CIN / registration / Udyam number;
- GSTIN, if applicable;
- registered office address;
- official support e-mail and privacy e-mail;
- **grievance officer name and grievance e-mail**;
- data retention periods (financial records, account data, support records);
- legal review of the exceptions;
- policy effective date (after legal approval).

`POLICY_VERSIONS.approvedForPublication` stays `false` until these are confirmed.

**O-22 — Terms placeholders** (`src/modules/legal/LegalPages.jsx`, 20 markers). They cover:
- payment rule and deadline;
- payment method and provider;
- credit validity;
- date-change rule;
- inclusions, exclusions and taxes;
- minimum age and accompaniment;
- insurance (none is promised);
- partners and the data shared with them;
- Supabase project region;
- legal review of compensation and any monetary caps.

Priority: Before launch.

**O-23 — Cancellation charges** (`src/config/cancellationPolicy.js`).
- Every tier has `chargePercent: null` and the policy is `approved: false`.
- The tiers are: more than 7 days; 4–7 days; 2–3 days; less than 48 hours; no-show.
- Confirm the boundaries and give a percentage for each.
- Also confirm how many minutes the group waits at a pickup point before a participant counts as a no-show (`lateArrivalWaitMinutes`, currently not set).

Priority: Before launch.

**O-24 — Grievance channel.** The grievance functions (step 74) exist, but there is no screen. Today grievances can come only by e-mail or phone, and staff cannot log them without SQL. Should a customer grievance form and an admin register be built? Priority: Before launch (compliance).

---

## E. Product and code ownership

| ID | Question | Priority |
|---|---|---|
| O-25 | CD-08: `Dashboard.jsx` is Gemini-owned. May I make the one-line fix (`table_name` → `entity`), or will Gemini? | Later |
| O-26 | CD-11: remove the dead `submit_booking_with_coupon` wrapper from `src/lib/pricing.js`? | Later |
| O-27 | Server functions without screens (04 §4): which to build? (customer booking timeline, departure board, attendance, grievances) | Later |

---

## F. SEO and domain (from the SEO classification)

| ID | Item | Status |
|---|---|---|
| O-28 | The vercel.app → main-domain redirect, real 404s for unknown routes, `noindex` headers for private routes, and `robots.txt` are fixed **locally** in `vercel.json` / `robots.txt`. Approve deployment. | Fixed locally; needs deployment |
| O-29 | Submit the sitemap in Google Search Console (250 URLs locally; 247 live) | Needs your Search Console access |
| O-30 | The `.in` domain does not respond. Who controls its DNS, and should it redirect to the main domain? | Domain owner action |
| O-31 | Pages share one meta description: `index.html` has one, and `src/app/SeoManager.jsx` sets none per page. Approve a fix that uses each page's own summary text (no new marketing claims). | Confirmed defect; not fixed |
