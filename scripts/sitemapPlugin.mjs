/**
 * Vite build plugin: writes <outDir>/sitemap.xml after every `vite build`
 * (npm run build, build:production, build:staging). See scripts/sitemap.mjs.
 *
 * The generator is imported only when a build finishes, so the dev server never
 * loads the catalogue data. Production mode reads published rows from the
 * production database with the public anon key; other modes, or SITEMAP_OFFLINE=1,
 * use the static catalogue. A database failure never fails the build; a bug in
 * the generator does, so a broken sitemap is never deployed silently.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';

export function sitemapPlugin() {
  let config;
  return {
    name: 'anthariksha-sitemap',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    async closeBundle() {
      const { writeSitemap } = await import(pathToFileURL(resolve(config.root, 'scripts/sitemap.mjs')).href);
      const env = loadEnv(config.mode, config.root, 'VITE_');
      const useDatabase = config.mode === 'production' && process.env.SITEMAP_OFFLINE !== '1';
      const outFile = resolve(config.root, config.build.outDir, 'sitemap.xml');
      const result = await writeSitemap(outFile, {
        useDatabase,
        supabaseUrl: env.VITE_SUPABASE_URL || '',
        anonKey: env.VITE_SUPABASE_ANON_KEY || ''
      });
      if (result.warning) console.warn(`[sitemap] ${result.warning}`);
      const c = result.counts;
      console.log(
        `[sitemap] ${result.entries.length} URLs → ${config.build.outDir}/sitemap.xml (${result.source}; ` +
          `pages ${c.pages}, treks ${c.treks}, explorer ${c.explorerPlaces}, state guides ${c.stateGuides}, ` +
          `state destinations ${c.stateDestinations}, itineraries ${c.stateItineraries}, excluded treks ${c.excludedTreks})`
      );
      if (result.skipped.length) console.warn(`[sitemap] skipped ${result.skipped.length} non-indexable or malformed entries`);
    }
  };
}
