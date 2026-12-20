/**
 * Festival scene layers — sky, celestial, far ridges, middle ground, ground.
 * Original vector artwork drawn in code. Scene coordinates: 1600 × 700,
 * ground line around y = 640. Night scenes darken the land automatically.
 */
import { mix, rng, ridgePath, starPath } from './shared.js';
import { groundFill, landTint, skyOf } from './sceneColours.js';

const W = 1600;

export { SKIES, skyOf, landTint } from './sceneColours.js';

// ── Sky ──────────────────────────────────────────────────────────────────────
export function SkyLayer({ skyKey, id }) {
  const sky = skyOf(skyKey);
  const r = rng(`stars-${skyKey}`);
  const stars = sky.night ? Array.from({ length: 70 }, () => [r() * W, r() * 380, 0.6 + r() * 1.6, r()]) : [];
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky.stops[0]} />
          <stop offset="0.55" stopColor={sky.stops[1]} />
          <stop offset="1" stopColor={sky.stops[2]} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={W} height="700" fill={`url(#${id}-sky)`} />
      {stars.map(([x, y, rad, tw], i) => (
        <circle key={i} cx={x.toFixed(0)} cy={y.toFixed(0)} r={rad.toFixed(1)} fill="#FFFFFF" opacity={0.35 + tw * 0.5} className={i % 7 === 0 ? 'fx-twinkle' : undefined} />
      ))}
    </g>
  );
}

// ── Celestial ────────────────────────────────────────────────────────────────
function Cloud({ x, y, s = 1, fill = '#FFFFFF', opacity = 0.9 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
      <g className="fx-drift">
        <ellipse cx="0" cy="0" rx="70" ry="22" fill={fill} />
        <circle cx="-26" cy="-14" r="26" fill={fill} />
        <circle cx="12" cy="-22" r="32" fill={fill} />
        <circle cx="44" cy="-8" r="20" fill={fill} />
      </g>
    </g>
  );
}

function Kite({ x, y, s = 1, colors }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="fx-swing">
        <path d="M0 -30 L24 0 L0 34 L-24 0 Z" fill={colors[0]} />
        <path d="M0 -30 L24 0 L0 0 Z" fill={colors[1]} />
        <path d="M0 0 L0 34 L-24 0 Z" fill={colors[2] || colors[1]} />
        <path d="M0 34 Q-10 60 6 84 Q-4 104 4 124" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.6" fill="none" />
        {[54, 80, 104].map((ty) => <path key={ty} d={`M-6 ${ty} L6 ${ty + 4}`} stroke={colors[0]} strokeWidth="4" />)}
      </g>
    </g>
  );
}

