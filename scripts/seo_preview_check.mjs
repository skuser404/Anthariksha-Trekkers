/**
 * SEO 11 preview check: runs the SEO_11 checklist against a deployed Vercel Preview
 * (or a local build served with the same rules).
 *
 *   $env:PREVIEW_URL = 'https://<preview>.vercel.app'
 *   $env:VERCEL_AUTOMATION_BYPASS_SECRET = <read with Read-Host -AsSecureString; see SEO_15>
 *   node scripts/seo_preview_check.mjs            # HTTP checks only
 *   node scripts/seo_preview_check.mjs --browser  # plus phone rendering, screenshots, timings
 *   Optional: --out <folder> for results (default: %TEMP%\anth-seo-preview\<time>),
 *   SEO_PREVIEW_PAGES='/,/offers' to choose the pages for --browser.
 *
 * The bypass secret is read from the environment only. It is sent only to the preview's
 * own origin (never to fonts, Supabase, Google Drive or Wikimedia), is not passed to the
 * browser process, and is never printed or written: every output line goes through redact().
 *
 * Exit codes: 0 = no failures (warnings allowed), 1 = at least one check failed,
 * 2 = could not run (missing PREVIEW_URL, preview protected, unreachable).
 * Not a test_*.mjs file on purpose: it needs a deployed preview, so the normal test run skips it.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROD = 'https://antharikshatrekkers.com';
const EXPECTED_SITEMAP_URLS = 217;
const BROWSER = process.argv.includes('--browser');
const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? path.resolve(process.argv[outArg + 1]) : path.join(os.tmpdir(), 'anth-seo-preview', new Date().toISOString().replace(/[:.]/g, '-'));

const SECRET = String(process.env.VERCEL_AUTOMATION_BYPASS_SECRET || '').trim();
const redact = (s) => (SECRET ? String(s).split(SECRET).join('[redacted]') : String(s));
const log = (...a) => console.log(redact(a.join(' ')));

let base;
try {
  base = new URL(String(process.env.PREVIEW_URL || '').trim());
  if (!/^https?:$/.test(base.protocol)) throw new Error('protocol');
} catch {
  log('SETUP: set PREVIEW_URL to the preview address, for example https://anthariksha-trekkers-abc123-team.vercel.app');
  process.exit(2);
}
const ORIGIN = base.origin;
if (new URL(PROD).origin === ORIGIN) {
  log('SETUP: PREVIEW_URL is the production site. This script is for previews only.');
  process.exit(2);
}

const results = [];
const record = (state, area, name, detail = '') => {
  results.push({ state, area, name, detail: redact(detail) });
  log(`${state.padEnd(4)} ${area}: ${name}${detail ? ' - ' + detail : ''}`);
};
const pass = (a, n, d) => record('PASS', a, n, d);
const fail = (a, n, d) => record('FAIL', a, n, d);
const warn = (a, n, d) => record('WARN', a, n, d);

/** fetch that adds the bypass header for the preview origin only and never follows redirects. */
async function get(p, { method = 'GET', headers = {} } = {}) {
  const url = new URL(p, ORIGIN);
  const h = { 'user-agent': 'anth-seo-preview-check', ...headers };
  if (SECRET && url.origin === ORIGIN) h['x-vercel-protection-bypass'] = SECRET;
  const res = await fetch(url, { method, headers: h, redirect: 'manual' });
  const body = method === 'HEAD' ? '' : await res.text();
  return { status: res.status, headers: res.headers, body, url: url.href };
}
async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

