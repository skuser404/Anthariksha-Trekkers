# Catalogue and research approval report

Date: 2026-12-15.

## 1. Rule (owner, 2026-12-15)

Research is not inventory. Competitor-derived records are never imported blindly. The requirements:

- provenance is kept;
- duplicates are excluded;
- no copied wording and no competitor cancellation policies;
- unverified prices stay research data;
- approved inventory is kept apart from unapproved research;
- a review and approval workflow exists;
- unapproved research never becomes bookable automatically.

## 2. Status

| Item | Status |
|---|---|
| Trip lifecycle: Draft, Under review, Published, Booking open, Coming soon, Temporarily unavailable, Archived (step 52) | Existing implementation preserved. Installed on staging. |
| Booking guard: enquiries are refused unless the trip is Booking open (step 52) | Existing implementation preserved. Installed on staging. |
| Priority trips protected (steps 52, 53 V-13, 54) | Existing implementation preserved. Step 54 needs owner approval. |
| Coming-soon set: Bandaje, Kurinjal, Gangadikal, Kumara Parvatha, Manali, plus a Merthi Gudda record if missing (step 54) | Database migration prepared but not executed; owner approval required. |
| **Research approval workflow (step 58)** | Implemented locally; database migration prepared but not executed. |
| **Research data public-access fix (step 65)** | Implemented locally; database migration prepared but not executed. Recommended now. |
| Research review screen in admin | **Not built.** The frontend workstream owns it; contract in §5. |
| Frontend workstream's research import (step 55, the seed folder, `CatalogueImportView`) | Step 55 is installed on staging. The seed folder is **on hold** (§4). |

## 3. How step 58 works

The research tables are separate and staff-only: `research_sources`, `research_candidates`, `research_candidate_sources`, `research_price_observations` and `research_review_events`. Browser roles have no direct access; everything goes through four functions.

1. **Import** (`admin_research_import`; catalogue editor with authenticator step-up).
   - Accepts facts only: name, place, district, difficulty, duration, distance, altitude, season, short fact values, and an **https source URL** for every row.
   - Refuses rows with description, itinerary, FAQ, cancellation, refund, terms, inclusion, exclusion, review, photo, highlight, packing-list or safety-text fields, and any value longer than 200 characters.
   - Exact duplicates of existing trips are **skipped**. Likely duplicates are stored with a flag. Re-importing adds nothing.
   - Market prices are stored as **research observations** ("Market reference only — not an Anthariksha price").
2. **Review** (`admin_research_set_status`).
   - Research candidate → Data verification pending → Commercial verification pending → **Approved**. Rejected or Archived are possible at any point before promotion.
   - No stage can be skipped.
   - A flagged duplicate cannot be approved until staff confirm it is a different product.
   - Every change is written to append-only history and the audit log.
3. **Promote** (`admin_research_promote`). Only Approved candidates can be promoted.
   - Staff write an original description and confirm it is not copied.
   - The result is a **Draft** trip: not open, not bookable, no price.
   - From there the normal lifecycle applies: Published, then Booking open, which step 52 refuses without a price.
4. **List** (`admin_research_list`) returns candidates with their sources and market reference prices for the review screen.

Verification step 59 runs 12 checks. R-07 fails if any research-imported trip row, from any script, is open, bookable or published.

## 4. Hold on the research seed (`ANTHARIKSHA_STAGING_SQL/p2_research_seed/`)

These are the findings for the frontend workstream's generated files, which were left unedited:

| Finding | Why it matters |
|---|---|
| 204 research trips are written straight into `public.treks` as drafts | Research mixed into inventory; the rule in §1 requires separation. |
| Cancellation text copied verbatim from the source website | Competitor wording must not be stored or published. |
| Day-wise itineraries and FAQs imported | Same: copied content. |
| Variants of existing trips (Kudremukh, Netravati, Gokarna and others) | Duplicates. |
| 112 accommodation rows imported, active, publicly readable | Fixed by step 65 (policy only). |

**Recommendation.** Do not run any further seed file. If the frontend workstream wants the research in the system, export facts and source URLs only and send them through `admin_research_import`.

**Owner decision (OI-C1):** whether to remove the research rows already on staging (accommodations and any research drafts). No removal has been prepared; deleting data needs explicit approval.

## 5. Contract for the admin research screen (frontend workstream)

All calls are `supabase.rpc(...)` from a signed-in staff session. Changes need the existing step-up dialog.

| Call | Arguments | Returns |
|---|---|---|
| `admin_research_list` | `p_status` (optional), `p_search`, `p_limit` (≤ 500), `p_offset` | Array of candidates with `sources[]`, `market_reference_prices[]`, duplicate flags and review status |
| `admin_research_import` | `p_rows` (array, ≤ 1,000), `p_batch` | `{inserted, already_present, duplicates_of_catalogue_skipped, possible_duplicates_flagged, rejected, errors[]}` |
| `admin_research_set_status` | `p_candidate_id`, `p_status`, `p_note`, `p_clear_duplicate` | `{ok, from, to}`. Errors: `22023` invalid move or unconfirmed duplicate; `42501` no permission or no step-up. |
| `admin_research_promote` | `p_candidate_id`, `p_trek_id`, `p_display_name`, `p_short_description` (40–600 characters, original), `p_original_content_confirmed` | `{ok, trek_id, lifecycle: 'draft'}`. Errors: `23505` the id or name duplicates an existing trip. |

Show market prices clearly as "market reference — not our price".
