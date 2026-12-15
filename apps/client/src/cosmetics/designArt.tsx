import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';
import {
  BackFrame,
  CompassStar,
  Crown,
  Crystal,
  EagleGlyph,
  Flame,
  Fleur,
  Flower,
  Gem,
  Glow,
  KosovoGlyph,
  Laurel,
  MetalGradient,
  Phoenix,
  Rays,
  Shield,
  Snowflake,
  Sparkle,
  Sun,
  darker,
  lighter,
  useSvgIds,
} from './art';
import type { Metal } from './art';
import { textures } from './textures';
import type { TextureId } from './textures';
import type { ThemeId } from './themes';

/**
 * How each design is drawn, after its design board: the emblem it carries, its metal and gems,
 * its surface, and the pieces built from them (card back, avatar frame, chat bubble, rack, table).
 * Classic keeps the game's own look and has none of this.
 */
export type Motif = 'flower' | 'snowflake' | 'sun' | 'fleur' | 'kosovo' | 'eagle' | 'compass' | 'phoenix';

export type DesignArt = {
  /** The design's emblem, and its two colours. */
  motif: Motif;
  motifColor: string;
  motifAccent: string;
  /** The trim: rails, frames, borders. */
  metal: Metal;
  /** Premium designs carry gems of this colour; coin designs none. */
  gem: string | null;
  /** A premium surface (marble, obsidian, lava), or none for cloth and paint. */
  texture: TextureId | null;
  back: {
    /** The frame's colour, or 'metal'. */
    frame: string;
    rays: string | null;
    glow: string | null;
    /** How much of the surface shows through the back's colour (0 to 1). */
    texture: number;
  };
  frame: {
    shape: 'roundSquare' | 'octagon' | 'wreath' | 'gemRing' | 'thorns';
    /** The band round the picture. */
    band: string;
    /** What sits on top of a premium frame. */
    crest: 'shield' | 'crown' | 'gem' | 'flame' | 'motif' | null;
    glow: string | null;
  };
  bubble: {
    fill: string;
    fill2: string;
    border: string;
    text: string;
    glow: string | null;
    /** An emblem inside the bubble, at its start; and a touch at its end. */
    lead: Motif | 'crown' | 'gem' | null;
    end: Motif | 'sparkle' | 'flame' | null;
    italic: boolean;
  };
  rack: {
    caps: string;
    capArt: 'gem' | 'crystal' | 'motif';
    crest: 'crown' | 'gem' | 'flame' | null;
    /** The emblem shown through the right of the rack. */
    emblem: boolean;
  };
  /** The court cards' figures: their robe, its sash, and the panel behind them. */
  court: { robe: string; sash: string; panel: string };
};

