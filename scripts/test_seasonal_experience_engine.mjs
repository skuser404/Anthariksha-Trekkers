import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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

await test('1. Catalog: all 46 requested themes across 4 groups + default Forest Standard', async () => {
  const t = await import('../src/lib/themeCore.js');
  // Dec 2026 festival-theme brief: Makar Sankranti and Gudi Padwa were required and
  // missing, so the catalogue grew from 44 to 46 (Indian Festivals 19 -> 21).
  assert.equal(t.FESTIVAL_THEME_LIBRARY.length, 46, 'exact 46 seasonal/festival/campaign themes');
  assert.equal(t.allAvailableThemes().length, 47, 'default + 46 themes = 47 total');

  const counts = t.FESTIVAL_THEME_LIBRARY.reduce((acc, item) => {
    acc[item.category] = (acc[item.category] || 0) + 1;
    return acc;
  }, {});
  assert.equal(counts.winter_christmas, 7);
  assert.equal(counts.indian_festivals, 21);
  assert.equal(counts.seasonal, 8);
  assert.equal(counts.tourism_campaigns, 10);

  // Verify unique slugs & WCAG contrast compliance across all 47 themes
  const slugs = new Set(t.allAvailableThemes().map((x) => x.slug));
  assert.equal(slugs.size, 47, 'all slugs unique');
  for (const item of t.allAvailableThemes()) {
    const { vars } = t.themeCssVariables(item);
    assert.ok(t.contrastRatio(vars['--anth-mountain-600'], '#FFFFFF') >= 4.5, `${item.slug} accent contrast >= 4.5`);
    assert.ok(t.contrastRatio(vars['--anth-forest-900'], '#FFFFFF') >= 7, `${item.slug} primary contrast >= 7`);
    assert.ok(t.contrastRatio(vars['--anth-mist-50'], '#18201D') >= 12, `${item.slug} surface contrast >= 12`);
    assert.ok(item.experience?.layoutArchetype, `${item.slug} sets layoutArchetype`);
    assert.ok(item.experience?.attribution, `${item.slug} sets image/art attribution`);
  }
});

await test('2. Flagship themes use genuinely distinct archetypes, artwork motifs, section orders & card styles', async () => {
  const t = await import('../src/lib/themeCore.js');
  const def = t.rowToTheme(null);
  assert.equal(def.slug, 'forest-standard');
  assert.equal(def.experience.layoutArchetype, 'editorial_left');

  const cw = t.presetBySlug('christmas-wonderland');
  const cs = t.presetBySlug('christmas-snowfall');
  const cl = t.presetBySlug('christmas-luxury');
  assert.notEqual(cw.experience.layoutArchetype, cs.experience.layoutArchetype);
  assert.notEqual(cs.experience.layoutArchetype, cl.experience.layoutArchetype);
  assert.equal(cs.experience.animationEffect, 'snowfall_heavy');
  assert.equal(cl.experience.cardVariant, 'luxury_gold_border');

  const pongal = t.presetBySlug('pongal');
  assert.equal(pongal.experience.layoutArchetype, 'cultural_panoramic_arch');
  assert.equal(pongal.experience.motif, 'pongal_harvest_kolam');
  // The destination explorer cards (homepage brief) sit straight under the hero
  // lead-in in every theme; heritage sightseeing stays Pongal's first section.
  assert.deepEqual(pongal.experience.sectionOrder.slice(0, 4), ['hero', 'category_cards', 'destination_explorer', 'sightseeing'], 'Pongal elevates Tamil Nadu heritage early');

  const shiv = t.presetBySlug('maha-shivaratri');
  assert.equal(shiv.experience.motif, 'shivaratri_moon_trishul');
  assert.equal(shiv.experience.cardVariant, 'sacred_moonlit');
  assert.equal(shiv.recurrence.dateRequiresConfirmation, true);

  const ind = t.presetBySlug('independence-day');
  assert.equal(ind.experience.layoutArchetype, 'patriotic_tricolour_frame');
  assert.equal(ind.experience.headerVariant, 'tricolour_stripe');
  assert.equal(ind.experience.motif, 'tricolour_chakra');

  const ny = t.presetBySlug('new-year-countdown');
  assert.equal(ny.experience.layoutArchetype, 'centered_celebration_countdown');
  assert.equal(ny.experience.animationEffect, 'fireworks');

  const grand = t.presetBySlug('christmas-new-year-grand');
  assert.equal(grand.experience.motif, 'grand_holiday_combo');
  assert.equal(grand.priority, 95);
});

