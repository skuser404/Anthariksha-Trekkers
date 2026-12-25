# 172 — Phase 9 Cross-Device Acceptance Report

**Date:** 2026-12-25 (IST)  
**Verified Against:** Local `dist/` built from Phase 9 working tree (`build` + `build:staging`)  
**Permanent Suite:** `scripts/e2e/responsive_acceptance.mjs`

---

## 1. Breakpoints & Orientations Verified (19 Viewports + Landscape + DPR 2 + Zoom)

### Full 19-Viewport Matrix (Homepage `/` & `/experiences/kudremukh`)
- **Mobile:** `320×720`, `360×800`, `375×812`, `390×844`, `414×896`, `430×932` — **ALL PASS**
- **Tablet:** `600×960`, `768×1024`, `820×1180`, `1024×768` — **ALL PASS**
- **Laptop:** `1280×720`, `1280×800`, `1366×768`, `1440×900`, `1536×864` — **ALL PASS**
- **Desktop:** `1600×900`, `1920×1080`, `2560×1440` — **ALL PASS**
- **Ultrawide:** `3440×1440` — **ALL PASS**
- **Landscape Phone:** `812×375` (`/experiences/kudremukh`) — **PASS**
- **High-DPR Mobile:** `390×844 @ deviceScaleFactor=2` (`/`) — **PASS**
- **Browser Zoom Simulation (`1440×900` scaled):** `80%`, `90%`, `100%`, `110%`, `125%` — **ALL PASS**

### Key Real-Header Telemetry (After Fixes, Zero DOM Injection)

| Route | Viewport | `--ann-h` | `--anth-header-h` | Top Clearance | Overflow | CLS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `/` | `320×720` | `124px` | `75px` | `+156px` | `0px` | `0.0000` |
| `/` | `375×812` | `84px` | `75px` | `+131px` | `0px` | `0.0000` |
| `/` | `768×1024` | `64px` | `111px` | `+117px` | `0px` | `0.0000` |
| `/` | `1366×768` | `48px` | `111px` | `+127px` | `0px` | `0.0000` |
| `/` | `1920×1080` | `48px` | `111px` | `+171px` | `0px` | `0.0000` |
| `/` | `3440×1440` | `48px` | `111px` | `+168px` | `0px` | `0.0000` |
| `/experiences/kudremukh` | `320×720` | `124px` | `75px` | `+28px` | `0px` | `0.0000` |
| `/experiences/kudremukh` | `375×812` | `84px` | `75px` | `+28px` | `0px` | `0.0000` |
| `/experiences/kudremukh` | `768×1024` | `64px` | `111px` | `+40px` | `0px` | `0.0000` |
| `/experiences/kudremukh` | `1366×768` | `48px` | `111px` | `+40px` | `0px` | `0.0000` |
| `/experiences/kudremukh` | `1920×1080` | `48px` | `111px` | `+40px` | `0px` | `0.0000` |
| `/experiences/kudremukh` | `3440×1440` | `48px` | `111px` | `+40px` | `0px` | `0.0000` |

## 2. 27 Routes Tested Across `375×812`, `768×1024`, `1366×768`, `1920×1080`
`/`, `/experiences`, `/experiences/kudremukh`, `/experiences/gokarna`, `/experiences/skandagiri`, `/destinations`, `/search`, `/explore`, `/offers`, `/new-year-gokarna-2027`, `/review`, `/login`, `/register`, `/about`, `/contact`, `/faq`, `/gallery`, `/pricing`, `/packages`, `/homestays`, `/wishlist`, `/privacy-policy`, `/terms-and-conditions`, `/cancellation-refund-policy`, `/tamil-nadu`, `/control-room`, `/trek-lead`.

## 3. Visual Screenshot Inspection
- **Before (`scratch/phase9_before/`):** Inspected `home-375x812.png`, `home-768x1024.png`, `home-1366x768.png`, `home-1920x1080.png`, `home-3440x1440.png` — confirmed crisp ultrawide framing (`max-w-container` centered over full-bleed hero image) and clean festive scaling.
- **After (`scratch/phase9_after/`):** Inspected `experiences-kudremukh-375x812.png`, `experiences-kudremukh-1366x768.png`, `experiences-kudremukh-3440x1440.png`, `review-375x812.png`, `control-room-375x812.png` — confirmed zero header clipping, balanced ultrawide pricing sidebar + narrative card proportions, clean mobile `/review` typography/spacing, and centered `/control-room` offline fallback.
- *(Note: Screenshots are saved to local conversation scratch, not committed into Git, keeping repository history lean; re-generate anytime with `node scripts/e2e/responsive_acceptance.mjs --out-dir=./tmp/responsive`.)*

## 4. Honest Limitations
- **Physical devices:** Tested in headless Chromium; real iOS Safari / Android Chrome dynamic toolbars and virtual keyboards were not tested on hardware.
- **Authenticated Admin inner modules:** Offline mode displays the `Backend unreachable` guard on `/control-room`, so admin inner table rendering (`GroupUpdatesView.jsx`, `ActivityPanels.jsx`) was verified statically in source + build, not against live authenticated Staging data.
- **Remote Preview browser test:** Vercel Preview remains protected by Vercel Deployment Protection (not bypassed or disabled).