export const ART: Record<Exclude<ThemeId, 'classic'>, DesignArt> = {
  emeraldFelt: {
    motif: 'flower',
    motifColor: '#F4E9C8',
    motifAccent: '#D9B45A',
    metal: 'gold',
    gem: null,
    texture: null,
    back: { frame: '#EFE2B6', rays: null, glow: 'rgba(255, 240, 200, 1)', texture: 0 },
    frame: { shape: 'roundSquare', band: '#14563A', crest: null, glow: null },
    bubble: {
      fill: '#FFF8E6',
      fill2: '#F3E6C4',
      border: '#1E6B45',
      text: '#16301F',
      glow: null,
      lead: null,
      end: 'flower',
      italic: false,
    },
    rack: { caps: '#14563A', capArt: 'gem', crest: null, emblem: false },
    court: { robe: '#1E6B45', sash: '#E2BE6A', panel: '#EAF3EC' },
  },
  arcticBlue: {
    motif: 'snowflake',
    motifColor: '#FFFFFF',
    motifAccent: '#9CCBFF',
    metal: 'silver',
    gem: null,
    texture: null,
    back: { frame: '#EAF4FF', rays: null, glow: 'rgba(200, 230, 255, 1)', texture: 0 },
    frame: { shape: 'roundSquare', band: '#E6F0FA', crest: null, glow: 'rgba(80, 170, 255, 0.7)' },
    bubble: {
      fill: '#FFFFFF',
      fill2: '#EAF3FC',
      border: '#2F7FD8',
      text: '#10284A',
      glow: 'rgba(90, 174, 255, 0.45)',
      lead: null,
      end: 'snowflake',
      italic: false,
    },
    rack: { caps: '#EAF2FA', capArt: 'motif', crest: null, emblem: false },
    court: { robe: '#2466B3', sash: '#F4F8FF', panel: '#E8F1FB' },
  },
  sunsetCoral: {
    motif: 'flower',
    motifColor: '#FCE6C4',
    motifAccent: '#F2B35C',
    metal: 'gold',
    gem: null,
    texture: null,
    back: { frame: '#FCE2BE', rays: null, glow: 'rgba(255, 220, 170, 1)', texture: 0 },
    frame: { shape: 'octagon', band: '#C8503C', crest: null, glow: null },
    bubble: {
      fill: '#FFF6EA',
      fill2: '#FCE8D2',
      border: '#D2654F',
      text: '#3A1812',
      glow: null,
      lead: null,
      end: 'sun',
      italic: false,
    },
    rack: { caps: '#B8402F', capArt: 'motif', crest: null, emblem: false },
    court: { robe: '#C23A2A', sash: '#F2B35C', panel: '#FBEBE2' },
  },
  walnutPlus: {
    motif: 'fleur',
    motifColor: '#E2BE7A',
    motifAccent: '#F3DCA8',
    metal: 'bronze',
    gem: null,
    texture: null,
    back: { frame: 'metal', rays: null, glow: 'rgba(240, 200, 130, 1)', texture: 0 },
    frame: { shape: 'octagon', band: '#3A2213', crest: null, glow: null },
    bubble: {
      fill: '#FBF1DC',
      fill2: '#F1E2C0',
      border: '#9C7424',
      text: '#2A1A0E',
      glow: null,
      lead: null,
      end: 'fleur',
      italic: false,
    },
    rack: { caps: '#4A2C18', capArt: 'motif', crest: null, emblem: false },
    court: { robe: '#7A2A1E', sash: '#E2BE7A', panel: '#F3E9DA' },
  },
  kosovoDiamond: {
    motif: 'kosovo',
    motifColor: '#E2B95A',
    motifAccent: '#FFFFFF',
    metal: 'gold',
    gem: '#3F95FF',
    texture: 'kosovo',
    back: { frame: 'metal', rays: null, glow: 'rgba(120, 170, 255, 1)', texture: 0.55 },
    frame: { shape: 'wreath', band: '#1D4BB0', crest: 'shield', glow: 'rgba(80, 150, 255, 0.55)' },
    bubble: {
      fill: '#2A5BC0',
      fill2: '#0F2C78',
      border: '#E2BE6A',
      text: '#FFFFFF',
      glow: 'rgba(90, 150, 255, 0.6)',
      lead: 'kosovo',
      end: 'sparkle',
      italic: true,
    },
    rack: { caps: '#1A3F8F', capArt: 'crystal', crest: null, emblem: true },
    court: { robe: '#1D4BB0', sash: '#E2BE6A', panel: '#E6EDFA' },
  },
  eagleDiamond: {
    motif: 'eagle',
    motifColor: '#0A0A0A',
    motifAccent: '#D9A93E',
    metal: 'gold',
    gem: '#E8182A',
    texture: 'eagle',
    back: { frame: 'metal', rays: '#7A0000', glow: null, texture: 0.45 },
    frame: { shape: 'wreath', band: '#C8101E', crest: 'shield', glow: 'rgba(255, 50, 40, 0.5)' },
    bubble: {
      fill: '#1E1414',
      fill2: '#070505',
      border: '#FF5A1E',
      text: '#FFF4EE',
      glow: 'rgba(255, 90, 30, 0.75)',
      lead: 'eagle',
      end: 'flame',
      italic: true,
    },
    rack: { caps: '#3A0A0A', capArt: 'crystal', crest: null, emblem: true },
    court: { robe: '#C8101E', sash: '#151515', panel: '#FBE7E7' },
  },
  obsidianElite: {
    motif: 'compass',
    motifColor: '#F6D98A',
    motifAccent: '#9A6A1C',
    metal: 'gold',
    gem: '#E9C46A',
    texture: 'obsidian',
    back: { frame: 'metal', rays: null, glow: 'rgba(255, 210, 120, 1)', texture: 1 },
    frame: { shape: 'wreath', band: '#121212', crest: 'gem', glow: null },
    bubble: {
      fill: '#202020',
      fill2: '#080808',
      border: '#D9B45A',
      text: '#F6EEDD',
      glow: 'rgba(226, 190, 106, 0.35)',
      lead: 'compass',
      end: null,
      italic: true,
    },
    rack: { caps: '#141414', capArt: 'crystal', crest: null, emblem: true },
    court: { robe: '#1A1A1A', sash: '#E2BE6A', panel: '#29251E' },
  },
  royalGoldLuxe: {
    motif: 'compass',
    motifColor: '#F2CF6A',
    motifAccent: '#9A6A1C',
    metal: 'gold',
    gem: '#F4F6FA',
    texture: 'royal',
    back: { frame: 'metal', rays: null, glow: 'rgba(255, 230, 160, 1)', texture: 1 },
    frame: { shape: 'wreath', band: '#E8C46A', crest: 'crown', glow: 'rgba(255, 210, 120, 0.55)' },
    bubble: {
      fill: '#FBE7A8',
      fill2: '#D9A53E',
      border: '#FFF4D0',
      text: '#3A2608',
      glow: 'rgba(255, 210, 120, 0.55)',
      lead: 'crown',
      end: null,
      italic: false,
    },
    rack: { caps: '#EADCBC', capArt: 'gem', crest: 'crown', emblem: false },
    court: { robe: '#D9A93E', sash: '#FFF6DA', panel: '#FBF3DC' },
  },
  emeraldRoyal: {
    motif: 'compass',
    motifColor: '#F2CF6A',
    motifAccent: '#8A5E14',
    metal: 'gold',
    gem: '#16B865',
    texture: 'emerald',
    back: { frame: 'metal', rays: '#E2BE6A', glow: 'rgba(120, 255, 180, 1)', texture: 0.35 },
    frame: { shape: 'gemRing', band: '#E8C46A', crest: 'gem', glow: 'rgba(63, 208, 138, 0.5)' },
    bubble: {
      fill: '#178A55',
      fill2: '#063A24',
      border: '#E2BE6A',
      text: '#F2FFF7',
      glow: 'rgba(63, 208, 138, 0.5)',
      lead: 'gem',
      end: null,
      italic: false,
    },
    rack: { caps: '#0B4A30', capArt: 'gem', crest: 'gem', emblem: false },
    court: { robe: '#0E6A44', sash: '#E2BE6A', panel: '#E4F2EA' },
  },
  infernoOnyx: {
    motif: 'phoenix',
    motifColor: '#FF8A2A',
    motifAccent: '#FFD27A',
    metal: 'ember',
    gem: '#FF7A1A',
    texture: 'inferno',
    back: { frame: 'metal', rays: null, glow: 'rgba(255, 120, 30, 1)', texture: 0.7 },
    frame: { shape: 'thorns', band: '#2A2422', crest: 'flame', glow: 'rgba(255, 110, 20, 0.65)' },
    bubble: {
      fill: '#2A2220',
      fill2: '#0C0909',
      border: '#FF8A2A',
      text: '#FFF1E2',
      glow: 'rgba(255, 120, 30, 0.7)',
      lead: null,
      end: 'flame',
      italic: false,
    },
    rack: { caps: '#1A1412', capArt: 'gem', crest: 'flame', emblem: false },
    court: { robe: '#1E1614', sash: '#E0661E', panel: '#F6E9E0' },
  },
};

