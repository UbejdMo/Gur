import { Platform } from 'react-native';
import type { ViewStyle } from 'react-native';
import type { Color } from '@gur/engine';

/**
 * Gurik's look, shared by Gur and the screens around both games: a card room at night. A warm
 * lamp over a walnut table with a brass inlay and green baize, dark leather plaques, ivory text
 * and serif titles. The same materials as Pishpirik's own `pishpirik/look.ts`, so both games
 * sit in one room.
 *
 * Gradients are CSS strings in `backgroundImage`, which React Native draws on phones too.
 */
export const colors = {
  /** The room around the table: near black, warmed by the lamp. */
  backdrop: '#0E0C0A',
  /** Dark leather: panels, plaques and popovers. */
  backdropPanel: '#1E1813',
  /** A brass hairline around leather. */
  panelEdge: 'rgba(212, 174, 98, 0.45)',
  /** The background of a whole screen (Gur's menus, lobbies, friends). */
  table: '#0E0C0A',
  /** A panel a step above the room: popovers, dialogs, cards. */
  tableDark: '#1A1410',
  felt: '#1F7149',
  feltEdge: 'rgba(0, 0, 0, 0.22)',
  feltRim: '#2A160A',
  wood: '#5B331D',
  woodPlank: '#4A2817',
  woodLight: '#8A5634',
  woodDark: '#1C0E06',
  bolt: '#D4AE62',
  rack: '#5B331D',
  rackEdge: '#2A160A',
  /** Ivory: fields to write in, and lines of chat. */
  tile: '#FBF6EA',
  /** A Gur tile is plain white, in every design but Obsidian's: only its number's colour speaks. */
  tileFace: '#FFFFFF',
  // A tile that is out of the game (a discard nobody can take): darker face, same strong ink.
  tileGone: '#E0DDD5',
  tileBack: '#F7F5F0',
  tileEdge: '#CFCBC1',
  // The star on the printed joker.
  star: '#7A3FC4',
  /** Ivory, for text on the dark room and leather. */
  text: '#F3EBDD',
  textMuted: 'rgba(243, 235, 221, 0.66)',
  /** Hint text inside a field: readable on the ivory fields and on dark ones. */
  placeholder: '#9A8E7A',
  /** Brass: what is yours, what is live, what to press. */
  accent: '#E2BE6A',
  accentLight: '#F3DA9C',
  jokerBox: '#8E2219',
  selected: '#2F80ED',
  meld: '#5FD08A',
  danger: '#F08A7E',
  overlay: 'rgba(6, 5, 4, 0.72)',
  card: '#FBF6EA',
  cardText: '#2A1A08',
} as const;

/**
 * A phone can be set to larger text. The words round the tiles follow it only this far, as the room at
 * the table is the tiles'; what is drawn on a tile keeps its size (`allowFontScaling={false}`).
 */
export const tableTextMax = 1.2;

/** A serif for titles and names, from the device: Georgia on Apple and the web, the system serif on Android. */
export const serif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
});

