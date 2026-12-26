# 272 — Vite & esbuild Security Upgrade Report (Isolated Experiment)

- **Date / Time (IST):** 2026-12-26 11:36 IST
- **Scope:** Isolated compatibility and security evaluation of upgrading `vite` `5.4.21` → `6.4.6` (resolving transitive `esbuild@0.21.5` → `0.25.12`) alongside `react-router-dom@7.18.8`. **Original repository untouched.**
- **Isolated Directory:** `C:\Users\sk903\.gemini\antigravity\brain\a4471444-18a7-4347-ae33-2756932c5a03\scratch\phase3-isolated`
- **Runtime:** `Node v26.15.0` · `npm 11.21.3` · `@vitejs/plugin-react@4.7.0` (kept unchanged)

---

## 1. Advisory Verification (`vite` 5.x EOL & `esbuild <= 0.24.2`)

Verified `vite@5.4.21` is the **final release on the Vite 5.x line** (`[5.4.18 .. 5.4.21]`; **zero 5.x patches exist**).

| Advisory ID | CVE | Package | Vulnerable Range | First Patched (6.x) | Severity | Exposure in This Architecture |
| --- | --- | --- | --- | :---: | :---: | --- |
| `GHSA-p4f5-76q4-ffq7` | `CVE-2026-140097` | `vite` | `>=4.0.0 <6.4.6` | **`6.4.6`** *(7.3.8 / 8.x)* | **CRITICAL** | Dev-server RCE / arbitrary file read when exposed on network (`--host`). Not in Vercel `dist/`; mitigated locally by `host: '127.0.0.1'`. |
| `GHSA-587h-7wmj-h5pm` | `CVE-2026-112942` | `vite` (`launch-editor`) | `<=6.4.3` | **`6.4.4`** | **HIGH** | Windows `fs.existsSync()` bypass via `..:line:column`. Relevant on Windows dev machines. |
| `GHSA-v6wh-96g9-6wx3` | — | `vite` (`launch-editor`) | `<=6.4.2` (`le <=2.14.1`) | **`6.4.3`** (`le 2.14.2`) | MODERATE | Windows NTLMv2 UNC hash disclosure. |
| `GHSA-698v-4r3x-3vcv` | — | `vite` (`launch-editor`) | `<=6.4.3` | **`6.4.4`** | MODERATE | Windows `escapeCmdArgs()` omits `%` escaping. |
| `GHSA-r825-w8mm-5pxw` | — | `vite` (`launch-editor`) | `<=6.4.3` | **`6.4.4`** | MODERATE | Editor CLI flag misinterpretation. |
| `GHSA-fx2h-pf6j-xcff` | — | `vite` | `<=6.4.2` | **`6.4.3`** | MODERATE | Windows `server.fs.deny` bypass via alternate paths. |
| `GHSA-4w7w-66w2-5vf9` | — | `vite` | `<=6.4.1` | **`6.4.2`** | MODERATE | Path traversal in optimized deps `.map` handling. |
| `GHSA-rq7h-c2jc-7f22` | — | `vite` | `<=6.4.3` | **`6.4.4`** | MODERATE | Non-Windows `server.fs.allow` bypass. |
| `GHSA-9jrq-w75r-8gcw` | — | `vite` | `<=6.4.3` | **`6.4.4`** | LOW | Cross-origin script execution via custom middleware. |
| `GHSA-67mh-4wv8-2f99` | — | `esbuild` | `<=0.24.2` | **`0.25.0`** | MODERATE | Dev server returns `Access-Control-Allow-Origin: *`. Automatically fixed by `vite@6.4.6` (`esbuild: ^0.25.0`). |

---

## 2. Why `vite@6.4.6` (Smallest Safe Upgrade) Instead of `vite@8.4.6`
- `npm audit fix --force` recommends `vite@8.4.6` (Rolldown bundler + forces `@vitejs/plugin-react@6.4.0` — major toolchain rewrite).
- **`vite@6.4.6`** is the **smallest patched release**, keeps `@vitejs/plugin-react@4.7.0` (`peerDependencies: vite ^4.2 || ^5 || ^6 || ^7`), keeps `engines.node: ^18 || ^20 || >=22`, keeps Rollup `manualChunks`, requires **`0` config edits**, and pulls **`esbuild@0.25.12`** — achieving **`0` vulnerabilities in BOTH `npm audit` and `npm audit --omit=dev`**.

---

## 3. Commands Executed & Actual Results

```powershell
npm.cmd install -D vite@6.4.6 --no-audit --no-fund
npm.cmd ls vite esbuild @vitejs/plugin-react react-router react-router-dom --depth=2
npm.cmd audit --omit=dev --json   # → {"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}
npm.cmd audit --json              # → {"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}
npm.cmd run build:staging         # mock phase3mockref → PASS (22.86s, restaging 19.01s)
npm.cmd run build:production      # mock phase3prodmock → PASS (17.88s)
npm.cmd run quality:gate          # → 68/72 PASS (4 isolated-copy .git/.temp omissions only)
```

### Installed Tree Confirmed
```text
+-- @vitejs/plugin-react@4.7.0
| `-- vite@6.4.6 deduped
+-- react-router-dom@7.18.8
| `-- react-router@7.18.8
`-- vite@6.4.6
  `-- esbuild@0.25.12
```

### Compatibility Verification
| Check | Evidence | Result |
| --- | --- | :---: |
| `vite.config.js` (`envGuard`, `devOriginPlugin`, `devPortGuard`, `sitemapPlugin`, `manualChunks`) | All 3 Vite 6 builds exited `0` with identical chunks and `0` new warnings | **PASS** |
| React plugin (`@vitejs/plugin-react@4.7.0`), Tailwind CSS 3.4, PostCSS 8, Framer Motion 11 | `index.css` `194.41 → 194.36 kB` (`32.27 → 32.26 kB` gz); `motion-vendor` `123.68 → 123.77 kB` | **PASS** |
| Prerendering & sitemap (`217` pages / `217` URLs) | `[prerender] 217 static SEO pages` & `[sitemap] 217 URLs` on Staging & Production builds (prod mock fell back safely to static catalogue with no secret leak) | **PASS** |
| Environment variable isolation (`envGuard.mjs`) | Mock `phase3mockref` & `phase3prodmock` isolated; zero live refs/keys touched | **PASS** |
| Dev-server security probe (`vite --mode staging`) | Bound strictly to `127.0.0.1:5173`; `/experiences/skandagiri` → `HTTP 200` (`len=3777`); `/.env` → SPA fallback `HTTP 200` (`len=3777`, no `.env` file present); **`/@fs/C:/Windows/win.ini` → `HTTP 403 Forbidden`**; process cleanly terminated | **PASS** |

---

## 4. Warnings, Limitations & Risks
- Pre-existing non-blocking warnings unchanged: `@studio-freight/lenis@1.0.42` deprecation warning; `CustomerAuthModal.jsx` & `BookingModal.jsx` mixed static/dynamic import reporter notices; npm `allowScripts` notice for `esbuild@0.25.12` postinstall.
- First cold-start `http://localhost:5173/` probe request timed out at 5s while Vite 6 finished cold startup; subsequent routes responded immediately (normal dev warm-up).
- **Zero** live hosted services contacted.

## 5. Recommendation
**`UPGRADE REQUIRED BEFORE PRODUCTION`** — apply `vite@6.4.6` (devDependency) together with `react-router-dom@7.18.8` in a dedicated post-Staging security PR, bringing full `npm audit` to **`0` vulnerabilities** with zero code edits.
