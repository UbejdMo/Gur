import { createContext, useContext } from 'react';
import type { Color } from '@gur/engine';
import type { ThemeId as ServerThemeId } from '@gur/server/protocol';

/**
 * The designs for Gur's tiles and Pishpirik's cards. Classic is the game's own look and stays
 * exactly as it was; the others recolour the same tiles and cards (same sizes, corner indexes,
 * real pip counts, small-card fallback, joker, picked and gone states) and give the cards a back
 * of their own. Kosovo Heritage and Albanian Eagle carry the real emblems from the supplied flags
 * (emblems.tsx); the other backs are original geometric marks.
 *
 * A design is only how the pieces look: it never touches a rule. Which design a round uses is
 * decided by the server (the Pishpirik dealer's, the Gur starting player's) and sent to everyone.
 */
export const themeIds = ['classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold'] as const;
export type ThemeId = (typeof themeIds)[number];

// The server keeps the same list (apps/server/src/cosmetics.ts); this fails to compile if they drift apart
// (and a test checks they match one for one).
const toServer: ServerThemeId = 'classic' as ThemeId;
const fromServer: ThemeId = 'classic' as ServerThemeId;
void toServer;
void fromServer;

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (themeIds as readonly string[]).includes(value);
}

/** How a card back is decorated, inside its frame. */
export type BackMark = 'star' | 'kosovo' | 'eagle' | 'flower';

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
};

export type Theme = { card: CardPalette; tile: TilePalette };

/** Inks for a dark tile face: four colours that stay apart on black or navy. */
const onDark: Record<Color, string> = { red: '#FF5A5F', yellow: '#F5C451', blue: '#5AAEFF', black: '#F6EEDD' };

