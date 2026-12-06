/**
 * Festival props — original flat-vector drawings, all made in code.
 *
 * Each entry: { w, h, draw(c) } in a local box where x runs from -w/2 to w/2
 * and y from -h (top) to 0 (the ground line). The scene places and scales
 * them. `c` = { id, night, pal: { header, cta, highlight, band, ribbon }, sign }.
 * Animated parts use fx-* classes (index.css); they stay still when the
 * visitor prefers reduced motion.
 */
import { starPath } from './shared.js';

const INK = '#23262E';
const SKIN = '#8A5A3C';
const WOOD = '#6B4423';
const WOOD_LIGHT = '#8C5E34';
const BRASS = '#C99A2E';
const BRASS_LIGHT = '#E8C35A';
const CLAY = '#A4532A';
const CLAY_LIGHT = '#C4703C';
const LEAF = '#2F7A3B';
const LEAF_LIGHT = '#4E9F4C';
const SNOW = '#F4F8FC';

// ── Small building blocks ───────────────────────────────────────────────────
function Flame({ x = 0, y = 0, s = 1, c }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="-6" rx="11" ry="13" fill={`url(#${c.id}-glow)`} className="fx-glow" />
      <path className="fx-flicker" d="M0 -18 C5 -11 6 -6 4 -2 C3 0 -3 0 -4 -2 C-6 -6 -4 -11 0 -18 Z" fill="#FFB43B" />
      <path className="fx-flicker" d="M0 -11 C2.5 -7 3 -4 1.6 -2 C0.6 -1 -0.6 -1 -1.6 -2 C-3 -4 -2 -7 0 -11 Z" fill="#FFF1B0" />
    </g>
  );
}

function Diya({ x = 0, y = 0, s = 1, c, body = CLAY }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-16 -6 Q0 8 16 -6 L12 -10 Q0 -4 -12 -10 Z" fill={body} />
      <path d="M-16 -6 Q0 -2 16 -6" stroke="#E7A06A" strokeWidth="1.5" fill="none" />
      <path d="M10 -9 Q16 -12 19 -10 Q15 -6 10 -7 Z" fill={body} />
      <Flame x={15} y={-10} s={0.75} c={c} />
    </g>
  );
}

function Hiker({ x = 0, s = 1, jacket = '#C0392B', pack = '#2E4A62', facing = 1, lamp = false, hair = false, stick = true, c, children }) {
  return (
    <g transform={`translate(${x} 0) scale(${facing * s} ${s})`}>
      {lamp && <path className="fx-glow" d="M11 -104 L78 -128 L82 -86 Z" fill="#FFE9A8" opacity="0.4" />}
      <path d="M-6 -48 L-13 0 M6 -48 L11 0" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M-15 -48 Q-17 -86 0 -93 Q16 -86 15 -48 Z" fill={jacket} />
      <rect x="-28" y="-90" width="17" height="38" rx="6" fill={pack} />
      <rect x="-30" y="-58" width="21" height="7" rx="3" fill="#D9C7A0" />
      <circle cx="2" cy="-103" r="10" fill={SKIN} />
      {hair ? <path d="M-9 -104 Q-6 -118 6 -116 Q14 -112 12 -104 Q10 -110 2 -110 Q-4 -108 -6 -96 Q-12 -96 -9 -104 Z" fill={INK} /> : <path d="M-9 -106 Q2 -119 13 -106 Z" fill={INK} />}
      {lamp && <circle cx="11" cy="-106" r="3" fill="#FFF3C2" />}
      {stick && <path d="M15 -72 L26 0" stroke={WOOD} strokeWidth="3.5" strokeLinecap="round" />}
      {children}
    </g>
  );
}

function Pine({ x = 0, h = 160, fill = '#1F5E3A', snow = false, s = 1 }) {
  const w = h * 0.42;
  return (
    <g transform={`translate(${x} 0) scale(${s})`}>
      <rect x={-5} y={-h * 0.14} width="10" height={h * 0.14} fill={WOOD} />
      {[0, 1, 2].map((i) => {
        const top = -h + i * h * 0.24;
        const base = -h * 0.14 - (2 - i) * h * 0.2;
        const half = w * (0.55 + i * 0.22);
        return (
          <g key={i}>
            <path d={`M${-half} ${base} L0 ${top} L${half} ${base} Z`} fill={fill} />
            {snow && <path d={`M${-half * 0.62} ${top + (base - top) * 0.62} L0 ${top} L${half * 0.62} ${top + (base - top) * 0.62} Q${half * 0.3} ${top + (base - top) * 0.52} 0 ${top + (base - top) * 0.66} Q${-half * 0.3} ${top + (base - top) * 0.52} ${-half * 0.62} ${top + (base - top) * 0.62} Z`} fill={SNOW} />}
          </g>
        );
      })}
    </g>
  );
}

function RoundTree({ x = 0, h = 150, crown = '#3E8E41', trunk = WOOD, dots = null, s = 1 }) {
  return (
    <g transform={`translate(${x} 0) scale(${s})`}>
      <path d={`M-6 0 L-4 ${-h * 0.45} L4 ${-h * 0.45} L6 0 Z`} fill={trunk} />
      <circle cx="0" cy={-h * 0.62} r={h * 0.3} fill={crown} />
      <circle cx={-h * 0.2} cy={-h * 0.5} r={h * 0.2} fill={crown} />
      <circle cx={h * 0.2} cy={-h * 0.52} r={h * 0.21} fill={crown} />
      {dots && [[-0.15, -0.66], [0.12, -0.74], [0.2, -0.52], [-0.24, -0.5], [0.02, -0.56]].map(([dx, dy], i) => (
        <circle key={i} cx={dx * h} cy={dy * h} r={h * 0.035} fill={dots} />
      ))}
    </g>
  );
}

function Gift({ x = 0, w = 60, h = 50, box = '#C62828', ribbon = '#F2C14E', y = 0 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} rx="3" fill={box} />
      <rect x={-w / 2} y={-h} width={w} height={h * 0.22} rx="3" fill="#000" opacity="0.12" />
      <rect x={-5} y={-h} width="10" height={h} fill={ribbon} />
      <path d={`M0 ${-h} C-18 ${-h - 18} -22 ${-h - 2} 0 ${-h} C22 ${-h - 2} 18 ${-h - 18} 0 ${-h} Z`} fill={ribbon} />
    </g>
  );
}

function ATent({ x = 0, w = 180, h = 120, fill = '#E06B35', side = '#B8512A', glow = false, c }) {
  return (
    <g transform={`translate(${x} 0)`}>
      {glow && <ellipse cx="0" cy="-6" rx={w * 0.75} ry={h * 0.32} fill={`url(#${c.id}-glow)`} className="fx-glow" />}
      <path d={`M${-w / 2} 0 L0 ${-h} L${w / 2} 0 Z`} fill={fill} />
      <path d={`M0 ${-h} L${w / 2} 0 L${w * 0.18} 0 Z`} fill={side} />
      <path d={`M${-w * 0.17} 0 L0 ${-h * 0.58} L${w * 0.17} 0 Z`} fill={glow ? '#FFD27A' : '#3A2418'} />
      {glow && <path d={`M${-w * 0.1} 0 L0 ${-h * 0.4} L${w * 0.1} 0 Z`} fill="#FFF0C2" />}
      <path d={`M0 ${-h} L0 ${-h - 10}`} stroke={WOOD} strokeWidth="4" />
      <path d={`M${-w / 2} 0 L${-w * 0.62} 4 M${w / 2} 0 L${w * 0.62} 4`} stroke="#D9C7A0" strokeWidth="1.5" />
    </g>
  );
}

function DomeTent({ x = 0, w = 150, h = 80, fill = '#D9482B', fly = '#F2A33A', snow = false }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d={`M${-w / 2} 0 Q${-w * 0.44} ${-h * 1.05} 0 ${-h} Q${w * 0.44} ${-h * 1.05} ${w / 2} 0 Z`} fill={fill} />
      <path d={`M${-w * 0.3} 0 Q${-w * 0.22} ${-h * 0.95} 0 ${-h} M${w * 0.3} 0 Q${w * 0.22} ${-h * 0.95} 0 ${-h}`} stroke="#000" strokeOpacity="0.18" strokeWidth="2.5" fill="none" />
      <path d={`M${-w * 0.16} 0 Q0 ${-h * 0.75} ${w * 0.16} 0 Z`} fill={fly} />
      {snow && <path d={`M${-w * 0.3} ${-h * 0.82} Q0 ${-h * 1.12} ${w * 0.3} ${-h * 0.82} Q0 ${-h * 0.94} ${-w * 0.3} ${-h * 0.82} Z`} fill={SNOW} />}
    </g>
  );
}

function Pack({ x = 0, body = '#2E5E8C', trim = '#F2C14E', s = 1, children }) {
  return (
    <g transform={`translate(${x} 0) scale(${s})`}>
      <rect x="-28" y="-92" width="56" height="88" rx="16" fill={body} />
      <rect x="-20" y="-50" width="40" height="30" rx="8" fill="#000" opacity="0.14" />
      <rect x="-30" y="-12" width="60" height="12" rx="6" fill={trim} />
      <path d="M-18 -92 Q0 -108 18 -92" stroke={body} strokeWidth="6" fill="none" />
      {children}
    </g>
  );
}

function Bowl({ x = 0, w = 70, fill = '#B5562D', rim = '#E0A060', children }) {
  return (
    <g transform={`translate(${x} 0)`}>
      {children}
      <path d={`M${-w / 2} -16 Q0 14 ${w / 2} -16 Z`} fill={fill} />
      <ellipse cx="0" cy="-16" rx={w / 2} ry="5" fill={rim} />
    </g>
  );
}

function Lantern({ x = 0, y = 0, s = 1, body = '#C62828', c }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="-20" rx="26" ry="26" fill={`url(#${c.id}-glow)`} className="fx-glow" />
      <rect x="-3" y="-46" width="6" height="8" fill={BRASS} />
      <path d="M-14 -38 Q-20 -20 -14 -4 L14 -4 Q20 -20 14 -38 Z" fill={body} />
      <path d="M-6 -36 Q-9 -20 -6 -6 M6 -36 Q9 -20 6 -6" stroke="#FFE7A3" strokeOpacity="0.7" strokeWidth="2" fill="none" />
      <path d="M-8 -4 L-10 8 M0 -4 L0 10 M8 -4 L10 8" stroke={BRASS_LIGHT} strokeWidth="1.6" />
    </g>
  );
}

function Animal4({ body, d, children }) {
  return (
    <g>
      <path d={d} fill={body} />
      {children}
    </g>
  );
}