export function artOf(design: string | null | undefined): DesignArt | null {
  return design && design !== 'classic' && design in ART ? ART[design as Exclude<ThemeId, 'classic'>] : null;
}

/** A design's emblem, drawn about (cx, cy) about `size` across. */
export function MotifArt({
  art,
  motif = art.motif,
  cx,
  cy,
  size,
  id,
  color = art.motifColor,
  accent = art.motifAccent,
}: {
  art: DesignArt;
  motif?: Motif;
  cx: number;
  cy: number;
  size: number;
  id: (n: string) => string;
  color?: string;
  accent?: string;
}) {
  const r = size / 2;
  switch (motif) {
    case 'flower':
      return <Flower cx={cx} cy={cy} r={r} color={color} accent={accent} />;
    case 'snowflake':
      return <Snowflake cx={cx} cy={cy} r={r} color={color} accent={accent} />;
    case 'sun':
      return <Sun cx={cx} cy={cy + r * 0.2} r={r} color={color} accent={accent} />;
    case 'fleur':
      return <Fleur cx={cx} cy={cy} r={r} color={color} accent={accent} />;
    case 'kosovo':
      return <KosovoGlyph cx={cx} cy={cy} w={size} map={color} stars={accent} />;
    case 'eagle':
      return <EagleGlyph cx={cx} cy={cy} w={size * 0.9} color={color} />;
    case 'compass':
      return <CompassStar cx={cx} cy={cy} r={r} light={color} dark={darker(color, 0.45)} />;
    case 'phoenix':
      return <Phoenix cx={cx} cy={cy} size={size} id={id} />;
  }
}

