# Consolidated Owner Approval Register

| # | Decision / Action | Owner Status | Impact / Risk | Sequence | Blocks Staging? | Blocks Production? |
| --- | --- | :---: | --- | --- | :---: | :---: |
| 1 | Official contact `+91 91878 76375` | **APPROVED (applied locally; DB SQL `02` ready)** | Business consistency | Run `02_CONTACT_NUMBER_UPDATE.sql` on Staging | Run before live QA | **YES** |
| 2 | Skandagiri `COMING SOON` restriction | **APPROVED (hard-locked locally; DB SQL `04` ready)** | Prevents unbookable sales | Run `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` on Staging | Run before live QA | **YES** |
| 3 | `SEO-P1` + `SEO-P2` metadata patches | **Applied locally (review & verify build)** | Fixes 176 cut descriptions | Verified in this pass | No | No |
| 4 | Official `1 Jan 2027` Skandagiri/Kaiwara notice wording (`D-M28`) | Pending owner portal re-check | Verify live notice on `aranyavihaara.karnataka.gov.in` before posting | Before 28–30 Dec | No | Recommended |
| 5 | Read-only Staging SQL (`01`, `117`, `118`, `81`, `83`, `113AV`) | Pending manual run | Zero risk | First in SQL Editor | **YES** | **YES** |
| 6 | Optional Staging SQL `119`+`119V` (Festivals DB) | Pending decision | Isolated table | After #5 | Optional | Optional |
| 7 | Optional Staging SQL `120`+`120V` (State Itineraries Approval) | Pending decision | `'tentative'` default | After #5 | Optional | Optional |
| 8 | Content safety copy (`D-M7` 4 swim lines + Kodachadri phrase, `D-M21` KP overnight, `D-M27` Netravati grade, `D-M8` Manali price, `D-M16` Gokarna redirect) | Pending owner + trek team | Safety / accuracy | Separate content PR | No | **YES** |
| 9 | Grievance email (`complianceConfig.js:39`) | Pending owner confirmation | Compliance accuracy | Update before Prod | No | **YES** |
| 10 | Staging Auth Redirect URLs + `EH-18` Vercel `http://www` redirect | Pending external dashboard config | Live OAuth / 1-hop redirect | Before live OAuth QA | **YES (OAuth)** | **YES** |
| 11 | Dedicated major-upgrade PR: `react-router` v7 (`SEC-DEP-01` High prod) & `vite` v8 (`SEC-DEP-02` Critical dev) | Pending approval | Breaking-change risk | Separate branch post-Staging | No (dev-only + ReDoS SPA) | **YES (100% security)** |
| 12 | Execute `GITHUB_COMMANDS.md` (commit & push `release/anthariksha-dec-2026`) + Preview deploy | Pending owner execution | Triggers Staging build | After inspecting diff | **YES** | **YES** |
| 13 | Production SQL & deploy approval (`nyeuhreixmpajemmhhwb`) | **NOT APPROVED** | Live customers | Strictly AFTER live Staging QA | N/A | **YES** |