// ── The props ───────────────────────────────────────────────────────────────
export const PROPS = {
  // Winter & Christmas
  glowing_tent: { w: 210, h: 140, draw: (c) => <ATent w={190} h={128} fill="#E36A2E" side="#B9512A" glow c={c} /> },
  alpine_tent: { w: 170, h: 100, draw: () => <DomeTent w={160} h={86} fill="#D9482B" fly="#F2A33A" snow /> },
  two_tents: { w: 300, h: 120, draw: (c) => (<g><ATent x={-70} w={150} h={108} fill="#F2B233" side="#C98E1F" glow c={c} /><DomeTent x={80} w={130} h={72} fill="#2F6DA3" fly="#F06A3B" /></g>) },
  high_camp_tents: { w: 330, h: 110, draw: () => (<g><DomeTent x={-110} w={110} h={60} fill="#D9482B" snow /><DomeTent x={0} w={120} h={68} fill="#F2A33A" fly="#D9482B" snow /><DomeTent x={112} w={100} h={56} fill="#2F6DA3" snow /><path d="M150 0 L150 -96" stroke={WOOD} strokeWidth="3" /><path d="M150 -96 L180 -86 L150 -76 Z" fill="#E94F37" /></g>) },
  lake_tent: { w: 230, h: 120, draw: (c) => (<g><ATent x={-30} w={160} h={112} fill="#E8833A" side="#B9612A" glow c={c} /><ellipse cx="70" cy="-4" rx="60" ry="9" fill="#9CC9E6" opacity="0.85" /><path d="M30 -4 L110 -4" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.5" /></g>) },
  christmas_tree: {
    w: 180, h: 270,
    draw: () => (
      <g>
        <rect x="-12" y="-34" width="24" height="34" fill={WOOD} />
        <path d="M-86 -34 L0 -128 L86 -34 Z" fill="#1D6B3A" />
        <path d="M-70 -100 L0 -192 L70 -100 Z" fill="#228046" />
        <path d="M-52 -160 L0 -246 L52 -160 Z" fill="#279153" />
        <path d="M-86 -34 Q-43 -26 0 -36 Q43 -26 86 -34 L78 -44 Q40 -36 0 -46 Q-40 -36 -78 -44 Z" fill={SNOW} opacity="0.9" />
        <path d="M-70 -100 Q-35 -92 0 -102 Q35 -92 70 -100 L62 -110 Q30 -102 0 -112 Q-30 -102 -62 -110 Z" fill={SNOW} opacity="0.9" />
        <path d="M-52 -160 Q-26 -152 0 -162 Q26 -152 52 -160 L45 -170 Q22 -162 0 -172 Q-22 -162 -45 -170 Z" fill={SNOW} opacity="0.9" />
        <path d="M-60 -66 Q0 -40 62 -76 M-48 -130 Q0 -110 48 -138 M-34 -190 Q0 -176 30 -198" stroke="#F2C14E" strokeWidth="3" fill="none" />
        {[[-40, -58, '#E53935'], [20, -52, '#1E88E5'], [52, -66, '#F2C14E'], [-24, -122, '#F2C14E'], [30, -128, '#E53935'], [-6, -150, '#8E24AA'], [-18, -196, '#1E88E5'], [16, -206, '#E53935'], [-58, -88, '#F2C14E'], [44, -100, '#1E88E5']].map(([x, y, f], i) => (
          <circle key={i} cx={x} cy={y} r="6.5" fill={f} className={i % 3 === 0 ? 'fx-twinkle' : undefined} />
        ))}
        <path d={starPath(0, -254, 17)} fill="#FFD54F" className="fx-twinkle" />
      </g>
    )
  },
  christmas_tree_gold: {
    w: 170, h: 260,
    draw: () => (
      <g>
        <rect x="-11" y="-32" width="22" height="32" fill="#5B3A1E" />
        <path d="M-80 -32 L0 -124 L80 -32 Z" fill="#14462C" />
        <path d="M-64 -96 L0 -184 L64 -96 Z" fill="#185235" />
        <path d="M-48 -152 L0 -236 L48 -152 Z" fill="#1C5E3D" />
        <path d="M-56 -60 Q0 -36 58 -72 M-44 -124 Q0 -104 44 -132 M-30 -184 Q0 -170 28 -190" stroke={BRASS_LIGHT} strokeWidth="2.5" fill="none" />
        {[[-38, -54], [24, -50], [50, -64], [-22, -118], [28, -124], [-4, -146], [-16, -190], [14, -198], [-54, -84], [40, -96]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="6" fill={i % 2 ? '#F3E3B5' : BRASS_LIGHT} className={i % 3 === 0 ? 'fx-twinkle' : undefined} />
        ))}
        <path d={starPath(0, -244, 16)} fill={BRASS_LIGHT} className="fx-twinkle" />
      </g>
    )
  },
  snow_pines: { w: 230, h: 210, draw: () => (<g><Pine x={-70} h={150} snow fill="#1B5233" /><Pine x={10} h={205} snow fill="#1F5E3A" /><Pine x={82} h={130} snow fill="#174A2E" /></g>) },
  gift_stack: {
    w: 160, h: 120,
    draw: () => (
      <g>
        <Gift x={-38} w={68} h={58} box="#C62828" ribbon="#F2C14E" />
        <Gift x={36} w={58} h={46} box="#1B7A43" ribbon="#E53935" />
        <Gift x={-6} y={-58} w={52} h={40} box="#1E5BA8" ribbon="#F5F5F5" />
      </g>
    )
  },
  ribbon_gift: { w: 120, h: 110, draw: () => <Gift w={84} h={80} box="#7A1E2B" ribbon={BRASS_LIGHT} /> },
  snowman: {
    w: 120, h: 165,
    draw: () => (
      <g>
        <circle cx="0" cy="-40" r="40" fill={SNOW} />
        <circle cx="0" cy="-104" r="29" fill={SNOW} />
        <circle cx="0" cy="-144" r="20" fill={SNOW} />
        <path d="M-40 -40 A40 40 0 0 0 30 -12 A44 44 0 0 1 -40 -40 Z" fill="#D5E2EE" />
        <rect x="-18" y="-182" width="36" height="22" rx="2" fill={INK} />
        <rect x="-26" y="-162" width="52" height="6" rx="2" fill={INK} />
        <path d="M-24 -124 Q0 -114 24 -124 L22 -116 Q0 -106 -22 -116 Z" fill="#C62828" />
        <path d="M14 -120 L22 -92 L10 -94 Z" fill="#C62828" />
        <circle cx="-7" cy="-148" r="2.6" fill={INK} />
        <circle cx="7" cy="-148" r="2.6" fill={INK} />
        <path d="M0 -142 L20 -138 L0 -137 Z" fill="#EF7D2B" />
        {[-104, -88, -58].map((y) => <circle key={y} cx="0" cy={y} r="3.2" fill={INK} />)}
        <path d="M-28 -104 L-62 -126 M-48 -116 L-54 -132 M28 -104 L60 -122" stroke={WOOD} strokeWidth="4" strokeLinecap="round" />
      </g>
    )
  },
  wood_sign: {
    w: 200, h: 160,
    draw: (c) => {
      const words = String(c.sign || '').trim();
      const parts = words.length > 18 ? splitSign(words) : [words];
      const longest = Math.max(1, ...parts.map((x) => x.length));
      const size = Math.min(parts.length > 1 ? 15 : 17, Math.floor(184 / (longest * 0.56)));
      return (
        <g>
          <rect x="-70" y="-150" width="10" height="150" fill={WOOD} />
          <rect x="60" y="-150" width="10" height="150" fill={WOOD} />
          <path d="M-96 -146 L96 -146 L104 -118 L96 -84 L-96 -84 L-104 -118 Z" fill={WOOD_LIGHT} />
          <path d="M-96 -146 L96 -146 L104 -118 L96 -84 L-96 -84 L-104 -118 Z" fill="none" stroke="#4E3016" strokeWidth="3" />
          {c.snowy && <path d="M-98 -146 Q-60 -158 -20 -148 Q20 -160 60 -148 Q84 -156 98 -146 Z" fill={SNOW} />}
          {parts.length > 0 && parts[0] && (
            <text x="0" y={parts.length > 1 ? -121 : -110} textAnchor="middle" fontSize={size} fontWeight="800" fill="#FFF4D6" style={{ fontFamily: 'Fraunces, Georgia, serif' }}>
              {parts.map((p, i) => <tspan key={i} x="0" dy={i === 0 ? 0 : size + 4}>{p}</tspan>)}
            </text>
          )}
        </g>
      );
    }
  },
  log_cabin: {
    w: 230, h: 175,
    draw: (c) => (
      <g>
        <rect x="-96" y="-96" width="192" height="96" fill="#7B4A26" />
        {[-84, -66, -48, -30, -12].map((y) => <rect key={y} x="-96" y={y} width="192" height="7" fill="#5E3719" />)}
        <path d="M-112 -92 L0 -168 L112 -92 Z" fill="#4A2A14" />
        <path d="M-116 -90 L0 -172 L116 -90 L104 -84 L0 -156 L-104 -84 Z" fill={SNOW} />
        <rect x="52" y="-164" width="20" height="40" fill="#5E3719" />
        <path className="fx-steam" d="M62 -170 Q52 -188 64 -204 Q74 -220 64 -236" stroke="#E6ECF2" strokeOpacity="0.55" strokeWidth="6" fill="none" strokeLinecap="round" />
        <rect x="-70" y="-74" width="48" height="40" fill="#FFCF6B" className="fx-glow" />
        <path d="M-46 -74 L-46 -34 M-70 -54 L-22 -54" stroke="#5E3719" strokeWidth="4" />
        <rect x="18" y="-70" width="44" height="70" fill="#4A2A14" />
        <circle cx="40" cy="-46" r="13" fill="none" stroke="#2F7A3B" strokeWidth="6" />
        <circle cx="40" cy="-33" r="3.5" fill="#C62828" />
        <ellipse cx="-46" cy="0" rx="60" ry="8" fill={`url(#${c.id}-glow)`} opacity="0.6" />
      </g>
    )
  },
  homestay_window: {
    w: 170, h: 160,
    draw: (c) => (
      <g>
        <rect x="-76" y="-150" width="152" height="150" fill="#6E4A33" />
        <rect x="-56" y="-130" width="112" height="96" fill="#FFD27A" className="fx-glow" />
        <path d="M0 -130 L0 -34 M-56 -82 L56 -82" stroke="#5A3A26" strokeWidth="5" />
        <path d="M-56 -130 Q-34 -96 -48 -34 L-56 -34 Z M56 -130 Q34 -96 48 -34 L56 -34 Z" fill="#B23A3A" />
        <rect x="-62" y="-34" width="124" height="10" fill="#4E3221" />
        <rect x="-8" y="-58" width="10" height="24" fill="#FFF8E7" />
        <Flame x={-3} y={-58} s={0.8} c={c} />
        <path d="M30 -34 Q34 -56 44 -60 Q40 -46 50 -48 Q44 -40 46 -34 Z" fill={LEAF} />
      </g>
    )
  },
  wreath_door: {
    w: 130, h: 190,
    draw: () => (
      <g>
        <rect x="-56" y="-186" width="112" height="186" fill="#8C2F2F" />
        <rect x="-44" y="-172" width="88" height="172" fill="#A43A3A" />
        <path d="M-32 -154 L32 -154 L32 -100 L-32 -100 Z M-32 -86 L32 -86 L32 -20 L-32 -20 Z" fill="none" stroke="#7E2626" strokeWidth="4" />
        <circle cx="0" cy="-128" r="22" fill="none" stroke="#1F6B3A" strokeWidth="11" />
        {[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} cx={22 * Math.cos((a * Math.PI) / 180)} cy={-128 + 22 * Math.sin((a * Math.PI) / 180)} r="3" fill="#E53935" />)}
        <path d="M-8 -108 L0 -102 L8 -108 L4 -94 L0 -100 L-4 -94 Z" fill="#E53935" />
        <circle cx="30" cy="-74" r="4" fill={BRASS_LIGHT} />
      </g>
    )
  },
  candle_cluster: {
    w: 120, h: 100,
    draw: (c) => (
      <g>
        {[[-30, 60, '#F6EAD7'], [0, 84, '#B23A3A'], [30, 48, '#F6EAD7']].map(([x, h, f]) => (
          <g key={x}><rect x={x - 10} y={-h} width="20" height={h} rx="3" fill={f} /><Flame x={x} y={-h} c={c} /></g>
        ))}
        <path d="M-56 0 Q-40 -16 -22 -4 Q-6 -18 10 -4 Q26 -18 44 -4 Q52 -10 58 0 Z" fill="#1F6B3A" />
        <circle cx="-12" cy="-6" r="4" fill="#E53935" /><circle cx="22" cy="-7" r="4" fill="#E53935" />
      </g>
    )
  },
  gold_lantern: { w: 80, h: 120, draw: (c) => (<g><path d="M0 -120 L0 -104" stroke={BRASS} strokeWidth="3" /><path d="M-22 -104 L22 -104 L28 -92 L-28 -92 Z" fill={BRASS} /><rect x="-24" y="-92" width="48" height="66" fill="#FFD27A" className="fx-glow" /><path d="M-24 -92 L-24 -26 M24 -92 L24 -26 M0 -92 L0 -26" stroke={BRASS} strokeWidth="4" /><Flame x={0} y={-44} s={1.1} c={c} /><path d="M-30 -26 L30 -26 L24 -12 L-24 -12 Z" fill={BRASS} /><rect x="-12" y="-12" width="24" height="12" fill={BRASS} /></g>) },
  lantern_post: { w: 80, h: 210, draw: (c) => (<g><rect x="-6" y="-170" width="12" height="170" fill="#2B3440" /><rect x="-16" y="-14" width="32" height="14" fill="#2B3440" /><path d="M-22 -200 L22 -200 L16 -170 L-16 -170 Z" fill="#2B3440" /><rect x="-16" y="-198" width="32" height="26" fill="#FFD98A" className="fx-glow" /><ellipse cx="0" cy="-186" rx="44" ry="40" fill={`url(#${c.id}-glow)`} className="fx-glow" /><path d="M-24 -204 Q0 -214 24 -204 L20 -200 L-20 -200 Z" fill={SNOW} /></g>) },
  champagne_lights: {
    w: 220, h: 170,
    draw: () => (
      <g>
        <path d="M-100 0 L-100 -160 M100 0 L100 -160" stroke="#3A2A20" strokeWidth="6" />
        {[0, 1, 2].map((row) => (
          <g key={row}>
            <path d={`M-100 ${-160 + row * 34} Q0 ${-110 + row * 34} 100 ${-160 + row * 34}`} stroke="#3A2A20" strokeWidth="1.5" fill="none" />
            {[-80, -50, -20, 10, 40, 70].map((x, i) => (
              <circle key={x} cx={x} cy={-160 + row * 34 + 50 * (1 - (x / 100) ** 2) * 0.5 + 2} r="5" fill={i % 2 ? '#FFF1C4' : '#F2D38A'} className={(i + row) % 2 ? 'fx-twinkle' : undefined} />
            ))}
          </g>
        ))}
      </g>
    )
  },
  campfire: {
    w: 130, h: 100,
    draw: (c) => (
      <g>
        <ellipse cx="0" cy="-10" rx="80" ry="40" fill={`url(#${c.id}-glow)`} className="fx-glow" />
        {[-44, -26, 26, 44].map((x) => <ellipse key={x} cx={x} cy="-5" rx="13" ry="8" fill="#6F6A66" />)}
        <path d="M-40 -6 L36 -24 M-36 -24 L40 -6" stroke={WOOD} strokeWidth="11" strokeLinecap="round" />
        <path className="fx-flicker" d="M0 -92 C20 -66 28 -46 18 -26 C12 -14 -12 -14 -18 -26 C-28 -46 -16 -64 0 -92 Z" fill="#FF8A2B" />
        <path className="fx-flicker" d="M2 -66 C12 -50 16 -38 10 -26 C6 -18 -6 -18 -10 -26 C-14 -38 -8 -50 2 -66 Z" fill="#FFD25A" />
      </g>
    )
  },
  countdown_clock: {
    w: 130, h: 190,
    draw: (c) => (
      <g>
        <rect x="-7" y="-120" width="14" height="120" fill="#2B3440" />
        <circle cx="0" cy="-140" r="46" fill="#2B3440" />
        <circle cx="0" cy="-140" r="39" fill="#FFF6DA" className="fx-glow" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * Math.PI) / 6;
          return <path key={i} d={`M${Math.sin(a) * 33} ${-140 - Math.cos(a) * 33} L${Math.sin(a) * 37} ${-140 - Math.cos(a) * 37}`} stroke={INK} strokeWidth={i % 3 === 0 ? 3.5 : 1.6} />;
        })}
        <path d="M0 -140 L-3 -166" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M0 -140 L-1 -172" stroke={c.pal.cta} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="0" cy="-140" r="3.5" fill={INK} />
      </g>
    )
  },
  summit_flag: { w: 100, h: 180, draw: (c) => (<g><path d="M-44 0 L-20 -40 L4 -30 L30 -52 L48 0 Z" fill="#5F6670" /><rect x="-2" y="-176" width="5" height="140" fill="#3A3F46" /><path className="fx-flutter" d="M3 -176 Q30 -170 52 -176 Q38 -160 52 -144 Q28 -150 3 -144 Z" fill={c.pal.cta} /></g>) },
  ice_axe_flag: { w: 110, h: 160, draw: (c) => (<g><path d="M-50 0 Q0 -28 50 0 Z" fill={SNOW} /><path d="M0 -10 L0 -126" stroke="#3A3F46" strokeWidth="6" strokeLinecap="round" /><path d="M-26 -122 Q0 -136 22 -126 L26 -118 Q0 -126 -26 -114 Z" fill="#8E9AA6" /><path d="M8 -118 L8 -152" stroke="#3A3F46" strokeWidth="3" /><path className="fx-sway" d="M8 -152 L44 -142 L8 -132 Z" fill={c.pal.cta} /></g>) },
  cairn: { w: 90, h: 100, draw: () => (<g>{[[0, -10, 40, 12], [-4, -32, 32, 11], [3, -52, 25, 10], [-1, -70, 18, 9], [1, -84, 11, 7]].map(([x, y, rx, ry], i) => <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill={i % 2 ? '#8A8F96' : '#6F757D'} />)}</g>) },
  mule_cairn: {
    w: 200, h: 120,
    draw: () => (
      <g>
        <Animal4 body="#6A4A36" d="M-90 -40 Q-92 -70 -64 -74 L-10 -74 Q8 -96 22 -110 L30 -104 Q26 -86 20 -72 Q20 -46 4 -42 L4 0 L-6 0 L-8 -36 L-56 -36 L-58 0 L-68 0 L-70 -38 Q-82 -40 -90 -40 Z" />
        <path d="M22 -110 L18 -124 M28 -106 L32 -120" stroke="#6A4A36" strokeWidth="4" />
        <rect x="-70" y="-90" width="50" height="22" rx="5" fill="#C9772E" />
        {[[70, -10, 30, 10], [68, -28, 24, 9], [71, -44, 17, 8], [69, -57, 11, 6]].map(([x, y, rx, ry], i) => <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill={i % 2 ? '#8A8F96' : '#6F757D'} />)}
      </g>
    )
  },
  prayer_flag_pole: {
    w: 220, h: 200,
    draw: () => {
      const cols = ['#2E6DB4', '#F5F5F5', '#D23B3B', '#2E9E57', '#F2C230'];
      return (
        <g>
          <rect x="-96" y="-196" width="6" height="196" fill="#5A3E2B" />
          <path d="M-93 -190 Q10 -120 104 -40" stroke="#8B7B6B" strokeWidth="1.5" fill="none" />
          {Array.from({ length: 9 }).map((_, i) => {
            const t = (i + 0.5) / 9;
            const x = -93 + 197 * t;
            const y = -190 + 150 * t - Math.sin(t * Math.PI) * 26;
            return <g key={i} transform={`rotate(${18 - t * 10} ${x} ${y})`}><rect className="fx-flutter" x={x - 9} y={y} width="18" height="22" fill={cols[i % 5]} /></g>;
          })}
        </g>
      );
    }
  },
  flag_pole: {
    w: 130, h: 230,
    draw: () => (
      <g>
        <rect x="-40" y="-14" width="34" height="14" fill="#C9C1B4" />
        <rect x="-27" y="-226" width="6" height="212" fill="#9AA0A6" />
        <circle cx="-24" cy="-228" r="5" fill={BRASS_LIGHT} />
        <g className="fx-flutter">
          <path d="M-21 -222 Q14 -214 52 -222 L52 -202 Q14 -194 -21 -202 Z" fill="#FF9933" />
          <path d="M-21 -202 Q14 -194 52 -202 L52 -182 Q14 -174 -21 -182 Z" fill="#FFFFFF" />
          <path d="M-21 -182 Q14 -174 52 -182 L52 -162 Q14 -154 -21 -162 Z" fill="#138808" />
          <circle cx="15" cy="-191" r="7" fill="none" stroke="#06038D" strokeWidth="1.6" />
          <circle cx="15" cy="-191" r="1.6" fill="#06038D" />
        </g>
      </g>
    )
  },
  saffron_flags: { w: 170, h: 190, draw: () => (<g>{[[-50, 180], [10, 150], [60, 120]].map(([x, h]) => (<g key={x}><rect x={x - 2} y={-h} width="4" height={h} fill="#6B4423" /><path className="fx-flutter" d={`M${x + 2} ${-h} L${x + 52} ${-h + 18} L${x + 2} ${-h + 36} Z`} fill="#F07F12" /></g>))}</g>) },
  // People
  trekker_pair: { w: 150, h: 160, draw: (c) => (<g><Hiker x={-30} s={1.08} jacket={c.pal.cta} pack="#2E4A62" c={c} /><Hiker x={34} s={0.94} jacket="#2E7D6B" pack="#E0A030" hair c={c} /></g>) },
  group_trekkers: { w: 280, h: 150, draw: (c) => (<g>{[[-105, 1, c.pal.cta, '#2E4A62', false], [-36, 0.92, '#2E7D6B', '#E0A030', true], [32, 1.04, '#F2A33A', '#5B3A8C', false], [100, 0.9, '#3D6FB0', '#C0392B', true]].map(([x, s, j, p, hair]) => <Hiker key={x} x={x} s={s} jacket={j} pack={p} hair={hair} c={c} />)}</g>) },
  marching_trekkers: { w: 280, h: 160, draw: (c) => (<g>{[[-100, '#FF9933'], [-30, '#2E7D6B'], [40, '#3D6FB0'], [108, '#FF9933']].map(([x, j], i) => (<Hiker key={x} x={x} s={0.98 - i * 0.03} jacket={j} pack="#2E4A62" stick={false} hair={i % 2 === 1} c={c}><path d="M14 -76 L22 -128" stroke="#5A3E2B" strokeWidth="2.5" /><g className="fx-sway"><rect x="22" y="-128" width="22" height="5" fill="#FF9933" /><rect x="22" y="-123" width="22" height="5" fill="#FFFFFF" /><rect x="22" y="-118" width="22" height="5" fill="#138808" /></g></Hiker>))}</g>) },
  night_trekkers: { w: 250, h: 150, draw: (c) => (<g><Hiker x={-70} jacket="#3D4F7A" pack="#B33A3A" lamp c={c} /><Hiker x={10} s={0.94} jacket="#2E6B5E" pack="#E0A030" lamp hair c={c} /><Hiker x={86} s={0.9} jacket="#5B3A8C" pack="#2E4A62" lamp c={c} /></g>) },
  headlamp_trekkers: { w: 200, h: 150, draw: (c) => (<g><Hiker x={-44} jacket={c.pal.cta} pack="#2E4A62" lamp c={c} /><Hiker x={44} s={0.92} jacket="#2E7D6B" pack="#E0A030" lamp hair c={c} /></g>) },
  women_trekkers: { w: 240, h: 160, draw: (c) => (<g><Hiker x={-74} jacket="#B83280" pack="#2E4A62" hair c={c} /><Hiker x={4} s={1.06} jacket={c.pal.cta} pack="#5B3A8C" hair stick={false} c={c}><path d="M12 -86 L30 -132" stroke={SKIN} strokeWidth="6" strokeLinecap="round" /></Hiker><Hiker x={82} s={0.94} jacket="#2E7D6B" pack="#E0A030" hair c={c} /></g>) },
  sibling_trekkers: { w: 170, h: 150, draw: (c) => (<g><Hiker x={-36} jacket="#3D6FB0" pack="#E0A030" stick={false} c={c} /><Hiker x={38} s={0.88} jacket="#D6457A" pack="#2E4A62" hair stick={false} c={c} /><path d="M-22 -60 Q0 -48 24 -54" stroke={SKIN} strokeWidth="6" fill="none" strokeLinecap="round" /><circle cx="0" cy="-53" r="5" fill="#F2B233" /></g>) },
  dancing_trekkers: {
    w: 240, h: 160,
    draw: (c) => (
      <g>
        {[[-80, '#D6457A', 1], [0, '#F2A33A', -1], [80, '#2E9E8F', 1]].map(([x, j, f]) => (
          <g key={x} transform={`translate(${x} 0) scale(${f} 1)`}>
            <path d="M-8 -50 L-22 0 M8 -50 L16 -6" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            <path d="M-26 -46 Q0 -60 26 -46 L14 -92 Q0 -98 -14 -92 Z" fill={j} />
            <path d="M-26 -46 Q0 -30 26 -46" stroke={c.pal.highlight} strokeWidth="3" fill="none" />
            <circle cx="0" cy="-104" r="11" fill={SKIN} />
            <path d="M-10 -108 Q0 -122 12 -108 Q8 -112 0 -112 Q-6 -110 -10 -108 Z" fill={INK} />
            <path d="M-12 -86 L-40 -116 M12 -86 L36 -68" stroke={SKIN} strokeWidth="5" strokeLinecap="round" />
            <path d="M-44 -124 L-34 -104 M32 -76 L44 -58" stroke="#C0392B" strokeWidth="4" strokeLinecap="round" />
          </g>
        ))}
      </g>
    )
  },
  umbrella_trekker: { w: 130, h: 170, draw: (c) => (<Hiker jacket="#2E7D6B" pack="#E0A030" stick={false} c={c}><path d="M12 -70 L24 -150" stroke={INK} strokeWidth="3" /><path className="fx-sway" d="M-36 -146 Q24 -196 84 -146 Q69 -152 54 -146 Q39 -154 24 -146 Q9 -154 -6 -146 Q-21 -152 -36 -146 Z" fill={c.pal.cta} /></Hiker>) },
  // Kit & travel
  backpack: { w: 80, h: 110, draw: (c) => <Pack body={c.pal.cta} trim="#F2C14E"><rect x="-26" y="-112" width="52" height="14" rx="7" fill="#3D6B4F" /></Pack> },
  camera: { w: 100, h: 80, draw: () => (<g><rect x="-44" y="-62" width="88" height="56" rx="8" fill="#2B2F36" /><rect x="-30" y="-74" width="26" height="14" rx="3" fill="#2B2F36" /><circle cx="6" cy="-34" r="20" fill="#5A6472" /><circle cx="6" cy="-34" r="12" fill="#9CC9E6" /><circle cx="34" cy="-52" r="4" fill="#F2C14E" /></g>) },
  binoculars: { w: 100, h: 70, draw: () => (<g><rect x="-40" y="-60" width="30" height="52" rx="10" fill="#2B2F36" /><rect x="10" y="-60" width="30" height="52" rx="10" fill="#2B2F36" /><rect x="-12" y="-50" width="24" height="16" fill="#3E444C" /><circle cx="-25" cy="-14" r="10" fill="#9CC9E6" /><circle cx="25" cy="-14" r="10" fill="#9CC9E6" /></g>) },
  thermos: { w: 70, h: 130, draw: () => (<g><rect x="-17" y="-96" width="34" height="96" rx="8" fill="#B83A3A" /><rect x="-19" y="-108" width="38" height="16" rx="4" fill="#3A3F46" /><rect x="-17" y="-58" width="34" height="8" fill="#F2C14E" /><path className="fx-steam" d="M-4 -114 Q-12 -126 -2 -136 Q8 -146 -2 -158 M8 -114 Q2 -124 10 -134" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="3.5" fill="none" strokeLinecap="round" /></g>) },
  globe: { w: 120, h: 150, draw: () => (<g><path d="M-30 0 L30 0 L18 -16 L-18 -16 Z" fill={BRASS} /><rect x="-3" y="-34" width="6" height="20" fill={BRASS} /><path d="M-52 -92 A56 56 0 0 0 40 -40" stroke={BRASS} strokeWidth="5" fill="none" /><circle cx="-6" cy="-88" r="46" fill="#3D86C6" /><path d="M-36 -112 Q-20 -124 -8 -110 Q-14 -96 -30 -98 Z M0 -86 Q16 -92 22 -74 Q12 -58 2 -66 Z M-40 -76 Q-28 -70 -30 -56 Q-40 -60 -40 -76 Z" fill="#5DB36A" /><path d="M-52 -88 L40 -88 M-6 -134 Q-30 -88 -6 -42 M-6 -134 Q18 -88 -6 -42" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.5" fill="none" /></g>) },
  map_pin: { w: 80, h: 120, draw: (c) => (<g><ellipse cx="0" cy="-4" rx="20" ry="5" fill="#000" opacity="0.2" /><path d="M0 -6 C-28 -46 -36 -62 -36 -78 A36 36 0 0 1 36 -78 C36 -62 28 -46 0 -6 Z" fill={c.pal.cta} /><circle cx="0" cy="-80" r="13" fill="#FFFFFF" /></g>) },
  passport_compass: { w: 140, h: 90, draw: () => (<g><rect x="-62" y="-80" width="54" height="76" rx="5" fill="#1E3A6E" /><circle cx="-35" cy="-50" r="12" fill="none" stroke={BRASS_LIGHT} strokeWidth="2" /><rect x="-50" y="-26" width="30" height="4" fill={BRASS_LIGHT} /><circle cx="34" cy="-36" r="32" fill={BRASS} /><circle cx="34" cy="-36" r="26" fill="#FFF6DA" /><path d="M34 -60 L40 -36 L34 -12 L28 -36 Z" fill="#C62828" /><path d="M34 -36 L40 -36 L34 -12 L28 -36 Z" fill="#3A3F46" /></g>) },
  suitcase_pack: { w: 120, h: 130, draw: (c) => (<g><rect x="-44" y="-104" width="88" height="96" rx="10" fill={c.pal.cta} /><path d="M-16 -104 L-16 -120 L16 -120 L16 -104" stroke="#3A3F46" strokeWidth="6" fill="none" /><path d="M-44 -60 L44 -60" stroke="#000" strokeOpacity="0.2" strokeWidth="3" /><circle cx="-20" cy="-80" r="10" fill="#F2C14E" /><rect x="8" y="-90" width="24" height="16" rx="3" fill="#FFFFFF" opacity="0.85" /><circle cx="-30" cy="-4" r="6" fill="#3A3F46" /><circle cx="30" cy="-4" r="6" fill="#3A3F46" /></g>) },
  sun_hat_pack: { w: 140, h: 110, draw: () => (<g><Pack x={28} body="#2E7D6B" trim="#F2C14E" s={0.86} /><ellipse cx="-34" cy="-10" rx="40" ry="9" fill="#E0B96A" /><path d="M-56 -12 Q-54 -42 -34 -44 Q-14 -42 -12 -12 Z" fill="#E8C77E" /><rect x="-56" y="-22" width="44" height="6" fill="#C0392B" /></g>) },
  rain_poncho_pack: { w: 110, h: 120, draw: () => (<g><Pack body="#2F6DA3" trim="#F2C14E" /><path d="M-32 -98 Q0 -116 32 -98 L36 -30 Q0 -20 -36 -30 Z" fill="#F2B233" opacity="0.88" /><path d="M-20 -60 L-24 -48 M0 -66 L-3 -52 M18 -60 L15 -48" stroke="#2F6DA3" strokeWidth="2" /></g>) },
  recycle_pack: { w: 110, h: 120, draw: () => (<g><Pack body="#2E7D4F" trim="#A3D977" /><g transform="translate(0 -56)"><path d="M0 -14 L12 6 L-12 6 Z" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinejoin="round" /><path d="M0 -14 L-5 -8 M12 6 L5 8 M-12 6 L-8 0" stroke="#FFFFFF" strokeWidth="3" /></g></g>) },
  clean_trail_sign: { w: 150, h: 160, draw: () => (<g><rect x="-5" y="-150" width="10" height="150" fill={WOOD} /><rect x="-66" y="-150" width="132" height="58" rx="6" fill="#2E7D4F" /><text x="0" y="-126" textAnchor="middle" fontSize="15" fontWeight="800" fill="#FFFFFF" style={{ fontFamily: 'Manrope, system-ui, sans-serif' }}>Leave no trace</text><text x="0" y="-106" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#D8F0C8" style={{ fontFamily: 'Manrope, system-ui, sans-serif' }}>Carry your waste back</text></g>) },
  trail_marker: { w: 110, h: 160, draw: (c) => (<g><rect x="-5" y="-156" width="10" height="156" fill={WOOD} /><path d="M-4 -148 L54 -148 L66 -136 L54 -124 L-4 -124 Z" fill={c.pal.cta} /><path d="M4 -112 L-54 -112 L-66 -100 L-54 -88 L4 -88 Z" fill="#2E7D4F" /><path d="M-4 -76 L44 -76 L56 -64 L44 -52 L-4 -52 Z" fill="#E0A030" /></g>) },
  walking_stick_path: { w: 170, h: 130, draw: () => (<g><path d="M-80 -4 Q-20 -30 30 -10 Q70 4 84 -16" stroke="#FFFFFF" strokeOpacity="0.8" strokeDasharray="6 9" strokeWidth="4" fill="none" /><path d="M-30 0 L10 -126 M30 0 L-6 -124" stroke="#3A3F46" strokeWidth="5" strokeLinecap="round" /><path d="M6 -126 L16 -120 M-10 -124 L0 -118" stroke="#C0392B" strokeWidth="6" strokeLinecap="round" /></g>) },
  climber_rope: { w: 120, h: 140, draw: (c) => (<g>{[44, 34, 24].map((r, i) => <ellipse key={r} cx="0" cy={-40 - i * 4} rx={r} ry={r * 0.62} fill="none" stroke={i % 2 ? '#F2A33A' : c.pal.cta} strokeWidth="8" />)}<path d="M30 -60 Q50 -100 30 -132" stroke={c.pal.cta} strokeWidth="6" fill="none" /><path d="M24 -140 a10 14 0 1 0 16 0" stroke="#9AA0A6" strokeWidth="5" fill="none" /></g>) },
  rope_bridge: { w: 280, h: 130, draw: () => (<g><rect x="-136" y="-124" width="10" height="124" fill={WOOD} /><rect x="126" y="-124" width="10" height="124" fill={WOOD} /><path d="M-131 -120 Q0 -60 131 -120 M-131 -80 Q0 -20 131 -80" stroke="#8C6B44" strokeWidth="3" fill="none" />{Array.from({ length: 13 }).map((_, i) => { const t = (i + 1) / 14; const x = -131 + 262 * t; const y = -80 + 120 * t * (1 - t); return <g key={i}><path d={`M${x} ${y - 40} L${x} ${y}`} stroke="#8C6B44" strokeWidth="1.5" /><rect x={x - 8} y={y - 2} width="16" height="6" fill="#A87A4C" /></g>; })}</g>) },
  tempo_traveller: {
    w: 240, h: 130,
    draw: (c) => (
      <g>
        <path d="M-110 -20 L-110 -96 Q-110 -110 -96 -110 L74 -110 Q92 -110 100 -94 L114 -56 L114 -20 Z" fill="#F6F4EF" />
        <rect x="-110" y="-56" width="224" height="10" fill={c.pal.cta} />
        {[-96, -60, -24, 12].map((x) => <rect key={x} x={x} y="-100" width="30" height="34" rx="3" fill="#7FB3D5" />)}
        <path d="M54 -100 L84 -100 L100 -66 L54 -66 Z" fill="#7FB3D5" />
        <rect x="-100" y="-122" width="150" height="10" rx="3" fill="#3A3F46" />
        {[-70, 72].map((x) => <g key={x}><circle cx={x} cy="-18" r="18" fill="#2B2F36" /><circle cx={x} cy="-18" r="8" fill="#9AA0A6" /></g>)}
        <circle cx="108" cy="-40" r="4" fill="#FFE08A" />
      </g>
    )
  },
  waterfall_small: { w: 170, h: 180, draw: () => (<g><path d="M-80 -176 L-30 -176 L-26 -40 L-84 -20 Z M30 -176 L84 -176 L80 -20 L26 -40 Z" fill="#5F6670" /><path d="M-30 -176 L30 -176 L28 -36 L-28 -36 Z" fill="#CFE9F7" /><path className="fx-flow" d="M-20 -176 L-18 -36 M-4 -176 L-4 -36 M12 -176 L10 -36" stroke="#FFFFFF" strokeWidth="3" strokeDasharray="14 10" /><ellipse cx="0" cy="-16" rx="70" ry="14" fill="#9CC9E6" /><ellipse cx="0" cy="-26" rx="44" ry="10" fill="#FFFFFF" opacity="0.6" /></g>) },
  snake_boat: { w: 340, h: 100, draw: () => (<g><path d="M-160 -26 Q-40 -10 120 -20 Q150 -26 166 -92 Q170 -40 150 -12 Q-20 6 -160 -14 Z" fill="#3B2416" /><path d="M-150 -22 Q-40 -8 130 -18" stroke="#C99A2E" strokeWidth="3" fill="none" />{Array.from({ length: 10 }).map((_, i) => <circle key={i} cx={-130 + i * 26} cy={-34 + Math.abs(i - 5) * 0.4} r="6" fill={i % 2 ? '#F6F4EF' : '#F2C14E'} />)}<path d="M-170 -8 Q0 6 170 -8" stroke="#9CC9E6" strokeWidth="3" fill="none" opacity="0.7" /></g>) },
  // Music & celebration
  dhol: { w: 110, h: 100, draw: () => (<g><ellipse cx="-34" cy="-44" rx="12" ry="34" fill="#E9D6B0" /><rect x="-34" y="-78" width="68" height="68" fill="#B5462E" /><ellipse cx="34" cy="-44" rx="12" ry="34" fill="#D9C39A" /><path d="M-34 -78 L34 -10 M-34 -10 L34 -78 M-34 -44 L34 -44" stroke="#F2C14E" strokeWidth="2.5" /><path d="M40 -96 L58 -64 M-48 -98 L-30 -70" stroke={WOOD} strokeWidth="4" strokeLinecap="round" /></g>) },
  flute: { w: 160, h: 70, draw: () => (<g><path d="M-74 -30 L70 -46" stroke="#C99A58" strokeWidth="9" strokeLinecap="round" />{[-40, -24, -8, 8, 24].map((x) => <circle key={x} cx={x} cy={-34 - (x + 74) * 0.11} r="2.6" fill="#5A3E2B" />)}<path d="M50 -44 Q70 -70 62 -92 Q50 -70 50 -44 Z" fill="#2E8B57" /><ellipse cx="60" cy="-80" rx="7" ry="9" fill="#1E5BA8" /><circle cx="60" cy="-80" r="3.5" fill="#F2C14E" /></g>) },
  dandiya: { w: 100, h: 120, draw: () => (<g><path d="M-36 -6 L30 -110 M36 -6 L-30 -110" stroke="#C0392B" strokeWidth="7" strokeLinecap="round" /><path d="M-30 -14 L26 -102 M30 -14 L-26 -102" stroke="#F2C14E" strokeWidth="2" strokeDasharray="5 6" /><circle cx="30" cy="-112" r="5" fill="#2E9E8F" /><circle cx="-30" cy="-112" r="5" fill="#2E9E8F" /></g>) },
  pichkari: { w: 150, h: 70, draw: () => (<g><rect x="-60" y="-44" width="80" height="22" rx="10" fill="#1E88E5" /><rect x="20" y="-38" width="40" height="10" fill="#F2C14E" /><rect x="-86" y="-40" width="28" height="14" rx="4" fill="#E53935" /><path d="M60 -33 Q90 -40 110 -24" stroke="#E84B8A" strokeWidth="6" strokeLinecap="round" fill="none" strokeDasharray="10 8" /><circle cx="116" cy="-20" r="8" fill="#E84B8A" opacity="0.8" /></g>) },
  colour_bowls: { w: 190, h: 80, draw: () => (<g>{[['#E84B8A', -66], ['#F5B423', -22], ['#29B886', 22], ['#3D8BE0', 66]].map(([f, x]) => (<Bowl key={x} x={x} w={40} fill="#8C5A3C" rim="#B98058"><path d={`M${-18} -18 Q0 -46 18 -18 Z`} fill={f} transform={`translate(${0} 0)`} /></Bowl>))}</g>) },
  dahi_handi: {
    w: 180, h: 210,
    draw: () => (
      <g>
        <path d="M-86 0 L-86 -200 M86 0 L86 -200" stroke={WOOD} strokeWidth="7" />
        <path d="M-86 -196 Q0 -160 86 -196" stroke="#8C6B44" strokeWidth="3" fill="none" />
        <path d="M0 -176 L0 -150" stroke="#8C6B44" strokeWidth="3" />
        <path d="M-30 -122 Q-36 -150 -16 -152 L16 -152 Q36 -150 30 -122 Q20 -96 0 -96 Q-20 -96 -30 -122 Z" fill={CLAY} />
        <path d="M-28 -132 Q0 -122 28 -132" stroke="#F2C14E" strokeWidth="3" fill="none" />
        {[-24, -12, 0, 12, 24].map((x) => <circle key={x} cx={x} cy={-104 + Math.abs(x) * 0.25} r="5" fill="#F28C28" />)}
      </g>
    )
  },
  modak_plate: { w: 140, h: 80, draw: () => (<g><ellipse cx="0" cy="-8" rx="62" ry="12" fill={BRASS} />{[-36, -12, 12, 36, 0].map((x, i) => <path key={i} d={`M${x} ${i === 4 ? -46 : -14} q-14 -4 -12 -16 q4 -12 12 -20 q8 8 12 20 q2 12 -12 16 Z`} fill="#F6EAD0" stroke="#E0C890" strokeWidth="1.5" />)}</g>) },
  sweet_box: { w: 130, h: 80, draw: () => (<g><rect x="-58" y="-40" width="116" height="36" rx="4" fill="#C0392B" /><path d="M-58 -40 L-48 -52 L48 -52 L58 -40 Z" fill="#E05A44" />{[-38, -14, 10, 34].map((x) => <circle key={x} cx={x} cy="-52" r="10" fill="#F2A33A" />)}<rect x="-58" y="-26" width="116" height="6" fill="#F2C14E" /></g>) },
  date_bowl: { w: 120, h: 70, draw: () => (<Bowl w={96} fill="#2E6B5E" rim="#C99A2E">{[-26, -10, 6, 22, -18, 0, 14].map((x, i) => <ellipse key={i} cx={x} cy={i > 3 ? -30 : -20} rx="8" ry="5" fill="#6B3519" />)}</Bowl>) },
  durva_bowl: { w: 110, h: 80, draw: () => (<Bowl w={80} fill={BRASS} rim={BRASS_LIGHT}>{[-20, -10, 0, 10, 20].map((x, i) => <path key={i} d={`M${x} -18 Q${x + (i - 2) * 6} -44 ${x + (i - 2) * 10} -62`} stroke={LEAF_LIGHT} strokeWidth="3" fill="none" />)}</Bowl>) },
  ellu_bella_plate: { w: 140, h: 70, draw: () => (<g><ellipse cx="0" cy="-8" rx="62" ry="12" fill={BRASS} /><path d="M-40 -14 Q-20 -40 0 -14 Z" fill="#F6EAD7" /><path d="M0 -14 Q16 -34 34 -14 Z" fill="#B5793A" />{[-30, -18, -8, 8, 20].map((x) => <circle key={x} cx={x} cy={-22 + (x % 3)} r="2" fill="#FFFFFF" />)}<path d="M36 -12 L56 -54" stroke="#6E8B3D" strokeWidth="7" strokeLinecap="round" /></g>) },
  bevu_bella_plate: { w: 140, h: 80, draw: () => (<g><ellipse cx="0" cy="-8" rx="62" ry="12" fill={BRASS} />{[-36, -22, -8].map((x, i) => <path key={x} d={`M${x} -14 Q${x - 8} -40 ${x + 4} -56`} stroke="#2F7A3B" strokeWidth="6" strokeLinecap="round" fill="none" opacity={1 - i * 0.15} />)}<path d="M8 -14 L40 -14 L36 -38 L12 -38 Z" fill="#B5793A" /></g>) },
  // Thai Pongal: the clay paanai boiling over on a three-stone hearth, a
  // turmeric plant tied at its neck.
  pongal_pot: {
    w: 150, h: 200,
    draw: (c) => (
      <g>
        <ellipse cx="0" cy="-16" rx="74" ry="30" fill={`url(#${c.id}-glow)`} className="fx-glow" />
        <path d="M-8 -30 Q0 -40 8 -30 L8 -22 L-8 -22 Z" fill="#5E5852" />
        <path d="M-36 -6 L32 -20 M-32 -20 L36 -6" stroke={WOOD} strokeWidth="8" strokeLinecap="round" />
        <Flame x={-15} y={-16} s={1.15} c={c} />
        <Flame x={15} y={-15} s={1} c={c} />
        <Flame x={0} y={-20} s={1.4} c={c} />
        <path d="M-58 0 Q-60 -26 -44 -30 Q-28 -32 -26 -14 Q-26 0 -40 0 Z" fill="#7E756C" />
        <path d="M58 0 Q60 -26 44 -30 Q28 -32 26 -14 Q26 0 40 0 Z" fill="#6F6A66" />
        <path d="M-30 -34 C-68 -44 -68 -110 -26 -120 L26 -120 C68 -110 68 -44 30 -34 Q0 -26 -30 -34 Z" fill={CLAY} />
        <ellipse cx="-24" cy="-92" rx="12" ry="20" fill={CLAY_LIGHT} opacity="0.55" />
        <path d="M-50 -94 Q0 -84 50 -94" stroke="#C0392B" strokeWidth="5" fill="none" />
        <path d="M-54 -78 Q0 -66 54 -78" stroke="#F6EAD7" strokeWidth="3" fill="none" />
        {[-40, -26, -12, 2, 16, 30, 44].map((x, i) => <circle key={x} cx={x} cy={-60 + Math.abs(x) * 0.06 + (i % 2) * 4} r="2.4" fill="#F6EAD7" />)}
        <path d="M-12 -52 L0 -40 L12 -52 L0 -64 Z" fill="none" stroke="#F6EAD7" strokeWidth="2" />
        <rect x="-24" y="-130" width="48" height="12" rx="3" fill={CLAY_LIGHT} />
        <path d="M-25 -124 Q0 -117 25 -124" stroke="#F2C14E" strokeWidth="3" fill="none" />
        <ellipse cx="23" cy="-121" rx="6" ry="4.5" fill="#E8A33A" />
        <path d="M20 -126 Q48 -154 42 -180 Q30 -154 16 -128 Z" fill="#4E9A3A" />
        <path d="M14 -128 Q30 -164 16 -190 Q8 -160 9 -128 Z" fill="#5DAE45" />
        <ellipse cx="0" cy="-130" rx="30" ry="7" fill={CLAY_LIGHT} />
        <path d="M-28 -132 Q-26 -148 -12 -144 Q-4 -158 10 -146 Q24 -152 28 -134 Q31 -124 24 -122 Q20 -108 14 -114 Q10 -124 0 -126 Q-12 -124 -18 -122 Q-24 -110 -29 -120 Z" fill="#FFFDF5" />
        {[[-14, -140, 3.5], [4, -148, 3], [16, -140, 2.6]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#F1E9D6" />)}
        <path className="fx-steam" d="M-6 -158 Q-14 -170 -5 -181 Q4 -192 -3 -204" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path className="fx-steam" style={{ animationDelay: '-1.6s' }} d="M10 -156 Q2 -168 11 -178 Q19 -188 12 -198" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </g>
    )
  },
  // Lamps
  kuthuvilakku: {
    w: 80, h: 180,
    draw: (c) => (
      <g>
        <path d="M-34 0 L34 0 L22 -16 L-22 -16 Z" fill={BRASS} />
        <ellipse cx="0" cy="-16" rx="22" ry="5" fill={BRASS_LIGHT} />
        <path d="M-5 -16 L-4 -112 L4 -112 L5 -16 Z" fill={BRASS} />
        {[-50, -84].map((y) => <ellipse key={y} cx="0" cy={y} rx="9" ry="4" fill={BRASS_LIGHT} />)}
        <path d="M-30 -116 Q0 -100 30 -116 L24 -124 L-24 -124 Z" fill={BRASS} />
        <path d="M-6 -124 L0 -150 L6 -124 Z" fill={BRASS_LIGHT} />
        {[-26, 0, 26].map((x) => <Flame key={x} x={x} y={-124} s={0.9} c={c} />)}
      </g>
    )
  },
  nilavilakku: {
    w: 80, h: 180,
    draw: (c) => (
      <g>
        <ellipse cx="0" cy="-6" rx="30" ry="7" fill={BRASS} />
        <path d="M-6 -6 L-4 -120 L4 -120 L6 -6 Z" fill={BRASS} />
        {[-40, -70, -96].map((y) => <ellipse key={y} cx="0" cy={y} rx="11" ry="4" fill={BRASS_LIGHT} />)}
        <path d="M-34 -120 Q0 -104 34 -120 Q0 -130 -34 -120 Z" fill={BRASS} />
        <path d="M-4 -124 L0 -164 L4 -124 Z" fill={BRASS_LIGHT} />
        <circle cx="0" cy="-166" r="5" fill={BRASS_LIGHT} />
        {[-28, -14, 14, 28].map((x) => <Flame key={x} x={x} y={-122} s={0.75} c={c} />)}
      </g>
    )
  },
  brass_lamp: { w: 70, h: 130, draw: (c) => (<g><path d="M-26 0 L26 0 L16 -12 L-16 -12 Z" fill={BRASS} /><path d="M-4 -12 L-3 -78 L3 -78 L4 -12 Z" fill={BRASS} /><path d="M-24 -78 Q0 -66 24 -78 L18 -86 L-18 -86 Z" fill={BRASS_LIGHT} /><Flame x={-12} y={-86} s={0.8} c={c} /><Flame x={12} y={-86} s={0.8} c={c} /></g>) },
  diya_row: { w: 260, h: 50, draw: (c) => (<g>{[-108, -72, -36, 0, 36, 72, 108].map((x) => <Diya key={x} x={x} c={c} />)}</g>) },
  floating_lamps: { w: 260, h: 60, draw: (c) => (<g><ellipse cx="0" cy="-6" rx="130" ry="12" fill="#2B4A6B" opacity="0.6" />{[-96, -44, 8, 60, 104].map((x, i) => <g key={x}><Diya x={x} y={-6 - (i % 2) * 6} s={0.9} c={c} /><ellipse cx={x} cy={-2 - (i % 2) * 6} rx="22" ry="3" fill="#FFD27A" opacity="0.35" /></g>)}</g>) },
  hanging_lanterns: { w: 210, h: 210, draw: (c) => (<g><path d="M-104 -204 Q0 -186 104 -204" stroke="#5A3E2B" strokeWidth="3" fill="none" />{[[-70, 120, '#E8682B'], [-10, 80, '#D6345A'], [50, 136, '#F2B233'], [92, 96, '#2E9E8F']].map(([x, len, f]) => (<g key={x}><path d={`M${x} -196 L${x} ${-196 + len - 46}`} stroke="#5A3E2B" strokeWidth="1.5" /><Lantern x={x} y={-196 + len} body={f} c={c} /></g>))}</g>) },
  sky_lantern: { w: 130, h: 200, draw: (c) => (<g>{[[-30, -40, 1], [36, -110, 0.75], [-10, -170, 0.55]].map(([x, y, s]) => (<g key={y} transform={`translate(${x} ${y}) scale(${s})`}><g className="fx-drift"><ellipse cx="0" cy="-20" rx="40" ry="44" fill={`url(#${c.id}-glow)`} /><path d="M-22 -56 Q-28 -20 -16 0 L16 0 Q28 -20 22 -56 Q0 -64 -22 -56 Z" fill="#F7A440" /><ellipse cx="0" cy="-2" rx="10" ry="3" fill="#FFF1B0" /></g></g>))}</g>) },
  garbo_lamp: { w: 100, h: 110, draw: (c) => (<g><ellipse cx="0" cy="-50" rx="60" ry="56" fill={`url(#${c.id}-glow)`} className="fx-glow" /><path d="M-40 -60 Q-44 -14 0 -6 Q44 -14 40 -60 Q30 -86 0 -88 Q-30 -86 -40 -60 Z" fill={CLAY} />{[[-24, -60], [-8, -66], [8, -66], [24, -60], [-28, -40], [-12, -44], [4, -44], [20, -42], [-16, -24], [0, -22], [16, -24]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.2" fill="#FFE08A" className={i % 3 === 0 ? 'fx-twinkle' : undefined} />)}<ellipse cx="0" cy="-86" rx="16" ry="4" fill={CLAY_LIGHT} /></g>) },
  palace_lamps: {
    w: 250, h: 160,
    draw: () => (
      <g>
        <path d="M-116 0 L-116 -96 Q-116 -150 0 -154 Q116 -150 116 -96 L116 0 L84 0 L84 -92 Q84 -122 0 -124 Q-84 -122 -84 -92 L-84 0 Z" fill="#3A2C4A" />
        {Array.from({ length: 23 }).map((_, i) => {
          const a = Math.PI - (i * Math.PI) / 22;
          return <circle key={i} cx={Math.cos(a) * 100} cy={-96 - Math.sin(a) * 56} r="3.5" fill="#FFD98A" className={i % 2 ? 'fx-twinkle' : undefined} />;
        })}
        {[-80, -60, -40, -20].map((y) => <g key={y}><circle cx="-100" cy={y} r="3.5" fill="#FFD98A" /><circle cx="100" cy={y} r="3.5" fill="#FFD98A" /></g>)}
      </g>
    )
  },
  // Homes & structures
  thatched_hut: {
    w: 230, h: 165,
    draw: () => (
      <g>
        <rect x="-86" y="-86" width="172" height="86" fill="#C98B4E" />
        <rect x="-86" y="-14" width="172" height="14" fill="#E9C99B" />
        <path d="M-112 -78 Q-60 -164 0 -160 Q60 -164 112 -78 Q60 -92 0 -90 Q-60 -92 -112 -78 Z" fill="#B88A3E" />
        {Array.from({ length: 14 }).map((_, i) => <path key={i} d={`M${-98 + i * 15} -84 Q${-90 + i * 13} -122 ${-56 + i * 8} -150`} stroke="#8E6A2C" strokeWidth="2" fill="none" />)}
        <rect x="-22" y="-66" width="44" height="66" rx="3" fill="#5A3A1E" />
        <rect x="40" y="-62" width="30" height="24" fill="#5A3A1E" />
        <path d="M-22 -66 L22 -66" stroke="#F2B233" strokeWidth="5" strokeDasharray="5 3" />
        {[-60, -46, 46, 60].map((x) => <circle key={x} cx={x} cy="-6" r="2.5" fill="#FFFFFF" />)}
      </g>
    )
  },
  stupa_small: { w: 170, h: 150, draw: () => (<g><rect x="-76" y="-20" width="152" height="20" fill="#E7DCC8" /><path d="M-62 -20 Q-62 -100 0 -102 Q62 -100 62 -20 Z" fill="#F4EEE2" /><rect x="-16" y="-114" width="32" height="14" fill="#D9C8A8" /><path d="M-10 -114 L0 -148 L10 -114 Z" fill="#C99A2E" /><path d="M-62 -60 Q0 -48 62 -60" stroke="#C99A2E" strokeWidth="3" fill="none" /></g>) },
  pandal_arch: {
    w: 270, h: 230,
    draw: (c) => (
      <g>
        <rect x="-120" y="-180" width="26" height="180" fill="#B5462E" />
        <rect x="94" y="-180" width="26" height="180" fill="#B5462E" />
        <path d="M-132 -176 Q0 -264 132 -176 L132 -160 Q0 -238 -132 -160 Z" fill={c.pal.highlight} />
        <path d="M-120 -168 Q0 -240 120 -168" stroke="#B5462E" strokeWidth="6" fill="none" />
        {Array.from({ length: 15 }).map((_, i) => {
          const t = i / 14;
          const x = -110 + 220 * t;
          const y = -160 + 70 * 4 * t * (1 - t) * -0.8;
          return <circle key={i} cx={x} cy={y + 18} r="7" fill={i % 2 ? '#F28C28' : '#F2C14E'} />;
        })}
        {[-60, 0, 60].map((x) => <path key={x} d={`M${x} -186 L${x} -150`} stroke="#8C6B44" strokeWidth="2" />)}
        {[-60, 0, 60].map((x) => <path key={x} d={`M${x - 8} -150 Q${x} -166 ${x + 8} -150 L${x + 10} -138 L${x - 10} -138 Z`} fill={BRASS} />)}
      </g>
    )
  },
  mirror_toran: {
    w: 220, h: 110,
    draw: () => (
      <g>
        <path d="M-104 -104 L-104 0 M104 -104 L104 0" stroke={WOOD} strokeWidth="6" />
        <path d="M-104 -100 L104 -100 L104 -76 L-104 -76 Z" fill="#B83280" />
        {Array.from({ length: 9 }).map((_, i) => {
          const x = -88 + i * 22;
          return <g key={i}><path d={`M${x} -76 L${x + 9} -54 L${x} -32 L${x - 9} -54 Z`} fill={i % 2 ? '#F2B233' : '#2E9E8F'} /><path d={`M${x} -66 L${x + 4} -54 L${x} -42 L${x - 4} -54 Z`} fill="#E9F2F7" className={i % 2 ? 'fx-twinkle' : undefined} /><path d={`M${x} -32 L${x} -18`} stroke="#F2B233" strokeWidth="2" /></g>;
        })}
      </g>
    )
  },
  gudi: {
    w: 100, h: 240,
    draw: () => (
      <g>
        <rect x="-4" y="-200" width="8" height="200" fill="#C9A66B" />
        <path className="fx-flutter" d="M4 -196 Q40 -188 44 -150 Q30 -120 4 -112 Z" fill="#F2B233" />
        <path d="M4 -196 Q22 -170 4 -112" stroke="#2E7D4F" strokeWidth="5" fill="none" />
        <path d="M-6 -200 L-12 -184 M6 -200 L12 -184 M-2 -202 L-4 -186" stroke={LEAF} strokeWidth="5" strokeLinecap="round" />
        <path d="M-18 -204 Q-20 -228 0 -232 Q20 -228 18 -204 Z" fill="#C6782F" />
        <ellipse cx="0" cy="-204" rx="18" ry="4" fill="#E09A4E" />
        <path d="M-18 -196 Q0 -176 18 -196" stroke="#FFFFFF" strokeWidth="3" strokeDasharray="3 4" fill="none" />
      </g>
    )
  },
  kalasha: { w: 90, h: 120, draw: () => (<g><path d="M-30 -36 Q-36 -4 0 -2 Q36 -4 30 -36 Q30 -58 14 -62 L-14 -62 Q-30 -58 -30 -36 Z" fill={BRASS} /><path d="M-24 -40 Q0 -30 24 -40" stroke={BRASS_LIGHT} strokeWidth="3" fill="none" />{[-30, -18, -6, 6, 18, 30].map((x, i) => <path key={x} d={`M${x * 0.6} -62 Q${x} -78 ${x * 1.3} -74`} stroke={LEAF} strokeWidth="6" strokeLinecap="round" fill="none" opacity={0.8 + (i % 2) * 0.2} />)}<ellipse cx="0" cy="-86" rx="17" ry="19" fill="#8B5A2B" /><path d="M-6 -100 L0 -114 L6 -100" fill="#6B8E23" /></g>) },
  temple_bell: { w: 110, h: 140, draw: () => (<g><path d="M-50 -136 L50 -136" stroke={WOOD} strokeWidth="8" /><path d="M0 -132 L0 -98" stroke="#7A6A50" strokeWidth="3" strokeDasharray="5 3" /><g className="fx-swing"><path d="M-30 -30 Q-30 -92 0 -98 Q30 -92 30 -30 L36 -20 L-36 -20 Z" fill={BRASS} /><path d="M-22 -60 Q0 -52 22 -60" stroke={BRASS_LIGHT} strokeWidth="3" fill="none" /><circle cx="0" cy="-14" r="7" fill={BRASS_LIGHT} /></g></g>) },
  phulkari_banner: {
    w: 170, h: 170,
    draw: () => (
      <g>
        <rect x="-80" y="-166" width="6" height="166" fill={WOOD} />
        <path className="fx-flutter" d="M-74 -160 L76 -160 L76 -60 L-74 -60 Z" fill="#B71C3A" />
        {Array.from({ length: 4 }).map((_, r) => Array.from({ length: 6 }).map((__, k) => {
          const x = -60 + k * 25;
          const y = -146 + r * 24;
          return <path key={`${r}-${k}`} d={`M${x} ${y - 9} L${x + 9} ${y} L${x} ${y + 9} L${x - 9} ${y} Z`} fill={(r + k) % 2 ? '#F2B233' : '#F28C28'} />;
        }))}
      </g>
    )
  },
  anniversary_crest: { w: 130, h: 150, draw: (c) => (<g><path d="M-46 -140 L46 -140 L46 -70 Q46 -26 0 -10 Q-46 -26 -46 -70 Z" fill={c.pal.header} stroke={BRASS_LIGHT} strokeWidth="4" /><path d="M-26 -60 L-8 -96 L4 -78 L14 -92 L30 -60 Z" fill={BRASS_LIGHT} /><path d="M-60 -96 Q-70 -40 -24 -6 M60 -96 Q70 -40 24 -6" stroke={LEAF_LIGHT} strokeWidth="5" fill="none" strokeDasharray="10 4" /><path d={starPath(0, -118, 9)} fill={BRASS_LIGHT} /></g>) },
  ashoka_wheel_badge: {
    w: 120, h: 120,
    draw: () => (
      <g>
        <circle cx="0" cy="-58" r="52" fill="#FFFFFF" />
        <circle cx="0" cy="-58" r="44" fill="none" stroke="#06038D" strokeWidth="5" />
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i * Math.PI) / 12;
          return <path key={i} d={`M0 -58 L${Math.cos(a) * 42} ${-58 + Math.sin(a) * 42}`} stroke="#06038D" strokeWidth="1.6" />;
        })}
        <circle cx="0" cy="-58" r="7" fill="#06038D" />
      </g>
    )
  },
  charkha: { w: 170, h: 120, draw: () => (<g><rect x="-80" y="-10" width="160" height="10" fill={WOOD} /><circle cx="-24" cy="-60" r="44" fill="none" stroke={WOOD_LIGHT} strokeWidth="6" />{Array.from({ length: 8 }).map((_, i) => { const a = (i * Math.PI) / 4; return <path key={i} d={`M-24 -60 L${-24 + Math.cos(a) * 42} ${-60 + Math.sin(a) * 42}`} stroke={WOOD_LIGHT} strokeWidth="3" />; })}<path d="M-24 -60 L-24 -10 M40 -10 L40 -40" stroke={WOOD} strokeWidth="6" /><path d="M-24 -104 Q20 -90 40 -40" stroke="#F4EEE2" strokeWidth="1.5" fill="none" /><ellipse cx="44" cy="-40" rx="14" ry="6" fill="#F4EEE2" /></g>) },
  kite_spool: { w: 120, h: 100, draw: (c) => (<g><rect x="-30" y="-60" width="60" height="50" rx="10" fill={WOOD_LIGHT} /><rect x="-24" y="-54" width="48" height="38" rx="6" fill="#F2B233" /><path d="M-40 -6 L40 -6 M0 -60 L0 -80" stroke={WOOD} strokeWidth="6" strokeLinecap="round" /><path d="M24 -54 Q60 -70 52 -96" stroke="#555" strokeWidth="1.2" fill="none" /><path className="fx-sway" d="M52 -96 L64 -110 L76 -96 L64 -82 Z" fill={c.pal.cta} /></g>) },
  rangoli: {
    w: 160, h: 46,
    draw: () => (
      <g transform="scale(1 0.32)">
        <circle cx="0" cy="-70" r="70" fill="#F2B233" />
        <circle cx="0" cy="-70" r="56" fill="#D6345A" />
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i * Math.PI) / 4;
          return <ellipse key={i} cx={Math.cos(a) * 34} cy={-70 + Math.sin(a) * 34} rx="15" ry="9" transform={`rotate(${(a * 180) / Math.PI} ${Math.cos(a) * 34} ${-70 + Math.sin(a) * 34})`} fill={i % 2 ? '#2E9E8F' : '#7B3FA0'} />;
        })}
        <circle cx="0" cy="-70" r="14" fill="#FFFFFF" />
        {Array.from({ length: 16 }).map((_, i) => { const a = (i * Math.PI) / 8; return <circle key={i} cx={Math.cos(a) * 64} cy={-70 + Math.sin(a) * 64} r="3" fill="#FFFFFF" />; })}
      </g>
    )
  },
  pookalam: {
    w: 190, h: 50,
    draw: () => (
      <g transform="scale(1 0.3)">
        {[[88, '#F28C28'], [76, '#F2C14E'], [64, '#E53935'], [52, '#FFFFFF'], [40, '#7B3FA0'], [28, '#F28C28'], [14, '#F2C14E']].map(([r, f]) => <circle key={r} cx="0" cy="-90" r={r} fill={f} />)}
        {Array.from({ length: 12 }).map((_, i) => { const a = (i * Math.PI) / 6; return <path key={i} d={`M0 -90 L${Math.cos(a) * 64} ${-90 + Math.sin(a) * 64}`} stroke="#2E7D4F" strokeWidth="4" />; })}
      </g>
    )
  },
  rakhi: { w: 110, h: 60, draw: (c) => (<g><path d="M-52 -26 Q0 -16 52 -26" stroke="#D6345A" strokeWidth="4" fill="none" /><circle cx="0" cy="-26" r="20" fill={c.pal.highlight} />{Array.from({ length: 10 }).map((_, i) => { const a = (i * Math.PI) / 5; return <circle key={i} cx={Math.cos(a) * 18} cy={-26 + Math.sin(a) * 18} r="5" fill="#D6345A" />; })}<circle cx="0" cy="-26" r="8" fill="#2E9E8F" /></g>) },
  // Animals & birds
  decorated_cow: {
    w: 240, h: 160,
    draw: () => (
      <g>
        <path d="M-96 -52 Q-100 -96 -60 -100 L40 -100 Q60 -100 70 -92 L96 -110 Q110 -108 108 -92 L100 -70 Q96 -56 82 -58 L70 -60 Q64 -50 56 -52 L56 0 L44 0 L42 -46 L-50 -46 L-52 0 L-64 0 L-66 -46 Q-80 -46 -88 -40 L-92 0 L-102 0 Z" fill="#F1EADB" />
        <path d="M-102 -48 Q-112 -30 -108 -6" stroke="#E2D6C0" strokeWidth="4" fill="none" />
        <path d="M92 -108 Q86 -132 74 -138 M102 -106 Q108 -130 120 -134" stroke="#D6345A" strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d="M92 -108 Q86 -132 74 -138" stroke="#1E5BA8" strokeWidth="6" strokeLinecap="round" strokeDasharray="6 6" fill="none" />
        <path d="M-56 -100 L36 -100 L40 -64 L-60 -64 Z" fill="#B71C3A" />
        <path d="M-56 -86 L36 -86" stroke="#F2B233" strokeWidth="4" strokeDasharray="8 5" />
        <path d="M60 -84 Q74 -58 92 -70" stroke="#F28C28" strokeWidth="9" strokeLinecap="round" fill="none" />
        <circle cx="76" cy="-60" r="5" fill={BRASS_LIGHT} />
        <circle cx="98" cy="-92" r="3" fill={INK} />
      </g>
    )
  },
  procession_elephant: {
    w: 270, h: 210,
    draw: (c) => (
      <g>
        <path d="M-110 -40 Q-118 -150 -10 -154 Q60 -156 86 -120 Q110 -128 118 -96 Q124 -60 112 -20 L100 -20 Q104 -52 96 -70 Q90 -60 80 -58 L80 0 L60 0 L58 -40 L-40 -40 L-42 0 L-62 0 L-64 -40 Q-90 -40 -96 0 L-112 0 Z" fill="#7D7A80" />
        <path d="M-60 -148 L56 -148 L60 -64 L-64 -64 Z" fill={c.pal.ribbon} />
        <path d="M-60 -64 Q0 -48 60 -64" stroke={BRASS_LIGHT} strokeWidth="4" fill="none" />
        {[-48, -24, 0, 24, 48].map((x) => <circle key={x} cx={x} cy="-58" r="4" fill={BRASS_LIGHT} />)}
        <path d="M84 -126 Q104 -136 112 -112 L96 -98 Z" fill={BRASS_LIGHT} />
        <circle cx="96" cy="-108" r="3" fill={INK} />
        <path d="M-8 -150 L-8 -190 M-40 -190 Q-8 -214 24 -190 Z" stroke={BRASS} strokeWidth="3" fill={c.pal.highlight} />
      </g>
    )
  },
  gaur_silhouette: { w: 230, h: 150, draw: () => (<path d="M-104 -60 Q-100 -110 -50 -118 Q-10 -132 30 -114 L70 -100 Q96 -100 104 -86 L106 -62 Q96 -50 82 -56 L76 -48 L76 0 L62 0 L60 -42 L-40 -42 L-44 0 L-58 0 L-60 -44 Q-80 -42 -88 -30 L-92 0 L-104 0 Z M92 -100 Q84 -120 70 -122 M100 -98 Q112 -118 124 -116" fill="#2E2622" stroke="#2E2622" strokeWidth="4" strokeLinejoin="round" />) },
  hornbill: { w: 150, h: 130, draw: () => (<g><path d="M-74 -10 L74 -24" stroke={WOOD} strokeWidth="7" strokeLinecap="round" /><path d="M-30 -20 Q-56 -60 -36 -88 Q-14 -104 8 -92 Q18 -70 8 -40 Q-6 -16 -30 -20 Z" fill="#1E1E22" /><path d="M-30 -20 L-56 4 L-24 -12 Z" fill="#F4F1EA" /><path d="M4 -86 Q44 -96 64 -80 Q40 -76 8 -72 Z" fill="#F2C14E" /><path d="M6 -94 Q30 -110 48 -98 Q30 -96 8 -88 Z" fill="#E59A1E" /><circle cx="-6" cy="-84" r="3" fill="#F2C14E" /><path d="M-36 -52 Q-20 -44 -6 -52" stroke="#F4F1EA" strokeWidth="5" fill="none" /></g>) },
  butterflies: { w: 170, h: 110, draw: () => (<g>{[[-52, -70, '#F28C28'], [20, -96, '#3D8BE0'], [60, -46, '#D6345A']].map(([x, y, f]) => (<g key={x} transform={`translate(${x} ${y})`}><g className="fx-flutter"><path d="M0 0 Q-24 -22 -18 4 Q-14 14 0 4 Z M0 0 Q24 -22 18 4 Q14 14 0 4 Z" fill={f} /><path d="M0 -6 L0 10" stroke={INK} strokeWidth="2.5" /></g></g>))}</g>) },
  // Plants & harvest
  hibiscus: { w: 120, h: 120, draw: () => (<g><path d="M0 0 Q-10 -60 4 -100" stroke={LEAF} strokeWidth="4" fill="none" /><path d="M-34 -40 Q-20 -60 0 -48 Q-12 -28 -34 -40 Z M34 -64 Q16 -80 2 -66 Q18 -50 34 -64 Z" fill={LEAF} />{[[-6, -100], [26, -84]].map(([x, y], k) => (<g key={k} transform={`translate(${x} ${y})`}>{Array.from({ length: 5 }).map((_, i) => { const a = (i * 2 * Math.PI) / 5; return <ellipse key={i} cx={Math.cos(a) * 12} cy={Math.sin(a) * 12} rx="12" ry="9" transform={`rotate(${(a * 180) / Math.PI} ${Math.cos(a) * 12} ${Math.sin(a) * 12})`} fill="#D62839" />; })}<circle r="5" fill="#F2C14E" /></g>))}</g>) },
  flower_cluster: { w: 150, h: 100, draw: () => (<g>{[[-54, -40, '#F2C14E'], [-20, -62, '#D6345A'], [16, -44, '#F28C28'], [50, -66, '#FFFFFF'], [36, -26, '#7B3FA0']].map(([x, y, f], k) => (<g key={k}><path d={`M${x} 0 L${x} ${y}`} stroke={LEAF} strokeWidth="3" />{Array.from({ length: 6 }).map((_, i) => { const a = (i * Math.PI) / 3; return <circle key={i} cx={x + Math.cos(a) * 8} cy={y + Math.sin(a) * 8} r="6" fill={f} />; })}<circle cx={x} cy={y} r="4.5" fill="#8C5A1E" /></g>))}</g>) },
  ferns: { w: 150, h: 120, draw: () => (<g>{[[-40, -110, -0.4], [0, -120, 0], [40, -100, 0.45]].map(([x, h, tilt], k) => (<g key={k} transform={`translate(${x} 0) rotate(${tilt * 30})`}><g className="fx-sway"><path d={`M0 0 Q4 ${h / 2} 0 ${h}`} stroke={LEAF} strokeWidth="3" fill="none" />{Array.from({ length: 8 }).map((_, i) => { const y = -12 - i * (Math.abs(h) / 9); const l = 22 - i * 2.2; return <path key={i} d={`M0 ${y} Q${-l * 0.6} ${y - 8} ${-l} ${y - 2} M0 ${y} Q${l * 0.6} ${y - 8} ${l} ${y - 2}`} stroke={LEAF_LIGHT} strokeWidth="4" strokeLinecap="round" fill="none" />; })}</g></g>))}</g>) },
  sapling: { w: 100, h: 120, draw: () => (<g><path d="M-44 0 Q0 -26 44 0 Z" fill="#6B4A2E" /><path d="M0 -12 Q-2 -60 2 -90" stroke={LEAF} strokeWidth="5" fill="none" /><path d="M2 -70 Q-34 -92 -40 -62 Q-14 -54 2 -70 Z M2 -88 Q34 -116 44 -86 Q18 -74 2 -88 Z" fill={LEAF_LIGHT} /></g>) },
  neem_branch: { w: 140, h: 130, draw: () => (<g className="fx-sway"><path d="M-60 0 Q-20 -60 50 -110" stroke={WOOD} strokeWidth="5" fill="none" />{Array.from({ length: 9 }).map((_, i) => { const t = (i + 1) / 10; const x = -60 + 110 * t; const y = -110 * t + Math.sin(t * 3) * 6; return <g key={i}><path d={`M${x} ${y} q-18 -4 -26 -18`} stroke={LEAF} strokeWidth="5" strokeLinecap="round" fill="none" /><path d={`M${x} ${y} q18 -12 22 -28`} stroke={LEAF_LIGHT} strokeWidth="5" strokeLinecap="round" fill="none" /></g>; })}{[[40, -96], [20, -84]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3" fill="#FFFFFF" />)}</g>) },
  banni_tree: { w: 190, h: 220, draw: () => (<g><path d="M-8 0 L-6 -110 Q-30 -150 -50 -160 M-6 -110 Q10 -150 40 -170 M-6 -120 L-4 -180" stroke={WOOD} strokeWidth="9" fill="none" strokeLinecap="round" />{[[-50, -170, 44], [40, -180, 48], [-4, -196, 50], [-70, -130, 30], [64, -134, 32]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? '#3E7D3A' : '#4D8F43'} opacity="0.95" />)}</g>) },
  bilva_leaves: { w: 120, h: 100, draw: () => (<g><path d="M-40 -20 L-40 -4 Q-40 6 -28 6 L-12 6 Q0 6 0 -4 L0 -20 Q-4 -36 -20 -36 Q-36 -36 -40 -20 Z" fill={BRASS} />{[[20, -40], [44, -58]].map(([x, y], k) => (<g key={k} transform={`translate(${x} ${y})`}><path d="M0 30 L0 0" stroke={LEAF} strokeWidth="3" /><ellipse cx="0" cy="-16" rx="8" ry="18" fill={LEAF} /><ellipse cx="-16" cy="-4" rx="7" ry="15" transform="rotate(-50 -16 -4)" fill={LEAF_LIGHT} /><ellipse cx="16" cy="-4" rx="7" ry="15" transform="rotate(50 16 -4)" fill={LEAF_LIGHT} /></g>))}</g>) },
  bodhi_leaf: { w: 120, h: 140, draw: () => (<g className="fx-sway"><path d="M0 0 L0 -20" stroke={WOOD} strokeWidth="4" /><path d="M0 -20 C-50 -30 -56 -96 0 -110 C56 -96 50 -30 0 -20 Z" fill="#5DA34A" /><path d="M0 -110 Q4 -124 2 -136" stroke="#5DA34A" strokeWidth="4" fill="none" /><path d="M0 -20 L0 -106 M0 -40 L-28 -62 M0 -40 L28 -62 M0 -64 L-24 -84 M0 -64 L24 -84" stroke="#3E7D3A" strokeWidth="2" fill="none" /></g>) },
  sugarcane_bundle: {
    w: 120, h: 240,
    draw: () => (
      <g>
        {[[-34, -6, '#5B2F4F'], [-14, -2, '#6E3B5E'], [6, 3, '#5B2F4F'], [26, 7, '#6E3B5E'], [44, 11, '#4F7A2E']].map(([x, lean, f], i) => (
          <g key={i} transform={`rotate(${lean} ${x} 0)`}>
            <rect x={x - 6} y="-206" width="12" height="206" rx="5" fill={f} />
            {[-40, -80, -120, -160].map((y) => <rect key={y} x={x - 7} y={y} width="14" height="4" fill="#3B1E33" opacity="0.6" />)}
            <path className="fx-sway" d={`M${x} -206 Q${x - 26} -232 ${x - 40} -226 M${x} -206 Q${x + 22} -236 ${x + 38} -232 M${x} -206 Q${x} -236 ${x + 6} -244`} stroke={LEAF_LIGHT} strokeWidth="5" strokeLinecap="round" fill="none" />
          </g>
        ))}
        <path d="M-44 -96 Q8 -84 56 -94" stroke="#F2B233" strokeWidth="6" fill="none" />
      </g>
    )
  },
  wheat_sheaf: { w: 130, h: 180, draw: () => (<g>{Array.from({ length: 9 }).map((_, i) => { const a = (i - 4) * 5; return <g key={i} transform={`rotate(${a} 0 -70)`}><path d="M0 0 L0 -140" stroke="#D9A441" strokeWidth="3" /><ellipse cx="0" cy="-152" rx="6" ry="16" fill="#E8B84E" /></g>; })}<path d="M-20 -70 Q0 -60 20 -70" stroke="#8C5E34" strokeWidth="7" fill="none" /></g>) },
  peacock_feather: { w: 90, h: 180, draw: () => (<g className="fx-sway"><path d="M0 0 Q6 -90 0 -170" stroke="#C9B37A" strokeWidth="3" fill="none" />{Array.from({ length: 14 }).map((_, i) => { const y = -40 - i * 9; return <path key={i} d={`M0 ${y} q-24 -6 -30 -20 M0 ${y} q24 -6 30 -20`} stroke="#2E8B57" strokeWidth="2" fill="none" opacity="0.8" />; })}<ellipse cx="0" cy="-156" rx="22" ry="28" fill="#2E8B57" /><ellipse cx="0" cy="-154" rx="14" ry="18" fill="#C99A2E" /><ellipse cx="0" cy="-152" rx="9" ry="12" fill="#1E5BA8" /><ellipse cx="0" cy="-150" rx="4" ry="6" fill="#0D2B4F" /></g>) },
  banana_plant: { w: 170, h: 230, draw: () => (<g><path d="M-10 0 L-6 -120 L6 -120 L10 0 Z" fill="#8DA453" />{[[-1, -110, -70, -170], [1, -120, 70, -186], [-1, -130, -40, -220], [1, -126, 50, -224], [0, -140, 6, -230]].map(([side, y, tx, ty], i) => (<path key={i} className="fx-sway" d={`M0 ${y} Q${tx * 0.5} ${ty + 10} ${tx} ${ty} Q${tx * 0.7} ${ty + 30} 0 ${y + 14} Z`} fill={i % 2 ? '#4E9F4C' : '#3E8E41'} />))}</g>) },
  blossom_tree: { w: 230, h: 240, draw: () => <RoundTree h={240} crown="#F4A7C0" trunk="#6B4423" dots="#E0567E" /> },
  maple_cluster: { w: 180, h: 160, draw: () => (<g><RoundTree x={-40} h={150} crown="#D9541E" trunk={WOOD} /><RoundTree x={46} h={120} crown="#E8A02B" trunk={WOOD} /></g>) }
};

function splitSign(text) {
  const words = text.split(/\s+/);
  const half = Math.ceil(text.length / 2);
  let a = '';
  let i = 0;
  while (i < words.length && (a + words[i]).length <= half + 4) { a = a ? `${a} ${words[i]}` : words[i]; i += 1; }
  const b = words.slice(i).join(' ');
  return b ? [a, b] : [a];
}

export const PROP_KEYS = Object.keys(PROPS);