/** The paint of a design's trim: its metal (a gradient defined in the same Svg) or a colour. */
const paint = (value: string, metalId: string) => (value === 'metal' ? `url(#${metalId})` : value);

// ---------- card backs ----------

/** A design's card back: its surface, rays or glow, the framed border, its emblem, gems top and bottom. */
export function BackArt({ art, width, height }: { art: DesignArt; width: number; height: number }) {
  const id = useSvgIds();
  const H = (100 * height) / width;
  const framed = width >= 30;
  const size = art.motif === 'kosovo' ? 76 : art.motif === 'phoenix' ? 84 : art.motif === 'eagle' ? 66 : 66;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {art.texture && art.back.texture > 0 && (
        <Image
          source={textures[art.texture]}
          style={[StyleSheet.absoluteFill, { opacity: art.back.texture, width: '100%', height: '100%' }]}
          resizeMode="cover"
        />
      )}
      <Svg width={width} height={height} viewBox={`0 0 100 ${H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <MetalGradient id={id('metal')} metal={art.metal} />
        </Defs>
        {art.back.rays && (
          <G opacity={art.motif === 'eagle' ? 1 : 0.45}>
            <Rays cx={50} cy={H / 2} r={H * 0.62} color={art.back.rays} count={art.motif === 'eagle' ? 32 : 20} />
          </G>
        )}
        {art.back.glow && <Glow id={id('glow')} cx={50} cy={H / 2} r={44} color={art.back.glow} strength={0.4} />}
        {framed && <BackFrame w={100} h={H} paint={paint(art.back.frame, id('metal'))} />}
        <MotifArt art={art} cx={50} cy={H / 2} size={framed ? size : 80} id={id} />
        {framed && art.gem && (
          <>
            <Gem cx={50} cy={6} w={11} h={14} color={art.gem} />
            <Gem cx={50} cy={H - 6} w={11} h={14} color={art.gem} />
          </>
        )}
      </Svg>
    </View>
  );
}

// ---------- avatar frames ----------

/**
 * A design's frame round a picture `size` wide: drawn on a square 1.5 times as large, with the
 * picture's hole in the middle. A wreath of laurel with a crest and a gem for the premium designs;
 * a band with corner ornaments for the others.
 */
export function FrameArt({ art, size }: { art: DesignArt; size: number }) {
  const id = useSvgIds();
  const S = size * 1.5;
  const c = 75;
  const metal = `url(#${id('metal')})`;
  const f = art.frame;
  let body: ReactNode;
  if (f.shape === 'roundSquare' || f.shape === 'octagon') {
    const shape = (inset: number) => {
      const a = 25 - inset;
      const b = 125 + inset;
      if (f.shape === 'roundSquare') return <Rect x={a} y={a} width={b - a} height={b - a} rx={30 - inset * 0.4} />;
      const k = (b - a) * 0.29;
      return (
        <Polygon
          points={`${a + k},${a} ${b - k},${a} ${b},${a + k} ${b},${b - k} ${b - k},${b} ${a + k},${b} ${a},${b - k} ${a},${a + k}`}
        />
      );
    };
    const edge = f.shape === 'roundSquare' && art.metal === 'silver' ? '#FFFFFF' : art.motifColor;
    body = (
      <G>
        <G fill="none" stroke={f.band} strokeWidth={11}>
          {shape(-2)}
        </G>
        <G fill="none" stroke={metal} strokeWidth={2.6}>
          {shape(-8.5)}
        </G>
        <G fill="none" stroke={edge} strokeWidth={1.6} opacity={0.9}>
          {shape(4.5)}
        </G>
        {/* ornaments in the middle of each side, and the design's emblem on top */}
        {(
          [
            [c, 21],
            [c, 129],
            [21, c],
            [129, c],
          ] as [number, number][]
        ).map(([x, y]) => (
          <Polygon key={`${x}${y}`} points={`${x},${y - 5} ${x + 5},${y} ${x},${y + 5} ${x - 5},${y}`} fill={metal} />
        ))}
        {(f.shape === 'octagon' || art.motif === 'snowflake') &&
          (
            [
              [27, 27],
              [123, 27],
              [27, 123],
              [123, 123],
            ] as [number, number][]
          ).map(([x, y]) => (
            <MotifArt
              key={`m${x}${y}`}
              art={art}
              cx={x}
              cy={y}
              size={14}
              id={id}
              color={edge}
              accent={art.motifAccent}
            />
          ))}
      </G>
    );
  } else {
    const ring = f.shape === 'thorns' ? 58 : 57;
    body = (
      <G>
        {f.shape === 'thorns' &&
          Array.from({ length: 16 }, (_, k) => {
            const a = (k * 2 * Math.PI) / 16 + Math.PI / 16;
            const p = (r: number, da: number) => `${c + r * Math.cos(a + da)},${c + r * Math.sin(a + da)}`;
            return (
              <Polygon
                key={k}
                points={`${p(60, -0.12)} ${p(72, 0)} ${p(60, 0.12)}`}
                fill="#2A2422"
                stroke="#FF8A2A"
                strokeWidth={0.8}
              />
            );
          })}
        <Circle cx={c} cy={c} r={ring} fill="none" stroke={f.band} strokeWidth={10} />
        <Circle cx={c} cy={c} r={ring + 5.5} fill="none" stroke={metal} strokeWidth={2.4} />
        <Circle cx={c} cy={c} r={ring - 5.5} fill="none" stroke={metal} strokeWidth={2.4} />
        {f.shape === 'wreath' && (
          <Laurel
            cx={c}
            cy={c}
            r={66}
            leaf={15}
            fill={metal}
            stroke={darker('#B8862C', 0.4)}
            count={7}
            from={118}
            to={238}
          />
        )}
        {f.shape === 'gemRing' &&
          (
            [
              [c, c - ring],
              [c, c + ring],
              [c - ring, c],
              [c + ring, c],
            ] as [number, number][]
          ).map(([x, y], k) => <Gem key={k} cx={x} cy={y} w={13} h={17} color={art.gem ?? '#16B865'} />)}
        {f.shape === 'thorns' &&
          (
            [
              [c - ring, c],
              [c + ring, c],
            ] as [number, number][]
          ).map(([x, y], k) => (
            <Gem key={k} cx={x} cy={y} w={11} h={14} color={art.gem ?? '#FF7A1A'} setting="#5A2A10" />
          ))}
        {/* the gem at the bottom */}
        {f.shape !== 'gemRing' && <Gem cx={c} cy={c + ring + 5} w={14} h={18} color={art.gem ?? '#FFFFFF'} />}
        {/* the crest on top */}
        {f.crest === 'shield' && (
          <Shield cx={c} cy={14} w={30} fill={art.motif === 'kosovo' ? '#244AA5' : '#E00000'} rim={metal}>
            {art.motif === 'kosovo' ? (
              <KosovoGlyph cx={0} cy={2} w={50} map="#E2B95A" stars="#FFFFFF" />
            ) : (
              <EagleGlyph cx={0} cy={3} w={46} color="#000000" />
            )}
          </Shield>
        )}
        {f.crest === 'crown' && <Crown cx={c} cy={12} w={38} fill={metal} />}
        {f.crest === 'gem' && f.shape !== 'gemRing' && (
          <Gem cx={c} cy={c - ring - 4} w={16} h={21} color={art.gem ?? '#E9C46A'} />
        )}
        {f.crest === 'flame' && <Flame cx={c} cy={12} h={34} id={id} />}
      </G>
    );
  }
  return (
    <Svg
      width={S}
      height={S}
      viewBox="0 0 150 150"
      style={[styles.frame, { left: -size * 0.25, top: -size * 0.25 }]}
      pointerEvents="none"
    >
      <Defs>
        <MetalGradient id={id('metal')} metal={art.metal} />
      </Defs>
      {body}
    </Svg>
  );
}

/** The picture's corner inside a design's frame: round in a wreath, softly square in a band. */
export function frameRadius(art: DesignArt, size: number): number {
  return art.frame.shape === 'roundSquare' ? size * 0.2 : art.frame.shape === 'octagon' ? size * 0.28 : size / 2;
}

// ---------- chat bubbles ----------

/** A small emblem inside a bubble (`size` across). */
export function BubbleIcon({
  art,
  which,
  size,
}: {
  art: DesignArt;
  which: Motif | 'crown' | 'gem' | 'sparkle' | 'flame';
  size: number;
}) {
  const id = useSvgIds();
  const tall = which === 'kosovo' || which === 'eagle';
  const w = tall ? size * 1.3 : size;
  return (
    <Svg width={w} height={size} viewBox={`0 0 ${(100 * w) / size} 100`} pointerEvents="none">
      <Defs>
        <MetalGradient id={id('metal')} metal={art.metal} />
      </Defs>
      {which === 'sparkle' ? (
        <>
          <Sparkle cx={50} cy={50} r={46} color="#FFF2B8" />
          <Sparkle cx={84} cy={18} r={14} color="#FFFFFF" />
        </>
      ) : which === 'flame' ? (
        <Flame cx={50} cy={54} h={96} id={id} />
      ) : which === 'crown' ? (
        <Crown cx={50} cy={56} w={92} fill={`url(#${id('metal')})`} />
      ) : which === 'gem' ? (
        <Gem cx={50} cy={50} w={70} h={92} color={art.gem ?? '#16B865'} />
      ) : which === 'eagle' ? (
        <EagleGlyph cx={(50 * w) / size} cy={50} w={110} color="#E00000" />
      ) : (
        <MotifArt
          art={art}
          motif={which}
          cx={(50 * w) / size}
          cy={50}
          size={which === 'kosovo' ? 104 : 92}
          id={id}
          color={which === 'kosovo' ? '#E2B95A' : art.bubble.border}
          accent={which === 'kosovo' ? '#FFFFFF' : art.motifAccent}
        />
      )}
    </Svg>
  );
}

// ---------- rack ----------

/** Behind a design's rows of tiles: its surface, and its emblem showing through on the right. */
export function RackBackdrop({ art, width, height }: { art: DesignArt; width: number; height: number }) {
  const id = useSvgIds();
  const motifColor = art.motif === 'eagle' ? '#D9A93E' : art.motifColor;
  return (
    <View style={[StyleSheet.absoluteFill, styles.rackClip]} pointerEvents="none">
      {art.texture && (
        <Image
          source={textures[art.texture]}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          resizeMode="cover"
        />
      )}
      {art.rack.emblem && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <G opacity={0.85}>
            <MotifArt
              art={art}
              cx={width * 0.8}
              cy={height / 2}
              size={Math.min(height * 0.78, width * 0.24)}
              id={id}
              color={motifColor}
              accent={art.motifAccent}
            />
          </G>
        </Svg>
      )}
    </View>
  );
}

/** Over a design's rack: the caps at both ends with their gems or emblems, and the metal frame round it. */
export function RackTrim({ art, width, height }: { art: DesignArt; width: number; height: number }) {
  const id = useSvgIds();
  const cap = 15;
  const capPiece = (cx: number) => {
    const cy = height / 2;
    if (art.rack.capArt === 'crystal')
      return <Crystal cx={cx} cy={cy} w={cap * 0.82} h={Math.min(height * 0.62, 44)} color={art.gem ?? '#3F95FF'} />;
    if (art.rack.capArt === 'gem')
      return <Gem cx={cx} cy={cy} w={cap * 0.72} h={cap * 0.98} color={art.gem ?? art.motifColor} />;
    return (
      <MotifArt art={art} cx={cx} cy={cy} size={cap * 0.92} id={id} color={art.motifColor} accent={art.motifAccent} />
    );
  };
  return (
    <Svg width={width} height={height} style={[StyleSheet.absoluteFill, styles.trim]} pointerEvents="none">
      <Defs>
        <MetalGradient id={id('metal')} metal={art.metal} />
        <LinearGradient id={id('cap')} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={lighter(art.rack.caps, 0.25)} />
          <Stop offset="0.5" stopColor={art.rack.caps} />
          <Stop offset="1" stopColor={darker(art.rack.caps, 0.35)} />
        </LinearGradient>
      </Defs>
      {[0, width - cap].map((x) => (
        <G key={x}>
          <Rect x={x} y={0} width={cap} height={height} rx={7} fill={`url(#${id('cap')})`} />
          <Rect
            x={x + 0.8}
            y={0.8}
            width={cap - 1.6}
            height={height - 1.6}
            rx={7}
            fill="none"
            stroke={`url(#${id('metal')})`}
            strokeWidth={1.6}
          />
        </G>
      ))}
      {capPiece(cap / 2)}
      {capPiece(width - cap / 2)}
      <Rect
        x={1.2}
        y={1.2}
        width={width - 2.4}
        height={height - 2.4}
        rx={15}
        fill="none"
        stroke={`url(#${id('metal')})`}
        strokeWidth={2.4}
      />
    </Svg>
  );
}

/** A crest standing on the top edge of the rack (a crown, a gem or a flame), `size` high. */
export function RackCrest({ art, size }: { art: DesignArt; size: number }) {
  const id = useSvgIds();
  if (!art.rack.crest) return null;
  return (
    <Svg width={size * 2.4} height={size} viewBox="0 0 240 100" pointerEvents="none">
      <Defs>
        <MetalGradient id={id('metal')} metal={art.metal} />
      </Defs>
      <Path d="M 10 100 C 50 100 70 60 120 60 C 170 60 190 100 230 100 Z" fill={`url(#${id('metal')})`} />
      {art.rack.crest === 'crown' && <Crown cx={120} cy={46} w={80} fill={`url(#${id('metal')})`} />}
      {art.rack.crest === 'gem' && <Gem cx={120} cy={48} w={46} h={60} color={art.gem ?? '#16B865'} />}
      {art.rack.crest === 'flame' && <Flame cx={120} cy={46} h={92} id={id} />}
    </Svg>
  );
}

// ---------- table ----------

/** The felt of a premium table: its surface, its emblem large in the middle (`size` across), a shade at the edges. */
export function FeltArt({ art, size }: { art: DesignArt; size: number }) {
  const id = useSvgIds();
  const motifColor = art.motif === 'eagle' ? '#D9A93E' : art.motifColor;
  const h = art.motif === 'kosovo' ? size * 0.92 : size;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="felt-art">
      {art.texture && (
        <Image
          source={textures[art.texture]}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          resizeMode="cover"
        />
      )}
      {/* lava and rays would fight with the cards: a busy surface is dimmed under play */}
      {art.texture === 'inferno' && <View style={[StyleSheet.absoluteFill, styles.dim]} />}
      {/* light marble is warmed a little, so the table's words and tiles stand out on it */}
      {art.texture === 'royal' && <View style={[StyleSheet.absoluteFill, styles.warm]} />}
      <View style={[StyleSheet.absoluteFill, styles.vignette]} />
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        <Svg width={size} height={h} viewBox={`0 0 100 ${(100 * h) / size}`}>
          <G opacity={art.motif === 'kosovo' ? 0.5 : 0.36}>
            <MotifArt
              art={art}
              cx={50}
              cy={(50 * h) / size}
              size={96}
              id={id}
              color={motifColor}
              accent={art.motifAccent}
            />
          </G>
        </Svg>
      </View>
    </View>
  );
}

