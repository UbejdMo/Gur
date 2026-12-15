import { useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { WOOD, piecesOf } from './boardArt';
import type { BoardPieces, Design, Sprite } from './boardArt';
import { Eagle, KosovoEmblem } from './emblems';
import { textures } from './textures';
import type { TextureId } from './textures';

/**
 * How each design is dressed, after its design board: the pictures cut from the board
 * (boardArt.ts) and what the code draws round them: the frame's light, the chat bubble, the
 * rack's trim, the table's and the chat's surface. Classic keeps the game's own look and has none
 * of this.
 */

/** A gold (or another metal) as three colours: its light, its body, its shade. */
type Metal = readonly [string, string, string];

const GOLD: Metal = ['#FFF1B8', '#E2B54E', '#8F6418'];
const GUNMETAL: Metal = ['#C9C9C9', '#5C5C5C', '#1C1C1C'];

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

export type RackArt =
  | { kind: 'coin'; cap: readonly [string, string, string]; capLine: string; metal: Metal }
  | { kind: 'premium'; metal: Metal; line: string };

export type DesignArt = {
  id: Design;
  pieces: BoardPieces;
  /** Kosovo's and Albania's designs carry their flag's emblem, drawn from the flag. */
  flag: 'kosovo' | 'eagle' | null;
  /** A premium surface (marble, lava, stone) for the felt, the rack and the chat; none for cloth. */
  texture: TextureId | null;
  /** The light round the avatar frame, or none. */
  frameGlow: string | null;
  bubble: BubbleArt;
  rack: RackArt;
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
    texture: null,
    frameGlow: null,
    bubble: coinBubble(['#FFF8E6', '#F2E3BF'], '#1D5A36', '#F6E7BE', '#1B2A1F'),
    rack: { kind: 'coin', cap: ['#3A7A55', '#245134', '#143322'], capLine: '#D9B45A', metal: GOLD },
  },
  arcticBlue: {
    flag: null,
    texture: null,
    frameGlow: 'rgba(80, 160, 255, 0.55)',
    bubble: { ...coinBubble(['#FFFFFF', '#E6EFF9'], '#2C7BD6', '#FFFFFF', '#12305A'), glow: 'rgba(90, 170, 255, 0.4)' },
    rack: {
      kind: 'coin',
      cap: ['#FFFFFF', '#E6E8EB', '#BFC8D2'],
      capLine: '#2C7BD6',
      metal: ['#FFFFFF', '#D8DEE6', '#8E9AAA'],
    },
  },
  sunsetCoral: {
    flag: null,
    texture: null,
    frameGlow: null,
    bubble: coinBubble(['#FFF7EA', '#F8E4C8'], '#C23A26', '#F7E2C2', '#3A1610'),
    rack: { kind: 'coin', cap: ['#D9563A', '#B73019', '#7E1E0E'], capLine: '#E8B54A', metal: GOLD },
  },
  walnutPlus: {
    flag: null,
    texture: null,
    frameGlow: null,
    bubble: coinBubble(['#FBF1DA', '#EDD7AC'], '#8A5A26', '#E8C98C', '#2E1C0C'),
    rack: { kind: 'coin', cap: ['#6E4426', '#512E11', '#2E1808'], capLine: '#D9B45A', metal: GOLD },
  },
  kosovoDiamond: {
    flag: 'kosovo',
    texture: 'kosovo',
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
    rack: { kind: 'premium', metal: GOLD, line: '#7FB2FF' },
  },
  eagleDiamond: {
    flag: 'eagle',
    texture: 'eagle',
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
    rack: { kind: 'premium', metal: GOLD, line: '#FF4A3A' },
  },
  obsidianElite: {
    flag: null,
    texture: 'obsidian',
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
    rack: { kind: 'premium', metal: GOLD, line: '#E2B95A' },
  },
  royalGoldLuxe: {
    flag: null,
    texture: 'royal',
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
    rack: { kind: 'premium', metal: GOLD, line: '#E2B95A' },
  },
  emeraldRoyal: {
    flag: null,
    texture: 'emerald',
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
    rack: { kind: 'premium', metal: GOLD, line: '#3FD08A' },
  },
  infernoOnyx: {
    flag: null,
    texture: 'inferno',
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
    rack: { kind: 'premium', metal: GUNMETAL, line: '#FF8A2A' },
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
 * Behind a design's rows of tiles: a coin rack's walnut (the board's own, stretched along), or a
 * premium rack's surface with its emblem showing on the right.
 */
export function RackBackdrop({ art, width, height }: { art: DesignArt; width: number; height: number }) {
  const emblem = Math.min(height * 0.62, width * 0.2);
  return (
    <View style={[StyleSheet.absoluteFill, styles.rackClip]} pointerEvents="none" testID="rack-backdrop">
      {art.texture ? (
        <Image source={textures[art.texture]} style={styles.fill} resizeMode="cover" />
      ) : (
        <Image source={WOOD} style={styles.fill} resizeMode="stretch" />
      )}
      {art.rack.kind === 'premium' && (art.flag || art.pieces.emblem) && (
        <View style={[styles.rackEmblem, { right: width * 0.08, width: emblem * 1.3 }]}>
          {art.flag === 'kosovo' ? (
            <KosovoEmblem width={emblem * 1.2} map="#E9B949" stars="#FFFFFF" />
          ) : art.flag === 'eagle' ? (
            <Eagle width={emblem * 0.95} color="#050505" />
          ) : art.pieces.emblem && !art.pieces.crest ? (
            <SpriteImage sprite={art.pieces.emblem} width={emblem} style={styles.faint} />
          ) : null}
        </View>
      )}
    </View>
  );
}

/**
 * Over a design's rack: the frame round it and its two ends, `ends` wide: a coin rack's caps
 * with their ornament, a premium rack's end pieces from its board; a bar between the rows.
 */
export function RackTrim({
  art,
  width,
  height,
  ends,
}: {
  art: DesignArt;
  width: number;
  height: number;
  ends: number;
}) {
  const id = useSvgIds();
  const metal = art.rack.metal;
  const frame = 3;
  const cap = Math.max(12, ends - 3);
  const r = Math.min(16, height * 0.14);
  const coin = art.rack.kind === 'coin' ? art.rack : null;
  const piece = art.pieces.rackEnd;
  // a premium end piece fits its end: as tall as it may be, no wider than the end
  const pieceW = piece ? Math.min(ends + 6, (height * 0.86 * piece.w) / piece.h) : 0;
  const pieceH = piece ? (pieceW * piece.h) / piece.w : 0;
  const ornament = art.pieces.cap;
  const ornamentW = ornament ? Math.min(cap * 0.78, (height * 0.3 * ornament.w) / ornament.h) : 0;
  return (
    <View style={[StyleSheet.absoluteFill, styles.trim]} pointerEvents="none" testID="rack-trim">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id('metal')} x1="0" y1="0" x2="0" y2="1">
            {metalStops(metal)}
          </LinearGradient>
          {coin && (
            <LinearGradient id={id('cap')} x1="0" y1="0" x2="0.4" y2="1">
              <Stop offset="0" stopColor={coin.cap[0]} />
              <Stop offset="0.45" stopColor={coin.cap[1]} />
              <Stop offset="1" stopColor={coin.cap[2]} />
            </LinearGradient>
          )}
        </Defs>
        {coin && (
          <G>
            {/* the caps: the design's colour, a fine line where they meet the wood */}
            <Path
              d={`M ${frame} ${r} Q ${frame} ${frame} ${r} ${frame} L ${cap} ${frame} L ${cap} ${height - frame} L ${r} ${height - frame} Q ${frame} ${height - frame} ${frame} ${height - r} Z`}
              fill={`url(#${id('cap')})`}
            />
            <Path
              d={`M ${width - frame} ${r} Q ${width - frame} ${frame} ${width - r} ${frame} L ${width - cap} ${frame} L ${width - cap} ${height - frame} L ${width - r} ${height - frame} Q ${width - frame} ${height - frame} ${width - frame} ${height - r} Z`}
              fill={`url(#${id('cap')})`}
            />
            <Rect x={cap - 1.5} y={frame} width={2} height={height - frame * 2} fill={coin.capLine} />
            <Rect x={width - cap - 0.5} y={frame} width={2} height={height - frame * 2} fill={coin.capLine} />
            <Rect
              x={frame + 3}
              y={frame + 3}
              width={cap - frame - 7}
              height={height - frame * 2 - 6}
              rx={Math.max(2, r - 5)}
              fill="none"
              stroke={coin.capLine}
              strokeWidth={1}
              opacity={0.55}
            />
            <Rect
              x={width - cap + 4}
              y={frame + 3}
              width={cap - frame - 7}
              height={height - frame * 2 - 6}
              rx={Math.max(2, r - 5)}
              fill="none"
              stroke={coin.capLine}
              strokeWidth={1}
              opacity={0.55}
            />
          </G>
        )}
        {art.rack.kind === 'premium' && (
          // the bar between the rows, in the rack's metal, with the design's light along it
          <G>
            <Rect x={ends} y={height / 2 - 2} width={width - ends * 2} height={4} fill={`url(#${id('metal')})`} />
            <Rect x={ends} y={height / 2 + 2} width={width - ends * 2} height={1} fill={art.rack.line} opacity={0.5} />
          </G>
        )}
        {/* the frame round it all: a polished band with a bright edge inside */}
        <Rect
          x={frame / 2}
          y={frame / 2}
          width={width - frame}
          height={height - frame}
          rx={r}
          fill="none"
          stroke={`url(#${id('metal')})`}
          strokeWidth={frame}
        />
        <Rect
          x={frame + 0.5}
          y={frame + 0.5}
          width={width - frame * 2 - 1}
          height={height - frame * 2 - 1}
          rx={Math.max(0, r - frame)}
          fill="none"
          stroke={art.rack.kind === 'premium' ? art.rack.line : '#FFF6D8'}
          strokeWidth={1}
          opacity={0.6}
        />
      </Svg>
      {ornament && (
        <>
          <View style={[styles.capOrnament, { left: 0, width: cap }]}>
            <SpriteImage sprite={ornament} width={ornamentW} />
          </View>
          <View style={[styles.capOrnament, { right: 0, width: cap }]}>
            <SpriteImage sprite={ornament} width={ornamentW} />
          </View>
        </>
      )}
      {piece && (
        <>
          <View style={[styles.endPiece, { left: -2, top: (height - pieceH) / 2 }]}>
            <SpriteImage sprite={piece} width={pieceW} />
          </View>
          <View style={[styles.endPiece, { right: -2, top: (height - pieceH) / 2 }]}>
            <SpriteImage sprite={piece} width={pieceW} mirror />
          </View>
        </>
      )}
    </View>
  );
}

/** The crest standing on the middle of a rack's top edge (a crown, a gem, a flame), `width` wide. */
export function RackCrest({ art, width }: { art: DesignArt; width: number }) {
  const c = art.pieces.crest;
  return c ? <SpriteImage sprite={c} width={width} /> : null;
}

// ---------- table ----------

/** The felt of a premium table: its surface, its emblem in the middle (`size` across), a shade at the edges. */
export function FeltArt({ art, size }: { art: DesignArt; size: number }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="felt-art">
      {art.texture && <Image source={textures[art.texture]} style={styles.fill} resizeMode="cover" />}
      {/* lava would fight with the cards: a busy surface is dimmed under play */}
      {art.texture === 'inferno' && <View style={[StyleSheet.absoluteFill, styles.dim]} />}
      {/* light marble is warmed and darkened a little, so the table's words and tiles stand out on it */}
      {art.texture === 'royal' && <View style={[StyleSheet.absoluteFill, styles.warm]} />}
      <View style={[StyleSheet.absoluteFill, styles.vignette]} />
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        {art.flag === 'kosovo' ? (
          <View style={styles.faintFlag}>
            <KosovoEmblem width={size} map="#E9B949" stars="#FFFFFF" />
          </View>
        ) : art.flag === 'eagle' ? (
          <View style={styles.faintFlag}>
            <Eagle width={size * 0.8} color="#000000" />
          </View>
        ) : art.pieces.emblem ? (
          <SpriteImage sprite={art.pieces.emblem} width={size * 0.8} style={styles.faint} />
        ) : null}
      </View>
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

/**
 * The background of the chat at a table in your chat design: its surface (marble, lava, stone)
 * darkened so the lines read on it, or its bubble's colour deepened.
 */
export function ChatBackdrop({ art }: { art: DesignArt }) {
  const border = typeof art.bubble.border === 'string' ? art.bubble.border : art.bubble.border[1];
  return (
    <View style={[StyleSheet.absoluteFill, styles.chatClip]} pointerEvents="none" testID="chat-backdrop">
      {art.texture ? (
        <>
          <Image source={textures[art.texture]} style={styles.fill} resizeMode="cover" />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: art.texture === 'royal' ? 'rgba(40, 28, 8, 0.5)' : 'rgba(0, 0, 0, 0.3)' },
            ]}
          />
        </>
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundImage: `linear-gradient(160deg, ${shade(border, 0.35)} 0%, ${shade(border, 0.7)} 100%)` },
          ]}
        />
      )}
      <View style={[StyleSheet.absoluteFill, styles.chatClip, { borderWidth: 1.5, borderColor: border }]} />
    </View>
  );
}

/** `hex` darkened by `t` (0 to 1). */
function shade(hex: string, t: number): string {
  const h = hex.replace('#', '');
  const c = (i: number) =>
    Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - t))
      .toString(16)
      .padStart(2, '0');
  return `#${c(0)}${c(2)}${c(4)}`;
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  frame: { position: 'absolute', zIndex: 2 },
  bubbleShape: { position: 'absolute', left: 0, top: 0 },
  chatClip: { borderRadius: 12, overflow: 'hidden' },
  rackClip: { borderRadius: 16, overflow: 'hidden' },
  rackEmblem: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.85,
  },
  trim: { zIndex: 1 },
  capOrnament: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  endPiece: { position: 'absolute', zIndex: 2 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  faint: { opacity: 0.35 },
  faintFlag: { opacity: 0.4 },
  dim: { backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  warm: { backgroundColor: 'rgba(70, 48, 14, 0.45)' },
  vignette: {
    backgroundImage:
      'radial-gradient(ellipse at 50% 45%, rgba(0, 0, 0, 0) 40%, rgba(0, 0, 0, 0.35) 85%, rgba(0, 0, 0, 0.55) 100%)',
  },
});
