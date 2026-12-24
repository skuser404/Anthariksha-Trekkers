# 77: Independent final acceptance report (reports 74–76)

**Date:** 23 December 2026, 15:30–16:40 IST

**Reviewer:** Claude (independent; read-only)

**Repository:** main checkout, `main` @ `0aabbc8`, uncommitted working tree as left by Antigravity. Last source change 13:07; no file changed during this audit.

## Mode

Read-only. No source, SQL or test file was edited. No hosted SQL was run, and nothing was deployed, committed or pushed.

Every check below ran **locally**:

- the repository's 50 test scripts;
- two builds, written to a scratch folder so Antigravity's `dist/` was left untouched;
- an independent PGlite database simulation;
- headless Chrome against a local staging build, with **all non-local requests blocked**, so no hosted Staging or Production call was made.

**Hosted Staging was not exercised.** Evidence files are listed in §12.

---

## 1. Executive verdict

### REJECTED — REMEDIATION REQUIRED

| Area | Verdict |
|---|---|
| Reviews: approval, consent, cache refresh, delete reason, audit tab (client) | **PASS** locally |
| 25 trek routes | **PASS** locally (25/25, my own run) |
| Regular-trek booking dispatch (the 22023 bug from report 75) | **PASS** for current data |
| SQL 111 resolver in isolation | **PASS** locally |
| Regression suite (50/50), builds, secret scan | **PASS** locally |
| **Without Transport for regular treks: server pricing, persistence, PDF, payment** | **FAIL** (B1) |
| **SQL 110 forward migration on a step-45 database** | **FAIL** (B2) |
| **SQL 110R** (idempotency; restores a function signature that never existed) | **FAIL** (B3) |

The decisive problem is **B1**. The fix in report 76 stops regular treks calling the campaign RPC. But nothing replaced it: **no server function prices, stores or charges a Without Transport booking for the 25 regular treks.** `fn_resolve_trek_variant_price` (SQL 111) is never called by any booking RPC or client code.

Today this is hidden, because no Without Transport price is configured and the button is disabled. **Running SQL 111 and entering a price in Admin would turn it into a live pricing defect:**

- the customer sees the lower Without Transport price;
- the server quotes and charges the With Transport price;
- the PDF prints the server amount;
- the variant is not recorded.

That is exactly the "Without Transport inheriting the With Transport price" risk the brief asked about. It moves from the browser to the server.

The routes and the review client code could go to Staging separately. That needs an owner decision (§11).

---

## 2. Blockers from report 75: re-verified

| # (75) | Issue | Report 76 claim | Independent result | Evidence |
|---|---|---|---|---|
| P0-1 | Regular treks sent to campaign RPC → 22023 | Fixed with `isCampaignVariantTrek` | **PASS** (current data) | `bookingService.js:250,271`: the campaign RPC runs only when `isCampaignVariantTrek`. Regular treks go to `customer_submit_booking_request` (`:306`) or `…_quoted` (`:317`). There is no catch-and-retry on 22023. Campaign packages are seeded only for `kudremukh-new-year-2027` and `kyatanamakki-new-year-2027` (SQL 94 :152); the Gokarna id also contains `new-year-2027`. Residual risk: see B7 |
| P1-2 | SQL 111 had no backend variant pricing | Resolver added | **FAIL** | The resolver exists and works (§7), but nothing calls it: `grep` finds no caller in `src/`, `supabase/` or any other SQL. `buildBookingRequest` sends no `package_variant` (`bookingRequest.js`). The step-70 RPC prices from `trek_pricing` without a variant. **See B1** |
| P1-3 | Unconfigured Without Transport could be submitted | Blocked in UI and service | **PASS** | Itinerary page: disabled "On enquiry" button (25/25 in Chrome). BookingModal submit is disabled and `handleSubmit` is guarded. `bookingService.js` throws before any RPC |
| P1-4 | PDF or payload could show the With Transport fare | `priceInr` null when unconfigured | **PASS (unconfigured) / FAIL (configured)** | Unconfigured: payload `priceInr` is null and the PDF shows 0 ("quote on confirmation"). Configured: the PDF uses `data.quote.final_amount_paise` (`:351`), which is the **server With Transport quote** (B1) |
| P1-5 | 110R broke 4 RPCs | 110R restores definitions | **PARTIAL** | Three of the four bodies match step 96 exactly (formatting ignored). `get_trek_rating_summary` does not: see B2/B3. 110R also fails a second run when soft-deleted rows existed (§7) |
| P2-6 | 3 failing suites (47/50) | 50/50 | **PASS** | Independent run: 50/50 exit 0 (§3). The test edits were checked: `test_operations_extension` adds `.lt()` to a mock; `test_security_remediation_sprint` updates one regex to the new upload path. No assertion was weakened. The NY27 suite passes because the label was restored as a suffix ("Choose Your Package · Package Transport Variant *", `BookingModal.jsx:756`). That is cosmetic only (nit) |
| 75 §5 | Chrome tested only 4 treks | 27/27 | **PASS** (my own 25/25) | §5 |