/**
 * The background of the chat at a table in your chat design: its surface (marble, obsidian, lava),
 * or its colours deepened, always dark enough for the lines to read.
 */
export function ChatBackdrop({ art }: { art: DesignArt }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.chatClip]} pointerEvents="none" testID="chat-backdrop">
      {art.texture ? (
        <>
          <Image
            source={textures[art.texture]}
            style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
            resizeMode="cover"
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: art.texture === 'royal' ? 'rgba(40, 28, 8, 0.55)' : 'rgba(0, 0, 0, 0.35)' },
            ]}
          />
        </>
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundImage: `linear-gradient(160deg, ${darker(art.bubble.border, 0.35)} 0%, ${darker(art.bubble.border, 0.7)} 100%)`,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chatClip: { borderRadius: 12, overflow: 'hidden' },
  frame: { position: 'absolute', zIndex: 2 },
  rackClip: { borderRadius: 16, overflow: 'hidden' },
  trim: { zIndex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  dim: { backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  warm: { backgroundColor: 'rgba(96, 66, 22, 0.3)' },
  vignette: {
    backgroundImage:
      'radial-gradient(ellipse at 50% 45%, rgba(0, 0, 0, 0) 40%, rgba(0, 0, 0, 0.35) 85%, rgba(0, 0, 0, 0.55) 100%)',
  },
});
