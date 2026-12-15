import { createContext, useContext } from 'react';
import type { Color } from '@gur/engine';

/**
 * The designs, for every kind of item the shop sells: Classic (the game's own look, unchanged)
 * plus four designs for coins and six for real money. This file holds how Gur's tiles and
 * Pishpirik's cards look in each; skins.ts holds the table, the rack, the avatar frame and the
 * chat bubble. A design is only how things look: it never touches a rule.
 *
 * Kosovo Diamond carries Kosovo's map and its six stars and Albanian Eagle Diamond the
 * double-headed eagle, both from the supplied flags (emblems.tsx); the other marks are original.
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

/** How a card back is decorated, inside its frame. */
export type BackMark = 'star' | 'kosovo' | 'eagle' | 'flower' | 'snowflake' | 'fleur' | 'flame';

export type CardPalette = {
  face: string;
  /** A gradient over the face, or none for a flat one. */
  faceImage: string;
  edge: string;
  /** A dark face needs no white bevel at its edge. */
  dark: boolean;
  red: string;
  black: string;
  /** Court cards: the panel behind king and queen of each colour, and the jack's gold. */
  redTint: string;
  blackTint: string;
  goldTint: string;
  gold: string;
  goldDeep: string;
  back: string;
  backImage: string;
  backEdge: string;
  /** The fine double frame inside the back. */
  backFrame: string;
  mark: BackMark;
  /** The mark's colours: its main colour and an accent. */
  markColor: string;
  markAccent: string;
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
};

export type Theme = { card: CardPalette; tile: TilePalette };

/** Inks for a dark tile face: four colours that stay apart on black, navy or green. */
const onDark: Record<Color, string> = { red: '#FF777D', yellow: '#FFE064', blue: '#80C5FF', black: '#FFFFFF' };
/** Inks for a light tile face: the classic four, deep enough for ivory and white. */
const onLight: Record<Color, string> = { red: '#A80D26', yellow: '#754800', blue: '#1246A0', black: '#16130F' };

/** An ivory card face, warm or cool, and the court panels that go with it. */
const ivory = {
  face: '#FFF9EC',
  faceImage: 'linear-gradient(165deg, #FFFDF6 0%, #FBF4E2 55%, #EFE5CC 100%)',
  dark: false,
  red: '#B5122B',
  black: '#17130E',
  redTint: '#FBE8EA',
  blackTint: '#ECEAE6',
  goldTint: '#FBF0CF',
  gold: '#D0A650',
  goldDeep: '#9C7424',
} as const;

