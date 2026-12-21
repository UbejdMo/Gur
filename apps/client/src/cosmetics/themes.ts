import { createContext, useContext } from 'react';
import type { Color } from '@gur/engine';
import { colors, material, tileInk } from '@/theme';

/**
 * The designs, for every kind of item the shop sells: Classic (the game's own look, unchanged)
 * plus four designs for coins and six for real money. This file holds how Gur's tiles and
 * Pishpirik's cards look in each; skins.ts holds the table, the rack, the avatar frame and the
 * chat bubble. A design is only how things look: it never touches a rule.
 *
 * The cards, frames and chat bubbles are each design's board's (boardArt.ts, designArt.tsx); the
 * racks are carved in wood and the premium tables carry one emblem (carved.ts, RackBody.tsx). Gur's
 * tiles are plain white in every design but Obsidian Gold Elite, which is black throughout: what
 * matters on a tile is the colour of its number, so nothing else on it has one, but for the coloured
 * underside every design's tiles stand on. Kosovo Diamond carries Kosovo's map and its six stars and
 * Albanian Eagle Diamond the double-headed eagle, both the supplied flags' own (flagPaths.ts,
 * emblems.tsx).
 *
 * Every player sees their own table, tiles, cards and rack. Others see your avatar, frame, chat
 * bubble, title and #owner; your tiles when you close a Gur round, your cards when you win a
 * Pishpirik game. The ids are the database's (supabase/migrations/0009_shop.sql).
 */
export const COIN_DESIGNS = ['emeraldFelt', 'arcticBlue', 'sunsetCoral', 'walnutPlus'] as const;
export const PREMIUM_DESIGNS = [
  'kosovoDiamond',
  'eagleDiamond',
  'obsidianElite',
  'royalGoldLuxe',
  'emeraldRoyal',
  'infernoOnyx',
] as const;
export const themeIds = ['classic', ...COIN_DESIGNS, ...PREMIUM_DESIGNS] as const;
export type ThemeId = (typeof themeIds)[number];

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (themeIds as readonly string[]).includes(value);
}

export function isPremium(design: ThemeId): boolean {
  return (PREMIUM_DESIGNS as readonly string[]).includes(design);
}

export type CardPalette = {
  /** A number card's face: its colour and light. */
  face: string;
  faceImage: string;
  /** Its edge: a fine line on a coin design's card, the gold frame on a premium one. */
  edge: string;
  gold: boolean;
  /** A dark face (Obsidian's): its black suits are printed in ivory. */
  dark: boolean;
  red: string;
  black: string;
  /** The back's colour, under its picture while that loads. */
  back: string;
};

export type TilePalette = {
  face: string;
  faceImage: string;
  edge: string;
  /** A discard out of the game: a darker face, the ink stays strong. */
  gone: string;
  /** One ink per tile colour, far apart on this face, so all four stay clear at a glance. */
  ink: Record<Color, string>;
  /** The star on the printed joker. */
  star: string;
  /** The tile's underside, seen as a thin line at its foot and in the stacks in the middle: the design's colour. */
  base: string;
  /** How thick the edge is (Obsidian's gold rim), and the light it gives off. */
  ring?: number;
  glow?: string;
};

export type Theme = { card: CardPalette; tile: TilePalette };

/** A light card face, as on the boards: ivory, lit from the top. */
const ivory = {
  face: '#FBF6EA',
  faceImage: 'linear-gradient(165deg, #FFFDF7 0%, #FAF3E4 55%, #EFE4CC 100%)',
  dark: false,
  red: '#B5122B',
  black: '#151515',
} as const;

/** Inks for Obsidian's black tiles: the same four colours, bright enough to stand out on black. */
const onBlack: Record<Color, string> = { red: '#FF5C61', yellow: '#FFCB26', blue: '#58ADFF', black: '#FFFFFF' };

/** A plain white tile, standing on the design's colour. */
const whiteTile = (base: string): TilePalette => ({
  face: colors.tileFace,
  faceImage: material.tileFace,
  edge: colors.tileEdge,
  base,
  gone: colors.tileGone,
  ink: tileInk,
  star: colors.star,
});

export const themes: Record<Exclude<ThemeId, 'classic'>, Theme> = {
  // ---------- for coins: board 1 ----------
  emeraldFelt: {
    card: { ...ivory, edge: '#D6CDB9', gold: false, back: '#0F4A2E' },
    tile: whiteTile('#2F7D55'),
  },
  arcticBlue: {
    card: { ...ivory, black: '#10254A', edge: '#C9D6E4', gold: false, back: '#173E86' },
    tile: whiteTile('#7FA9D6'),
  },
  sunsetCoral: {
    card: { ...ivory, edge: '#DECBB4', gold: false, back: '#9E2B1E' },
    tile: whiteTile('#D2705A'),
  },
  walnutPlus: {
    card: { ...ivory, red: '#9A3412', edge: '#D3C1A2', gold: false, back: '#3E2414' },
    tile: whiteTile('#8A5F3C'),
  },
  // ---------- for real money: boards 2 and 3 ----------
  kosovoDiamond: {
    card: { ...ivory, edge: '#C9A04A', gold: true, back: '#102A6E' },
    tile: whiteTile('#2F55B0'),
  },
  eagleDiamond: {
    card: { ...ivory, red: '#C8101E', edge: '#C9A04A', gold: true, back: '#7A0A0A' },
    tile: whiteTile('#B3202A'),
  },
  obsidianElite: {
    card: {
      face: '#141414',
      faceImage: 'linear-gradient(165deg, #262626 0%, #161616 55%, #080808 100%)',
      edge: '#C9A04A',
      gold: true,
      dark: true,
      red: '#FF8585',
      black: '#FFF1C4',
      back: '#101010',
    },
    // The one black tile: this design is black throughout.
    tile: {
      face: '#0B0B0B',
      faceImage: 'linear-gradient(180deg, #262626 0%, #0B0B0B 100%)',
      edge: '#E2B54E',
      base: '#A67C2E',
      ring: 2,
      glow: 'rgba(226, 181, 78, 0.35)',
      gone: '#2B2826',
      ink: onBlack,
      star: '#D9A6FF',
    },
  },
  royalGoldLuxe: {
    card: { ...ivory, edge: '#C9A04A', gold: true, back: '#EFE2C4' },
    tile: whiteTile('#CDA046'),
  },
  emeraldRoyal: {
    card: { ...ivory, edge: '#C9A04A', gold: true, back: '#0B4A30' },
    tile: whiteTile('#14754C'),
  },
  infernoOnyx: {
    card: { ...ivory, red: '#C2261A', edge: '#E0661E', gold: true, back: '#141110' },
    tile: whiteTile('#D9712A'),
  },
};

/**
 * The design the pieces on screen are drawn in: the viewer's own (each player sees their own
 * tiles and cards), a showcase's (the closer's tiles, the winner's cards) or a preview's.
 */
export const ThemeContext = createContext<ThemeId>('classic');

export function useThemeId(): ThemeId {
  return useContext(ThemeContext);
}