export function CelestialLayer({ kind, layout, id, skyKey }) {
  const skyBehind = mix(skyOf(skyKey).stops[0], skyOf(skyKey).stops[1], 0.3);
  // Keep the sky behind the headline calm: on split scenes the big shapes go right.
  const cx = layout === 'centered' ? 1420 : layout === 'panorama' ? 1440 : 1320;
  switch (kind) {
    case 'moon_stars':
      return (
        <g>
          <circle cx={cx} cy="120" r="70" fill={`url(#${id}-moonglow)`} />
          <circle cx={cx} cy="120" r="38" fill="#F6F1DC" />
          <circle cx={cx + 16} cy="108" r="34" fill={skyBehind} />
          {[[cx - 160, 70], [cx - 90, 180], [cx + 120, 60], [cx + 170, 170]].map(([x, y], i) => <path key={i} d={starPath(x, y, 9)} fill="#FFF6D0" className="fx-twinkle" />)}
        </g>
      );
    case 'bethlehem_star':
      return (
        <g className="fx-twinkle">
          <circle cx={cx} cy="110" r="80" fill={`url(#${id}-moonglow)`} />
          <path d={`M${cx} 40 L${cx + 10} 100 L${cx + 60} 110 L${cx + 10} 120 L${cx} 190 L${cx - 10} 120 L${cx - 60} 110 L${cx - 10} 100 Z`} fill="#FFF6D0" />
        </g>
      );
    case 'evening_star':
      return <g><circle cx={cx} cy="110" r="46" fill={`url(#${id}-moonglow)`} /><path d={starPath(cx, 110, 13, 0.35, 4)} fill="#FFF6D0" className="fx-twinkle" /></g>;
    case 'gold_stars': {
      const r = rng('gold');
      return <g>{Array.from({ length: 16 }, (_, i) => <path key={i} d={starPath(700 + r() * 860, 40 + r() * 230, 5 + r() * 9)} fill="#E9C46A" className={i % 3 === 0 ? 'fx-twinkle' : undefined} />)}</g>;
    }
    case 'fireworks': {
      const bursts = [[cx - 150, 120, '#FFD166'], [cx + 90, 80, '#F25F5C'], [cx - 30, 220, '#7BDFF2'], [cx + 190, 210, '#C77DFF']];
      return (
        <g>
          {bursts.map(([x, y, col], k) => (
            <g key={k} className="fx-twinkle">
              {Array.from({ length: 14 }, (_, i) => {
                const a = (i * Math.PI) / 7;
                return <path key={i} d={`M${x + Math.cos(a) * 14} ${y + Math.sin(a) * 14} L${x + Math.cos(a) * 52} ${y + Math.sin(a) * 52}`} stroke={col} strokeWidth="3" strokeLinecap="round" />;
              })}
              <circle cx={x} cy={y} r="5" fill="#FFFFFF" />
            </g>
          ))}
        </g>
      );
    }
    case 'pale_sun':
      return <g><circle cx={cx} cy="130" r="110" fill={`url(#${id}-sunglow)`} /><circle cx={cx} cy="130" r="46" fill="#FFF7DC" /></g>;
    case 'rising_sun':
      return <g><circle cx={cx - 80} cy="470" r="230" fill={`url(#${id}-sunglow)`} /><circle cx={cx - 80} cy="470" r="86" fill="#FFD27A" /></g>;
    case 'sun_rays':
      return (
        <g>
          <circle cx={cx} cy="150" r="190" fill={`url(#${id}-sunglow)`} />
          <g className="fx-spin-slow" style={{ transformOrigin: `${cx}px 150px` }}>
            {Array.from({ length: 16 }, (_, i) => {
              const a = (i * Math.PI) / 8;
              return <path key={i} d={`M${cx + Math.cos(a) * 72} ${150 + Math.sin(a) * 72} L${cx + Math.cos(a + 0.09) * 150} ${150 + Math.sin(a + 0.09) * 150} L${cx + Math.cos(a - 0.09) * 150} ${150 + Math.sin(a - 0.09) * 150} Z`} fill="#FFE29A" opacity="0.55" />;
            })}
          </g>
          <circle cx={cx} cy="150" r="62" fill="#FFC23D" />
          <circle cx={cx} cy="150" r="48" fill="#FFD966" />
        </g>
      );
    case 'sun_low':
      return <g><circle cx={cx} cy="330" r="200" fill={`url(#${id}-sunglow)`} /><circle cx={cx} cy="330" r="64" fill="#FFCF73" /></g>;
    case 'full_moon':
      return <g><circle cx={cx} cy="130" r="120" fill={`url(#${id}-moonglow)`} /><circle cx={cx} cy="130" r="54" fill="#F6F1DC" /><circle cx={cx - 16} cy="116" r="9" fill="#E3DCC2" /><circle cx={cx + 18} cy="140" r="12" fill="#E3DCC2" /><circle cx={cx + 6} cy="104" r="5" fill="#E3DCC2" /></g>;
    case 'crescent_moon':
      return <g><circle cx={cx} cy="120" r="80" fill={`url(#${id}-moonglow)`} /><path d={`M${cx - 6} 70 A50 50 0 1 0 ${cx + 30} 160 A40 40 0 1 1 ${cx - 6} 70 Z`} fill="#F6F1DC" /></g>;
    case 'crescent_star':
      return <g><circle cx={cx} cy="120" r="80" fill={`url(#${id}-moonglow)`} /><path d={`M${cx - 6} 70 A50 50 0 1 0 ${cx + 30} 160 A40 40 0 1 1 ${cx - 6} 70 Z`} fill="#F3E3A8" /><path d={starPath(cx + 46, 96, 14)} fill="#F3E3A8" className="fx-twinkle" /></g>;
    case 'clouds':
      return <g><Cloud x={cx - 260} y={120} s={1.1} /><Cloud x={cx + 60} y={80} s={0.8} /><Cloud x={cx - 60} y={210} s={0.65} opacity={0.75} /></g>;
    case 'colour_clouds':
      return <g><Cloud x={cx - 220} y={110} s={1} fill="#F7A1C4" opacity={0.75} /><Cloud x={cx + 40} y={70} s={0.85} fill="#FFE08A" opacity={0.8} /><Cloud x={cx - 40} y={200} s={0.8} fill="#9BE3C6" opacity={0.7} /><Cloud x={cx + 160} y={190} s={0.7} fill="#A7C8FF" opacity={0.75} /></g>;
    case 'rain_clouds':
      return <g><Cloud x={cx - 240} y={110} s={1.25} fill="#7D8C96" /><Cloud x={cx + 30} y={90} s={1.05} fill="#8C9AA3" /><Cloud x={cx - 90} y={170} s={0.9} fill="#6F7E88" /></g>;
    case 'kites':
      return <g><Kite x={cx - 220} y={110} colors={['#E94F37', '#F6C343', '#2E86AB']} /><Kite x={cx - 40} y={60} s={0.8} colors={['#7B3FA0', '#F28C28']} /><Kite x={cx + 120} y={150} s={0.9} colors={['#2E9E57', '#F6C343', '#E94F37']} /><Kite x={cx - 120} y={220} s={0.6} colors={['#D6345A', '#FFFFFF']} /></g>;
    case 'tricolour_kites':
      return <g><Kite x={cx - 200} y={110} colors={['#FF9933', '#FFFFFF', '#138808']} /><Kite x={cx + 10} y={70} s={0.8} colors={['#138808', '#FFFFFF', '#FF9933']} /><Kite x={cx + 140} y={170} s={0.7} colors={['#FF9933', '#FFFFFF', '#138808']} /></g>;
    case 'earth_orb':
      return <g><circle cx={cx} cy="140" r="100" fill={`url(#${id}-sunglow)`} opacity="0.6" /><circle cx={cx} cy="140" r="64" fill="#3D86C6" /><path d={`M${cx - 40} 110 Q${cx - 20} 96 ${cx - 2} 112 Q${cx - 10} 130 ${cx - 34} 128 Z M${cx + 6} 140 Q${cx + 30} 132 ${cx + 40} 152 Q${cx + 24} 178 ${cx + 6} 166 Z`} fill="#5DB36A" /><path d={`M${cx - 64} 140 L${cx + 64} 140 M${cx} 76 Q${cx - 30} 140 ${cx} 204 M${cx} 76 Q${cx + 30} 140 ${cx} 204`} stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2" fill="none" /></g>;
    case 'plane_trail':
      return <g><path d={`M${cx - 420} 230 Q${cx - 200} 120 ${cx + 40} 110`} stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="3" strokeDasharray="10 10" fill="none" /><path d={`M${cx + 40} 110 l30 -6 l14 -16 l6 2 l-8 16 l24 -4 l6 -8 l4 1 l-4 12 l-26 8 l-34 6 Z`} fill="#FFFFFF" /></g>;
    default:
      return null;
  }
}