await test('3. Countdown IST math computes accurate Days/Hours/Min/Sec and CountdownWidget stops on expiry', async () => {
  const { computeCountdownParts } = await import('../src/lib/themeCore.js');
  const target = '2027-01-01T00:00:00+05:30';
  const now = Date.parse('2026-12-31T18:00:00+05:30'); // 6 hours before New Year IST
  const p = computeCountdownParts(target, now);
  assert.equal(p.days, '00');
  assert.equal(p.hours, '06');
  assert.equal(p.minutes, '00');
  assert.equal(p.seconds, '00');
  assert.equal(p.targetYear, 2027);
  const decoSrc = read('src/modules/themes/ThemeDecorations.jsx');
  assert.match(decoSrc, /if \(isExpired\) return null;/, 'CountdownWidget must hide once explicit target passes');
  const heroSrc = read('src/modules/themes/FestivalSceneHero.jsx');
  assert.match(heroSrc, /if \(!live\) return null;/, 'CountdownPill must hide once target passes');
});

await test('4. IST Annual Recurrence & Lunar Date Confirmation guard', async () => {
  const t = await import('../src/lib/themeCore.js');
  // Fixed solar: Independence Day Aug 13 (3 days? wait catalog durationDays=5)
  const ind = t.presetBySlug('independence-day');
  const win = t.computeAnnualRecurrenceWindow(ind.recurrence, 2027);
  assert.equal(win.ok, true);
  assert.equal(win.timezone, 'Asia/Kolkata');
  // Aug 13 00:00 IST == Aug 12 18:30 UTC
  assert.equal(win.startsAt, '2027-08-12T18:30:00.000Z');

  // Movable lunar festival MUST NOT silently invent future dates
  const diwali = t.presetBySlug('diwali-festival');
  const rejected = t.computeAnnualRecurrenceWindow(diwali.recurrence, 2027);
  assert.equal(rejected.ok, false);
  assert.equal(rejected.requiresConfirmation, true);

  // Admin-confirmed lunar dates succeed in IST
  const confirmed = t.computeAnnualRecurrenceWindow(diwali.recurrence, 2027, { month: 10, day: 28, durationDays: 5 });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.startsAt, '2027-10-27T18:30:00.000Z');
});

await test('5. Deterministic priority resolution, overlap conflict & combined suggestion', async () => {
  const t = await import('../src/lib/themeCore.js');
  const rows = [
    {
      slug: 'christmas-wonderland',
      name: 'Christmas Wonderland',
      status: 'scheduled',
      priority: 82,
      tokens: t.presetBySlug('christmas-wonderland').tokens,
      starts_at: '2026-12-20T00:00:00+05:30',
      ends_at: '2027-01-03T00:00:00+05:30'
    },
    {
      slug: 'new-year-countdown',
      name: 'New Year Countdown',
      status: 'scheduled',
      priority: 92,
      tokens: t.presetBySlug('new-year-countdown').tokens,
      starts_at: '2026-12-28T00:00:00+05:30',
      ends_at: '2027-01-02T00:00:00+05:30'
    }
  ];

  // Before Dec 28 -> Christmas Wonderland active
  assert.equal(t.resolveEffectiveTheme(rows, Date.parse('2026-12-24T12:00:00+05:30')).row.slug, 'christmas-wonderland');
  // Dec 30 -> Both active, Priority 92 New Year Countdown wins
  assert.equal(t.resolveEffectiveTheme(rows, Date.parse('2026-12-30T12:00:00+05:30')).row.slug, 'new-year-countdown');
  // Strict overlap mode rejects unless allowOverlap = true
  const strictErrs = t.validateScheduleWindow({
    slug: 'christmas-new-year-grand',
    startsAt: '2026-12-22T00:00:00+05:30',
    endsAt: '2027-01-02T00:00:00+05:30',
    scheduled: rows,
    now: Date.parse('2026-12-01T00:00:00Z'),
    allowOverlap: false
  });
  assert.match(strictErrs[0], /Overlaps/);

  const priorityAllowedErrs = t.validateScheduleWindow({
    slug: 'christmas-new-year-grand',
    startsAt: '2026-12-22T00:00:00+05:30',
    endsAt: '2027-01-02T00:00:00+05:30',
    scheduled: rows,
    now: Date.parse('2026-12-01T00:00:00Z'),
    allowOverlap: true
  });
  assert.deepEqual(priorityAllowedErrs, []);

  // Conflict analyzer sees overlap and suggests grand combined theme
  const analysis = t.analyzeScheduleConflicts({
    slug: 'new-year-celebration',
    startsAt: '2026-12-25T00:00:00+05:30',
    endsAt: '2027-01-01T00:00:00+05:30',
    priority: 95,
    scheduled: rows
  });
  assert.ok(analysis.overlaps.length >= 1);
  assert.equal(analysis.winnerSlug, 'new-year-celebration');
  assert.equal(analysis.combinedSuggestion, 'christmas-new-year-grand');
});