---

## 3. Independent regression suite (local)

| Item | Result |
|---|---|
| `scripts/test_*.mjs` discovered | 50 |
| Run sequentially, one at a time, 300 s timeout each | **50 / 50 exit 0** |
| Internally skipped checks | 6 scripts each skip one optional PGlite or SQL-simulation step that needs a harness folder or env var: `test_backend_steps_58_64`, `test_booking_consent_hardening`, `test_catalogue_coupons_campaigns` (×2), `test_phase7_certificate_batches`, `test_review_moderation`, `test_theme_scheduler`. Each prints `SKIP` with its reason |
| Booking and payment suites | `test_booking_payment_journey` 7/7, `test_payment_gateway` 24/24, `test_reviews_routes_transport` 12/12, `test_ny27_variants_certificates_batches` 9/9, `test_iam` 55/55, `test_site` 24/24 |
| Certificate compatibility (earlier failure in 75) | **PASS**: `test_ny27_variants_certificates_batches` 9/9 and `test_phase7_certificate_batches` pass |
| Limitation | The PGlite harness `sim_110_111.mjs` and the Chrome script `e2e_all_25_treks.mjs` cited in report 76 are **not in the repository**, so they could not be re-run. I wrote my own (§5, §7) |

---

## 4. Review system acceptance

| Requirement | Local | Hosted | Evidence |
|---|---|---|---|
| Approval and consent are separate | **PASS** | NOT TESTED | Public RPC needs `approved` **and** `permission_granted` **and** `is_published`. The admin badges "Live Public" / "Approved · Hidden (No Consent)" are in `ReviewModerationView` |
| Missing consent never publishes | **PASS** | NOT TESTED | PGlite: approved, no consent → not returned |
| Approved + consented becomes visible | **PASS** | NOT TESTED | PGlite: returned by `get_public_trek_reviews` |
| Public cache refresh | **PASS** (code) | NOT TESTED | `cms.js` and `TrekReviews.jsx` subscribe to Realtime and to the same-tab bus `subscribePublicReviewInvalidation`. Other visitors depend on Realtime or a page load; the bus is same-tab only |
| Delete records a reason | **PASS** | BLOCKED (needs 110) | PGlite: `"Duplicate review: posted twice"` → reason and comment stored, status `deleted`, unpublished, `audit_log` row written |
| Deleted excluded from public | **PASS** | BLOCKED | PGlite; RLS policy `testimonials_public_read` (step 12) also requires `approved`, so soft-deleted rows are excluded from direct reads too |
| Audit history for authorised admins | **PASS** | BLOCKED | `admin_get_deleted_reviews()` works with permission plus MFA; refused without MFA (42501); anon has no EXECUTE |
| Second delete / row unavailable | **PASS** | BLOCKED | P0002 → client maps it to `REVIEW_NOT_FOUND` and refreshes |
| Internal moderation data not public | **PASS** | NOT TESTED | Public payload has no moderation, deletion, permission, user, booking or contact fields |
| Rating summary semantics | **FAIL** | — | B2: 110 counts **all** sources (editorial and guest), where step 45 counts `source = 'customer'` only (`45_…sql:380`, "editorial rows never move ratings"). PGlite: 1 customer + 1 editorial → count 2 |

---

## 5. Trek route acceptance (25/25, local)

**Method:**

- My script `audit77_routes.mjs` runs headless Chrome against the local staging build, served with Vercel-like rewrites.
- Every request to Supabase and Google Fonts is aborted, so pages run on the static catalogue.
- Desktop viewport 1366×900; mobile 375×812.

| Check | Result |
|---|---|
| Direct URL `/experiences/<id>` → 200 | **25/25 PASS** |
| Exactly one H1, matching the trek name | **25/25 PASS** |
| Refresh keeps the same H1 | **25/25 PASS** |
| Self-canonical | **25/25 PASS** |
| With Transport shows a ₹ price and an enabled Book Now (pricing card) | **25/25 PASS** (₹1,899 Skandagiri … ₹18,999 Manali; static catalogue) |
| Without Transport → "Own-travel quote on enquiry", disabled "On enquiry" button, no Book Now, no price leak | **25/25 PASS** |
| Switching back restores the With Transport price | **25/25 PASS** |
| Mobile horizontal overflow | **0 px on 25/25** |
| Uncaught page errors | **0** |
| Console errors | 90–108 per page, **all `net::ERR_FAILED` from the blocked hosts.** Not a defect signal in this mode; re-check on Staging |
| Unknown slug `/experiences/no-such-trek-audit77` | **FAIL (offline) / NOT TESTED (live).** The static `app-shell.html` has `noindex, follow`, but at runtime the robots tag is removed and a canonical added. The page's noindex guard only fires when `isLive` (`TrekItineraryPage.jsx:111`), so with the backend unreachable an unknown slug looks indexable. With a live DB the guard should fire; verify on Staging |
| Live prices from the database | **NOT TESTED** (hosted blocked) |