// ── Far ridges ───────────────────────────────────────────────────────────────
export function FarLayer({ kind, skyKey, id = 'fx' }) {
  const sky = skyOf(skyKey);
  const [back, front] = sky.far;
  const snowy = kind === 'himalaya_massif' || kind === 'snow_peaks';
  const params = {
    blue_ridges: [{ baseY: 380, amp: 90, kind: 'round', step: 170 }, { baseY: 450, amp: 70, kind: 'round', step: 140 }],
    green_ghats: [{ baseY: 390, amp: 110, kind: 'round', step: 150 }, { baseY: 460, amp: 80, kind: 'round', step: 120 }],
    himalaya_massif: [{ baseY: 360, amp: 210, kind: 'jagged', step: 150 }, { baseY: 450, amp: 120, kind: 'jagged', step: 120 }],
    misty_hills: [{ baseY: 400, amp: 70, kind: 'round', step: 190 }, { baseY: 470, amp: 50, kind: 'round', step: 160 }],
    rolling_hills: [{ baseY: 430, amp: 60, kind: 'round', step: 220 }, { baseY: 490, amp: 46, kind: 'round', step: 190 }],
    sahyadri_forts: [{ baseY: 400, amp: 90, kind: 'mesa', step: 200 }, { baseY: 470, amp: 60, kind: 'mesa', step: 170 }],
    snow_peaks: [{ baseY: 380, amp: 170, kind: 'jagged', step: 130 }, { baseY: 460, amp: 100, kind: 'jagged', step: 110 }]
  }[kind] || [{ baseY: 400, amp: 90, kind: 'round', step: 170 }, { baseY: 470, amp: 60, kind: 'round', step: 140 }];
  const a = ridgePath({ seed: `${kind}-a`, ...params[0] });
  const b = ridgePath({ seed: `${kind}-b`, ...params[1] });
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-haze`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="0.55" stopColor="#F5F9FC" stopOpacity={sky.night ? '0.11' : '0.24'} />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={a.d} fill={back} />
      {/* Asymmetric rock-face facet & feathered snow cornice on highest alpine peaks */}
      {snowy && a.peaks.map(([x, y], i) => (y < params[0].baseY - params[0].amp * 0.42 ? (
        <g key={`sa-${i}`}>
          <path
            d={`M${x} ${y} L${x - 32} ${y + 42} L${x - 14} ${y + 34} L${x - 2} ${y + 46} L${x + 12} ${y + 36} L${x + 28} ${y + 38} Z`}
            fill="#F4F8FC"
            opacity="0.92"
          />
          <path
            d={`M${x} ${y} L${x + 2} ${y + 44} L${x + 34} ${y + 52} Z`}
            fill="#93ACC4"
            opacity="0.34"
          />
        </g>
      ) : null))}
      {/* Subtle atmospheric depth veil separating distant massif from closer ridge */}
      <rect x="0" y={params[0].baseY - 45} width={W} height="135" fill={`url(#${id}-haze)`} />
      {kind === 'sahyadri_forts' && a.peaks.filter((_, i) => i % 3 === 1).map(([x, y], i) => (
        <path key={i} d={`M${x - 10} ${Math.min(y, params[0].baseY)} l0 -14 l8 0 l0 6 l8 0 l0 -6 l8 0 l0 6 l8 0 l0 -6 l8 0 l0 14 Z`} fill={front} opacity="0.85" />
      ))}
      <path d={b.d} fill={front} />
      {snowy && b.peaks.map(([x, y], i) => (y < params[1].baseY - params[1].amp * 0.56 ? (
        <g key={`sb-${i}`}>
          <path
            d={`M${x} ${y} L${x - 22} ${y + 28} L${x - 8} ${y + 22} L${x + 4} ${y + 30} L${x + 18} ${y + 24} Z`}
            fill="#F4F8FC"
            opacity="0.86"
          />
          <path
            d={`M${x} ${y} L${x + 2} ${y + 28} L${x + 22} ${y + 34} Z`}
            fill="#84A0BA"
            opacity="0.3"
          />
        </g>
      ) : null))}
    </g>
  );
}

