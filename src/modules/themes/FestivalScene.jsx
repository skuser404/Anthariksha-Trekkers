/**
 * FestivalSceneArt — composes one festival recipe (src/lib/festivalDesigns.js)
 * into a single original SVG illustration: sky → sun/moon → far ridges →
 * middle ground → ground → strung garland → festival props.
 *
 * mode 'background' — full-bleed art behind the hero text (scene 1600 × 700).
 *   split:     props on the right, anchored to the right edge
 *   centered:  props in two groups either side of the centred text
 *   panorama:  smaller props spread along the bottom, text across the top
 * mode 'stage' — phones and tablets: the props in one compact row, drawn
 *   below the text in a cropped window of the same scene.
 *
 * Decorative only: aria-hidden, no text a screen reader needs.
 */
import { useId } from 'react';
import { idPrefix } from './festival/shared.js';
import { CelestialLayer, FarLayer, GroundLayer, MidLayer, SkyLayer } from './festival/layers.jsx';
import { STAGE_TOP_Y, skyOf } from './festival/sceneColours.js';
import { PROPS } from './festival/props.jsx';
import { SceneGarland } from './festival/ornaments.jsx';

const GROUND_Y = 640;
const SNOWY_MIDS = ['pine_forest_snow', 'frozen_lake', 'glacier_moraine', 'base_camp'];

// Where props may stand for each layout: [regions[x0, x1]], tallest allowed height.
const PLACEMENT = {
  split: { regions: [[890, 1510]], maxH: 300 },
  centered: { regions: [[50, 390], [1210, 1550]], maxH: 250 },
  panorama: { regions: [[90, 560], [1040, 1510]], maxH: 190 },
  stage: { regions: [[430, 1170]], maxH: 300 }
};

// Where the hero text can sit over a wide scene (scene x, from the measured
// text column at 1280–1920px). The middle ground fades out there, so text only
// ever lies over sky, far ridges and ground: the colours sceneColours.js checks.
const TEXT_ZONE = {
  split: [[790, '#000'], [900, '#FFF']],
  centered: [[380, '#FFF'], [410, '#000'], [1190, '#000'], [1220, '#FFF']]
};

// Stage window: x 240–1360 (centred on the props row), y from STAGE_TOP_Y down.
export const STAGE_VIEWBOX = `240 ${STAGE_TOP_Y} 1120 ${700 - STAGE_TOP_Y}`;

/**
 * Positions the recipe's props for a layout. Deterministic; unknown prop keys
 * are skipped. Returns [{ key, x, y, s }] in draw order (back to front).
 */
export function placeProps(keys, layout) {
  const plan = PLACEMENT[layout] || PLACEMENT.split;
  const list = (Array.isArray(keys) ? keys : []).filter((k) => PROPS[k]);
  if (!list.length) return [];
  const groups = plan.regions.length === 1
    ? [list]
    : [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))];
  const placed = [];
  groups.forEach((group, gi) => {
    if (!group.length) return;
    const [x0, x1] = plan.regions[gi];
    const width = x1 - x0;
    const specs = group.map((k) => PROPS[k]);
    const overlap = 14;
    const sumW = specs.reduce((a, p) => a + p.w, 0) - overlap * (group.length - 1);
    const maxH = Math.max(...specs.map((p) => p.h));
    const s = Math.min(1.15, plan.maxH / maxH, width / Math.max(sumW, 1));
    const total = sumW * s;
    let cursor = x0 + (width - total) / 2;
    group.forEach((k, i) => {
      const p = specs[i];
      const w = p.w * s;
      const depth = layout === 'panorama' ? 0 : (i % 2) * 12;
      placed.push({ key: k, x: Math.round(cursor + w / 2), y: GROUND_Y + depth, s: Math.round(s * 1000) / 1000, h: p.h * s });
      cursor += w - overlap * s;
    });
  });
  // Tall props behind, nearer (lower) props in front.
  return placed
    .sort((a, b) => (a.y - b.y) || (b.h - a.h))
    .map(({ key, x, y, s }) => ({ key, x, y, s }));
}

export function sceneIsSnowy(scene) {
  return Boolean(scene) && (scene.ground === 'snow_drifts' || SNOWY_MIDS.includes(scene.mid));
}

export default function FestivalSceneArt({ design, layout = 'split', mode = 'background', palette, sign = '', className = '' }) {
  const id = idPrefix(useId());
  if (!design || !design.scene) return null;
  const { scene } = design;
  const sky = skyOf(scene.sky);
  const stage = mode === 'stage';
  const where = stage ? 'stage' : (PLACEMENT[layout] ? layout : 'split');
  const c = { id, night: sky.night, snowy: sceneIsSnowy(scene), pal: palette || design.palette, sign };
  const placed = placeProps(scene.props, where);
  // The sun/moon sit lower than the top edge so wide, short screens keep them.
  const celestial = stage ? 'translate(-260 220)' : 'translate(0 96)';
  const zone = stage ? null : TEXT_ZONE[where] || null;
  return (
    <svg
      className={className}
      viewBox={stage ? STAGE_VIEWBOX : '0 0 1600 700'}
      preserveAspectRatio={!stage && where === 'split' ? 'xMaxYMax slice' : 'xMidYMax slice'}
      aria-hidden="true"
      focusable="false"
      data-festival-scene={mode}
      data-scene-layout={where}
    >
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#FFE7A3" stopOpacity="0.9" />
          <stop offset="0.45" stopColor="#FFC75A" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FFB347" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-moonglow`}>
          <stop offset="0" stopColor="#FFF8DC" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#FFF1C4" stopOpacity="0.16" />
          <stop offset="1" stopColor="#FFF1C4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-sunglow`}>
          <stop offset="0" stopColor="#FFF3C2" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#FFD27A" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FFB347" stopOpacity="0" />
        </radialGradient>
        {zone && (
          <linearGradient id={`${id}-midfade`} x1="0" y1="0" x2="1600" y2="0" gradientUnits="userSpaceOnUse">
            {zone.map(([x, colour]) => <stop key={x} offset={x / 1600} stopColor={colour} />)}
          </linearGradient>
        )}
        {zone && (
          <mask id={`${id}-midmask`} maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="700">
            <rect x="0" y="0" width="1600" height="700" fill={`url(#${id}-midfade)`} />
          </mask>
        )}
      </defs>
      <SkyLayer skyKey={scene.sky} id={id} />
      <g transform={celestial}>
        <CelestialLayer kind={scene.celestial} layout={where === 'stage' ? 'split' : where} id={id} skyKey={scene.sky} />
      </g>
      <FarLayer kind={scene.far} skyKey={scene.sky} id={id} />
      <g mask={zone ? `url(#${id}-midmask)` : undefined}>
        <MidLayer kind={scene.mid} skyKey={scene.sky} />
      </g>
      <GroundLayer kind={scene.ground} skyKey={scene.sky} />
      <SceneGarland kind={scene.overlay} layout={where} c={c} />
      <g data-scene-props={placed.map((p) => p.key).join(' ')}>
        {placed.map((p) => (
          <g key={p.key} transform={`translate(${p.x} ${p.y}) scale(${p.s})`}>
            {PROPS[p.key].draw(c)}
          </g>
        ))}
      </g>
    </svg>
  );
}
