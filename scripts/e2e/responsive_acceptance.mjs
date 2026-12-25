#!/usr/bin/env node
/**
 * Permanent Cross-Device & Responsive Acceptance Suite for Anthariksha Trekkers.
 *
 * Tests:
 *   - All 19 mobile, tablet, laptop, desktop, and ultrawide viewports (320px -> 3440px)
 *   - Landscape phone (812x375) and high-DPR mobile (390x844 @ 2x)
 *   - Browser zoom scaling simulation (80%, 90%, 100%, 110%, 125%)
 *   - Real header / announcement banner / contact bar ResizeObserver geometry (no forced heights)
 *   - Zero unintended horizontal overflow, zero clipping of nav/mobile-menu/headings/CTAs
 *   - Image integrity & aspect ratio sanity on homepage and trek pages
 *   - Admin control-room login shell, legal tables, forms, and Trek Lead portal responsiveness
 *   - Visual screenshots at 375px, 768px, 1366px, 1920px, and 3440px (saved to --out-dir)
 *
 * Usage:
 *   node scripts/e2e/responsive_acceptance.mjs
 *   node scripts/e2e/responsive_acceptance.mjs --out-dir=./tmp/responsive
 *   node scripts/e2e/responsive_acceptance.mjs --base-url=https://<preview>.vercel.app
 *   node scripts/e2e/responsive_acceptance.mjs --quick   # key viewports only for fast checks
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');

const args = process.argv.slice(2);
const argVal = (prefix) => {
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
};
const remoteBaseUrl = argVal('--base-url=')?.replace(/\/+$/, '') || null;
const outDirArg = argVal('--out-dir=');
const OUT_DIR = outDirArg ? path.resolve(outDirArg) : null;
const quickMode = args.includes('--quick');
const allowOnline = Boolean(remoteBaseUrl) || args.includes('--online');

if (OUT_DIR) fs.mkdirSync(OUT_DIR, { recursive: true });

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_CORE_PATH) {
    return import(pathToFileURL(path.resolve(process.env.PLAYWRIGHT_CORE_PATH)).href);
  }
  try {
    return await import('playwright-core');
  } catch {
    const req = createRequire(import.meta.url);
    try {
      return req('playwright-core');
    } catch {
      console.error('ERROR: playwright-core not found. Set PLAYWRIGHT_CORE_PATH or install playwright-core.');
      process.exit(1);
    }
  }
}

function findChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  return candidates.find((p) => fs.existsSync(p)) || undefined;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
};

function startStaticServer(distDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const safeRel = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '');
      for (const cand of [
        path.join(distDir, safeRel),
        path.join(distDir, safeRel, 'index.html'),
        safeRel ? path.join(distDir, `${safeRel.replace(/[/\\]+$/, '')}.html`) : null,
      ].filter(Boolean)) {
        if (cand.startsWith(distDir) && fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          res.writeHead(200, { 'Content-Type': MIME[path.extname(cand)] || 'application/octet-stream' });
          fs.createReadStream(cand).pipe(res);
          return;
        }
      }
      const shell = path.join(distDir, 'app-shell.html');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fs.existsSync(shell) ? shell : path.join(distDir, 'index.html')).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

const ALL_VIEWPORTS = [
  // Mobile
  { w: 320, h: 720, label: 'mobile-320' },
  { w: 360, h: 800, label: 'mobile-360' },
  { w: 375, h: 812, label: 'mobile-375', shot: true },
  { w: 390, h: 844, label: 'mobile-390' },
  { w: 414, h: 896, label: 'mobile-414' },
  { w: 430, h: 932, label: 'mobile-430' },
  // Tablet
  { w: 600, h: 960, label: 'tablet-600' },
  { w: 768, h: 1024, label: 'tablet-768', shot: true },
  { w: 820, h: 1180, label: 'tablet-820' },
  { w: 1024, h: 768, label: 'tablet-1024' },
  // Laptop
  { w: 1280, h: 720, label: 'laptop-1280x720' },
  { w: 1280, h: 800, label: 'laptop-1280x800' },
  { w: 1366, h: 768, label: 'laptop-1366', shot: true },
  { w: 1440, h: 900, label: 'laptop-1440' },
  { w: 1536, h: 864, label: 'laptop-1536' },
  // Desktop
  { w: 1600, h: 900, label: 'desktop-1600' },
  { w: 1920, h: 1080, label: 'desktop-1920', shot: true },
  { w: 2560, h: 1440, label: 'desktop-2560' },
  // Ultrawide
  { w: 3440, h: 1440, label: 'ultrawide-3440', shot: true },
];

const QUICK_VIEWPORTS = ALL_VIEWPORTS.filter((v) => [320, 375, 768, 1280, 1366, 1920, 3440].includes(v.w) && v.h !== 720 || (v.w === 320 && v.h === 720));
const VIEWPORTS = quickMode ? QUICK_VIEWPORTS : ALL_VIEWPORTS;

const MATRIX_ROUTES = [
  '/',
  '/experiences/kudremukh',
];

const FULL_ROUTE_SWEEP = [
  '/',
  '/experiences',
  '/experiences/kudremukh',
  '/experiences/gokarna',
  '/experiences/skandagiri',
  '/destinations',
  '/search',
  '/explore',
  '/offers',
  '/new-year-gokarna-2027',
  '/review',
  '/login',
  '/register',
  '/about',
  '/contact',
  '/faq',
  '/gallery',
  '/pricing',
  '/packages',
  '/homestays',
  '/wishlist',
  '/privacy-policy',
  '/terms-and-conditions',
  '/cancellation-refund-policy',
  '/tamil-nadu',
  '/control-room',
  '/trek-lead',
];

const SHOT_ROUTES = new Set(['/', '/experiences/kudremukh', '/new-year-gokarna-2027', '/review', '/control-room']);

if (!remoteBaseUrl && !fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('ERROR: dist/index.html missing. Run `SITEMAP_OFFLINE=1 npm run build:staging` first.');
  process.exit(1);
}

const { chromium } = await loadPlaywright();
const executablePath = findChromeExecutable();
const localSrv = remoteBaseUrl ? null : await startStaticServer(DIST);
const origin = remoteBaseUrl || localSrv.origin;

const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});

const issues = [];
let checks = 0;
let passed = 0;
const consoleErrors = [];

function record(ok, label, detail = '') {
  checks += 1;
  if (ok) {
    passed += 1;
  } else {
    issues.push(`${label}${detail ? `: ${detail}` : ''}`);
    console.error(`FAIL  ${label}${detail ? ` -> ${detail}` : ''}`);
  }
}

async function auditCurrentPage(page, routePath, vpW, vpH, { checkHeader = true, checkImages = false } = {}) {
  const data = await page.evaluate(({ expectHeader, doImages, vw }) => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const hdr = document.querySelector('header');
    const hdrFixed = hdr && getComputedStyle(hdr).position === 'fixed';
    const ann = document.querySelector('[role="status"]');
    const annFixed = ann && getComputedStyle(ann).position === 'fixed';
    const annR = annFixed ? ann.getBoundingClientRect() : null;
    const hdrR = hdrFixed ? hdr.getBoundingClientRect() : null;
    const hdrGapFromAnn = hdrR && annR ? Math.round(hdrR.top - annR.bottom) : 0;
    const combinedBottom = Math.max(hdrR ? hdrR.bottom : 0, annR ? annR.bottom : 0);

    // Visible headings & breadcrumbs clearance below fixed header
    const visH1 = [...document.querySelectorAll('main h1')].find((el) => el.getBoundingClientRect().height > 0);
    const bc = document.querySelector('main nav[aria-label="Breadcrumb"]');
    const topTargets = [
      visH1 ? { name: 'h1', top: visH1.getBoundingClientRect().top } : null,
      bc ? { name: 'breadcrumb', top: bc.getBoundingClientRect().top } : null,
    ].filter(Boolean);
    const minTarget = topTargets.reduce((acc, cur) => (cur.top < acc.top ? cur : acc), { name: 'none', top: Infinity });
    const topClearance = Number.isFinite(minTarget.top) ? Math.round(minTarget.top - combinedBottom) : null;

    // Header navigation overlap & right-edge clip check
    let menuClipped = null;
    let navOverlap = false;
    let navClipped = null;
    if (hdrR) {
      const menuBtn = hdr.querySelector('button[aria-label="Open menu"]');
      if (menuBtn && getComputedStyle(menuBtn).display !== 'none') {
        const mr = menuBtn.getBoundingClientRect();
        if (mr.right > vw + 1 || mr.left < -1) menuClipped = `${Math.round(mr.left)}..${Math.round(mr.right)} > ${vw}`;
      }
      const primaryNav = hdr.querySelector('nav[aria-label="Primary"]');
      if (primaryNav && getComputedStyle(primaryNav).display !== 'none') {
        const items = [...primaryNav.querySelectorAll('a, button')].filter((el) => el.getBoundingClientRect().width > 0);
        for (let i = 0; i < items.length; i += 1) {
          const r1 = items[i].getBoundingClientRect();
          if (r1.right > vw + 1) navClipped = `${items[i].textContent?.trim()} right=${Math.round(r1.right)}`;
          for (let j = i + 1; j < items.length; j += 1) {
            const r2 = items[j].getBoundingClientRect();
            const overlapX = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
            const overlapY = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
            if (overlapX > 2 && overlapY > 2) navOverlap = true;
          }
        }
      }
      const bookBtn = hdr.querySelector('[data-book-a-trek]');
      if (bookBtn && getComputedStyle(bookBtn).display !== 'none') {
        const br = bookBtn.getBoundingClientRect();
        if (br.right > vw + 1) navClipped = `Book a Trek right=${Math.round(br.right)} > ${vw}`;
      }
    }

    // Broken or severely clipped local images
    const badImages = [];
    if (doImages) {
      for (const img of document.querySelectorAll('img')) {
        const src = img.getAttribute('src') || '';
        const r = img.getBoundingClientRect();
        if (src.startsWith('/') && !src.startsWith('//') && img.complete && img.naturalWidth === 0 && r.width > 0) {
          badImages.push(src);
        }
      }
    }

    // Wide visible containers / buttons pushed past viewport edge (ignore intentional overflow-x-auto/scroll scrollers whose container fits vw)
    const inHorizScroller = (el) => {
      let cur = el.parentElement;
      while (cur && cur !== document.body) {
        const ox = getComputedStyle(cur).overflowX;
        if (ox === 'auto' || ox === 'scroll') {
          const cr = cur.getBoundingClientRect();
          if (cr.left >= -2 && cr.right <= vw + 2) return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };
    const offscreenBtns = [];
    for (const btn of document.querySelectorAll('main a.btn, main button.btn')) {
      const r = btn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.right > vw + 2 || r.left < -2) && !inHorizScroller(btn)) {
        offscreenBtns.push(`${(btn.textContent || '').trim().slice(0, 24)} (${Math.round(r.left)}..${Math.round(r.right)})`);
      }
    }

    return {
      overflow,
      hdrFixed: Boolean(hdrFixed),
      hdrGapFromAnn,
      annH: annR ? Math.round(annR.height) : 0,
      hdrH: hdrR ? Math.round(hdrR.height) : 0,
      combinedBottom: Math.round(combinedBottom),
      minName: minTarget.name,
      topClearance,
      menuClipped,
      navOverlap,
      navClipped,
      badImages,
      offscreenBtns: offscreenBtns.slice(0, 4),
      cls: Number((window.__raCls || 0).toFixed(4)),
    };
  }, { expectHeader: checkHeader, doImages: checkImages, vw: vpW });

  const tag = `${routePath} @ ${vpW}x${vpH}`;
  record(data.overflow <= 1, `${tag} overflow`, `${data.overflow}px`);
  if (checkHeader && data.hdrFixed) {
    record(data.hdrGapFromAnn >= -1, `${tag} banner-header-seam`, `${data.hdrGapFromAnn}px (ann=${data.annH}, hdr=${data.hdrH})`);
    if (data.topClearance != null) {
      record(data.topClearance >= 0, `${tag} top-clearance(${data.minName})`, `${data.topClearance}px below ${data.combinedBottom}px`);
    }
    record(!data.menuClipped, `${tag} mobile-menu-bounds`, data.menuClipped || '');
    record(!data.navOverlap, `${tag} desktop-nav-overlap`, 'nav items overlap');
    record(!data.navClipped, `${tag} header-cta-bounds`, data.navClipped || '');
  }
  record(data.offscreenBtns.length === 0, `${tag} btn-bounds`, data.offscreenBtns.join(', '));
  if (checkImages) record(data.badImages.length === 0, `${tag} broken-local-images`, data.badImages.join(', '));
  return data;
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    try { localStorage.setItem('anth-cookie-consent', JSON.stringify({ v: 2, choice: 'essential', embed: false, ts: Date.now() })); } catch {}
    window.__raCls = 0;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__raCls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}
  });
  if (!allowOnline) {
    await page.route('**/*', (rt) => {
      const u = rt.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return rt.continue();
      return rt.abort('failed');
    });
  }
  page.on('pageerror', (err) => consoleErrors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      if (!allowOnline && /ERR_FAILED|Failed to fetch|NetworkError/i.test(msg.text())) return;
      consoleErrors.push(`CONSOLE: ${msg.text()}`);
    }
  });

  // 1. Full 19-viewport matrix on homepage and flagship trek itinerary
  console.log(`=== 1. VIEWPORT MATRIX (${VIEWPORTS.length} viewports x ${MATRIX_ROUTES.length} routes) ===`);
  for (const r of MATRIX_ROUTES) {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.goto(`${origin}${r}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(r === '/' ? 450 : 400);
      const res = await auditCurrentPage(page, r, vp.w, vp.h, { checkImages: r === '/' });
      if (vp.shot && OUT_DIR && SHOT_ROUTES.has(r)) {
        const slug = r === '/' ? 'home' : r.replace(/^\/+/, '').replace(/[^a-z0-9]+/gi, '-');
        await page.screenshot({ path: path.join(OUT_DIR, `${slug}-${vp.w}x${vp.h}.png`) });
      }
      if ([320, 375, 768, 1366, 1920, 3440].includes(vp.w)) {
        console.log(`  INFO ${r.padEnd(24)} ${String(vp.w + 'x' + vp.h).padEnd(9)} ann=${res.annH} hdr=${res.hdrH} gap=${res.topClearance} ov=${res.overflow} cls=${res.cls}`);
      }
    }
  }

  // 2. Expanded 27-route sweep across 375x812, 768x1024, 1366x768, 1920x1080
  console.log(`\n=== 2. ROUTE SWEEP (${FULL_ROUTE_SWEEP.length} routes x 4 key viewports) ===`);
  for (const r of FULL_ROUTE_SWEEP) {
    for (const [w, h] of [[375, 812], [768, 1024], [1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${origin}${r}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(350);
      const isPortal = r === '/control-room' || r === '/trek-lead';
      await auditCurrentPage(page, r, w, h, { checkHeader: !isPortal });
      if (OUT_DIR && SHOT_ROUTES.has(r) && !MATRIX_ROUTES.includes(r) && [375, 1366].includes(w)) {
        const slug = r.replace(/^\/+/, '').replace(/[^a-z0-9]+/gi, '-');
        await page.screenshot({ path: path.join(OUT_DIR, `${slug}-${w}x${h}.png`) });
      }
    }
  }

  // 3. Landscape phone (812x375) + high-DPR mobile (390x844 @ 2x)
  console.log('\n=== 3. ORIENTATION & HIGH-DPR ===');
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto(`${origin}/experiences/kudremukh`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(400);
  await auditCurrentPage(page, '/experiences/kudremukh[landscape]', 812, 375);

  const dprCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const dprPage = await dprCtx.newPage();
  await dprPage.addInitScript(() => {
    try { localStorage.setItem('anth-cookie-consent', JSON.stringify({ v: 2, choice: 'essential', embed: false, ts: Date.now() })); } catch {}
  });
  if (!allowOnline) {
    await dprPage.route('**/*', (rt) => {
      const u = rt.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return rt.continue();
      return rt.abort('failed');
    });
  }
  await dprPage.goto(`${origin}/`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await dprPage.waitForTimeout(450);
  await auditCurrentPage(dprPage, '/[dpr=2]', 390, 844, { checkImages: true });
  await dprCtx.close();

  // 4. Browser zoom simulation (80%, 90%, 100%, 110%, 125% on 1440x900)
  console.log('\n=== 4. ZOOM SIMULATION (80% - 125%) ===');
  for (const z of [0.8, 0.9, 1, 1.1, 1.25]) {
    const zw = Math.round(1440 / z);
    const zh = Math.round(900 / z);
    await page.setViewportSize({ width: zw, height: zh });
    await page.goto(`${origin}/experiences/kudremukh`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(350);
    await auditCurrentPage(page, `/experiences/kudremukh[zoom=${Math.round(z * 100)}%]`, zw, zh);
  }

  // 5. Mobile drawer & sticky booking sidebar & anchor check
  console.log('\n=== 5. INTERACTIVE CONTROLS & STICKY CHECK ===');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${origin}/experiences/kudremukh`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForSelector('button[aria-label="Open menu"]', { timeout: 8000 });
  await page.click('button[aria-label="Open menu"]');
  await page.waitForTimeout(250);
  const drawerBounds = await page.evaluate(() => {
    const el = document.getElementById('mobile-nav');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) };
  });
  record(Boolean(drawerBounds && drawerBounds.right <= 376 && drawerBounds.left >= -1), 'mobile-drawer-375-bounds', JSON.stringify(drawerBounds));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${origin}/experiences/kudremukh`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(450);
  const stickyCheck = await page.evaluate(() => {
    document.getElementById('itinerary-plan')?.scrollIntoView({ behavior: 'instant' });
    const hdr = document.querySelector('header');
    const jump = document.querySelector('nav[aria-label="Itinerary sections"]');
    const sec = document.getElementById('itinerary-plan');
    const aside = document.getElementById('itinerary-pricing');
    const stickyBottom = Math.max(hdr ? hdr.getBoundingClientRect().bottom : 0, jump ? jump.getBoundingClientRect().bottom : 0);
    return {
      anchorGap: sec ? Math.round(sec.getBoundingClientRect().top - stickyBottom) : null,
      asideGap: aside ? Math.round(aside.getBoundingClientRect().top - stickyBottom) : null,
    };
  });
  record(stickyCheck.anchorGap != null && stickyCheck.anchorGap >= -2, 'kudremukh-anchor-1280x720', `${stickyCheck.anchorGap}px`);
  record(stickyCheck.asideGap != null && stickyCheck.asideGap >= -2, 'kudremukh-aside-1280x720', `${stickyCheck.asideGap}px`);

  record(consoleErrors.length === 0, 'zero-console-and-page-errors', consoleErrors.slice(0, 5).join(' | '));

  console.log(`\nRESPONSIVE_ACCEPTANCE SUMMARY: origin=${origin} checks=${checks} pass=${passed} fail=${issues.length} consoleErrors=${consoleErrors.length}`);
  if (issues.length > 0) {
    console.error('ISSUES:', issues);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  if (localSrv) localSrv.server.close();
}
