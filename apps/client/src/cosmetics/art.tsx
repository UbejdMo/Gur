import { useId } from 'react';
import type { ReactNode } from 'react';
import { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { EAGLE_HALF, KOSOVO_MAP, KOSOVO_STARS } from './flagPaths';

/**
 * The drawing kit of the designs: metals, gems, laurel, crowns, shields, the phoenix and the
 * motifs on backs, frames, bubbles, racks and tables. All SVG pieces (they go inside an <Svg>),
 * drawn about a centre point, so each design composes them at any size.
 *
 * Kosovo's map and stars and Albania's eagle are the supplied flags' own paths (flagPaths.ts),
 * placed and scaled, never redrawn.
 */

/** Ids for gradients that are unique on the page (an SVG's ids are global on the web). */
export function useSvgIds(): (name: string) => string {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (name: string) => `${name}${raw}`;
}

// ---------- colours ----------

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

/** `a` mixed towards `b` by `t` (0 to 1). */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const c = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}
export const lighter = (c: string, t: number) => mix(c, '#ffffff', t);
export const darker = (c: string, t: number) => mix(c, '#000000', t);

// ---------- metals ----------

export type Metal = 'gold' | 'silver' | 'copper' | 'bronze' | 'ember' | 'ruby' | 'darkGold';

/** The bands of light of each metal, top to bottom: polished, with a dark band and a bright rim. */
const METALS: Record<Metal, readonly string[]> = {
  gold: ['#FFF6CF', '#F4D27A', '#C9962F', '#8A5E14', '#E8C46A', '#FFF0B8'],
  darkGold: ['#E8C878', '#B8862C', '#6E4A12', '#3A2508', '#9A7024', '#D9B45A'],
  silver: ['#FFFFFF', '#DCE6F2', '#9FB0C6', '#5E7088', '#C6D3E2', '#F4F8FC'],
  copper: ['#FFE0CC', '#F0A07E', '#C25E3E', '#7A2C18', '#E08A66', '#FFD2B8'],
  bronze: ['#F6DDB0', '#C9975A', '#8A5A2A', '#4A2C12', '#B07E44', '#E8C890'],
  ember: ['#FFE6A8', '#FFAE3A', '#E0661E', '#7A2006', '#FF8A2A', '#FFD27A'],
  ruby: ['#FFB0B0', '#FF3A3A', '#B80E16', '#5A0006', '#E02020', '#FF8A8A'],
};

/** A metal as a gradient: across (`vertical` false) or down. */
export function MetalGradient({ id, metal, vertical = true }: { id: string; metal: Metal; vertical?: boolean }) {
  const bands = METALS[metal];
  return (
    <LinearGradient id={id} x1="0" y1="0" x2={vertical ? '0' : '1'} y2={vertical ? '1' : '0'}>
      {bands.map((c, i) => (
        <Stop key={i} offset={i / (bands.length - 1)} stopColor={c} />
      ))}
    </LinearGradient>
  );
}

/** A colour lit from the top-left: for gems, bubbles and panels. */
export function ShineGradient({ id, color, vertical = false }: { id: string; color: string; vertical?: boolean }) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2={vertical ? '0' : '1'} y2="1">
      <Stop offset="0" stopColor={lighter(color, 0.45)} />
      <Stop offset="0.45" stopColor={color} />
      <Stop offset="1" stopColor={darker(color, 0.45)} />
    </LinearGradient>
  );
}

// ---------- gems ----------

/** A cut gem seen from the front: a diamond with four lit facets, its table and a sparkle. */
export function Gem({
  cx,
  cy,
  w,
  h,
  color,
  setting = '#D9B45A',
}: {
  cx: number;
  cy: number;
  w: number;
  h: number;
  color: string;
  setting?: string | null;
}) {
  const top = [cx, cy - h / 2];
  const right = [cx + w / 2, cy];
  const bottom = [cx, cy + h / 2];
  const left = [cx - w / 2, cy];
  const tt = [cx, cy - h * 0.2];
  const tr = [cx + w * 0.2, cy];
  const tb = [cx, cy + h * 0.2];
  const tl = [cx - w * 0.2, cy];
  const p = (...pts: number[][]) => pts.map((q) => q.join(',')).join(' ');
  return (
    <G>
      <Polygon points={p(top, right, bottom, left)} fill={darker(color, 0.2)} />
      <Polygon points={p(top, tt, tl, left)} fill={lighter(color, 0.55)} />
      <Polygon points={p(top, right, tr, tt)} fill={lighter(color, 0.2)} />
      <Polygon points={p(right, bottom, tb, tr)} fill={darker(color, 0.45)} />
      <Polygon points={p(bottom, left, tl, tb)} fill={darker(color, 0.15)} />
      <Polygon points={p(tt, tr, tb, tl)} fill={lighter(color, 0.3)} />
      {setting && (
        <Polygon
          points={p(top, right, bottom, left)}
          fill="none"
          stroke={setting}
          strokeWidth={Math.max(0.6, w * 0.08)}
        />
      )}
      <Ellipse cx={cx - w * 0.1} cy={cy - h * 0.18} rx={w * 0.07} ry={h * 0.05} fill="#ffffff" opacity={0.85} />
    </G>
  );
}

