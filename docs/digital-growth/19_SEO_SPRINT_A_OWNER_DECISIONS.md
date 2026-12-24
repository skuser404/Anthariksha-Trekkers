# 19: SEO Sprint A owner decisions

**Date:** 22 December 2026. Each decision lists its options, a recommendation and what it unblocks. Nothing here has been implemented; the proposals stay drafts until you choose.

## 1. Homepage H1 (A3, decision B4)

**Current state (verified):**
- The static H1 is "Curated Treks Across the Western Ghats & Beyond" (`seoMeta.js`).
- The H1 the app renders is the CMS `hero_headline` (default "Born to Trek. Built to Explore.").
- The CMS title can override the homepage `<title>`.

So search engines and visitors see different H1s.

| Option | H1 text | Notes |
|---|---|---|
| **P1 (recommended)** | **Weekend Treks from Bangalore to the Western Ghats** | Says what you sell and where from. Matches the trek-page wording ("… Trek from Bangalore"). No regulated claims |
| P2 | Curated Western Ghats Treks from Bangalore | Keeps "Curated" from today's static H1 and adds the location |
| P3 | Curated Treks Across the Western Ghats & Beyond | Today's static text, unchanged; the smallest change, but no location |

**Implementation once you choose:**
- The chosen text becomes the single H1, in both the static page and the app.
- The CMS slogan shows above or below it as a styled tagline (`<p>`), not a heading.
- The CMS headline is never edited in the database.
- One test confirms the static and rendered H1 match.
- The festival hero layouts are checked for H1s of their own.

**Questions:**
1. Which H1 (P1, P2, P3, or your own wording)?
2. May the CMS keep overriding the homepage `<title>`? Recommendation: no. Keep the CMS title for the hero only and keep the SEO title in `seoMeta.js`.

## 2. WhatsApp source codes (A8, decision B7)

**Proposal:** add one short, visible reference to the prefilled WhatsApp text, for example "Hi! I'd like to plan a trek. (Ref: W-HDR)".

- Codes describe the page or channel only, never the person.
- No cookies, no tracking script, no change to the WhatsApp number.

| Code | Entry point (live) |
|---|---|
| `W-HDR` | Header WhatsApp button (`MainHeader`) |
| `W-FLT` | Floating "Contact us" (`ContactUsFloat`) |
| `W-FTR` | Footer (`MainFooter`) |
| `W-NAV` | Menu contact item (`navConfig` CONTACT) |
| `W-CNT` | Contact page section (`ContactSection`) |
| `W-PLN` | Plan-a-trip form hand-off (`PlanTrip`) |
| `W-MYB` | My Bookings help (`MyBookingsPage`) |
| `W-ERR` | Error-page help (`AppRouter` error boundary) |
| `IG`, `GBP` | Typed in the Instagram bio and Google Business links (no code change) |
| *(none)* | `BookingModal` hand-off: **unchanged**, it already carries the booking reference |

**Staff procedure (draft):** when a chat arrives, copy the `Ref:` code into the "Source" column of the enquiry log. If there is no code, write `DIRECT`. Each week, count enquiries by source. No customer data leaves WhatsApp or the log.

**Note:** the concurrent main-checkout changes (doc 17 §6, R1) touch `ContactSection.jsx`, `WhatsAppFloat.jsx`, `MyBookingsPage.jsx` and `AppRouter.jsx`. A8 should wait until those are committed, to avoid editing the same lines twice.

**Questions:**
3. Approve the code list (or rename codes)?
4. Where do staff log enquiries today (spreadsheet, CRM, admin dashboard)? Who records the source?

## 3. Brand structured data, remainder (A4, decision B6)

Implemented without new facts: one entity, `@id` links. The following needs your confirmation.

| Question | Current value | Recommendation |
|---|---|---|
| 5. Name variants (`alternateName`) | none | Add only the spellings customers really use (for example "Antariksha Trekkers"?). Please list them |
| 6. Profiles for `sameAs` | Instagram only (published) | Add LinkedIn only if you publish it on the site, and Google Business only as its canonical Maps URL (not the `share.google` link) |
| 7. Logo file | `/images/logo.png` (1.5 MB) | Switch to the existing `/images/web/logo-192.png` (66 KB, same artwork, already the site logo) |
| 8. `foundingDate` | "2024" | Confirm it is correct |
| 9. **Phone mismatch** | Structured data and site: +91 99027 04361. The Gokarna card shows **9187876375** | Confirm which number is the business contact, and whether the campaign number is intentional. No change made |

