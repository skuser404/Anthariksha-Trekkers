# Frontend completion report

Date: 2026-12-15.

The frontend belongs to the frontend/admin workstream (Gemini). The backend workstream compiled this report from code inspection only. It edited no frontend file in this brief, and the frontend workstream should confirm or correct it.

## 1. Public site (from `src/app/AppRouter.jsx`)

| Area | Routes | Status |
|---|---|---|
| Home, experiences, trip pages | `/`, `/experiences`, `/experiences/:slug`, `/packages`, `/pricing`, `/offers`, `/search`, `/explore` | Existing implementation preserved |
| Destinations and state guides | `/destinations`, `/destinations/:placeId`, `/tamil-nadu`, `/kerala`, `/maharashtra`, `/andhra-pradesh` (+ destinations and itineraries) | Existing implementation preserved |
| Campaigns | `/campaigns/gokarna-new-year-2027`, `/new-year-gokarna-2027` | Existing implementation preserved |
| Homestays, gallery, about, contact, FAQ | `/homestays`, `/gallery`, `/about`, `/contact`, `/faq` | Existing implementation preserved |
| Account | `/login`, `/register`, `/profile`, `/my-bookings`, `/wishlist`, `/account/privacy`, `/unsubscribe` | Existing implementation preserved. The sign-in fixes (reports 85/86) are local and waiting for deployment. |
| Legal | Terms, privacy, cookies, booking policy, cancellation and refund, data protection, subprocessors | Drafts awaiting owner and lawyer review (fee values are `null`) |

The working tree holds many uncommitted frontend changes (about 70 files) from both workstreams. Their review and commit belong to the owner and the frontend workstream.

## 2. Frontend work the new backend needs

Backend contracts are in the reports named below; none of this UI has been built yet.

| UI | Contract | Notes |
|---|---|---|
| Pay-online button and status in My bookings | `PAYMENT_INTEGRATION_STATUS.md` §5 | Keep "Online Payment Coming Soon" until `config` returns `configured: true`. |
| Research review screen | `CATALOGUE_AND_RESEARCH_APPROVAL_REPORT.md` §5 | Replace direct draft creation in `CatalogueImportView` with `admin_research_import`. |
| Dashboard cards and reports with CSV export | `OPERATIONS_MANAGEMENT_COMPLETION_REPORT.md` §2 | Format paise as rupees. |
| Staff list of online payment attempts | `admin_payment_gateway_orders` | Show `needs_review` prominently. |

## 3. Coordination notes

- The backend workstream did not change `Dashboard.jsx`, `CatalogueImportView.jsx`, the importer script, the research seed or step 55.
- Step 65 changes only who can read `accommodations`. No current page reads that table.
- Every new route still needs a `vercel.json` rewrite (`test_seo_sitemap` enforces this).
