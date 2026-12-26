/**
 * Vite build plugin: writes <outDir>/sitemap.xml after every `vite build`
 * (npm run build, build:production, build:staging). See scripts/sitemap.mjs.
 *
 * The generator is imported only when a build finishes, so the dev server never
 * loads the catalogue data. Production mode reads published rows from the
 * production database with the public anon key; other modes, or SITEMAP_OFFLINE=1,
 * use the static catalogue. A database failure never fails the build; a bug in
 * the generator does, so a broken sitemap is never deployed silently.
 *
 * It also writes <outDir>/404.html and <outDir>/app-shell.html, both noindex. vercel.json
 * rewrites only the app's real routes to /app-shell (a page with its own HTML file is served
 * first); any other address falls through to 404.html, which Vercel serves with HTTP status
 * 404. The rewrites used to point at /index.html, which Vercel does not serve while
 * cleanUrls is on (it redirects to "/"), so every rewritten route answered 404.
 *
 * Sitemap = prerendered pages only (doc 42, task T-04). The prerender step skips any URL it
 * cannot build from the static catalogue (for example a database-only state place, or a trek
 * whose database slug differs from its static slug). Such a URL would be served the noindex
 * app shell while the sitemap still listed it: Search Console's "Excluded by 'noindex' tag"
 * for pages in a sitemap. After prerendering, every sitemap URL without a written page is
 * dropped and the sitemap is rewritten, with a warning naming each one.
 */
import { existsSync } from 'node:fs';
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
      const indexHtml = resolve(config.root, config.build.outDir, 'index.html');
      const { writeSitemap, writeSitemapEntries, partitionByPrerenderedPage } = await import(pathToFileURL(resolve(config.root, 'scripts/sitemap.mjs')).href);
      const { prerenderSitemapRoutes, writeUtilityShells } = await import(pathToFileURL(resolve(config.root, 'scripts/prerender.mjs')).href);
      const env = loadEnv(config.mode, config.root, 'VITE_');
      const useDatabase = config.mode === 'production' && process.env.SITEMAP_OFFLINE !== '1';
      const outDir = resolve(config.root, config.build.outDir);
      const outFile = resolve(outDir, 'sitemap.xml');
      const result = await writeSitemap(outFile, {
        useDatabase,
        supabaseUrl: env.VITE_SUPABASE_URL || '',
        anonKey: env.VITE_SUPABASE_ANON_KEY || ''
      });
      if (existsSync(indexHtml)) {
        await writeUtilityShells({ outDir }); // before the homepage text is added to index.html
        const pre = await prerenderSitemapRoutes({ outDir, entries: result.entries });
        console.log(`[prerender] ${pre.count} static SEO pages → ${config.build.outDir}/`);
        const { kept, missing } = partitionByPrerenderedPage(outDir, result.entries);
        if (missing.length) {
          result.entries = kept;
          Object.assign(result, await writeSitemapEntries(outFile, result.entries));
          console.warn(
            `[sitemap] dropped ${missing.length} URL(s) with no prerendered page (they would serve the noindex app shell): ` +
              missing.map((e) => e.loc.replace(/^https:\/\/[^/]+/, '')).join(', ')
          );
        }
      }
      if (result.warning) console.warn(`[sitemap] ${result.warning}`);
      const c = result.counts;
      console.log(
        `[sitemap] ${result.entries.length} URLs → ${config.build.outDir}/sitemap.xml (${result.source}; ` +
          `pages ${c.pages}, treks ${c.treks}, explorer ${c.explorerPlaces}, state guides ${c.stateGuides}, ` +
          `state destinations ${c.stateDestinations}, itineraries ${c.stateItineraries}, excluded treks ${c.excludedTreks}, ` +
          `coming soon ${c.comingSoonTreks || 0})`
      );
      if (result.index) console.log(`[sitemap] split into ${result.files.length - 1} files; sitemap.xml is the sitemap index`);
      if (result.skipped.length) console.warn(`[sitemap] skipped ${result.skipped.length} non-indexable or malformed entries`);
    }
  };
}
