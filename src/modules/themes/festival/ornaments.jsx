/**
 * Festival ornaments — original vector decorations, all drawn in code.
 *   FestivalGarland   — the strip that hangs under the site header
 *   SceneGarland      — large swags strung across the illustrated hero scene
 *   FestivalBandArt   — artwork strips for the state band and the footer
 *   FestivalIcon      — ribbon and category-card icons (lucide + 3 custom)
 *   FestivalParticles — light falling / twinkling effects inside the hero
 * Everything is decorative (aria-hidden) and deterministic (seeded, never
 * Math.random()), so the first paint and every refresh look the same.
 * Motion classes (fx-*) live in index.css; they stop under reduced motion.
 * Strips are drawn in CSS pixels and repeated in tiles, so they keep the same
 * size on phones and wide screens.
 */
import { memo, useEffect, useId, useMemo, useState } from 'react';
import {
  Bird, Briefcase, Calendar, Camera, CloudRain, Compass, Droplets, Flag, Flame, Flower2, Footprints, Gift, Globe,
  Heart, Home, Landmark, Leaf, Moon, Mountain, Music, Palette, PartyPopper, Snowflake, Sparkles, Star, Sun,
  Sunrise, Tent, Trees, Users, Waves, Wheat, Wind
} from 'lucide-react';
import { idPrefix, mix, rng, starPath } from './shared.js';
import {
  getSeasonalAnimationConfig,
  isLowPowerClient,
  subscribeSeasonalAnimationConfig
} from '../../../config/seasonalAnimationConfig.js';

const STRIP_MAX_PX = 2600; // widest screen the repeated strips cover
const BRASS = '#C99A2E';
const BRASS_LIGHT = '#E8C35A';
const CLAY = '#B5562B';
const MARIGOLD = '#F28C28';
const MARIGOLD_YELLOW = '#F7B500';
const MANGO = '#2F7A3B';
const MANGO_LIGHT = '#4E9F4C';
const SAFFRON = '#FF9933';
const INDIA_GREEN = '#138808';
const HOLI = ['#E84B8A', '#F5A623', '#29B886', '#46A6E8', '#9B59D0'];
const PRAYER = ['#1E63B5', '#F4F1E8', '#C62828', '#2E7D32', '#F2B800'];
const BULBS = ['#FFF4D2', '#FFE099', '#FDE6B0', '#FFF9E8', '#F6C667'];
const KITES = [['#E53935', '#FFD23F'], ['#1E88E5', '#FFFFFF'], ['#43A047', '#F28C28'], ['#8E24AA', '#FBC02D']];
const NINE = ['#F28C28', '#F4F1E8', '#D7263D', '#2148A8', '#F7C600', '#2E9D4A', '#8D8D8D', '#7B3FA0', '#0F8F8A'];
const DEFAULT_PAL = { header: '#14251E', cta: '#C2410C', highlight: '#F5C542', band: '#14251E', ribbon: '#B71C1C' };

const f1 = (n) => Number(n.toFixed(1));

function GlowDef({ id }) {
  return (
    <defs>
      <radialGradient id={`${id}-glow`}>
        <stop offset="0" stopColor="#FFE7A3" stopOpacity="0.9" />
        <stop offset="0.45" stopColor="#FFC75A" stopOpacity="0.35" />
        <stop offset="1" stopColor="#FFB347" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/** A sagging string from (x0, y0) to (x1, y1): points, slope and its path. */
function swagGeometry(x0, y0, x1, y1, sag) {
  const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 4 * sag * t * (1 - t)];
  const angle = (t) => (Math.atan2(y1 - y0 + 4 * sag * (1 - 2 * t), x1 - x0) * 180) / Math.PI;
  const d = `M${f1(x0)} ${f1(y0)} Q${f1((x0 + x1) / 2)} ${f1((y0 + y1) / 2 + 2 * sag)} ${f1(x1)} ${f1(y1)}`;
  return { at, angle, d };
}

/** Periodic wave across one tile (starts and ends at the same height). */
function wavePath(w, y, amp, freq, phase = 0, steps = 48) {
  let d = '';
  for (let k = 0; k <= steps; k += 1) {
    const x = (k / steps) * w;
    d += `${k ? 'L' : 'M'}${f1(x)} ${f1(y + amp * Math.sin((x / w) * Math.PI * 2 * freq + phase))} `;
  }
  return d.trim();
}

/** Ridge across one tile; both ends sit at `base`, so tiles join seamlessly. */
function tileRidge({ w, h, base, amp, peaks, seed, jag = true }) {
  const r = rng(seed);
  const tops = [];
  let d = `M0 ${h} L0 ${base}`;
  let prevX = 0;
  let prevY = base;
  for (let k = 0; k < peaks; k += 1) {
    const px = ((k + 0.5) / peaks) * w + (r() - 0.5) * (w / peaks) * 0.3;
    const py = base - amp * (0.55 + r() * 0.45);
    const vx = ((k + 1) / peaks) * w;
    const vy = k === peaks - 1 ? base : base - amp * r() * 0.3;
    tops.push([f1(px), f1(py)]);
    if (jag) d += ` L${f1(px)} ${f1(py)} L${f1(vx)} ${f1(vy)}`;
    else d += ` Q${f1((prevX + px) / 2)} ${f1(py)} ${f1(px)} ${f1(py)} Q${f1((px + vx) / 2)} ${f1(py)} ${f1(vx)} ${f1(vy)}`;
    prevX = vx;
    prevY = vy;
  }
  d += ` L${w} ${h} Z`;
  return { d, tops, end: prevY };
}

const pinePath = (x, base, hgt, wd) => `M${f1(x)} ${f1(base - hgt)} L${f1(x + wd * 0.5)} ${f1(base - hgt * 0.45)} L${f1(x + wd * 0.28)} ${f1(base - hgt * 0.45)} L${f1(x + wd * 0.62)} ${f1(base)} L${f1(x - wd * 0.62)} ${f1(base)} L${f1(x - wd * 0.28)} ${f1(base - hgt * 0.45)} L${f1(x - wd * 0.5)} ${f1(base - hgt * 0.45)} Z`;

// ── Hanging items (drawn hanging from 0,0 at "hero" size) ─────────────────────
function Bulb({ fill }) {
  return (
    <g>
      <circle cx="0" cy="8" r="10" fill={fill} opacity="0.22" />
      <circle cx="0" cy="8" r="4.5" fill={fill} opacity="0.38" />
      <rect x="-1.4" y="0" width="2.8" height="3.2" rx="0.8" fill="#1F2937" />
      <circle cx="0" cy="7.5" r="2.6" fill={fill} />
      <circle cx="0" cy="7.5" r="1.2" fill="#FFFFFF" opacity="0.85" />
    </g>
  );
}

function HangingDiya({ c }) {
  return (
    <g>
      <path d="M0 0 V4 M0 4 L-9 12 M0 4 L9 12" stroke="#8A6A3A" strokeWidth="1" fill="none" />
      <circle cx="0" cy="11" r="12" fill={`url(#${c.id}-glow)`} />
      <path d="M-10 12 Q0 24 10 12 Q0 15 -10 12 Z" fill={CLAY} />
      <path d="M-10 12 Q0 15 10 12" stroke="#E7A06A" strokeWidth="1.1" fill="none" />
      <path className="fx-flicker" d="M0 3.5 C2.8 7 3.2 9.5 0 12 C-3.2 9.5 -2.8 7 0 3.5 Z" fill="#FFB43B" />
    </g>
  );
}

function HangingLamp({ c }) {
  return (
    <g>
      <path d="M0 0 V10" stroke={BRASS} strokeWidth="1.2" strokeDasharray="2 1.5" />
      <path d="M0 10 L-10 18 M0 10 V18 M0 10 L10 18" stroke={BRASS} strokeWidth="0.9" />
      <circle cx="0" cy="18" r="13" fill={`url(#${c.id}-glow)`} />
      <path d="M-13 18 Q0 29 13 18 Z" fill={BRASS_LIGHT} />
      <path d="M-13 18 H13" stroke={BRASS} strokeWidth="1.2" />
      <path className="fx-flicker" d="M-11 10 C-9 13 -8.6 15 -11 17 C-13.4 15 -13 13 -11 10 Z" fill="#FFB43B" />
      <path className="fx-flicker" d="M11 10 C13 13 13.4 15 11 17 C8.6 15 9 13 11 10 Z" fill="#FFB43B" />
    </g>
  );
}

function Lantern({ drop = 0, c, body = '#F7C96B' }) {
  return (
    <g>
      <path d={`M0 0 V${6 + drop}`} stroke={BRASS} strokeWidth="1" />
      <g transform={`translate(0 ${6 + drop})`}>
        <circle cx="0" cy="16" r="15" fill={`url(#${c.id}-glow)`} />
        <path d="M-5 0 H5 L8 5 H-8 Z" fill={BRASS} />
        <path d="M-8 5 H8 L6.5 25 H-6.5 Z" fill={body} />
        <path d="M-2.5 5 V25 M2.5 5 V25" stroke={BRASS} strokeWidth="1.1" />
        <path d="M-6.5 25 H6.5 L3 30 H-3 Z" fill={BRASS} />
        <circle cx="0" cy="32" r="1.6" fill={BRASS_LIGHT} />
      </g>
    </g>
  );
}

function PaperStar({ drop = 0, fill = '#F6D36B' }) {
  const y = 12 + drop;
  return (
    <g>
      <path d={`M0 0 V${y - 9}`} stroke="#E8D7A8" strokeWidth="0.9" />
      <circle cx="0" cy={y} r="13" fill={fill} opacity="0.18" />
      <path d={starPath(0, y, 9.5, 0.45)} fill={fill} />
      <path d={starPath(0, y, 4, 0.5)} fill="#FFF8DC" opacity="0.8" />
      <path d={`M-2 ${y + 6} L-4 ${y + 18} M2 ${y + 6} L4 ${y + 17}`} stroke={fill} strokeWidth="1.2" />
    </g>
  );
}

const FlagRect = ({ fill }) => (
  <g>
    <rect x="-6" y="0" width="12" height="15" fill={fill} />
    <circle cx="0" cy="7.5" r="2.6" fill="#000000" opacity="0.12" />
  </g>
);

const Pennant = ({ fill, long = false }) => (
  <path d={long ? 'M-6 0 H6 L0 19 Z' : 'M-7 0 H7 L0 14 Z'} fill={fill} />
);

function MiniKite({ colours }) {
  return (
    <g>
      <path d="M0 0 V4" stroke="#F2F2F2" strokeWidth="0.8" />
      <path d="M0 4 L8 13 L0 24 L-8 13 Z" fill={colours[0]} />
      <path d="M0 4 L8 13 L0 13 Z" fill={colours[1]} />
      <path d="M0 24 Q-3 30 1 35" stroke={colours[1]} strokeWidth="1.2" fill="none" />
    </g>
  );
}

function Rosette({ fill, centre }) {
  return (
    <g>
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k * Math.PI) / 4;
        return <circle key={k} cx={f1(Math.cos(a) * 6)} cy={f1(Math.sin(a) * 6)} r="3.4" fill={fill} />;
      })}
      <circle cx="0" cy="0" r="4.2" fill={centre} />
      <circle cx="0" cy="0" r="1.8" fill="#FFF6D0" />
    </g>
  );
}

