/**
 * Public-site regression tests (local only — no network, no database).
 *   node scripts/test_site.mjs
 * Browser checks for the same fixes were run separately with a headless
 * Chromium against `npm run build:staging` (see the phase report).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contactChannels } from '../src/lib/contactChannels.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL: ${name}\n  ${err.message}`);
  }
}

await test('Experience card: "View Details" is a real link to the same href as the title', () => {
  const src = read('src/modules/design_team/cards/ExperienceCard.jsx');
  const links = [...src.matchAll(/<Link\s+to=\{href\}/g)];
  assert.equal(links.length, 2, 'title link + View Details link, both to={href}');
  assert.ok(!/<span[^>]*relative z-10[^>]*>\s*View Details/.test(src), 'no click-swallowing span above the overlay');
  assert.match(src, /tabIndex=\{-1\}/);
  assert.ok(!/<button[^>]*>[\s\S]{0,80}<a /.test(src) && !/<a [^>]*>[\s\S]{0,200}<a /.test(src), 'no nested interactive elements');
});

await test('Logo and brand name are one link to "/" with an accessible name', () => {
  const src = read('src/modules/design_team/header/BrandLogo.jsx');
  assert.match(src, /<Link\s+to="\/"/);
  assert.match(src, /aria-label="Anthariksha Trekkers — home"/);
  assert.match(src, /alt=""/);
});

await test('contactChannels derives every link from CMS settings and hides unset channels', () => {
  const c = contactChannels({ support_phone: '+91 91878 76375', whatsapp_phone: '+919187876375' });
  assert.equal(c.phoneHref, 'tel:+919187876375');
  assert.equal(c.phoneDisplay, '+91 91878 76375');
  assert.equal(c.whatsappHref, 'https://wa.me/919187876375');
  const none = contactChannels({ support_phone: '', whatsapp_phone: 'n/a' });
  assert.equal(none.phoneHref, null);
  assert.equal(none.whatsappHref, null);
  assert.equal(contactChannels(null).phoneHref, null);
});

await test('No component hardcodes the business number; the floating action hides it until opened', () => {
  const live = [
    'src/components/ContactUsFloat.jsx', 'src/components/ContactSection.jsx', 'src/components/BookingModal.jsx',
    'src/components/PlanTrip.jsx', 'src/components/FeaturedTreks.jsx', 'src/modules/design_team/header/navConfig.js',
    'src/app/AppRouter.jsx'
  ];
  for (const f of live) assert.ok(!/9902704361|99027 04361|9187876375|91878 76375/.test(read(f)), `${f} hardcodes the number`);
  assert.match(read('src/lib/cms.js'), /support_phone: '\+91 91878 76375'/, 'the one default lives in lib/cms.js');
  const float = read('src/components/ContactUsFloat.jsx');
  assert.match(float, /aria-expanded=\{open\}/);
  assert.match(float, /\{open && \(/);
  assert.match(float, /useContactChannels\(\)/);
  assert.match(read('src/app/AppRouter.jsx'), /<ContactUsFloat \/>/);
});

await test('Dev server: one fixed port, strictPort, both loopback addresses checked', async () => {
  const cfg = read('vite.config.js');
  assert.match(cfg, /const DEV_PORT = 5173;/);
  assert.match(cfg, /server: \{ host: '127\.0\.0\.1', port: DEV_PORT, strictPort: true/);
  assert.match(cfg, /preview: \{ host: '127\.0\.0\.1', port: PREVIEW_PORT, strictPort: true \}/);
  assert.match(cfg, /if \(command === 'serve' && !isPreview\) await assertDevPortFree\(DEV_PORT\)/);
  assert.match(cfg, /validateViteEnvironment\(\{ mode, command, env \}\)/, 'env guard still runs');
  const { assertDevPortFree } = await import('../scripts/devPortGuard.mjs');
  const net = await import('node:net');
  const srv = net.createServer();
  await new Promise((r) => srv.listen({ port: 0, host: '127.0.0.1' }, r));
  const port = srv.address().port;
  await assert.rejects(() => assertDevPortFree(port), /already in use \(127\.0\.0\.1\)/);
  await new Promise((r) => srv.close(r));
  delete globalThis.__anthDevPortChecked;
  await assertDevPortFree(port); // free again
  delete globalThis.__anthDevPortChecked;
});

await test('Vercel: SPA fallback for routes, but missing /assets files are real 404s', () => {
  // Since report 88 the catch-all rewrite is replaced by explicit route rewrites;
  // anything unmatched gets dist/404.html with a real 404 status (no soft 404s).
  const v = JSON.parse(read('vercel.json'));
  const toRe = (src) => new RegExp('^' + src
    .replace(/:[A-Za-z_]+\(([^)]*)\)/g, '($1)')
    .replace(/:[A-Za-z_]+/g, '([^/]+)') + '$');
  const rewritten = (p) => v.rewrites.some((r) => r.destination === '/app-shell' && toRe(r.source).test(p));
  for (const p of ['/about', '/contact', '/experiences/kudremukh', '/destinations/ka-chikkamagaluru', '/kerala/itineraries', '/control-room', '/control-room/bookings']) {
    assert.ok(rewritten(p), `route ${p} falls back to the app`);
  }
  // There is no /treks/... route in AppRouter (trips live at /experiences/:slug).
  for (const p of ['/assets/app.js', '/assets/missing-chunk.js', '/no-such-page', '/treks/kudremukh']) {
    assert.ok(!rewritten(p), `${p} is not rewritten (real 404)`);
  }
  assert.ok(v.headers.some((h) => h.source === '/control-room(.*)'), 'admin no-index headers kept');
});

await test('Control Room never renders a blank page when its code fails to download', () => {
  const app = read('src/App.jsx');
  assert.match(app, /class AdminLoadBoundary extends Component/);
  assert.match(app, /<AdminLoadBoundary>\s*<Suspense fallback=\{<AdminLoading \/>\}>/);
  assert.match(app, /window\.location\.reload\(\)/);
});

await test('Local origin: 127.0.0.1 bind, localhost URL, other host names redirected, dev uses staging', async () => {
  const cfg = read('vite.config.js');
  assert.match(cfg, /server: \{ host: '127\.0\.0\.1', port: DEV_PORT, strictPort: true, open: canonicalLocalOrigin\(DEV_PORT\) \+ '\/' \}/);
  assert.match(cfg, /plugins: \[react\(\), devOriginPlugin\(DEV_PORT\), sitemapPlugin\(\)\]/);
  assert.ok(!/host: (true|'0\.0\.0\.0'|'::')/.test(cfg), 'not exposed to the network');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.dev, 'vite --mode staging', 'local dev never targets production by default');
  const { devOriginPlugin } = await import('../scripts/devOrigin.mjs');
  const plugin = devOriginPlugin(5173);
  assert.equal(plugin.apply, 'serve');
  let mw;
  plugin.configureServer({ middlewares: { use: (f) => { mw = f; } }, httpServer: null, config: { logger: { info() {} } } });
  const call = (host, url) => {
    const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, end() { this.ended = true; } };
    let passed = false;
    mw({ headers: { host }, url }, res, () => { passed = true; });
    return { passed, res };
  };
  assert.equal(call('localhost:5173', '/control-room').passed, true);
  const r = call('127.0.0.1:5173', '/login?mode=recovery&code=x');
  assert.equal(r.passed, false);
  assert.equal(r.res.statusCode, 307);
  assert.equal(r.res.headers.Location, 'http://localhost:5173/login?mode=recovery&code=x');
  assert.equal(call('[::1]:5173', '/').res.headers.Location, 'http://localhost:5173/');
});

await test('Legal: four policy routes, legacy /refund-policy redirect, footer links and Cookie Settings', () => {
  const router = read('src/app/AppRouter.jsx');
  for (const r of ['privacy-policy', 'terms-and-conditions', 'cancellation-refund-policy', 'cookie-policy']) {
    assert.match(router, new RegExp(`<Route path="${r}" element=\\{<\\w+Page />\\} />`), r);
  }
  assert.match(router, /<Route path="refund-policy" element=\{<Navigate to="\/cancellation-refund-policy" replace \/>\} \/>/);
  const footer = read('src/modules/design_team/footer/MainFooter.jsx');
  for (const r of ['/privacy-policy', '/terms-and-conditions', '/cancellation-refund-policy', '/cookie-policy']) {
    assert.ok(footer.includes(`<Link to="${r}"`), `footer links ${r}`);
  }
  assert.match(footer, /onClick=\{openCookieSettings\}[\s\S]{0,200}Cookie Settings/);
  const cfg = read('src/config/complianceConfig.js');
  assert.match(cfg, /path: '\/cancellation-refund-policy'/);
});

await test('Legal: versioned pages are never replaced by CMS seed text; popup never restates fees', () => {
  const layout = read('src/modules/legal/LegalDocumentLayout.jsx');
  assert.ok(!/legalDocsByKind|<Markdown/.test(layout), 'no CMS override in the layout');
  assert.match(layout, /Effective date: \{POLICY_VERSIONS\.effectiveDateDisplay\}/);
  assert.match(layout, /Last updated: \{POLICY_VERSIONS\.lastUpdatedDisplay\}/);
  const modal = read('src/components/TermsModal.jsx');
  assert.ok(!/\d+\s*%/.test(modal), 'no percentages in the popup fallback');
  assert.match(modal, /supabaseEnabled && !VERSIONED_KINDS\.has\(kind\)/);
});

await test('Legal: no invented cancellation fees; refund maths only runs on approved values', async () => {
  const m = await import('../src/config/cancellationPolicy.js');
  assert.equal(m.CANCELLATION_POLICY.approved, false);
  assert.deepEqual(m.CANCELLATION_POLICY.tiers.map((t) => t.key), ['gt7', '4to7', '2to3', 'lt48h', 'noshow']);
  for (const t of m.CANCELLATION_POLICY.tiers) {
    assert.equal(t.chargePercent, null, `${t.key} must stay unset until the owner approves it`);
    assert.equal(m.chargeLabel(t), '[CONFIGURABLE FEE]');
    assert.equal(m.computeRefundPaise({ amountPaidPaise: 400000, trekFeePaise: 400000, tierKey: t.key }), null);
  }
  const demo = { tiers: [{ key: 'x', chargePercent: 25 }, { key: 'bad', chargePercent: 140 }] };
  assert.equal(m.computeRefundPaise({ amountPaidPaise: 400000, trekFeePaise: 400000, tierKey: 'x', nonRecoverablePaise: 50000 }, demo), 250000);
  assert.equal(m.computeRefundPaise({ amountPaidPaise: 100000, trekFeePaise: 400000, tierKey: 'x', nonRecoverablePaise: 50000 }, demo), 0, 'never below zero');
  assert.equal(m.computeRefundPaise({ amountPaidPaise: 400000, trekFeePaise: 400000, tierKey: 'bad' }, demo), null, 'invalid percent rejected');
  const pages = read('src/modules/legal/LegalPages.jsx');
  assert.ok(!/\b\d{1,3}\s?%/.test(pages), 'no hard-coded percentages in the policy text');
  assert.ok(!/@gmail\.com/i.test(pages + read('src/config/complianceConfig.js')), 'no personal mailbox in public policy files');
});

await test('Legal: booking requires an unticked Terms + Cancellation acceptance and records the versions', () => {
  const bm = read('src/components/BookingModal.jsx');
  assert.match(bm, /const \[policyAccepted, setPolicyAccepted\] = useState\(false\);/);
  assert.match(bm, /setPolicyAccepted\(false\);\s*setRequestId\(makeRequestId\(\)\);/, 'reset every time the form opens');
  assert.match(bm, /if \(!policyAccepted\) next\.policy =/);
  assert.match(bm, /checked=\{policyAccepted\}/);
  assert.match(bm, /to="\/terms-and-conditions"[\s\S]{0,300}to="\/cancellation-refund-policy"/);
  assert.match(bm, /document_type: 'refund', document_version: POLICY_VERSIONS\.refund, source: 'booking'/);
  // The modal now also asks for a separate Privacy Notice acknowledgement: same rules.
  assert.match(bm, /const \[privacyAccepted, setPrivacyAccepted\] = useState\(false\);/, 'privacy acknowledgement starts unticked');
  assert.match(bm, /setRequestId\(makeRequestId\(\)\);\s*setPrivacyAccepted\(false\);/, 'privacy acknowledgement reset every time the form opens');
  assert.match(bm, /if \(!privacyAccepted\) next\.privacyAccepted =/);
  assert.match(bm, /checked=\{privacyAccepted\}/);
  assert.match(bm, /document_type: 'privacy', document_version: POLICY_VERSIONS\.privacy, source: 'booking'/);
  assert.match(bm, /await recordLegalAcceptances\(user, \[[\s\S]{0,400}\]\);\s*const res = await submitCustomerEnquiry\(/, 'acceptances recorded before the enquiry is sent');
  // Registration (on /register and in the booking sign-in modal) is the shared CustomerAuthPanel.
  const acc = read('src/components/auth/CustomerAuthPanel.jsx');
  assert.match(acc, /const \[legalAccepted, setLegalAccepted\] = useState\(false\);/, 'registration acceptance starts unticked');
  assert.match(acc, /promotional_emails: false, trekking_offers: false, travel_updates: false, newsletters: false/, 'marketing separate and off');
  assert.match(read('src/modules/design_team/pages/AccountPages.jsx'), /<CustomerAuthPanel[\s>]/, '/register uses the shared panel');
});

await test('Legal: no analytics or marketing trackers; optional categories default off and can be withdrawn', async () => {
  const sources = [read('index.html'), read('package.json'), read('vercel.json')];
  for (const f of ['src/main.jsx', 'src/app/AppRouter.jsx', 'src/lib/consent.js']) sources.push(read(f));
  const all = sources.join('\n');
  for (const t of ['googletagmanager', 'gtag(', 'fbq(', 'connect.facebook.net', 'posthog', 'google-analytics', 'clarity.ms', 'hotjar']) {
    assert.ok(!all.toLowerCase().includes(t), `no ${t}`);
  }
  const csp = JSON.parse(read('vercel.json')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  // Security audit SEC-07 removed 'unsafe-inline'; scripts remain first-party only.
  assert.match(csp, /script-src 'self';/, 'no third-party script hosts allowed');
  const core = await import('../src/lib/consentCore.js');
  const rej = core.buildConsentRecord({ functional: true, analytics: true }, 'reject_optional', 'v2');
  assert.deepEqual([rej.functional, rej.analytics, rej.marketing], [false, false, false]);
  const w = core.normalizeConsent({ ...core.buildConsentRecord({}, 'accept_all', 'v2'), action: 'withdraw' }, 'v2');
  assert.deepEqual([w.functional, w.analytics, w.marketing], [false, false, false]);
  assert.equal(core.categoryAllowed(null, 'analytics'), false, 'nothing optional before a choice');
  assert.equal(core.normalizeConsent(core.buildConsentRecord({}, 'accept_all', 'old'), 'v2'), null, 'new policy version asks again');
  const banner = read('src/components/CookieConsent.jsx');
  for (const label of ['Accept all', 'Reject non-essential', 'Customize', 'Save Preferences']) assert.ok(banner.includes(label), label);
  const contact = read('src/components/ContactSection.jsx');
  assert.match(contact, /\{hasFunctional \? \(\s*<iframe/, 'map iframe only after Functional consent');
});

await test('Theme Studio: 11 presets incl. Pongal; originals keep their identity', async () => {
  const t = await import('../src/lib/themeCore.js');
  const slugs = t.THEME_PRESETS.map((p) => p.slug);
  for (const s of ['forest-standard', 'diwali-festival', 'christmas-winter', 'new-year-dawn', 'independence-day', 'republic-day', 'monsoon-treks', 'summer-meadows', 'winter-cloud-sea', 'anniversary-special', 'pongal']) {
    assert.ok(slugs.includes(s), s);
  }
  assert.equal(t.THEME_PRESETS.length, 11);
  const pongal = t.presetBySlug('pongal');
  assert.equal(pongal.name, 'Pongal Harvest Celebration');
  assert.equal(pongal.occasion, 'pongal');
  assert.equal(t.presetBySlug('christmas-winter').name, 'Christmas Pine & Mist');
  assert.deepEqual(t.presetBySlug('diwali-festival').tokens, { primary: '#1A241E', accent: '#C96A1E', surface: '#FDF8F1', sand: '#F7E7CE' });
});

await test('Theme Studio: tokens drive every brand shade; default = exact Forest values; contrast protected', async () => {
  const t = await import('../src/lib/themeCore.js');
  const def = t.themeCssVariables(t.DEFAULT_THEME).vars;
  assert.equal(def['--anth-c-forest-950'], '12 24 19');
  assert.equal(def['--anth-c-mountain-100'], '226 235 228');
  assert.equal(def['--anth-forest-900'], '#14251E');
  for (const p of t.THEME_PRESETS) {
    const { vars } = t.themeCssVariables(p);
    for (const name of [...t.BASE_VARIABLES, ...t.DERIVED_VARIABLES]) assert.ok(vars[name], `${p.slug} sets ${name}`);
    assert.ok(t.contrastRatio(vars['--anth-mountain-600'], '#FFFFFF') >= 4.5, `${p.slug} accent text contrast`);
    assert.ok(t.contrastRatio(vars['--anth-forest-900'], '#FFFFFF') >= 7, `${p.slug} primary contrast`);
    assert.ok(t.contrastRatio(vars['--anth-mist-50'], '#18201D') >= 12, `${p.slug} surface contrast`);
  }
  const christmas = t.themeCssVariables(t.presetBySlug('christmas-winter')).vars;
  assert.notEqual(christmas['--anth-c-forest-950'], def['--anth-c-forest-950'], 'derived shades follow the theme');
  const tw = read('tailwind.config.js');
  for (const v of ['forest-950', 'forest-800', 'forest-700', 'mountain-700', 'mountain-500', 'mountain-100', 'mountain-50', 'sand-50', 'sand-200', 'surface-green']) {
    assert.ok(tw.includes(`rgb(var(--anth-c-${v},`), `tailwind ${v} is a theme token`);
  }
  const css = read('src/index.css');
  assert.match(css, /--anth-c-forest-950: 12 24 19;/);
  assert.match(css, /::selection \{ background: var\(--anth-mountain-600/);
});

await test('Theme Studio: CSS sanitiser is an allow-list and blocks every injection vector', async () => {
  const { sanitizeThemeCss } = await import('../src/lib/themeCore.js');
  const ok = sanitizeThemeCss(':root { --anth-radius: 18px; } .btn-primary, h1 { color: #A63A3A; border-radius: 12px; }');
  assert.equal(ok.valid, true);
  assert.ok(ok.css.split('\n').every((l) => l.startsWith('body.public-site')), 'every rule scoped to the public site');
  for (const bad of [
    '<script>alert(1)</script>', 'a{background:url(https://evil.example/x.png)}', '@import "x.css";',
    'a{width:expression(alert(1))}', 'a{color:java/**/script:alert(1)}', 'a{color:red;behavior:url(x.htc)}',
    'a{-moz-binding:url(x)}', 'a{display:none}', 'a{position:fixed}', 'a{content:"x"}', '.cookie-banner{color:red}',
    '#admin{color:red}', 'a{color:red}}b{', 'a{color:attr(data-x)}', 'a{color:\\72 ed}', '@media (min-width:1px){a{color:red}}',
    'a > b{color:red}', 'a{color:red'
  ]) {
    assert.equal(sanitizeThemeCss(bad).valid, false, `blocked: ${bad}`);
  }
  assert.equal(sanitizeThemeCss('x'.repeat(9000)).valid, false, 'size limit');
});

