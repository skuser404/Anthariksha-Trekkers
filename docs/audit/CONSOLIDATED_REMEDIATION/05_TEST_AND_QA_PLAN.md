# 05 — Test and QA plan

Date: 15 December 2026.

Every test below ran **locally**. None connected to Supabase or any other external service.

The database simulations use PGlite, an in-process Postgres. The harness builds the staging schema from the repository's own migration files, in order, and then applies the step under test. A simulation is evidence that the SQL behaves as intended on a schema built from those files. **It is not proof of the live staging state**, which can differ (see 06 and 08).

---

## 1. Results

### 1.1 Database simulations (`docs/security/test_harness/catalogue50/`)

| Test file | Covers | Result |
|---|---|---|
| `t_step78.mjs` | CD-01, CD-02, CD-03, CD-09, CD-10, step 78/78R/79 | **42/42 PASS** (re-run after the notice-text change) |
| `t_step80.mjs` | SF-04, SF-05, step 80/80R/81 | **28/28 PASS** |
| `t_step82.mjs` | SF-07, ATNEWYEAR2027, step 82/82R/83 | **24/24 PASS** |
| `t_client_parity.mjs` | client `toE164` vs server `_e164` (24 inputs) | **1/1 PASS** |
| `t_step62.mjs` | step 62 with the new 62R guard | 27/27 PASS |
| `t_step66.mjs` | step 66 | 45/45 PASS |
| `t_step68.mjs` | step 68 | 58/58 PASS |
| `t_step70.mjs` | step 70 with the new 70R guard | 84/84 PASS |
| `t_step72.mjs` | step 72 | 47/47 PASS |
| `t_step74.mjs` | step 74 | 48/48 PASS |
| `t_step76.mjs` | step 76 | 40/40 PASS |
| `t_s00.mjs`, `t_r00.mjs` | read-only status queries | 12/12, 10/10 PASS |

The `t_step78` log also prints `FAIL` lines. These are refusals the test **expects**; for example, a customer trying to store a booking with no trek. `run()` logs the database error before the assertion passes. The summary line counts assertions.

### 1.2 Unit, static and regression tests (`scripts/`, `npm run …`)

| Command | Result |
|---|---|
| `node scripts/test_consolidated_remediation.mjs` (new, 16 tests) | **16 passed, 0 failed** (re-run after the notice-text change) |
| `node scripts/test_operations_whatsapp_campaign.mjs` | 7/7. **Two assertions were changed**; see §2. Before the change, 6 passed and 1 failed. |
| `node scripts/test_backend_steps_66_76.mjs` | 16/16 |
| `node scripts/test_backend_steps_58_64.mjs` | 10/10 |
| `node scripts/test_whatsapp_messaging.mjs` | 17/17 |
| `node scripts/test_payment_gateway.mjs` | 24/24 |
| `npm run test:p0` | 33 passed |
| `npm run test:iam` | 55 passed |
| `npm run test:site` | 24 passed |
| `npm run test:festival` | 16 passed |
| `npm run test:security` | 7 passed |
| `npm run test:destinations` | 22 passed |
| `npm run test:reviews` | 14 passed, 1 skipped (pre-existing skip) |
| `npm run test:hardening` | 13 passed, 1 skipped (pre-existing skip) |
| `npm run test:seo` | 16 passed |
| `npm run test:auth` | 19 passed |
| `npm run test:catalogue` | 44 passed |
| `npx vite build` | built successfully (about 1 min 30 s) |
| esbuild syntax check of the four edited components | OK |
| `npm run scan:secrets` | 835 files, **0 blocking**; 1 INFO (the publishable key, public by design; value not printed) |

### 1.3 Not run

| Check | Reason |
|---|---|
| `npm run validate:sql` | It printed SKIPPED: the optional parser `@libpg-query/parser` is not installed, and `package.json` is out of my edit scope. The SQL was executed in the PGlite simulations instead. |
| ESLint | The repository has no ESLint configuration. |
| Browser end-to-end tests | They need a running staging database with the new steps. See the manual plan in §3. |
| Any test against live staging or production | Forbidden by the brief. |

---

## 2. Test changes that need the owner's attention

`scripts/test_operations_whatsapp_campaign.mjs` existed before this audit. Two assertions in it checked the **old implementation**, which this audit intentionally replaced.

| Test | Old assertion | New assertion | Why |
|---|---|---|---|
| 3 | the booking modal imports `normalizeWhatsAppNumber` | the modal uses `contactChoiceErrors` or `toE164` | The looser phone rule was replaced by the server-matching rule (CD-05) |
| 5 | the reports screen builds CSV with `buildSanitizedCsv` | the screen uses `fetchReport` / `exportReport` / `triggerCsvDownload`, has **no** `buildSanitizedCsv`, and `operationsReports.js` names `admin_report`, `admin_export_report` and `62_OPERATIONS_REPORTING_MIGRATION` | Browser-built CSV was the defect (SF-06) |

