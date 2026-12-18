# File change report: New Year 2027, transport options, certificates and batches

**Status of the changes.** Nothing has been committed, pushed or deployed, and no SQL has been executed. Every SQL file is labelled **PREPARED FOR MANUAL REVIEW — NOT EXECUTED** and targets staging (`uygidabjpzbcmmgwnrku`) only.

**Before staging.** These files are local only. `docs/security/` is excluded from git through `.git/info/exclude`. Stage files one by one; never use `git add .` or `git add -A`.

## New files

### Staging SQL: `ANTHARIKSHA_STAGING_SQL/`

| File | Type |
|---|---|
| `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql` | Migration |
| `90R_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_ROLLBACK.sql` | Rollback |
| `91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql` | Read-only verification |
| `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` | Migration |
| `92R_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_ROLLBACK.sql` | Rollback |
| `93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql` | Read-only verification |
| `94_NEW_YEAR_2027_CAMPAIGN_SEED.sql` | Data seed |
| `94R_NEW_YEAR_2027_CAMPAIGN_SEED_ROLLBACK.sql` | Rollback |
| `95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql` | Read-only verification |
| `S02_NEW_YEAR_2027_STATUS_READ_ONLY.sql` | Read-only status check |

### Frontend

| File | Purpose |
|---|---|
| `src/lib/campaignPackageRules.js` | Pure validation and formatting for option prices (whole rupees, campaign below original, coupon reachable). No network calls. |
| `src/lib/campaignPackages.js` | RPC wrappers: load and save options, review items, departure settings. |
| `src/admin/editors/CampaignPackagesPanel.jsx` | Admin section "Transport options and prices": the two options per trip, departure seats and listing, and review items. |
| `src/admin/editors/CertificateParticipantsPanel.jsx` | Admin "Certificates per participant": issue one certificate per person, with step-up. |

### Tests

| File | Purpose |
|---|---|
| `scripts/test_campaign_packages.mjs` | 19 checks: rules, RPC names and arguments, SQL labels and project refs, seed safety, certificate and section behaviour. |
| `scripts/test_ny27_static_availability.mjs` | 14 checks for F4/F5, using the real catalogue, merge, card, trip page and New Year section code:<br>• hidden before publication;<br>• no price or Book button while unavailable;<br>• the database wins over static flags;<br>• bookable once published;<br>• no nearby places on the Kyatanamakki New Year page, while other trips keep theirs;<br>• shared files unchanged against the last commit. Added 2026-12-16. |
| `scripts/test_kyatanamakki_ny27_static.mjs` | 12 checks. The corrected Kyatanamakki New Year entry is run through the real catalogue, pricing, listing card, trip page, sitemap and New Year fallback, and the other entries are confirmed unchanged. Added 2026-12-16. |
| `docs/security/test_harness/catalogue50/t_step90.mjs` | PGlite simulation of step 90. Git-excluded. |
| `docs/security/test_harness/catalogue50/t_step92.mjs` | PGlite simulation of step 92. Git-excluded. |
| `docs/security/test_harness/catalogue50/t_step94.mjs` | PGlite simulation of step 94. Git-excluded. |
| `docs/security/test_harness/catalogue50/results/t_step9*.out` | Saved simulation output. Git-excluded. |

### Reports: `docs/completion/new_year_2027/`

| File | Contents |
|---|---|
| `00_SUMMARY.md` | Summary |
| `01_STEP84_REVIEW.md` | Review of step 84 |
| `02_SQL_RUN_ORDER_AND_ROLLBACK.md` | SQL run order and rollback |
| `03_ADMIN_INSTRUCTIONS.md` | Admin instructions |
| `04_TEST_RESULTS.md` | Test results |
| `05_OWNER_CONFIRMATIONS.md` | Owner confirmations |
| `06_FRONTEND_HANDOFF.md` | Frontend hand-off |
| `FILE_CHANGE_REPORT.md` | This file |

## Changed files

| File | Owner | Change |
|---|---|---|
| `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` | shared | New section for steps 90–95, with "do not run 84_NY27". |
| `src/admin/modules/CampaignManagerView.jsx` | Gemini | Mounts `CampaignPackagesPanel`; corrects the save toast. |
| `src/modules/design_team/home/NewYear2027CampaignSection.jsx` | Gemini | Hidden until live on the server. Prices, seats and status come from the server packages. Removed the invented date and duration, the static price fallbacks, the unverified place names, and the pickup and base claims. |
| `src/admin/modules/TicketBookingManagementView.jsx` | Gemini | Step-up before issuing and revoking certificates; per-participant panel; step 92 message. |
| `src/modules/design_team/pages/CertificateVerifyPage.jsx` | Gemini | The public error text no longer mentions SQL. |
| `src/modules/design_team/pages/MyBookingsPage.jsx` | Gemini | Lists every issued participant certificate. |
| `src/data/seasonalCampaignCatalog.js` | Gemini | Owner approved 2026-12-16. F3 changed only the Kyatanamakki New Year entry and its `NEW_YEAR_2027_CAMPAIGN` fallback; F4 then added `hideExploreNearby: true` to that entry. F5 set the Kudremukh New Year entry to unavailable, not open, not bookable and not featured, with the price, offer price and itinerary unchanged. The entry now holds owner-supplied facts only, with "To be confirmed" for everything else, and is unavailable, not bookable and not featured. It also adds two read-only constants (`KYATANAMAKKI_BASE`, `TO_BE_CONFIRMED`). The other entries are byte-for-byte unchanged (hash-checked). |
| `src/components/FeaturedTreks.jsx` | Gemini | The trip page shows a neutral "Details being confirmed" note instead of listing the internal checklist, which named the unverified stops. F4: Explore Nearby is skipped when `trek.hideExploreNearby === true`. |
| `src/lib/treks.js` | Gemini | F5 test support, no behaviour change. The DB-row mapping, the hide rule and the merge rule are exported as pure functions (`trekOverrideFromRow`, `isTrekRowHidden`, `mergeTrekWithOverride`) and called by `useLiveTreks` as before. |

## Not changed

- `src/admin/Dashboard.jsx`
- `package.json`
- any `.env*` file
- any production file
- Gemini's `84_NY27_*`, `84R_NY27_*` and `85_NY27_*` SQL (left in place and marked "do not run")
- `src/lib/explorePlaces.js` and `src/components/NearbyExplore.jsx` (shared Explore Nearby behaviour)
- `src/data/trekCatalog.js`, which holds the regular Kyatanamakki and Kudremukh trips (unchanged against the last commit; tested)
- the Gokarna campaign, campaign dates and publication state
- existing tests

## Undoing the frontend changes

- **New files:** delete them.
- **The one-line mount in `CampaignManagerView.jsx`:** remove the import and the `<CampaignPackagesPanel … />` line.
- **The other Gemini files:** the edits are small and listed in `06_FRONTEND_HANDOFF.md`, so each can be reverted by hand.
- **Database:** see the rollback order in `02_SQL_RUN_ORDER_AND_ROLLBACK.md`.