await test('Theme Studio: uploads validated by extension, MIME, size and content; JSON never executes', async () => {
  const t = await import('../src/lib/themeCore.js');
  const f = (name, type, size = 100) => ({ name, type, size });
  assert.equal(t.validateThemeUploadFile(f('theme.json', 'application/json')).kind, 'json');
  assert.equal(t.validateThemeUploadFile(f('theme.css', 'text/css')).kind, 'css');
  assert.equal(t.validateThemeUploadFile(f('hero.webp', 'image/webp')).kind, 'image');
  for (const bad of [f('x.js', 'text/javascript'), f('x.css.js', 'text/javascript'), f('x.svg', 'image/svg+xml'), f('x.html', 'text/html'),
    f('x.png', 'text/css'), f('x.css', 'image/png'), f('x.json', 'application/json', 70000), f('x.webp', 'image/webp', 6 * 1024 * 1024), f('x.css', 'text/css', 0), f('x.woff2', 'font/woff2')]) {
    assert.equal(t.validateThemeUploadFile(bad).ok, false, `${bad.name} ${bad.type} ${bad.size}`);
  }
  const good = t.parseThemeJson(JSON.stringify({ name: 'Pongal 2027', tokens: { primary: '#1F3A1E', accent: '#A8502A', surface: '#FFF9EE', sand: '#F5E2B0' }, css: ':root{--anth-radius:16px}' }));
  assert.equal(good.ok, true);
  assert.equal(good.data.tokens.accent, '#A8502A');
  assert.match(good.data.css, /^body\.public-site/);
  for (const bad of ['{"tokens":{"primary":"red"}}', '{"onload":"x"}', '{"__proto__":{"x":1}}', '[1,2]', 'not json', '{"css":"a{background:url(x)}"}', '{"name":"<script>alert(1)</script>"}']) {
    assert.equal(t.parseThemeJson(bad).ok, false, bad);
  }
});