// ── Middle ground ────────────────────────────────────────────────────────────
function hillBand(y, amp, seed, fill) {
  return <path d={ridgePath({ seed, baseY: y, amp, step: 200, kind: 'round', bottom: 720 }).d} fill={fill} />;
}

function treeRow({ y0, n, seed, colors, size = 40, x0 = 0, x1 = W, pine = false, snow = false }) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = x0 + ((x1 - x0) * (i + r() * 0.6)) / n;
    const s = size * (0.7 + r() * 0.6);
    const fill = colors[i % colors.length];
    if (pine) {
      return (
        <g key={i}>
          <path d={`M${x - s * 0.45} ${y0} L${x} ${y0 - s * 1.6} L${x + s * 0.45} ${y0} Z`} fill={fill} />
          {snow && <path d={`M${x - s * 0.2} ${y0 - s * 0.95} L${x} ${y0 - s * 1.6} L${x + s * 0.2} ${y0 - s * 0.95} Q${x} ${y0 - s * 1.08} ${x - s * 0.2} ${y0 - s * 0.95} Z`} fill="#F4F8FC" />}
        </g>
      );
    }
    return <circle key={i} cx={x} cy={y0 - s * 0.5} r={s * 0.6} fill={fill} />;
  });
}

function Palm({ x, y, s = 1, fill }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-3 0 Q4 -60 -6 -120 L2 -120 Q12 -60 5 0 Z" fill="#6B4A2E" />
      {[-1, 1].map((dir) => [0.2, 0.6, 1].map((k) => <path key={`${dir}${k}`} d={`M0 -120 Q${dir * 40 * k} ${-140 + k * 10} ${dir * 70 * k} ${-110 + k * 30}`} stroke={fill} strokeWidth="9" strokeLinecap="round" fill="none" />))}
    </g>
  );
}

function House({ x, y, w = 60, h = 40, roof = '#9C3D2B', wall = '#E8D3B0', lit = false }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} fill={wall} />
      <path d={`M${-w / 2 - 8} ${-h} L0 ${-h - w * 0.42} L${w / 2 + 8} ${-h} Z`} fill={roof} />
      <rect x={-w * 0.12} y={-h * 0.62} width={w * 0.24} height={h * 0.62} fill="#5A3A1E" />
      <rect x={w * 0.2} y={-h * 0.72} width={w * 0.18} height={h * 0.28} fill={lit ? '#FFD27A' : '#7FA7C9'} className={lit ? 'fx-glow' : undefined} />
    </g>
  );
}

