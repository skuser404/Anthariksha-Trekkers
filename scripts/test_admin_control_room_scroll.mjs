// Regression test for Admin Control Room independent vertical scroll layout.
// Verifies src/admin/Dashboard.jsx preserves viewport-locked dual scroll containers
// (fixed header, pinned sidebar header/filter, independent scrolling <nav> and <main>,
// overscroll-contain, min-h-0, mobile drawer backdrop, and no window.scrollTo on section change).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'src/admin/Dashboard.jsx'), 'utf8');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n`, err.message);
    process.exitCode = 1;
  }
}

test('1. Root admin shell locks viewport height (100dvh) and blocks document overflow', () => {
  const shellMatch = src.match(/data-testid="admin-shell"[\s\S]*?>/);
  assert.ok(shellMatch, 'admin-shell container missing');
  assert.match(shellMatch[0], /h-\[100dvh\]/);
  assert.match(shellMatch[0], /h-screen/);
  assert.match(shellMatch[0], /flex flex-col/);
  assert.match(shellMatch[0], /overflow-hidden/);
});

test('2. Top header is shrink-0 outside both scroll areas', () => {
  assert.match(src, /<header className="shrink-0 z-50/);
  assert.ok(!/<header className="sticky top-0/.test(src), 'header should not rely on document sticky');
});

test('3. Middle flex row includes min-h-0 and overflow-hidden so children can scroll independently', () => {
  assert.match(src, /<div className="flex-1 min-h-0 flex relative overflow-hidden">/);
});

test('4. Sidebar keeps heading/filter pinned while only <nav> scrolls independently', () => {
  const asideMatch = src.match(/data-testid="admin-sidebar"[\s\S]*?>/);
  assert.ok(asideMatch, 'admin-sidebar missing');
  assert.match(asideMatch[0], /flex-col/);
  assert.match(asideMatch[0], /min-h-0/);
  assert.match(asideMatch[0], /overflow-hidden/);
  assert.match(asideMatch[0], /w-72/);

  // Control Centre pinned header block inside sidebar
  assert.match(src, /className="shrink-0 p-4 pb-3 border-b border-cream\/10"[\s\S]*?Control Centre[\s\S]*?Filter modules/);

  // Scrollable nav list inside sidebar
  const navMatch = src.match(/data-testid="admin-sidebar-nav"[\s\S]*?>/);
  assert.ok(navMatch, 'admin-sidebar-nav missing');
  assert.match(navMatch[0], /flex-1/);
  assert.match(navMatch[0], /min-h-0/);
  assert.match(navMatch[0], /overflow-y-auto/);
  assert.match(navMatch[0], /overscroll-contain/);
  assert.match(navMatch[0], /data-lenis-prevent/);
});

test('5. Main workspace is an independent scroll container with min-h-0, min-w-0, and generous bottom padding', () => {
  const mainMatch = src.match(/<main[\s\S]*?data-testid="admin-main"[\s\S]*?>/);
  assert.ok(mainMatch, 'admin-main missing');
  assert.match(mainMatch[0], /ref=\{mainRef\}/);
  assert.match(mainMatch[0], /flex-1/);
  assert.match(mainMatch[0], /min-h-0/);
  assert.match(mainMatch[0], /min-w-0/);
  assert.match(mainMatch[0], /overflow-y-auto/);
  assert.match(mainMatch[0], /overflow-x-hidden/);
  assert.match(mainMatch[0], /overscroll-contain/);
  assert.match(mainMatch[0], /data-lenis-prevent/);
  assert.match(mainMatch[0], /pb-14/);
});

test('6. Section switching resets only mainRef scrollTop, never window scroll', () => {
  assert.match(src, /mainRef\.current\?\.scrollTo\(\{\s*top:\s*0\s*\}\)/);
  assert.ok(!/window\.scrollTo\(\{\s*top:\s*0\s*\}\)/.test(src), 'must not call window.scrollTo on section change');
});

test('7. Mobile drawer includes backdrop and keeps desktop hidden/lg:flex behavior', () => {
  assert.match(src, /aria-label="Close admin navigation"/);
  assert.match(src, /mobileNavOpen\s*\?\s*'absolute inset-y-0 left-0 z-40 flex shadow-2xl'\s*:\s*'hidden lg:flex'/);
  assert.match(src, /max-w-\[85vw\]/);
});

console.log(`\nAdmin Control Room scroll tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