The new assertions are stricter. They fail if the browser export comes back. No other existing test was changed.

---

## 3. Manual staging QA plan (after the owner runs 78, 80 and 82)

**Preconditions**
- Use a build pointed at **staging**: `npm run dev:staging` or `npm run build:staging` (both use `--mode staging`, so they read `.env.staging.local`). Before testing, open the browser devtools Network tab and check that requests go to the host containing `uygidabjpzbcmmgwnrku`. Never use `build:production` for these tests.
- Test accounts: a booking admin with MFA, a content admin, a customer, and a second customer.
- Use test names, and phone numbers reserved for testing. **Do not use real customer data.**

| ID | Steps | Expected |
|---|---|---|
| QA-01 | Booking admin creates a ticket for a catalogue trip, with a payment and its reference | Ticket, booking code and invoice shown; the payment appears in the ledger |
| QA-02 | Repeat QA-01 but double-click **Create**, or resubmit after a network drop (browser devtools → offline → online) | One booking only (query Q-1) |
| QA-03 | Choose **Custom trip**, name it "Private group — Test", add a payment | Ticket created; invoice and ledger rows present; the audit row says `custom_trip: true` (Q-2) |
| QA-04 | Custom trip with a 2-character name | Refused with the 3–160 character message; nothing written |
| QA-05 | Signed in as a content admin, read customer profiles (Tickets screen, if the menu shows it) | No customer profile data is returned (step 80). Admin-member profiles follow `members.view`. |
| QA-06 | Customer submits a booking request, choosing **WhatsApp**, without ticking the booking-messages box | The form blocks it with the consent message |
| QA-07 | As QA-06, with the box ticked; the offers box left unticked | Success. Q-3 shows channel `whatsapp`, service consent true, marketing consent false. Special requests hold only the customer's text. |
| QA-08 | Customer submits with **E-mail** and no WhatsApp number | Success; channel `email` |
| QA-09 | Using a test mobile number you control, enter it as `0` + 10 digits, as `+91 ` + 10 digits, and as `91 ` + 10 digits | All three are stored as the same E.164 number |
| QA-10 | Booking admin (with MFA) opens Reports → **Customers** → Export CSV | A CSV with masked contact details; an audit row `report.exported` (Q-4) |
| QA-11 | A role without export permission tries the same export | Refused; no file |
| QA-12 | Coupons screen: edit a test coupon (step-up prompt), then disable and enable it | Works as before |
| QA-13 | Get a quote for Gokarna New Year 2027 with ATNEWYEAR2027 | The discount is applied as before; ATNEWYEAR2027 is unchanged (83 CW-04) |
| QA-14 | Public site: Gokarna, Gokarna NY 2027, Kudremukh and Netravati pages | All live and bookable (priority products) |
| QA-15 | Admin → Customer 360 for a customer with e-mails | The e-mail history shows masked recipients |
| QA-16 | Admin dashboard "recent activity" | Known defect CD-08: entity names are blank until Gemini fixes `Dashboard.jsx` |

**Read-only queries for the checks.** Run them in the staging SQL editor. They show references and flags only, no names, e-mails or phone numbers.

```sql
-- Q-1 (QA-02): bookings per client request in the last hour; every count must be 1
select client_request_id, count(*) from public.bookings
 where created_at > now() - interval '1 hour' and client_request_id is not null
 group by 1 order by 2 desc;

-- Q-2 (QA-03): the latest ticket audit rows
select created_at, action, meta->>'booking_code' as booking_code, meta->>'trek_id' as trek_id, meta->>'custom_trip' as custom_trip
  from public.audit_log where action = 'admin_create_ticket' order by created_at desc limit 5;

-- Q-3 (QA-07/08): the latest enquiries' contact fields (no number shown)
select enquiry_ref, preferred_contact_channel, whatsapp_e164 is not null as has_whatsapp_number,
       whatsapp_service_consent, whatsapp_marketing_consent, channel_selected_at
  from public.booking_enquiries order by created_at desc limit 5;

-- Q-4 (QA-10): the latest exports
select created_at, action, meta - 'filename' as meta from public.audit_log
 where action = 'report.exported' order by created_at desc limit 5;
```

---

## 4. Acceptance tests still missing (recommended later)

- A browser end-to-end suite (Playwright) for the booking form and the ticket form against a disposable staging copy.
- A test that fails when a frontend `.select('…')` names a column that is not in the schema. CD-06, CD-07 and CD-08 were all of this kind.
