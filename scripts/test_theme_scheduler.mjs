/**
 * Automatic + manual festival theme scheduler tests (IST).
 *
 *   node scripts/test_theme_scheduler.mjs
 *
 * Part A checks the pure resolver in src/lib/themeSchedule.js (the browser's
 * first-paint logic). Part B checks that the staging SQL (step 41) seeds the
 * same calendar and keeps the same rules. Part C runs the same decision cases
 * against the SQL function itself when the optional PGlite harness is
 * available (THEME_SQL_SIM=<path to sim.mjs>); otherwise Part C is reported as
 * skipped, never as passed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.cwd());
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;
let skipped = 0;
async function test(name, fn) {
  try {
    const r = await fn();
    if (r === 'SKIP') { console.log(`SKIP: ${name}`); skipped += 1; return; }
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
    failed += 1;
  }
}

const S = await import('../src/lib/themeSchedule.js');
const core = await import('../src/lib/themeCore.js');
const IST = (s) => Date.parse(`${s}+05:30`);
const at = (s, extra = {}) => S.resolveSiteTheme({ now: IST(s), ...extra });
const tokens = (slug) => core.presetBySlug(slug).tokens;

// ── Part A: resolver ─────────────────────────────────────────────────────────
await test('A1. Christmas: the Christmas + New Year website is live on 25 Dec (IST)', () => {
  const d = at('2026-12-25T12:00:00');
  assert.equal(d.slug, 'christmas-new-year-grand');
  assert.equal(d.source, 'calendar');
  assert.equal(d.mode, 'automatic');
  assert.equal(new Date(d.startsAt).toISOString(), '2026-12-19T18:30:00.000Z', 'starts 20 Dec 00:00 IST');
  assert.equal(new Date(d.endsAt).toISOString(), '2027-01-02T18:30:00.000Z', 'ends 3 Jan 00:00 IST (14 days)');
  const theme = core.rowToTheme(core.presetBySlug(d.slug));
  assert.equal(theme.experience.festivalDesign, 'christmas_holiday');
  assert.equal(theme.experience.heroScene, 'split');
});

await test('A2. Pongal: the Pongal website is live on 15 Jan (IST)', () => {
  const d = at('2027-01-15T09:00:00');
  assert.equal(d.slug, 'pongal');
  assert.equal(d.source, 'calendar');
  const theme = core.rowToTheme(core.presetBySlug('pongal'));
  assert.equal(theme.experience.festivalDesign, 'pongal_harvest');
  assert.equal(theme.experience.featuredCategoryLabel, 'Pongal Special');
});

await test('A3. IST midnight boundaries (not UTC, not the browser zone)', () => {
  // 19 Dec 23:59:59.999 IST → Christmas Wonderland (18–26 Dec); 20 Dec 00:00 IST → Grand (priority 95)
  assert.equal(S.resolveSiteTheme({ now: Date.parse('2026-12-19T18:29:59.999Z') }).slug, 'christmas-wonderland');
  assert.equal(S.resolveSiteTheme({ now: Date.parse('2026-12-19T18:30:00.000Z') }).slug, 'christmas-new-year-grand');
  // Pongal starts 14 Jan 00:00 IST = 13 Jan 18:30 UTC
  assert.equal(S.resolveSiteTheme({ now: Date.parse('2027-01-13T18:29:59.999Z') }).slug, 'forest-standard');
  assert.equal(S.resolveSiteTheme({ now: Date.parse('2027-01-13T18:30:00.000Z') }).slug, 'pongal');
  // Pongal lasts 4 days: ends 18 Jan 00:00 IST
  assert.equal(S.resolveSiteTheme({ now: Date.parse('2027-01-17T18:29:59.999Z') }).slug, 'pongal');
  assert.equal(S.resolveSiteTheme({ now: Date.parse('2027-01-17T18:30:00.000Z') }).slug, 'forest-standard');
});

await test('A4. Year change: the holiday window crosses 31 Dec → 1 Jan, then hands over', () => {
  assert.equal(at('2026-12-31T23:59:59').slug, 'christmas-new-year-grand');
  assert.equal(at('2027-01-01T00:00:01').slug, 'christmas-new-year-grand', 'grand (95) beats New Year Celebration (88)');
  assert.equal(at('2027-01-03T00:00:00').slug, 'new-year-celebration', 'grand ends 3 Jan 00:00 IST → next event');
  assert.equal(at('2027-01-05T00:00:00').slug, 'forest-standard', 'nothing on 5 Jan → default');
  // The next year repeats without any admin action
  assert.equal(at('2027-12-25T10:00:00').slug, 'christmas-new-year-grand');
  assert.equal(at('2028-01-15T10:00:00').slug, 'pongal');
});

await test('A5. Event end and fallback to the default theme', () => {
  const d = at('2027-02-10T12:00:00');
  assert.equal(d.slug, 'forest-standard');
  assert.equal(d.source, 'default');
  assert.equal(d.row, null);
  assert.equal(core.rowToTheme(null).slug, 'forest-standard');
});

await test('A6. nextChangeAt: the browser re-checks at the next boundary', () => {
  const d = at('2026-12-19T12:00:00');
  assert.equal(new Date(d.nextChangeAt).toISOString(), '2026-12-19T18:30:00.000Z', 'next boundary = 20 Dec 00:00 IST');
  const quiet = at('2027-02-10T12:00:00');
  assert.ok(quiet.nextChangeAt > IST('2027-02-10T12:00:00'));
  // Walking the boundaries never skips a winner change (sampled hourly over 70 days)
  let now = IST('2026-12-01T00:00:00');
  let cur = S.resolveSiteTheme({ now });
  const end = IST('2027-02-09T00:00:00');
  for (let t = now + 3600e3; t < end; t += 3600e3) {
    const next = S.resolveSiteTheme({ now: t });
    if (next.slug !== cur.slug) assert.ok(cur.nextChangeAt <= t, `change at ${new Date(t).toISOString()} announced`);
    cur = next;
  }
});

await test('A7. Overlap priority: higher priority wins; ties → explicit schedule, later start, slug A→Z', () => {
  const rows = [
    { slug: 'onam', status: 'scheduled', priority: 60, tokens: tokens('onam'), starts_at: '2027-01-10T00:00:00+05:30', ends_at: '2027-01-20T00:00:00+05:30' }
  ];
  // Pongal calendar (85) beats an explicit schedule with priority 60
  assert.equal(S.resolveSiteTheme({ now: IST('2027-01-15T10:00:00'), rows }).slug, 'pongal');
  // Raise the schedule to 90 → it wins
  rows[0].priority = 90;
  assert.equal(S.resolveSiteTheme({ now: IST('2027-01-15T10:00:00'), rows }).slug, 'onam');
  // Equal priority (85): the explicit schedule beats the calendar entry
  rows[0].priority = 85;
  const d = S.resolveSiteTheme({ now: IST('2027-01-15T10:00:00'), rows });
  assert.equal(d.slug, 'onam');
  assert.equal(d.source, 'scheduled');
  // Two explicit schedules with equal priority (in a quiet February week): the later start wins
  const two = [
    { slug: 'holi', status: 'scheduled', priority: 70, tokens: tokens('holi'), starts_at: '2027-02-15T00:00:00+05:30', ends_at: '2027-02-25T00:00:00+05:30' },
    { slug: 'earth-day', status: 'scheduled', priority: 70, tokens: tokens('earth-day'), starts_at: '2027-02-18T00:00:00+05:30', ends_at: '2027-02-22T00:00:00+05:30' }
  ];
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-20T10:00:00'), rows: two }).slug, 'earth-day');
  // Same start too: slug A→Z
  two[1].starts_at = two[0].starts_at;
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-20T10:00:00'), rows: two }).slug, 'earth-day');
  // A calendar event with a higher priority still beats both (Women's Day, 78, on 6 Mar)
  const march = two.map((r) => ({ ...r, starts_at: '2027-03-01T00:00:00+05:30', ends_at: '2027-03-10T00:00:00+05:30' }));
  assert.equal(S.resolveSiteTheme({ now: IST('2027-03-06T10:00:00'), rows: march }).slug, 'womens-day-trekking');
  // Admin lowers Christmas Grand to 80 in the calendar → Christmas Luxury (86) wins 22–26 Dec
  const cal = S.defaultEventCalendar().map((e) => (e.slug === 'christmas-new-year-grand' ? { ...e, priority: 80 } : e));
  assert.equal(S.resolveSiteTheme({ now: IST('2026-12-24T10:00:00'), calendar: cal }).slug, 'christmas-luxury');
});

await test('A8. Future schedule: inactive before its start, live inside, gone after', () => {
  const rows = [{ slug: 'world-tourism-day', status: 'scheduled', priority: 99, tokens: tokens('world-tourism-day'), starts_at: '2027-02-01T09:00:00+05:30', ends_at: '2027-02-02T09:00:00+05:30' }];
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-01T08:59:59'), rows }).slug, 'forest-standard');
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-01T09:00:00'), rows }).slug, 'world-tourism-day');
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-02T09:00:00'), rows }).slug, 'forest-standard');
  assert.equal(new Date(S.resolveSiteTheme({ now: IST('2027-01-31T10:00:00'), rows }).nextChangeAt).toISOString(), '2027-02-01T03:30:00.000Z');
});

await test('A9. Manual activation overrides automatic until its expiry, then automatic resumes', () => {
  const settings = { mode: 'manual', manual_slug: 'diwali-festival', manual_starts_at: '2026-12-24T09:00:00+05:30', manual_expires_at: '2026-12-27T00:00:00+05:30' };
  const live = S.resolveSiteTheme({ now: IST('2026-12-25T12:00:00'), settings });
  assert.equal(live.slug, 'diwali-festival');
  assert.equal(live.source, 'manual');
  assert.equal(live.mode, 'manual');
  assert.equal(new Date(live.nextChangeAt).toISOString(), '2026-12-26T18:30:00.000Z', 'expiry announced');
  // Before the manual start → automatic
  assert.equal(S.resolveSiteTheme({ now: IST('2026-12-24T08:59:59'), settings }).slug, 'christmas-new-year-grand');
  // Manual expiry → automatic returns without any admin action
  const after = S.resolveSiteTheme({ now: IST('2026-12-27T00:00:00'), settings });
  assert.equal(after.slug, 'christmas-new-year-grand');
  assert.equal(after.source, 'calendar');
});

await test('A10. No permanent override: a manual mode without expiry and an untimed activation are ignored', () => {
  const noExpiry = { mode: 'manual', manual_slug: 'holi', manual_expires_at: null };
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-10T12:00:00'), settings: noExpiry }).slug, 'forest-standard');
  const permanentRow = [{ slug: 'holi', status: 'active', is_active: true, priority: 100, tokens: tokens('holi'), starts_at: null, ends_at: null }];
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-10T12:00:00'), rows: permanentRow }).slug, 'forest-standard');
  // A time-boxed activation is honoured until it ends
  const boxed = [{ ...permanentRow[0], ends_at: '2027-02-11T00:00:00+05:30' }];
  const d = S.resolveSiteTheme({ now: IST('2027-02-10T12:00:00'), rows: boxed });
  assert.equal(d.slug, 'holi');
  assert.equal(d.source, 'activation');
  assert.deepEqual(S.validateManualOverride({ slug: 'holi', expiresAt: null, now: IST('2027-02-10T12:00:00') }).length, 1);
  assert.match(S.validateManualOverride({ slug: 'holi', expiresAt: '2027-06-10T12:00:00+05:30', now: IST('2027-02-10T12:00:00') })[0], /at most 90 days/);
  assert.deepEqual(S.validateManualOverride({ slug: 'holi', expiresAt: '2027-02-12T12:00:00+05:30', now: IST('2027-02-10T12:00:00') }), []);
});

await test('A11. Return to automatic: mode automatic ignores stale manual fields', () => {
  const settings = { mode: 'automatic', manual_slug: 'diwali-festival', manual_expires_at: '2026-12-27T00:00:00+05:30' };
  const d = S.resolveSiteTheme({ now: IST('2026-12-25T12:00:00'), settings });
  assert.equal(d.slug, 'christmas-new-year-grand');
  assert.equal(d.mode, 'automatic');
});

await test('A12. Pause automatic (restore default): default until the resume time; manual still wins', () => {
  const settings = { mode: 'automatic', auto_paused_until: '2026-12-26T00:00:00+05:30' };
  const p = S.resolveSiteTheme({ now: IST('2026-12-25T12:00:00'), settings });
  assert.equal(p.slug, 'forest-standard');
  assert.equal(p.source, 'paused');
  assert.equal(S.resolveSiteTheme({ now: IST('2026-12-26T00:00:00'), settings }).slug, 'christmas-new-year-grand');
  const both = { ...settings, mode: 'manual', manual_slug: 'onam', manual_expires_at: '2026-12-26T00:00:00+05:30' };
  assert.equal(S.resolveSiteTheme({ now: IST('2026-12-25T12:00:00'), settings: both }).slug, 'onam');
  assert.match(S.validatePauseUntil('2027-02-01T00:00:00+05:30', IST('2026-12-25T12:00:00'))[0], /at most 30 days/);
});

await test('A13. Movable festivals need admin-confirmed dates (no invented lunar dates)', () => {
  const base = S.defaultEventCalendar();
  const diwali = base.find((e) => e.slug === 'diwali-festival');
  assert.equal(diwali.rule, 'confirmed_dates');
  assert.deepEqual(diwali.dates, []);
  assert.equal(at('2027-10-29T12:00:00').slug, 'forest-standard', 'no confirmed date → never automatic');
  const cal = base.map((e) => (e.slug === 'diwali-festival'
    ? { ...e, dates: [{ starts_at: '2027-10-28T00:00:00+05:30', ends_at: '2027-11-02T00:00:00+05:30' }] }
    : e));
  assert.equal(S.resolveSiteTheme({ now: IST('2027-10-29T12:00:00'), calendar: cal }).slug, 'diwali-festival');
  // Makar Sankranti and Gudi Padwa exist and are confirmed-date events
  for (const slug of ['makar-sankranti', 'gudi-padwa']) {
    const e = base.find((x) => x.slug === slug);
    assert.ok(e, `${slug} in calendar`);
    assert.equal(e.rule, 'confirmed_dates');
  }
  // Sankranti shares 14 Jan with Pongal: Pongal (85) wins until the admin raises Sankranti
  const both = base.map((e) => (e.slug === 'makar-sankranti'
    ? { ...e, dates: [{ starts_at: '2027-01-14T00:00:00+05:30', ends_at: '2027-01-16T00:00:00+05:30' }] }
    : e));
  assert.equal(S.resolveSiteTheme({ now: IST('2027-01-14T10:00:00'), calendar: both }).slug, 'pongal');
  const raised = both.map((e) => (e.slug === 'makar-sankranti' ? { ...e, priority: 90 } : e));
  assert.equal(S.resolveSiteTheme({ now: IST('2027-01-14T10:00:00'), calendar: raised }).slug, 'makar-sankranti');
  // Window validation
  assert.equal(S.validateEventWindow({ startsAt: '2027-10-28T00:00:00+05:30', endsAt: '2027-12-28T00:00:00+05:30', now: IST('2027-01-01T00:00:00') }).length, 1);
});

await test('A14. Disabled calendar entries, bad rows and 29 Feb never activate', () => {
  const cal = S.defaultEventCalendar().map((e) => (e.slug === 'christmas-new-year-grand' ? { ...e, enabled: false } : e));
  assert.equal(S.resolveSiteTheme({ now: IST('2026-12-21T12:00:00'), calendar: cal }).slug, 'christmas-snowfall', 'next in priority (84) on 21 Dec');
  const bad = [
    { slug: 'holi', status: 'scheduled', priority: 99, tokens: { primary: 'red' }, starts_at: '2027-02-01T00:00:00+05:30', ends_at: '2027-02-03T00:00:00+05:30' },
    { slug: 'BAD SLUG', status: 'scheduled', priority: 99, tokens: tokens('holi'), starts_at: '2027-02-01T00:00:00+05:30', ends_at: '2027-02-03T00:00:00+05:30' },
    { slug: 'onam', status: 'archived', is_active: true, priority: 99, tokens: tokens('onam'), starts_at: null, ends_at: '2027-02-03T00:00:00+05:30' }
  ];
  assert.equal(S.resolveSiteTheme({ now: IST('2027-02-02T00:00:00'), rows: bad }).slug, 'forest-standard');
  assert.equal(S.isValidFixedDate(2, 29), false);
  assert.equal(S.normalizeCalendarEntry({ slug: 'x-day', rule: 'annual_fixed', month: 2, day: 29 }).rule, 'manual_only');
});

await test('A15. Server state parsing is strict; malformed answers fall back to local rules', () => {
  assert.equal(S.parseServerThemeState(null), null);
  assert.equal(S.parseServerThemeState({ effective: { slug: '<script>' }, server_now: '2026-12-25T00:00:00Z' }), null);
  assert.equal(S.parseServerThemeState({ effective: { slug: 'pongal' } }), null, 'server_now required');
  const ok = S.parseServerThemeState({
    server_now: '2026-12-25T06:30:00Z', mode: 'manual',
    manual: { slug: 'onam', starts_at: null, expires_at: '2026-12-26T18:30:00Z' },
    auto_paused_until: null,
    effective: { slug: 'onam', source: 'manual', starts_at: null, ends_at: '2026-12-26T18:30:00Z', priority: 100 },
    next_change_at: '2026-12-26T18:30:00Z',
    calendar: [{ slug: 'pongal', rule: 'annual_fixed', month: 1, day: 14, duration_days: 4, priority: 85, enabled: true, dates: [] }],
    theme_row: { slug: 'evil', tokens: {} }
  });
  assert.equal(ok.decision.slug, 'onam');
  assert.equal(ok.settings.mode, 'manual');
  assert.equal(ok.row, null, 'theme_row for another slug is ignored');
  assert.equal(ok.calendar.length, 1);
});

await test('A16. Every catalogue theme has a distinct festival design recipe and real links', async () => {
  const D = await import('../src/lib/festivalDesigns.js');
  const ids = core.FESTIVAL_THEME_LIBRARY.map((t) => t.experience.festivalDesign);
  assert.ok(ids.every(Boolean), 'all 46 themes have a recipe');
  assert.equal(new Set(ids).size, ids.length, 'no two themes share a recipe');
  const scenes = ids.map((id) => JSON.stringify(D.FESTIVAL_DESIGNS[id].scene));
  assert.equal(new Set(scenes).size, scenes.length, 'every hero scene is different');
  const routes = read('src/app/AppRouter.jsx');
  for (const id of ids) {
    const r = D.FESTIVAL_DESIGNS[id];
    assert.ok(r.categoryCards.length >= 6 && r.categoryCards.length <= 8, `${id} has 6–8 category cards`);
    for (const c of r.categoryCards) {
      const p = c.to.split(/[?#]/)[0].replace(/^\//, '');
      assert.ok(p === '' || routes.includes(`path="${p}"`), `${id}: ${c.to} is a real route`);
    }
  }
  // No prices, ratings or phone numbers baked into recipes or the catalogue copy
  const copy = read('src/lib/festivalDesigns.js') + read('src/lib/themeCatalog.js');
  assert.ok(!/₹\s?\d|Rs\.?\s?\d|\b\d(\.\d)?\s?★|\+91[\s-]?\d/.test(copy), 'no prices, ratings or phone numbers');
});

// ── Part B: staging SQL step 41 mirrors the same rules ──────────────────────
const S41 = 'ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql';
const S42 = 'ANTHARIKSHA_STAGING_SQL/42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql';

await test('B1. Step 41 is staging-only, guarded and keeps the 28 treks', () => {
  const sql = read(S41);
  assert.match(sql, /TARGET\s*:\s*Anthariksha Trekkers STAGING ONLY/);
  assert.match(sql, /NEVER RUN ON\s*:\s*Production/);
  assert.match(sql, /select count\(\*\) into v_treks from public\.treks;\s*if v_treks < 28 then/);
  assert.ok(!/\b(delete\s+from|truncate|update|insert\s+into)\s+public\.treks\b/i.test(sql), 'never writes public.treks');
  assert.ok(!/\bdrop\s+table\b/i.test(sql.replace(/^--.*$/gm, '')), 'drops no table');
  assert.ok(!/service_role_key|eyJhbGci|sk_live|supabase\.co\/.*apikey/i.test(sql + read(S42)), 'no secrets');
});

await test('B2. Step 41 calendar seed equals the JS calendar (generated, not hand-copied)', () => {
  const sql = read(S41);
  const m = /-- BEGIN GENERATED CALENDAR SEED[\s\S]*?values\s*([\s\S]*?)\s*on conflict \(slug\) do nothing;[\s\S]*?-- END GENERATED CALENDAR SEED/.exec(sql);
  assert.ok(m, 'generated seed block present');
  const rows = [...m[1].matchAll(/\('([a-z0-9-]+)', '((?:[^']|'')*)', '([a-z_]+)', (\d+), '([a-z_]+)', (null|\d+), (null|\d+), (null|\d+), (true|false)\)/g)]
    .map((r) => ({ slug: r[1], name: r[2].replace(/''/g, "'"), category: r[3], priority: Number(r[4]), rule: r[5], month: r[6] === 'null' ? null : Number(r[6]), day: r[7] === 'null' ? null : Number(r[7]), durationDays: r[8] === 'null' ? null : Number(r[8]), enabled: r[9] === 'true' }));
  const js = S.defaultEventCalendar().map(({ dates, ...e }) => e);
  assert.equal(rows.length, js.length, `${rows.length} seeded rows vs ${js.length} calendar entries`);
  assert.deepEqual(rows, js);
});

await test('B3. Step 41 RPCs: server clock, step-up MFA, audit, history, validated windows', () => {
  const sql = read(S41);
  for (const fn of ['get_site_theme_state', 'admin_set_theme_manual_override', 'admin_return_theme_to_automatic',
    'admin_pause_automatic_themes', 'admin_restore_default_theme', 'admin_update_theme_calendar_entry',
    'admin_confirm_theme_event_dates', 'admin_remove_theme_event_date', 'admin_publish_site_theme',
    'admin_rollback_site_theme', 'admin_activate_site_theme', 'sync_scheduled_site_themes']) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\(`), `${fn} defined`);
  }
  const adminFns = [...sql.matchAll(/create or replace function public\.(admin_[a-z_]+)\([\s\S]*?\n\$\$;/g)];
  assert.ok(adminFns.length >= 10);
  for (const [body, name] of adminFns) {
    assert.match(body, /_theme_publisher_ok\(\)/, `${name} checks the publisher role`);
    assert.match(body, /_require_admin_step_up\(\)/, `${name} requires step-up MFA`);
    if (name !== 'admin_activate_site_theme') assert.match(body, /_audit\(/, `${name} writes the audit log`);
  }
  assert.match(sql, /grant execute on function public\.get_site_theme_state\(\) to anon, authenticated/);
  assert.match(sql, /revoke all on table public\.site_theme_settings from public, anon, authenticated/);
  assert.match(sql, /revoke all on table public\.site_theme_calendar from public, anon, authenticated/);
  assert.match(sql, /interval '90 days'/, 'manual override capped at 90 days');
  assert.match(sql, /manual_expires_at timestamptz/, 'manual override always has an expiry column');
  assert.match(sql, /at time zone 'Asia\/Kolkata'/, 'IST calendar maths');
});

await test('B4. Step 42 verification covers anon isolation, decisions and the 28 treks', () => {
  const sql = read(S42);
  assert.match(sql, /28 treks preserved/);
  assert.match(sql, /get_site_theme_state/);
  assert.match(sql, /set local role anon/);
  assert.match(sql, /rollback;\s*$/m, 'verification never commits');
});

// ── Part D: public runtime (src/lib/theme.js + themeCore helpers) ───────────
const serverAnswer = (over = {}) => ({
  server_now: '2026-12-25T06:30:00.000Z',
  timezone: 'Asia/Kolkata',
  mode: 'automatic',
  manual: null,
  auto_paused_until: null,
  effective: { slug: 'christmas-new-year-grand', source: 'calendar', starts_at: '2026-12-19T18:30:00.000Z', ends_at: '2027-01-02T18:30:00.000Z', priority: 95 },
  next_change_at: '2027-01-02T18:30:00.000Z',
  calendar: S.defaultEventCalendar().map((e) => ({ slug: e.slug, name: e.name, category: e.category, priority: e.priority, rule: e.rule, month: e.month, day: e.day, duration_days: e.durationDays, enabled: e.enabled, dates: [] })),
  theme_row: null,
  ...over
});

await test('D1. The server decision is applied while it is valid, then the server rules continue until the next answer', () => {
  const received = Date.parse('2026-12-25T06:30:00Z');
  const snap = core.serverThemeSnapshot(serverAnswer(), received);
  assert.ok(snap, 'valid answer parsed');
  const d = core.decideSiteTheme(snap, IST('2026-12-28T10:00:00'));
  assert.equal(d.slug, 'christmas-new-year-grand');
  assert.equal(d.provisional, false, 'inside the window the server vouched for');
  const after = core.decideSiteTheme(snap, IST('2027-01-03T00:00:01'));
  assert.equal(after.provisional, true, 'after next_change_at the answer is provisional until the next request');
  assert.equal(after.slug, 'new-year-celebration', 'the server calendar hands over exactly like the database would');
  // Manual override from the server is honoured, then expires on time.
  const manual = core.serverThemeSnapshot(serverAnswer({
    mode: 'manual', manual: { slug: 'pongal', starts_at: '2026-12-24T18:30:00.000Z', expires_at: '2026-12-26T18:30:00.000Z' },
    effective: { slug: 'pongal', source: 'manual', starts_at: '2026-12-24T18:30:00.000Z', ends_at: '2026-12-26T18:30:00.000Z', priority: 100 },
    next_change_at: '2026-12-26T18:30:00.000Z'
  }), received);
  assert.equal(core.decideSiteTheme(manual, IST('2026-12-26T12:00:00')).slug, 'pongal');
  assert.equal(core.decideSiteTheme(manual, IST('2026-12-27T00:00:01')).slug, 'christmas-new-year-grand', 'manual expiry returns to automatic');
});

await test('D2. A wrong device clock does not change the theme (server-clock offset)', () => {
  // Device clock 3 days fast when the answer arrives.
  const deviceReceived = Date.parse('2026-12-28T06:30:00Z');
  const snap = core.serverThemeSnapshot(serverAnswer(), deviceReceived);
  assert.equal(snap.offsetMs, -3 * 24 * 3600 * 1000);
  const corrected = deviceReceived + snap.offsetMs;
  assert.equal(core.decideSiteTheme(snap, corrected).slug, 'christmas-new-year-grand');
  const rt = read('src/lib/theme.js');
  assert.match(rt, /decideSiteTheme\(snapshot, clock \+ offset\)/, 'runtime corrects the device clock');
});

await test('D3. Cache v2: public fields only, strict reading, v1 still understood', () => {
  const received = Date.parse('2026-12-25T06:30:00Z');
  const leaky = serverAnswer({
    manual_reason: 'internal note', updated_by: '00000000-0000-0000-0000-000000000000',
    theme_row: { slug: 'christmas-new-year-grand', name: 'X', tokens: tokens('christmas-new-year-grand'), status: 'published', secret: 'x' }
  });
  const raw = core.serializeThemeStateCache(leaky, received);
  assert.ok(!/manual_reason|updated_by|secret/.test(raw), 'admin-only fields are never cached');
  const back = core.readThemeStateCache(raw, received + 1000);
  assert.equal(back.state.decision.slug, 'christmas-new-year-grand');
  assert.equal(back.state.row.slug, 'christmas-new-year-grand');
  assert.equal(core.themeCacheKind(raw, received), 'state');
  assert.equal(core.readThemeStateCache(raw, received + core.THEME_CACHE_MAX_AGE_MS + 1), null, 'stale cache ignored');
  assert.equal(core.readThemeStateCache(core.serializeThemeStateCache(leaky, received + 3600000), received), null, 'future-dated cache ignored');
  for (const bad of ['{', 'null', '[]', JSON.stringify({ v: 2, savedAt: received, state: { effective: { slug: '../x' } } }), JSON.stringify({ v: 2, savedAt: received })]) {
    assert.equal(core.readThemeStateCache(bad, received), null, `rejects ${bad.slice(0, 40)}`);
  }
  assert.deepEqual(core.readThemeCache(raw, received), [], 'the v1 reader ignores v2');
  const v1 = core.serializeThemeCache([{ slug: 'pongal', status: 'active', is_active: true, tokens: tokens('pongal') }], received);
  assert.equal(core.themeCacheKind(v1, received), 'rows', 'a v1 cache marks a database without step 41');
  assert.equal(core.themeCacheKind(core.serializeThemeCache([], received), received), 'rows', 'even when nothing is live');
  assert.equal(core.themeCacheKind(null, received), null);
});

await test('D4. Theme content: published row, else catalogue design, else Forest Standard', () => {
  const row = { slug: 'pongal', name: 'Pongal (edited)', tokens: { primary: '#123456', accent: '#9A3A0A', surface: '#FDF8EE', sand: '#F7E9CC' }, banner_message: 'Edited banner', status: 'published' };
  const fromRow = core.themeForDecision({ slug: 'pongal', source: 'calendar', row });
  assert.equal(fromRow.name, 'Pongal (edited)');
  assert.equal(fromRow.tokens.primary, '#123456');
  assert.equal(fromRow.experience.festivalDesign, 'pongal_harvest', 'design kept from the catalogue');
  const fromCatalogue = core.themeForDecision({ slug: 'pongal', source: 'calendar', row: null });
  assert.equal(fromCatalogue.tokens.primary, tokens('pongal').primary);
  const tampered = core.themeForDecision({ slug: 'pongal', source: 'calendar', row: { ...row, tokens: { primary: 'url(x)' } } });
  assert.equal(tampered.tokens.primary, tokens('pongal').primary, 'invalid row tokens are never applied');
  assert.equal(core.themeForDecision({ slug: 'no-such-theme', source: 'manual', row: null }).slug, 'forest-standard');
  assert.equal(core.themeForDecision({ slug: 'forest-standard', source: 'default', row: null }).slug, 'forest-standard');
  assert.equal(core.themeForDecision({ slug: 'pongal', source: 'calendar', row: { ...row, slug: 'holi' } }).name, core.presetBySlug('pongal').name, 'a row for another theme is ignored');
});

await test('D5. First visit (no answer yet): built-in calendar, movable festivals wait for confirmed dates', () => {
  assert.equal(core.decideSiteTheme(null, IST('2026-12-25T12:00:00')).slug, 'christmas-new-year-grand');
  assert.equal(core.decideSiteTheme(null, IST('2027-01-15T09:00:00')).slug, 'pongal');
  assert.equal(core.decideSiteTheme(null, IST('2026-12-25T12:00:00')).provisional, true);
  assert.equal(core.decideSiteTheme(null, IST('2026-11-08T12:00:00')).slug, 'forest-standard', 'Diwali needs admin-confirmed dates');
});

await test('D6. Festival chrome variables and attributes switch cleanly between themes', () => {
  const xmas = core.themeCssVariables(core.rowToTheme(core.presetBySlug('christmas-new-year-grand'))).vars;
  const pongal = core.themeCssVariables(core.rowToTheme(core.presetBySlug('pongal'))).vars;
  const forest = core.themeCssVariables(core.rowToTheme(null)).vars;
  for (const v of core.FESTIVAL_VARIABLES) {
    assert.ok(xmas[v] && pongal[v], `${v} set for festival designs`);
    assert.equal(forest[v], undefined, `${v} absent for Forest Standard`);
  }
  assert.notEqual(xmas['--anth-fest-header'], pongal['--anth-fest-header'], 'Christmas and Pongal headers differ');
  const rt = read('src/lib/theme.js');
  assert.match(rt, /\[\.\.\.BASE_VARIABLES, \.\.\.DERIVED_VARIABLES, \.\.\.FESTIVAL_VARIABLES\]/, 'stale festival variables are removed on switch');
  for (const attr of ['festivalDesign', 'festivalTone', 'heroScene', 'headerVariant', 'footerVariant']) assert.ok(rt.includes(`root.dataset.${attr}`), attr);
});

await test('D7. Runtime: server RPC first, safe fallback, previews stay in this browser', () => {
  const rt = read('src/lib/theme.js');
  assert.match(rt, /supabase\.rpc\(STATE_RPC\)/);
  assert.match(rt, /const STATE_RPC = 'get_site_theme_state'/);
  assert.match(rt, /PGRST202/, 'missing function detected');
  assert.match(rt, /42883/);
  assert.match(rt, /if \(res\.kind === 'legacy'\) return loadLegacyRows\(\)/, 'databases without step 41 keep the rows path');
  assert.match(rt, /\.catch\(\(\) => \{ \/\* keep the last known theme/, 'network errors keep the last known theme');
  assert.match(rt, /requestThemeState\(\)\.catch/, 'bootstrap starts the request before React mounts');
  assert.ok(!/innerHTML|dangerouslySetInnerHTML/.test(rt));
  assert.ok(!/\.(rpc|from)\([^)]*preview/i.test(rt), 'previews are never sent to the database');
  assert.match(rt, /if \(slot === 'live'\) return null;/, 'comparison window shows the public theme');
  assert.equal(core.PREVIEW_SLOT_KEYS.a, core.PREVIEW_STORAGE_KEY);
  assert.notEqual(core.PREVIEW_SLOT_KEYS.b, core.PREVIEW_SLOT_KEYS.a);
  const tok = tokens('pongal');
  const p = core.readPreview(JSON.stringify({ theme: { slug: 'pongal', name: 'P', tokens: tok }, expiresAt: Date.now() + 60000, label: 'As on <b>25 Dec</b>\u0000' }));
  assert.equal(p.previewLabel, 'As on b25 Dec/b', 'caption is plain text');
  const legal = read('src/modules/legal/LegalPages.jsx');
  assert.match(legal, /anth-admin-\* \(staff only\)/, 'preview slots are covered by the staff-only cookie policy row');
});

// ── Part C: optional PGlite run of the SQL decision function ────────────────
await test('C1. SQL get_site_theme_state() agrees with the JS resolver (PGlite simulation)', async () => {
  const simPath = process.env.THEME_SQL_SIM;
  if (!simPath || !fs.existsSync(simPath)) return 'SKIP';
  const sim = await import(pathToFileURL(path.resolve(simPath)).href);
  const result = await sim.compareWithJs({ resolveSiteTheme: S.resolveSiteTheme, defaultEventCalendar: S.defaultEventCalendar });
  assert.equal(result.mismatches.length, 0, JSON.stringify(result.mismatches.slice(0, 5)));
  assert.ok(result.cases >= 20, `${result.cases} cases compared`);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed, ${skipped} skipped.`);
if (failed > 0) process.exit(1);
