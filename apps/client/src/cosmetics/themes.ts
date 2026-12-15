import { createContext, useContext } from 'react';
import type { Color } from '@gur/engine';

/**
 * The designs, for every kind of item the shop sells: Classic (the game's own look, unchanged)
 * plus four designs for coins and six for real money. This file holds how Gur's tiles and
 * Pishpirik's cards look in each; skins.ts holds the table, the rack, the avatar frame and the
 * chat bubble. A design is only how things look: it never touches a rule.
 *
 * Each design is drawn after its design board: its pictures are in boardArt.ts, the rest of its
 * dress in designArt.tsx. Kosovo Diamond carries Kosovo's map and its six stars and Albanian Eagle
 * Diamond the double-headed eagle, both the supplied flags' own (flagPaths.ts, emblems.tsx).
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
  /** How thick the edge is (a premium tile's metal rim), and the light it gives off. */
  ring?: number;
  glow?: string;
  /** Each tile's face a little in its own colour, as on the coin boards. */
  tints?: Record<Color, string>;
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

/**
 * Inks for a light tile face, as on the boards but deep enough to read on ivory and on every tint
 * (4.5 to 1 or more against each face, the test checks).
 */
const onLight: Record<Color, string> = { red: '#A80D26', yellow: '#754800', blue: '#1246A0', black: '#16130F' };
/** Inks for a dark tile face: the boards' bright four, light enough to read on black, navy or green. */
const onDark: Record<Color, string> = { red: '#FF777D', yellow: '#FFE064', blue: '#80C5FF', black: '#FFFFFF' };

/** A coin design's tile, after board 1: ivory, each face tinted by its ink. */
const coinTile = (blue: string, blueFace: string): TilePalette => ({
  face: '#EFEAE0',
  faceImage: 'linear-gradient(180deg, #FFFFFF 0%, #F4EFE6 55%, #E3DCCF 100%)',
  edge: '#CFC6B6',
  ring: 1,
  gone: '#D2CBBE',
  ink: { ...onLight, blue },
  star: '#8A5A00',
  tints: { red: '#F6EADA', blue: blueFace, black: '#E7E6E4', yellow: '#F7E1A8' },
});

/** A dark premium tile in its rim. */
const darkTile = (
  top: string,
  bottom: string,
  edge: string,
  glow: string,
  gone = '#3A3530',
  ink = onDark,
): TilePalette => ({
  face: bottom,
  faceImage: `linear-gradient(180deg, ${top} 0%, ${bottom} 100%)`,
  edge,
  ring: 2.5,
  glow,
  gone,
  ink,
  star: ink.yellow,
});

export const themes: Record<Exclude<ThemeId, 'classic'>, Theme> = {
  // ---------- for coins: board 1 ----------
  emeraldFelt: {
    card: { ...ivory, edge: '#D6CDB9', gold: false, back: '#0F4A2E' },
    tile: coinTile('#056066', '#E1ECE8'),
  },
  arcticBlue: {
    card: { ...ivory, black: '#10254A', edge: '#C9D6E4', gold: false, back: '#173E86' },
    tile: coinTile('#0748AD', '#DDE7F1'),
  },
  sunsetCoral: {
    card: { ...ivory, edge: '#DECBB4', gold: false, back: '#9E2B1E' },
    tile: coinTile('#0748AD', '#E2E8EE'),
  },
  walnutPlus: {
    card: { ...ivory, red: '#9A3412', edge: '#D3C1A2', gold: false, back: '#3E2414' },
    tile: coinTile('#0748AD', '#DCE8F2'),
  },
  // ---------- for real money: boards 2 and 3 ----------
  kosovoDiamond: {
    card: { ...ivory, edge: '#C9A04A', gold: true, back: '#102A6E' },
    tile: darkTile('#1A2C5A', '#0A1534', '#E2B54E', 'rgba(226, 181, 78, 0.45)', '#24385B'),
  },
  eagleDiamond: {
    card: { ...ivory, red: '#C8101E', edge: '#C9A04A', gold: true, back: '#7A0A0A' },
    tile: darkTile('#2A1C1C', '#0A0606', '#E2B54E', 'rgba(255, 60, 40, 0.45)'),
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
    tile: darkTile('#262626', '#0B0B0B', '#E2B54E', 'rgba(226, 181, 78, 0.35)'),
  },
  royalGoldLuxe: {
    card: { ...ivory, edge: '#C9A04A', gold: true, back: '#EFE2C4' },
    tile: {
      face: '#F6E6CB',
      faceImage: 'linear-gradient(180deg, #FFF9EC 0%, #F8EAD2 55%, #EED8B2 100%)',
      edge: '#D9A63E',
      ring: 2.5,
      glow: 'rgba(255, 210, 120, 0.45)',
      gone: '#E2D3B5',
      ink: { ...onLight, blue: '#0B2F78' },
      star: '#8A5A00',
    },
  },
  emeraldRoyal: {
    card: { ...ivory, edge: '#C9A04A', gold: true, back: '#0B4A30' },
    tile: darkTile('#0E3B27', '#06261A', '#E2B54E', 'rgba(63, 208, 138, 0.35)', '#20352A', {
      ...onDark,
      black: '#FFF6DD',
    }),
  },
  infernoOnyx: {
    card: { ...ivory, red: '#C2261A', edge: '#E0661E', gold: true, back: '#141110' },
    tile: darkTile('#221E1C', '#090807', '#FF7A1A', 'rgba(255, 110, 20, 0.6)', '#3A2E28', {
      ...onDark,
      black: '#FFF6DD',
    }),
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
