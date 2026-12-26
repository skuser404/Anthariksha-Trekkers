# GitHub Handover Commands — Owner Executes Manually

> **Safety Notice:** The agent did **NOT** run `git add`, `git commit`, `git push`, `git reset`, `git clean`, or deploy anything.
> - **Branch:** `release/anthariksha-dec-2026`
> - **Current HEAD:** `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
> - **Do NOT use `git add .`.** Stage only the explicit reviewed files below.
> - **Do NOT commit:** `.env*`, credentials, tokens, `node_modules/`, `dist/`, temp logs, or private customer data. (Confirmed absent from `git ls-files --others --exclude-standard`.)
> - **Evidence PNGs (`docs/implementation/evidence/`, 10.26 MB) & 8 older reports (`docs/implementation/160–165, 169–170`):** Intentionally excluded from the default staging command below. Stage them only if you want them versioned in Git.

---

## Stage A — Review Changes (Read-Only)
```powershell
Set-Location 'D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers'
git branch --show-current
git rev-parse HEAD
git status --short
git diff --stat
git diff --check
npm.cmd run scan:secrets
```

---

## Stage B — Stage ONLY Explicitly Approved Files (NO `git add .`)

### B1. Core Application, Config, Edge Functions, SQL & Tests (Modified Tracked — 87 files)
```powershell
git add -- `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql `
  index.html `
  package-lock.json `
  package.json `
  scripts/e2e/e2e_routes_sweep.mjs `
  scripts/test_booking_ticketing.mjs `
  scripts/test_destination_explorer.mjs `
  scripts/test_phase_final_local.mjs `
  scripts/test_seasonal_experience_engine.mjs `
  scripts/test_security_mascot_seasonal_protection.mjs `
  scripts/test_site.mjs `
  scripts/test_trending_gokarna_campaign.mjs `
  src/admin/Dashboard.jsx `
  src/admin/editors/AnnouncementManager.jsx `
  src/admin/editors/CategoryManager.jsx `
  src/admin/editors/ItineraryEditor.jsx `
  src/admin/editors/MessagesView.jsx `
  src/admin/editors/PlanningRequestsView.jsx `
  src/admin/editors/PriceEditor.jsx `
  src/admin/editors/ReviewModerationView.jsx `
  src/admin/editors/SocialLinksEditor.jsx `
  src/admin/editors/TamilNaduTourismView.jsx `
  src/admin/editors/useAdminCatalogue.js `
  src/admin/modules/GoogleIntegrationsPanel.jsx `
  src/admin/modules/GroupUpdatesView.jsx `
  src/admin/modules/SupportAndPermitsView.jsx `
  src/admin/modules/ThemeStudioView.jsx `
  src/admin/modules/TrekLeadManagementView.jsx `
  src/admin/modules/TripStatusView.jsx `
  src/components/AnnouncementBanner.jsx `
  src/components/BookingModal.jsx `
  src/components/CampaignPopup.jsx `
  src/components/ContactUsFloat.jsx `
  src/components/CookieConsent.jsx `
  src/components/CTABanner.jsx `
  src/components/ExploreAround.jsx `
  src/components/Footer.jsx `
  src/components/Hero.jsx `
  src/components/Marquee.jsx `
  src/components/Navbar.jsx `
  src/components/NearbyExplore.jsx `
  src/components/reviews/TrekReviews.jsx `
  src/components/RotatingTags.jsx `
  src/components/SearchWidget.jsx `
  src/components/Testimonials.jsx `
  src/components/VideoStory.jsx `
  src/components/WhatsAppFloat.jsx `
  src/config/complianceConfig.js `
  src/config/seoMeta.js `
  src/data/seasonalCampaignCatalog.js `
  src/index.css `
  src/lib/announcements.js `
  src/lib/bookingService.js `
  src/lib/cms.js `
  src/lib/googleIntegrations.js `
  src/lib/groupTemplates.js `
  src/lib/integrations.js `
  src/lib/pricing.js `
  src/lib/pricingRules.js `
  src/lib/socialLinks.js `
  src/lib/stateTourism.js `
  src/lib/themeCatalog.js `
  src/lib/treks.js `
  src/lib/tripLifecycle.js `
  src/lib/unifiedCatalog.js `
  src/modules/design_team/cards/ExperienceCard.jsx `
  src/modules/design_team/footer/MainFooter.jsx `
  src/modules/design_team/header/MainHeader.jsx `
  src/modules/design_team/home/DestinationExplorerCards.jsx `
  src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx `
  src/modules/design_team/pages/GokarnaNewYearPage.jsx `
  src/modules/design_team/pages/HomePage.jsx `
  src/modules/design_team/pages/HomestaysPage.jsx `
  src/modules/design_team/pages/TrekItineraryPage.jsx `
  src/modules/design_team/pages/UnsubscribePage.jsx `
  src/modules/destination_discovery/components/CountryCard.jsx `
  src/modules/destination_discovery/components/RegionCard.jsx `
  src/modules/destination_discovery/pages/DestinationExplorerPage.jsx `
  src/modules/reviews/ReviewPage.jsx `
  src/modules/state_tourism/pages/StateItineraryDetailPage.jsx `
  src/modules/themes/FestivalSceneHero.jsx `
  src/modules/themes/ThemeDecorations.jsx `
  src/modules/themes/ThemeHeroLayouts.jsx `
  src/trekLead/TrekLeadPortal.jsx `
  supabase/functions/admin-secure-ops/bookingOps.ts `
  supabase/functions/admin-secure-ops/emailTemplates.ts `
  supabase/functions/admin-secure-ops/operationsOps.ts
```