// ── HTML helpers (raw server HTML, before any script runs) ──────────────────
const all = (html, rx) => [...html.matchAll(rx)];
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i')) || [])[1];
const canonicals = (html) => all(html, /<link\b[^>]*rel="canonical"[^>]*>/gi).map((m) => attr(m[0], 'href'));
const metaRobots = (html) => all(html, /<meta\b[^>]*name="robots"[^>]*>/gi).map((m) => attr(m[0], 'content') || '').join(', ');
const titleOf = (html) => ((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').trim();
const descOf = (html) => { const m = html.match(/<meta\b[^>]*name="description"[^>]*>/i); return m ? (attr(m[0], 'content') || '').trim() : ''; };
const h1s = (html) => all(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi).map((m) => m[1].replace(/<[^>]+>/g, '').trim());
const jsonLd = (html) => all(html, /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi).map((m) => m[1]);
const imageRefs = (html) => {
  const refs = new Set();
  for (const m of all(html, /<img\b[^>]*>/gi)) {
    const src = attr(m[0], 'src'); if (src) refs.add(src);
    for (const part of (attr(m[0], 'srcset') || '').split(',')) { const u = part.trim().split(/\s+/)[0]; if (u) refs.add(u); }
  }
  for (const m of all(html, /<link\b[^>]*rel="preload"[^>]*as="image"[^>]*>/gi)) { const h = attr(m[0], 'href'); if (h) refs.add(h); }
  return [...refs].map((u) => u.replace(/&amp;/g, '&'));
};
const hasNoindex = (s) => /\bnoindex\b/i.test(s || '');

// ── 1. Reachability and protection ──────────────────────────────────────────
fs.mkdirSync(OUT, { recursive: true });
log(`Preview: ${ORIGIN}`);
log(`Bypass secret: ${SECRET ? 'provided (not shown)' : 'not set'}`);
log(`Results folder: ${OUT}\n`);
let home;
try { home = await get('/'); } catch (e) { log(`SETUP: cannot reach the preview (${e.message}).`); process.exit(2); }
const loc = home.headers.get('location') || '';
if (home.status === 401 || home.status === 403 || /vercel\.com\/(sso-api|login)/.test(loc)) {
  log(SECRET
    ? 'SETUP: Vercel refused the bypass secret. Copy it again from Vercel → Settings → Deployment Protection → Protection Bypass for Automation.'
    : 'SETUP: the preview is protected by Vercel Authentication. Set VERCEL_AUTOMATION_BYPASS_SECRET (see SEO_15 step 9).');
  process.exit(2);
}
if (home.status !== 200) { log(`SETUP: homepage returned ${home.status}. Check the deployment finished (SEO_15 step 8).`); process.exit(2); }

// ── 2. The preview must use Staging, never Production ───────────────────────
const entry = (home.body.match(/<script type="module"[^>]*src="(\/assets\/index-[^"]+\.js)"/) || [])[1];
if (!entry) fail('database', 'main script found on the homepage');
else {
  const js = (await get(entry)).body;
  const kind = (js.match(/refKind:"(staging|production|other)"/) || [])[1] || (js.match(/"refKind":"(staging|production|other)"/) || [])[1];
  const mode = (js.match(/mode:"(staging|production)",appEnv/) || [])[1];
  if (kind === 'staging' && mode === 'staging') pass('database', 'preview was built in staging mode and talks to the Staging project');
  else if (kind === 'production') fail('database', 'preview talks to the PRODUCTION project', 'stop: fix the Preview environment variables (SEO_15 step 2)');
  else fail('database', 'build mode could not be confirmed as staging', `mode=${mode || '?'} project=${kind || '?'}`);
}
const previewHeader = home.headers.get('x-robots-tag') || '';
if (hasNoindex(previewHeader)) pass('preview', 'Vercel marks the preview noindex (expected on previews only)', previewHeader);
else warn('preview', 'no X-Robots-Tag noindex on the preview address', 'a preview could be indexed if its address leaks');

// ── 3. The 18 SEO_11 addresses (first visit and refresh) ────────────────────
const PRIVATE = 'noindex, nofollow';
const PORTAL = 'noindex, nofollow, noarchive, nosnippet';
const ROUTES = [
  { p: '/', status: 200, index: true, canonical: '/' },
  { p: '/login', status: 200, index: false, header: PRIVATE },
  { p: '/control-room', status: 200, index: false, header: PORTAL },
  { p: '/trek-lead', status: 200, index: false, header: PORTAL },
  { p: '/search', status: 200, index: false, header: PRIVATE },
  { p: '/my-bookings', status: 200, index: false, header: PRIVATE },
  { p: '/experiences/gadaikallu', status: 200, index: false },
  { p: '/experiences/kudremukh', status: 200, index: true, canonical: '/experiences/kudremukh' },
  { p: '/destinations/dst-kudremukh', status: 200, index: true, canonical: '/destinations/dst-kudremukh' },
  { p: '/destinations/ka-chikkamagaluru', status: 200, index: true, canonical: '/destinations/ka-chikkamagaluru' },
  { p: '/destinations/dst-tadiandamol', status: 200, index: false },
  { p: '/tamil-nadu', status: 200, index: true, canonical: '/tamil-nadu' },
  { p: '/destinations/dst-netravati?utm_source=x', status: 200, index: true, canonical: '/destinations/dst-netravati' },
  { p: '/sitemap.xml', status: 200, kind: 'file' },
  { p: '/robots.txt', status: 200, kind: 'file' },
  { p: '/refund-policy', status: 308, location: '/cancellation-refund-policy' },
  { p: '/gallery/', status: 308, location: '/gallery' },
  { p: '/no-such-page', status: 404, index: false }
];
const homeH1 = h1s(home.body)[0] || '';
for (const r of ROUTES) {
  const [a, b] = [await get(r.p), await get(r.p, { headers: { 'cache-control': 'no-cache' } })];
  const name = `${r.p}`;
  if (a.status !== r.status) { fail('routes', name, `status ${a.status}, expected ${r.status}`); continue; }
  if (b.status !== a.status || canonicals(b.body).join() !== canonicals(a.body).join() || titleOf(b.body) !== titleOf(a.body)) {
    fail('routes', name, 'refresh gave a different page'); continue;
  }
  if (r.location) {
    const to = new URL(a.headers.get('location') || '', ORIGIN);
    if (to.origin === ORIGIN && to.pathname === r.location) pass('routes', name, `${a.status} to ${r.location}`);
    else fail('routes', name, `redirects to ${to.href}, expected ${r.location}`);
    continue;
  }
  if (r.kind === 'file') { pass('routes', name, `${a.status}`); continue; }
  const problems = [];
  const can = canonicals(a.body);
  const meta = metaRobots(a.body);
  const header = a.headers.get('x-robots-tag') || '';
  if (r.index) {
    if (hasNoindex(meta)) problems.push(`page says ${meta}`);
    if (can.length !== 1 || can[0] !== PROD + r.canonical) problems.push(`canonical ${JSON.stringify(can)}, expected ${PROD + r.canonical}`);
  } else {
    if (can.length) problems.push(`has canonical ${JSON.stringify(can)}`);
    if (!hasNoindex(meta) && !(r.header && header.toLowerCase().includes(r.header))) problems.push('no noindex in the page');
  }
  if (r.p !== '/' && (a.body.match(/data-prerender="true"/g) || []).length > 1) problems.push('page generated twice');
  if (r.p !== '/' && r.index && homeH1 && h1s(a.body)[0] === homeH1) problems.push('shows the homepage heading');
  if (problems.length) { fail('routes', name, problems.join('; ')); continue; }
  if (r.header && !header.toLowerCase().includes(r.header)) {
    warn('routes', name, `${a.status}, page noindex OK; header is "${header}" instead of "${r.header}" (Vercel's preview header may replace it; confirm on production)`);
  } else pass('routes', name, `${a.status}, ${r.index ? 'indexable, canonical OK' : 'noindex'}`);
}

// ── 4. robots.txt and sitemap ───────────────────────────────────────────────
const robots = (await get('/robots.txt')).body;
if (robots.includes(`Sitemap: ${PROD}/sitemap.xml`)) pass('robots.txt', 'names the production sitemap');
else fail('robots.txt', 'names the production sitemap');
for (const d of ['/control-room', '/trek-lead', '/antariksha-control-panel', '/lead-portal']) {
  if (new RegExp(`^Disallow: ${d}\\s*$`, 'm').test(robots)) pass('robots.txt', `disallows ${d}`); else fail('robots.txt', `disallows ${d}`);
}
const sitemap = (await get('/sitemap.xml')).body;
const locs = all(sitemap, /<loc>([^<]+)<\/loc>/g).map((m) => m[1].trim());
if (locs.length === EXPECTED_SITEMAP_URLS) pass('sitemap', `${locs.length} addresses`);
else fail('sitemap', `${locs.length} addresses, expected ${EXPECTED_SITEMAP_URLS}`);
const foreign = locs.filter((u) => !u.startsWith(PROD + '/'));
if (foreign.length) fail('sitemap', 'every address is on the production domain', `${foreign.length} are not, e.g. ${foreign[0]}`);
else pass('sitemap', 'every address is on the production domain');
if (new Set(locs).size !== locs.length) fail('sitemap', 'no duplicate addresses'); else pass('sitemap', 'no duplicate addresses');

// ── 5. Every sitemap page: status, canonical, metadata, headings, structured data, images ──
const pageIssues = []; const titles = new Map(); const descs = new Map(); const images = new Set();
let ldBlocks = 0;
await pool(locs, 6, async (u) => {
  const p = new URL(u).pathname;
  let r; try { r = await get(p); } catch (e) { pageIssues.push(`${p}: ${e.message}`); return; }
  if (r.status !== 200) { pageIssues.push(`${p}: status ${r.status}`); return; }
  const can = canonicals(r.body);
  if (can.length !== 1 || can[0] !== u) pageIssues.push(`${p}: canonical ${JSON.stringify(can)}`);
  if (hasNoindex(metaRobots(r.body))) pageIssues.push(`${p}: page says noindex`);
  const t = titleOf(r.body); const d = descOf(r.body);
  if (!t) pageIssues.push(`${p}: no title`); else titles.set(t, [...(titles.get(t) || []), p]);
  if (!d) pageIssues.push(`${p}: no description`); else descs.set(d, [...(descs.get(d) || []), p]);
  const h = h1s(r.body); if (h.length !== 1) pageIssues.push(`${p}: ${h.length} h1`);
  for (const block of jsonLd(r.body)) { ldBlocks++; try { JSON.parse(block); } catch { pageIssues.push(`${p}: structured data does not parse`); } }
  for (const ref of imageRefs(r.body)) { try { const iu = new URL(ref, ORIGIN); if (iu.origin === ORIGIN) images.add(iu.pathname + iu.search); } catch { /* ignore */ } }
});
if (pageIssues.length) fail('pages', `${locs.length} sitemap pages`, `${pageIssues.length} problems: ${pageIssues.slice(0, 8).join(' | ')}`);
else pass('pages', `${locs.length} sitemap pages: 200, one correct canonical, no noindex, title, description, one h1`);
const dupT = [...titles].filter(([, v]) => v.length > 1); const dupD = [...descs].filter(([, v]) => v.length > 1);
if (dupT.length) fail('pages', 'titles are unique', `${dupT.length} repeated, e.g. ${dupT[0][1].join(', ')}`); else pass('pages', 'titles are unique');
if (dupD.length) fail('pages', 'descriptions are unique', `${dupD.length} repeated, e.g. ${dupD[0][1].join(', ')}`); else pass('pages', 'descriptions are unique');
if (ldBlocks) pass('structured data', `${ldBlocks} JSON-LD blocks parse`); else fail('structured data', 'JSON-LD found on sitemap pages');
const badImages = (await pool([...images], 8, async (p) => {
  const r = await get(p, { method: 'HEAD' });
  return r.status === 200 && /^image\//.test(r.headers.get('content-type') || '') ? null : `${p} (${r.status})`;
})).filter(Boolean);
if (badImages.length) fail('images', `${images.size} same-site pictures referenced by the pages`, `${badImages.length} missing: ${badImages.slice(0, 6).join(', ')}`);
else pass('images', `${images.size} same-site pictures referenced by the pages all load`);

// ── 6. Phone rendering, refresh, screenshots and lab timings (--browser) ────
if (BROWSER) await browserChecks();

const counts = { PASS: 0, WARN: 0, FAIL: 0 };
for (const r of results) counts[r.state]++;
fs.writeFileSync(path.join(OUT, 'results.json'), redact(JSON.stringify({ preview: ORIGIN, at: new Date().toISOString(), counts, results }, null, 1)));
log(`\nSummary: ${counts.PASS} passed, ${counts.WARN} warnings, ${counts.FAIL} failed. Details: ${path.join(OUT, 'results.json')}`);
process.exit(counts.FAIL ? 1 : 0);

async function browserChecks() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
  if (!EDGE) { warn('browser', 'Edge or Chrome not found; browser checks skipped'); return; }
  // SEO_PREVIEW_PAGES='/,/offers' checks other pages instead of these five.
  const PAGES = (process.env.SEO_PREVIEW_PAGES || '/,/experiences,/experiences/kudremukh,/destinations/ka-chikkamagaluru,/tamil-nadu/destinations/shore-temple-mahabalipuram')
    .split(',').map((s) => s.trim()).filter((s) => s.startsWith('/'));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'anth-seo-edge-'));
  const env = { ...process.env }; delete env.VERCEL_AUTOMATION_BYPASS_SECRET; // the browser never sees the secret
  const port = 9700 + Math.floor(Math.random() * 200);
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', env });
  try {
    let target; for (let i = 0; i < 100 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch { /* starting */ } if (!target) await sleep(200); }
    if (!target) { warn('browser', 'browser did not start; browser checks skipped'); return; }
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const waiting = {}; const errors = [];
    const send = (method, params = {}) => new Promise((r) => { waiting[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) { waiting[d.id]?.(d.result || d); delete waiting[d.id]; return; }
      if (d.method === 'Fetch.requestPaused') {
        const headers = Object.entries(d.params.request.headers).map(([name, value]) => ({ name, value }));
        headers.push({ name: 'x-vercel-protection-bypass', value: SECRET });
        ws.send(JSON.stringify({ id: ++id, method: 'Fetch.continueRequest', params: { requestId: d.params.requestId, headers } }));
      } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails?.exception?.description?.split('\n')[0] || d.params.exceptionDetails?.text || 'exception');
      else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && (d.params.entry.url || '').startsWith(ORIGIN)) errors.push(d.params.entry.text);
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    // Only requests to the preview origin are paused and get the header.
    if (SECRET) await send('Fetch.enable', { patterns: [{ urlPattern: `${ORIGIN}/*`, requestStage: 'Request' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2.6, mobile: true });
    await send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const t = window.__seo = { cls: 0, lcp: 0 };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) t.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { t.lcp = Math.round(e.startTime); t.lcpEl = e.element ? e.element.tagName : '?'; } }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') t.fcp = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true });
      const mo = new MutationObserver(() => { if (!t.app && document.getElementById('root') && !document.querySelector('.anth-boot-splash') && document.readyState !== 'loading') t.app = Math.round(performance.now()); });
      document.addEventListener('DOMContentLoaded', () => mo.observe(document.documentElement, { childList: true, subtree: true })); })();` });
    const state = `(() => { const s = window.__seo || {}; const can = [...document.querySelectorAll('link[rel=canonical]')].map((l) => l.href);
      const robots = [...document.querySelectorAll('meta[name=robots]')].map((m) => m.content).join(', ');
      const broken = [...document.images].filter((i) => i.complete && i.currentSrc && i.naturalWidth === 0).map((i) => i.currentSrc.slice(0, 90));
      const bytes = performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0]?.transferSize || 0);
      return { title: document.title, h1: (document.querySelector('h1')?.textContent || '').trim().slice(0, 60), can, robots, overflow: document.documentElement.scrollWidth - innerWidth, broken,
        splash: !!document.querySelector('.anth-boot-splash'), fcp: s.fcp, lcp: s.lcp, lcpEl: s.lcpEl, cls: Math.round((s.cls || 0) * 1000) / 1000, app: s.app, kb: Math.round(bytes / 1024) }; })()`;
    const timings = [];
    for (const p of PAGES) {
      errors.length = 0;
      await send('Page.navigate', { url: ORIGIN + p }); await sleep(14000);
      const a = (await send('Runtime.evaluate', { expression: state, returnByValue: true })).result.value;
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const file = path.join(OUT, `phone_${p === '/' ? 'home' : p.slice(1).replace(/[^a-z0-9]+/gi, '_')}.png`);
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      await send('Page.reload', { ignoreCache: true }); await sleep(12000);
      const b = (await send('Runtime.evaluate', { expression: state, returnByValue: true })).result.value;
      const problems = [];
      if (a.splash) problems.push('loading screen still showing after 14 s');
      if (!a.h1) problems.push('no heading after the app started');
      if (a.overflow > 1) problems.push(`page is ${a.overflow}px wider than the phone screen`);
      if (a.broken.length) problems.push(`${a.broken.length} broken pictures: ${a.broken.slice(0, 3).join(', ')}`);
      if (a.can.length > 1) problems.push('two canonical links after the app started');
      if (a.can[0] && a.can[0] !== PROD + (p === '/' ? '/' : p)) problems.push(`canonical became ${a.can[0]}`);
      if (hasNoindex(a.robots)) problems.push(`page became noindex (${a.robots})`);
      if (b.title !== a.title || b.h1 !== a.h1 || b.can.join() !== a.can.join()) problems.push('refresh showed a different page');
      if (errors.length) problems.push(`${errors.length} script errors: ${errors.slice(0, 2).join(' | ')}`);
      if (problems.length) fail('phone', p, problems.join('; ')); else pass('phone', p, `renders, refresh OK, screenshot ${path.basename(file)}`);
      timings.push({ page: p, fcp_ms: a.fcp, app_visible_ms: a.app, lcp_ms: a.lcp, lcp_element: a.lcpEl, cls: a.cls, downloaded_kb: a.kb });
    }
    fs.writeFileSync(path.join(OUT, 'phone_timings.json'), JSON.stringify(timings, null, 1));
    log('\nPreview phone lab timings (one run each, 4x CPU, 1.6 Mbps / 150 ms; not Core Web Vitals):');
    for (const t of timings) log(`  ${t.page}: first paint ${t.fcp_ms} ms, app visible ${t.app_visible_ms ?? '-'} ms, LCP ${t.lcp_ms} ms (${t.lcp_element}), CLS ${t.cls}, ${t.downloaded_kb} KB`);
    try { await send('Browser.close'); } catch { /* closing */ }
  } finally {
    await new Promise((r) => setTimeout(r, 500));
    spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* locked */ }
  }
}