export function MidLayer({ kind, skyKey }) {
  const { night } = skyOf(skyKey);
  const t = (c, k) => landTint(c, night, k);
  switch (kind) {
    case 'pine_forest_snow':
      return <g>{hillBand(560, 40, 'pfs', t('#E8EEF4', 0.35))}{treeRow({ y0: 590, n: 36, seed: 'pfs', colors: [t('#1F4E3A'), t('#24593F'), t('#1A4433')], size: 46, pine: true, snow: true })}</g>;
    case 'autumn_trees':
      return <g>{hillBand(560, 40, 'aut', t('#8E7A3E'))}{treeRow({ y0: 600, n: 30, seed: 'aut', colors: [t('#D9541E'), t('#E8A02B'), t('#B23A1E'), t('#F2C14E')], size: 50 })}</g>;
    case 'backwaters':
      return (
        <g>
          <rect x="0" y="560" width={W} height="140" fill={t('#3E8FB0')} />
          <path d="M0 560 Q400 548 800 560 T1600 556" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="3" fill="none" />
          {[60, 240, 420, 1080, 1260, 1460].map((x, i) => <Palm key={x} x={x} y={566} s={0.9 + (i % 3) * 0.15} fill={t('#2F7A3B')} />)}
          <path d="M620 590 Q720 600 860 590 L840 572 Q740 566 640 572 Z" fill={t('#5A3A1E')} />
          <path d="M650 572 Q740 540 830 572 Z" fill={t('#C9A66B')} />
        </g>
      );
    case 'base_camp':
      return <g>{hillBand(570, 30, 'bc', t('#E8EEF4', 0.35))}{[300, 520, 1000, 1180].map((x, i) => <path key={x} d={`M${x - 30} 600 Q${x} ${560 - i * 2} ${x + 30} 600 Z`} fill={['#D9482B', '#F2A33A', '#2F6DA3', '#2E9E57'][i]} />)}</g>;
    case 'big_waterfall':
      return (
        <g>
          {hillBand(520, 60, 'bw', t('#3E7D4A'))}
          <path d="M1040 380 L1120 380 L1150 600 L1010 600 Z" fill={t('#5F6670')} />
          <path className="fx-flow" d="M1060 380 L1052 600 M1080 380 L1080 600 M1100 380 L1108 600" stroke="#E8F6FD" strokeWidth="10" strokeDasharray="22 12" />
          <ellipse cx="1080" cy="600" rx="110" ry="18" fill="#FFFFFF" opacity="0.55" />
        </g>
      );
    case 'cloud_sea':
      return <g>{hillBand(560, 50, 'cs', t('#55788F'))}<g opacity="0.95">{[100, 340, 600, 860, 1120, 1380, 1560].map((x, i) => <ellipse key={x} cx={x} cy={540 + (i % 2) * 18} rx="170" ry="36" fill="#FFFFFF" opacity={0.8 - (i % 3) * 0.12} className="fx-drift" />)}</g></g>;
    case 'coffee_estate':
      return <g>{hillBand(540, 60, 'cof', t('#3E7D4A'))}{Array.from({ length: 5 }, (_, r) => <g key={r}>{treeRow({ y0: 560 + r * 20, n: 34 - r * 3, seed: `cof${r}`, colors: [t('#2F6B3A'), t('#3B7E45')], size: 22 })}</g>)}{treeRow({ y0: 560, n: 7, seed: 'oak', colors: [t('#4E8F4A')], size: 70 })}</g>;
    case 'dome_town':
      return (
        <g>
          {hillBand(580, 26, 'dt', t('#3A5A4E'))}
          {[180, 420, 1060, 1320].map((x, i) => (
            <g key={x} fill={t(i % 2 ? '#E9E1CF' : '#DDD2BC')}>
              <rect x={x - 50} y={520} width="100" height="80" />
              <path d={`M${x - 40} 520 Q${x} 450 ${x + 40} 520 Z`} />
              <rect x={x + 60} y={470} width="14" height="130" />
              <path d={`M${x + 58} 470 L${x + 67} 444 L${x + 76} 470 Z`} />
              {[-24, 0, 24].map((dx) => <rect key={dx} x={x + dx - 6} y={548} width="12" height="22" rx="6" fill={night ? '#FFD27A' : '#8AA6B8'} />)}
            </g>
          ))}
        </g>
      );
    case 'estate_bungalow':
      return <g>{hillBand(540, 60, 'eb', t('#3E7D4A'))}<House x={1180} y={560} w={150} h={70} roof={t('#7A2E2E')} wall={t('#F1E6D2', 0.3)} lit={night} />{treeRow({ y0: 600, n: 24, seed: 'eb', colors: [t('#2F6B3A'), t('#3B7E45')], size: 34 })}</g>;
    case 'festival_ground':
      return <g>{hillBand(570, 26, 'fg', t('#6E8F4A'))}<path d="M1000 600 L1000 500 L1160 460 L1320 500 L1320 600 Z" fill={t('#F2C14E', 0.3)} /><path d="M1000 500 L1160 460 L1320 500" stroke={t('#B5462E')} strokeWidth="8" fill="none" />{treeRow({ y0: 600, n: 14, seed: 'fg', colors: [t('#3B7E45')], size: 40 })}</g>;
    case 'fort_ridge':
      return <g>{hillBand(520, 70, 'fr', t('#7A6A4E'))}<path d="M880 500 L880 470 l20 0 l0 12 l20 0 l0 -12 l20 0 l0 12 l20 0 l0 -12 l20 0 l0 12 l20 0 l0 -12 l20 0 l0 30 Z M1120 510 L1120 460 Q1150 440 1180 460 L1180 510 Z" fill={t('#8F7A58')} />{treeRow({ y0: 610, n: 18, seed: 'fr', colors: [t('#4E7A3A')], size: 36 })}</g>;
    case 'frozen_lake':
      return <g><rect x="0" y="560" width={W} height="140" fill={t('#BFDDF0', 0.3)} /><path d="M100 590 L500 590 M900 610 L1400 610" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="3" />{treeRow({ y0: 566, n: 30, seed: 'fl', colors: [t('#1F4E3A'), t('#24593F')], size: 36, pine: true, snow: true })}</g>;
    case 'glacier_moraine':
      return <g>{hillBand(560, 40, 'gm', t('#8A8F96'))}<path d="M700 600 Q900 520 1200 500 Q1100 560 1300 600 Z" fill={t('#DCEAF5', 0.3)} />{Array.from({ length: 30 }, (_, i) => <ellipse key={i} cx={(i * 53) % W} cy={590 + (i % 4) * 6} rx="14" ry="6" fill={t('#6F757D')} />)}</g>;
    case 'heritage_skyline':
      return (
        <g>
          {hillBand(590, 20, 'hs', t('#7A6A4E'))}
          <path d={`M1050 600 L1050 470 L1070 470 L1076 430 L1104 430 L1110 470 L1130 470 L1130 600 Z`} fill={t('#B5793A')} />
          {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={1056 + k * 3} y={480 + k * 22} width={68 - k * 6} height="4" fill={t('#8C5E34')} />)}
          <path d="M1200 600 L1200 520 Q1240 470 1280 520 L1280 600 Z" fill={t('#C9A66B')} />
          <path d="M860 600 L860 540 L900 520 L940 540 L940 600 Z" fill={t('#A87A4C')} />
        </g>
      );
    case 'hill_shrine':
      return <g><path d="M900 610 Q1080 420 1260 610 Z" fill={t('#4E7A3A')} /><path d="M1060 466 L1060 440 L1080 420 L1100 440 L1100 466 Z" fill={t('#F1E6D2', 0.3)} /><path d="M1080 420 L1080 404" stroke={t('#F07F12')} strokeWidth="3" /><path d="M1080 404 L1098 410 L1080 416 Z" fill="#F07F12" /><path d="M1080 470 Q1040 520 1070 560 Q1100 590 1060 610" stroke="#E9DCC3" strokeWidth="4" strokeDasharray="6 6" fill="none" /></g>;
    case 'lake_meadow':
      return <g>{hillBand(580, 20, 'lm', t('#6FA35A'))}<ellipse cx="1120" cy="610" rx="300" ry="34" fill={t('#6FB3D9')} /><path d="M900 606 L1340 606" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="3" /></g>;
    case 'lamp_village':
      return <g>{hillBand(590, 20, 'lv', t('#4A3A2E'))}{[880, 990, 1110, 1230, 1360, 1480].map((x, i) => <House key={x} x={x} y={600} w={64 + (i % 2) * 14} h={44} roof={t('#7A2E2E')} wall={t('#D9C3A0')} lit />)}{Array.from({ length: 22 }, (_, i) => <circle key={i} cx={850 + i * 32} cy={604} r="3.5" fill="#FFD27A" className={i % 3 ? 'fx-twinkle' : undefined} />)}</g>;
    case 'lit_palace':
      return (
        <g>
          {hillBand(600, 12, 'lp', t('#3A2C2E'))}
          <path d="M880 600 L880 500 L940 500 L940 460 Q970 420 1000 460 L1000 500 L1180 500 L1180 440 Q1220 380 1260 440 L1260 500 L1440 500 L1440 460 Q1470 420 1500 460 L1500 600 Z" fill={t('#5A3A4A')} />
          {Array.from({ length: 40 }, (_, i) => <circle key={i} cx={884 + i * 15.5} cy={500} r="2.6" fill="#FFD98A" className={i % 4 === 0 ? 'fx-twinkle' : undefined} />)}
          {Array.from({ length: 12 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 11; return <circle key={i} cx={1220 + Math.cos(a) * 40} cy={440 + Math.sin(a) * 56} r="2.6" fill="#FFD98A" />; })}
        </g>
      );
    case 'lotus_lake':
      return <g><rect x="0" y="570" width={W} height="130" fill={t('#4F9EC4')} />{Array.from({ length: 12 }, (_, i) => <g key={i}><ellipse cx={200 + i * 120} cy={600 + (i % 3) * 14} rx="30" ry="8" fill={t('#3E8E41')} />{i % 2 === 0 && <path d={`M${200 + i * 120} ${592 + (i % 3) * 14} q-12 -16 0 -28 q12 12 0 28 M${200 + i * 120} ${592 + (i % 3) * 14} q-20 -6 -18 -22 M${200 + i * 120} ${592 + (i % 3) * 14} q20 -6 18 -22`} fill="#F4A7C0" stroke="#E0567E" strokeWidth="1" />}</g>)}</g>;
    case 'mango_grove':
      return <g>{hillBand(570, 30, 'mg', t('#5E8F3E'))}{treeRow({ y0: 600, n: 16, seed: 'mg', colors: [t('#2F6B2A'), t('#3E7D30')], size: 70 })}{Array.from({ length: 24 }, (_, i) => <circle key={i} cx={(i * 67) % W} cy={540 + (i % 5) * 10} r="5" fill="#F2B233" />)}</g>;
    case 'meadow_flowers':
      return <g>{hillBand(570, 26, 'mf', t('#7DB35A'))}{Array.from({ length: 70 }, (_, i) => <circle key={i} cx={(i * 23.7) % W} cy={590 + (i % 6) * 8} r="4" fill={['#F2C14E', '#E84B8A', '#FFFFFF', '#B07BD6'][i % 4]} />)}</g>;
    case 'monsoon_valley':
      return <g>{hillBand(540, 70, 'mv', t('#3E8E58'))}{hillBand(590, 40, 'mv2', t('#2F7A47'))}<path d="M700 600 Q760 560 740 520 Q720 480 760 440" stroke="#BFE3F2" strokeWidth="6" fill="none" className="fx-flow" strokeDasharray="16 10" /><rect x="0" y="500" width={W} height="40" fill="#FFFFFF" opacity="0.18" /></g>;
    case 'paddy_fields':
      return (
        <g>
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d={`M0 ${560 + i * 20} Q400 ${552 + i * 20} 800 ${562 + i * 20} T1600 ${556 + i * 20} L1600 700 L0 700 Z`} fill={t(i % 2 ? '#7DB646' : '#8FC453')} />
          ))}
          {Array.from({ length: 7 }, (_, i) => <path key={`b${i}`} d={`M0 ${560 + i * 20} Q400 ${552 + i * 20} 800 ${562 + i * 20} T1600 ${556 + i * 20}`} stroke={t('#C9A66B')} strokeWidth="2" fill="none" />)}
          {[120, 300, 1460].map((x) => <Palm key={x} x={x} y={560} s={1} fill={t('#2F7A3B')} />)}
        </g>
      );
    case 'ridge_camp':
      return <g>{hillBand(560, 50, 'rc', t('#3B4A5E'))}{[980, 1120, 1260].map((x, i) => <path key={x} d={`M${x - 26} 590 L${x} ${556 - i * 4} L${x + 26} 590 Z`} fill={['#E36A2E', '#F2B233', '#2F6DA3'][i]} />)}<circle cx="1190" cy="586" r="26" fill="#FFB43B" opacity="0.35" className="fx-glow" /></g>;
    case 'ridge_trail':
      return <g>{hillBand(540, 70, 'rt', t('#5E7F4A'))}<path d="M700 640 Q900 600 1000 560 Q1100 520 1240 500" stroke="#E9DCC3" strokeWidth="5" strokeDasharray="8 8" fill="none" />{[1010, 1080].map((x) => <g key={x}><circle cx={x} cy={538 - (x - 1010) * 0.3} r="4" fill="#2B2B33" /><rect x={x - 3} y={541 - (x - 1010) * 0.3} width="6" height="12" fill="#C0392B" /></g>)}</g>;
    case 'shola_forest':
      return <g>{hillBand(540, 60, 'sf', t('#8BBF6A'))}{treeRow({ y0: 590, n: 22, seed: 'sf', colors: [t('#2E5E2E'), t('#357035')], size: 52 })}</g>;
    case 'sugarcane_field':
      return <g>{hillBand(580, 20, 'scf', t('#7DB646'))}{Array.from({ length: 90 }, (_, i) => { const x = (i * 17.9) % W; const h = 70 + (i % 5) * 10; return <g key={i}><path d={`M${x} 610 L${x + 2} ${610 - h}`} stroke={t('#5B7A2E')} strokeWidth="4" /><path d={`M${x + 2} ${610 - h} q-14 -8 -22 2 M${x + 2} ${610 - h} q14 -10 22 0`} stroke={t('#4E9F4C')} strokeWidth="3" fill="none" /></g>; })}</g>;
    case 'village_path':
      return <g>{hillBand(570, 30, 'vp', t('#7DA35A'))}<path d="M1000 700 Q1060 620 1120 590 Q1180 570 1220 560 L1250 560 Q1210 580 1170 600 Q1120 640 1100 700 Z" fill={t('#C9A66B')} />{[900, 1320, 1440].map((x, i) => <House key={x} x={x} y={590} w={70} h={44} roof={t('#9C5A2B')} wall={t('#E8D3B0')} lit={night && i === 0} />)}</g>;
    case 'village_wada':
      return <g>{hillBand(580, 22, 'vw', t('#8C7A4E'))}<path d="M940 600 L940 520 L1380 520 L1380 600 Z" fill={t('#E2C9A0')} /><path d="M920 524 L1000 480 L1320 480 L1400 524 Z" fill={t('#8F3B22')} /><path d="M1130 600 L1130 540 Q1160 516 1190 540 L1190 600 Z" fill={t('#5A3A1E')} />{[980, 1040, 1250, 1310].map((x) => <rect key={x} x={x} y={540} width="26" height="30" fill={night ? '#FFD27A' : t('#7FA7C9')} />)}</g>;
    case 'wheat_fields':
      return <g>{Array.from({ length: 5 }, (_, i) => <path key={i} d={`M0 ${566 + i * 24} Q400 ${558 + i * 24} 800 ${568 + i * 24} T1600 ${562 + i * 24} L1600 700 L0 700 Z`} fill={t(i % 2 ? '#E2B04A' : '#EAC15E')} />)}{Array.from({ length: 60 }, (_, i) => <path key={i} d={`M${(i * 27) % W} 600 l3 -26`} stroke={t('#C9922E')} strokeWidth="3" />)}</g>;
    case 'winding_road':
      return <g>{hillBand(560, 40, 'wr', t('#6F9E57'))}<path d="M900 700 Q980 640 1100 610 Q1240 580 1200 560 Q1170 548 1260 536" stroke={t('#4A4A4A')} strokeWidth="26" fill="none" /><path d="M900 700 Q980 640 1100 610 Q1240 580 1200 560 Q1170 548 1260 536" stroke="#F4F1EA" strokeWidth="2" strokeDasharray="12 12" fill="none" /></g>;
    case 'world_peaks':
      return <g><path d="M860 600 L960 470 L1040 600 Z M1000 600 L1120 430 L1240 600 Z M1200 600 L1300 500 L1390 600 Z" fill={t('#6E7F96')} /><path d="M1120 430 L1096 466 L1120 458 L1144 466 Z M960 470 L944 492 L976 492 Z" fill="#F4F8FC" /></g>;
    default:
      return null;
  }
}

