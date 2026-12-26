# 44 — Staging End-to-End QA Report

**Date:** 2026-12-23 · **Status Basis:** Exact separation of **executed local/browser measurements** vs **blocked live Staging authenticated flows** (pending §3 Owner Approval Gate & Preview deploy).

## 1. Executed Real-Browser Performance & Multi-Device Measurements (`perf_and_device_qa.mjs`)
Real Google Chrome (`headless: true`) against `dist/` (`vite build --mode staging`, `SITEMAP_OFFLINE=1`). **`prodHits = 0`** · **`pageErrors = 0`** · **Zero horizontal overflow on all 12 viewport × route checks.**

| Viewport | Route | `loadMs` | `fcpMs` | `lcpMs` | `cls` | Overflow? |
|---|---|---:|---:|---:|---:|:---:|
| Desktop (`1440×900`) | `/` | `1605` | `488` | `1812` | `0.0006` | `false` (`1440/1440`) |
| Desktop (`1440×900`) | `/experiences` | `146` | `208` | `256` | `0` | `false` (`1440/1440`) |
| Desktop (`1440×900`) | `/experiences/kudremukh` | `115` | `120` | `584` | `0` | `false` (`1440/1440`) |
| Desktop (`1440×900`) | `/review` | `166` | `228` | `452` | `0` | `false` (`1440/1440`) |
| Tablet (`768×1024`) | `/` | `1473` | `540` | `1608` | `0.0001` | `false` (`768/768`) |
| Tablet (`768×1024`) | `/experiences` | `139` | `152` | `228` | `0` | `false` (`768/768`) |
| Tablet (`768×1024`) | `/experiences/kudremukh` | `136` | `144` | `420` | `0` | `false` (`768/768`) |
| Tablet (`768×1024`) | `/review` | `162` | `148` | `344` | `0` | `false` (`768/768`) |
| Mobile (`375×812`) | `/` | `2985` | `2108` | `0*` | `0.0002` | `false` (`375/375`) |
| Mobile (`375×812`) | `/experiences` | `143` | `144` | `236` | `0` | `false` (`375/375`) |
| Mobile (`375×812`) | `/experiences/kudremukh` | `164` | `148` | `556` | `0` | `false` (`375/375`) |
| Mobile (`375×812`) | `/review` | `126` | `124` | `188` | `0` | `false` (`375/375`) |

*\*Mobile `/` `lcpMs=0` indicates buffered LCP entry had not finalized before the 80ms observer timeout in offline headless mode; `INP` requires real user interaction on live Preview (`NOT TESTED`).*

**Key Bundle Sizes (`vite build --mode staging`):** `index` `835.93 kB` (`246.15 kB` gzip) · `AdminRouter` `109.58 kB` (`33.15 kB` gzip) · `TrekItineraryPage` `30.60 kB` (`8.22 kB` gzip) · `CloudAndBackupView` `16.44 kB` (`5.70 kB` gzip) · `TrekLeadPortal` `41.69 kB` (`10.34 kB` gzip).

## 2. Customer, Admin & Trek Lead E2E Status (Honest Separation)
| Flow Group | Local / Simulated | Live Staging Status | Blocker |
|---|:---:|:---:|---|
| 25/25 static trek itineraries, gallery lightbox, Back/Forward, mobile overflow | **PASS** (`10/10` Chrome E2E) | **NOT TESTED** | Awaiting Vercel Preview deploy |
| Registration, login, password reset, booking, coupon, email, WhatsApp consent | **PASS** (unit/mock/PGlite) | **BLOCKED** | Awaiting §3 SQL `104`–`109` + `admin-secure-ops` redeploy |
| Razorpay sandbox & webhook replay | **PASS** (mocked `24/24` + `7/7`) | **BLOCKED** | `payment-gateway` not deployed; Razorpay disabled (`OFF`) |
| Meta WhatsApp delivery & failure simulation | **PASS** (mocked `17/17`) | **BLOCKED** | `whatsapp-messaging` not deployed; WhatsApp disabled (`OFF`) |
| Admin 11-role RBAC, MFA, cert batch, refunds, Trek Lead uploads (`102A`) | **PASS** (local `55/55` + PGlite) | **BLOCKED** | Live `s102a_still_has_chr0=true`; `105`/`109` pending |