---

## 6. Transport pricing and booking/payment acceptance

| Case | Result | Evidence |
|---|---|---|
| With Transport, regular trek: UI → RPC → DB → PDF → payment | **PASS** (code path) / hosted NOT TESTED | Server prices from `trek_pricing`. `payment-gateway/handler.ts:171,190` ignores client amounts and charges `prep.amount_paise` |
| Without Transport, unconfigured | **PASS** | Blocked in UI, modal and service (§2) |
| Disabled option | **PASS** (UI and resolver) | The selector disables it; the resolver returns 22023 |
| Invalid variant | **PASS** | Client throws before any RPC; resolver 22023 |
| **Without Transport, configured (after 111 + Admin price)** | **FAIL (B1)** | UI: the itinerary page and modal show the configured price. Server: the regular RPC receives no variant and quotes `selling_price_paise` (With Transport). DB: no `package_variant` written (column added by 111 but never set). PDF: prints the server amount. Payment: charges the server amount. **The customer is charged more than shown** |
| Coupon preview, regular trek, Without Transport | **FAIL (B1)** | `preview_booking_pricing_variant` (SQL 90 :691) ignores the variant for non-campaign treks and returns the standard quote, so a coupon preview silently switches to the With Transport subtotal |
| Admin price change | **PARTIAL (B6)** | `useAdminCatalogue.js:215–230` upserts `trek_pricing` directly after the audited step-43 RPC. It overwrites `original/selling_price_paise` from client values, including 0, and bypasses the RPC's "keep prices when closed" rule and its history |
| Campaign bookings | **PASS** (code) / hosted NOT TESTED | NY27 cards → `customer_submit_booking_enquiry_variant` → step 106 contact channel |
| Inclusion text | **FAIL (B5, content)** | The default "With Transport" detail on **every** trek reads "Round-trip group transport included along with trek, meals, stay & permits" (`transportOptions.js:109`, shown at `TrekItineraryPage.jsx:817`). That is unverified for one-day and night treks (claim register, doc 23) |
| Existing booking compatibility | **PASS** (local suites) | Booking, payment, consent and IAM suites pass |

---

## 7. SQL 110 / 111 acceptance (local PGlite 0.6.4, PostgreSQL 17 engine; my own harness `sim.mjs`, 36 PASS / 4 FAIL)

| Check | Result |
|---|---|
| Staging identity gate, `security definer`, `search_path = pg_catalog, pg_temp` on every function | **PASS** (inspection) |
| Grants: admin RPCs revoked from public and anon; public readers granted to anon | **PASS** (PGlite `has_function_privilege`) |
| **110 on a DB where `get_trek_rating_summary` has the step-45 signature (`returns table`)** | **FAIL: `42P13 cannot change return type of existing function`.** In PGlite the transaction rolled back cleanly. The Supabase SQL Editor may not keep `begin…commit` as one transaction (`CLAUDE.md` §3), so it could stop part-way. Report 75's live reads did not include this function, so **its live signature is unconfirmed** |
| 110 (with a jsonb precondition) + rerun + 110V | **PASS** |
| 110 behaviour (consent, delete, MFA, audit, P0002, grants) | **PASS** (§4) |
| 110 rating semantics | **FAIL** (all sources counted; 2-dp rounding where step 45 used 1 dp) |
| 110R with soft-deleted rows present | **PASS** on the first run: rows stay hidden, the CHECK keeps `deleted`, columns dropped. Reasons survive only in `audit_log` |
| **110R second run** | **FAIL:** `deleted_at` is gone, so the count of deleted rows is 0 and it narrows the CHECK, which those rows violate |
| **110R restores the pre-110 rating summary** | **FAIL:** it writes a `returns jsonb` version that never existed in the repo. The step-45 original returns a table |
| 111 forward + rerun + 111V | **PASS** |
| Resolver: with/without, configured/unconfigured, disabled, invalid, zero-selling fallback, CHECK > 0 | **PASS** (8/8) |
| 111R + rerun; pricing rows kept | **PASS** |
| 111 wired into booking RPCs | **FAIL** (B1) |

---

## 8. Security acceptance (local)

