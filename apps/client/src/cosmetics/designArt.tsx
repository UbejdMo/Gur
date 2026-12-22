import { useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { piecesOf } from './boardArt';
import type { BoardPieces, Design, Sprite } from './boardArt';
import { emblems } from './carved';
import { Eagle, KosovoEmblem } from './emblems';

/**
 * How each design is dressed, after its design board: the pictures cut from the board
 * (boardArt.ts) and what the code draws round them: the frame's light, the chat bubble, the sides
 * of a coin design's rack, what lies in the middle of the table, and the chat's background. The
 * racks' wood and carving are in carved.ts. Classic keeps the game's own look and has none of this.
 */

/** A gold (or another metal) as three colours: its light, its body, its shade. */
type Metal = readonly [string, string, string];

const GOLD: Metal = ['#FFF1B8', '#E2B54E', '#8F6418'];

export type BubbleArt = {
  /** The bubble's colour, top to bottom. */
  fill: readonly [string, string];
  /** Its border, and the thin rim outside it (a coin bubble's cream edge). */
  border: string | Metal;
  rim: string | null;
  text: string;
  glow: string | null;
  /** Its corners: round (boards 1 and 3) or cut (board 2). */
  corners: 'round' | 'cut';
  /** What it carries: its glyph at the end, its glyph or its flag at the start, sparkles. */
  glyph: 'end' | 'lead' | null;
  flag: 'kosovo' | 'eagle' | null;
  sparkles: boolean;
  /** Premium I writes in a slanted serif. */
  italic: boolean;
};

/** A coin design's painted sides: their colour, the fine lines on them, the metal round them. */
export type RackArt = { cap: readonly [string, string, string]; capLine: string; metal: Metal };

export type DesignArt = {
  id: Design;
  pieces: BoardPieces;
  /** Kosovo's and Albania's designs carry their flag's emblem, drawn from the flag. */
  flag: 'kosovo' | 'eagle' | null;
  /** The chat at the table: its background, from the top left to the bottom right. */
  chat: readonly [string, string];
  /** The light round the avatar frame, or none. */
  frameGlow: string | null;
  bubble: BubbleArt;
  /** The sides of a coin design's rack; a premium one's are carved posts (carved.ts). */
  rack: RackArt | null;
};

const coinBubble = (fill: readonly [string, string], border: string, rim: string, text: string): BubbleArt => ({
  fill,
  border,
  rim,
  text,
  glow: null,
  corners: 'round',
  glyph: 'end',
  flag: null,
  sparkles: false,
  italic: false,
});

const ART_SPEC: Record<Design, Omit<DesignArt, 'id' | 'pieces'>> = {
  emeraldFelt: {
    flag: null,
    chat: ['#144228', '#091C11'],
    frameGlow: null,
    bubble: coinBubble(['#FFF8E6', '#F2E3BF'], '#1D5A36', '#F6E7BE', '#1B2A1F'),
    rack: { cap: ['#3A7A55', '#245134', '#143322'], capLine: '#D9B45A', metal: GOLD },
  },
  arcticBlue: {
    flag: null,
    chat: ['#1D508B', '#0D2540'],
    frameGlow: 'rgba(80, 160, 255, 0.55)',
    bubble: { ...coinBubble(['#FFFFFF', '#E6EFF9'], '#2C7BD6', '#FFFFFF', '#12305A'), glow: 'rgba(90, 170, 255, 0.4)' },
    rack: {
      cap: ['#FFFFFF', '#E6E8EB', '#BFC8D2'],
      capLine: '#2C7BD6',
      metal: ['#FFFFFF', '#D8DEE6', '#8E9AAA'],
    },
  },
  sunsetCoral: {
    flag: null,
    chat: ['#7E2619', '#3A110B'],
    frameGlow: null,
    bubble: coinBubble(['#FFF7EA', '#F8E4C8'], '#C23A26', '#F7E2C2', '#3A1610'),
    rack: { cap: ['#D9563A', '#B73019', '#7E1E0E'], capLine: '#E8B54A', metal: GOLD },
  },
  walnutPlus: {
    flag: null,
    chat: ['#5A3B19', '#291B0B'],
    frameGlow: null,
    bubble: coinBubble(['#FBF1DA', '#EDD7AC'], '#8A5A26', '#E8C98C', '#2E1C0C'),
    rack: { cap: ['#6E4426', '#512E11', '#2E1808'], capLine: '#D9B45A', metal: GOLD },
  },
  kosovoDiamond: {
    flag: 'kosovo',
    chat: ['#16347C', '#081A42'],
    frameGlow: 'rgba(80, 150, 255, 0.45)',
    bubble: {
      fill: ['#2F66D4', '#0C2A7A'],
      border: GOLD,
      rim: null,
      text: '#FFFFFF',
      glow: 'rgba(80, 140, 255, 0.55)',
      corners: 'cut',
      glyph: null,
      flag: 'kosovo',
      sparkles: true,
      italic: true,
    },
    rack: null,
  },
  eagleDiamond: {
    flag: 'eagle',
    chat: ['#5E0F15', '#220507'],
    frameGlow: 'rgba(255, 60, 40, 0.45)',
    bubble: {
      fill: ['#300707', '#060101'],
      border: ['#FFE08A', '#FF6A1E', '#B81A06'],
      rim: null,
      text: '#FFF4EE',
      glow: 'rgba(255, 90, 30, 0.8)',
      corners: 'cut',
      glyph: null,
      flag: 'eagle',
      sparkles: false,
      italic: true,
    },
    rack: null,
  },
  obsidianElite: {
    flag: null,
    chat: ['#262422', '#0A0908'],
    frameGlow: null,
    bubble: {
      fill: ['#1E1E1E', '#050505'],
      border: GOLD,
      rim: null,
      text: '#F6EEDD',
      glow: 'rgba(226, 190, 106, 0.35)',
      corners: 'cut',
      glyph: 'lead',
      flag: null,
      sparkles: false,
      italic: true,
    },
    rack: null,
  },
  royalGoldLuxe: {
    flag: null,
    chat: ['#5E4519', '#2A1E0A'],
    frameGlow: 'rgba(255, 210, 120, 0.45)',
    bubble: {
      fill: ['#F8DE8A', '#C9962E'],
      border: '#FFF1C4',
      rim: null,
      text: '#3A2608',
      glow: 'rgba(255, 210, 120, 0.55)',
      corners: 'round',
      glyph: null,
      flag: null,
      sparkles: false,
      italic: false,
    },
    rack: null,
  },
  emeraldRoyal: {
    flag: null,
    chat: ['#0E4A31', '#041D12'],
    frameGlow: 'rgba(63, 208, 138, 0.4)',
    bubble: {
      fill: ['#46A473', '#1D6B44'],
      border: GOLD,
      rim: null,
      text: '#F4FFF8',
      glow: 'rgba(63, 208, 138, 0.45)',
      corners: 'round',
      glyph: null,
      flag: null,
      sparkles: false,
      italic: false,
    },
    rack: null,
  },
  infernoOnyx: {
    flag: null,
    chat: ['#3A241A', '#120C0A'],
    frameGlow: 'rgba(255, 110, 20, 0.55)',
    bubble: {
      fill: ['#F7A24A', '#D25E18'],
      border: ['#FFE6A8', '#FFAE3A', '#B84A0E'],
      rim: null,
      text: '#FFFFFF',
      glow: 'rgba(255, 120, 30, 0.65)',
      corners: 'round',
      glyph: null,
      flag: null,
      sparkles: false,
      italic: false,
    },
    rack: null,
  },
};

/** A design's dress, or none for Classic and anything unknown. */
export function artOf(design: string | null | undefined): DesignArt | null {
  const p = piecesOf(design);
  return p ? { id: design as Design, pieces: p, ...ART_SPEC[design as Design] } : null;
}

/** Ids for gradients that are unique on the page (an SVG's ids are global on the web). */
export function useSvgIds(): (name: string) => string {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (name: string) => `${name}${raw}`;
}

/** A metal as a gradient's stops, polished: light, body, shade, and a bright rim at the end. */
function metalStops(metal: Metal) {
  return [
    <Stop key="0" offset="0" stopColor={metal[0]} />,
    <Stop key="1" offset="0.35" stopColor={metal[1]} />,
    <Stop key="2" offset="0.7" stopColor={metal[2]} />,
    <Stop key="3" offset="1" stopColor={metal[1]} />,
  ];
}

/** A piece of the board, `width` wide (its height follows), maybe mirrored. */
export function SpriteImage({
  sprite,
  width,
  mirror,
  style,
}: {
  sprite: Sprite;
  width: number;
  mirror?: boolean;
  style?: object;
}) {
  return (
    <Image
      source={sprite.source}
      style={[{ width, height: (width * sprite.h) / sprite.w }, mirror && { transform: [{ scaleX: -1 }] }, style]}
      resizeMode="stretch"
      accessibilityIgnoresInvertColors
    />
  );
}

// ---------- avatar frames ----------

/**
 * Where a frame sits round a picture `size` wide: the picture fills the frame's hole (a round
 * hole by its width, the ring covering the rest), the frame reaching out round it.
 */
export function frameBox(art: DesignArt, size: number) {
  const f = art.pieces.frame;
  const s = size / (f.round ? f.hole.w : Math.max(f.hole.w, f.hole.h));
  return {
    left: size / 2 - (f.hole.x + f.hole.w / 2) * s,
    top: size / 2 - (f.hole.y + f.hole.h / 2) * s,
    width: f.w * s,
    height: f.h * s,
  };
}

/** The picture's corner inside a frame: round in a ring, softly square in a band. */
export function frameRadius(art: DesignArt, size: number): number {
  return art.pieces.frame.round ? size / 2 : size * 0.14;
}

/** How far a design's frame reaches past a picture `size` wide, to its right and below it (0 without a frame). */
export function frameReach(design: string | null | undefined, size: number): { right: number; below: number } {
  const art = artOf(design);
  if (!art) return { right: 0, below: 0 };
  const box = frameBox(art, size);
  return { right: box.left + box.width - size, below: box.top + box.height - size };
}

/** A design's frame from its board, round a picture `size` wide. */
export function FrameArt({ art, size }: { art: DesignArt; size: number }) {
  return (
    <Image
      source={art.pieces.frame.source}
      style={[styles.frame, frameBox(art, size)]}
      resizeMode="stretch"
      pointerEvents="none"
      accessibilityIgnoresInvertColors
    />
  );
}

// ---------- chat bubbles ----------

/**
 * A bubble's body, `width` by `height` (its tail hangs below, `tail` high, under its start): the
 * board's shape, fill and border. Drawn behind the bubble's words.
 */
export function BubbleShape({
  art,
  width,
  height,
  tail,
}: {
  art: DesignArt;
  width: number;
  height: number;
  tail: number;
}) {
  const id = useSvgIds();
  const b = art.bubble;
  const sw = 2.2;
  const i = sw / 2 + (b.rim ? 1.6 : 0.5);
  const w = width - i * 2;
  const h = height - i * 2;
  const r = b.corners === 'round' ? Math.min(h * 0.42, 14) : Math.min(h * 0.26, 9);
  const x0 = i;
  const y0 = i;
  const x1 = i + w;
  const y1 = i + h;
  // the tail: a short point down and back, under the bubble's start
  const tx = x0 + Math.max(r, 10);
  const corner =
    b.corners === 'round'
      ? (x: number, y: number, ex: number, ey: number) => `Q ${x} ${y} ${ex} ${ey}`
      : (_x: number, _y: number, ex: number, ey: number) => `L ${ex} ${ey}`;
  const d = [
    `M ${x0 + r} ${y0}`,
    `L ${x1 - r} ${y0}`,
    corner(x1, y0, x1, y0 + r),
    `L ${x1} ${y1 - r}`,
    corner(x1, y1, x1 - r, y1),
    `L ${tx + tail * 0.9} ${y1}`,
    `L ${tx - tail * 0.35} ${y1 + tail}`,
    `L ${tx} ${y1}`,
    `L ${x0 + r} ${y1}`,
    corner(x0, y1, x0, y1 - r),
    `L ${x0} ${y0 + r}`,
    corner(x0, y0, x0 + r, y0),
    'Z',
  ].join(' ');
  const border = typeof b.border === 'string' ? b.border : `url(#${id('border')})`;
  return (
    <Svg width={width} height={height + tail} style={styles.bubbleShape} pointerEvents="none">
      <Defs>
        <LinearGradient id={id('fill')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={b.fill[0]} />
          <Stop offset="1" stopColor={b.fill[1]} />
        </LinearGradient>
        {typeof b.border !== 'string' && (
          <LinearGradient id={id('border')} x1="0" y1="0" x2="0" y2="1">
            {metalStops(b.border)}
          </LinearGradient>
        )}
        <LinearGradient id={id('shine')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.28} />
          <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {b.rim && <Path d={d} fill="none" stroke={b.rim} strokeWidth={sw + 3.2} strokeLinejoin="round" />}
      <Path d={d} fill={`url(#${id('fill')})`} stroke={border} strokeWidth={sw} strokeLinejoin="round" />
      <Rect
        x={x0 + 3}
        y={y0 + 2}
        width={Math.max(0, w - 6)}
        height={h * 0.5}
        rx={r * 0.8}
        fill={`url(#${id('shine')})`}
      />
    </Svg>
  );
}

/** What a bubble carries at its start or end, `size` high: its glyph from the board, or its flag. */
export function BubbleMark({ art, size, at }: { art: DesignArt; size: number; at: 'lead' | 'end' }) {
  const b = art.bubble;
  if (at === 'lead' && b.flag === 'kosovo') return <KosovoEmblem width={size * 1.25} map="#E9B949" stars="#FFFFFF" />;
  if (at === 'lead' && b.flag === 'eagle') return <Eagle width={size * 1.05} color="#E8141E" />;
  if (at === 'end' && b.sparkles) return <Sparkles size={size} />;
  const g = art.pieces.glyph;
  if (g && b.glyph === at) return <SpriteImage sprite={g} width={(size * g.w) / g.h} />;
  return null;
}

/** Two gold sparkles, as at the end of Kosovo's bubble. */
function Sparkles({ size }: { size: number }) {
  const star = (cx: number, cy: number, r: number) =>
    `M ${cx} ${cy - r} Q ${cx + r * 0.18} ${cy - r * 0.18} ${cx + r} ${cy} Q ${cx + r * 0.18} ${cy + r * 0.18} ${cx} ${cy + r} Q ${cx - r * 0.18} ${cy + r * 0.18} ${cx - r} ${cy} Q ${cx - r * 0.18} ${cy - r * 0.18} ${cx} ${cy - r} Z`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" pointerEvents="none">
      <Path d={star(34, 62, 30)} fill="#F6D27A" />
      <Path d={star(76, 30, 20)} fill="#FFE9A8" />
    </Svg>
  );
}

// ---------- rack ----------

/**
 * The left side of a coin design's rack, painted in the design's colour between lines of metal, its
 * ornament in the middle. The right side is its mirror image. (A premium rack's sides are carved.)
 */
export function RackCap({ art, width, height }: { art: DesignArt; width: number; height: number }) {
  const id = useSvgIds();
  if (!art.rack) return null;
  const { cap, capLine, metal } = art.rack;
  const line = 2.5;
  const o = line / 2;
  const r = Math.min(12, width * 0.45);
  const ornament = art.pieces.cap;
  const ornamentW = ornament ? Math.min((width - line * 2) * 0.82, (height * 0.3 * ornament.w) / ornament.h) : 0;
  const d = [
    `M ${width - o} ${o}`,
    `L ${o + r} ${o}`,
    `Q ${o} ${o} ${o} ${o + r}`,
    `L ${o} ${height - o - r}`,
    `Q ${o} ${height - o} ${o + r} ${height - o}`,
    `L ${width - o} ${height - o}`,
    'Z',
  ].join(' ');
  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id('metal')} x1="0" y1="0" x2="0" y2="1">
            {metalStops(metal)}
          </LinearGradient>
          <LinearGradient id={id('cap')} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={cap[0]} />
            <Stop offset="0.45" stopColor={cap[1]} />
            <Stop offset="1" stopColor={cap[2]} />
          </LinearGradient>
        </Defs>
        <Path d={d} fill={`url(#${id('cap')})`} stroke={`url(#${id('metal')})`} strokeWidth={line} />
        <Rect
          x={line + 2.5}
          y={line + 3}
          width={Math.max(0, width - line * 2 - 5)}
          height={Math.max(0, height - line * 2 - 6)}
          rx={Math.max(2, r - 4)}
          fill="none"
          stroke={capLine}
          strokeWidth={1}
          opacity={0.6}
        />
      </Svg>
      {ornament && (
        <View style={[StyleSheet.absoluteFill, styles.centre]}>
          <SpriteImage sprite={ornament} width={ornamentW} />
        </View>
      )}
    </View>
  );
}

