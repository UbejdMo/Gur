import type { ImageSourcePropType } from 'react-native';
import { colors, material } from '@/theme';
import type { ThemeId } from './themes';

/**
 * The table (rail, inlay and felt, for both games) in each design, and the avatars. Classic is the
 * card room as it always was. Every table is plain cloth under the lamp, in a rail with a line of
 * metal round the cloth; a coin design has its glyph in the middle, faint, a premium one its emblem
 * (`TableEmblem` in designArt.tsx). Each player sees their own table. Gur's racks are in carved.ts.
 */

export type TableSkin = {
  /** The felt's colour and its light (brightest under the lamp). */
  felt: string;
  feltLit: string;
  rail: string;
  railImage: string;
  railSide: string;
  inlay: string;
  /** A coin design's glyph in the middle of the felt, faint, in this colour; or none. */
  mark: string | null;
};

const brassInlay = material.brass;
const gold = 'linear-gradient(180deg, #FBE7A8 0%, #D9B45A 40%, #A9823A 70%, #F0D58C 100%)';
const silver = 'linear-gradient(180deg, #F4F8FC 0%, #BCCADB 45%, #8597AE 75%, #E3EBF4 100%)';
const copper = 'linear-gradient(180deg, #FFD3B8 0%, #E0866A 45%, #A64B35 75%, #F4B49A 100%)';
const ember = 'linear-gradient(180deg, #FFD27A 0%, #FF8A2A 40%, #B8400E 75%, #FFB05A 100%)';
const blackWood = 'linear-gradient(180deg, #3A3A3A 0%, #222222 30%, #141414 70%, #060606 100%)';

const felt = (centre: string, mid: string, edge: string, dark: string) =>
  `radial-gradient(ellipse at 50% 42%, ${centre} 0%, ${mid} 32%, ${edge} 70%, ${dark} 100%)`;
