# 281 — Final Performance and Accessibility Report (Local Lab)

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Build Tested:** `vite v6.4.6` + `react-router-dom@7.18.8` + `esbuild@0.25.12` (`dist/`)
- **Important Disclosure:** All timings below are **local loopback headless Edge lab measurements**, **NOT** real-user CrUX / field data.

## 1. Bundle Output Summary (Vite 6.4.6 + RR 7.18.8)
| Asset | Raw | Gzip | Notes |
| --- | :---: | :---: | --- |
| `dist/index.html` | `4.21 kB` | `1.45 kB` | Pre-rendered shell |
| `dist/assets/index-*.css` | `194.36 kB` | `32.26 kB` | Tailwind 3.4 + glass tokens |
| `dist/assets/react-vendor-*.js` | `182.64 kB` | `60.22 kB` | `+6.58 kB` gz vs RR 6.30.6 + Vite 5.4.21 |
| `dist/assets/index-*.js` | `736.42 kB` | `219.33 kB` | App entry (`+0.15 kB` gz vs baseline) |
| `dist/assets/supabase-vendor-*.js` | `210.50 kB` | `54.55 kB` | Unchanged |
| `dist/assets/AdminRouter-*.js` | `144.67 kB` | `42.21 kB` | Lazy-loaded admin only |
| `dist/assets/motion-vendor-*.js` | `123.77 kB` | `41.34 kB` | Unchanged |
| `dist/assets/catalogue-data-*.js` | `73.93 kB` | `21.91 kB` | Unchanged |
| Mobile Kudremukh Hero (`EH-05`) | `65 KB` | — | Fixed previously (`332 KB → 65 KB`, `−80%`) |

## 2. Live Headless Edge Accessibility & Performance Matrix (`audit_281_a11y_perf.mjs`)

| Route | Viewport | `lang` | Overflow | `h1` / `main` | `missingAlt` | `unnamedBtns` | `unlabeledInputs` | `smallTaps` (<28px) | `CLS` | `FCP` | `LCP` | `TTFB` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/` | `390x844` | `en-IN` | `0 px` | `1` / `1` | `0` *(70 imgs)* | `0` | `0` | **2** | **`0`** | *0\** | *0\** | `435 ms` |
| `/` | `1440x900` | `en-IN` | `0 px` | `1` / `1` | `0` *(70 imgs)* | `0` | `0` | `0` | **`0`** | *0\** | *0\** | `17 ms` |
| `/experiences/kudremukh` | `390x844` | `en-IN` | `0 px` | `1` / `1` | `0` *(7 imgs)* | `0` | `0` | **2** | **`0`** | `848 ms` | `2,652 ms` | `25 ms` |
| `/experiences/kudremukh` | `1440x900` | `en-IN` | `0 px` | `1` / `1` | `0` *(7 imgs)* | `0` | `0` | `0` | **`0`** | `964 ms` | `1,896 ms` | `18 ms` |
| `/experiences/skandagiri` | `390x844` | `en-IN` | `0 px` | `1` / `1` | `0` *(4 imgs)* | `0` | `0` | **2** | **`0`** | `460 ms` | `2,388 ms` | `7 ms` |
| `/experiences/skandagiri` | `1440x900` | `en-IN` | `0 px` | `1` / `1` | `0` *(4 imgs)* | `0` | `0` | `0` | **`0`** | `700 ms` | `2,768 ms` | `38 ms` |
| `/new-year-gokarna-2027` | `390x844` | `en-IN` | `0 px` | `1` / `1` | `0` *(4 imgs)* | `0` | `0` | **2** | **`0`** | `788 ms` | `2,516 ms` | `13 ms` |
| `/new-year-gokarna-2027` | `1440x900` | `en-IN` | `0 px` | `1` / `1` | `0` *(4 imgs)* | `0` | `0` | `0` | **`0`** | `572 ms` | `1,928 ms` | `34 ms` |

*\*Headless CDP reported `0` paint entries on `/` under initial load timing — do not treat as `0 ms`! Measure real `/` LCP via Lighthouse on live Staging Preview.*

- **Accessibility Status:** Automated DOM checks passed cleanly (`lang="en-IN"`, `h1=1`, `main=1`, `0` missing `alt`, `0` unnamed buttons, `0` unlabeled inputs, `0 px` overflow, `prefers-reduced-motion` supported in CSS & `ChristmasHomepageAccent`). **Open P3:** `2` mobile elements `<28×28 px` at `390x844` — enlarge during post-Staging polish. Full screen-reader (NVDA/VoiceOver) & keyboard focus-trap manual testing remains required on live Staging.