/** A tall crystal (on the ends of a rack): six sides, lit on the left, a bright ridge. */
export function Crystal({ cx, cy, w, h, color }: { cx: number; cy: number; w: number; h: number; color: string }) {
  const t = cy - h / 2;
  const b = cy + h / 2;
  const s = h * 0.2;
  const p = (...pts: number[][]) => pts.map((q) => q.join(',')).join(' ');
  return (
    <G>
      <Polygon
        points={p([cx, t], [cx + w / 2, t + s], [cx + w / 2, b - s], [cx, b], [cx - w / 2, b - s], [cx - w / 2, t + s])}
        fill={color}
      />
      <Polygon points={p([cx, t], [cx, b], [cx - w / 2, b - s], [cx - w / 2, t + s])} fill={lighter(color, 0.35)} />
      <Polygon points={p([cx, t], [cx + w / 2, t + s], [cx + w * 0.15, cy])} fill={lighter(color, 0.6)} opacity={0.8} />
      <Polygon
        points={p([cx, b], [cx + w / 2, b - s], [cx + w / 2, t + s], [cx + w * 0.15, cy])}
        fill={darker(color, 0.35)}
      />
      <Path d={`M ${cx} ${t} L ${cx} ${b}`} stroke="#ffffff" strokeWidth={w * 0.05} opacity={0.6} />
    </G>
  );
}

// ---------- the motifs ----------

/** An eight-pointed star cut in facets, long points up, down and to the sides (Obsidian, Royal, Emerald). */
export function CompassStar({
  cx,
  cy,
  r,
  light,
  dark,
}: {
  cx: number;
  cy: number;
  r: number;
  light: string;
  dark: string;
}) {
  const points: ReactNode[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const len = k % 2 === 0 ? r : r * 0.58;
    const inner = r * (k % 2 === 0 ? 0.2 : 0.16);
    const tip = [cx + len * Math.cos(a), cy + len * Math.sin(a)];
    const l = [cx + inner * Math.cos(a - Math.PI / 8), cy + inner * Math.sin(a - Math.PI / 8)];
    const rr = [cx + inner * Math.cos(a + Math.PI / 8), cy + inner * Math.sin(a + Math.PI / 8)];
    const p = (...pts: number[][]) => pts.map((q) => q.join(',')).join(' ');
    points.push(
      <G key={k}>
        <Polygon points={p([cx, cy], l, tip)} fill={k % 2 === 0 ? light : mix(light, dark, 0.3)} />
        <Polygon points={p([cx, cy], tip, rr)} fill={k % 2 === 0 ? dark : mix(dark, light, 0.2)} />
      </G>,
    );
  }
  return (
    <G>
      {/* the short points under the long ones */}
      {points.filter((_, k) => k % 2 === 1)}
      {points.filter((_, k) => k % 2 === 0)}
      <Circle cx={cx} cy={cy} r={r * 0.09} fill={light} />
    </G>
  );
}

/** Thin rays from the centre (behind the eagle, the emerald star). */
export function Rays({
  cx,
  cy,
  r,
  color,
  count = 28,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
  count?: number;
}) {
  const rays: ReactNode[] = [];
  for (let k = 0; k < count; k++) {
    const a = (k * 2 * Math.PI) / count;
    const da = Math.PI / count / 2.2;
    const p = [
      [cx, cy],
      [cx + r * Math.cos(a - da), cy + r * Math.sin(a - da)],
      [cx + r * Math.cos(a + da), cy + r * Math.sin(a + da)],
    ]
      .map((q) => q.join(','))
      .join(' ');
    rays.push(<Polygon key={k} points={p} fill={color} opacity={k % 2 === 0 ? 0.55 : 0.25} />);
  }
  return <G>{rays}</G>;
}