await test('Theme Studio: one theme at a time; schedules start, expire and never overlap', async () => {
  const t = await import('../src/lib/themeCore.js');
  const tok = (s) => t.presetBySlug(s).tokens;
  const rows = [
    { slug: 'forest-standard', status: 'active', is_active: true, tokens: tok('forest-standard'), activated_at: '2026-11-30T00:00:00Z' },
    { slug: 'christmas-winter', status: 'scheduled', is_active: false, tokens: tok('christmas-winter'), starts_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-27T00:00:00Z' },
    { slug: 'pongal', status: 'scheduled', is_active: false, tokens: tok('pongal'), starts_at: '2027-01-13T00:00:00Z', ends_at: '2027-01-17T00:00:00Z' }
  ];
  const at = (iso) => t.resolveEffectiveTheme(rows, Date.parse(iso));
  assert.equal(at('2026-12-01T00:00:00Z').row.slug, 'forest-standard');
  assert.equal(at('2026-12-24T00:00:00Z').row.slug, 'christmas-winter', 'schedule starts on its own');
  assert.equal(at('2026-12-24T00:00:00Z').nextChangeAt, Date.parse('2026-12-27T00:00:00Z'));
  assert.equal(at('2026-12-28T00:00:00Z').row.slug, 'forest-standard', 'expiry restores the default/live theme');
  assert.equal(at('2027-01-14T00:00:00Z').row.slug, 'pongal');
  const later = [...rows, { slug: 'diwali-festival', status: 'active', is_active: true, tokens: tok('diwali-festival'), activated_at: '2026-12-22T00:00:00Z' }];
  assert.equal(t.resolveEffectiveTheme(later, Date.parse('2026-12-23T00:00:00Z')).row.slug, 'diwali-festival', 'a later activation wins');
  assert.equal(t.resolveEffectiveTheme([], Date.now()).row, null, 'nothing live → built-in Forest Standard');
  assert.equal(t.resolveEffectiveTheme([{ ...rows[0], tokens: { primary: 'red' } }]).row, null, 'invalid tokens are never applied');
  const now = Date.parse('2026-12-01T00:00:00Z');
  assert.match(t.validateScheduleWindow({ slug: 'new-year-dawn', startsAt: '2026-12-26T00:00:00Z', endsAt: '2027-01-02T00:00:00Z', scheduled: rows, now })[0], /Overlaps/);
  assert.match(t.validateScheduleWindow({ slug: 'x', startsAt: '2026-12-10T00:00:00Z', endsAt: '2026-12-09T00:00:00Z', scheduled: [], now })[0], /after Schedule Start/);
  assert.match(t.validateScheduleWindow({ slug: 'x', startsAt: '2026-11-01T00:00:00Z', endsAt: '2026-11-02T00:00:00Z', scheduled: [], now }).join(' '), /past/);
  assert.deepEqual(t.validateScheduleWindow({ slug: 'christmas-winter', startsAt: '2026-12-19T00:00:00Z', endsAt: '2026-12-27T00:00:00Z', scheduled: rows, now }), [], 'rescheduling itself is not a conflict');
  assert.equal(t.readPreview(JSON.stringify({ theme: { slug: 'pongal', name: 'P', tokens: tok('pongal') }, expiresAt: Date.now() - 1 })), null, 'expired preview ignored');
  assert.equal(t.readPreview(JSON.stringify({ theme: { slug: 'pongal', name: 'P', tokens: tok('pongal') }, expiresAt: Date.now() + 60000 })).slug, 'pongal');
});

await test('Theme Studio UI: drafts, preview, schedule, activate and rollback use the right paths', () => {
  const ui = read('src/admin/modules/ThemeStudioView.jsx');
  assert.ok(!/repository\.(upsert|update|insert)\('site_themes'/.test(ui), 'never writes site_themes directly');
  assert.match(ui, /repository\.upsert\('site_theme_drafts'/);
  for (const rpc of ['admin_activate_site_theme', 'admin_schedule_site_theme', 'admin_rollback_site_theme', 'admin_cancel_site_theme_schedule']) assert.ok(ui.includes(`'${rpc}'`), rpc);
  assert.match(ui, /stepUp\('theme_activation'\)[\s\S]{0,200}admin_activate_site_theme/, 'activation requires step-up first');
  assert.match(ui, /storeThemePreview\(\{ slug: form\.slug, \.\.\.payload \}, PREVIEW_TTL_MS\)/, 'preview is local to this browser');
  for (const label of ['Theme Title', 'Occasion Banner Message', 'Schedule Start', 'Expiration End', 'Sanitized Optional CSS Overrides', 'Upload Validated Theme Asset (.json / .css / image)', 'Live Session Preview', 'Activate Live (Step-Up)', 'Rollback Default', 'Save Draft']) {
    assert.ok(ui.includes(label), label);
  }
  const rt = read('src/lib/theme.js');
  assert.match(rt, /resolveEffectiveTheme\(rows, clock\)/);
  assert.match(rt, /styleTag\.textContent = check\.css/, 'CSS injected as text only');
  assert.ok(!/innerHTML|dangerouslySetInnerHTML/.test(rt + ui), 'no HTML injection');
  assert.match(read('src/modules/legal/LegalPages.jsx'), /anth-admin-\* \(staff only\)/, 'preview key covered by the cookie policy row');
});

await test('Social links: one source of truth, safe URLs only, disabled links stay hidden', async () => {
  const s = await import('../src/lib/socialLinks.js');
  assert.equal(s.validateSocialUrl('https://www.instagram.com/anthariksha_trekkers/', 'instagram').ok, true);
  assert.equal(s.validateSocialUrl('tel:+918309047822', 'phone').ok, true);
  assert.equal(s.validateSocialUrl('mailto:hello@example.com', 'email').ok, true);
  assert.match(s.validateSocialUrl('https://wa.me/8309047822', 'whatsapp').warning, /country code/);
  for (const [url, p] of [['javascript:alert(1)', 'website'], ['JaVaScRiPt:alert(1)', 'instagram'], ['data:text/html,<b>', 'website'], ['http://instagram.com/x', 'instagram'],
    ['//evil.example', 'website'], ['https://evil.example/instagram.com', 'instagram'], ['https://instagram.com.evil.example/', 'instagram'], ['https://user:pw@instagram.com/', 'instagram'],
    ['https://instagram.com/a b', 'instagram'], ['https://x.com/"onmouseover=', 'twitter'], ['vbscript:x', 'website'], ['tel:abc', 'phone'], ['', 'website']]) {
    assert.equal(s.validateSocialUrl(url, p).ok, false, `${p}: ${url}`);
  }
  const rows = [
    { id: 'a', platform: 'instagram', label: 'Instagram', url: 'https://instagram.com/x', is_active: true, display_order: 20 },
    { id: 'b', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@x', is_active: false, display_order: 10 },
    { id: 'c', platform: 'website', label: 'Bad', url: 'javascript:alert(1)', is_active: true, display_order: 5 },
    { id: 'd', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/x', icon_key: 'globe', is_active: true, display_order: 1 }
  ];
  assert.deepEqual(s.publicSocialLinks(rows).map((l) => l.platform), ['facebook', 'instagram'], 'sorted, hidden and unsafe rows skipped');
  assert.equal(s.publicSocialLinks(rows)[0].icon, 'globe');
  assert.deepEqual(s.publicSocialLinks([{ ...rows[0], is_active: false }]), [], 'all disabled → nothing shown (no fallback)');
  const working = s.renumber([{ ...rows[3] }, { ...rows[0], url: 'https://instagram.com/new' }, { tempId: 't1', platform: 'linkedin', label: 'LinkedIn', url: 'https://linkedin.com/company/x', is_active: true }]);
  const diff = s.diffSocialLinks(rows, working);
  assert.deepEqual(diff.deletes.sort(), ['b', 'c']);
  assert.equal(diff.inserts.length, 1);
  assert.deepEqual(diff.updates.find((u) => u.id === 'a').patch, { url: 'https://instagram.com/new' }, 'only changed fields are written');
  assert.deepEqual(diff.updates.find((u) => u.id === 'd').patch, { display_order: 10 });
  assert.equal(s.validateSocialLink({ platform: 'instagram', label: '', url: 'https://instagram.com/x', display_order: 1 }).ok, false, 'label required');

  const footer = read('src/modules/design_team/footer/MainFooter.jsx');
  assert.match(footer, /useSocialLinks\(\)/);
  assert.ok(!/STATIC_LINKS|from\('social_links'\)/.test(footer), 'footer has no private copy of the links');
  assert.match(read('src/modules/design_team/header/MainHeader.jsx'), /findSocialLink\(useSocialLinks\(\), 'instagram'\)/);
  const editor = read('src/admin/editors/SocialLinksEditor.jsx');
  assert.match(editor, /diffSocialLinks\(original, working\)/);
  assert.match(editor, /announceSocialLinksChanged\(\)/);
  assert.match(editor, /await load\(\);/, 'reloads from the database after publishing');
});

await test('Trek guidelines: per-trek sets, validated lists, other treks untouched', async () => {
  const g = await import('../src/lib/trekGuidelinesCore.js');
  const v = g.validateGuidelineSet({ intro_note: '', dos: ['Carry water', 'carry  WATER'], donts: ['', 'No litter'] });
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => /duplicates/.test(e.message)), 'duplicate detected (case/space-insensitive)');
  assert.ok(v.errors.some((e) => /empty/.test(e.message)), 'blank entry detected');
  assert.equal(g.validateGuidelineSet({ dos: [], donts: [] }, { forPublish: true }).ok, false, 'publishing needs at least one entry');
  assert.equal(g.validateGuidelineSet({ dos: ['<img src=x onerror=alert(1)>'], donts: [] }).ok, false, 'plain text only');
  assert.deepEqual(g.moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  const general = { intro_note: 'Lunch boxes', dos: ['General do'], donts: ['General dont'] };
  const kud = { trek_id: 'kudremukh', intro_note: null, dos: ['Kudremukh do'], donts: [] };
  assert.equal(g.effectiveGuidelines({ published: kud, general, fallback: general }).scope, 'trek');
  assert.equal(g.effectiveGuidelines({ published: kud, general, fallback: general }).intro_note, 'Lunch boxes', 'general note kept');
  assert.equal(g.effectiveGuidelines({ published: null, general, fallback: general }).scope, 'general', 'treks without a set show the general list');

  const pub = read('src/components/TrekGuidelines.jsx');
  assert.match(pub, /\.eq\('trek_id', trekId\)\s*\.eq\('state', 'published'\)/, 'public reads only the published set of this trek');
  assert.match(read('src/components/FeaturedTreks.jsx'), /<TrekGuidelines trekId=\{trek\.id\} trekName=\{trek\.name\} \/>/);
  assert.match(read('src/components/BookingModal.jsx'), /<TrekGuidelinesSummary trekId=\{trek\.id\} trekName=\{trek\.name\} \/>/);
  const ed = read('src/admin/editors/TrekGuidelinesEditor.jsx');
  assert.match(ed, /\{ trek_id: trek\.id, state: 'draft', \.\.\.value \}, \{ onConflict: 'trek_id,state' \}/);
  assert.match(ed, /\{ trek_id: trek\.id, state: 'published', \.\.\.value \}, \{ onConflict: 'trek_id,state' \}/);
  assert.ok(!/repository\.(update|upsert|insert|remove)\('treks'/.test(ed), 'never writes trek records');
});

await test('Step 20 SQL: additive, RLS-protected, step-up RPCs, no trek data changes', () => {
  const sql = read('ANTHARIKSHA_STAGING_SQL/20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql');
  assert.match(sql, /^-- TARGET\s+: Anthariksha Trekkers STAGING ONLY/m);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  const body = sql.replace(/^--.*$/gm, '');
  assert.ok(!/\bdrop\s+table\b/i.test(body), 'no table drops outside the commented rollback');
  assert.ok(!/\b(delete\s+from|truncate|update)\s+public\.treks\b/i.test(body), 'trek rows untouched');
  assert.ok(!/\bdelete\s+from\b/i.test(body), 'no row deletes');
  assert.match(body, /count\(\*\) from public\.treks\) <> 28/);
  assert.match(body, /create unique index if not exists site_themes_single_active_idx/);
  assert.match(body, /drop policy if exists site_themes_super_write/);
  for (const fn of ['admin_activate_site_theme', 'admin_schedule_site_theme', 'admin_cancel_site_theme_schedule', 'admin_rollback_site_theme']) {
    const def = body.slice(body.indexOf(`create or replace function public.${fn}(`));
    assert.match(def.slice(0, def.indexOf('$$;')), /perform public\._require_admin_step_up\(\);/, `${fn} requires step-up`);
    assert.match(body, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon;`), `${fn} not callable by anon`);
  }
  assert.match(body, /security definer\s+set search_path = pg_catalog, pg_temp/);
  assert.match(body, /create policy tgs_public_read on public\.trek_guideline_sets\s+for select using \(state = 'published'\)/);
  assert.match(body, /references public\.treks\(id\)/);
  assert.match(body, /unique \(trek_id, state\)/);
  assert.match(body, /social_links_url_safe check/);
  assert.ok(!/service_role_key|eyJhbGci/i.test(sql), 'no secrets');
});

await test('Theme flash: cached public theme applied before first render, re-validated, no inline script', async () => {
  const t = await import('../src/lib/themeCore.js');
  const now = Date.parse('2026-12-24T00:00:00Z');
  const rows = [{ slug: 'christmas-winter', status: 'active', is_active: true, tokens: t.presetBySlug('christmas-winter').tokens, activated_at: '2026-12-20T00:00:00Z', secret: 'x' }];
  const raw = t.serializeThemeCache(rows, now);
  const back = t.readThemeCache(raw, now + 1000);
  assert.equal(back.length, 1);
  assert.equal(back[0].slug, 'christmas-winter');
  assert.ok(!('secret' in back[0]), 'only public theme fields are cached');
  assert.deepEqual(t.readThemeCache(raw, now + t.THEME_CACHE_MAX_AGE_MS + 1), [], 'stale cache ignored');
  assert.deepEqual(t.readThemeCache(t.serializeThemeCache(rows, now + 3600000), now), [], 'future-dated cache ignored');
  for (const bad of ['{', 'null', '[]', JSON.stringify({ v: 2, savedAt: now, rows }), JSON.stringify({ v: 1, savedAt: now, rows: 'x' }),
    JSON.stringify({ v: 1, savedAt: now, rows: Array(21).fill(rows[0]) })]) {
    assert.deepEqual(t.readThemeCache(bad, now), [], `rejects ${bad.slice(0, 30)}`);
  }
  const expired = [{ ...rows[0], ends_at: '2026-12-23T00:00:00Z' }];
  assert.equal(t.resolveEffectiveTheme(t.readThemeCache(t.serializeThemeCache(expired, now), now), now).row, null, 'an expired cached theme is not applied');
  const tampered = [{ ...rows[0], tokens: { primary: 'url(x)', accent: '#000000', surface: '#ffffff', sand: '#ffffff' } }];
  assert.equal(t.resolveEffectiveTheme(t.readThemeCache(t.serializeThemeCache(tampered, now), now), now).row, null, 'tampered tokens are never applied');

  const main = read('src/main.jsx');
  assert.match(main, /bootstrapThemeFromCache\(\);[\s\S]*ReactDOM\.createRoot/, 'bootstrap runs before the first render');
  assert.match(main, /antariksha-control-panel\|control-room/, 'admin panel skipped');
  const rt = read('src/lib/theme.js');
  assert.match(rt, /useState\(\(\) => \(typeof window === 'undefined' \? \[\] : readCachedRows\(\)\)\)/, 'provider starts from the cache (no flip back)');
  assert.match(rt, /writeCachedRows\(data\)/);
  assert.ok(!/<script>/i.test(read('index.html').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')), 'no inline executable script added to index.html');
  assert.match(read('src/modules/legal/LegalPages.jsx'), /'anth-theme-cache', 'Local storage'/, 'cache key listed in the Cookie Policy');
});

await test('Step 22 SQL: dual-approval activation records time/actor, needs step-up, keeps other branches', () => {
  const sql = read('ANTHARIKSHA_STAGING_SQL/22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql');
  const s05 = read('ANTHARIKSHA_STAGING_SQL/05_STAGE6_ADMIN_MIGRATION.sql').replace(/\r\n/g, '\n');
  assert.match(sql, /^-- TARGET\s+: Anthariksha Trekkers STAGING ONLY/m);
  assert.match(sql, /^-- STATUS\s+: PREPARED, NOT EXECUTED/m);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  const body = sql.replace(/^--.*$/gm, '');
  assert.ok(!/\b(delete\s+from|truncate|drop\s+table)\b/i.test(body), 'no row deletes or drops');
  assert.ok(!/\b(update|insert\s+into)\s+public\.treks\b/i.test(body.split("when 'treks' then")[0]), 'no trek writes outside the copied Stage 6 branch');
  const helper = body.slice(body.indexOf('create or replace function public._apply_approved_site_theme('));
  const hdef = helper.slice(0, helper.indexOf('$$;'));
  assert.match(hdef, /perform public\._require_admin_step_up\(\);/);
  assert.match(hdef, /perform public\._validate_theme_payload\(v_p\);/);
  assert.match(hdef, /pg_advisory_xact_lock\(hashtext\('anth_site_themes_live'\)\)/);
  assert.match(hdef, /activated_at = now\(\), activated_by = v_uid/);
  assert.match(hdef, /starts_at = null, ends_at = null/);
  assert.match(body, /revoke all on function public\._apply_approved_site_theme\(text, jsonb\) from public, anon, authenticated;/);
  // Every non-theme branch is byte-identical to step 05.
  const branch = (txt, name) => { const a = txt.indexOf(`    when '${name}' then`); const b = txt.indexOf('    when ', a + 10); return txt.slice(a, b < 0 ? undefined : b); };
  const fn22 = body.slice(body.indexOf('create or replace function public.fn_apply_revision_payload('));
  const fn05 = s05.slice(s05.indexOf('create or replace function public.fn_apply_revision_payload('));
  for (const name of ['visual_page', 'site_settings']) assert.equal(branch(fn22, name), branch(fn05, name), `${name} branch unchanged`);
  const tail = (txt) => txt.slice(txt.indexOf("    when 'treks' then"), txt.indexOf('revoke all on function public.fn_apply_revision_payload'));
  assert.equal(tail(fn22).trimEnd(), tail(fn05).trimEnd(), 'treks branch and function end unchanged');
  assert.ok(!/Invalid site_theme payload: name and tokens object required/.test(fn22.slice(0, fn22.indexOf('$$;'))), 'old theme branch removed');
  assert.ok(!/service_role_key|eyJhbGci/i.test(sql), 'no secrets');
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
