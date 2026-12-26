/**
 * Build-time XML sitemap for https://antharikshatrekkers.com.
 *
 * The site is a Vite single-page app on Vercel. Vercel serves files from dist/
 * before the SPA rewrite in vercel.json, so writing dist/sitemap.xml makes
 * /sitemap.xml a real XML response instead of the app's 404 page.
 *
 * Which URLs are listed (route rules: src/config/seoRoutes.js):
 *   - fixed public pages (home, listings, information and legal pages);
 *   - trek pages /experiences/<slug>: the static catalogue (src/data/trekCatalog.js),
 *     which is what the app renders, minus any trek the database marks inactive or
 *     not published; the database slug wins when it is set, as in the app;
 *   - explorer pages /destinations/<place>: places (and their region/district/city)
 *     that hold at least one listed trek and have a written guide (GUIDE_PLACE_IDS);
 *   - state guides /<state>, /<state>/itineraries, /<state>/destinations/<slug>,
 *     /<state>/itineraries/<slug>: published rows, merged with the static guide data
 *     the same way src/lib/stateTourism.js merges them.
 * Never listed: admin, lead portal, login/register, account and other private or
 * utility pages, query-string variants, unpublished or inactive content.
 *
 * Database: production builds read the public catalogue with the anon key (the same
 * read the browser makes; row-level security applies). Any failure (network, timeout,
 * HTTP error) falls back to the static catalogue and the build continues. Staging and
 * local staging builds use the static catalogue only. Nothing here prints URLs or keys.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import {
  SITE_ORIGIN,
  INDEXABLE_STATIC_PATHS,
  GUIDE_PLACE_IDS,
  STATE_GUIDES,
  SLUG_PATTERN,
  absoluteUrl,
  routeSeo
} from '../src/config/seoRoutes.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { TREK_LOCATIONS } from '../src/data/trekLocations.js';
import { getPathSync } from '../src/lib/geography.js';
import { TAMIL_NADU_DESTINATIONS } from '../src/data/tamilNaduDestinations.js';
import { TAMIL_NADU_ITINERARIES } from '../src/data/tamilNaduItineraries.js';
import { KERALA_DESTINATIONS } from '../src/data/keralaDestinations.js';
import { KERALA_ITINERARIES } from '../src/data/keralaItineraries.js';
import { MAHARASHTRA_DESTINATIONS } from '../src/data/maharashtraDestinations.js';
import { MAHARASHTRA_ITINERARIES } from '../src/data/maharashtraItineraries.js';
import { ANDHRA_PRADESH_DESTINATIONS } from '../src/data/andhraPradeshDestinations.js';
import { ANDHRA_PRADESH_ITINERARIES } from '../src/data/andhraPradeshItineraries.js';

export const SITEMAP_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';

const STATE_DATA = {
  TN: { destinations: TAMIL_NADU_DESTINATIONS, itineraries: TAMIL_NADU_ITINERARIES },
  KL: { destinations: KERALA_DESTINATIONS, itineraries: KERALA_ITINERARIES },
  MH: { destinations: MAHARASHTRA_DESTINATIONS, itineraries: MAHARASHTRA_ITINERARIES },
  AP: { destinations: ANDHRA_PRADESH_DESTINATIONS, itineraries: ANDHRA_PRADESH_ITINERARIES }
};

const DB_QUERIES = {
  // select=* so a database without the step-43 columns (availability_status) still answers.
  treks: 'treks?select=*&limit=1000',
  destinations: 'destinations?select=id,slug,state_code,publication_status,place_type,updated_at&limit=5000',
  itineraries: 'itineraries?select=id,slug,state_code,publication_status,updated_at&limit=5000'
};

class SitemapSourceError extends Error {}

async function fetchTable(name, { supabaseUrl, anonKey, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/${DB_QUERIES[name]}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) throw new SitemapSourceError(`${name}: HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new SitemapSourceError(`${name}: unexpected response`);
    return rows;
  } catch (err) {
    if (err instanceof SitemapSourceError) throw err;
    throw new SitemapSourceError(`${name}: ${err?.name === 'AbortError' ? 'timeout' : 'network error'}`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ids of trips an admin unpublished or switched off (step 50 `get_hidden_trek_ids`).
 * Visitors cannot read those rows, so without this list the static copy of an
 * unpublished trip would still be listed. Missing function (before step 50) → null.
 */
