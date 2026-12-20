/**
 * Shared helpers for the festival artwork (src/modules/themes/festival/*).
 * Everything here is deterministic: the same theme always draws the same
 * picture, on the first paint and after every refresh (no Math.random()).
 */

/** Small seeded PRNG (mulberry32). */
export function rng(seed) {
  let a = 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i += 1) a = (Math.imul(a ^ s.charCodeAt(i), 2654435761) + i) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mixes two hex colours (t = 0 → a, t = 1 → b). */
export function mix(a, b, t) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return `#${[0, 1, 2].map((i) => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Safe id prefix from React.useId() (colons are not valid inside url(#…)). */
export function idPrefix(reactId) {
  return `fx${String(reactId).replace(/[^a-zA-Z0-9]/g, '')}`;
}

/**
 * A ridge silhouette across [0, width] whose top wanders around `baseY`.
 * kind: 'round' (smooth hills), 'jagged' (peaks), 'mesa' (flat tops and cliffs).
 * Returns the outline plus the peak points (used for snow caps).
 */
export function ridgePath({ seed, baseY, amp, step = 120, width = 1600, bottom = 720, kind = 'round' }) {
  const r = rng(seed);
  const pts = [];
  for (let x = -step; x <= width + step; x += step) {
    const jitter = (r() - 0.5) * step * 0.55;
    const harmonic = 0.25 + 0.75 * r();
    const y = baseY - harmonic * amp;
    pts.push([Math.round(x + jitter), Math.round(y)]);
  }
  let d = `M${pts[0][0]} ${bottom} L${pts[0][0]} ${pts[0][1]}`;
  if (kind === 'jagged') {
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const dx = x1 - x0;
      const sx1 = Math.round(x0 + dx * (0.28 + r() * 0.14));
      const sy1 = Math.round(y0 + amp * (0.14 + r() * 0.16));
      const vx = Math.round(x0 + dx * (0.5 + (r() - 0.5) * 0.12));
      const vy = Math.round(Math.max(y0, y1) + amp * (0.24 + r() * 0.22));
      const sx2 = Math.round(x0 + dx * (0.72 + r() * 0.12));
      const sy2 = Math.round(y1 + amp * (0.1 + r() * 0.18));
      d += ` L${sx1} ${sy1} L${vx} ${vy} L${sx2} ${sy2} L${x1} ${y1}`;
    }
  } else if (kind === 'mesa') {
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const top = Math.min(y0, y1);
      d += ` L${x0 + 18} ${top} L${x1 - 30} ${top} L${x1 - 12} ${y1}`;
    }
  } else {
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const cx = Math.round((x0 + x1) / 2);
      d += ` Q${x0 + (cx - x0)} ${y0} ${cx} ${Math.round((y0 + y1) / 2)} T${x1} ${y1}`;
    }
  }
  d += ` L${pts[pts.length - 1][0]} ${bottom} Z`;
  return { d, peaks: pts };
}

/** Points along a sagging string from (x0, y0) to (x1, y1). */
export function catenary(x0, y0, x1, y1, sag, n) {
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)]);
  }
  return out;
}

export function catenaryPath(x0, y0, x1, y1, sag) {
  return `M${x0} ${y0} Q${(x0 + x1) / 2} ${y0 + sag * 2} ${x1} ${y1}`;
}

/** Five-point star path centred on (cx, cy). */
export function starPath(cx, cy, r, inner = 0.45, points = 5) {
  let d = '';
  for (let i = 0; i < points * 2; i += 1) {
    const rad = (Math.PI / points) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    d += `${i === 0 ? 'M' : 'L'}${(cx + Math.cos(rad) * rr).toFixed(1)} ${(cy + Math.sin(rad) * rr).toFixed(1)} `;
  }
  return `${d}Z`;
}