function Streamer({ i }) {
  const len = 10 + (i % 3) * 6;
  return (
    <g>
      <path d={`M0 0 q4 ${len * 0.25} 0 ${len * 0.5} q-4 ${len * 0.25} 0 ${len * 0.5}`} stroke={HOLI[i % 5]} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <rect x="-2" y={len + 2} width="4" height="4" fill={HOLI[(i + 2) % 5]} transform={`rotate(25 0 ${len + 4})`} />
    </g>
  );
}

function Bauble({ fill }) {
  return (
    <g>
      <path d="M0 0 V5" stroke={BRASS} strokeWidth="1" />
      <rect x="-2.2" y="5" width="4.4" height="3" fill={BRASS} />
      <circle cx="0" cy="15" r="7.5" fill={fill} />
      <ellipse cx="-2.5" cy="12.5" rx="2" ry="3" fill="#FFFFFF" opacity="0.45" />
    </g>
  );
}

const Berries = () => (
  <g>
    <circle cx="-3" cy="3" r="3.2" fill="#C62828" />
    <circle cx="3" cy="2" r="3.2" fill="#D32F2F" />
    <circle cx="0" cy="7" r="3.2" fill="#B71C1C" />
  </g>
);

const Bow = () => (
  <g>
    <path d="M0 2 C-6 -6 -14 -2 -10 6 C-8 9 -4 6 0 2 Z M0 2 C6 -6 14 -2 10 6 C8 9 4 6 0 2 Z" fill="#C62828" />
    <path d="M0 2 L-5 16 M0 2 L5 16" stroke="#C62828" strokeWidth="3" strokeLinecap="round" />
    <circle cx="0" cy="2" r="2.6" fill="#8E1B1B" />
  </g>
);

function Bloom({ fill }) {
  return (
    <g>
      {Array.from({ length: 5 }, (_, k) => {
        const a = (k * 2 * Math.PI) / 5;
        return <circle key={k} cx={f1(Math.cos(a) * 3.2)} cy={f1(Math.sin(a) * 3.2)} r="2.8" fill={fill} />;
      })}
      <circle cx="0" cy="0" r="2" fill="#F7C600" />
    </g>
  );
}

const LEAF_SHAPE = 'M0 0 C3 -4 9 -4 12 0 C9 4 3 4 0 0 Z';
const HOLLY_LEAF = 'M0 0 L3 -3 L5 -1 L7 -4 L9 -1 L12 -2 L11 0 L12 2 L9 1 L7 4 L5 1 L3 3 Z';

/**
 * Swag kinds: a wire with items, or a garland body (leaves, tinsel, flowers).
 * gap = spacing between items at hero size.
 */
const SWAGS = {
  string_lights: { wire: 'rgba(255, 240, 200, 0.28)', wireW: 0.75, gap: 46, item: (i) => <Bulb fill={BULBS[i % 5]} />, motion: (i) => (i % 2 === 0 ? 'fx-twinkle' : null) },
  bulb_string: { wire: '#4A3418', gap: 30, item: (i) => <Bulb fill={i % 2 ? '#FFE08A' : '#FFF4C8'} />, motion: (i) => (i % 4 === 0 ? 'fx-twinkle' : null) },
  diya_string: { wire: '#7A4E1E', gap: 46, item: (i, c) => <HangingDiya c={c} /> },
  lamp_string: { wire: BRASS, gap: 54, item: (i, c) => <HangingLamp c={c} />, motion: () => 'fx-swing' },
  lantern_string: { wire: BRASS, gap: 48, headerH: 40, item: (i, c) => <Lantern drop={(i % 3) * 7} c={c} body={i % 2 ? '#F7C96B' : '#E9A64B'} />, motion: () => 'fx-swing' },
  paper_stars: { wire: '#E8D7A8', wireW: 0.9, gap: 52, headerH: 40, item: (i) => <PaperStar drop={(i % 3) * 8} fill={i % 2 ? '#F6D36B' : '#F3A65A'} />, motion: () => 'fx-swing' },
  prayer_flags: { wire: '#E9E3D3', wireW: 0.9, gap: 20, follow: true, item: (i) => <FlagRect fill={PRAYER[i % 5]} />, motion: () => 'fx-flutter' },
  tricolour_bunting: { wire: '#F4F1E8', wireW: 0.9, gap: 19, follow: true, item: (i) => <Pennant fill={[SAFFRON, '#FFFFFF', INDIA_GREEN][i % 3]} /> },
  colour_bunting: { wire: '#F4F1E8', wireW: 0.9, gap: 19, follow: true, item: (i) => <Pennant fill={HOLI[i % 5]} /> },
  saffron_pennants: { wire: '#8A5A2B', wireW: 1, gap: 22, follow: true, item: (i) => <Pennant fill={i % 2 ? '#F28C28' : '#E8590C'} long />, motion: () => 'fx-flutter' },
  kite_string: { wire: '#F7F3E8', wireW: 0.8, gap: 58, item: (i) => <MiniKite colours={KITES[i % 4]} />, motion: () => 'fx-swing' },
  rakhi_string: { wire: '#C0392B', wireW: 1.6, gap: 54, item: (i) => <Rosette fill={['#F2B233', '#E84B8A', '#E8590C'][i % 3]} centre={['#C0392B', '#F7E08B', '#1B998B'][i % 3]} /> },
  confetti_line: { wire: '#E9C46A', wireW: 1.1, gap: 28, item: (i) => <Streamer i={i} />, motion: () => 'fx-swing' },
  holly_garland: { body: 'holly', gap: 90, item: (i) => (i % 2 ? <Berries /> : <Bow />) },
  gold_garland: { body: 'tinsel', gap: 64, item: (i) => <Bauble fill={i % 2 ? '#8E1B2D' : BRASS_LIGHT} />, motion: () => 'fx-swing' },
  flower_garland: { body: 'flowers', gap: 0, item: null },
  leaf_garland: { body: 'leaves', gap: 0, item: null }
};