export const tableSkins: Record<ThemeId, TableSkin> = {
  classic: {
    felt: colors.felt,
    feltLit: material.feltLit,
    rail: colors.wood,
    railImage: material.wood,
    railSide: material.woodSide,
    inlay: brassInlay,
    mark: null,
  },
  emeraldFelt: {
    felt: '#16684A',
    feltLit: felt('#2FA06C', '#1E7E52', '#13603D', '#0A3D27'),
    rail: '#5B331D',
    railImage: material.wood,
    railSide: material.woodSide,
    inlay: gold,
    mark: 'rgb(242, 230, 194)',
  },
  arcticBlue: {
    felt: '#1F5486',
    feltLit: felt('#3E86C4', '#2A6AA4', '#1C4E80', '#0F3258'),
    rail: '#D9E4EF',
    railImage: 'linear-gradient(180deg, #F6FAFE 0%, #D9E4EF 30%, #AFC2D6 75%, #8EA4BC 100%)',
    railSide: 'linear-gradient(180deg, #7F93A9 0%, #4E5F73 100%)',
    inlay: silver,
    mark: 'rgb(240, 248, 255)',
  },
  sunsetCoral: {
    felt: '#8A3A30',
    feltLit: felt('#C2604A', '#A3473A', '#7E3229', '#511E18'),
    rail: '#5B331D',
    railImage: material.wood,
    railSide: material.woodSide,
    inlay: copper,
    mark: 'rgb(252, 230, 196)',
  },
  walnutPlus: {
    felt: '#4A3322',
    feltLit: felt('#75523A', '#5C402C', '#45301F', '#2A1C11'),
    rail: '#3A2213',
    railImage: 'linear-gradient(180deg, #6A4024 0%, #4A2C18 22%, #351E0F 60%, #1F1007 100%)',
    railSide: material.woodSide,
    inlay: gold,
    mark: 'rgb(226, 190, 122)',
  },
  kosovoDiamond: {
    // The flag's own blue, under its map and six stars.
    felt: '#1F48A4',
    feltLit: felt('#3A6BD2', '#2856B8', '#1C4193', '#0F2860'),
    rail: '#12295C',
    railImage: 'linear-gradient(180deg, #2F5099 0%, #1B3A78 25%, #12295C 65%, #0A1A40 100%)',
    railSide: 'linear-gradient(180deg, #0B1B40 0%, #050C1E 100%)',
    inlay: gold,
    mark: null,
  },
  eagleDiamond: {
    // The flag's red, deep as cloth, under its black eagle.
    felt: '#9A121A',
    feltLit: felt('#CC222C', '#AE1821', '#86101A', '#52080F'),
    rail: '#1A1514',
    railImage: 'linear-gradient(180deg, #423937 0%, #2A2422 28%, #1A1615 68%, #0C0A09 100%)',
    railSide: 'linear-gradient(180deg, #0E0B0A 0%, #000000 100%)',
    inlay: gold,
    mark: null,
  },
  obsidianElite: {
    // Black, but not as black as the horse on it.
    felt: '#262524',
    feltLit: felt('#454341', '#343230', '#232221', '#100F0F'),
    rail: '#121212',
    railImage: blackWood,
    railSide: 'linear-gradient(180deg, #0A0A0A 0%, #000000 100%)',
    inlay: gold,
    mark: null,
  },
  royalGoldLuxe: {
    // Old gold, dark enough for the crown on it to shine.
    felt: '#543C15',
    feltLit: felt('#83632B', '#6A4E20', '#4C3714', '#2A1D09'),
    rail: '#EDE0C4',
    railImage: 'linear-gradient(180deg, #FFF8E6 0%, #F0E4C8 30%, #DCC79C 75%, #C4AA74 100%)',
    railSide: 'linear-gradient(180deg, #A88A52 0%, #6E5630 100%)',
    inlay: gold,
    mark: null,
  },
  emeraldRoyal: {
    felt: '#0D5236',
    feltLit: felt('#1C8056', '#126544', '#0B4C33', '#052C1D'),
    rail: '#0A3A26',
    railImage: 'linear-gradient(180deg, #17684A 0%, #0D4A31 25%, #083522 65%, #031C11 100%)',
    railSide: 'linear-gradient(180deg, #052A1B 0%, #01130B 100%)',
    inlay: gold,
    mark: null,
  },
  infernoOnyx: {
    felt: '#231C19',
    feltLit: felt('#46382F', '#332822', '#211A17', '#0F0B0A'),
    rail: '#1A1614',
    railImage: 'linear-gradient(180deg, #3C3431 0%, #26201E 30%, #171312 70%, #080606 100%)',
    railSide: 'linear-gradient(180deg, #1C0C06 0%, #0A0302 100%)',
    inlay: ember,
    mark: null,
  },
};

/** The ten avatars, for coins only (drawn from the design boards). */
export const AVATAR_IDS = [
  'tileMaster',
  'cardExpert',
  'aceStrategist',
  'jokerSmile',
  'queenOfHearts',
  'kingOfSpades',
  'blueTileGuardian',
  'yellowTileThinker',
  'redTileChallenger',
  'blackTileTactician',
] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && (AVATAR_IDS as readonly string[]).includes(value);
}

/* eslint-disable @typescript-eslint/no-require-imports -- images are bundled with require */
export const avatarImages: Record<AvatarId, ImageSourcePropType> = {
  tileMaster: require('../../assets/avatars/tileMaster.jpg'),
  cardExpert: require('../../assets/avatars/cardExpert.jpg'),
  aceStrategist: require('../../assets/avatars/aceStrategist.jpg'),
  jokerSmile: require('../../assets/avatars/jokerSmile.jpg'),
  queenOfHearts: require('../../assets/avatars/queenOfHearts.jpg'),
  kingOfSpades: require('../../assets/avatars/kingOfSpades.jpg'),
  blueTileGuardian: require('../../assets/avatars/blueTileGuardian.jpg'),
  yellowTileThinker: require('../../assets/avatars/yellowTileThinker.jpg'),
  redTileChallenger: require('../../assets/avatars/redTileChallenger.jpg'),
  blackTileTactician: require('../../assets/avatars/blackTileTactician.jpg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */
