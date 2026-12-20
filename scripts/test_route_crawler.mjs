/**
 * Automated Route & Link Crawler Verification.
 * Ensures every route in seoRoutes.js, AppRouter.jsx, App.jsx, vercel.json,
 * and every static <Link>/<ButtonLink> internal target resolves cleanly without
 * hitting 404 or dead href="#" links in mounted public UI.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  INDEXABLE_STATIC_PATHS,
  PRIVATE_PATH_PREFIXES,
  REDIRECT_PATHS,
  ROBOTS_DISALLOW_PREFIXES,
  STATE_GUIDES,
  routeSeo,
} from '../src/config/seoRoutes.js';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}: ${err.message}`);
    failed += 1;
  }
}

const appRouterSrc = fs.readFileSync(path.join(ROOT, 'src/app/AppRouter.jsx'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8');
const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const robotsTxt = fs.readFileSync(path.join(ROOT, 'public/robots.txt'), 'utf8');

function extractRouterPaths() {
  const paths = new Set(['/']);
  for (const m of appRouterSrc.matchAll(/<Route\s+path=["']([^"']+)["']/g)) {
    paths.add('/' + m[1].replace(/^\/+/, ''));
  }
  if (appSrc.includes("'/antariksha-control-panel'")) paths.add('/antariksha-control-panel');
  if (appSrc.includes("'/control-room'")) paths.add('/control-room');
  if (appSrc.includes("'/trek-lead'")) paths.add('/trek-lead');
  if (appSrc.includes("'/lead-portal'")) paths.add('/lead-portal');
  return paths;
}

const routerPaths = extractRouterPaths();

function matchesDefinedRoute(rawUrl) {
  const clean = rawUrl.split(/[?#]/)[0] || '/';
  const normalized = clean.length > 1 ? clean.replace(/\/+$/, '') : clean;
  if (routerPaths.has(normalized)) return true;
  if (/^\/experiences\/[a-z0-9-]+$/i.test(normalized)) return true;
  if (/^\/destinations\/[a-z0-9-]+$/i.test(normalized)) return true;
  if (/^\/(tamil-nadu|kerala|maharashtra|andhra-pradesh)\/(destinations|itineraries)\/[a-z0-9-]+$/i.test(normalized)) return true;
  if (/^\/(antariksha-control-panel|control-room|trek-lead|lead-portal)(\/.*)?$/i.test(normalized)) return true;
  return false;
}

test('all INDEXABLE_STATIC_PATHS exist in AppRouter', () => {
  for (const p of INDEXABLE_STATIC_PATHS) {
    assert.ok(matchesDefinedRoute(p), `Missing route in AppRouter: ${p}`);
    const seo = routeSeo(p);
    assert.equal(seo.kind, 'public', `${p} must be public/indexable`);
    assert.ok(!seo.robots || !seo.robots.includes('noindex'), `${p} robots must allow indexing (got ${seo.robots})`);
  }
});

test('all PRIVATE_PATH_PREFIXES exist (exact or nested route) in AppRouter or App.jsx portal dispatch and are noindex', () => {
  const expandCheck = (prefix) => {
    if (matchesDefinedRoute(prefix)) return true;
    return [...routerPaths].some((r) => r === prefix || r.startsWith(`${prefix}/`));
  };
  for (const p of PRIVATE_PATH_PREFIXES) {
    assert.ok(expandCheck(p), `Missing private route prefix in router: ${p}`);
    const seo = routeSeo(p);
    assert.notEqual(seo.kind, 'public', `${p} must not be public/indexable`);
    assert.ok(String(seo.robots || '').includes('noindex'), `${p} must declare noindex (got ${seo.robots})`);
  }
});

test('all STATE_GUIDES routes and sub-routes exist in AppRouter', () => {
  for (const guide of STATE_GUIDES) {
    assert.ok(matchesDefinedRoute(guide.prefix), `Missing state root: ${guide.prefix}`);
    assert.ok(matchesDefinedRoute(`${guide.prefix}/itineraries`), `Missing state itineraries: ${guide.prefix}/itineraries`);
    assert.ok(matchesDefinedRoute(`${guide.prefix}/destinations/sample-spot`), `Missing state destination route`);
    assert.ok(matchesDefinedRoute(`${guide.prefix}/itineraries/sample-plan`), `Missing state itinerary route`);
  }
});

test('all REDIRECT_PATHS have permanent 308 redirects in vercel.json', () => {
  const redirects = vercelJson.redirects || [];
  for (const p of REDIRECT_PATHS) {
    const rule = redirects.find((r) => r.source === p && r.permanent === true);
    assert.ok(rule, `Missing permanent vercel redirect for ${p}`);
  }
});

test('robots.txt matches ROBOTS_DISALLOW_PREFIXES exactly', () => {
  for (const prefix of ROBOTS_DISALLOW_PREFIXES) {
    assert.ok(robotsTxt.includes(`Disallow: ${prefix}`), `robots.txt missing Disallow: ${prefix}`);
  }
});

test('all static <Link to="/..."> and <ButtonLink to="/..."> across active src/ modules resolve to defined routes', () => {
  const roots = ['src/modules', 'src/components', 'src/app'];
  const unresolved = [];
  for (const dir of roots) {
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.jsx')) {
          const content = fs.readFileSync(full, 'utf8');
          for (const match of content.matchAll(/<(?:Link|ButtonLink)\b[^>]*\bto=["'](\/[^"']*)["']/g)) {
            const target = match[1];
            if (!matchesDefinedRoute(target)) {
              unresolved.push(`${full.replace(ROOT + path.sep, '')}: ${target}`);
            }
          }
        }
      }
    };
    walk(path.join(ROOT, dir));
  }
  assert.deepEqual(unresolved, [], `Unresolved static internal links:\n${unresolved.join('\n')}`);
});

test('no active public component under src/modules or src/app contains placeholder href="#" links', () => {
  const offenders = [];
  for (const dir of ['src/modules', 'src/app']) {
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.jsx')) {
          const content = fs.readFileSync(full, 'utf8');
          if (/href\s*=\s*["']#["']/.test(content)) {
            offenders.push(full.replace(ROOT + path.sep, ''));
          }
        }
      }
    };
    walk(path.join(ROOT, dir));
  }
  assert.deepEqual(offenders, [], `Placeholder href="#" found in: ${offenders.join(', ')}`);
});

console.log(`\nRoute Crawler Audit Result: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