function SwagBody({ kind, g, span, s, c, seed }) {
  if (kind === 'tinsel') {
    return (
      <g>
        <path d={g.d} fill="none" stroke="#B8862B" strokeWidth={f1(7 * s)} strokeLinecap="round" strokeDasharray={`${f1(1.6 * s)} ${f1(1.2 * s)}`} />
        <path d={g.d} fill="none" stroke={BRASS_LIGHT} strokeWidth={f1(3 * s)} strokeLinecap="round" />
      </g>
    );
  }
  const step = (kind === 'flowers' ? 9 : 7) * s;
  const count = Math.max(4, Math.round(span / step));
  const r = rng(`body-${kind}-${seed}`);
  const leafCols = kind === 'leaves'
    ? [c.pal.cta, c.pal.ribbon, mix(c.pal.cta, c.pal.highlight, 0.45)]
    : ['#1F6B3A', '#2E8B4A', '#3E9B55'];
  return (
    <g>
      <path d={g.d} fill="none" stroke={kind === 'flowers' ? '#3E7D3A' : '#1F5A33'} strokeWidth={f1(2 * s)} />
      {Array.from({ length: count + 1 }, (_, k) => {
        const t = k / count;
        const [x, y] = g.at(t);
        if (kind === 'flowers') {
          const col = ['#F48FB1', '#FFFFFF', '#F7B500', '#E84B8A'][k % 4];
          return (
            <g key={k} transform={`translate(${f1(x)} ${f1(y + (k % 2 ? 2 : -2) * s)}) scale(${s})`}>
              {k % 3 === 0 && <path d={LEAF_SHAPE} fill={MANGO_LIGHT} transform="rotate(40)" />}
              <Bloom fill={col} />
            </g>
          );
        }
        const a = g.angle(t) + (k % 2 ? 38 : -38) + (r() - 0.5) * 20;
        return (
          <path
            key={k}
            d={kind === 'holly' ? HOLLY_LEAF : LEAF_SHAPE}
            fill={leafCols[k % leafCols.length]}
            transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(a)}) scale(${s})`}
          />
        );
      })}
    </g>
  );
}

function SwagRun({ kind, x0, y0, x1, y1, sag, s, c, seed = 0, gapScale = 1 }) {
  const spec = SWAGS[kind];
  if (!spec) return null;
  const g = swagGeometry(x0, y0, x1, y1, sag);
  const span = Math.hypot(x1 - x0, y1 - y0);
  const n = spec.item && spec.gap ? Math.max(1, Math.round(span / (spec.gap * s * gapScale))) : 0;
  return (
    <g>
      {spec.body && <SwagBody kind={spec.body} g={g} span={span} s={s} c={c} seed={seed} />}
      {spec.wire && <path d={g.d} fill="none" stroke={spec.wire} strokeWidth={f1((spec.wireW || 1.3) * Math.max(s, 0.8))} strokeLinecap="round" />}
      {Array.from({ length: n }, (_, k) => {
        const t = (k + 0.5) / n;
        const [x, y] = g.at(t);
        const idx = k + seed;
        const rot = spec.follow ? g.angle(t) : 0;
        const motion = spec.motion ? spec.motion(idx) : null;
        const item = spec.item(idx, c);
        return (
          <g key={k} transform={`translate(${f1(x)} ${f1(y)})${rot ? ` rotate(${f1(rot)})` : ''} scale(${s})`}>
            {motion ? <g className={motion} style={{ animationDelay: `${((idx * 0.37) % 2.2).toFixed(2)}s` }}>{item}</g> : item}
          </g>
        );
      })}
    </g>
  );
}

// ── Strip kinds (hang straight down from a line or form a band) ───────────────
function MapPin({ x, y, fill }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 C-4 -5 -5 -8 -5 -10 A5 5 0 0 1 5 -10 C5 -8 4 -5 0 0 Z" fill={fill} />
      <circle cx="0" cy="-10" r="1.8" fill="#FFFFFF" />
    </g>
  );
}

function Plane({ x, y, fill = '#F4F1E8' }) {
  return (
    <path
      transform={`translate(${x} ${y}) rotate(-8)`}
      d="M-9 0 L-2 -1 L2 -7 L4 -7 L2 -1 L7 -1 L9 -3 L10 -3 L9 0 L10 3 L9 3 L7 1 L2 1 L4 7 L2 7 L-2 1 L-9 0 Z"
      fill={fill}
    />
  );
}

function Lotus() {
  return (
    <g>
      <path d="M0 0 V5" stroke="#2E7D5B" strokeWidth="0.8" />
      <path d="M0 16 C-3 12 -3 8 0 5 C3 8 3 12 0 16 Z" fill="#F48FB1" />
      <path d="M0 16 C-6 14 -9 10 -8 7 C-4 8 -2 11 0 16 Z" fill="#F8BBD0" />
      <path d="M0 16 C6 14 9 10 8 7 C4 8 2 11 0 16 Z" fill="#F8BBD0" />
      <path d="M-7 16 Q0 19 7 16" stroke="#2E7D5B" strokeWidth="1.2" fill="none" />
    </g>
  );
}

const STRIPS = {
  marigold_toran: {
    tile: 112, h: 40,
    draw: (w) => (
      <g>
        <path d={`M0 2 H${w}`} stroke="#6B4E16" strokeWidth="1.4" />
        {[4, 3, 5, 3, 4, 3, 5, 3].map((n, k) => {
          const x = 7 + k * 14;
          const col = k % 2 ? MARIGOLD_YELLOW : MARIGOLD;
          return (
            <g key={k}>
              <path d={`M${x} 2 V${f1(4 + n * 6.2)}`} stroke="#6B4E16" strokeWidth="0.6" />
              {Array.from({ length: n }, (_, b) => (
                <g key={b}>
                  <circle cx={x} cy={f1(6 + b * 6.2)} r="3.4" fill={col} />
                  <circle cx={x} cy={f1(6 + b * 6.2)} r="1.5" fill={mix(col, '#9A3A00', 0.4)} />
                </g>
              ))}
            </g>
          );
        })}
        {[14, 42, 70, 98].map((x) => <path key={x} d={`M${x} 2 C${x + 3.4} 6 ${x + 3.4} 13 ${x} 19 C${x - 3.4} 13 ${x - 3.4} 6 ${x} 2 Z`} fill={MANGO} />)}
      </g>
    )
  },
  mango_toran: {
    tile: 96, h: 28,
    draw: (w) => (
      <g>
        <path d={`M0 2 H${w}`} stroke="#6B4E16" strokeWidth="1.4" />
        {Array.from({ length: 12 }, (_, k) => {
          const x = 4 + k * 8;
          if (k % 4 === 3) {
            return (
              <g key={k}>
                <circle cx={x} cy="6" r="3.4" fill={MARIGOLD} />
                <circle cx={x} cy="12.4" r="3.2" fill={MARIGOLD_YELLOW} />
              </g>
            );
          }
          const len = k % 2 ? 22 : 17;
          return (
            <g key={k}>
              <path d={`M${x} 2 C${x + 4} ${f1(2 + len * 0.3)} ${x + 3.4} ${f1(2 + len * 0.75)} ${x} ${2 + len} C${x - 3.4} ${f1(2 + len * 0.75)} ${x - 4} ${f1(2 + len * 0.3)} ${x} 2 Z`} fill={[MANGO, MANGO_LIGHT, '#3E8E3A'][k % 3]} />
              <path d={`M${x} 3 V${len}`} stroke="#9CCB7E" strokeWidth="0.5" />
            </g>
          );
        })}
      </g>
    )
  },
  mirror_toran: {
    tile: 120, h: 32,
    draw: (w) => (
      <g>
        <rect x="0" y="0" width={w} height="6" fill="#7A1F5C" />
        <path d={`M0 3 H${w}`} stroke="#F7C600" strokeWidth="0.8" strokeDasharray="2 2" />
        {['#D7263D', '#F49D37', '#1B998B', '#C2185B', '#3F51B5', '#F7B500'].map((col, k) => {
          const x = k * 20;
          return (
            <g key={k}>
              <path d={`M${x} 6 L${x + 20} 6 L${x + 10} 26 Z`} fill={col} />
              <path d={`M${x + 3} 7.5 L${x + 17} 7.5 L${x + 10} 22 Z`} fill="none" stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="0.7" strokeDasharray="1.4 1.2" />
              <circle cx={x + 10} cy="12" r="2.6" fill="#E8EEF2" stroke="#9FB0BC" strokeWidth="0.6" />
              <circle cx={x + 10} cy="28" r="1.9" fill={BRASS_LIGHT} />
            </g>
          );
        })}
      </g>
    )
  },
  icicles: {
    tile: 140, h: 30,
    draw: (w, h, i) => {
      const r = rng(`ice-${i % 3}`);
      return (
        <g>
          {Array.from({ length: 15 }, (_, k) => {
            const x = 4 + k * 9.3;
            const len = 6 + r() * 17;
            return <path key={k} d={`M${f1(x - 2.8)} 4 L${f1(x)} ${f1(4 + len)} L${f1(x + 2.8)} 4 Z`} fill="#D6EEFF" fillOpacity="0.92" />;
          })}
          <path d={`M0 0 H${w} V4 Q${w * 0.75} 7.5 ${w / 2} 4.5 Q${w * 0.25} 7.5 0 4 Z`} fill="#F4F8FC" />
        </g>
      );
    }
  },
  rain_drops: {
    tile: 120, h: 30,
    draw: (w, h, i) => {
      const r = rng(`rain-${i % 3}`);
      return (
        <g>
          <path d={`M0 1.5 H${w}`} stroke="#DCEFF7" strokeOpacity="0.7" strokeWidth="0.9" />
          {Array.from({ length: 8 }, (_, k) => {
            const x = 7 + k * 15;
            const y = f1(4 + r() * 12);
            return (
              <g key={k}>
                <path d={`M${x} 1.5 V${y}`} stroke="#DCEFF7" strokeOpacity="0.45" strokeWidth="0.6" />
                <path d={`M${x} ${y} c2.6 3.6 3.2 5.6 3.2 6.8 a3.2 3.2 0 0 1 -6.4 0 c0 -1.2 0.6 -3.2 3.2 -6.8 Z`} fill="#BFE6FF" />
                <ellipse cx={f1(x - 1.1)} cy={f1(y + 6.2)} rx="0.8" ry="1.3" fill="#FFFFFF" fillOpacity="0.8" />
              </g>
            );
          })}
        </g>
      );
    }
  },
  route_dots: {
    tile: 220, h: 22,
    draw: (w, h, i, c) => (
      <g>
        <path d={`M0 9 Q${w / 4} 2 ${w / 2} 9 T${w} 9`} fill="none" stroke={c.pal.highlight} strokeOpacity="0.9" strokeWidth="1.6" strokeDasharray="1 6" strokeLinecap="round" />
        {i % 2 === 0 ? <MapPin x={58} y={18} fill={c.pal.cta} /> : <Plane x={160} y={8} />}
      </g>
    )
  },
  khadi_thread: {
    tile: 160, h: 18,
    draw: (w) => (
      <g>
        <path d={wavePath(w, 8, 3, 4)} fill="none" stroke="#F3E9D2" strokeWidth="1.6" />
        <path d={wavePath(w, 8, -3, 4)} fill="none" stroke="#CDB98F" strokeWidth="1.6" />
        {[0, 20, 40, 60, 80, 100, 120, 140].map((x) => <circle key={x} cx={x} cy="8" r="1.6" fill="#E9DCC0" />)}
      </g>
    )
  },
  peacock_band: {
    tile: 120, h: 36,
    draw: (w) => (
      <g>
        <path d={`M0 2 H${w}`} stroke="#C9B37A" strokeWidth="1" />
        {[15, 45, 75, 105].map((x, k) => {
          const y = 14 + (k % 2) * 6;
          return (
            <g key={x}>
              <path d={`M${x} 2 V${y - 8}`} stroke="#C9B37A" strokeWidth="0.8" />
              <path d={`M${x - 6} ${y - 4} q-3 -2 -4 -6 M${x + 6} ${y - 4} q3 -2 4 -6`} stroke="#3E9B6E" strokeWidth="0.8" fill="none" />
              <ellipse cx={x} cy={y} rx="6.5" ry="9" fill="#1B7F5B" />
              <ellipse cx={x} cy={y + 1} rx="4.6" ry="6.4" fill="#D9B526" />
              <ellipse cx={x} cy={y + 1.6} rx="3.2" ry="4.4" fill="#1565C0" />
              <circle cx={x} cy={y + 2.2} r="1.6" fill="#0B2545" />
            </g>
          );
        })}
      </g>
    )
  },
  phulkari_band: {
    tile: 96, h: 26,
    draw: (w) => (
      <g>
        <rect x="0" y="0" width={w} height="12" fill="#8E1B3A" />
        {Array.from({ length: 6 }, (_, k) => {
          const x = 8 + k * 16;
          return (
            <g key={k}>
              <path d={`M${x} 1 L${x + 5} 6 L${x} 11 L${x - 5} 6 Z`} fill={['#F7B500', '#F28C28', '#E91E63'][k % 3]} />
              <path d={`M${x} 3.5 L${x + 2.4} 6 L${x} 8.5 L${x - 2.4} 6 Z`} fill="#FFF3C4" />
            </g>
          );
        })}
        {[12, 36, 60, 84].map((x, k) => {
          const col = k % 2 ? '#E91E63' : '#F7B500';
          return (
            <g key={x}>
              <path d={`M${x} 12 V20`} stroke={col} strokeWidth="1" />
              <circle cx={x} cy="21.5" r="2" fill={col} />
            </g>
          );
        })}
      </g>
    )
  },
  contour_band: {
    tile: 320, h: 16,
    draw: (w, h, i, c) => (
      <g fill="none" stroke={c.pal.highlight} strokeWidth="1">
        {[[4, 2, 2, 0], [8.5, 2.4, 3, 1.3], [13, 1.8, 2, 2.4]].map(([y, a, fr, p], k) => (
          <path key={k} strokeOpacity={0.8 - k * 0.2} d={wavePath(w, y, a, fr, p)} />
        ))}
      </g>
    )
  },
  dawn_band: {
    tile: 200, h: 18,
    draw: (w, h, i, c) => (
      <g>
        <rect x="0" y="0" width={w} height="4" fill={c.pal.highlight} fillOpacity="0.85" />
        <rect x="0" y="4" width={w} height="3" fill={c.pal.highlight} fillOpacity="0.35" />
        <path d={`M${w / 2 - 8} 4 A8 8 0 0 0 ${w / 2 + 8} 4 Z`} fill={c.pal.highlight} />
        {[-60, -30, 0, 30, 60].map((deg) => {
          const a = ((90 + deg) * Math.PI) / 180;
          return <path key={deg} d={`M${f1(w / 2 + Math.cos(a) * 11)} ${f1(4 + Math.sin(a) * 11)} L${f1(w / 2 + Math.cos(a) * 14)} ${f1(4 + Math.sin(a) * 14)}`} stroke={c.pal.highlight} strokeWidth="1.4" strokeLinecap="round" />;
        })}
      </g>
    )
  },
  kasavu_band: {
    tile: 60, h: 10,
    draw: (w) => (
      <g>
        <rect x="0" y="0" width={w} height="8" fill="#F5EBD0" />
        <rect x="0" y="4.6" width={w} height="1.6" fill={BRASS} />
        <rect x="0" y="7" width={w} height="1" fill={BRASS_LIGHT} />
        <path d="M10 2.4 l2 -1.4 l2 1.4 l-2 1.4 Z M40 2.4 l2 -1.4 l2 1.4 l-2 1.4 Z" fill={BRASS} />
      </g>
    )
  },
  lotus_band: {
    tile: 120, h: 24,
    draw: (w) => (
      <g>
        <path d={`M0 3 H${w}`} stroke="#F6D7E4" strokeOpacity="0.8" strokeWidth="0.9" />
        {[30, 90].map((x) => <g key={x} transform={`translate(${x} 3)`}><Lotus /></g>)}
      </g>
    )
  },
  mist_band: {
    tile: 360, h: 22,
    draw: () => (
      <g fill="#FFFFFF">
        {[[60, 8, 70, 6, 0.35], [190, 12, 90, 7, 0.28], [300, 7, 60, 5, 0.32]].map(([x, y, rx, ry, o]) => (
          <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fillOpacity={o} className="fx-drift" />
        ))}
      </g>
    )
  },
  sun_band: {
    tile: 120, h: 24,
    draw: (w, h, i, c) => (
      <g>
        <path d={`M0 3 H${w}`} stroke={c.pal.highlight} strokeOpacity="0.7" strokeWidth="0.9" />
        {[30, 90].map((x) => (
          <g key={x}>
            <path d={`M${x} 3 V7`} stroke={c.pal.highlight} strokeWidth="0.8" />
            <circle cx={x} cy="13" r="5" fill="#FFD23F" />
            {Array.from({ length: 8 }, (_, k) => {
              const a = (k * Math.PI) / 4;
              return <path key={k} d={`M${f1(x + Math.cos(a) * 7)} ${f1(13 + Math.sin(a) * 7)} L${f1(x + Math.cos(a) * 9.5)} ${f1(13 + Math.sin(a) * 9.5)}`} stroke="#FFD23F" strokeWidth="1.2" strokeLinecap="round" />;
            })}
          </g>
        ))}
      </g>
    )
  }
};

export const SCENE_GARLAND_KINDS = Object.keys(SWAGS);
export const GARLAND_KINDS = [...Object.keys(SWAGS), ...Object.keys(STRIPS)];

/**
 * The garland strip that hangs under the festive site header.
 * `pal` = the theme's festival palette (raw design colours).
 */
export const FestivalGarland = memo(function FestivalGarland({ kind, pal, className = '' }) {
  const id = idPrefix(useId());
  const swag = SWAGS[kind];
  const strip = STRIPS[kind];
  if (!swag && !strip) return null;
  const c = { id, pal: pal || DEFAULT_PAL };
  const tile = strip ? strip.tile : 150;
  const h = strip ? strip.h : swag.headerH || 34;
  const count = Math.ceil(STRIP_MAX_PX / tile) + 1;
  return (
    <svg aria-hidden="true" focusable="false" className={className} width="100%" height={h} data-garland={kind}>
      <GlowDef id={id} />
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(${i * tile} 0)`}>
          {strip
            ? strip.draw(tile, h, i, c)
            : <SwagRun kind={kind} x0={0} y0={2} x1={tile} y1={2} sag={8} s={0.55} c={c} seed={i * 7} gapScale={1.35} />}
        </g>
      ))}
    </svg>
  );
});