// ── Ground ───────────────────────────────────────────────────────────────────
export function GroundLayer({ kind, skyKey }) {
  const { night } = skyOf(skyKey);
  const t = (c, k) => landTint(c, night, k);
  const fill = groundFill(kind, skyKey);
  return (
    <g>
      <path d="M0 640 Q200 618 420 632 Q700 650 980 628 Q1260 610 1600 630 L1600 700 L0 700 Z" fill={fill} />
      {kind === 'snow_drifts' && <path d="M0 650 Q300 636 600 650 Q900 664 1200 646 Q1420 636 1600 648" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="5" fill="none" />}
      {kind === 'earth_courtyard' && Array.from({ length: 40 }, (_, i) => <circle key={i} cx={40 + i * 40} cy={664 + (i % 2) * 14} r="3" fill="#FFF6E6" opacity="0.85" />)}
      {kind === 'leaf_litter' && Array.from({ length: 50 }, (_, i) => <ellipse key={i} cx={(i * 33) % W} cy={650 + (i % 5) * 9} rx="6" ry="3" fill={['#D9541E', '#E8A02B', '#B23A1E'][i % 3]} />)}
      {(kind === 'grass' || kind === 'grass_dark') && Array.from({ length: 80 }, (_, i) => <path key={i} d={`M${(i * 20.3) % W} 650 l-3 -12 M${(i * 20.3) % W + 4} 650 l3 -10`} stroke={t(kind === 'grass' ? '#4E8F3A' : '#1F4223')} strokeWidth="2" />)}
      {kind === 'riverbank' && <path d="M0 676 Q400 664 800 676 T1600 672 L1600 700 L0 700 Z" fill={t('#4F8FB0')} />}
      {(kind === 'rock_dark' || kind === 'rock_light') && Array.from({ length: 16 }, (_, i) => <ellipse key={i} cx={(i * 107) % W} cy={662 + (i % 3) * 8} rx="30" ry="10" fill={t(kind === 'rock_dark' ? '#2E323A' : '#7D838A')} />)}
    </g>
  );
}