async function fetchHiddenTrekIds({ supabaseUrl, anonKey, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/get_hidden_trek_ids`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: 'application/json' },
      signal: controller.signal
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new SitemapSourceError(`hidden trips: HTTP ${res.status}`);
    const ids = await res.json();
    return Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : null;
  } catch (err) {
    if (err instanceof SitemapSourceError) throw err;
    throw new SitemapSourceError(`hidden trips: ${err?.name === 'AbortError' ? 'timeout' : 'network error'}`);
  } finally {
    clearTimeout(timer);
  }
}

async function readDatabase(options) {
  const [treks, destinations, itineraries, hiddenTrekIds] = await Promise.all([
    fetchTable('treks', options),
    fetchTable('destinations', options),
    fetchTable('itineraries', options),
    fetchHiddenTrekIds(options)
  ]);
  return { treks, destinations, itineraries, hiddenTrekIds };
}

const isPublished = (row) => !row.publication_status || row.publication_status === 'published';

function lastmodOf(value) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || ''));
  return m ? m[1] : null;
}

/** Published guide items for one state, merged like src/lib/stateTourism.js. */
function mergeGuideItems(staticItems, dbRows, { isDbCandidate }) {
  const staticPublished = staticItems.filter((d) => d.publication_status === 'published' && d.place_type !== 'region');
  if (!dbRows) return staticPublished.map((d) => ({ slug: d.slug, lastmod: null }));
  const dbPublished = dbRows.filter((r) => r.publication_status === 'published' && isDbCandidate(r));
  const dbPublishedSlugs = new Set(dbPublished.map((r) => r.slug));
  const dbHiddenSlugs = new Set(dbRows.filter((r) => r.publication_status !== 'published').map((r) => r.slug));
  return [
    ...dbPublished.map((r) => ({ slug: r.slug, lastmod: lastmodOf(r.updated_at) })),
    ...staticPublished
      .filter((d) => !dbPublishedSlugs.has(d.slug) && !dbHiddenSlugs.has(d.slug))
      .map((d) => ({ slug: d.slug, lastmod: null }))
  ];
}

/**
 * Returns { entries: [{ loc, lastmod }], source, warning, counts, skipped }.
 * `useDatabase` false → static catalogue only. `fetchImpl` is injectable for tests.
 */
export async function collectSitemapEntries({
  useDatabase = false,
  supabaseUrl = '',
  anonKey = '',
  fetchImpl = globalThis.fetch,
  timeoutMs = 8000
} = {}) {
  let db = null;
  let warning = null;
  if (useDatabase) {
    if (!supabaseUrl || !anonKey || typeof fetchImpl !== 'function') {
      warning = 'database settings missing - static catalogue used';
    } else {
      try {
        db = await readDatabase({ supabaseUrl, anonKey, fetchImpl, timeoutMs });
      } catch (err) {
        warning = `database unavailable (${err.message}) - static catalogue used`;
      }
    }
  }

  const entries = [];
  const seen = new Set();
  const skipped = [];
  const counts = { pages: 0, treks: 0, explorerPlaces: 0, stateGuides: 0, stateDestinations: 0, stateItineraries: 0, excludedTreks: 0, comingSoonTreks: 0 };

  const add = (path, lastmod, bucket) => {
    const seo = routeSeo(path);
    if (!seo.index) {
      skipped.push(path);
      return;
    }
    const loc = seo.canonical;
    if (seen.has(loc)) return;
    seen.add(loc);
    entries.push(lastmod ? { loc, lastmod } : { loc });
    counts[bucket] += 1;
  };
  const slugOk = (slug, label) => {
    if (typeof slug === 'string' && SLUG_PATTERN.test(slug)) return true;
    skipped.push(`${label}:${String(slug)}`);
    return false;
  };

  for (const path of INDEXABLE_STATIC_PATHS) add(path, null, 'pages');

  // Treks: the committed app renders the static catalogue with database overrides.
  const trekRows = new Map((db?.treks || []).map((r) => [r.id, r]));
  const hiddenTrekIds = new Set(db?.hiddenTrekIds || []);
  const listedTrekIds = [];
  for (const trek of TREKS) {
    const row = trekRows.get(trek.id);
    if (hiddenTrekIds.has(trek.id) || (row && (row.is_active === false || !isPublished(row)))) {
      counts.excludedTreks += 1;
      continue;
    }
    // Coming Soon trips have no price, dates or bookable itinerary yet: not listed until they open.
    if (row && row.availability_status === 'coming_soon') {
      counts.comingSoonTreks += 1;
      continue;
    }
    if (trek.publicationStatus && trek.publicationStatus !== 'published') {
      counts.excludedTreks += 1;
      continue;
    }
    const slug = row?.slug || trek.slug || trek.id;
    if (!slugOk(slug, 'trek')) continue;
    add(`/experiences/${slug}`, lastmodOf(row?.updated_at), 'treks');
    listedTrekIds.push(trek.id);
  }

  // Explorer places that hold at least one listed trek (country nodes are filters, not pages).
  for (const id of listedTrekIds) {
    const placeId = TREK_LOCATIONS[id]?.place;
    if (!placeId) continue;
    for (const place of getPathSync(placeId)) {
      if (place.type === 'country' || !GUIDE_PLACE_IDS.includes(place.id) || !slugOk(place.id, 'place')) continue;
      add(`/destinations/${place.id}`, null, 'explorerPlaces');
    }
  }

  // State tourism guides.
  for (const guide of STATE_GUIDES) {
    const data = STATE_DATA[guide.code];
    if (!data) throw new Error(`sitemap: no guide data for state ${guide.code}`);
    add(guide.prefix, null, 'stateGuides');
    add(`${guide.prefix}/itineraries`, null, 'stateGuides');
    const destRows = db ? db.destinations.filter((r) => r.state_code === guide.code) : null;
    const itnRows = db ? db.itineraries.filter((r) => r.state_code === guide.code) : null;
    const destinations = mergeGuideItems(data.destinations, destRows && destRows.length ? destRows : null, {
      isDbCandidate: (r) => r.place_type !== 'region' && !String(r.id).startsWith('in-')
    });
    const itineraries = mergeGuideItems(data.itineraries, itnRows && itnRows.length ? itnRows : null, {
      isDbCandidate: () => true
    });
    for (const d of destinations) {
      if (slugOk(d.slug, `${guide.code}-destination`)) add(`${guide.prefix}/destinations/${d.slug}`, d.lastmod, 'stateDestinations');
    }
    for (const i of itineraries) {
      if (slugOk(i.slug, `${guide.code}-itinerary`)) add(`${guide.prefix}/itineraries/${i.slug}`, i.lastmod, 'stateItineraries');
    }
    // The state hub lists its places and itineraries, and the index lists the itineraries, so
    // their lastmod is the newest lastmod of what they list (doc 42, task T-05). A hub whose
    // items carry no date keeps no lastmod; a date is never invented.
    setLastmodIfKnown(entries, absoluteUrl(guide.prefix), [...destinations, ...itineraries]);
    setLastmodIfKnown(entries, absoluteUrl(`${guide.prefix}/itineraries`), itineraries);
  }

  for (const e of entries) {
    if (!e.loc.startsWith(`${SITE_ORIGIN}/`)) throw new Error('sitemap: URL outside the production origin');
  }
  if (entries[0]?.loc !== absoluteUrl('/')) throw new Error('sitemap: homepage missing');

  return { entries, source: db ? 'static catalogue + production database' : 'static catalogue', warning, counts, skipped };
}

/** Sets entry.lastmod to the newest valid YYYY-MM-DD lastmod among `items`, if any. */
export function setLastmodIfKnown(entries, loc, items) {
  const entry = entries.find((e) => e.loc === loc);
  if (!entry) return;
  const dates = items.map((x) => x?.lastmod).filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (dates.length) entry.lastmod = dates.sort().pop();
}

/** The file the prerender step writes for a sitemap URL (cleanUrls: /a/b → a/b.html). */
export function prerenderedFileFor(outDir, loc) {
  const path = loc.startsWith(SITE_ORIGIN) ? loc.slice(SITE_ORIGIN.length) || '/' : loc;
  return path === '/' ? join(outDir, 'index.html') : join(outDir, `${path.slice(1)}.html`);
}

/** Splits entries into those with a prerendered page in outDir and those without (doc 42 T-04). */
export function partitionByPrerenderedPage(outDir, entries) {
  const kept = [];
  const missing = [];
  for (const e of entries) (existsSync(prerenderedFileFor(outDir, e.loc)) ? kept : missing).push(e);
  return { kept, missing };
}

/** Writes sitemap.xml (or a sitemap index plus parts) for the given entries. */
export async function writeSitemapEntries(filePath, entries, { maxUrls = SITEMAP_MAX_URLS } = {}) {
  await mkdir(dirname(filePath), { recursive: true });
  const parts = splitSitemap(entries, maxUrls);
  if (!parts) {
    await writeFile(filePath, renderSitemapXml(entries), 'utf8');
    return { files: [basename(filePath)], index: false };
  }
  for (const part of parts) await writeFile(join(dirname(filePath), part.name), renderSitemapXml(part.entries), 'utf8');
  await writeFile(filePath, renderSitemapIndexXml(parts.map((p) => p.url)), 'utf8');
  return { files: [basename(filePath), ...parts.map((p) => p.name)], index: true };
}

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xmlEscape = (s) => String(s).replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);

export function renderSitemapXml(entries) {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<urlset xmlns="${SITEMAP_NAMESPACE}">`];
  for (const e of entries) {
    lines.push(
      e.lastmod
        ? `  <url><loc>${xmlEscape(e.loc)}</loc><lastmod>${xmlEscape(e.lastmod)}</lastmod></url>`
        : `  <url><loc>${xmlEscape(e.loc)}</loc></url>`
    );
  }
  lines.push('</urlset>', '');
  return lines.join('\n');
}