/**
 * Swags strung across the hero scene (scene units, 1600 × 700). Only string
 * kinds are drawn here; band kinds (torans, icicles…) already hang under the
 * header right above the hero.
 */
export function SceneGarland({ kind, layout, c }) {
  if (!SWAGS[kind]) return null;
  const runs = layout === 'split'
    ? [[780, 24, 1660, 70, 120]]
    : layout === 'stage'
      ? [[160, 300, 1440, 296, 74]]
      : [[-60, 40, 540, 22, 78], [1060, 22, 1660, 40, 78]];
  return (
    <g data-scene-garland={kind}>
      {runs.map(([x0, y0, x1, y1, sag], k) => (
        <SwagRun key={k} kind={kind} x0={x0} y0={y0} x1={x1} y1={y1} sag={sag} s={1.25} c={c} seed={k * 11} />
      ))}
    </g>
  );
}

// ── Band & footer artwork (drawn on a dark surface) ───────────────────────────
function Kuthuvilakku({ x, base, c }) {
  return (
    <g>
      <circle cx={x} cy={base - 52} r="14" fill={`url(#${c.id}-glow)`} />
      <path d={`M${x - 14} ${base} H${x + 14} L${x + 9} ${base - 6} H${x - 9} Z`} fill={BRASS} />
      <rect x={x - 2.2} y={base - 46} width="4.4" height="40" fill={BRASS} />
      <path d={`M${x - 16} ${base - 46} Q${x} ${base - 38} ${x + 16} ${base - 46} Z`} fill={BRASS_LIGHT} />
      <path d={`M${x} ${base - 46} V${base - 62}`} stroke={BRASS} strokeWidth="2" />
      <circle cx={x} cy={base - 63} r="2.4" fill={BRASS_LIGHT} />
      {[-12, 0, 12].map((dx) => (
        <path key={dx} className="fx-flicker" d={`M${x + dx} ${base - 56} c2.4 3 2.8 5.4 0 7.6 c-2.8 -2.2 -2.4 -4.6 0 -7.6 Z`} fill="#FFB43B" />
      ))}
    </g>
  );
}

function GroundDiya({ x, base, c, s = 1 }) {
  return (
    <g transform={`translate(${x} ${base}) scale(${s})`}>
      <circle cx="4" cy="-14" r="14" fill={`url(#${c.id}-glow)`} />
      <path d="M-16 -6 Q0 8 16 -6 L12 -10 Q0 -4 -12 -10 Z" fill={CLAY} />
      <path d="M-16 -6 Q0 -2 16 -6" stroke="#E7A06A" strokeWidth="1.5" fill="none" />
      <path className="fx-flicker" d="M13 -24 C16 -19 16.6 -15.6 13 -12.6 C9.4 -15.6 10 -19 13 -24 Z" fill="#FFB43B" />
    </g>
  );
}

function Bell({ x, len }) {
  return (
    <g>
      <path d={`M${x} 0 V${len}`} stroke={BRASS} strokeWidth="1.4" strokeDasharray="3 2" />
      <g className="fx-swing">
        <path d={`M${x - 9} ${len + 22} Q${x - 9} ${len + 3} ${x} ${len + 2} Q${x + 9} ${len + 3} ${x + 9} ${len + 22} L${x + 11} ${len + 25} H${x - 11} Z`} fill={BRASS} />
        <circle cx={x} cy={len + 27} r="2.6" fill={BRASS_LIGHT} />
      </g>
    </g>
  );
}

function Feather({ x, base, tilt, len = 80 }) {
  return (
    <g transform={`translate(${x} ${base}) rotate(${tilt})`}>
      <path d={`M0 0 Q3 ${-len / 2} 0 ${-len}`} stroke="#C9B37A" strokeWidth="1.6" fill="none" />
      {Array.from({ length: 8 }, (_, k) => {
        const y = -16 - k * ((len - 22) / 8);
        return <path key={k} d={`M0 ${f1(y)} q-12 -3 -15 -11 M0 ${f1(y)} q12 -3 15 -11`} stroke="#2E8B57" strokeOpacity="0.8" strokeWidth="1" fill="none" />;
      })}
      <ellipse cx="0" cy={-len + 2} rx="9" ry="12" fill="#1B7F5B" />
      <ellipse cx="0" cy={-len + 3} rx="6.4" ry="8.6" fill="#D9B526" />
      <ellipse cx="0" cy={-len + 4} rx="4.4" ry="6" fill="#1565C0" />
      <circle cx="0" cy={-len + 5} r="2.2" fill="#0B2545" />
    </g>
  );
}

function KiteFlying({ x, y, cols, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="fx-swing">
        <path d="M0 -14 L11 0 L0 16 L-11 0 Z" fill={cols[0]} />
        <path d="M0 -14 L11 0 L0 0 Z" fill={cols[1]} />
        <path d="M0 16 Q-4 26 2 34" stroke={cols[1]} strokeWidth="1.4" fill="none" />
      </g>
      <path d="M0 2 Q-30 40 -70 90" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="0.8" fill="none" />
    </g>
  );
}

function Burst({ x, y, r, col }) {
  return (
    <g className="fx-twinkle">
      {Array.from({ length: 14 }, (_, k) => {
        const a = (k * Math.PI * 2) / 14;
        return <path key={k} d={`M${f1(x + Math.cos(a) * r * 0.25)} ${f1(y + Math.sin(a) * r * 0.25)} L${f1(x + Math.cos(a) * r)} ${f1(y + Math.sin(a) * r)}`} stroke={col} strokeWidth="1.6" strokeLinecap="round" />;
      })}
      <circle cx={x} cy={y} r={r * 0.12} fill={col} />
    </g>
  );
}

