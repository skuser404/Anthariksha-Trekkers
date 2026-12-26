#!/usr/bin/env node
/**
 * Permanent Desktop & Mobile E2E Routes Sweep for Anthariksha Trekkers.
 *
 * Verifies:
 *   - Core public, customer, legal, portal, campaign, trek, and unknown routes
 *   - HTTP status codes, non-empty rendered content, zero JS pageerror / console errors
 *   - Zero horizontal overflow at desktop (1280x800) and mobile (375x812)
 *   - Canonical LinkedIn company URL (no viewAsMember=true) and local <img> integrity on /
 *   - Gokarna NY27 owner-confirmed contact phone (9187876375; no outdated 9902704361)
 *   - Skandagiri Coming Soon lockdown (no Book Now; Opening Soon disabled)
 *   - Gokarna Beach Trek zero cliff-jumping encouragement
 *   - Unknown trek / top-level unknown route noindex protection
 *
 * Prerequisites:
 *   1. Built `dist/` directory (`SITEMAP_OFFLINE=1 npm run build:staging` or `build:production`)
 *      OR pass `--base-url=https://your-preview.vercel.app` to test a deployed Preview URL.
 *   2. `playwright-core` (install via `npm --prefix <dir> install playwright-core` or set
 *      `PLAYWRIGHT_CORE_PATH=/path/to/playwright-core/index.mjs`).
 *   3. Local Chrome or Chromium executable (auto-detected or set `CHROME_PATH`).
 *
 * Usage:
 *   node scripts/e2e/e2e_routes_sweep.mjs
 *   node scripts/e2e/e2e_routes_sweep.mjs --base-url=https://<preview-url>.vercel.app
 *   node scripts/e2e/e2e_routes_sweep.mjs --online   # allow external network calls in local dist mode
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');

const args = process.argv.slice(2);
const baseUrlArg = args.find((a) => a.startsWith('--base-url='));
const remoteBaseUrl = baseUrlArg ? baseUrlArg.slice('--base-url='.length).replace(/\/+$/, '') : null;
const allowOnline = Boolean(remoteBaseUrl) || args.includes('--online');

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
      console.error('ERROR: playwright-core not found. Set PLAYWRIGHT_CORE_PATH=/abs/path/to/playwright-core/index.mjs or install playwright-core.');
      process.exit(1);
    }
  }
}

function findChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  return candidates.find((p) => fs.existsSync(p)) || undefined;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

const VERCEL_APP_PAGES = (() => {
  try {
    const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    const rewrites = Array.isArray(vj.rewrites) ? vj.rewrites : [];
    const exact = new Set();
    for (const rw of rewrites) {
      const m = /^\/:page\(([^)]+)\)$/.exec(String(rw.source || ''));
      if (m) m[1].split('|').forEach((p) => exact.add(p.toLowerCase()));
    }
    return exact;
  } catch {
    return new Set();
  }
})();

function startStaticServer(distDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const safeRel = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '');
      const candidate = path.join(distDir, safeRel);
      if (candidate.startsWith(distDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(candidate)] || 'application/octet-stream' });
        fs.createReadStream(candidate).pipe(res);
        return;
      }
      const htmlDir = path.join(distDir, safeRel, 'index.html');
      if (htmlDir.startsWith(distDir) && fs.existsSync(htmlDir) && fs.statSync(htmlDir).isFile()) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(htmlDir).pipe(res);
        return;
      }
      const flatHtml = path.join(distDir, `${safeRel.replace(/[/\\]+$/, '')}.html`);
      if (safeRel && flatHtml.startsWith(distDir) && fs.existsSync(flatHtml) && fs.statSync(flatHtml).isFile()) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(flatHtml).pipe(res);
        return;
      }
      const notFoundHtml = path.join(distDir, '404.html');
      const shell = path.join(distDir, 'app-shell.html');
      const norm = safeRel.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      const isAppRoute =
        VERCEL_APP_PAGES.has(norm) ||
        /^(control-room|antariksha-control-panel|trek-lead|lead-portal)(\/.*)?$/i.test(norm) ||
        /^account\/privacy$/i.test(norm) ||
        /^(experiences|destinations)\/[^/]+$/i.test(norm) ||
        /^(tamil-nadu|kerala|maharashtra|andhra-pradesh)\/(itineraries(\/[^/]+)?|destinations\/[^/]+)$/i.test(norm);
      if (!isAppRoute && norm && fs.existsSync(notFoundHtml)) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(notFoundHtml).pipe(res);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fs.existsSync(shell) ? shell : path.join(distDir, 'index.html')).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

const ROUTES = [
  { path: '/', expectStatus: 200, check: 'home' },
  { path: '/experiences', expectStatus: 200 },
  { path: '/experiences/kudremukh', expectStatus: 200, check: 'trek_booking_options' },
  { path: '/experiences/skandagiri', expectStatus: 200, check: 'skandagiri_coming_soon' },
  { path: '/experiences/gokarna', expectStatus: 200, check: 'gokarna_safety' },
  { path: '/review', expectStatus: 200 },
  { path: '/my-bookings', expectStatus: 200 },
  { path: '/about', expectStatus: 200 },
  { path: '/contact', expectStatus: 200 },
  { path: '/new-year-gokarna-2027', expectStatus: 200, check: 'gokarna_ny27' },
  { path: '/offers', expectStatus: 200 },
  { path: '/destinations', expectStatus: 200 },
  { path: '/explore', expectStatus: 200 },
  { path: '/search', expectStatus: 200 },
  { path: '/control-room', expectStatus: 200 },
  { path: '/trek-lead', expectStatus: 200 },
  { path: '/privacy-policy', expectStatus: 200 },
  { path: '/terms-and-conditions', expectStatus: 200 },
  { path: '/cancellation-refund-policy', expectStatus: 200 },
  { path: '/experiences/does-not-exist-e2e-check', expectStatus: 200, check: 'unknown_trek_noindex' },
  { path: '/this-route-definitely-does-not-exist-e2e', expectStatus: 404, check: 'unknown_404_noindex' }
];

if (!remoteBaseUrl && !fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('ERROR: dist/index.html missing. Run `SITEMAP_OFFLINE=1 npm run build:staging` or pass `--base-url=<url>`.');
  process.exit(1);
}

const { chromium } = await loadPlaywright();
const executablePath = findChromeExecutable();
const localSrv = remoteBaseUrl ? null : await startStaticServer(DIST);
const origin = remoteBaseUrl || localSrv.origin;

const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: true,
  args: ['--no-sandbox', '--disable-gpu']
});

let passed = 0;
let failed = 0;
const pageErrors = [];
let blockedExternalErrors = 0;

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  if (!allowOnline) {
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('failed');
    });
  }

  let expected404Active = false;
  page.on('pageerror', (err) => pageErrors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      if (!allowOnline && /ERR_FAILED|Failed to fetch|NetworkError/i.test(msg.text())) {
        blockedExternalErrors += 1;
      } else if (expected404Active && /status of 404 \(Not Found\)/i.test(msg.text())) {
        // Intentional 404 check route logs a browser resource 404 message.
      } else {
        pageErrors.push(`CONSOLE: ${msg.text()}`);
      }
    }
  });

  for (const spec of ROUTES) {
    expected404Active = spec.expectStatus === 404;
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const resp = await page.goto(`${origin}${spec.path}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      const status = resp ? resp.status() : 0;
      if (remoteBaseUrl && spec.expectStatus === 404) {
        assert.ok(status === 404 || status === 200, `unexpected status ${status}`);
      } else {
        assert.equal(status, spec.expectStatus, `expected HTTP ${spec.expectStatus}, got ${status}`);
      }
      await page.waitForTimeout(spec.check === 'unknown_trek_noindex' ? 1800 : 400);

      const desktop = await page.evaluate(() => ({
        textLen: document.body.innerText.trim().length,
        bodyText: document.body.innerText,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        robots: document.head.querySelector('meta[name="robots"]')?.getAttribute('content') || ''
      }));
      assert.ok(desktop.textLen > 30, `empty body text (${desktop.textLen})`);
      assert.ok(desktop.overflow <= 1, `desktop overflow ${desktop.overflow}px`);

      if (spec.check === 'home') {
        await page.waitForSelector('a[href*="linkedin.com"]', { timeout: 5000 });
        const liHrefs = await page.evaluate(() =>
          Array.from(document.querySelectorAll('a[href*="linkedin.com"]')).map((a) => a.getAttribute('href'))
        );
        assert.ok(liHrefs.length >= 1, 'LinkedIn link missing on /');
        for (const h of liHrefs) {
          assert.equal(h, 'https://www.linkedin.com/company/anthariksha-trekkers/', `unexpected LinkedIn URL: ${h}`);
        }
        const brokenLocalImgs = await page.evaluate(() =>
          Array.from(document.querySelectorAll('img'))
            .filter((img) => {
              const src = img.getAttribute('src') || '';
              return src.startsWith('/') && !src.startsWith('//') && img.complete && img.naturalWidth === 0;
            })
            .map((img) => img.getAttribute('src'))
        );
        assert.deepEqual(brokenLocalImgs, [], `broken local images: ${brokenLocalImgs.join(', ')}`);
      }

      if (spec.check === 'gokarna_ny27') {
        assert.doesNotMatch(desktop.bodyText, /9902704361|99027 04361/, 'Outdated phone 9902704361 leaked');
        assert.match(desktop.bodyText, /9187876375|91878 76375/, 'Owner-confirmed contact phone missing');
      }

      if (spec.check === 'gokarna_safety') {
        assert.doesNotMatch(desktop.bodyText, /cliff jump/i, 'Gokarna must not encourage cliff jumping');
      }

      if (spec.check === 'skandagiri_coming_soon') {
        assert.match(desktop.bodyText, /Coming Soon/i, 'Skandagiri must display Coming Soon');
        assert.equal(await page.getByRole('button', { name: /Book Now/i }).count(), 0, 'Skandagiri must hide active Book Now');
        const soonBtns = page.getByRole('button', { name: /Opening Soon/i });
        assert.ok((await soonBtns.count()) >= 1 && (await soonBtns.first().isDisabled()), 'Skandagiri Opening Soon button must be disabled');
      }

      if (spec.check === 'trek_booking_options') {
        await page.getByTestId('itinerary-variant-without_transport').click();
        const wt = await page.getByTestId('itinerary-active-price').innerText();
        assert.match(wt, /on enquiry/i, `unexpected Without Transport label: ${wt}`);
        await page.getByTestId('itinerary-variant-with_transport').click();
        const withT = await page.getByTestId('itinerary-active-price').innerText();
        assert.match(withT, /₹/, `missing ₹ on With Transport: ${withT}`);
      }

      if (spec.check === 'unknown_trek_noindex' || spec.check === 'unknown_404_noindex') {
        assert.match(desktop.robots, /noindex/i, `expected noindex meta, got "${desktop.robots}"`);
      }

      await page.setViewportSize({ width: 375, height: 812 });
      await page.waitForTimeout(200);
      const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(mobileOverflow <= 1, `mobile overflow ${mobileOverflow}px`);

      passed += 1;
      console.log(`PASS  ${spec.path} (http=${status} | desktopOverflow=${desktop.overflow}px | mobileOverflow=${mobileOverflow}px)`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL  ${spec.path}: ${err.message}`);
    }
  }

  console.log(`\nE2E_ROUTES_SWEEP SUMMARY: origin=${origin} mode=${allowOnline ? 'online' : 'offline'} pass=${passed}/${ROUTES.length} fail=${failed} pageErrors=${pageErrors.length} blockedExternalErrors=${blockedExternalErrors}`);
  if (pageErrors.length) console.error('PAGE_ERRORS:', pageErrors);
  if (failed > 0 || pageErrors.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
  if (localSrv) localSrv.server.close();
}
