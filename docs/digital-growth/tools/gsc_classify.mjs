#!/usr/bin/env node
/**
 * gsc_classify.mjs: fills the doc 35 tracker from Search Console "Page indexing" exports.
 *
 * Read-only. It makes plain GET requests to the public site (the live sitemap and each
 * exported URL) and writes two files to the output folder. It needs no credentials and
 * no packages beyond Node 18+. It never submits anything to Google.
 *
 * Input: one folder per not-indexed reason. In Search Console open Indexing > Pages,
 * click a reason, then Export > Download CSV, and unzip it. The folder holds Table.csv
 * (URL, Last crawled) and Metadata.csv, which names the issue. Pass the folders, or one
 * parent folder that contains them:
 *
 *   node docs/digital-growth/tools/gsc_classify.mjs <folder> [<folder> ...] [--out <dir>]
 *
 * Instead of folders you can pass a single CSV with the header "URL,Reason[,Last crawled]".
 *
 * Output (default ./gsc_out): tracker.csv, with the columns doc 35 §5 asks for, and
 * summary.md, with counts by reason and the URLs that need action.
 */
import fs from 'node:fs';
import path from 'node:path';

const ORIGIN = 'https://antharikshatrekkers.com';
const UA = 'Mozilla/5.0 (compatible; site-owner-index-audit/1.0)';
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? args[outIdx + 1] : 'gsc_out';
const inputs = args.filter((a, i) => a !== '--out' && i !== outIdx + 1);
if (!inputs.length) { console.error('usage: gsc_classify.mjs <export-folder|urls.csv> ... [--out dir]'); process.exit(2); }

// ---------- CSV ----------
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

// ---------- read exports ----------
function readFolder(dir) {
  const table = path.join(dir, 'Table.csv');
  if (!fs.existsSync(table)) return null;
  let reason = path.basename(dir);
  const meta = path.join(dir, 'Metadata.csv');
  if (fs.existsSync(meta)) {
    for (const [k, v] of parseCsv(fs.readFileSync(meta, 'utf8'))) if (/^issue$/i.test((k || '').trim()) && v) reason = v.trim();
  }
  const rows = parseCsv(fs.readFileSync(table, 'utf8'));
  const h = rows.shift().map((x) => x.trim().toLowerCase());
  const iu = h.findIndex((x) => x === 'url'); const ic = h.findIndex((x) => x.startsWith('last crawled'));
  return rows.map((r) => ({ url: r[iu].trim(), reason, lastCrawled: ic >= 0 ? r[ic] : '' }));
}
const items = [];
for (const inp of inputs) {
  const st = fs.statSync(inp);
  if (st.isFile()) {
    const rows = parseCsv(fs.readFileSync(inp, 'utf8')); const h = rows.shift().map((x) => x.trim().toLowerCase());
    const iu = h.indexOf('url'), ir = h.indexOf('reason'), ic = h.findIndex((x) => x.startsWith('last crawled'));
    for (const r of rows) items.push({ url: r[iu].trim(), reason: (r[ir] || '').trim(), lastCrawled: ic >= 0 ? r[ic] : '' });
  } else {
    const direct = readFolder(inp);
    if (direct) items.push(...direct);
    else for (const sub of fs.readdirSync(inp)) { const p = path.join(inp, sub); if (fs.statSync(p).isDirectory()) { const got = readFolder(p); if (got) items.push(...got); } }
  }
}
if (!items.length) { console.error('No URLs found. Each export folder needs a Table.csv.'); process.exit(2); }

// ---------- live checks ----------
async function get(url, redirect = 'manual') {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try { return await fetch(url, { redirect, signal: ctl.signal, headers: { 'user-agent': UA } }); }
  finally { clearTimeout(t); }
}
const sitemapXml = await (await get(ORIGIN + '/sitemap.xml', 'follow')).text();
const SITEMAP = new Set([...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()));
const robotsTxt = await (await get(ORIGIN + '/robots.txt', 'follow')).text();
const DISALLOW = [...robotsTxt.matchAll(/^Disallow:\s*(\S+)/gim)].map((m) => m[1]);