const WHITE = '#FFFFFF';

/** Each kind: tile width, strip height, anchor ('bottom' | 'top' | 'center'). */
const BAND_ART = {
  snowy_ridge: {
    tile: 520, h: 96, anchor: 'bottom',
    draw: (w, h, i) => {
      const back = tileRidge({ w, h, base: h - 10, amp: 62, peaks: 3, seed: `sr-b${i % 2}` });
      const front = tileRidge({ w, h, base: h - 2, amp: 30, peaks: 4, seed: `sr-f${i % 2}`, jag: false });
      return (
        <g>
          <path d={back.d} fill={WHITE} fillOpacity="0.08" />
          {back.tops.map(([x, y], k) => <path key={k} d={`M${x} ${y} L${f1(x - 15)} ${f1(y + 15)} L${f1(x - 6)} ${f1(y + 11)} L${x} ${f1(y + 17)} L${f1(x + 7)} ${f1(y + 10)} L${f1(x + 16)} ${f1(y + 15)} Z`} fill={WHITE} fillOpacity="0.5" />)}
          <path d={front.d} fill={WHITE} fillOpacity="0.1" />
          {[70, 110, 330, 380, 420].map((x, k) => <path key={x} d={pinePath(x, h, 22 + (k % 3) * 8, 16)} fill={WHITE} fillOpacity="0.16" />)}
        </g>
      );
    }
  },
  himalaya_line: {
    tile: 640, h: 96, anchor: 'bottom',
    draw: (w, h, i) => {
      const R = tileRidge({ w, h, base: h - 4, amp: 76, peaks: 4, seed: `hl${i % 2}` });
      return (
        <g>
          <path d={R.d} fill={WHITE} fillOpacity="0.1" />
          {R.tops.map(([x, y], k) => <path key={k} d={`M${x} ${y} L${f1(x - 20)} ${f1(y + 20)} L${f1(x - 8)} ${f1(y + 14)} L${x} ${f1(y + 22)} L${f1(x + 9)} ${f1(y + 13)} L${f1(x + 21)} ${f1(y + 20)} Z`} fill={WHITE} fillOpacity="0.55" />)}
        </g>
      );
    }
  },
  glacier_line: {
    tile: 420, h: 88, anchor: 'bottom',
    draw: (w, h, i) => {
      const R = tileRidge({ w, h, base: h - 4, amp: 52, peaks: 4, seed: `gl${i % 2}` });
      return (
        <g>
          <path d={R.d} fill="#BFE3FF" fillOpacity="0.16" />
          {R.tops.map(([x, y], k) => (
            <g key={k}>
              <path d={`M${x} ${y} L${f1(x + 10)} ${h} L${f1(x + 2)} ${h} Z`} fill={WHITE} fillOpacity="0.12" />
              <path d={`M${x} ${y} L${f1(x - 13)} ${f1(y + 14)} L${f1(x + 13)} ${f1(y + 14)} Z`} fill={WHITE} fillOpacity="0.55" />
            </g>
          ))}
        </g>
      );
    }
  },
  pine_row: {
    tile: 300, h: 92, anchor: 'bottom',
    draw: (w, h, i) => {
      const r = rng(`pine-${i % 2}`);
      return (
        <g>
          <rect x="0" y={h - 6} width={w} height="6" fill={WHITE} fillOpacity="0.12" />
          {Array.from({ length: 8 }, (_, k) => {
            const x = 18 + k * 37 + r() * 8;
            const hgt = 40 + r() * 44;
            return (
              <g key={k}>
                <path d={pinePath(x, h - 4, hgt, 26)} fill={WHITE} fillOpacity={0.1 + (k % 3) * 0.03} />
                <path d={`M${f1(x)} ${f1(h - 4 - hgt)} L${f1(x + 6)} ${f1(h - 4 - hgt * 0.84)} L${f1(x - 6)} ${f1(h - 4 - hgt * 0.84)} Z`} fill={WHITE} fillOpacity="0.5" />
              </g>
            );
          })}
        </g>
      );
    }
  },
  estate_hills: {
    tile: 480, h: 90, anchor: 'bottom',
    draw: (w, h, i) => {
      const R = tileRidge({ w, h, base: h - 8, amp: 52, peaks: 2, seed: `eh${i % 2}`, jag: false });
      return (
        <g>
          <path d={R.d} fill={WHITE} fillOpacity="0.09" />
          {[0, 1, 2, 3, 4].map((k) => <path key={k} d={wavePath(w, h - 12 - k * 9, 4, 2, k * 0.6)} fill="none" stroke={WHITE} strokeOpacity="0.14" strokeWidth="2" strokeDasharray="3 4" />)}
        </g>
      );
    }
  },
  mist_line: {
    tile: 500, h: 84, anchor: 'bottom',
    draw: (w, h, i) => {
      const R = tileRidge({ w, h, base: h - 6, amp: 44, peaks: 3, seed: `ml${i % 2}`, jag: false });
      return (
        <g>
          <path d={R.d} fill={WHITE} fillOpacity="0.08" />
          {[[90, h - 30, 120], [300, h - 44, 150], [440, h - 22, 90]].map(([x, y, rx]) => <ellipse key={x} cx={x} cy={y} rx={rx} ry="9" fill={WHITE} fillOpacity="0.12" className="fx-drift" />)}
        </g>
      );
    }
  },
  cloud_band: {
    tile: 360, h: 80, anchor: 'bottom',
    draw: (w, h) => (
      <g fill={WHITE}>
        {[[30, 26], [80, 34], [140, 24], [200, 38], [260, 28], [320, 34], [360, 26]].map(([x, r], k) => (
          <circle key={k} cx={x} cy={h - r * 0.4} r={r} fillOpacity={0.1 + (k % 2) * 0.04} />
        ))}
        <rect x="0" y={h - 12} width={w} height="12" fillOpacity="0.14" />
      </g>
    )
  },
  meadow_line: {
    tile: 200, h: 64, anchor: 'bottom',
    draw: (w, h, i) => {
      const r = rng(`meadow-${i % 2}`);
      return (
        <g>
          {Array.from({ length: 34 }, (_, k) => {
            const x = k * 6 + r() * 3;
            const len = 10 + r() * 22;
            return <path key={k} d={`M${f1(x)} ${h} q${f1(r() * 6 - 3)} ${f1(-len / 2)} ${f1(r() * 8 - 4)} ${f1(-len)}`} stroke={WHITE} strokeOpacity="0.2" strokeWidth="1.4" fill="none" />;
          })}
          {[30, 92, 150].map((x, k) => <g key={x} transform={`translate(${x} ${h - 26 - k * 4}) scale(0.9)`}><Bloom fill={['#F48FB1', '#F7B500', '#FFFFFF'][k]} /></g>)}
        </g>
      );
    }
  },
  canopy_band: {
    tile: 420, h: 96, anchor: 'bottom',
    draw: (w, h, i) => {
      const r = rng(`canopy-${i % 2}`);
      return (
        <g>
          {Array.from({ length: 9 }, (_, k) => {
            const x = 20 + k * 48 + r() * 10;
            const rad = 20 + r() * 18;
            return (
              <g key={k}>
                <rect x={f1(x - 2.5)} y={f1(h - rad)} width="5" height={f1(rad)} fill={WHITE} fillOpacity="0.1" />
                <circle cx={f1(x)} cy={f1(h - rad - rad * 0.6)} r={f1(rad)} fill={WHITE} fillOpacity={0.08 + (k % 3) * 0.03} />
              </g>
            );
          })}
          {i % 2 === 0 && <path d="M300 22 q10 -8 22 -4 q8 -6 16 0 l6 -2 l-2 6 q-10 6 -22 4 q-10 4 -20 -4 Z" fill={WHITE} fillOpacity="0.32" />}
        </g>
      );
    }
  },
  lamp_row: {
    tile: 140, h: 84, anchor: 'bottom',
    draw: (w, h, i, c) => (
      <g>
        <rect x="0" y={h - 4} width={w} height="4" fill={BRASS} fillOpacity="0.4" />
        <Kuthuvilakku x={40} base={h - 4} c={c} />
        <Kuthuvilakku x={105} base={h - 4} c={c} />
      </g>
    )
  },
  diya_band: {
    tile: 160, h: 64, anchor: 'bottom',
    draw: (w, h, i, c) => (
      <g>
        {Array.from({ length: 10 }, (_, k) => <circle key={k} cx={8 + k * 16} cy={h - 3} r="1.6" fill={WHITE} fillOpacity="0.45" />)}
        <GroundDiya x={28} base={h - 8} c={c} />
        <GroundDiya x={82} base={h - 8} c={c} s={0.85} />
        <GroundDiya x={132} base={h - 8} c={c} />
      </g>
    )
  },
  wheat_row: {
    tile: 160, h: 92, anchor: 'bottom',
    draw: (w, h, i) => {
      const r = rng(`wheat-${i % 2}`);
      return (
        <g>
          {Array.from({ length: 7 }, (_, k) => {
            const x = 12 + k * 22 + r() * 6;
            const top = 18 + r() * 26;
            const lean = r() * 10 - 5;
            return (
              <g key={k}>
                <path d={`M${f1(x)} ${h} Q${f1(x + lean / 2)} ${f1((h + top) / 2)} ${f1(x + lean)} ${f1(top)}`} stroke="#E9C46A" strokeOpacity="0.55" strokeWidth="1.6" fill="none" />
                {Array.from({ length: 5 }, (_, b) => {
                  const y = top + b * 6;
                  const bx = x + lean * (1 - b * 0.06);
                  return <path key={b} d={`M${f1(bx)} ${f1(y + 4)} q-5 -2 -4 -8 q4 2 4 8 Z M${f1(bx)} ${f1(y + 4)} q5 -2 4 -8 q-4 2 -4 8 Z`} fill="#F2C94C" fillOpacity="0.7" />;
                })}
              </g>
            );
          })}
        </g>
      );
    }
  },
  lotus_row: {
    tile: 240, h: 76, anchor: 'bottom',
    draw: (w, h) => (
      <g>
        {[0, 1, 2].map((k) => <path key={k} d={wavePath(w, h - 6 - k * 6, 1.4, 4, k)} fill="none" stroke={WHITE} strokeOpacity="0.16" strokeWidth="1.2" />)}
        <ellipse cx="40" cy={h - 10} rx="22" ry="6" fill="#2E7D5B" fillOpacity="0.55" />
        <ellipse cx="180" cy={h - 9} rx="18" ry="5" fill="#2E7D5B" fillOpacity="0.5" />
        <g transform={`translate(96 ${h - 36}) scale(2)`}><Lotus /></g>
        <g transform={`translate(206 ${h - 30}) scale(1.5)`}><Lotus /></g>
      </g>
    )
  },
  pookalam_band: {
    tile: 200, h: 80, anchor: 'bottom',
    draw: (w, h) => (
      <g>
        {['#7B3FA0', '#2E9D4A', '#FFFFFF', '#D7263D', '#F28C28', '#F7B500'].map((col, k) => (
          <path key={k} d={`M${100 - (60 - k * 10)} ${h} A${60 - k * 10} ${60 - k * 10} 0 0 1 ${100 + (60 - k * 10)} ${h} Z`} fill={col} fillOpacity={0.85} />
        ))}
        {Array.from({ length: 12 }, (_, k) => {
          const a = Math.PI + (k + 0.5) * (Math.PI / 12);
          return <circle key={k} cx={f1(100 + Math.cos(a) * 66)} cy={f1(h + Math.sin(a) * 66)} r="3" fill="#F7B500" />;
        })}
      </g>
    )
  },
  harvest_courtyard: {
    tile: 360, h: 96, anchor: 'bottom',
    draw: (w, h) => (
      <g>
        {Array.from({ length: 30 }, (_, k) => <circle key={k} cx={6 + k * 12} cy={h - 4} r="1.6" fill={WHITE} fillOpacity="0.55" />)}
        {Array.from({ length: 15 }, (_, k) => <path key={k} d={`M${12 + k * 24} ${h - 4} q6 -8 12 0 q6 8 12 0`} fill="none" stroke={WHITE} strokeOpacity="0.4" strokeWidth="1" />)}
        {[80, 260].map((x) => (
          <g key={x}>
            <path d={`M${x - 46} ${h - 8} L${x - 38} ${h - 88} M${x - 40} ${h - 8} L${x - 30} ${h - 84}`} stroke="#9CCB5E" strokeOpacity="0.7" strokeWidth="3.4" />
            <path d={`M${x - 38} ${h - 88} q-14 -4 -20 6 M${x - 30} ${h - 84} q12 -8 20 0`} stroke="#6FAE3E" strokeOpacity="0.7" strokeWidth="2" fill="none" />
            <path d={`M${x - 20} ${h - 30} Q${x - 24} ${h - 8} ${x} ${h - 8} Q${x + 24} ${h - 8} ${x + 20} ${h - 30} Z`} fill={CLAY} fillOpacity="0.9" />
            <path d={`M${x - 16} ${h - 32} H${x + 16}`} stroke="#F7B500" strokeWidth="3" />
            <path d={`M${x - 15} ${h - 34} Q${x - 10} ${h - 48} ${x} ${h - 42} Q${x + 10} ${h - 50} ${x + 15} ${h - 34} Z`} fill="#FFF8E7" />
          </g>
        ))}
      </g>
    )
  },
  peacock_feathers: {
    tile: 220, h: 96, anchor: 'bottom',
    draw: (w, h) => (
      <g>
        <Feather x={50} base={h} tilt={-16} len={84} />
        <Feather x={110} base={h} tilt={4} len={74} />
        <Feather x={170} base={h} tilt={20} len={80} />
      </g>
    )
  },
  blossom_band: {
    tile: 320, h: 80, anchor: 'top',
    draw: (w, h, i) => {
      const r = rng(`blossom-${i % 2}`);
      return (
        <g>
          <path d="M0 6 Q80 34 160 18 Q240 4 320 6" stroke="#6B4423" strokeOpacity="0.55" strokeWidth="3" fill="none" />
          <path d="M120 22 Q150 46 140 66 M220 12 Q250 30 262 50" stroke="#6B4423" strokeOpacity="0.45" strokeWidth="2" fill="none" />
          {Array.from({ length: 14 }, (_, k) => {
            const x = 20 + k * 22 + r() * 8;
            const y = 12 + r() * 46;
            return <g key={k} transform={`translate(${f1(x)} ${f1(y)}) scale(${f1(0.9 + r() * 0.6)})`}><Bloom fill={k % 3 ? '#F9A8D4' : '#FBCFE8'} /></g>;
          })}
        </g>
      );
    }
  },
  leaf_band: {
    tile: 260, h: 80, anchor: 'bottom',
    draw: (w, h, i, c) => {
      const r = rng(`leafband-${i % 2}`);
      const cols = [c.pal.cta, c.pal.highlight, mix(c.pal.ribbon, '#FFFFFF', 0.2)];
      return (
        <g>
          {Array.from({ length: 16 }, (_, k) => {
            const x = r() * w;
            const y = k < 7 ? 8 + r() * 44 : h - 4 - r() * 10;
            return <path key={k} d={LEAF_SHAPE} fill={cols[k % 3]} fillOpacity={k < 7 ? 0.75 : 0.6} transform={`translate(${f1(x)} ${f1(y)}) rotate(${f1(r() * 360)}) scale(1.3)`} />;
          })}
        </g>
      );
    }
  },
  fort_skyline: {
    tile: 560, h: 96, anchor: 'bottom',
    draw: (w, h, i) => {
      const R = tileRidge({ w, h, base: h - 4, amp: 46, peaks: 2, seed: `fort-${i % 2}`, jag: false });
      const [tx, ty] = R.tops[0];
      return (
        <g>
          <path d={R.d} fill={WHITE} fillOpacity="0.08" />
          <path d={`M${tx - 70} ${ty + 8} V${ty - 14} ${Array.from({ length: 7 }, (_, k) => `h10 v-6 h10 v6`).join(' ')} V${ty + 8} Z`} fill={WHITE} fillOpacity="0.16" />
          <rect x={tx - 84} y={ty - 26} width="22" height="34" fill={WHITE} fillOpacity="0.16" />
          <rect x={tx + 60} y={ty - 26} width="22" height="34" fill={WHITE} fillOpacity="0.16" />
          <path d={`M${tx} ${ty - 14} V${ty - 52}`} stroke="#C9A66B" strokeWidth="2" />
          <path className="fx-flutter" d={`M${tx + 1} ${ty - 52} L${tx + 22} ${ty - 46} L${tx + 1} ${ty - 40} Z`} fill="#F28C28" />
        </g>
      );
    }
  },
  heritage_line: {
    tile: 640, h: 96, anchor: 'bottom',
    draw: (w, h) => (
      <g fill={WHITE} fillOpacity="0.14">
        <path d={`M40 ${h} V${h - 30} H48 V${h - 44} H56 V${h - 58} H64 V${h - 70} H72 V${h - 80} H88 V${h - 70} H96 V${h - 58} H104 V${h - 44} H112 V${h - 30} H120 V${h} Z`} />
        <path d={`M190 ${h} V${h - 40} Q190 ${h - 80} 230 ${h - 82} Q270 ${h - 80} 270 ${h - 40} V${h} Z`} />
        <rect x="176" y={h - 70} width="8" height="70" />
        <rect x="276" y={h - 70} width="8" height="70" />
        <path d={`M350 ${h} V${h - 50} H370 V${h - 58} H380 V${h - 50} H410 V${h - 58} H420 V${h - 50} H440 V${h} H415 V${h - 26} Q395 ${h - 44} 375 ${h - 26} V${h} Z`} />
        <path d={`M500 ${h} Q500 ${h - 40} 540 ${h - 46} Q580 ${h - 40} 580 ${h} Z`} />
        <rect x="537" y={h - 62} width="6" height="18" />
        <rect x="0" y={h - 3} width={w} height="3" />
      </g>
    )
  },
  palace_lights: {
    tile: 640, h: 96, anchor: 'bottom',
    draw: (w, h) => {
      const outline = [[120, h - 40], [180, h - 40], [180, h - 62], [210, h - 62], [210, h - 80], [240, h - 92], [270, h - 80], [270, h - 62], [300, h - 62], [300, h - 40], [360, h - 40]];
      return (
        <g>
          <path d={`M100 ${h} V${h - 40} H180 V${h - 62} H210 V${h - 80} Q240 ${h - 104} 270 ${h - 80} V${h - 62} H300 V${h - 40} H380 V${h} Z M420 ${h} V${h - 34} Q450 ${h - 60} 480 ${h - 34} V${h} Z`} fill={WHITE} fillOpacity="0.1" />
          {outline.slice(0, -1).map(([x0, y0], k) => {
            const [x1, y1] = outline[k + 1];
            const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 8));
            return Array.from({ length: n }, (_, j) => <circle key={`${k}-${j}`} cx={f1(x0 + ((x1 - x0) * j) / n)} cy={f1(y0 + ((y1 - y0) * j) / n)} r="1.7" fill="#FCD34D" className={j % 4 === 0 ? 'fx-twinkle' : undefined} />);
          })}
          {Array.from({ length: 8 }, (_, j) => <circle key={j} cx={f1(420 + j * 8.6)} cy={f1(h - 34 - Math.sin((j / 7) * Math.PI) * 24)} r="1.7" fill="#FCD34D" />)}
        </g>
      );
    }
  },
  firework_bursts: {
    tile: 360, h: 96, anchor: 'bottom',
    draw: (w, h, i) => {
      const R = tileRidge({ w, h, base: h - 2, amp: 22, peaks: 3, seed: `fw-${i % 2}`, jag: false });
      return (
        <g>
          <Burst x={80} y={34} r={24} col="#FFD166" />
          <Burst x={230} y={24} r={18} col="#F472B6" />
          <Burst x={310} y={46} r={14} col="#5EEAD4" />
          <path d={R.d} fill={WHITE} fillOpacity="0.1" />
        </g>
      );
    }
  },
  dawn_rays: {
    tile: 600, h: 96, anchor: 'bottom',
    draw: (w, h, i, c) => {
      const R = tileRidge({ w, h, base: h - 2, amp: 30, peaks: 3, seed: `dawn-${i % 2}`, jag: false });
      return (
        <g>
          {Array.from({ length: 9 }, (_, k) => {
            const a = Math.PI + ((k + 0.5) * Math.PI) / 9;
            return <path key={k} d={`M300 ${h} L${f1(300 + Math.cos(a - 0.05) * 140)} ${f1(h + Math.sin(a - 0.05) * 140)} L${f1(300 + Math.cos(a + 0.05) * 140)} ${f1(h + Math.sin(a + 0.05) * 140)} Z`} fill={c.pal.highlight} fillOpacity="0.14" />;
          })}
          <circle cx="300" cy={h} r="38" fill={c.pal.highlight} fillOpacity="0.5" />
          <path d={R.d} fill={WHITE} fillOpacity="0.08" />
        </g>
      );
    }
  },
  sun_band: {
    tile: 300, h: 88, anchor: 'bottom',
    draw: (w, h, i, c) => (
      <g>
        <circle cx="150" cy="30" r="16" fill={c.pal.highlight} fillOpacity="0.7" />
        {Array.from({ length: 12 }, (_, k) => {
          const a = (k * Math.PI) / 6;
          return <path key={k} d={`M${f1(150 + Math.cos(a) * 22)} ${f1(30 + Math.sin(a) * 22)} L${f1(150 + Math.cos(a) * 30)} ${f1(30 + Math.sin(a) * 30)}`} stroke={c.pal.highlight} strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />;
        })}
        {[0, 1].map((k) => <path key={k} d={wavePath(w, h - 10 - k * 9, 3, 3, k * 1.4)} fill="none" stroke={WHITE} strokeOpacity="0.2" strokeWidth="2" />)}
      </g>
    )
  },
  rain_band: {
    tile: 200, h: 90, anchor: 'bottom',
    draw: (w, h, i) => {
      const r = rng(`rainband-${i % 2}`);
      return (
        <g>
          {Array.from({ length: 22 }, (_, k) => {
            const x = r() * w;
            const y = r() * (h - 30);
            return <path key={k} d={`M${f1(x)} ${f1(y)} l-5 16`} stroke="#DCEFF7" strokeOpacity="0.3" strokeWidth="1.2" strokeLinecap="round" />;
          })}
          {[50, 150].map((x) => <ellipse key={x} cx={x} cy={h - 6} rx="22" ry="3.5" fill="none" stroke="#DCEFF7" strokeOpacity="0.3" />)}
        </g>
      );
    }
  },
  contour_lines: {
    tile: 400, h: 80, anchor: 'center',
    draw: (w, h, i, c) => (
      <g fill="none" stroke={c.pal.highlight} strokeWidth="1.2">
        {[0, 1, 2, 3, 4].map((k) => <path key={k} strokeOpacity={0.4 - k * 0.06} d={wavePath(w, 14 + k * 13, 5 + (k % 2) * 3, 2 + (k % 2), k * 0.9)} />)}
      </g>
    )
  },
  route_band: {
    tile: 420, h: 76, anchor: 'center',
    draw: (w, h, i, c) => (
      <g>
        <path d={`M0 40 Q${w / 4} 10 ${w / 2} 40 T${w} 40`} fill="none" stroke={c.pal.highlight} strokeOpacity="0.7" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" />
        <MapPin x={110} y={34} fill={c.pal.highlight} />
        <MapPin x={320} y={60} fill={WHITE} />
        <Plane x={220} y={34} fill={c.pal.highlight} />
      </g>
    )
  },
  tricolour_wave: {
    tile: 600, h: 64, anchor: 'center',
    draw: (w) => (
      <g fill="none" strokeWidth="8" strokeLinecap="butt">
        <path d={wavePath(w, 20, 8, 1)} stroke={SAFFRON} strokeOpacity="0.85" />
        <path d={wavePath(w, 30, 8, 1)} stroke="#FFFFFF" strokeOpacity="0.85" />
        <path d={wavePath(w, 40, 8, 1)} stroke={INDIA_GREEN} strokeOpacity="0.85" />
        <circle cx="150" cy="38" r="5" fill="none" stroke="#1E3A8A" strokeWidth="1.4" />
      </g>
    )
  },
  nine_colours: {
    tile: 360, h: 28, anchor: 'top',
    draw: () => (
      <g>
        {NINE.map((col, k) => (
          <g key={k}>
            <rect x={k * 40} y="0" width="40" height="8" fill={col} />
            <path d={`M${k * 40} 8 L${k * 40 + 20} 22 L${k * 40 + 40} 8 Z`} fill={col} fillOpacity="0.85" />
            <circle cx={k * 40 + 20} cy="12" r="2.4" fill="#E8EEF2" />
          </g>
        ))}
      </g>
    )
  },
  colour_splash: {
    tile: 340, h: 90, anchor: 'center',
    draw: (w, h, i) => {
      const r = rng(`splash-${i % 2}`);
      return (
        <g>
          {Array.from({ length: 9 }, (_, k) => {
            const x = 20 + r() * (w - 40);
            const y = 14 + r() * (h - 28);
            const rad = 6 + r() * 16;
            return (
              <g key={k} fill={HOLI[k % 5]} fillOpacity="0.55">
                <circle cx={f1(x)} cy={f1(y)} r={f1(rad)} />
                <circle cx={f1(x + rad * 1.2)} cy={f1(y - rad * 0.6)} r={f1(rad * 0.25)} />
                <circle cx={f1(x - rad * 1.1)} cy={f1(y + rad * 0.7)} r={f1(rad * 0.18)} />
              </g>
            );
          })}
        </g>
      );
    }
  },
  gold_filigree: {
    tile: 160, h: 40, anchor: 'center',
    draw: (w) => (
      <g fill="none" stroke="#E9C46A" strokeWidth="1.3">
        <path d={`M0 20 H${w}`} strokeOpacity="0.6" />
        <path d="M80 20 c-10 -14 -30 -14 -34 0 c-2 8 8 12 12 6 M80 20 c10 -14 30 -14 34 0 c2 8 -8 12 -12 6 M80 20 c-10 14 -30 14 -34 0 M80 20 c10 14 30 14 34 0" strokeOpacity="0.85" />
        <path d="M80 12 l5 8 l-5 8 l-5 -8 Z" fill="#E9C46A" fillOpacity="0.9" />
        <circle cx="0" cy="20" r="2.4" fill="#E9C46A" />
      </g>
    )
  },
  kolam_border: {
    tile: 120, h: 44, anchor: 'center',
    draw: () => (
      <g>
        {[0, 1, 2, 3].map((k) => (
          <g key={k}>
            <circle cx={15 + k * 30} cy="22" r="1.8" fill={WHITE} fillOpacity="0.85" />
            <path d={`M${15 + k * 30} 10 Q${27 + k * 30} 22 ${15 + k * 30} 34 Q${3 + k * 30} 22 ${15 + k * 30} 10 Z`} fill="none" stroke={WHITE} strokeOpacity="0.6" strokeWidth="1.2" />
          </g>
        ))}
        <path d="M0 22 Q7.5 10 15 22 T30 22 T45 22 T60 22 T75 22 T90 22 T105 22 T120 22" fill="none" stroke={WHITE} strokeOpacity="0.45" strokeWidth="1.2" />
      </g>
    )
  },
  kasavu_border: {
    tile: 60, h: 16, anchor: 'top',
    draw: (w) => (
      <g>
        <rect x="0" y="0" width={w} height="12" fill="#F5EBD0" fillOpacity="0.92" />
        <rect x="0" y="6" width={w} height="2.4" fill={BRASS} />
        <rect x="0" y="10" width={w} height="1.4" fill={BRASS_LIGHT} />
        <path d="M14 3 l3 -2 l3 2 l-3 2 Z M44 3 l3 -2 l3 2 l-3 2 Z" fill={BRASS} />
      </g>
    )
  },
  khadi_weave: {
    tile: 240, h: 44, anchor: 'center',
    draw: (w, h, i) => (
      <g>
        {Array.from({ length: 6 }, (_, k) => <path key={k} d={`M0 ${8 + k * 6} H${w}`} stroke="#F3E9D2" strokeOpacity="0.18" strokeWidth="2" />)}
        {Array.from({ length: 30 }, (_, k) => <path key={k} d={`M${k * 8} 6 V38`} stroke="#F3E9D2" strokeOpacity="0.1" strokeWidth="1.4" />)}
        {i % 2 === 0 && (
          <g fill="none" stroke="#F3E9D2" strokeOpacity="0.55" strokeWidth="1.4">
            <circle cx="120" cy="22" r="14" />
            {[0, 1, 2, 3, 4, 5].map((k) => <path key={k} d={`M120 22 L${f1(120 + Math.cos((k * Math.PI) / 3) * 14)} ${f1(22 + Math.sin((k * Math.PI) / 3) * 14)}`} />)}
          </g>
        )}
      </g>
    )
  },
  kites_band: {
    tile: 300, h: 96, anchor: 'center',
    draw: () => (
      <g>
        <KiteFlying x={70} y={26} cols={KITES[0]} />
        <KiteFlying x={170} y={50} cols={KITES[1]} s={0.8} />
        <KiteFlying x={250} y={20} cols={KITES[2]} s={0.9} />
      </g>
    )
  },
  lantern_row: {
    tile: 180, h: 84, anchor: 'top',
    draw: (w, h, i, c) => (
      <g>
        <path d={`M0 2 H${w}`} stroke={BRASS} strokeOpacity="0.7" strokeWidth="1.2" />
        {[40, 130].map((x, k) => (
          <g key={x} transform={`translate(${x} 2) scale(1.3)`}>
            <g className="fx-swing" style={{ animationDelay: `${k * 0.8}s` }}><Lantern drop={k * 10} c={c} body={k ? '#E9A64B' : '#F7C96B'} /></g>
          </g>
        ))}
      </g>
    )
  },
  temple_bells: {
    tile: 160, h: 70, anchor: 'top',
    draw: (w) => (
      <g>
        <path d={`M0 2 H${w}`} stroke={BRASS} strokeOpacity="0.7" strokeWidth="1.6" />
        <Bell x={40} len={16} />
        <Bell x={120} len={28} />
      </g>
    )
  },
  marigold_band: {
    tile: 120, h: 64, anchor: 'top',
    draw: () => (
      <g>
        <path d="M0 2 H120" stroke="#6B4E16" strokeWidth="1.6" />
        {[6, 4, 8, 5, 7, 4, 6, 5].map((n, k) => {
          const x = 8 + k * 15;
          const col = k % 2 ? MARIGOLD_YELLOW : MARIGOLD;
          return (
            <g key={k}>
              {Array.from({ length: n }, (_, b) => (
                <g key={b}>
                  <circle cx={x} cy={8 + b * 7} r="4" fill={col} />
                  <circle cx={x} cy={8 + b * 7} r="1.7" fill={mix(col, '#9A3A00', 0.4)} />
                </g>
              ))}
            </g>
          );
        })}
      </g>
    )
  },
  mango_toran_band: {
    tile: 96, h: 40, anchor: 'top',
    draw: (w, h, i, c) => STRIPS.mango_toran.draw(w, h, i, c)
  },
  prayer_flags_band: {
    tile: 320, h: 64, anchor: 'top',
    draw: (w, h, i, c) => <SwagRun kind="prayer_flags" x0={0} y0={4} x1={w} y1={4} sag={14} s={1.2} c={c} seed={i * 9} />
  },
  rakhi_band: {
    tile: 200, h: 44, anchor: 'center',
    draw: (w) => (
      <g>
        <path d={wavePath(w, 22, 3, 2)} fill="none" stroke="#E84B8A" strokeOpacity="0.6" strokeWidth="1.6" />
        <path d={wavePath(w, 22, -3, 2)} fill="none" stroke="#F2B233" strokeOpacity="0.6" strokeWidth="1.2" />
        <g transform="translate(50 22) scale(1.6)"><Rosette fill="#F2B233" centre="#C0392B" /></g>
        <g transform="translate(150 22) scale(1.4)"><Rosette fill="#E84B8A" centre="#F7E08B" /></g>
      </g>
    )
  }
};