// The sitemap protocol allows 50,000 URLs (and 50 MB) per file. Above this margin the URLs are split
// into sitemap-1.xml, sitemap-2.xml … and sitemap.xml becomes a sitemap index, so robots.txt and the
// address submitted in Search Console stay the same.
export const SITEMAP_MAX_URLS = 45000;

export function renderSitemapIndexXml(fileUrls, lastmod = null) {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<sitemapindex xmlns="${SITEMAP_NAMESPACE}">`];
  for (const loc of fileUrls) {
    lines.push(
      lastmod
        ? `  <sitemap><loc>${xmlEscape(loc)}</loc><lastmod>${xmlEscape(lastmod)}</lastmod></sitemap>`
        : `  <sitemap><loc>${xmlEscape(loc)}</loc></sitemap>`
    );
  }
  lines.push('</sitemapindex>', '');
  return lines.join('\n');
}

export function splitSitemap(entries, maxUrls = SITEMAP_MAX_URLS) {
  if (entries.length <= maxUrls) return null;
  const parts = [];
  for (let i = 0; i < entries.length; i += maxUrls) parts.push(entries.slice(i, i + maxUrls));
  return parts.map((part, i) => ({ name: `sitemap-${i + 1}.xml`, url: absoluteUrl(`/sitemap-${i + 1}.xml`), entries: part }));
}

export async function writeSitemap(filePath, options, { maxUrls = SITEMAP_MAX_URLS } = {}) {
  const result = await collectSitemapEntries(options);
  const written = await writeSitemapEntries(filePath, result.entries, { maxUrls });
  return { ...result, ...written };
}
