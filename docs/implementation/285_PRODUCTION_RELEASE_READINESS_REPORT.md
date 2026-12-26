# 285 — Production Release Readiness Report

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Production Project:** `nyeuhreixmpajemmhhwb` (PG `17.11.0.003` — **shared database, strictly untouched**)
- **Live Site:** `https://antharikshatrekkers.com/` (remains on `origin/main` @ `0aabbc8`)
- **Production Approval Status:** **`NOT APPROVED — SEPARATE RELEASE GATE`**

## 1. Mandatory Pre-Production Checklist (All Must Pass Before Production Release)
- [ ] Live Staging (`uygidabjpzbcmmgwnrku`) acceptance suite (Report `258`) 100% passed (incl. OAuth, booking, reviews, Skandagiri RPC `22023`, `+91 91878 76375` emails, mobile).
- [ ] Vercel Node runtime confirmed **`20.x` or `22.x`** (`react-router-dom@7.18.8` requires `>=20.0.0`).
- [ ] Production backup/PITR verified in Supabase Dashboard **plus** separate verified logical backup of Anthariksha-owned tables (do NOT assume restorable until tested!).
- [ ] Explicit written owner approval for each script in [docs/production-execution-package/](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/production-execution-package/README_PRODUCTION_EXECUTION.md) (inverse 7-marker guard aborts if run on Staging!).
- [ ] Official notice checked live on `aranyavihaara.karnataka.gov.in` (Skandagiri & Kaiwara `01-01-2027`).
- [ ] `src/config/complianceConfig.js` `[PENDING BUSINESS CONFIRMATION]` fields completed (legal entity, address, support/privacy/grievance email, DPO name).
- [ ] Content/safety/pricing items resolved (`D-M7`, `D-M21`, `D-M27`, `D-M8`, Bandaje district/`ettina-bhuja` link `EH-19`; schedule `D-M16` 301 after 2 Jan 2027).
- [ ] External hosting config completed: Vercel `http://www` redirect (`EH-18`), free uptime monitor selected (Report `259`).
- [ ] Written owner Go-live sign-off + rollback window assigned (Vercel instant rollback + saved `01_PROD_READ_ONLY_PRECHECK.sql` snapshot).
