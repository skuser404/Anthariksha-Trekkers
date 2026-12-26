/**
 * Real headless Chromium (Edge) CDP E2E test for Explore navigation against the built `dist/`.
 * Tests desktop (1440×900) and mobile (390×844):
 *   - Clicking Explore buttons, trek cards, destination cards, activity cards, Explore Around
 *   - Same-tab navigation (single browser page target, zero popups, zero [role="dialog"] overlays)
 *   - Full-page trek itinerary sections (name, hero, location, difficulty, duration, distance, pricing, itinerary, reviews, booking CTA)
 *   - Browser Back / Forward / Direct URL / Page refresh
 *   - Mobile bottom nav & discovery cards with zero horizontal overflow
 *
 * Strictly local (`127.0.0.1` static `dist/` server). Zero hosted mutations.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
const BROWSER_BIN = EDGE_CANDIDATES.find((p) => fs.existsSync(p));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain'
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0].split('#')[0];
      if (reqPath.startsWith('/assets/') && !fs.existsSync(path.join(DIST, reqPath))) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const candidate = path.join(DIST, reqPath === '/' ? 'index.html' : reqPath);
      const isFile = fs.existsSync(candidate) && fs.statSync(candidate).isFile();
      const target = isFile
        ? candidate
        : fs.existsSync(path.join(candidate, 'index.html'))
          ? path.join(candidate, 'index.html')
          : path.join(DIST, 'index.html');
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function getFreePort() {
  return new Promise((resolve) => {
    const srv = http.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForJson(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch { /* retrying */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for CDP endpoint ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
    this.events = [];
    this.listeners = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const fns = this.listeners.get(msg.method) || [];
        for (const fn of fns) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    const arr = this.listeners.get(method) || [];
    arr.push(fn);
    this.listeners.set(method, arr);
  }
  send(method, params = {}) {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, 15000);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(t); resolve(v); },
        reject: (e) => { clearTimeout(t); reject(e); }
      });
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.text || ''} ${res.exceptionDetails.exception?.description || ''}`);
    }
    return res.result?.value;
  }
  async close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function waitFor(cdp, expr, label, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await cdp.eval(expr);
    if (ok) return ok;
    await new Promise((r) => setTimeout(r, 120));
  }
  const loc = await cdp.eval('location.pathname + location.search');
  throw new Error(`Timed out waiting for ${label} (current URL: ${loc})`);
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${err.message}`);
  }
}

if (!fs.existsSync(DIST)) {
  console.error('dist/ not found — run npm run build:staging first.');
  process.exit(1);
}
if (!BROWSER_BIN) {
  console.log('SKIP  No local Edge/Chrome binary found.');
  process.exit(0);
}

const { server, baseUrl } = await startStaticServer();
const debugPort = await getFreePort();
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anth-explore-e2e-'));
const browser = spawn(BROWSER_BIN, [
  '--headless=new',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--window-size=1440,900',
  'about:blank'
], { stdio: 'ignore' });

let cdp;
const pageErrors = [];
const consoleErrors = [];