/** A flower of eight pointed petals with small diamonds between them (Emerald Felt, Sunset Coral). */
export function Flower({
  cx,
  cy,
  r,
  color,
  accent,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
  accent: string;
}) {
  const petal = `M 0 0 C ${r * 0.22} ${-r * 0.3} ${r * 0.22} ${-r * 0.72} 0 ${-r} C ${-r * 0.22} ${-r * 0.72} ${-r * 0.22} ${-r * 0.3} 0 0 Z`;
  return (
    <G>
      {Array.from({ length: 8 }, (_, k) => (
        <G key={k} transform={`translate(${cx}, ${cy}) rotate(${k * 45})`}>
          <Path d={petal} fill={color} />
          <Path d={`M 0 ${-r * 0.18} L 0 ${-r * 0.8}`} stroke={accent} strokeWidth={r * 0.04} opacity={0.6} />
        </G>
      ))}
      {Array.from({ length: 8 }, (_, k) => (
        <G key={`d${k}`} transform={`translate(${cx}, ${cy}) rotate(${k * 45 + 22.5})`}>
          <Polygon
            points={`0,${-r * 0.5} ${r * 0.07},${-r * 0.6} 0,${-r * 0.7} ${-r * 0.07},${-r * 0.6}`}
            fill={accent}
          />
        </G>
      ))}
      <Circle cx={cx} cy={cy} r={r * 0.17} fill={accent} />
      <Circle cx={cx} cy={cy} r={r * 0.09} fill={color} />
    </G>
  );
}

/** A six-armed snowflake with branches, a hexagon at its heart (Arctic Blue). */
export function Snowflake({
  cx,
  cy,
  r,
  color,
  accent,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
  accent: string;
}) {
  const s = r / 44;
  const arm = `M 0 -6 L 0 -44 M 0 -16 L -9 -25 M 0 -16 L 9 -25 M 0 -28 L -8 -36 M 0 -28 L 8 -36 M 0 -38 L -4 -42 M 0 -38 L 4 -42`;
  return (
    <G transform={`translate(${cx}, ${cy}) scale(${s})`}>
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <G key={angle} transform={`rotate(${angle})`}>
          <Path d={arm} stroke={color} strokeWidth={5} strokeLinecap="round" fill="none" />
          <Polygon points="0,-44 3,-48 0,-52 -3,-48" fill={color} />
        </G>
      ))}
      <Polygon points="0,-10 8.7,-5 8.7,5 0,10 -8.7,5 -8.7,-5" fill={accent} stroke={color} strokeWidth={2} />
    </G>
  );
}

/** A rising sun: a half disc over a line, with rays (Sunset Coral's bubble and rack). */
export function Sun({
  cx,
  cy,
  r,
  color,
  accent,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
  accent: string;
}) {
  return (
    <G>
      {Array.from({ length: 7 }, (_, k) => {
        const a = Math.PI + (k + 0.5) * (Math.PI / 7);
        return (
          <Path
            key={k}
            d={`M ${cx + r * 0.62 * Math.cos(a)} ${cy + r * 0.62 * Math.sin(a)} L ${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`}
            stroke={color}
            strokeWidth={r * 0.12}
            strokeLinecap="round"
          />
        );
      })}
      <Path d={`M ${cx - r * 0.48} ${cy} A ${r * 0.48} ${r * 0.48} 0 0 1 ${cx + r * 0.48} ${cy} Z`} fill={color} />
      <Path
        d={`M ${cx - r} ${cy + r * 0.14} L ${cx + r} ${cy + r * 0.14}`}
        stroke={accent}
        strokeWidth={r * 0.1}
        strokeLinecap="round"
      />
      <Path
        d={`M ${cx - r * 0.6} ${cy + r * 0.34} L ${cx + r * 0.6} ${cy + r * 0.34}`}
        stroke={accent}
        strokeWidth={r * 0.08}
        strokeLinecap="round"
      />
    </G>
  );
}