## 4. Campaign and releases

10. Keep the Gokarna banner after 1 Jan 2027 (B8)? Recommendation: remove it after the trip date and keep the page as a past-event record only if useful.
11. Release window: confirm that nothing goes to Production between 24 Dec and 1 Jan, unless you explicitly accept the risk.

## 5. Preview gate: diagnostic checklist (owner actions in Vercel; never paste values into chat)

**New finding.** The Preview settings pulled to `.env.branch-preview` (21 Dec 09:13) **pass** the project's staging guard when checked locally: staging project, publishable key, ref matches `VITE_EXPECTED_SUPABASE_REF`, `VITE_APP_ENV=staging`. Only kinds were printed, never values. So the wrong-settings explanation is not proven. Either the settings were fixed after the failed build, or the failure has another cause.

| Step | Action | Expect |
|---|---|---|
| 1 | Vercel → Deployments → `review/seo-phase-2` → failed deployment `dpl_HathcnZ4oyDoQCtvbhuYLp5ZGzo4` → Build Logs | A line starting `[build] failed:`, or an install error |
| 2 | Settings → Environment Variables → filter **Preview**: check that `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_EXPECTED_SUPABASE_REF` and `VITE_APP_ENV` exist and are scoped to Preview (all branches, or this branch) | All four present; URL is the staging project |
| 3 | Check that no Preview variable is a `sb_secret_…` or service-role key | Only the publishable key |
| 4 | If the log shows `Staging …`, fix the named variable (SEO_15 runbook §2.2). If it shows anything else, send the error lines **without keys** | — |
| 5 | Redeploy the Preview. Then run `node scripts/seo_preview_check.mjs <preview-url>` (and `--browser`) from the Phase 2 worktree, with the bypass secret set only in your shell | 0 FAIL; up to 5 WARN on private pages (runbook) |
| 6 | Do not change any Production variable | — |

## 6. Regulated trek claims needing official confirmation (B10, B11)

**Unchanged by Sprint A**, as required. Source: doc 16 §8 (news reports are **not** official orders).

| # | Trek | Claim on the site | Confirm with |
|---|---|---|---|
| T1 | Kumara Parvatha | 2-day, "camp / rest house night" | Forest Department (2025–26 reports: overnight stays banned) |
| T2 | Netravati | "permits … included" | Aranya Vihaara terms (July 2026 reports: booker's own ID, anti-resale) |
| T3 | Gangadikal | "permits + guide arranged by us" | Same as T2 |
| T4 | Kudremukh division treks | Seasons including Jan–May | Any 2027 closure order (none found 22 Dec 2026) |
| T5 | Skandagiri | "Trek begins 1:30 AM", year-round | Karnataka Tourism permit slots |
| T6 | Kunti Betta | Night trek, camp, bonfire | Local authority |
| T7 | Bandaje, Ballalarayana Durga | Camping | Forest Department |
| T8 | Mullayanagiri, Baba Budangiri, Chikkamagaluru | No booking note | District booking rules |
| T9 | Kurinjal, Valikunja, Seethabumi | Forest guide, permit trail | Trail status, guide SOP |
| T10 | Kodachadri | "Hidlumane Falls swim stop" | Safety and permission |
| T11 | All forest treks | "Experienced trek lead" | Certified nature-guide rule |
| T12 | All Aranya Vihaara treks | Permit handling model | Forest Department or legal |

Until these are confirmed: no promotion of Kudremukh-division departures from mid-January 2027, and none of Kumara Parvatha overnight stays.

## 7. Approvals requested

| # | Approval | Effect |
|---|---|---|
| 12 | Phase 2 housekeeping (doc 17 §5): rename SEO_15 runbook → SEO_17 and SEO_16 plan → SEO_18, fix links, commit them with SEO_11 and the script, one combined `.gitignore` | Unblocks the Phase 2 Preview |
| 13 | Commit Sprint A (named files only, listed in doc 17 §2) on `review/seo-sprint-a`, and push it for a Preview | Unblocks Sprint A Preview validation |
| 14 | Who owns the 61 uncommitted files in the main checkout (doc 17 §6, R1), and will they be committed to their own branch before any SEO merge? | Unblocks a safe merge order |
| 15 | Sprint B start (SEO_16 as the specification). It depends on Phase 2 and Sprint A being on a validated Preview | Sprint B |