### B2. New Source Modules, Tests, Staging SQL & Owner Package (Untracked — Exclude Evidence PNGs)
```powershell
git add -- `
  src/admin/modules/RegionalFestivalPanel.jsx `
  src/components/FestivalGreetingRotator.jsx `
  src/components/ItineraryApprovalAlert.jsx `
  src/hooks/useRegionalFestival.js `
  src/lib/exploreDestinations.js `
  src/lib/regionalFestivals.js `
  scripts/test_contact_and_skandagiri_lock.mjs `
  scripts/test_explore_navigation_e2e.mjs `
  scripts/test_itinerary_approval_alert.mjs `
  scripts/test_master_repair_suite.mjs `
  scripts/test_regional_festival_engine.mjs `
  scripts/test_responsive_overlay_sequencing.mjs `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113A_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS_FIXED.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119_REGIONAL_FESTIVAL_ENGINE.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119V_REGIONAL_FESTIVAL_VERIFICATION.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/120_STATE_ITINERARY_APPROVAL_WORKFLOW.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/120V_STATE_ITINERARY_APPROVAL_VERIFICATION.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/113AR_PHASE3B_FINANCE_OPS_ROLLBACK.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/119R_REGIONAL_FESTIVAL_ROLLBACK.sql `
  ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/120R_STATE_ITINERARY_APPROVAL_ROLLBACK.sql `
  docs/owner-execution-package/README_OWNER_EXECUTION.md `
  docs/owner-execution-package/01_STAGING_PRECHECK.sql `
  docs/owner-execution-package/02_CONTACT_NUMBER_UPDATE.sql `
  docs/owner-execution-package/03_CONTACT_NUMBER_ROLLBACK.sql `
  docs/owner-execution-package/04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql `
  docs/owner-execution-package/05_POST_EXECUTION_VERIFICATION.sql `
  docs/owner-execution-package/06_SKANDAGIRI_ROLLBACK.sql `
  docs/owner-execution-package/07_ORDERED_MIGRATION_MANIFEST.md `
  docs/owner-execution-package/OWNER_APPROVAL_REGISTER.md `
  docs/owner-execution-package/GITHUB_COMMANDS.md `
  docs/production-execution-package/README_PRODUCTION_EXECUTION.md `
  docs/production-execution-package/01_PROD_READ_ONLY_PRECHECK.sql `
  docs/production-execution-package/02_PROD_CONTACT_NUMBER_UPDATE.sql `
  docs/production-execution-package/03_PROD_SKANDAGIRI_LOCK.sql `
  docs/production-execution-package/04_PROD_POST_CHECK.sql `
  docs/production-execution-package/05_PROD_ROLLBACK_TEMPLATE.sql `
  docs/implementation/239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md `
  docs/implementation/240_FINAL_STAGING_COMPLETION_REPORT.md `
  docs/implementation/241_EXPLORE_NAVIGATION_AND_TECHNICAL_COMPLETION.md `
  docs/implementation/242_PREMIUM_DESIGN_AND_REGIONAL_FESTIVAL_ENGINE.md `
  docs/implementation/243_FINAL_100_PERCENT_ENGINEERING_COMPLETION_REPORT.md `
  docs/implementation/244_ENGINEERING_BASELINE_AND_GAP_AUDIT.md `
  docs/implementation/245_DATABASE_AND_SUPABASE_READINESS_REPORT.md `
  docs/implementation/246_SECURITY_AUDIT_AND_REMEDIATION_REPORT.md `
  docs/implementation/247_PERFORMANCE_AND_CORE_WEB_VITALS_REPORT.md `
  docs/implementation/248_FUNCTIONAL_REGRESSION_AND_ACCESSIBILITY_REPORT.md `
  docs/implementation/249_SEO_ENGINEERING_HANDOVER_VALIDATION.md `
  docs/implementation/250_RELEASE_READINESS_AND_DEPLOYMENT_CHECKLIST.md `
  docs/implementation/251_FINAL_ENGINEERING_COMPLETION_REPORT.md `
  docs/implementation/252_FINAL_OWNER_EXECUTION_AND_GITHUB_HANDOVER.md `
  docs/implementation/253_FINAL_HANDOVER_INTEGRITY_REVIEW.md `
  docs/implementation/254_SECURITY_DEPENDENCY_REMEDIATION_PLAN.md `
  docs/implementation/255_ENGINEERING_BLOCKER_REMEDIATION_REPORT.md `
  docs/implementation/256_BUSINESS_CRITICAL_REGRESSION_REPORT.md `
  docs/implementation/257_STAGING_RELEASE_CANDIDATE_REPORT.md `
  docs/implementation/258_STAGING_ACCEPTANCE_TEST_PLAN.md `
  docs/implementation/259_MONITORING_AND_OPERATIONAL_READINESS.md `
  docs/implementation/260_PHASE_2_FINAL_ENGINEERING_EXECUTION_REPORT.md `
  docs/implementation/271_REACT_ROUTER_V7_COMPATIBILITY_REPORT.md `
  docs/implementation/272_VITE_ESBUILD_SECURITY_UPGRADE_REPORT.md `
  docs/implementation/273_ISOLATED_UPGRADE_TEST_RESULTS.md `
  docs/implementation/274_DEPENDENCY_UPGRADE_DECISION_MATRIX.md `
  docs/implementation/275_PHASE_3_FINAL_SECURITY_RELEASE_GATE.md `
  docs/implementation/276_FINAL_ENGINEERING_GAP_CLOSURE_REGISTER.md `
  docs/implementation/277_MASTER_ENGINEERING_EXECUTION_STATUS.md `
  docs/implementation/278_FINAL_SECURITY_AND_COMPLIANCE_REPORT.md `
  docs/implementation/279_FINAL_DATABASE_AND_SUPABASE_READINESS.md `
  docs/implementation/280_FINAL_APPLICATION_FUNCTIONALITY_REPORT.md `
  docs/implementation/281_FINAL_PERFORMANCE_AND_ACCESSIBILITY_REPORT.md `
  docs/implementation/282_FINAL_SEO_ENGINEERING_VALIDATION.md `
  docs/implementation/283_FINAL_AUTOMATED_TEST_AND_REGRESSION_REPORT.md `
  docs/implementation/284_FINAL_STAGING_ACCEPTANCE_REPORT.md `
  docs/implementation/285_PRODUCTION_RELEASE_READINESS_REPORT.md `
  docs/implementation/286_FINAL_OWNER_EXECUTION_PACKAGE.md `
  docs/implementation/287_FINAL_ENGINEERING_COMPLETION_REPORT.md `
  docs/implementation/288_FINAL_FULL_PROJECT_COMPLETION_REPORT.md `
  docs/implementation/289_FINAL_FUNCTIONALITY_AND_BUG_CLOSURE.md `
  docs/implementation/290_FINAL_SECURITY_AND_RELIABILITY_REPORT.md `
  docs/implementation/291_FINAL_DATABASE_COMPATIBILITY_REPORT.md `
  docs/implementation/292_FINAL_END_TO_END_ACCEPTANCE_REPORT.md `
  docs/implementation/293_FINAL_GITHUB_RELEASE_PACKAGE.md `
  docs/implementation/294_FINAL_OWNER_BLOCKERS_AND_ACTIONS.md `
  docs/implementation/DUAL_MODEL_EXECUTION_STATUS.md
```

---

## Stage C — SAFE STOP POINT: Inspect Staged Diff Before Committing
```powershell
git status --short
git diff --cached --stat
git diff --cached --check
```
*(Verify ZERO `.env*`, credentials, `dist/`, or private customer files appear under "Changes to be committed". Also confirm `src/lib/explorePlaces.js` is NOT modified. Only continue when satisfied.)*

---

## Stage D — Commit
```powershell
git commit -m "chore(release): confirm contact +91 91878 76375, lock Skandagiri coming soon, apply SEO P1/P2, RBAC/perf fixes, owner SQL package"
```

---

## Stage E — Push Existing Release Branch (NO Force Push)
```powershell
git push origin release/anthariksha-dec-2026
```

*(Note: Pushing `release/anthariksha-dec-2026` may trigger GitHub Actions and/or a Vercel Preview build if configured. Keep `main` / Production `antharikshatrekkers.com` untouched until live Staging QA succeeds and you explicitly authorize Production release.)*
