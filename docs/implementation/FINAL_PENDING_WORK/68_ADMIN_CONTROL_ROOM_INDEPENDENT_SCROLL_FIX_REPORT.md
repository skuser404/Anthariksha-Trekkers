# 68 — Admin Control Room Independent Scroll Fix Report

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Route:** `/control-room`  
**Status:** **IMPLEMENTED, BUILT & VERIFIED IN REAL MICROSOFT EDGE (`1440×900`, `1366×768`, `390×844`)** *(no DB/SQL changes, no commits, pushes, merges, or deployments)*

---

## 1. Root Cause Analysis

Five layout defects in [Dashboard.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx#L232-L355) combined to make scrolling the sidebar move the entire document and central dashboard:

1. **Unbounded root wrapper (`line 237`):** Used `min-h-screen` instead of a viewport-locked `h-screen h-[100dvh] overflow-hidden`, allowing the document itself to grow vertically to match the tallest child.
2. **Header relied on document sticky (`line 241`):** `sticky top-0` scrolled with the document instead of staying pinned outside both scroll containers (`shrink-0`).
3. **Missing `min-h-0` on middle flex row (`line 298`):** `<div className="flex-1 flex relative">` lacked `min-h-0 overflow-hidden`, so Flexbox defaulted to `min-height: auto` and stretched the sidebar to the full height of `<main>`.
4. **Sidebar `<aside>` scrolled its own header/filter (`lines 300–347`):** `overflow-y-auto` sat on `<aside>` itself instead of only on `<nav>`, scrolling the module filter away; lacked `overscroll-contain` and a mobile backdrop.
5. **Main workspace `<main>` lacked independent scroll (`line 350`) and section switching scrolled `window` (`line 233`):** `<main>` had no `min-h-0 overflow-y-auto overscroll-contain`, and changing `section` called `window.scrollTo({ top: 0 })` instead of scrolling only the main workspace container.

---

## 2. Files Changed & Created

**Modified:**
- [Dashboard.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx) — Surgical scroll-container fix only. Zero changes to permissions, role checks, authentication, navigation destinations, cards, metrics, workflows, or visual styling.
  - Root shell (`data-testid="admin-shell"`): `h-screen h-[100dvh] bg-base text-cream flex flex-col overflow-hidden`.
  - Top header: `shrink-0 z-50` pinned outside both scroll areas.
  - Middle flex row: `flex-1 min-h-0 flex relative overflow-hidden`.
  - Sidebar (`data-testid="admin-sidebar"`): `flex-col min-h-0 h-full w-72 max-w-[85vw] shrink-0 overflow-hidden`. Pinned `Control Centre` heading + `Filter modules…` input in `shrink-0` header; independent `<nav data-testid="admin-sidebar-nav" data-lenis-prevent>` with `flex-1 min-h-0 overflow-y-auto overscroll-contain pb-8`. Mobile drawer renders cleanly below the header (`absolute inset-y-0 left-0 z-40 flex shadow-2xl`) with a clickable dimmed backdrop (`aria-label="Close admin navigation"`).
  - Main workspace (`<main ref={mainRef} data-testid="admin-main" data-lenis-prevent>`): `flex-1 min-h-0 min-w-0 h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-14`.
  - Section change effect: `mainRef.current?.scrollTo({ top: 0 })` (never scrolls `window` or the sidebar).

**Created:**
- [test_admin_control_room_scroll.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_admin_control_room_scroll.mjs) (permanent regression test, `7/7` passing).
- This report (`68_ADMIN_CONTROL_ROOM_INDEPENDENT_SCROLL_FIX_REPORT.md`).

---

## 3. Automated & Real-Browser Test Results

| Check | Scope | Result |
| --- | --- | --- |
| `node scripts/test_admin_control_room_scroll.mjs` | 7 structural & scroll-isolation invariants | **PASS (`7/7`)** |
| `node scripts/test_e2e_platform.mjs` | Platform E2E & NAV_GROUPS invariants | **PASS (`7/7`)** |
| `npm.cmd run build:staging` | Fresh Tailwind CSS compilation (`index-D3bqFLzE.css`, confirms `h-[100dvh]`, `min-h-0`, `overscroll-contain`) | **PASS** (`2165` modules, `20.16s`) |
| `git diff --check` | Whitespace / conflict markers | **PASS** (exit `0`) |

### Real Microsoft Edge CDP Interactive Scroll Verification
Tested the **actual `src/admin/Dashboard.jsx` + exact compiled `dist/assets/index-D3bqFLzE.css`** in headless Microsoft Edge (using an isolated offline scratch harness with in-memory stubbed leaf views — zero auth bypass on Supabase, zero DB calls):

| Viewport | Scenario | Evidence | Result |
| --- | --- | --- | :---: |
| **`1440 × 900`** | Scroll sidebar to bottom → main & window stay at `0`, `Control Centre` filter pinned | `navScrolled: 1192`, `mainScrollTop: 0`, `windowScrollY: 0`, `filterTop` unchanged | **PASS** |
| **`1440 × 900`** | Scroll main down → sidebar & window unchanged | `mainScrolled: 650`, `navTop` unchanged (`1192`), `windowScrollY: 0` | **PASS** |
| **`1440 × 900`** | Click lower item (`Backup & Recovery`) + scroll tall module to bottom button | `mainReset: 0`, `navTop` unchanged, `longScrolled: 1213`, bottom button visible | **PASS** |
| **`1440 × 900`** | Reload → both scroll areas reset cleanly | `navTop: 0`, `mainTop: 0`, `docH === innerH` (`900`) | **PASS** |
| **`1366 × 768`** | All 5 scenarios above | `navScrolled: 1324`, `mainScrolled: 650`, clicked `Backup & Recovery`, `longScrolled: 1345`, reload clean | **PASS** |
| **`390 × 844`** | Closed sidebar hidden, zero horizontal overflow; open drawer scrolls `<nav>` independently; backdrop closes drawer | `mobNavScrolled: 1261`, `mainTop: 0`, `windowY: 0`, `overflow: false` | **PASS** |
| **`1440 × 900`** | Real `http://localhost:5173/control-room` gate smoke check | `scrollW: 1440 === innerW: 1440` | **PASS** |

*Note:* Authenticated live Supabase sign-in inside `/control-room` was not automated because MFA/admin credentials are not stored in the workspace; the offline harness tested the exact `Dashboard.jsx` shell and compiled CSS bundle.

---

## 4. Screenshots
Saved under `C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/admin_scroll_evidence/`:
- [admin_scroll_1440.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/admin_scroll_evidence/admin_scroll_1440.png) — Dual independent scrollbars at `1440×900` (`Control Centre` + filter pinned; sidebar at `Backup & Recovery`; main independently scrolled).
- [admin_scroll_1366.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/admin_scroll_evidence/admin_scroll_1366.png) — Dual independent scrollbars at `1366×768`.
- [admin_scroll_390_closed.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/admin_scroll_evidence/admin_scroll_390_closed.png) — Mobile `390×844` main scroll, zero horizontal overflow.
- [admin_scroll_390_drawer.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/admin_scroll_evidence/admin_scroll_390_drawer.png) — Mobile `390×844` drawer open with independent scrolling `<nav>` over dimmed backdrop.
*(The missing `/images/logo.png` icon inside the scratch screenshots is solely because the offline test server served only `/app.css` and `/app.js`; the real app serves `/images/logo.png` normally.)*