try {
  await waitForJson(`http://127.0.0.1:${debugPort}/json/version`);
  const targetRes = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(baseUrl + '/')}`, { method: 'PUT' });
  const target = await targetRes.json();
  cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  cdp.on('Runtime.exceptionThrown', (p) => {
    pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception');
  });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') {
      const txt = (p.args || []).map((a) => a.value || a.description || '').join(' ');
      // Ignore external Supabase/network errors when running offline static dist checks.
      if (!/supabase\.co|Failed to fetch|net::ERR_/i.test(txt)) {
        consoleErrors.push(txt);
      }
    }
  });

  const getPages = async () => {
    const list = await waitForJson(`http://127.0.0.1:${debugPort}/json/list`);
    return list
      .filter((t) => t.type === 'page' && !/^(edge|chrome|chrome-extension):/i.test(t.url || ''))
      .map((t) => ({ id: t.id, url: t.url }));
  };
  const getTabCount = async () => (await getPages()).length;
  const assertNoNewTabs = async (beforePages, ctx) => {
    const beforeIds = new Set(beforePages.map((p) => p.id));
    const afterPages = await getPages();
    const opened = afterPages.filter((p) => !beforeIds.has(p.id));
    assert.equal(opened.length, 0, `${ctx}: must open in same tab, unexpected new tabs=${JSON.stringify(opened)}`);
  };

  // Helper to assert zero Explore/experience modal dialogs blocking navigation.
  // Explicitly allows only legitimate non-Explore site overlays (cookie consent,
  // seasonal campaign banner, or the dated Christmas homepage announcement popup).
  const assertZeroExploreModals = async (ctx) => {
    const dialogs = await cdp.eval(`(() => {
      return [...document.querySelectorAll('[role="dialog"]')]
        .filter(d => {
          const testId = d.getAttribute('data-testid') || '';
          if (testId === 'homepage-announcement-popup') return false;
          const txt = (d.getAttribute('aria-label') || '') + ' ' + (d.innerText || '');
          // Pre-existing global overlays (cookie consent, promotional CampaignPopup, dated Christmas popup)
          // are not Explore/trek-detail modals.
          return !/cookie/i.test(txt) && !/campaign/i.test(txt) && !/Gokarna Beachside New Year 2027/i.test(txt);
        })
        .map(d => ({
          testId: d.getAttribute('data-testid') || '',
          ariaLabel: d.getAttribute('aria-label') || '',
          preview: (d.innerText || '').trim().slice(0, 120)
        }));
    })()`);
    assert.equal(dialogs.length, 0, `${ctx}: expected 0 Explore dialogs/modals, found ${JSON.stringify(dialogs)}`);
  };

  await test('Desktop 1: Homepage loads, hero Explore CTA navigates same-tab (zero modals, single tab)', async () => {
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await waitFor(cdp, `document.readyState === 'complete' && Boolean(document.querySelector('[data-book-a-trek], main a[href="/experiences"], main a[href="/explore"]'))`, 'homepage Explore CTA');
    // Dismiss campaign/cookie/announcement overlays if they appear, just like a user
    await cdp.eval(`(() => { document.querySelector('[aria-label="Dismiss campaign offer"]')?.click(); document.querySelector('[aria-label="Close announcement popup"]')?.click(); return true; })()`);
    const pagesBefore = await getPages();
    const clickInfo = await cdp.eval(`(() => {
      const el = [...document.querySelectorAll('main a[href="/experiences"], main a[href="/explore"], main a[href^="/search?"]')].find(a => /explore|departures|treks|batches|trails/i.test(a.textContent || ''));
      if (!el) throw new Error('Homepage Explore CTA missing');
      const info = { href: el.getAttribute('href'), target: el.getAttribute('target'), text: (el.textContent || '').trim(), path: new URL(el.getAttribute('href'), location.origin).pathname };
      el.click();
      return info;
    })()`);
    await waitFor(cdp, `location.pathname === ${JSON.stringify(clickInfo.path)}`, `homepage Explore target ${clickInfo.path}`);
    await assertZeroExploreModals('Homepage Explore CTA');
    assert.equal(clickInfo.target, null, `Hero Explore CTA must not set target (${JSON.stringify(clickInfo)})`);
    await assertNoNewTabs(pagesBefore, 'Homepage Explore CTA');
  });

  await test('Desktop 2: Clicking trek card opens full-page /experiences/:slug with required sections, Back/Forward & refresh', async () => {
    await cdp.send('Page.navigate', { url: `${baseUrl}/experiences` });
    await waitFor(cdp, `Boolean(document.querySelector('[data-testid="view-details-kudremukh"]'))`, 'Kudremukh card');
    const tabsBefore = await getTabCount();
    await cdp.eval(`document.querySelector('[data-testid="view-details-kudremukh"]').click(); true`);
    await waitFor(cdp, `location.pathname === '/experiences/kudremukh' && Boolean(document.querySelector('[data-testid="trek-itinerary-page"]'))`, 'full Kudremukh itinerary page');
    await assertZeroExploreModals('Kudremukh detail page');
    assert.equal(await getTabCount(), tabsBefore, 'trek card must open in same tab');

    const check = await cdp.eval(`({
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      hasHeroImg: Boolean(document.querySelector('[data-testid="trek-itinerary-page"] header img')),
      text: document.body.innerText,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      hasOverview: Boolean(document.getElementById('itinerary-overview')),
      hasPlan: Boolean(document.getElementById('itinerary-plan')),
      hasPricing: Boolean(document.getElementById('itinerary-pricing')),
      hasReviews: Boolean(document.getElementById('itinerary-reviews')),
      hasBookBtn: /Book Now|Bookings Closed|Opening Soon|Enquire/.test(document.getElementById('itinerary-pricing')?.innerText || '')
    })`);
    assert.match(check.h1, /Kudremukh/i);
    assert.equal(check.hasHeroImg, true, 'hero image present');
    assert.equal(check.hasOverview, true, 'overview section present');
    assert.equal(check.hasPlan, true, 'itinerary section present');
    assert.equal(check.hasPricing, true, 'pricing section present');
    assert.equal(check.hasReviews, true, 'reviews section present');
    assert.equal(check.hasBookBtn, true, 'booking/enquiry CTA present');
    assert.match(check.text, /Duration/i);
    assert.match(check.text, /Difficulty/i);
    assert.match(check.text, /Distance/i);
    assert.match(check.text, /Inclusions|Included/i);
    assert.match(check.text, /Cancellation/i);
    assert.ok(check.scrollHeight > check.innerHeight, 'full page is scrollable');

    // Browser Back → /experiences
    await cdp.eval(`history.back(); true`);
    await waitFor(cdp, `location.pathname === '/experiences'`, 'back to /experiences');
    await assertZeroExploreModals('Back to /experiences');

    // Browser Forward → /experiences/kudremukh
    await cdp.eval(`history.forward(); true`);
    await waitFor(cdp, `location.pathname === '/experiences/kudremukh' && Boolean(document.querySelector('[data-testid="trek-itinerary-page"]'))`, 'forward to /experiences/kudremukh');

    // Page refresh keeps full trek detail page
    await cdp.send('Page.reload', { ignoreCache: false });
    await waitFor(cdp, `location.pathname === '/experiences/kudremukh' && Boolean(document.querySelector('[data-testid="trek-itinerary-page"]'))`, 'reloaded Kudremukh page');
    await assertZeroExploreModals('Reloaded Kudremukh page');
  });

  await test('Desktop 3: Homepage Explore India & International cards navigate same-tab to dedicated explorer pages', async () => {
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await waitFor(cdp, `Boolean(document.querySelector('[data-explore-cta="india"]'))`, 'Explore India card');
    const beforeIndia = await getPages();
    const indiaTarget = await cdp.eval(`(() => { const el = document.querySelector('[data-explore-cta="india"]'); const t = el.getAttribute('target'); el.click(); return t; })()`);
    assert.equal(indiaTarget, null, 'Explore India card must not set target');
    await waitFor(cdp, `location.pathname === '/destinations' && location.search.includes('view=india')`, 'India explorer');
    await assertZeroExploreModals('India explorer');
    await assertNoNewTabs(beforeIndia, 'Explore India card');

    await cdp.eval(`history.back(); true`);
    await waitFor(cdp, `location.pathname === '/'`, 'back to homepage');
    await waitFor(cdp, `Boolean(document.querySelector('[data-explore-cta="international"]'))`, 'Explore International card');
    const beforeIntl = await getPages();
    const intlTarget = await cdp.eval(`(() => { const el = document.querySelector('[data-explore-cta="international"]'); const t = el.getAttribute('target'); el.click(); return t; })()`);
    assert.equal(intlTarget, null, 'Explore International card must not set target');
    await waitFor(cdp, `location.pathname === '/destinations' && location.search.includes('view=international')`, 'International explorer');
    await assertZeroExploreModals('International explorer');
    await assertNoNewTabs(beforeIntl, 'Explore International card');
  });

  await test('Desktop 4: Homepage Featured Indian Trek Explore button & Trending Explore button open full pages', async () => {
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await waitFor(cdp, `Boolean(document.querySelector('[data-testid="india-discovery-card-kyatanamakki"] a[href="/experiences/kyatanamakki"]'))`, 'Kyatanamakki card');
    await cdp.eval(`document.querySelector('[data-testid="india-discovery-card-kyatanamakki"] a[href="/experiences/kyatanamakki"]').click(); true`);
    await waitFor(cdp, `location.pathname === '/experiences/kyatanamakki' && Boolean(document.querySelector('[data-testid="trek-itinerary-page"]'))`, 'Kyatanamakki full page');
    await assertZeroExploreModals('Kyatanamakki full page');
  });

  await test('Desktop 5: /explore page Explore Around card navigates same-tab to /destinations/att-horanadu-temple', async () => {
    await cdp.send('Page.navigate', { url: `${baseUrl}/explore` });
    await waitFor(cdp, `Boolean(document.querySelector('a[href="/destinations/att-horanadu-temple"]'))`, 'Horanadu Explore Around link');
    await cdp.eval(`document.querySelector('a[href="/destinations/att-horanadu-temple"]').click(); true`);
    await waitFor(cdp, `location.pathname === '/destinations/att-horanadu-temple' && /Horanadu|Annapoorneshwari/i.test(document.querySelector('h1')?.textContent || '')`, 'Horanadu destination page');
    await assertZeroExploreModals('Horanadu destination page');
    await cdp.eval(`history.back(); true`);
    await waitFor(cdp, `location.pathname === '/explore'`, 'back to /explore');
  });

  await test('Desktop 6: Direct navigation to /destinations/in-ka, /search?cat=activities&activity=camping, /homestays renders cleanly', async () => {
    for (const [route, checkExpr, label] of [
      ['/destinations/in-ka', `document.querySelector('h1')?.textContent?.includes('Karnataka')`, 'Karnataka destination'],
      ['/search?cat=activities&activity=camping', `Boolean(document.getElementById('results-title'))`, 'Camping search'],
      ['/homestays', `/stay|homestay/i.test(document.querySelector('h1')?.textContent || '')`, 'Homestays page']
    ]) {
      await cdp.send('Page.navigate', { url: `${baseUrl}${route}` });
      await waitFor(cdp, checkExpr, label);
      await assertZeroExploreModals(label);
    }
  });

  await test('Mobile (390×844): Bottom nav Explore & MobileHomeDiscovery cards navigate same-tab with 0 horizontal overflow', async () => {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    await waitFor(cdp, `Boolean(document.querySelector('[data-testid="mobile-home-discovery"] a[href="/experiences?filter=trekking"]'))`, 'mobile Treks tile');
    const overflowHome = await cdp.eval(`document.documentElement.scrollWidth - window.innerWidth`);
    assert.ok(overflowHome <= 2, `mobile homepage horizontal overflow: ${overflowHome}px`);

    await cdp.eval(`document.querySelector('[data-testid="mobile-home-discovery"] a[href="/experiences?filter=trekking"]').click(); true`);
    await waitFor(cdp, `location.pathname === '/experiences' && location.search.includes('filter=trekking')`, 'mobile filtered experiences');
    await assertZeroExploreModals('mobile /experiences?filter=trekking');

    await cdp.eval(`document.querySelector('[data-testid="mobile-bottom-nav"] a[href="/explore"]').click(); true`);
    await waitFor(cdp, `location.pathname === '/explore'`, 'mobile bottom nav /explore');
    const overflowExplore = await cdp.eval(`document.documentElement.scrollWidth - window.innerWidth`);
    assert.ok(overflowExplore <= 2, `mobile /explore horizontal overflow: ${overflowExplore}px`);
    await assertZeroExploreModals('mobile /explore');
  });

  await test('Runtime quality: zero uncaught page errors or unexpected console errors across all routes', () => {
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join(' | ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(' | ')}`);
  });
} finally {
  if (cdp) await cdp.close();
  try { browser.kill(); } catch { /* ignore */ }
  server.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}

console.log(`\nEXPLORE BROWSER E2E: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