export const BAND_ART_KINDS = Object.keys(BAND_ART);
export const bandArtAnchor = (kind) => (BAND_ART[kind] ? BAND_ART[kind].anchor : 'bottom');
export const bandArtHeight = (kind) => (BAND_ART[kind] ? BAND_ART[kind].h : 0);

/** Artwork strip for the state band / footer. Sits on a dark surface. */
export const FestivalBandArt = memo(function FestivalBandArt({ kind, pal, className = '' }) {
  const id = idPrefix(useId());
  const spec = BAND_ART[kind];
  if (!spec) return null;
  const c = { id, pal: pal || DEFAULT_PAL };
  const count = Math.ceil(STRIP_MAX_PX / spec.tile) + 1;
  return (
    <svg aria-hidden="true" focusable="false" className={className} width="100%" height={spec.h} data-band-art={kind}>
      <GlowDef id={id} />
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(${i * spec.tile} 0)`}>{spec.draw(spec.tile, spec.h, i, c)}</g>
      ))}
    </svg>
  );
});

// ── Icons ─────────────────────────────────────────────────────────────────────
function SantaHat({ size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 17 C5 10 9 5.2 15 4.2 C18 3.8 20.4 5.8 20.6 9 C18.8 8 16.8 8.2 15.6 10.2 C14.6 12 14.4 15 14.4 17 Z" fill="#D32F2F" />
      <rect x="2.5" y="16" width="14" height="4.4" rx="2.2" fill="#FFFFFF" />
      <circle cx="20.4" cy="10.4" r="2.5" fill="#FFFFFF" />
    </svg>
  );
}

function HollyIcon({ size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 13 L8 9 L5.5 10.5 L5 7.5 L2.5 6.5 L5 5 L5.5 2.5 L8.5 4.5 L11 3.5 L11 7 L13 9 Z" fill="#2E8B4A" />
      <path d="M12 13 L16 9 L18.5 10.5 L19 7.5 L21.5 6.5 L19 5 L18.5 2.5 L15.5 4.5 L13 3.5 L13 7 L11 9 Z" fill="#1F6B3A" />
      <circle cx="10" cy="15.5" r="2.4" fill="#D32F2F" />
      <circle cx="14" cy="15.5" r="2.4" fill="#C62828" />
      <circle cx="12" cy="19" r="2.4" fill="#B71C1C" />
    </svg>
  );
}

function DiyaIcon({ size, strokeWidth = 2, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      <path d="M3 13 Q12 22 21 13 Z" />
      <path d="M12 3 C14.5 6.5 14.5 9 12 11 C9.5 9 9.5 6.5 12 3 Z" />
      <path d="M19 13 L22 11" />
    </svg>
  );
}

const ICONS = {
  bird: Bird, briefcase: Briefcase, calendar: Calendar, camera: Camera, cloudrain: CloudRain, compass: Compass,
  droplets: Droplets, flag: Flag, flame: Flame, flower: Flower2, footprints: Footprints, gift: Gift, globe: Globe,
  heart: Heart, home: Home, landmark: Landmark, leaf: Leaf, moon: Moon, mountain: Mountain, music: Music,
  palette: Palette, party: PartyPopper, snowflake: Snowflake, sparkles: Sparkles, star: Star, sun: Sun,
  sunrise: Sunrise, tent: Tent, trees: Trees, users: Users, waves: Waves, wheat: Wheat, wind: Wind
};

export const FESTIVAL_ICON_NAMES = [...Object.keys(ICONS), 'lamp', 'santa_hat', 'holly'];

/** Ribbon and category-card icon. Unknown names fall back to sparkles. */
export function FestivalIcon({ name, size = 20, className = '', strokeWidth = 2 }) {
  if (name === 'santa_hat') return <SantaHat size={size} />;
  if (name === 'holly') return <HollyIcon size={size} />;
  if (name === 'lamp') return <DiyaIcon size={size} strokeWidth={strokeWidth} className={className} />;
  const Icon = ICONS[name] || Sparkles;
  return <Icon size={size} className={className} strokeWidth={strokeWidth} aria-hidden="true" focusable="false" />;
}

// ── Particles ────────────────────────────────────────────────────────────────
// Kinds the site-wide atmosphere layer (ThemeDecorations.jsx) already draws for
// a given animationEffect; the hero skips them so nothing is doubled.
const PARTICLE_COVER = {
  snow: ['snowfall', 'snowfall_heavy', 'snow_and_sparkles'],
  snow_heavy: ['snowfall', 'snowfall_heavy', 'snow_and_sparkles'],
  rain: ['monsoon_rain'],
  sparkle: ['diyas', 'gold_shimmer', 'fireworks'],
  gold: ['diyas', 'gold_shimmer', 'fireworks'],
  confetti: ['colour_confetti']
};

export const PARTICLE_KINDS = ['none', 'snow', 'snow_heavy', 'rain', 'sparkle', 'gold', 'confetti', 'petals', 'leaves'];

export function particlesCoveredBySiteEffect(kind, effect) {
  return (PARTICLE_COVER[kind] || []).includes(effect);
}

/** Hero-local particles governed by seasonalAnimationConfig, reduced motion, tab visibility, and low-power budgets. */
export const FestivalParticles = memo(function FestivalParticles({ kind, effect, pal }) {
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const [centralConfig, setCentralConfig] = useState(() => getSeasonalAnimationConfig());
  const lowPower = useMemo(() => isLowPowerClient(), []);

  useEffect(() => subscribeSeasonalAnimationConfig(setCentralConfig), []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setPageHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(Boolean(e.matches));
    setReducedMotion(Boolean(mq.matches));
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  if (!centralConfig?.enabled) return null;
  if (centralConfig.respectReducedMotion && reducedMotion) return null;
  if (!kind || kind === 'none' || !PARTICLE_KINDS.includes(kind) || particlesCoveredBySiteEffect(kind, effect)) return null;

  const p = pal || DEFAULT_PAL;
  const r = rng(`particles-${kind}`);
  const twinkle = kind === 'sparkle' || kind === 'gold';
  const baseN = kind === 'snow_heavy' ? 28 : kind === 'rain' ? 30 : twinkle ? 18 : 16;
  const maxAllowed = lowPower
    ? (centralConfig.maxLowPowerParticles || 8)
    : (centralConfig.maxDesktopParticles || 18);
  const n = Math.min(baseN, maxAllowed);
  const paused = Boolean(centralConfig.pauseWhenHidden && pageHidden);
  const colours = kind === 'petals' ? [p.highlight, mix(p.cta, '#FFFFFF', 0.2), mix(p.ribbon, '#FFFFFF', 0.25)]
    : kind === 'leaves' ? [p.cta, p.highlight, p.ribbon]
      : kind === 'confetti' ? HOLI
        : kind === 'gold' ? ['#FFD166', '#F5C542', '#FFF1B8']
          : ['#FFFFFF', '#FFF6D8'];
  return (
    <div
      aria-hidden="true"
      data-paused={paused ? 'true' : 'false'}
      data-particle-count={n}
      className={`fx-particles fx-particles-${kind} anth-fx-layer ${paused ? 'anth-fx-paused' : ''} pointer-events-none absolute inset-0 overflow-hidden`}
    >
      {Array.from({ length: n }, (_, k) => {
        const left = `${(r() * 100).toFixed(1)}%`;
        const col = colours[k % colours.length];
        if (twinkle) {
          const size = Math.round(3 + r() * 4);
          return (
            <span
              key={k}
              className="fx-spark"
              style={{ left, top: `${(4 + r() * 70).toFixed(1)}%`, width: size, height: size, background: col, boxShadow: `0 0 ${size * 2}px ${col}`, animationDelay: `${(-r() * 3).toFixed(2)}s` }}
            />
          );
        }
        const dur = kind === 'rain' ? 0.9 + r() * 0.7 : kind === 'snow_heavy' ? 6 + r() * 5 : 9 + r() * 8;
        const size = kind.startsWith('snow') ? 3 + r() * 4 : 7 + r() * 5;
        const swayDelay = (-r() * 3).toFixed(2);
        return (
          <span key={k} className="fx-fall" style={{ left, animationDuration: `${dur.toFixed(2)}s`, animationDelay: `${(-r() * dur).toFixed(2)}s` }}>
            <i
              className={`fx-bit fx-bit-${kind}`}
              style={kind === 'rain' ? undefined : {
                width: Math.round(size),
                height: Math.round(kind === 'petals' || kind === 'leaves' ? size * 1.5 : kind === 'confetti' ? size * 0.6 : size),
                background: col,
                animationDelay: `${swayDelay}s`
              }}
            />
          </span>
        );
      })}
    </div>
  );
});
