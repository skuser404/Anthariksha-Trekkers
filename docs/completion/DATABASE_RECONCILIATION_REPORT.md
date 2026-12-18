# Database reconciliation report

Date: 2026-12-15. Builds on `docs/enterprise/89_CONSOLIDATED_RECONCILIATION_REPORT.md`.

All facts below come from read-only, anonymous checks of staging and production, or from the repository. Nothing was changed.

## 1. Environments

| Topic | Staging | Production | Status |
|---|---|---|---|
| Schema level | Steps up to 52, plus 55 (see `DATABASE_MIGRATION_STATUS.md`) | Steps up to 41; **no step 43** | Divergence. Owner action: production needs its own reviewed package. |
| Public trips | 31: 29 Booking open, 2 Coming soon | Older trip model (no lifecycle columns) | Existing implementation preserved |
| Priority trips (Gokarna, Gokarna NY 2027, Kudremukh, Netravati) | All Booking open | Live | Existing implementation preserved; protected by steps 52, 53 (V-13) and 54 |

## 2. Prices

| Trip | Staging | Production and repository | Decision |
|---|---|---|---|
| Kudremukh | ₹2,000 | ₹4,499 (seed, `pricingRules.js`, production) | The owner documented ₹4,499 as the commercial value. |
| Coorg | ₹7,997 | ₹6,999 | The owner documented ₹6,999. |
| Gokarna NY 2027 | ₹7,000; coupon ATNEWYEAR2027 gives ₹5,499 | Not on production yet | Must not change. Step 64 does not touch it. |

No file in the repository produces ₹2,000 or ₹7,997. Both staging rows were last updated on 2026-11-27, the day step 43 ran.

**Prepared, not executed:** step 64 changes these two values only if staging still holds exactly ₹2,000 and ₹7,997, with a snapshot, price history, audit entry and an exact rollback (64R).

**Owner action:** first run the read-only query in the step 64 header (`audit_log` for those two ids). Approve step 64 only if it shows no authorised staging change.

## 3. Effects of step 55 on staging (frontend workstream)

Step 55 was found installed on staging during this brief.

| Finding | Effect | Status |
|---|---|---|
| `treks.verification_status` added with default `needs_verification`; **all 31 trips** carry it | Approved inventory and unapproved research now look the same. The public site does not read the column today, so customers see no change. | **Owner decision** (OI-D1): mark the 31 existing trips verified. A one-line staff update, run after approval: `update public.treks set verification_status = 'verified' where coalesce(source_kind,'') <> 'research_import' and research_package_id is null;`. Not prepared as a migration because the column belongs to the frontend workstream's design. |
| `accommodations`: 112 active rows, all `needs_verification`, all sourced from one third-party tour-operator website, some with long copied text | **Readable by any visitor through the public API** (policy `using (is_active)`). The site does not display them. | **Prepared:** step 65 shows visitors only verified or approved rows and changes no data. Recommended for staging now. |
| `catalogue_regions`: 40 active rows, public | Geographic names and descriptions | Kept public; review the descriptions for copied text. |
| Research trip drafts | None publicly visible. Whether drafts exist cannot be seen anonymously. | **Owner/staff check:** `select count(*) from public.treks where source_kind = 'research_import' or research_package_id is not null;` |

## 4. Duplicates and names

| Item | Result |
|---|---|
| Research seed vs catalogue | The seed contains variants of existing trips (Kudremukh, Netravati, Gokarna, Bandaje, Kurinjal, Gangadikal, Kumara Parvatha, Coorg). Step 58's import skips exact matches and flags possible ones. Step 54 ignores research drafts, so it cannot pick one by mistake. |
| Name pairs | Gangadikal ≠ Gadaikallu (Jamalabad Fort, Belthangady); Kirenjal = Kurinjal; Merthigutta = Merthi Gudda (Kalasa). |
| Districts | Kumara Parvatha = Dakshina Kannada (owner decision). Marketing regions are kept separate from districts. |
| Belum Caves | No new record (owner decision). It stays on the Andhra Pradesh state guide as Coming soon. |
| Merthi Gudda | Created by step 54 only if no record exists under any spelling. |

## 5. What this workstream will not do without approval

- Change any price.
- Run step 54, 64 or 65.
- Mark trips verified.
- Remove the research rows already on staging.

Each of these needs the owner's written go-ahead. The tracker lists them as owner actions.
