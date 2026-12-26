/**
 * Tests for the Karnataka-First Regional Festival & Cultural Experience Engine,
 * Greeting Typewriter & Erase Rotator, Admin Panel, Emoji Cleanup, and SQL 119.
 *
 * Local only — zero network, zero database mutations, zero Production access.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_REGIONAL_CONTEXT,
  FESTIVAL_REGIONS,
  REGIONAL_FESTIVALS,
  buildGreetingSequence,
  isRegionalFestivalActive,
  mergeRegionalFestivals,
  normalizeRegionalFestival,
  resolveActiveRegionalFestivals,
  resolveRegionalExperience,
  validateRegionalFestivalDraft
} from '../src/lib/regionalFestivals.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const IST = (s) => Date.parse(`${s}+05:30`);

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${err?.stack || err}`);
  }
}

test('1. Regional model uses neutral ALL_INDIA default and covers Karnataka + all requested Indian states & regions', () => {
  assert.equal(DEFAULT_REGIONAL_CONTEXT, 'ALL_INDIA');
  assert.equal(FESTIVAL_REGIONS[0].id, 'KA');
  for (const r of ['KA', 'TN', 'KL', 'AP_TS', 'MH', 'GA', 'GJ', 'RJ', 'PB', 'WB', 'OD', 'HP', 'UK', 'NE', 'ALL_INDIA']) {
    assert.ok(FESTIVAL_REGIONS.some((x) => x.id === r), `region ${r} present`);
    assert.ok(REGIONAL_FESTIVALS.some((f) => f.states.includes(r)), `festival exists for ${r}`);
  }
  const kaIds = REGIONAL_FESTIVALS.filter((f) => f.states.includes('KA')).map((f) => f.id);
  for (const id of ['ka-makara-sankranti', 'ka-ugadi', 'ka-mysuru-dasara', 'ka-deepavali', 'ka-kannada-rajyotsava', 'ka-karaga']) {
    assert.ok(kaIds.includes(id), `${id} present in Karnataka`);
  }
  // Movable lunar festivals must NEVER hardcode unverified startDate/endDate
  for (const f of REGIONAL_FESTIVALS.filter((x) => x.dateMode === 'lunar_confirm')) {
    assert.equal(f.startDate, null, `${f.id} must not hardcode lunar startDate`);
    assert.equal(f.endDate, null, `${f.id} must not hardcode lunar endDate`);
  }
});

test('2. Karnataka first-priority on Jan 14 Harvest Week: Makara Sankranti → Sankranti → Pongal → other regions', () => {
  const expKa = resolveRegionalExperience({ now: IST('2027-01-14T10:00:00'), region: 'KA' });
  assert.equal(expKa.hasActiveFestival, true);
  assert.equal(expKa.primaryFestival.id, 'ka-makara-sankranti');
  const texts = expKa.greetings.map((g) => g.text);
  assert.equal(texts[0], 'Happy Makara Sankranti', 'Karnataka Makara Sankranti must lead');
  assert.ok(texts.includes('Happy Sankranti'));
  assert.ok(texts.includes('Happy Pongal'));
  assert.ok(texts.includes('Happy Uttarayan'));
  assert.ok(texts.includes('Happy Magh Bihu'));
  assert.ok(texts.includes('Happy Uttarayani'));
  assert.ok(texts.includes('ಮಕರ ಸಂಕ್ರಾಂತಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು'), 'Kannada Sankranti greeting included');
  assert.ok(texts.includes('இனிய பொங்கல் நல்வாழ்த்துகள்'), 'Tamil Pongal greeting included');
  // Every region-specific greeting carries its own regionLabel (never mislabelled as Pan-India)
  const pongalG = expKa.greetings.find((g) => g.text === 'Happy Pongal');
  assert.equal(pongalG.regionLabel, 'Tamil Nadu');
  const makaraG = expKa.greetings.find((g) => g.text === 'Happy Makara Sankranti');
  assert.equal(makaraG.regionLabel, 'Karnataka');

  // ALL_INDIA (unknown region fallback): pan-India leads on Dec 25 without assuming Karnataka
  const expXmas = resolveRegionalExperience({ now: IST('2026-12-25T10:00:00'), region: 'ALL_INDIA' });
  assert.equal(expXmas.primaryFestival.id, 'in-christmas');
  assert.ok(!expXmas.greetings.some((g) => /from Karnataka/i.test(g.text)), 'national Christmas must not assume Karnataka');

  // ALL_INDIA on Jan 14: regional harvest observances surface by priority with explicit region badges
  const expAll = resolveRegionalExperience({ now: IST('2027-01-14T10:00:00'), region: 'ALL_INDIA' });
  assert.equal(expAll.primaryFestival.id, 'ka-makara-sankranti');
  assert.equal(expAll.greetings[0].regionLabel, 'Karnataka');

  // Tamil Nadu context prioritizes Pongal first
  const expTn = resolveRegionalExperience({ now: IST('2027-01-14T10:00:00'), region: 'TN' });
  assert.equal(expTn.primaryFestival.id, 'tn-pongal');
  assert.equal(expTn.greetings[0].text, 'Happy Pongal');
});

test('3. AP/TS Sankranti & Kerala Onam (via confirmed admin dates, never fabricated)', () => {
  const expAp = resolveRegionalExperience({ now: IST('2027-01-14T10:00:00'), region: 'AP_TS' });
  assert.equal(expAp.primaryFestival.id, 'ap-ts-sankranti');
  assert.equal(expAp.greetings[0].text, 'Happy Sankranti');

  // Onam inactive without confirmed dates
  const unconfirmed = resolveRegionalExperience({ now: IST('2027-09-12T10:00:00'), region: 'KL' });
  assert.equal(unconfirmed.hasActiveFestival, false);

  // Admin confirms Onam dates -> activates cleanly
  const merged = mergeRegionalFestivals(REGIONAL_FESTIVALS, [
    { id: 'kl-onam', name: 'Onam', states: ['KL'], dateMode: 'explicit', startDate: '2027-09-10', endDate: '2027-09-14', priority: 89, enabled: true, greetings: [{ text: 'Happy Onam', lang: 'en', regionLabel: 'Kerala' }] }
  ]);
  const expKl = resolveRegionalExperience({ now: IST('2027-09-12T10:00:00'), region: 'KL', festivals: merged });
  assert.equal(expKl.hasActiveFestival, true);
  assert.equal(expKl.greetings[0].text, 'Happy Onam');
});

test('4. IST start/end date transitions & quiet-day fallback to standard theme', () => {
  // Kannada Rajyotsava: Nov 1–2 IST
  assert.equal(resolveRegionalExperience({ now: IST('2026-10-31T23:59:59'), region: 'KA' }).hasActiveFestival, false);
  const raj = resolveRegionalExperience({ now: IST('2026-11-01T00:00:00'), region: 'KA' });
  assert.equal(raj.primaryFestival.id, 'ka-kannada-rajyotsava');
  assert.equal(raj.greetings[0].text, 'Happy Kannada Rajyotsava');
  assert.equal(resolveRegionalExperience({ now: IST('2026-11-03T00:00:00'), region: 'KA' }).hasActiveFestival, false);

  // Christmas active on Dec 25, 2026; quiet on Feb 10, 2027
  const xmas = resolveRegionalExperience({ now: IST('2026-12-25T10:00:00'), region: 'KA' });
  assert.equal(xmas.primaryFestival.id, 'in-christmas');
  const quiet = resolveRegionalExperience({ now: IST('2027-02-10T10:00:00'), region: 'KA' });
  assert.equal(quiet.hasActiveFestival, false);
  assert.deepEqual(quiet.greetings, []);
});

test('5. Missing / disabled / malformed festival configs fail safely', () => {
  assert.equal(normalizeRegionalFestival(null), null);
  assert.equal(normalizeRegionalFestival({ id: 'x' }), null);
  assert.equal(isRegionalFestivalActive({ id: 'x', name: 'Test', enabled: false, dateMode: 'fixed_annual', month: 1, day: 14, durationDays: 3 }, IST('2027-01-14T10:00:00')), false);
  assert.deepEqual(resolveActiveRegionalFestivals({ now: IST('2027-01-14T10:00:00'), festivals: [] }), []);
  assert.deepEqual(buildGreetingSequence([]), []);
});

test('6. Admin validation enforces clean names, dates, states, priority, and greetings', () => {
  assert.ok(validateRegionalFestivalDraft({ name: '', states: ['KA'], priority: 50, greetings: ['Hi'] }).length > 0);
  assert.ok(validateRegionalFestivalDraft({ name: '<script>', states: ['KA'], priority: 50, greetings: ['Hi'] }).length > 0);
  assert.ok(validateRegionalFestivalDraft({ name: 'Ugadi', states: [], priority: 50, greetings: ['Happy Ugadi'] }).length > 0);
  assert.ok(validateRegionalFestivalDraft({ name: 'Ugadi', states: ['KA'], startDate: '2027-04-10', endDate: '2027-04-08', priority: 50, greetings: ['Happy Ugadi'] }).length > 0);
  assert.ok(validateRegionalFestivalDraft({ name: 'Ugadi', states: ['KA'], priority: 150, greetings: ['Happy Ugadi'] }).length > 0);
  assert.deepEqual(validateRegionalFestivalDraft({
    name: 'Ugadi',
    states: ['KA'],
    dateMode: 'explicit',
    startDate: '2027-04-07',
    endDate: '2027-04-08',
    priority: 95,
    greetings: [{ text: 'Happy Ugadi', lang: 'en', regionLabel: 'Karnataka' }]
  }), []);
});

test('7. Typewriter rotator, reduced-motion, zero-CLS, and Homepage/Hero/Admin integration', () => {
  const rot = read('src/components/FestivalGreetingRotator.jsx');
  assert.match(rot, /const TYPE_MS = /);
  assert.match(rot, /const ERASE_MS = /);
  assert.match(rot, /const HOLD_MS = /);
  assert.match(rot, /useReducedMotion/);
  assert.match(rot, /aria-live="off"/);
  assert.match(rot, /sr-only/);
  assert.match(rot, /invisible col-start-1 row-start-1/, 'zero-CLS grid reservation spacer');
  assert.match(rot, /fx-typewriter-cursor/);
  assert.match(rot, /festival-region-select/);

  const css = read('src/index.css');
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*fx-typewriter-cursor/);

  assert.match(read('src/modules/themes/FestivalSceneHero.jsx'), /FestivalGreetingRotator/);
  assert.match(read('src/modules/design_team/pages/HomePage.jsx'), /!usesSceneHero && regional\.hasActiveFestival/);
  assert.match(read('src/admin/modules/ThemeStudioView.jsx'), /RegionalFestivalPanel/);

  const panel = read('src/admin/modules/RegionalFestivalPanel.jsx');
  assert.match(panel, /Live Greeting Sequence Simulator/);
  assert.match(panel, /Restore Defaults/);
  assert.match(panel, /Save Local Preview/);
  assert.match(panel, /admin_upsert_site_regional_festival/);
});

test('8. Emoji & decorative symbol cleanup verified across active UI and admin views', () => {
  const search = read('src/components/SearchWidget.jsx');
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(search), 'SearchWidget uses Lucide icons instead of emojis');
  assert.match(search, /CAT_ICONS/);
  assert.ok(!/🆕|💬|✅/.test(read('src/admin/editors/MessagesView.jsx')));
  assert.ok(!/🆕|💬|✅|👋/.test(read('src/admin/editors/PlanningRequestsView.jsx')));
  assert.ok(!/🏍/.test(read('src/admin/editors/CategoryManager.jsx')));
  assert.ok(!/✦/.test(read('src/components/VideoStory.jsx')));
  assert.ok(!/✦/.test(read('src/components/CTABanner.jsx')));
  assert.ok(!/✦/.test(read('src/components/Marquee.jsx')));
  assert.ok(!/✦/.test(read('src/components/RotatingTags.jsx')));
});

test('9. SQL 119 migration, read-only 119V, and rollback 119R safety checks', () => {
  const m = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119_REGIONAL_FESTIVAL_ENGINE.sql');
  const v = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119V_REGIONAL_FESTIVAL_VERIFICATION.sql');
  const r = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/119R_REGIONAL_FESTIVAL_ROLLBACK.sql');
  assert.match(m, /STAGING ONLY \(uygidabjpzbcmmgwnrku\)/);
  assert.match(m, /v_treks < 28/);
  assert.match(m, /_audit\(text,text,text,text,jsonb,uuid\)/);
  assert.match(m, /_theme_publisher_ok\(\)/);
  assert.match(m, /_require_admin_step_up\(\)/);
  assert.match(m, /enable row level security/);
  assert.match(m, /set search_path = pg_catalog, pg_temp/);
  assert.match(m, /perform public\._audit\(\s*'theme\.regional_festival_upsert'/);
  assert.ok(!/\b(insert|update|delete|truncate|alter|create|drop|grant|revoke)\b/i.test(v.replace(/--[^\n]*/g, '').replace(/'(?:''|[^'])*'/g, "''")), '119V must be read-only');
  assert.match(r, /drop table if exists public\.site_regional_festivals/);
});