export const themes: Record<Exclude<ThemeId, 'classic'>, Theme> = {
  // ---------- for coins ----------
  // Rich green felt and cream: an ivory card with a green trim, the flower on a green back, green tiles.
  emeraldFelt: {
    card: {
      ...ivory,
      edge: '#1E6B45',
      blackTint: '#E3F0E6',
      back: '#114A30',
      backImage: 'linear-gradient(160deg, #1A6A44 0%, #114A30 55%, #0A3521 100%)',
      backEdge: '#0A3521',
      backFrame: 'rgba(240, 226, 180, 0.8)',
      mark: 'flower',
      markColor: '#F2E6C2',
      markAccent: '#D9B45A',
    },
    tile: {
      face: '#0F3E28',
      faceImage: 'linear-gradient(180deg, #103D2A 0%, #0F3E28 60%, #0A2E1D 100%)',
      edge: '#2E7A52',
      ring: 1.5,
      gone: '#20352A',
      ink: onDark,
      star: '#F5C451',
    },
  },
  // Crisp white and ice blue: white cards, the snowflake on a deep blue back, white tiles with a blue edge.
  arcticBlue: {
    card: {
      ...ivory,
      face: '#FBFDFF',
      faceImage: 'linear-gradient(165deg, #FFFFFF 0%, #F2F7FC 55%, #DFEAF5 100%)',
      edge: '#6FA3D6',
      black: '#10284A',
      blackTint: '#E2ECF8',
      goldTint: '#EAF2FB',
      back: '#164C8E',
      backImage: 'linear-gradient(160deg, #2466B3 0%, #164C8E 55%, #0D3466 100%)',
      backEdge: '#0D3466',
      backFrame: 'rgba(225, 240, 255, 0.85)',
      mark: 'snowflake',
      markColor: '#F2F8FF',
      markAccent: '#9CCBFF',
    },
    tile: {
      face: '#F8FBFF',
      faceImage: 'linear-gradient(180deg, #FFFFFF 0%, #F0F6FC 60%, #DCE8F4 100%)',
      edge: '#8DBBEA',
      ring: 1.5,
      glow: 'rgba(120, 180, 255, 0.35)',
      gone: '#C9D6E3',
      ink: onLight,
      star: '#1F6FD0',
    },
  },
  // Warm coral and gold: cream cards and tiles, the flower in cream on a coral back.
  sunsetCoral: {
    card: {
      ...ivory,
      edge: '#D2654F',
      redTint: '#FCE3DA',
      back: '#A3362B',
      backImage: 'linear-gradient(160deg, #C8503C 0%, #A3362B 55%, #7A241C 100%)',
      backEdge: '#6E1F18',
      backFrame: 'rgba(252, 226, 190, 0.85)',
      mark: 'flower',
      markColor: '#FCE6C4',
      markAccent: '#F2B35C',
    },
    tile: {
      face: '#FFF4E6',
      faceImage: 'linear-gradient(180deg, #FFFAF2 0%, #FCEEDB 60%, #F2DCC0 100%)',
      edge: '#E07A5F',
      ring: 1.5,
      gone: '#E6CDB4',
      ink: onLight,
      star: '#D2654F',
    },
  },
  // Walnut and a touch of gold: ivory cards with a brown trim, the fleur on a walnut back, walnut tiles.
  walnutPlus: {
    card: {
      ...ivory,
      edge: '#7A4A2C',
      blackTint: '#EFE6DA',
      back: '#4A2C18',
      backImage: 'linear-gradient(160deg, #6A4024 0%, #4A2C18 55%, #301B0E 100%)',
      backEdge: '#2A170B',
      backFrame: 'rgba(222, 186, 120, 0.8)',
      mark: 'fleur',
      markColor: '#E2BE7A',
      markAccent: '#F3DCA8',
    },
    tile: {
      face: '#2A1A11',
      faceImage: 'linear-gradient(180deg, #352014 0%, #2A1A11 60%, #1A100A 100%)',
      edge: '#9A6A3A',
      ring: 1.5,
      gone: '#443020',
      ink: onDark,
      star: '#E8C77A',
    },
  },
  // ---------- for real money ----------
  // Kosovo's blue and gold: ivory cards with a gold edge, the map and its six stars on a blue back, blue tiles.
  kosovoDiamond: {
    card: {
      ...ivory,
      edge: '#C9A04A',
      black: '#14306A',
      blackTint: '#E4EAF6',
      back: '#1A3F8F',
      backImage: 'linear-gradient(160deg, #2A5BC0 0%, #1A3F8F 55%, #0E2760 100%)',
      backEdge: '#C9A04A',
      backFrame: 'rgba(222, 186, 96, 0.9)',
      mark: 'kosovo',
      markColor: '#d0a650',
      markAccent: '#ffffff',
    },
    tile: {
      face: '#10254E',
      faceImage: 'linear-gradient(180deg, #142D62 0%, #10254E 60%, #091832 100%)',
      edge: '#E2BE6A',
      ring: 2.5,
      glow: 'rgba(226, 190, 106, 0.45)',
      gone: '#24385B',
      ink: onDark,
      star: '#F2C14E',
    },
  },
  // Albania's red and black: ivory cards with a red edge, the black eagle on a red back, black tiles in red.
  eagleDiamond: {
    card: {
      ...ivory,
      edge: '#C8212D',
      red: '#D41920',
      black: '#151515',
      redTint: '#FBE6E6',
      back: '#D40000',
      backImage: 'linear-gradient(160deg, #FF2A2A 0%, #D40000 55%, #9A0000 100%)',
      backEdge: '#5E0000',
      backFrame: 'rgba(0, 0, 0, 0.55)',
      mark: 'eagle',
      markColor: '#000000',
      markAccent: '#D9A93E',
    },
    tile: {
      face: '#141212',
      faceImage: 'linear-gradient(180deg, #221E1E 0%, #141212 60%, #0C0B0B 100%)',
      edge: '#E8202E',
      ring: 2.5,
      glow: 'rgba(255, 40, 40, 0.55)',
      gone: '#352F30',
      ink: onDark,
      star: '#FF5A5F',
    },
  },
  // Matte black and fine gold: ivory cards with a gold edge, a gold star on a black back, black tiles in gold.
  obsidianElite: {
    card: {
      ...ivory,
      face: '#171717',
      faceImage: 'linear-gradient(165deg, #292929 0%, #171717 55%, #0A0A0A 100%)',
      dark: true,
      red: '#FF8585',
      black: '#FFF1C4',
      edge: '#C9A04A',
      redTint: '#392325',
      blackTint: '#29251E',
      goldTint: '#342A16',
      back: '#121212',
      backImage: 'linear-gradient(160deg, #222222 0%, #121212 55%, #070707 100%)',
      backEdge: '#B8913F',
      backFrame: 'rgba(222, 186, 96, 0.85)',
      mark: 'star',
      markColor: '#E2BE6A',
      markAccent: '#FFF1C4',
    },
    tile: {
      face: '#151515',
      faceImage: 'linear-gradient(180deg, #232323 0%, #151515 60%, #0B0B0B 100%)',
      edge: '#D9B45A',
      ring: 2.5,
      glow: 'rgba(226, 190, 106, 0.35)',
      gone: '#35302A',
      ink: onDark,
      star: '#E8C77A',
    },
  },
  // Brilliant gold and ivory: ivory cards in gold, a gold star on an ivory-and-gold back, ivory tiles.
  royalGoldLuxe: {
    card: {
      ...ivory,
      edge: '#C9A04A',
      back: '#F3E6C6',
      backImage: 'linear-gradient(160deg, #FFF7E2 0%, #F3E6C6 45%, #E2CB94 100%)',
      backEdge: '#B8913F',
      backFrame: 'rgba(176, 132, 52, 0.95)',
      mark: 'star',
      markColor: '#C08A2E',
      markAccent: '#7A5212',
    },
    tile: {
      face: '#FFF8E8',
      faceImage: 'linear-gradient(180deg, #FFFDF5 0%, #FBF0D6 60%, #F0DDB0 100%)',
      edge: '#D4A64A',
      ring: 2.5,
      glow: 'rgba(255, 215, 120, 0.45)',
      gone: '#E2D2AE',
      ink: onLight,
      star: '#B8862C',
    },
  },
  // Deep emerald with gold trim: ivory cards, a gold star on an emerald back, emerald tiles in gold.
  emeraldRoyal: {
    card: {
      ...ivory,
      edge: '#C9A04A',
      blackTint: '#E1EFE4',
      back: '#0B4F33',
      backImage: 'linear-gradient(160deg, #157A4E 0%, #0B4F33 55%, #053321 100%)',
      backEdge: '#B8913F',
      backFrame: 'rgba(222, 186, 96, 0.9)',
      mark: 'star',
      markColor: '#E2BE6A',
      markAccent: '#3FD08A',
    },
    tile: {
      face: '#0B3323',
      faceImage: 'linear-gradient(180deg, #103D2B 0%, #0B3323 60%, #06261A 100%)',
      edge: '#D9B45A',
      ring: 2.5,
      glow: 'rgba(226, 190, 106, 0.4)',
      gone: '#20352A',
      ink: onDark,
      star: '#F5C451',
    },
  },
  // Black obsidian with ember accents: ivory cards with a dark-red court, the flame on an onyx back, black tiles glowing orange.
  infernoOnyx: {
    card: {
      ...ivory,
      edge: '#E0661E',
      red: '#C2261A',
      redTint: '#FBE4D8',
      blackTint: '#EDE7E2',
      back: '#151313',
      backImage: 'linear-gradient(160deg, #2A2422 0%, #151313 55%, #080707 100%)',
      backEdge: '#E0661E',
      backFrame: 'rgba(255, 140, 50, 0.8)',
      mark: 'flame',
      markColor: '#FF8A2A',
      markAccent: '#FFD27A',
    },
    tile: {
      face: '#161312',
      faceImage: 'linear-gradient(180deg, #241E1B 0%, #161312 60%, #0B0909 100%)',
      edge: '#FF7A1A',
      ring: 2.5,
      glow: 'rgba(255, 120, 30, 0.6)',
      gone: '#3A2E28',
      ink: onDark,
      star: '#FF8A2A',
    },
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