// ---------- table ----------

/**
 * What lies in the middle of a premium table, in a square `size` across: its flag's emblem, or the
 * one thing its design stands for (a horseman, a crown, a lucky clover, a phoenix). The rest of the
 * table is plain cloth, so the tiles and cards are all there is to look at.
 */
export function TableEmblem({ art, size }: { art: DesignArt; size: number }) {
  const picture = emblems[art.id];
  if (!art.flag && !picture) return null;
  const fit = picture ? size / Math.max(picture.w, picture.h) : 0;
  return (
    <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents="none" testID="table-emblem">
      {art.flag === 'kosovo' ? (
        <View style={styles.flag}>
          <KosovoEmblem width={size} map="#E3B64E" stars="#FFFFFF" />
        </View>
      ) : art.flag === 'eagle' ? (
        <View style={styles.flag}>
          <Eagle width={size * 0.92} color="#0A0606" />
        </View>
      ) : picture ? (
        <Image
          source={picture.source}
          style={[styles.printed, { width: picture.w * fit, height: picture.h * fit }]}
          resizeMode="stretch"
          accessibilityIgnoresInvertColors
        />
      ) : null}
    </View>
  );
}

/** A coin design's mark on its felt: its glyph from the board, faint, in the cloth's own light. */
export function FeltGlyph({ art, size, color }: { art: DesignArt; size: number; color: string }) {
  const g = art.pieces.glyph;
  if (!g) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents="none" testID="felt-glyph">
      <Image
        source={g.source}
        style={{ width: size, height: (size * g.h) / g.w, tintColor: color, opacity: 0.1 }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** The background of the chat at a table in your chat design: its colour, deep enough for the lines to read on. */
export function ChatBackdrop({ art }: { art: DesignArt }) {
  const border = typeof art.bubble.border === 'string' ? art.bubble.border : art.bubble.border[1];
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.chat,
        {
          backgroundColor: art.chat[1],
          backgroundImage: `linear-gradient(160deg, ${art.chat[0]} 0%, ${art.chat[1]} 100%)`,
          borderColor: border,
        },
      ]}
      pointerEvents="none"
      testID="chat-backdrop"
    />
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', zIndex: 2 },
  bubbleShape: { position: 'absolute', left: 0, top: 0 },
  chat: { borderRadius: 12, borderWidth: 1.5 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  // Printed on the cloth: clear to see, a little quieter than what lies on it.
  printed: { opacity: 0.9 },
  flag: { opacity: 0.96 },
});