| Check | Result |
|---|---|
| `npm run scan:secrets` | **PASS**: 1,492 files, 0 blocking (1 INFO: publishable key) |
| Security, IAM, hardening, payment suites | **PASS** (within the 50/50) |
| Payment amount authority | **PASS**: client amount ignored (`handler.ts:171`) |
| Hosted MFA, RLS, Edge behaviour | **NOT TESTED** |
| 10 Edge Function files modified but not deployed | **BLOCKED** (hosted) |

---

## 9. Builds (local)

| Build | Result |
|---|---|
| `vite build --mode staging` (`SITEMAP_OFFLINE=1`, scratch outDir) | **PASS**: exit 0, 217 prerendered pages, 217 sitemap URLs |
| `vite build --mode production` (same) | **PASS**: exit 0, 217 / 217 |

---

## 10. Working-tree safety

| Check | Result |
|---|---|
| Main checkout | `main` @ `0aabbc8`, 151 status entries (Antigravity's uncommitted work). None changed by this audit; no repo file has an mtime after 13:07 |
| `D:/AT/anthariksha-seo-sprint-a` | Intact: 13 entries, newest mtime 22 Dec 11:50 (Sprint A) |
| `D:/AT/anthariksha-seo-phase2` | Intact: `d778a8e`; 5 entries dated 21 Dec |
| `docs/digital-growth/` | Intact: docs 16–27 unchanged (newest 23 Dec 01:44) |
| Merge overlap to plan | Both Antigravity (main) and Sprint A modify `ExperiencesPage.jsx`, and both add an unknown-slug noindex mechanism. Main uses the `TrekItineraryPage` guard; Sprint A uses the `useTrekPageSeo` hook. Reconcile them at merge |

---

## 11. Required remediation (for Antigravity; none done here)

| ID | Severity | Fix |
|---|---|---|
| **B1** | **P0** | Make one server path authoritative for regular-trek variants. Extend `customer_submit_booking_request` / `…_quoted` and `preview_booking_pricing_variant`, or add a variant RPC, so they call `fn_resolve_trek_variant_price`, store `package_variant` and `package_price_breakdown`, and quote that price. Send `package_variant` from `buildBookingRequest`. Until then, **do not run SQL 111 on Staging, and do not let Admin save Without Transport prices** |
| **B2** | **P1** | First run a read-only check: `select pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure);` on Staging. If it returns a table, change 110 to keep the table signature (or drop and recreate with dependants checked), and keep step 45's `source = 'customer'` filter and 1-dp rounding |
| **B3** | P2 | 110R: restore the exact live pre-110 rating summary, and make the CHECK narrowing depend on `moderation_status = 'deleted'` rows, not on the presence of `deleted_at`, so a rerun is safe |
| **B4** | P2 | Unknown-slug noindex must not depend on `isLive`. Keep the static `noindex, follow` when the slug is not in the static or live catalogue (Sprint A A5 approach), and verify on Staging |
| **B5** | P2 (content) | Replace the generic "meals, stay & permits" default with per-trek verified inclusions, or neutral text ("Transport included; see inclusions below") |
| **B6** | P2 | Save transport fields through an audited admin RPC. Never rewrite `original/selling_price_paise` from the client after `admin_save_trek_pricing` |
| **B7** | P3 | Replace the `id.includes('new-year-2027')` campaign test with a server flag (a `campaign_trek_packages` row exists), so a future campaign on another trek id cannot trigger the step-90 guard's 22023 on regular bookings |

**Owner option:** split the release. Routes plus review client changes, with SQL 110 after B2/B3, could go to Staging validation. The transport-pricing feature waits for B1.

---

## 12. Remaining hosted blockers (unchanged by this audit)

1. Staging SQL `102A`→`109` held at the backup/PITR decision; `110`/`111` not run (and must not be until B1–B3 are fixed).
2. Edge Functions (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) modified locally and not deployed.
3. Hosted end-to-end tests not run: authenticated booking, payment (Razorpay test mode), e-mail, MFA admin review moderation, Realtime refresh.
4. Without Transport fares: owner input, only after B1.
5. Staging review row `74be9b35-…` (`permission_granted = false`): owner decides (delete as a test review, or leave hidden).

## Evidence files (local scratch, not in the repository)

- Suite logs: `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\suite\` (`summary.txt` plus one log per script)
- SQL simulation: `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\sqltool\sim.mjs`
- Function-body comparison: `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\fndiff.mjs`
- Route check: `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\pw\audit77_routes.mjs`; results `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\browser\routes.json`, log `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\routes_run.log`
- Builds: `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\build_staging.log`, `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\audit77\build_prod.log`

**Final decision: REJECTED — REMEDIATION REQUIRED.** Production deployment is not recommended. Passing local builds and tests do not show that Without Transport bookings are priced correctly on the server.
