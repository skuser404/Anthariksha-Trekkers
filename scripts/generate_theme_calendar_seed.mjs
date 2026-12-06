/**
 * Prints the festival calendar seed used by staging step 41
 * (ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql).
 *
 *   node scripts/generate_theme_calendar_seed.mjs           → prints the block
 *   node scripts/generate_theme_calendar_seed.mjs --write   → replaces the block in step 41
 *
 * The seed comes from defaultEventCalendar() in src/lib/themeSchedule.js, so
 * the browser and the database start from the same rules.
 * scripts/test_theme_scheduler.mjs (B2) fails if the two ever drift apart.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultEventCalendar } from '../src/lib/themeSchedule.js';

const STEP41 = path.resolve('ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql');
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const n = (v) => (v == null ? 'null' : String(Number(v)));

export function calendarSeedBlock() {
  const rows = defaultEventCalendar().map((e) =>
    `  (${q(e.slug)}, ${q(e.name)}, ${q(e.category)}, ${n(e.priority)}, ${q(e.rule)}, ${n(e.month)}, ${n(e.day)}, ${n(e.durationDays)}, ${e.enabled ? 'true' : 'false'})`);
  return [
    '-- BEGIN GENERATED CALENDAR SEED (node scripts/generate_theme_calendar_seed.mjs --write)',
    'insert into public.site_theme_calendar (slug, name, category, priority, rule, month, day, duration_days, enabled)',
    'values',
    rows.join(',\n'),
    'on conflict (slug) do nothing;',
    '-- END GENERATED CALENDAR SEED'
  ].join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const block = calendarSeedBlock();
  if (process.argv.includes('--write')) {
    const sql = fs.readFileSync(STEP41, 'utf8');
    const re = /-- BEGIN GENERATED CALENDAR SEED[\s\S]*?-- END GENERATED CALENDAR SEED/;
    if (!re.test(sql)) throw new Error('Seed markers not found in step 41.');
    fs.writeFileSync(STEP41, sql.replace(re, () => block));
    console.log(`Step 41 calendar seed updated (${defaultEventCalendar().length} entries).`);
  } else {
    console.log(block);
  }
}