/** A four-way fleur: four lily points round a diamond (Walnut Plus). */
export function Fleur({
  cx,
  cy,
  r,
  color,
  accent,
}: {
  cx: number;
  cy: number;
  r: number;
  color: string;
  accent: string;
}) {
  const point = `M 0 ${-r * 0.16} C ${r * 0.2} ${-r * 0.36} ${r * 0.16} ${-r * 0.7} 0 ${-r} C ${-r * 0.16} ${-r * 0.7} ${-r * 0.2} ${-r * 0.36} 0 ${-r * 0.16} Z`;
  const curl = `M 0 ${-r * 0.2} C ${r * 0.18} ${-r * 0.2} ${r * 0.34} ${-r * 0.3} ${r * 0.36} ${-r * 0.48} C ${r * 0.24} ${-r * 0.42} ${r * 0.12} ${-r * 0.36} 0 ${-r * 0.3} Z`;
  return (
    <G>
      {[0, 90, 180, 270].map((angle) => (
        <G key={angle} transform={`translate(${cx}, ${cy}) rotate(${angle})`}>
          <Path d={point} fill={color} />
          <Path d={curl} fill={color} opacity={0.85} />
          <Path d={curl} fill={color} opacity={0.85} transform="scale(-1, 1)" />
        </G>
      ))}
      <Polygon
        points={`${cx},${cy - r * 0.2} ${cx + r * 0.2},${cy} ${cx},${cy + r * 0.2} ${cx - r * 0.2},${cy}`}
        fill={accent}
        stroke={color}
        strokeWidth={r * 0.04}
      />
    </G>
  );
}