await test('6. Graceful fallback on archived/disabled/malformed theme & safe local image whitelist', async () => {
  const t = await import('../src/lib/themeCore.js');
  assert.equal(t.isSafeThemeImageUrl('/images/web/waterfall-1600.webp'), true);
  assert.equal(t.isSafeThemeImageUrl('/images/../secret.webp'), false);
  assert.equal(t.isSafeThemeImageUrl('https://evil.example/evil.svg'), false);
  assert.equal(t.isSafeThemeImageUrl('javascript:alert(1)'), false);

  const archived = [
    { slug: 'diwali-festival', status: 'archived', is_active: true, tokens: t.presetBySlug('diwali-festival').tokens },
    { slug: 'holi', status: 'disabled', is_active: false, tokens: t.presetBySlug('holi').tokens, starts_at: '2026-01-01T00:00:00Z', ends_at: '2028-01-01T00:00:00Z' }
  ];
  assert.equal(t.resolveEffectiveTheme(archived, Date.parse('2026-12-20T00:00:00Z')).row, null, 'archived/disabled never rendered');

  // Sanitizes XSS in experienceConfig safely
  const sanitized = t.sanitizeExperienceConfig({
    heroHeadline: '<script>alert(1)</script>Happy Pongal',
    campaignCtaTo: 'javascript:alert(1)',
    layoutArchetype: 'invalid_archetype'
  }, 'pongal');
  assert.ok(!sanitized.heroHeadline.includes('<script>'));
  assert.equal(sanitized.campaignCtaTo, '/tamil-nadu');
  assert.equal(sanitized.layoutArchetype, 'cultural_panoramic_arch');
});

await test('7. Storefront & Studio UI integration: Hero layouts, overlays, reduced motion & responsive controls', () => {
  const home = read('src/modules/design_team/pages/HomePage.jsx');
  assert.match(home, /ExperienceHero/);
  assert.match(home, /festival_campaign/);

  const router = read('src/app/AppRouter.jsx');
  assert.match(router, /ThemeAtmosphereOverlay/);

  const css = read('src/index.css');
  const themeJs = read('src/lib/theme.js');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /html\[data-card-variant='luxury_gold_border'\]/);
  assert.match(css, /html\[data-footer-variant='luxury'\]/);
  assert.match(css, /html\[data-header-variant='tricolour'\]/);
  assert.match(css, /html\[data-btn-variant='gold_bevel'\]/);
  assert.match(themeJs, /root\.dataset\.headerVariant/);
  assert.match(themeJs, /root\.dataset\.footerVariant/);

  const studio = read('src/admin/modules/ThemeStudioView.jsx');
  for (const feature of ['Seasonal Experience Studio', 'theme_activation_history', 'admin_schedule_site_theme_v2', 'admin_set_theme_archive_status', 'Duplicate', 'New Theme', 'Asia/Kolkata']) {
    assert.ok(studio.includes(feature), `studio includes ${feature}`);
  }
});

await test('8. Staging SQL Step 37 & 38: Staging-only target, zero secrets, treks>=28 guard, permission isolation', () => {
  const s37 = read('ANTHARIKSHA_STAGING_SQL/37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql');
  const s38 = read('ANTHARIKSHA_STAGING_SQL/38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql');
  assert.match(s37, /TARGET\s*:\s*Anthariksha Trekkers STAGING ONLY \(uygidabjpzbcmmgwnrku\)/);
  assert.match(s37, /select count\(\*\) into v_treks from public\.treks;\s*if v_treks < 28 then/);
  assert.match(s37, /create table if not exists public\.theme_activation_history/);
  assert.match(s37, /create or replace function public\.sync_scheduled_site_themes/);
  assert.match(s37, /revoke all on function public\.sync_scheduled_site_themes\(timestamptz\) from public, anon, authenticated/);
  assert.match(s37, /create or replace function public\.admin_schedule_site_theme_v2/);
  assert.ok(!/\b(delete\s+from|truncate|update)\s+public\.treks\b/i.test(s37), 'never modifies public.treks');
  assert.ok(!/service_role_key|eyJhbGci/i.test(s37 + s38), 'no hardcoded keys/secrets');
  assert.match(s38, /28 treks preserved/);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