export const themes: Record<Exclude<ThemeId, 'classic'>, Theme> = {
  // Matte black, ivory and red ink; four bright tile colours.
  obsidian: {
    card: {
      face: '#17181C',
      faceImage: 'linear-gradient(165deg, #202227 0%, #17181C 60%, #111215 100%)',
      edge: '#3E3F45',
      dark: true,
      red: '#FF5A5F',
      black: '#F3EBDD',
      redTint: '#2B1D20',
      blackTint: '#24262C',
      goldTint: '#2B2618',
      gold: '#D9B45A',
      goldDeep: '#D9B45A',
      back: '#111215',
      backImage: 'linear-gradient(160deg, #1C1D22 0%, #111215 60%, #0A0A0C 100%)',
      backEdge: '#2E2F35',
      backFrame: 'rgba(243, 235, 221, 0.55)',
      mark: 'star',
      markColor: '#F3EBDD',
      markAccent: '#E23B3B',
    },
    tile: {
      face: '#17181C',
      faceImage: 'linear-gradient(180deg, #24262B 0%, #17181C 60%, #111215 100%)',
      edge: '#3E3F45',
      gone: '#303238',
      ink: onDark,
      star: '#F5C451',
    },
  },
  // Kosovo's navy and gold: ivory cards, navy tiles, the map and six stars on the back.
  kosovo: {
    card: {
      face: '#FFF9EC',
      faceImage: 'linear-gradient(165deg, #FFFDF6 0%, #FBF4E2 55%, #EFE5CC 100%)',
      edge: '#CDAE6A',
      dark: false,
      red: '#B51C36',
      black: '#14306A',
      redTint: '#FBE8EA',
      blackTint: '#E4EAF6',
      goldTint: '#FBF0CF',
      gold: '#D0A650',
      goldDeep: '#9C7424',
      back: '#123570',
      backImage: 'linear-gradient(160deg, #1A4590 0%, #123570 55%, #0B2350 100%)',
      backEdge: '#0B2350',
      backFrame: 'rgba(208, 166, 80, 0.85)',
      mark: 'kosovo',
      markColor: '#d0a650',
      markAccent: '#ffffff',
    },
    tile: {
      face: '#13284F',
      faceImage: 'linear-gradient(180deg, #1B3666 0%, #13284F 60%, #0D1D3B 100%)',
      edge: '#C9A04A',
      gone: '#263C66',
      ink: { red: '#FF6B6B', yellow: '#F2C14E', blue: '#7CC4FF', black: '#FFF6E0' },
      star: '#F2C14E',
    },
  },
  // Albania's red and black: ivory cards with a red trim, black tiles, the eagle on a red back.
  eagle: {
    card: {
      face: '#FFF8EE',
      faceImage: 'linear-gradient(165deg, #FFFCF6 0%, #FBF1E4 55%, #F0E2CF 100%)',
      edge: '#C8212D',
      dark: false,
      red: '#D41920',
      black: '#151515',
      redTint: '#FBE6E6',
      blackTint: '#ECEBEA',
      goldTint: '#FBF0CF',
      gold: '#D9A93E',
      goldDeep: '#9E7419',
      back: '#E00000',
      backImage: 'linear-gradient(160deg, #FF1A1A 0%, #E00000 55%, #B00000 100%)',
      backEdge: '#8E0000',
      backFrame: 'rgba(0, 0, 0, 0.55)',
      mark: 'eagle',
      markColor: '#000000',
      markAccent: '#D9A93E',
    },
    tile: {
      face: '#151515',
      faceImage: 'linear-gradient(180deg, #222222 0%, #151515 60%, #0E0E0E 100%)',
      edge: '#C8212D',
      gone: '#333033',
      ink: onDark,
      star: '#FF5A5F',
    },
  },
  // Black faces with gold trim: red suits stay red, black suits are gold, so the two never mix.
  blackGold: {
    card: {
      face: '#141311',
      faceImage: 'linear-gradient(165deg, #1D1B18 0%, #141311 60%, #0E0D0C 100%)',
      edge: '#CFA45B',
      dark: true,
      red: '#F0614F',
      black: '#E8C77A',
      redTint: '#2A1B17',
      blackTint: '#2A2418',
      goldTint: '#2E2715',
      gold: '#E8C77A',
      goldDeep: '#E8C77A',
      back: '#0F0E0D',
      backImage: 'linear-gradient(160deg, #1A1816 0%, #0F0E0D 60%, #080807 100%)',
      backEdge: '#8C6A2E',
      backFrame: 'rgba(232, 199, 122, 0.8)',
      mark: 'flower',
      markColor: '#E8C77A',
      markAccent: '#B88A3A',
    },
    tile: {
      face: '#141311',
      faceImage: 'linear-gradient(180deg, #211E1A 0%, #141311 60%, #0D0C0B 100%)',
      edge: '#CFA45B',
      gone: '#35302A',
      ink: onDark,
      star: '#E8C77A',
    },
  },
  // Warm metallic gold faces with dark ink, and the eagle in gold on a deep red back.
  royalGold: {
    card: {
      face: '#F2D082',
      faceImage: 'linear-gradient(165deg, #FBE7AE 0%, #F2D082 45%, #D9AE55 100%)',
      edge: '#98681D',
      dark: false,
      red: '#8A0F24',
      black: '#22170C',
      redTint: '#F7DDA0',
      blackTint: '#F7DDA0',
      goldTint: '#FBE7AE',
      gold: '#8A5A12',
      goldDeep: '#6E4508',
      back: '#5E0F1E',
      backImage: 'linear-gradient(160deg, #7A1628 0%, #5E0F1E 55%, #420A15 100%)',
      backEdge: '#3A0812',
      backFrame: 'rgba(242, 208, 130, 0.85)',
      mark: 'eagle',
      markColor: '#E8C46E',
      markAccent: '#E8C46E',
    },
    tile: {
      face: '#F2D082',
      faceImage: 'linear-gradient(180deg, #FBE7AE 0%, #F2D082 50%, #D9AE55 100%)',
      edge: '#98681D',
      gone: '#C9A660',
      ink: { red: '#9E0E26', yellow: '#B05300', blue: '#0B3A8C', black: '#1A1209' },
      star: '#6E2BB0',
    },
  },
};

/** The design the pieces on screen are drawn in; Classic unless a round or a preview says otherwise. */
export const ThemeContext = createContext<ThemeId>('classic');

export function useThemeId(): ThemeId {
  return useContext(ThemeContext);
}