const attr = (html, re) => (re.exec(html) || [])[1] || '';
async function inspect(url) {
  const r = { status: '', location: '', xrobots: '', robots: '', canonical: '', title: '' };
  try {
    const res = await get(url);
    r.status = res.status; r.location = res.headers.get('location') || ''; r.xrobots = res.headers.get('x-robots-tag') || '';
    if (res.status === 200) {
      const html = (await res.text()).slice(0, 200000);
      r.robots = attr(html, /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)/i);
      r.canonical = attr(html, /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i);
      r.title = attr(html, /<title>([^<]*)<\/title>/i);
    }
  } catch (e) { r.status = 'ERR ' + e.message.slice(0, 40); }
  return r;
}

// ---------- rules ----------
function classify(it, live) {
  const u = new URL(it.url); const inSitemap = SITEMAP.has(it.url);
  const noindex = /noindex/i.test(live.robots + ' ' + live.xrobots);
  const blocked = DISALLOW.some((d) => u.pathname.startsWith(d));
  const canonSelf = live.canonical && live.canonical.replace(/\/$/, '') === it.url.replace(/\/$/, '');
  const R = it.reason.toLowerCase();
  let should = 'No', tech = '', content = '', action = '', agent = 'None', validate = '', priority = 'P3';

  if (u.host !== 'antharikshatrekkers.com' || u.protocol !== 'https:') {
    tech = `Host or protocol variant (${u.protocol}//${u.host}); ${live.status} to ${live.location || '?'}`; action = 'None. The redirect is correct. Google indexes the target.'; validate = 'curl -I shows 308 to the https apex URL';
  } else if (/redirect/.test(R)) {
    tech = `${live.status} redirect to ${live.location || '?'}`; action = live.status >= 300 && live.status < 400 ? 'None. Keep linking to the target URL only.' : 'Check: Google saw a redirect that the site no longer serves.'; validate = 'curl -I'; if (inSitemap) { priority = 'P1'; action = 'Remove the redirecting URL from the sitemap (handoff).'; agent = 'Antigravity'; }
  } else if (/alternative page/.test(R)) {
    tech = `Canonical points to ${live.canonical || '(none)'}`; action = canonSelf ? 'Review: the canonical is now self, so Google may index this URL.' : 'None. This is expected for parameter or variant URLs.'; validate = 'View source: rel=canonical';
  } else if (/blocked by robots/.test(R)) {
    tech = blocked ? 'Disallowed in robots.txt (staff portal)' : 'No longer disallowed'; action = blocked ? 'None. This is intended.' : 'Re-check in URL Inspection.'; validate = 'robots.txt tester / URL Inspection';
  } else if (/noindex/.test(R)) {
    if (inSitemap) { should = 'Yes'; priority = 'P0'; tech = noindex ? 'Sitemap URL serves noindex' : `Sitemap URL; today it serves no noindex (status ${live.status})`; action = noindex ? 'Bug: remove the noindex or remove the URL from the sitemap (handoff).' : 'Google saw an older state. Inspect the live URL, then Validate fix.'; agent = noindex ? 'Antigravity' : 'Owner'; validate = 'URL Inspection > Test live URL: "Indexing allowed? Yes"'; }
    else { tech = noindex ? `Not in the sitemap; serves noindex (${live.robots || live.xrobots})` : 'Not in the sitemap; no noindex today'; action = noindex ? 'None. Private, customer or unknown-slug page; noindex is intended. If it is a dead slug, prefer a 404 (handoff E-14).' : 'Review the page.'; validate = 'View source / X-Robots-Tag'; }
  } else if (/duplicate/.test(R)) {
    should = inSitemap ? 'Yes' : 'No'; priority = inSitemap ? 'P1' : 'P3'; tech = `User canonical ${canonSelf ? 'self' : live.canonical || '(none)'}; Google picked another`; content = inSitemap ? 'Template-similar or thin page (see doc 29 §4 near-duplicate scores)' : (u.search ? 'Parameter variant of a canonical URL' : ''); action = inSitemap ? 'URL Inspection: note the Google-selected canonical. Make the page distinct (Sprint B1, content brief) and add internal links.' : 'None, unless the page should rank.'; agent = inSitemap ? 'Claude (content) + Antigravity (release)' : 'None'; validate = 'URL Inspection: "Google-selected canonical" equals the user canonical';
  } else if (/discovered|crawled/.test(R)) {
    should = inSitemap ? 'Yes' : 'Review'; priority = inSitemap ? 'P2' : 'P3'; tech = /discovered/.test(R) ? 'Not crawled yet (crawl queue or priority)' : 'Crawled but not indexed (quality or value signal)'; content = /crawled/.test(R) ? 'Check uniqueness and depth' : ''; action = inSitemap ? 'Add static inbound links (Sprint B1) and a lastmod. Request indexing only for P0/P1 pages.' : 'Not in the sitemap: check whether it should exist.'; agent = inSitemap ? 'Antigravity (release B1)' : 'Owner'; validate = 'Weekly: the status moves to Indexed';
  } else if (/404|not found|soft/.test(R)) {
    tech = `Status today ${live.status}`; action = inSitemap ? 'Bug: a sitemap URL is missing (handoff).' : 'None, if the URL never existed or was retired; 301 it if it has links.'; should = inSitemap ? 'Yes' : 'No'; priority = inSitemap ? 'P0' : 'P3'; agent = inSitemap ? 'Antigravity' : 'None'; validate = 'curl -I';
  } else {
    tech = `Reason not in the rule set; status ${live.status}`; action = 'Review by hand.'; should = 'Review'; agent = 'Claude';
  }
  return { should, tech, content, action, agent, validate, priority, inSitemap };
}