export const material = {
  /** The lamp over the middle of the room. */
  roomLight:
    'radial-gradient(ellipse at 50% 30%, rgba(255, 205, 140, 0.16) 0%, rgba(255, 180, 110, 0.06) 38%, rgba(0, 0, 0, 0) 70%)',
  /** Walnut, lit from above. */
  wood: 'linear-gradient(180deg, #7A4A2C 0%, #5B331D 22%, #43240F 60%, #2A160A 100%)',
  woodGrain:
    'linear-gradient(100deg, rgba(255, 220, 180, 0) 0%, rgba(255, 220, 180, 0.07) 18%, rgba(0, 0, 0, 0) 32%, rgba(255, 220, 180, 0.05) 55%, rgba(0, 0, 0, 0) 70%, rgba(255, 220, 180, 0.06) 88%, rgba(0, 0, 0, 0) 100%)',
  /** The thickness of the table, seen below its top. */
  woodSide: 'linear-gradient(180deg, #2A160A 0%, #140904 100%)',
  /** The baize, brightest under the lamp. */
  feltLit: 'radial-gradient(ellipse at 50% 42%, #2C8A5C 0%, #1F7149 30%, #15573A 60%, #0D3F29 88%, #0A3322 100%)',
  /** A fine weave, so the felt is cloth and not paint (drawn at 4 x 4 points). */
  feltWeave:
    'radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.045) 0.6px, rgba(0, 0, 0, 0) 1px), radial-gradient(circle at 3px 2px, rgba(0, 0, 0, 0.07) 0.6px, rgba(0, 0, 0, 0) 1px)',
  brass: 'linear-gradient(180deg, #F6DFA2 0%, #D4AE62 40%, #A9823A 70%, #E2C27C 100%)',
  brassButton: 'linear-gradient(180deg, #F4D995 0%, #DDB566 45%, #B88C3E 100%)',
  /** Plaques carrying a player's name: dark leather. */
  plaque: 'linear-gradient(180deg, rgba(44, 34, 26, 0.96) 0%, rgba(24, 18, 13, 0.96) 100%)',
  /** A larger leather panel: dialogs, setups, the status. */
  panel: 'linear-gradient(180deg, #2A211A 0%, #18120D 100%)',
  /** The joker's box: red leather. */
  joker: 'linear-gradient(180deg, #B83A30 0%, #7E1D16 100%)',
  /** Close: emerald, the colour of a finished hand. */
  close: 'linear-gradient(180deg, #7FE0A2 0%, #3FB06E 50%, #2A8A52 100%)',
  /** A white tile face, with the least shade at its foot. */
  tileFace: 'linear-gradient(180deg, #FFFFFF 0%, #FDFCFA 60%, #F2F0EA 100%)',
} as const;

export const shadow = {
  /** Something lying on the felt. */
  onFelt: '0px 1px 1px rgba(0, 0, 0, 0.35), 0px 3px 6px rgba(0, 0, 0, 0.28)',
  /** Something held above the table. */
  lifted: '0px 10px 24px rgba(0, 0, 0, 0.5), 0px 2px 4px rgba(0, 0, 0, 0.35)',
  plaque: '0px 8px 20px rgba(0, 0, 0, 0.5), inset 0px 1px 0px rgba(255, 240, 210, 0.08)',
} as const;

/** A brass button, raised. Text on it: `colors.cardText`. */
export const brassButton: ViewStyle = {
  backgroundImage: material.brassButton,
  backgroundColor: '#D4AE62',
  borderWidth: 1,
  borderColor: '#7A5A22',
  boxShadow: '0px 3px 0px #6E501C, 0px 8px 16px rgba(0, 0, 0, 0.45), inset 0px 1px 0px rgba(255, 248, 220, 0.7)',
};

/** A quiet button: dark leather with a brass hairline. Text on it: `colors.text`. */
export const leatherButton: ViewStyle = {
  backgroundImage: material.panel,
  backgroundColor: '#1E1813',
  borderWidth: 1,
  borderColor: 'rgba(212, 174, 98, 0.55)',
  boxShadow: '0px 3px 0px #0B0806, 0px 8px 16px rgba(0, 0, 0, 0.4)',
};

/** A leather panel with a brass edge, lifted off the room: dialogs, setups, popovers. */
export const leatherPanel: ViewStyle = {
  backgroundImage: material.panel,
  backgroundColor: colors.tableDark,
  borderWidth: 1,
  borderColor: colors.panelEdge,
  boxShadow: shadow.plaque,
};

/** The whole screen: the dark room, with the lamp's light on it. */
export const room: ViewStyle = {
  backgroundColor: colors.backdrop,
  backgroundImage: material.roomLight,
};

/** A seat's colour as a medallion gradient, from its plain colour. */
export function medallion(color: string): string {
  return `radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0) 45%), linear-gradient(160deg, ${color} 0%, ${color} 55%, rgba(0, 0, 0, 0.35) 100%)`;
}

/**
 * Ink colour for each tile colour: saturated and far apart, so a tile's colour is clear at a glance
 * even when it is small. Yellow is an amber: as yellow as can still be read on white. Every design's
 * white tiles are printed in these four, so the colours are learned once.
 */
export const tileInk: Record<Color, string> = {
  red: '#D4001A',
  yellow: '#D48200',
  blue: '#0A4BD6',
  black: '#0D0D0D',
};
