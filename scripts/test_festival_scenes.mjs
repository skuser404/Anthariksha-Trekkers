/**
 * Festival design + Theme Studio rendering tests (no browser, no database).
 *
 *   node scripts/test_festival_scenes.mjs        (npm run test:festival)
 *
 * A. Contrast — for every festival design: hero text reaches 4.5:1 on every
 *    backdrop sample (desktop scene and phone/tablet sky), the headline accent
 *    3:1 (large text), the hero chips 4.5:1, and the contrast-protected
 *    festival palette keeps white text readable on header, buttons, band and
 *    ribbon. Catalogue themes with their own palette are checked too.
 * B. Coverage — every key a recipe names has a renderer (sky, sun/moon, far
 *    ridges, middle ground, ground, garlands, props, band and footer art,
 *    ribbon and category icons, particles) and every category card links to a
 *    real route of src/app/AppRouter.jsx.
 * C. Rendering — the artwork and the festival hero are server-rendered with
 *    react-dom/server for every design in each hero layout and the phone /
 *    tablet stage, plus garlands, band art, footer art, icons and particles:
 *    nothing throws, no NaN / undefined in the markup, every recipe prop is
 *    placed inside the scene.
 * D. Theme Studio — the live-mode panel (loading / step 41 missing /
 *    automatic / manual / paused, super admin and other roles), the calendar
 *    entry editor, the upcoming-events list, the festival fields and the whole
 *    Studio view render; the IST date helpers round-trip.
 *
 * The JSX modules are bundled with esbuild (already installed with Vite) into
 * node_modules/.cache (git-ignored). Network, Supabase and the admin session
 * are replaced by inert stubs; nothing is sent anywhere.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.cwd());
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
    failed += 1;
  }
}

const designsMod = await import('../src/lib/festivalDesigns.js');
const core = await import('../src/lib/themeCore.js');
const colours = await import('../src/modules/themes/festival/sceneColours.js');
const { mix } = await import('../src/modules/themes/festival/shared.js');
const { FESTIVAL_DESIGNS, FESTIVAL_DESIGN_IDS } = designsMod;
const { contrastRatio } = colours;

// ── Bundle the JSX modules once ─────────────────────────────────────────────
const STUBS = [
  [/[\\/]services[\\/]platform[\\/]platformClient\.js$/, `
    const empty = async () => ({ data: [], error: null });
    export const platformClient = {
      repository: { list: empty, rpc: async () => null, upsert: async () => [], insert: async () => null, update: async () => null },
      storage: { uploadImage: async () => ({}) }
    };`],
  [/[\\/]admin[\\/]adminSessionContext\.jsx$/, `
    export function useAdminControl() {
      return { user: null, roleKey: globalThis.__ANTH_TEST_ROLE || 'super_admin', canMutate: () => true, requestStepUp: async () => ({}) };
    }`],
  [/[\\/]lib[\\/]supabase\.js$/, 'export const supabase = null; export const supabaseEnabled = false;'],
  [/[\\/]AdventureSearchPanel\.jsx$/, 'export default function AdventureSearchPanel() { return null; }']
];
const stubPlugin = {
  name: 'anth-test-stubs',
  setup(build) {
    build.onResolve({ filter: /^\./ }, (args) => {
      const abs = path.resolve(args.resolveDir, args.path);
      const hit = STUBS.findIndex(([re]) => re.test(abs));
      return hit >= 0 ? { path: abs, namespace: 'anth-stub', pluginData: hit } : undefined;
    });
    build.onLoad({ filter: /.*/, namespace: 'anth-stub' }, (args) => ({ contents: STUBS[args.pluginData][1], loader: 'js' }));
  }
};
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-festival-test');
fs.mkdirSync(cacheDir, { recursive: true });
const outfile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
const esbuild = await import('esbuild');
await esbuild.build({
  stdin: {
    contents: [
      "export { default as FestivalSceneArt, placeProps } from './src/modules/themes/FestivalScene.jsx';",
      "export { default as FestivalSceneHero } from './src/modules/themes/FestivalSceneHero.jsx';",
      "export * as layers from './src/modules/themes/festival/layers.jsx';",
      "export * as ornaments from './src/modules/themes/festival/ornaments.jsx';",
      "export { PROPS } from './src/modules/themes/festival/props.jsx';",
      "export * as panels from './src/admin/modules/ThemeAutomationPanels.jsx';",
      "export { default as ThemeStudioView } from './src/admin/modules/ThemeStudioView.jsx';"
    ].join('\n'),
    resolveDir: root,
    sourcefile: 'festival-test-entry.jsx',
    loader: 'jsx'
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  packages: 'external',
  jsx: 'automatic',
  outfile,
  plugins: [stubPlugin],
  logLevel: 'error'
});
const B = await import(pathToFileURL(outfile).href);
fs.rmSync(outfile, { force: true });
const { createElement: h } = await import('react');
const { renderToStaticMarkup } = (await import('react-dom/server')).default;
const { MemoryRouter } = await import('react-router-dom');
// React warns that the router's useLayoutEffect does nothing on the server;
// expected for a server render, so that one message is filtered.
const consoleError = console.error;
console.error = (...args) => { if (!String(args[0]).includes('useLayoutEffect does nothing on the server')) consoleError(...args); };
const render = (el) => renderToStaticMarkup(h(MemoryRouter, null, el));
const BAD = /NaN|undefined|Infinity|\[object Object\]/;
const svgOf = (el) => renderToStaticMarkup(h('svg', { viewBox: '0 0 1600 700' }, el));

// ── A. Contrast ─────────────────────────────────────────────────────────────
await test(`A1. Hero text ≥ 4.5:1 on every backdrop sample (${FESTIVAL_DESIGN_IDS.length} designs, desktop + compact)`, () => {
  const report = [];
  for (const id of FESTIVAL_DESIGN_IDS) {
    const d = FESTIVAL_DESIGNS[id];
    for (const mode of ['wide', 'compact']) {
      const v = colours.veilFor(d, mode);
      assert.ok(v.minContrast >= 4.5, `${id} ${mode}: ${v.minContrast}:1 with veil ${v.alpha}`);
      report.push(v.minContrast);
    }
  }
  assert.ok(Math.min(...report) >= 4.5);
});

await test('A2. Headline accent ≥ 3:1 (large text) and hero chips ≥ 4.5:1 on the veiled backdrops', () => {
  for (const id of FESTIVAL_DESIGN_IDS) {
    const d = FESTIVAL_DESIGNS[id];
    const t = colours.heroTreatment(d, d.palette);
    const wide = colours.veilFor(d, 'wide');
    const compact = colours.veilFor(d, 'compact');
    const backdrops = [
      ...colours.heroBackdropSamples(d, 'wide').map((bg) => mix(bg, wide.veil, t.wideVeilAlpha)),
      ...colours.heroBackdropSamples(d, 'compact').map((bg) => mix(bg, compact.veil, t.compactVeilAlpha))
    ];
    for (const bg of backdrops) {
      assert.ok(contrastRatio(t.ink, bg) >= 4.5, `${id}: ink on ${bg}`);
      assert.ok(contrastRatio(t.accent, bg) >= 3, `${id}: accent ${t.accent} on ${bg} = ${contrastRatio(t.accent, bg).toFixed(2)}`);
      // Chips (index.css): dark tone rgb(6 11 20 / .5) + white; light tone rgb(255 255 255 / .84) + #14201B.
      const chip = t.tone === 'dark' ? mix(bg, '#060B14', 0.5) : mix(bg, '#FFFFFF', 0.84);
      const chipInk = t.tone === 'dark' ? '#FFFFFF' : '#14201B';
      assert.ok(contrastRatio(chipInk, chip) >= 4.5, `${id}: chip text on ${chip}`);
    }
  }
});

await test('A3. Festival palette keeps white text readable (header 7:1, buttons 4.5:1, band 7:1, ribbon 4.5:1, highlight on header 4.5:1)', () => {
  const palettes = FESTIVAL_DESIGN_IDS.map((id) => [id, FESTIVAL_DESIGNS[id].palette]);
  for (const t of core.FESTIVAL_THEME_LIBRARY) if (t.experience?.palette) palettes.push([t.slug, t.experience.palette]);
  // A hostile palette is corrected too.
  palettes.push(['all-white', { header: '#FFFFFF', cta: '#FFFFFF', highlight: '#FFFFFF', band: '#FFFFFF', ribbon: '#FFFFFF' }]);
  palettes.push(['all-yellow', { header: '#FFE600', cta: '#FFE600', highlight: '#FFE600', band: '#FFE600', ribbon: '#FFE600' }]);
  const tol = 0.05; // hex rounding
  for (const [name, pal] of palettes) {
    const v = core.festivalPaletteVariables(pal);
    assert.ok(Object.keys(v).length > 0, `${name}: palette accepted`);
    assert.ok(contrastRatio('#FFFFFF', v['--anth-fest-header']) >= 7 - tol, `${name}: header`);
    assert.ok(contrastRatio('#FFFFFF', v['--anth-fest-contact']) >= 7 - tol, `${name}: contact bar`);
    assert.ok(contrastRatio('#FFFFFF', v['--anth-fest-cta']) >= 4.5 - tol, `${name}: buttons`);
    assert.ok(contrastRatio('#FFFFFF', v['--anth-fest-cta-hover']) >= 4.5 - tol, `${name}: button hover`);
    assert.ok(contrastRatio('#FFFFFF', v['--anth-fest-band']) >= 7 - tol, `${name}: state band`);
    assert.ok(contrastRatio('#FFFFFF', v['--anth-fest-ribbon']) >= 4.5 - tol, `${name}: ribbon`);
    assert.ok(contrastRatio(v['--anth-fest-highlight'], v['--anth-fest-header']) >= 4.5 - tol, `${name}: highlight on header`);
  }
});

// ── B. Coverage ─────────────────────────────────────────────────────────────
await test('B1. Every recipe key has a renderer (sky, sun/moon, ridges, mid, ground, garlands, props, band/footer art, icons, particles)', () => {
  const o = B.ornaments;
  const missing = [];
  const need = (ok, what) => { if (!ok) missing.push(what); };
  for (const id of FESTIVAL_DESIGN_IDS) {
    const d = FESTIVAL_DESIGNS[id];
    const s = d.scene || {};
    need(colours.SKIES[s.sky], `${id}: sky ${s.sky}`);
    for (const [layer, Comp, kind] of [['celestial', B.layers.CelestialLayer, s.celestial], ['far', B.layers.FarLayer, s.far], ['mid', B.layers.MidLayer, s.mid], ['ground', B.layers.GroundLayer, s.ground]]) {
      if (!kind || kind === 'none') continue;
      const markup = svgOf(h(Comp, { kind, skyKey: s.sky, id: 'fxt', layout: 'split' }));
      need(markup.length > '<svg viewBox="0 0 1600 700"></svg>'.length, `${id}: ${layer} ${kind}`);
    }
    for (const p of s.props || []) need(B.PROPS[p], `${id}: prop ${p}`);
    // String garlands are drawn across the scene; band garlands (torans,
    // icicles, flag bands) hang from the header right above the hero, so the
    // recipe must name the same kind as its header garland.
    need(!s.overlay || s.overlay === 'none' || o.SCENE_GARLAND_KINDS.includes(s.overlay)
      || (o.GARLAND_KINDS.includes(s.overlay) && d.headerGarland === s.overlay), `${id}: overlay ${s.overlay}`);
    need(!s.particles || o.PARTICLE_KINDS.includes(s.particles), `${id}: particles ${s.particles}`);
    need(!d.headerGarland || d.headerGarland === 'none' || o.GARLAND_KINDS.includes(d.headerGarland), `${id}: header garland ${d.headerGarland}`);
    need(!d.bandDecor || d.bandDecor === 'none' || o.BAND_ART_KINDS.includes(d.bandDecor), `${id}: band ${d.bandDecor}`);
    need(!d.footerArt || d.footerArt === 'none' || o.BAND_ART_KINDS.includes(d.footerArt), `${id}: footer ${d.footerArt}`);
    need(o.FESTIVAL_ICON_NAMES.includes(d.ribbonIcon), `${id}: ribbon icon ${d.ribbonIcon}`);
    for (const c of d.categoryCards || []) need(o.FESTIVAL_ICON_NAMES.includes(c.icon), `${id}: card icon ${c.icon}`);
  }
  assert.deepEqual(missing, []);
});

await test('B2. Category cards: 8 per design, one featured, every link is a real route', () => {
  const router = read('src/app/AppRouter.jsx');
  const firstSegments = new Set([...router.matchAll(/path="([^"]+)"/g)].map((m) => m[1].split('/')[0]).filter((x) => x && x !== '*'));
  for (const id of FESTIVAL_DESIGN_IDS) {
    const cards = FESTIVAL_DESIGNS[id].categoryCards || [];
    assert.equal(cards.length, 8, `${id}: 8 cards`);
    assert.equal(cards.filter((c) => c.featured).length, 1, `${id}: one featured card`);
    for (const c of cards) {
      const seg = c.to.replace(/^\//, '').split(/[/?#]/)[0];
      assert.ok(seg === '' || firstSegments.has(seg), `${id}: ${c.label} → ${c.to}`);
    }
  }
});

await test('B3. Every catalogue theme that names a design gets a valid one; 46 themes, none share the same design + hero composition', () => {
  assert.equal(core.FESTIVAL_THEME_LIBRARY.length, 46);
  const seen = new Map();
  for (const t of core.FESTIVAL_THEME_LIBRARY) {
    const exp = core.sanitizeExperienceConfig(t.experience, t.slug);
    if (!exp.festivalDesign) continue;
    assert.ok(FESTIVAL_DESIGNS[exp.festivalDesign], `${t.slug}: ${exp.festivalDesign}`);
    const key = `${exp.festivalDesign}|${exp.heroScene}`;
    assert.ok(!seen.has(key), `${t.slug} repeats ${seen.get(key)} (${key})`);
    seen.set(key, t.slug);
  }
  assert.ok(seen.size >= 40, `${seen.size} distinct festival looks`);
});

// ── C. Rendering ────────────────────────────────────────────────────────────
await test(`C1. Scene artwork renders for all ${FESTIVAL_DESIGN_IDS.length} designs × split/centred/panorama + phone stage; props placed inside the scene`, () => {
  let renders = 0;
  for (const id of FESTIVAL_DESIGN_IDS) {
    const d = FESTIVAL_DESIGNS[id];
    for (const [layout, mode] of [['split', 'background'], ['centered', 'background'], ['panorama', 'background'], ['split', 'stage']]) {
      const html = renderToStaticMarkup(h(B.FestivalSceneArt, { design: d, layout, mode, palette: d.palette, sign: 'Happy Festival' }));
      renders += 1;
      assert.ok(!BAD.test(html), `${id} ${layout}/${mode}: ${(html.match(BAD) || [])[0]}`);
      assert.match(html, new RegExp(`data-festival-scene="${mode}"`));
      const props = /data-scene-props="([^"]*)"/.exec(html);
      assert.ok(props, `${id}: props group`);
      assert.deepEqual(props[1].split(' ').filter(Boolean).sort(), [...(d.scene.props || [])].sort(), `${id} ${layout}/${mode}: every prop placed`);
      // Each placed prop stays inside the 1600-wide scene (edges, not just centres).
      const placed = B.placeProps(d.scene.props, mode === 'stage' ? 'stage' : layout);
      assert.equal(placed.length, (d.scene.props || []).length);
      for (const p of placed) {
        const half = (B.PROPS[p.key].w * p.s) / 2;
        assert.ok(p.x - half >= 0 && p.x + half <= 1600, `${id} ${layout}/${mode}: ${p.key} spans ${Math.round(p.x - half)}–${Math.round(p.x + half)}`);
        assert.ok(html.includes(`translate(${p.x} ${p.y}) scale(${p.s})`), `${id} ${layout}/${mode}: ${p.key} drawn`);
      }
      if (mode === 'background' && layout !== 'panorama') assert.match(html, /mask="url\(#/, `${id} ${layout}: middle ground masked behind the text`);
    }
  }
  assert.equal(renders, FESTIVAL_DESIGN_IDS.length * 4);
});

await test('C2. Festival hero renders real photography across every catalogue theme and layout (no vector landscape strips)', () => {
  let renders = 0;
  for (const t of core.FESTIVAL_THEME_LIBRARY) {
    const exp = core.sanitizeExperienceConfig(t.experience, t.slug);
    if (!exp.festivalDesign) continue;
    for (const layout of ['split', 'centered', 'panorama']) {
      const theme = { slug: t.slug, name: t.name, heroImage: t.heroImage, experience: { ...exp, heroScene: layout } };
      const html = render(h(B.FestivalSceneHero, { theme, category: 'trekking', onCategoryChange: () => {} }));
      renders += 1;
      assert.ok(!BAD.test(html), `${t.slug} ${layout}: ${(html.match(BAD) || [])[0]}`);
      assert.match(html, new RegExp(`data-hero-scene="${layout}"`));
      assert.match(html, /data-hero-archetype="festival_photo_hero"/, `${t.slug}: photographic hero required`);
      assert.match(html, /class="fx-hero /);
      assert.ok(!html.includes('data-festival-scene="background"') && !html.includes('data-festival-scene="stage"'), `${t.slug}: no vector scene strip`);
      assert.match(html, /id="hero-title"/);
      // No invented prices, ratings or discounts in the hero.
      assert.ok(!/₹\s?\d|\bRs\.?\s?\d|\d+% off|★|rated \d/i.test(html), `${t.slug}: no prices / ratings`);
    }
  }
  // Verify Photographic Hero mode uses genuine treks/web/destinations photography (no AI festival composites)
  for (const slug of ['christmas-new-year-grand', 'pongal']) {
    const t = core.presetBySlug(slug);
    assert.ok(t?.heroImage && /^\/images\/(treks|web|destinations)\//.test(t.heroImage), `${slug} links authentic photographic asset (${t?.heroImage})`);
    const exp = core.sanitizeExperienceConfig(t.experience, t.slug);
    const html = render(h(B.FestivalSceneHero, { theme: { slug: t.slug, name: t.name, heroImage: t.heroImage, experience: exp }, category: 'trekking', onCategoryChange: () => {} }));
    assert.match(html, /data-hero-archetype="festival_photo_hero"/, `${slug}: renders photographic hero backdrop`);
    assert.ok(html.includes(t.heroImage), `${slug}: renders ${t.heroImage}`);
    assert.ok(html.includes('Curated Trek Experiences') && html.includes('24x7 Trip Support'), `${slug}: renders 6 approved trust indicators`);
  }
  assert.ok(renders >= 120, `${renders} hero renders`);
});

await test('C3. Garlands, band art, footer art, icons and particles render cleanly for every design', () => {
  const o = B.ornaments;
  for (const id of FESTIVAL_DESIGN_IDS) {
    const d = FESTIVAL_DESIGNS[id];
    const parts = [
      h(o.FestivalGarland, { kind: d.headerGarland, pal: d.palette }),
      h(o.FestivalBandArt, { kind: d.bandDecor, pal: d.palette }),
      h(o.FestivalBandArt, { kind: d.footerArt, pal: d.palette }),
      h(o.FestivalIcon, { name: d.ribbonIcon }),
      h(o.FestivalParticles, { kind: d.scene.particles, effect: 'none', pal: d.palette })
    ];
    for (const el of parts) {
      const html = renderToStaticMarkup(el);
      assert.ok(!BAD.test(html), `${id}: ${(html.match(BAD) || [])[0]}`);
    }
  }
  for (const name of o.FESTIVAL_ICON_NAMES) assert.match(renderToStaticMarkup(h(o.FestivalIcon, { name })), /<svg/, name);
});

// ── D. Theme Studio ─────────────────────────────────────────────────────────
const P = B.panels;
const IST = (s) => Date.parse(`${s}+05:30`);
const NOW = IST('2027-01-14T10:00:00');
const settings = (over = {}) => ({ mode: 'automatic', manualSlug: null, manualStartsAt: null, manualExpiresAt: null, autoPausedUntil: null, ...over });
const stateOf = (decision, over = {}) => ({ serverNow: NOW, decision: { priority: 50, startsAt: null, endsAt: null, nextChangeAt: null, ...decision }, settings: settings(over), calendar: null, row: null });
const names = { pongal: 'Pongal Harvest Celebration', 'forest-standard': 'Anthariksha Forest Standard', diwali: 'Diwali' };
const panel = (props) => renderToStaticMarkup(h(P.LiveModePanel, {
  state: null, stateIssue: null, fallbackName: 'Forest', themeName: (s) => names[s] || s, selected: { slug: 'pongal', name: 'Pongal Harvest Celebration' },
  isSuper: true, busy: false, nowMs: NOW, act: async () => true, onRetry: () => {}, ...props
}));

await test('D1. IST date helpers: datetime-local values are Asia/Kolkata wall-clock times, whatever the computer time zone', () => {
  assert.equal(P.toIstInput('2027-01-13T18:30:00.000Z'), '2027-01-14T00:00');
  assert.equal(P.fromIstInput('2027-01-14T00:00'), '2027-01-13T18:30:00.000Z');
  assert.equal(P.fromIstInput('2026-12-31T23:59'), '2026-12-31T18:29:00.000Z');
  assert.equal(P.fromIstInput(''), null);
  assert.equal(P.fromIstInput('not a date'), null);
  for (const iso of ['2027-03-01T00:00:00.000Z', '2026-12-24T18:29:00.000Z', '2028-02-28T21:15:00.000Z']) assert.equal(P.fromIstInput(P.toIstInput(iso)), iso);
  assert.match(P.fmtIst('2027-01-13T18:30:00.000Z'), /14 Jan 2027.*IST$/);
  assert.equal(P.DEFAULT_MANUAL_DAYS, 7);
});

await test('D2. Live mode panel: loading, step 41 missing, automatic, manual and paused states, the real next change; controls only for super administrators', () => {
  assert.match(panel({ stateIssue: 'loading' }), /Checking what the public site shows now/);
  assert.ok(!/Retry/.test(panel({ stateIssue: 'loading' })));
  assert.match(panel({ stateIssue: 'missing', fallbackName: 'Diwali' }), /step 41[\s\S]*Diwali/);
  assert.match(panel({ stateIssue: 'error' }), /could not be reached[\s\S]*Retry/);

  const auto = panel({ state: stateOf({ slug: 'pongal', source: 'calendar', startsAt: IST('2027-01-14T00:00:00'), endsAt: IST('2027-01-17T00:00:00'), nextChangeAt: IST('2027-01-17T00:00:00') }) });
  assert.match(auto, /data-testid="theme-mode-badge"[^>]*>.*Automatic/);
  assert.match(auto, /Pongal Harvest Celebration/);
  assert.match(auto, /Automatic festival calendar/);
  assert.match(auto, /17 Jan 2027/);
  for (const label of ['Return to Automatic', 'Pause Automatic', 'Restore Default', 'Set Manual Override']) assert.ok(auto.includes(label), label);
  assert.match(auto, /<button[^>]*disabled=""[^>]*>.*Return to Automatic/, 'nothing to return from in automatic mode');

  const manual = panel({ state: stateOf({ slug: 'diwali', source: 'manual', endsAt: IST('2027-01-20T00:00:00'), priority: 100 }, { mode: 'manual', manualSlug: 'diwali', manualExpiresAt: IST('2027-01-20T00:00:00') }) });
  assert.match(manual, /Manual override/);
  assert.match(manual, /Manual override until 20 Jan 2027/);
  assert.ok(!/<button[^>]*disabled=""[^>]*>[^<]*<svg[^>]*>.*?<\/svg>\s*Return to Automatic/.test(manual), 'Return to Automatic enabled');

  const pending = panel({ state: stateOf({ slug: 'forest-standard', source: 'default' }, { mode: 'manual', manualSlug: 'diwali', manualStartsAt: IST('2027-01-15T00:00:00'), manualExpiresAt: IST('2027-01-18T00:00:00') }) });
  assert.match(pending, /Manual override of &quot;Diwali&quot; is set to start 15 Jan 2027/);
  assert.match(pending, /Anthariksha Forest Standard \(default\)/);

  const paused = panel({ state: stateOf({ slug: 'forest-standard', source: 'paused', endsAt: IST('2027-01-16T00:00:00') }, { autoPausedUntil: IST('2027-01-16T00:00:00') }) });
  assert.match(paused, /Automatic paused/);
  assert.match(paused, /Automatic themes paused until 16 Jan 2027/);

  // "Next change" is the real next switch (shared resolver), not the next window boundary.
  const cal = core.defaultEventCalendar().map(core.normalizeCalendarEntry);
  const withCal = (over) => {
    const s = settings(over);
    const d = core.resolveSiteTheme({ now: NOW, settings: s, calendar: cal });
    return { serverNow: NOW, decision: { slug: d.slug, source: d.source, startsAt: d.startsAt, endsAt: d.endsAt, priority: d.priority, nextChangeAt: d.nextChangeAt }, settings: s, calendar: cal, row: null };
  };
  const nextTile = (html) => (html.match(/Next change<\/div><div[^>]*>([^<]*)<\/div><div[^>]*>([^<]*)</) || []).slice(1);
  const expiry = IST('2027-01-20T00:00:00');
  const manualCal = withCal({ mode: 'manual', manualSlug: 'diwali', manualExpiresAt: expiry });
  assert.equal(manualCal.decision.source, 'manual');
  assert.equal(manualCal.decision.nextChangeAt, IST('2027-01-18T00:00:00'), 'the Pongal window ends before the override does');
  assert.deepEqual(nextTile(panel({ state: manualCal })), [P.fmtIst(expiry), 'Switches to Anthariksha Forest Standard (default) without a reload.']);
  const pausedCal = withCal({ autoPausedUntil: IST('2027-01-16T00:00:00') });
  assert.equal(pausedCal.decision.source, 'paused');
  assert.deepEqual(nextTile(panel({ state: pausedCal })), [P.fmtIst(IST('2027-01-16T00:00:00')), 'Switches to Pongal Harvest Celebration without a reload.']);
  assert.deepEqual(P.nextThemeChange(withCal({})), { at: IST('2027-01-18T00:00:00'), slug: 'forest-standard' });
  assert.equal(P.nextThemeChange({ ...manualCal, calendar: null }), null, 'unknown without the server calendar');
  assert.match(panel({ state: stateOf({ slug: 'pongal', source: 'calendar', nextChangeAt: IST('2027-01-17T00:00:00') }) }), /Next re-check/);

  const viewer = panel({ isSuper: false, state: stateOf({ slug: 'pongal', source: 'calendar', endsAt: IST('2027-01-17T00:00:00') }) });
  assert.match(viewer, /Only a super administrator can change the live mode/);
  assert.ok(!viewer.includes('Set Manual Override'));
  assert.ok(!BAD.test(auto + manual + pending + paused + viewer));
});

await test('D3. Calendar entry editor: fixed date, movable festival dates, add-to-calendar and step 41 missing', () => {
  const base = { slug: 'pongal', name: 'Pongal', dates: [], calendarReady: true, isSuper: true, busy: false, nowMs: NOW, act: async () => true, onPreviewWindow: () => {}, notes: null };
  const fixed = renderToStaticMarkup(h(P.CalendarEntryEditor, { ...base, entry: { slug: 'pongal', name: 'Pongal', priority: 80, rule: 'annual_fixed', month: 1, day: 14, duration_days: 3, enabled: true, updated_at: 'x' } }));
  assert.match(fixed, /On · Same date every year \(IST\) · P80/);
  assert.match(fixed, /Every year from 14 January \(00:00 IST\) for 3 days, priority 80/);
  assert.match(fixed, /Running now: 14 Jan 2027/);
  assert.match(fixed, /Save Calendar Entry/);

  const movable = renderToStaticMarkup(h(P.CalendarEntryEditor, {
    ...base, slug: 'diwali', name: 'Diwali',
    entry: { slug: 'diwali', name: 'Diwali', priority: 90, rule: 'confirmed_dates', month: null, day: null, duration_days: null, enabled: true, updated_at: 'y' },
    dates: [{ id: '00000000-0000-4000-8000-000000000001', slug: 'diwali', starts_at: '2027-10-28T18:30:00.000Z', ends_at: '2027-10-31T18:30:00.000Z', note: 'Verified' }]
  }));
  assert.match(movable, /Confirmed dates \(movable festival\)/);
  assert.match(movable, /29 Oct 2027[\s\S]*Verified/);
  assert.match(movable, /Confirm Dates/);
  assert.match(movable, /Remove/);

  const none = renderToStaticMarkup(h(P.CalendarEntryEditor, { ...base, slug: 'my-campaign', name: 'My Campaign', entry: null }));
  assert.match(none, /Not in the calendar/);
  assert.match(none, /Add to Calendar/);

  assert.match(renderToStaticMarkup(h(P.CalendarEntryEditor, { ...base, entry: null, calendarReady: false })), /Apply staging step 41/);
  assert.match(renderToStaticMarkup(h(P.CalendarEntryEditor, { ...base, slug: 'forest-standard', entry: null })), /fallback theme/);
  const readOnly = renderToStaticMarkup(h(P.CalendarEntryEditor, { ...base, isSuper: false, entry: { slug: 'pongal', name: 'Pongal', priority: 80, rule: 'annual_fixed', month: 1, day: 14, duration_days: 3, enabled: true } }));
  assert.ok(!readOnly.includes('Save Calendar Entry') && !readOnly.includes('Confirm Dates'));
});

await test('D4. Upcoming events: built-in calendar fallback, overlap explained by priority, preview buttons', () => {
  const builtIn = renderToStaticMarkup(h(P.UpcomingEventsList, { calendar: null, builtIn: true, nowMs: IST('2026-12-05T12:00:00'), onPreview: () => {} }));
  assert.match(builtIn, /Built-in festival dates/);
  assert.match(builtIn, /Christmas/);
  assert.match(builtIn, /Preview/);
  const overlap = renderToStaticMarkup(h(P.UpcomingEventsList, {
    calendar: [
      { slug: 'low-fest', name: 'Low Fest', priority: 40, rule: 'annual_fixed', month: 3, day: 1, duration_days: 5, enabled: true, dates: [] },
      { slug: 'high-fest', name: 'High Fest', priority: 90, rule: 'annual_fixed', month: 3, day: 3, duration_days: 2, enabled: true, dates: [] }
    ],
    builtIn: false, nowMs: IST('2027-02-01T00:00:00'), onPreview: () => {}
  }));
  assert.match(overlap, /While it overlaps High Fest, High Fest shows \(priority 90\)/);
  assert.ok(!/While it overlaps Low Fest/.test(overlap));
});

await test('D5. Festival design fields: recipe, composition, copy and colours; contrast adjustments are explained', () => {
  const pongal = core.presetBySlug('pongal') || core.FESTIVAL_THEME_LIBRARY.find((t) => t.experience?.festivalDesign === 'pongal_harvest');
  const exp = core.sanitizeExperienceConfig(pongal.experience, pongal.slug);
  const html = renderToStaticMarkup(h(P.FestivalDesignFields, { experience: exp, onChange: () => {} }));
  for (const label of ['Festival Design', 'Hero Composition', 'Headline Accent Line', 'Sign Text on Artwork', 'Featured Category Card', 'Primary Button Link', 'Hero Chips', 'Festival Colours']) assert.ok(html.includes(label), label);
  assert.match(html, /<option value="pongal_harvest" selected="">/);
  const pale = renderToStaticMarkup(h(P.FestivalDesignFields, { experience: { ...exp, palette: { ...exp.palette, header: '#F5F5F5' } }, onChange: () => {} }));
  assert.match(pale, /Adjusted on the live site so white text stays readable: Header bar →/);
  const none = renderToStaticMarkup(h(P.FestivalDesignFields, { experience: { festivalDesign: '' }, onChange: () => {} }));
  assert.ok(!none.includes('Festival Colours'));
});

await test('D6. The whole Theme Studio renders for a super administrator and a content administrator (stubbed data)', () => {
  for (const role of ['super_admin', 'content_admin']) {
    globalThis.__ANTH_TEST_ROLE = role;
    const html = render(h(B.ThemeStudioView));
    assert.ok(!/NaN|\[object Object\]/.test(html), role);
    assert.ok(!html.includes('Section Flow'), `${role}: no internal Section Flow text leaked`);
    for (const text of ['Seasonal Experience Studio', '46 curated editions', 'Live theme mode', 'Checking what the public site shows now', 'Publish Draft (Step-Up)', 'Activate Live (Step-Up)', 'Rollback Default', 'Live Session Preview', 'Compare with Live Site', 'Pin as B', 'Automatic festival calendar — next 12 months', 'data-testid="theme-sandbox"', 'data-testid="theme-live-status"']) {
      assert.ok(html.includes(text), `${role}: ${text}`);
    }
    assert.ok(!html.includes('Permanent until switched'), 'no permanent override wording');
  }
  delete globalThis.__ANTH_TEST_ROLE;
});

await test('D7. Theme Studio schema alignment & visual asset integrity: local images resolve cleanly and Step 37/41 match buildThemePayload()', async () => {
  const s37 = read('ANTHARIKSHA_STAGING_SQL/37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql');
  const s41 = read('ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql');
  const studio = read('src/admin/modules/ThemeStudioView.jsx');
  const expectedKeys = [
    'name', 'occasion', 'category', 'priority', 'timezone',
    'date_confirmed', 'recurrence_rule', 'description', 'tokens',
    'sanitized_css', 'banner_message', 'hero_image_override', 'experience_config'
  ];
  const samplePayload = core.buildThemePayload({
    slug: 'christmas-new-year-grand',
    name: 'Christmas + New Year Grand Celebration',
    occasion: 'christmas',
    category: 'festival',
    priority: 95,
    tokens: core.presetBySlug('christmas-new-year-grand').tokens,
    bannerMessage: 'Holiday Banner',
    heroImage: '/images/treks/kuari-pass.jpg',
    experience: core.presetBySlug('christmas-new-year-grand').experience
  }, '');
  assert.equal(samplePayload.ok, true);
  assert.deepEqual(Object.keys(samplePayload.payload).sort(), [...expectedKeys].sort());
  for (const fnDoc of [s37, s41]) {
    for (const k of expectedKeys) assert.ok(fnDoc.includes(`'${k}'`), `SQL schema missing ${k}`);
    assert.match(fnDoc, /Theme payload contains unsupported field\(s\):/);
    assert.match(fnDoc, /\^\/images\//);
  }
  assert.match(studio, /publishBlockedByMigration/);
  assert.match(studio, /ensureMigrationsReady/);
  assert.match(studio, /Staging Migration Required — Live Writes Disabled/);
  assert.match(studio, /Local previews/);

  // Confirm every festival heroImage, trek image, and destination image resolves to a non-empty file in public/
  const refs = new Set();
  for (const t of core.FESTIVAL_THEME_LIBRARY) if (t.heroImage) refs.add(t.heroImage);
  const { TREKS } = await import('../src/data/trekCatalog.js');
  for (const tr of TREKS) if (tr.image) refs.add(tr.image);
  for (const rel of refs) {
    assert.ok(rel.startsWith('/images/'), `Expected local /images/ path: ${rel}`);
    const full = path.join(root, 'public', rel.replace(/^\//, ''));
    assert.ok(fs.existsSync(full) && fs.statSync(full).size > 1024, `Missing or empty public asset: ${rel}`);
  }
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