// ---------- run ----------
const seen = new Map();
for (const it of items) if (!seen.has(it.url + '|' + it.reason)) seen.set(it.url + '|' + it.reason, it);
const list = [...seen.values()];
const results = []; let k = 0;
async function worker() { while (k < list.length) { const it = list[k++]; const live = await inspect(it.url); results.push({ it, live, c: classify(it, live) }); } }
await Promise.all([worker(), worker(), worker(), worker()]);
results.sort((a, b) => a.c.priority.localeCompare(b.c.priority) || a.it.reason.localeCompare(b.it.reason) || a.it.url.localeCompare(b.it.url));

fs.mkdirSync(OUT, { recursive: true });
const head = ['URL', 'Google exclusion reason', 'Google last crawled', 'In live sitemap', 'Should be indexed', 'Technical cause', 'Content-quality cause', 'Corrective action', 'Responsible agent', 'Validation method', 'Priority', 'Live status today', 'Live robots today', 'Live canonical today', 'Submission date', 'Latest observed Google status'];
const lines = [head.join(',')].concat(results.map(({ it, live, c }) => [it.url, it.reason, it.lastCrawled, c.inSitemap ? 'Yes' : 'No', c.should, c.tech, c.content, c.action, c.agent, c.validate, c.priority, live.status, [live.robots, live.xrobots && 'X-Robots-Tag: ' + live.xrobots].filter(Boolean).join('; '), live.canonical, '', it.reason].map(esc).join(',')));
fs.writeFileSync(path.join(OUT, 'tracker.csv'), lines.join('\n') + '\n');

const byReason = {}; for (const { it, c } of results) { const b = (byReason[it.reason] ||= { n: 0, sitemap: 0, should: 0 }); b.n++; if (c.inSitemap) b.sitemap++; if (c.should === 'Yes') b.should++; }
const md = [`# Search Console export classification (${new Date().toISOString().slice(0, 10)})`, '', `${results.length} URL rows from ${inputs.length} input(s). Live sitemap: ${SITEMAP.size} URLs.`, '', '| Reason | URLs | In sitemap | Should be indexed |', '|---|---:|---:|---:|',
  ...Object.entries(byReason).map(([r, b]) => `| ${r} | ${b.n} | ${b.sitemap} | ${b.should} |`), '', '## Action needed (P0–P2)', '',
  ...results.filter((x) => x.c.priority !== 'P3').map(({ it, c }) => `- **${c.priority}** ${it.url}: ${it.reason}. ${c.action}`), ''];
fs.writeFileSync(path.join(OUT, 'summary.md'), md.join('\n'));
console.log(`classified ${results.length} rows -> ${path.join(OUT, 'tracker.csv')}`);