/** A phoenix rising, wings spread, tail of flames (Inferno Onyx). `id` names its gradients. */
export function Phoenix({ cx, cy, size, id }: { cx: number; cy: number; size: number; id: (n: string) => string }) {
  const s = size / 100;
  const wing =
    'M 5 -8 C 14 -24 28 -36 47 -42 C 41 -35 44 -31 37 -26 C 44 -24 41 -19 34 -15 C 40 -12 35 -7 28 -5 C 31 -1 25 1 19 1 C 16 5 11 6 6 4 Z';
  const feathers = 'M 10 -10 C 20 -20 30 -28 42 -36 M 12 -6 C 22 -12 30 -18 36 -22 M 13 -2 C 20 -6 26 -10 30 -12';
  const tail = 'M -6 14 C -14 26 -9 36 -17 48 C -5 41 -3 33 0 25 C 3 33 5 41 17 48 C 9 36 14 26 6 14 Z';
  return (
    <G transform={`translate(${cx}, ${cy}) scale(${s})`}>
      <Defs>
        <LinearGradient id={id('phx')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFE08A" />
          <Stop offset="0.4" stopColor="#FF9A2A" />
          <Stop offset="1" stopColor="#C2300A" />
        </LinearGradient>
      </Defs>
      <Path d={wing} fill={`url(#${id('phx')})`} />
      <Path d={wing} fill={`url(#${id('phx')})`} transform="scale(-1, 1)" />
      <Path d={feathers} stroke="#7A1E04" strokeWidth={1.2} fill="none" opacity={0.6} />
      <Path d={feathers} stroke="#7A1E04" strokeWidth={1.2} fill="none" opacity={0.6} transform="scale(-1, 1)" />
      <Path d={tail} fill={`url(#${id('phx')})`} />
      {/* body and head */}
      <Path d="M 0 -20 C 7 -14 8 4 4 16 L 0 22 L -4 16 C -8 4 -7 -14 0 -20 Z" fill="#FFB347" />
      <Circle cx={0} cy={-24} r={5.5} fill="#FFC85A" />
      <Path d="M 0 -21 L 3.5 -17 L 0 -18.5 Z" fill="#7A1E04" />
      <Path d="M -2 -28 C -6 -36 -2 -40 0 -44 C 2 -40 6 -36 2 -28 Z" fill="#FF8A2A" />
      <Circle cx={-1.8} cy={-25} r={0.9} fill="#3A0A00" />
    </G>
  );
}

/** A flame (Inferno Onyx's crest and rack). */
export function Flame({ cx, cy, h, id }: { cx: number; cy: number; h: number; id: (n: string) => string }) {
  const s = h / 120;
  return (
    <G transform={`translate(${cx}, ${cy}) scale(${s})`}>
      <Defs>
        <LinearGradient id={id('flm')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFE9A8" />
          <Stop offset="0.45" stopColor="#FF8A2A" />
          <Stop offset="1" stopColor="#C2300A" />
        </LinearGradient>
      </Defs>
      <Path
        d="M 0 -58 C 10 -36 34 -26 34 8 C 34 34 18 54 0 56 C -18 54 -34 34 -34 8 C -34 -12 -20 -22 -14 -36 C -10 -22 -4 -18 0 -14 C 4 -28 -2 -42 0 -58 Z"
        fill={`url(#${id('flm')})`}
      />
      <Path
        d="M 0 -6 C 8 6 18 14 18 28 C 18 42 10 50 0 50 C -10 50 -18 42 -18 28 C -18 18 -10 12 -6 2 C -2 10 2 12 4 14 C 6 6 2 0 0 -6 Z"
        fill="#FFE08A"
      />
    </G>
  );
}

/** A four-pointed sparkle. */
export function Sparkle({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  const d = `M ${cx} ${cy - r} C ${cx + r * 0.12} ${cy - r * 0.2} ${cx + r * 0.2} ${cy - r * 0.12} ${cx + r} ${cy} C ${cx + r * 0.2} ${cy + r * 0.12} ${cx + r * 0.12} ${cy + r * 0.2} ${cx} ${cy + r} C ${cx - r * 0.12} ${cy + r * 0.2} ${cx - r * 0.2} ${cy + r * 0.12} ${cx - r} ${cy} C ${cx - r * 0.2} ${cy - r * 0.12} ${cx - r * 0.12} ${cy - r * 0.2} ${cx} ${cy - r} Z`;
  return <Path d={d} fill={color} />;
}

/** A crown with five points, pearls on them and stones on its band. */
export function Crown({
  cx,
  cy,
  w,
  fill,
  stone = '#C8102E',
}: {
  cx: number;
  cy: number;
  w: number;
  fill: string;
  stone?: string;
}) {
  const s = w / 100;
  return (
    <G transform={`translate(${cx}, ${cy}) scale(${s})`}>
      <Path
        d="M -40 12 L -48 -16 L -30 -2 L -22 -24 L -10 -4 L 0 -32 L 10 -4 L 22 -24 L 30 -2 L 48 -16 L 40 12 Z"
        fill={fill}
        stroke="#5A3A0A"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path d="M -40 12 L 40 12 L 37 26 L -37 26 Z" fill={fill} stroke="#5A3A0A" strokeWidth={2} />
      {(
        [
          [-48, -16],
          [-22, -24],
          [0, -32],
          [22, -24],
          [48, -16],
        ] as [number, number][]
      ).map(([x, y]) => (
        <Circle key={x} cx={x} cy={y} r={4.5} fill="#FFF6DA" stroke="#5A3A0A" strokeWidth={1.2} />
      ))}
      <Ellipse cx={0} cy={19} rx={6} ry={4.5} fill={stone} stroke="#5A3A0A" strokeWidth={1} />
      <Circle cx={-22} cy={19} r={3} fill="#1F6FD0" />
      <Circle cx={22} cy={19} r={3} fill="#1FB86E" />
    </G>
  );
}

/** A heater shield, gold-edged, with what it carries inside. `w` wide, centred on (cx, cy). */
export function Shield({
  cx,
  cy,
  w,
  fill,
  rim,
  children,
}: {
  cx: number;
  cy: number;
  w: number;
  fill: string;
  rim: string;
  children?: ReactNode;
}) {
  const s = w / 64;
  return (
    <G transform={`translate(${cx}, ${cy}) scale(${s})`}>
      <Path
        d="M -30 -32 L 30 -32 L 30 2 C 30 22 14 34 0 42 C -14 34 -30 22 -30 2 Z"
        fill={fill}
        stroke={rim}
        strokeWidth={4.5}
        strokeLinejoin="round"
      />
      {children}
    </G>
  );
}

/** Kosovo's map and six stars from the flag, `w` wide, centred on (cx, cy). */
export function KosovoGlyph({
  cx,
  cy,
  w,
  map,
  stars,
}: {
  cx: number;
  cy: number;
  w: number;
  map: string;
  stars: string;
}) {
  const box = { x: 182.9, y: 85.8, w: 474.2, h: 430.2 };
  const s = w / box.w;
  return (
    <G
      transform={`translate(${cx - (box.w * s) / 2}, ${cy - (box.h * s) / 2}) scale(${s}) translate(${-box.x}, ${-box.y})`}
    >
      <Path d={KOSOVO_MAP} fill={map} />
      <G fill={stars}>
        {KOSOVO_STARS.map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    </G>
  );
}

/** Albania's double-headed eagle from the flag, `w` wide, centred on (cx, cy). */
export function EagleGlyph({ cx, cy, w, color }: { cx: number; cy: number; w: number; color: string }) {
  const box = { x: 207.1, y: 97.2, w: 285.8, h: 305.6 };
  const s = w / box.w;
  return (
    <G
      transform={`translate(${cx - (box.w * s) / 2}, ${cy - (box.h * s) / 2}) scale(${s}) translate(${-box.x}, ${-box.y})`}
    >
      <Path d={EAGLE_HALF} fill={color} />
      <Path d={EAGLE_HALF} fill={color} transform="matrix(-1, 0, 0, 1, 700, 0)" />
    </G>
  );
}

// ---------- laurel ----------

/**
 * A laurel wreath round a circle: two branches from the bottom up the sides, leaves alternately
 * out and in, ending near the top. `fill` is a paint (a colour or a gradient url).
 */
export function Laurel({
  cx,
  cy,
  r,
  leaf,
  fill,
  stroke,
  count = 9,
  from = 104,
  to = 248,
}: {
  cx: number;
  cy: number;
  r: number;
  leaf: number;
  fill: string;
  stroke: string;
  count?: number;
  from?: number;
  to?: number;
}) {
  const shape = `M 0 0 C ${leaf * 0.3} ${-leaf * 0.34} ${leaf * 0.72} ${-leaf * 0.34} ${leaf} 0 C ${leaf * 0.72} ${leaf * 0.34} ${leaf * 0.3} ${leaf * 0.34} 0 0 Z`;
  const leaves: ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    const deg = from + ((to - from) * i) / (count - 1);
    const a = (deg * Math.PI) / 180;
    // along the branch: upwards on the left side, so the tangent turns with the angle
    const tangent = deg + 90;
    for (const side of [-1, 1]) {
      const off = side * leaf * 0.18;
      const x = cx + (r + off) * Math.cos(a);
      const y = cy + (r + off) * Math.sin(a);
      leaves.push(
        <Path
          key={`${i}${side}`}
          d={shape}
          fill={fill}
          stroke={stroke}
          strokeWidth={leaf * 0.05}
          transform={`translate(${x}, ${y}) rotate(${tangent + side * -38})`}
        />,
      );
    }
  }
  const a0 = (from * Math.PI) / 180;
  const a1 = (to * Math.PI) / 180;
  const stem = `M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`;
  const branch = (
    <G>
      <Path d={stem} stroke={stroke} strokeWidth={leaf * 0.09} fill="none" />
      {leaves}
    </G>
  );
  return (
    <G>
      {branch}
      <G transform={`translate(${2 * cx}, 0) scale(-1, 1)`}>{branch}</G>
    </G>
  );
}

// ---------- frames on backs ----------

/**
 * A card back's frame: an outer line and an inner one with cut corners, small diamonds in the
 * corners. `paint` is the metal or colour.
 */
export function BackFrame({ w, h, paint, thin }: { w: number; h: number; paint: string; thin?: boolean }) {
  const o = w * 0.06;
  const i = w * 0.12;
  const c = w * 0.07;
  const inner = `M ${i + c} ${i} L ${w - i - c} ${i} A ${c} ${c} 0 0 0 ${w - i} ${i + c} L ${w - i} ${h - i - c} A ${c} ${c} 0 0 0 ${w - i - c} ${h - i} L ${i + c} ${h - i} A ${c} ${c} 0 0 0 ${i} ${h - i - c} L ${i} ${i + c} A ${c} ${c} 0 0 0 ${i + c} ${i} Z`;
  const d = w * 0.035;
  const corners: [number, number][] = [
    [i, i],
    [w - i, i],
    [w - i, h - i],
    [i, h - i],
  ];
  return (
    <G>
      <Rect
        x={o}
        y={o}
        width={w - 2 * o}
        height={h - 2 * o}
        rx={w * 0.04}
        fill="none"
        stroke={paint}
        strokeWidth={w * (thin ? 0.018 : 0.028)}
      />
      <Path d={inner} fill="none" stroke={paint} strokeWidth={w * 0.012} opacity={0.85} />
      {corners.map(([x, y]) => (
        <Polygon key={`${x}${y}`} points={`${x},${y - d} ${x + d},${y} ${x},${y + d} ${x - d},${y}`} fill={paint} />
      ))}
    </G>
  );
}

/** A soft radial glow (behind a motif). */
export function Glow({
  id,
  cx,
  cy,
  r,
  color,
  strength = 0.55,
}: {
  id: string;
  cx: number;
  cy: number;
  r: number;
  color: string;
  strength?: number;
}) {
  return (
    <G>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={strength} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={cx} cy={cy} r={r} fill={`url(#${id})`} />
    </G>
  );
}