test('10. Validation rejects 29 Feb, invalid day, duplicates, and unknown theme slugs; panel syncs DB', () => {
  const base = { id: 'custom-fest', name: 'Test Fest', states: ['KA'], priority: 50, greetings: ['Hi'] };
  assert.ok(validateRegionalFestivalDraft({ ...base, dateMode: 'fixed_annual', month: 2, day: 29 }).some((e) => /29 Feb/i.test(e)));
  assert.ok(validateRegionalFestivalDraft({ ...base, dateMode: 'fixed_annual', month: 4, day: 31 }).length > 0);
  assert.ok(validateRegionalFestivalDraft({ ...base, id: 'ka-ugadi' }, { existingIds: new Set(['ka-ugadi']), editingId: 'custom-fest' }).some((e) => /Duplicate/i.test(e)));
  assert.ok(validateRegionalFestivalDraft({ ...base, themeSlug: 'INVALID SLUG' }).length > 0);
  assert.ok(validateRegionalFestivalDraft({ ...base, themeSlug: 'nonexistent-theme' }, { validThemeSlugs: new Set(['forest-standard', 'pongal']) }).some((e) => /Unknown theme slug/i.test(e)));
  assert.deepEqual(validateRegionalFestivalDraft({ ...base, themeSlug: 'pongal', dateMode: 'fixed_annual', month: 1, day: 14 }, { validThemeSlugs: new Set(['forest-standard', 'pongal']), existingIds: new Set(['ka-ugadi']), editingId: 'custom-fest' }), []);

  const panel = read('src/admin/modules/RegionalFestivalPanel.jsx');
  assert.match(panel, /loadDbFestivals/);
  assert.match(panel, /await loadDbFestivals\(\)/);
  assert.match(panel, /regional-festival-db-status/);
  assert.match(panel, /'Built-in'/);
  assert.match(panel, /'Local preview'/);
  assert.match(panel, /'Saved in DB'/);
  assert.match(panel, /VALID_THEME_SLUGS/);
  assert.match(panel, /anth-valid-theme-slugs/);
});

console.log(`\nREGIONAL FESTIVAL ENGINE: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
