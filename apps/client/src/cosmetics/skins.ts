import type { ImageSourcePropType } from 'react-native';
import { colors, material } from '@/theme';
import type { BackMark, ThemeId } from './themes';

/**
 * The rest of each design: the table (rail, inlay and felt, for both games), Gur's rack, the
 * frame round a player's picture and the chat bubble. Classic is the card room as it always was.
 * Each player sees their own table and rack; the frame and the bubble are seen by everyone.
 */

export type TableSkin = {
  /** The felt's colour and its light (brightest under the lamp). */
  felt: string;
  feltLit: string;
  /** Marble veins or embers over the felt; none for plain cloth. */
  veins: string | null;
  rail: string;
  railImage: string;
  railSide: string;
  inlay: string;
  /** A faint mark in the middle of the felt, or none. */
  mark: { mark: BackMark; color: string; accent: string } | null;
};

export type RackSkin = {
  body: string;
  bodyImage: string;
  /** Its thickness, below. */
  edge: string;
  plank: string;
  plankImage: string;
  /** The fine line under each row. */
  line: string;
  bolt: string;
};

export type FrameSkin = {
  /** The ring: a gradient of the design's metal. */
  ring: string;
  /** Its fine outer edge. */
  edge: string;
  /** A gem or mark at the top of the ring (on a plate of `plate`'s colour), or none. */
  crest: { mark: BackMark | 'gem'; color: string; accent: string; plate?: string } | null;
  glow: string | null;
};

export type ChatSkin = {
  bubble: string;
  bubbleImage: string | null;
  border: string;
  text: string;
  glow: string | null;
  /** A small mark at the bubble's side, or none. */
  mark: { mark: BackMark; color: string; accent: string } | null;
};

const brassInlay = material.brass;
const gold = 'linear-gradient(180deg, #FBE7A8 0%, #D9B45A 40%, #A9823A 70%, #F0D58C 100%)';
const silver = 'linear-gradient(180deg, #F4F8FC 0%, #BCCADB 45%, #8597AE 75%, #E3EBF4 100%)';
const copper = 'linear-gradient(180deg, #FFD3B8 0%, #E0866A 45%, #A64B35 75%, #F4B49A 100%)';
const ember = 'linear-gradient(180deg, #FFD27A 0%, #FF8A2A 40%, #B8400E 75%, #FFB05A 100%)';
const blackWood = 'linear-gradient(180deg, #3A3A3A 0%, #222222 30%, #141414 70%, #060606 100%)';

const felt = (centre: string, mid: string, edge: string, dark: string) =>
  `radial-gradient(ellipse at 50% 42%, ${centre} 0%, ${mid} 32%, ${edge} 70%, ${dark} 100%)`;
const marble = (vein: string) =>
  `linear-gradient(112deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 22%, ${vein} 23%, rgba(0, 0, 0, 0) 24.5%, rgba(0, 0, 0, 0) 61%, ${vein} 62%, rgba(0, 0, 0, 0) 63%, rgba(0, 0, 0, 0) 100%), linear-gradient(128deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 40%, ${vein} 40.6%, rgba(0, 0, 0, 0) 41.4%, rgba(0, 0, 0, 0) 100%), radial-gradient(ellipse at 22% 70%, rgba(255, 255, 255, 0.05) 0%, rgba(0, 0, 0, 0) 45%), radial-gradient(ellipse at 78% 25%, rgba(255, 255, 255, 0.04) 0%, rgba(0, 0, 0, 0) 40%)`;

export const tableSkins: Record<ThemeId, TableSkin> = {
  classic: {
    felt: colors.felt,
    feltLit: material.feltLit,
    veins: null,
    rail: colors.wood,
    railImage: material.wood,
    railSide: material.woodSide,
    inlay: brassInlay,
    mark: null,
  },
  emeraldFelt: {
    felt: '#16684A',
    feltLit: felt('#2FA06C', '#1E7E52', '#13603D', '#0A3D27'),
    veins: null,
    rail: '#5B331D',
    railImage: material.wood,
    railSide: material.woodSide,
    inlay: gold,
    mark: { mark: 'flower', color: 'rgba(242, 230, 194, 0.10)', accent: 'rgba(217, 180, 90, 0.10)' },
  },
  arcticBlue: {
    felt: '#1F5486',
    feltLit: felt('#3E86C4', '#2A6AA4', '#1C4E80', '#0F3258'),
    veins: null,
    rail: '#D9E4EF',
    railImage: 'linear-gradient(180deg, #F6FAFE 0%, #D9E4EF 30%, #AFC2D6 75%, #8EA4BC 100%)',
    railSide: 'linear-gradient(180deg, #7F93A9 0%, #4E5F73 100%)',
    inlay: silver,
    mark: { mark: 'snowflake', color: 'rgba(240, 248, 255, 0.10)', accent: 'rgba(156, 203, 255, 0.12)' },
  },
  sunsetCoral: {
    felt: '#8A3A30',
    feltLit: felt('#C2604A', '#A3473A', '#7E3229', '#511E18'),
    veins: null,
    rail: '#5B331D',
    railImage: material.wood,
    railSide: material.woodSide,
    inlay: copper,
    mark: { mark: 'flower', color: 'rgba(252, 230, 196, 0.10)', accent: 'rgba(242, 179, 92, 0.12)' },
  },
  walnutPlus: {
    felt: '#4A3322',
    feltLit: felt('#75523A', '#5C402C', '#45301F', '#2A1C11'),
    veins: null,
    rail: '#3A2213',
    railImage: 'linear-gradient(180deg, #6A4024 0%, #4A2C18 22%, #351E0F 60%, #1F1007 100%)',
    railSide: material.woodSide,
    inlay: gold,
    mark: { mark: 'fleur', color: 'rgba(226, 190, 122, 0.10)', accent: 'rgba(243, 220, 168, 0.10)' },
  },
  kosovoDiamond: {
    felt: '#173C88',
    feltLit: felt('#3366C8', '#244FA6', '#183A80', '#0B214F'),
    veins: marble('rgba(150, 190, 255, 0.10)'),
    rail: '#0F2453',
    railImage: 'linear-gradient(180deg, #2B4C94 0%, #17336F 25%, #0F2453 65%, #08173A 100%)',
    railSide: 'linear-gradient(180deg, #0B1B40 0%, #050C1E 100%)',
    inlay: gold,
    mark: { mark: 'kosovo', color: 'rgba(208, 166, 80, 0.20)', accent: 'rgba(255, 255, 255, 0.24)' },
  },
  eagleDiamond: {
    felt: '#1A1616',
    feltLit: felt('#3A2C2C', '#271F1F', '#1A1515', '#0B0909'),
    veins: marble('rgba(230, 40, 40, 0.16)'),
    rail: '#121010',
    railImage: blackWood,
    railSide: 'linear-gradient(180deg, #0B0909 0%, #000000 100%)',
    inlay: 'linear-gradient(180deg, #FF6B6B 0%, #D2202C 45%, #8E0E16 75%, #F05A5A 100%)',
    mark: { mark: 'eagle', color: 'rgba(217, 169, 62, 0.22)', accent: 'rgba(217, 169, 62, 0.22)' },
  },
  obsidianElite: {
    felt: '#151515',
    feltLit: felt('#333333', '#222222', '#161616', '#070707'),
    veins: marble('rgba(226, 190, 106, 0.12)'),
    rail: '#121212',
    railImage: blackWood,
    railSide: 'linear-gradient(180deg, #0A0A0A 0%, #000000 100%)',
    inlay: gold,
    mark: { mark: 'star', color: 'rgba(226, 190, 106, 0.16)', accent: 'rgba(255, 241, 196, 0.16)' },
  },
  royalGoldLuxe: {
    felt: '#4A3614',
    feltLit: felt('#7A5E2A', '#5E461C', '#463313', '#2A1E0A'),
    veins: marble('rgba(255, 230, 160, 0.12)'),
    rail: '#EDE0C4',
    railImage: 'linear-gradient(180deg, #FFF8E6 0%, #F0E4C8 30%, #DCC79C 75%, #C4AA74 100%)',
    railSide: 'linear-gradient(180deg, #A88A52 0%, #6E5630 100%)',
    inlay: gold,
    mark: { mark: 'star', color: 'rgba(255, 220, 140, 0.14)', accent: 'rgba(255, 240, 200, 0.14)' },
  },
  emeraldRoyal: {
    felt: '#0D5236',
    feltLit: felt('#1E8A5C', '#136B46', '#0C4E33', '#052A1B'),
    veins: marble('rgba(120, 255, 190, 0.10)'),
    rail: '#0A3A26',
    railImage: 'linear-gradient(180deg, #17684A 0%, #0D4A31 25%, #083522 65%, #031C11 100%)',
    railSide: 'linear-gradient(180deg, #052A1B 0%, #01130B 100%)',
    inlay: gold,
    mark: { mark: 'star', color: 'rgba(226, 190, 106, 0.18)', accent: 'rgba(63, 208, 138, 0.18)' },
  },
  infernoOnyx: {
    felt: '#181312',
    feltLit: 'radial-gradient(ellipse at 50% 42%, #3A2A24 0%, #251C19 32%, #181312 65%, #3A1406 90%, #5A1E06 100%)',
    veins: marble('rgba(255, 120, 30, 0.22)'),
    rail: '#1A1614',
    railImage: 'linear-gradient(180deg, #3C3431 0%, #26201E 30%, #171312 70%, #080606 100%)',
    railSide: 'linear-gradient(180deg, #2A0E04 0%, #0A0302 100%)',
    inlay: ember,
    mark: { mark: 'flame', color: 'rgba(255, 138, 42, 0.16)', accent: 'rgba(255, 210, 122, 0.16)' },
  },
};

const plankFrom = (top: string, mid: string, bottom: string) =>
  `linear-gradient(180deg, ${top} 0%, ${mid} 30%, ${bottom} 100%)`;

export const rackSkins: Record<ThemeId, RackSkin> = {
  classic: {
    body: colors.wood,
    bodyImage: `${material.woodGrain}, ${material.wood}`,
    edge: colors.woodDark,
    plank: colors.woodPlank,
    plankImage: plankFrom('#2E180B', '#4A2817', '#5B331D'),
    line: 'rgba(243, 218, 156, 0.35)',
    bolt: material.brass,
  },
  emeraldFelt: {
    body: '#14563A',
    bodyImage: 'linear-gradient(180deg, #2A8A5E 0%, #1A6A46 25%, #11502F 65%, #0A3520 100%)',
    edge: '#06251A',
    plank: '#4A2817',
    plankImage: plankFrom('#2E180B', '#4A2817', '#5B331D'),
    line: 'rgba(240, 226, 180, 0.45)',
    bolt: gold,
  },
  arcticBlue: {
    body: '#DCE6F0',
    bodyImage: 'linear-gradient(180deg, #FFFFFF 0%, #E4EDF6 25%, #C2D2E3 70%, #A3B8CE 100%)',
    edge: '#6E8299',
    plank: '#2A2F36',
    plankImage: plankFrom('#14181D', '#23292F', '#30373F'),
    line: 'rgba(111, 163, 214, 0.7)',
    bolt: silver,
  },
  sunsetCoral: {
    body: '#A83A2E',
    bodyImage: 'linear-gradient(180deg, #D8604A 0%, #B44434 25%, #8E3126 65%, #62201A 100%)',
    edge: '#3E120D',
    plank: '#4A2817',
    plankImage: plankFrom('#2E180B', '#4A2817', '#5B331D'),
    line: 'rgba(252, 214, 160, 0.5)',
    bolt: gold,
  },
  walnutPlus: {
    body: '#4A2C18',
    bodyImage: `${material.woodGrain}, linear-gradient(180deg, #7A4E2E 0%, #5A3720 22%, #40260F 60%, #26140A 100%)`,
    edge: '#170B04',
    plank: '#2C190E',
    plankImage: plankFrom('#1E1008', '#2C190E', '#3E2516'),
    line: 'rgba(226, 190, 122, 0.55)',
    bolt: gold,
  },
  kosovoDiamond: {
    body: '#17336F',
    bodyImage: 'linear-gradient(180deg, #3A64B8 0%, #22479A 25%, #17336F 65%, #0B1E48 100%)',
    edge: '#060F28',
    plank: '#0E1F44',
    plankImage: plankFrom('#071430', '#0E1F44', '#16306A'),
    line: 'rgba(222, 186, 96, 0.8)',
    bolt: gold,
  },
  eagleDiamond: {
    body: '#151212',
    bodyImage: 'linear-gradient(180deg, #3A3030 0%, #221C1C 25%, #151212 65%, #070606 100%)',
    edge: '#5E0000',
    plank: '#0E0C0C',
    plankImage: plankFrom('#050404', '#0E0C0C', '#1C1818'),
    line: 'rgba(230, 40, 40, 0.7)',
    bolt: 'linear-gradient(180deg, #FF6B6B 0%, #D2202C 50%, #8E0E16 100%)',
  },
  obsidianElite: {
    body: '#161616',
    bodyImage: blackWood,
    edge: '#000000',
    plank: '#0C0C0C',
    plankImage: plankFrom('#030303', '#0C0C0C', '#1A1A1A'),
    line: 'rgba(222, 186, 96, 0.75)',
    bolt: gold,
  },
  royalGoldLuxe: {
    body: '#EFE3C6',
    bodyImage: `${marble('rgba(200, 160, 80, 0.35)')}, linear-gradient(180deg, #FFFBF0 0%, #F3E8CF 30%, #E2CFA4 75%, #CDB27A 100%)`,
    edge: '#8C6A2E',
    plank: '#1A140C',
    plankImage: plankFrom('#0C0904', '#1A140C', '#2A2012'),
    line: 'rgba(201, 160, 74, 0.9)',
    bolt: gold,
  },
  emeraldRoyal: {
    body: '#0D4E33',
    bodyImage: `${marble('rgba(120, 255, 190, 0.12)')}, linear-gradient(180deg, #1E8A5C 0%, #136B46 25%, #0C4E33 65%, #052A1B 100%)`,
    edge: '#021209',
    plank: '#062A1B',
    plankImage: plankFrom('#021209', '#062A1B', '#0C3D28'),
    line: 'rgba(222, 186, 96, 0.8)',
    bolt: gold,
  },
  infernoOnyx: {
    body: '#1C1716',
    bodyImage: `${marble('rgba(255, 120, 30, 0.35)')}, linear-gradient(180deg, #3C3431 0%, #26201E 30%, #171312 70%, #080606 100%)`,
    edge: '#5A1E06',
    plank: '#0D0A09',
    plankImage: plankFrom('#050303', '#0D0A09', '#1C1514'),
    line: 'rgba(255, 138, 42, 0.8)',
    bolt: ember,
  },
};

export const frameSkins: Record<ThemeId, FrameSkin | null> = {
  classic: null,
  emeraldFelt: {
    ring: 'linear-gradient(180deg, #F2E6C2 0%, #2A8A5E 30%, #11502F 70%, #E2D2A0 100%)',
    edge: '#0A3521',
    crest: null,
    glow: null,
  },
  arcticBlue: { ring: silver, edge: '#2466B3', crest: null, glow: 'rgba(90, 174, 255, 0.55)' },
  sunsetCoral: { ring: copper, edge: '#7A241C', crest: null, glow: null },
  walnutPlus: {
    ring: 'linear-gradient(180deg, #E2BE7A 0%, #6A4024 35%, #3A2213 70%, #D9B45A 100%)',
    edge: '#1F1007',
    crest: null,
    glow: null,
  },
  kosovoDiamond: {
    ring: 'linear-gradient(180deg, #FBE7A8 0%, #2A5BC0 35%, #1A3F8F 65%, #D9B45A 100%)',
    edge: '#0E2760',
    crest: { mark: 'kosovo', color: '#d0a650', accent: '#ffffff', plate: '#244aa5' },
    glow: 'rgba(90, 150, 255, 0.5)',
  },
  eagleDiamond: {
    ring: 'linear-gradient(180deg, #FBE7A8 0%, #D2202C 35%, #8E0E16 65%, #D9B45A 100%)',
    edge: '#3A0000',
    crest: { mark: 'eagle', color: '#000000', accent: '#D9A93E', plate: '#E00000' },
    glow: 'rgba(255, 60, 60, 0.45)',
  },
  obsidianElite: {
    ring: 'linear-gradient(180deg, #FBE7A8 0%, #2A2A2A 35%, #0C0C0C 65%, #D9B45A 100%)',
    edge: '#000000',
    crest: { mark: 'gem', color: '#E2BE6A', accent: '#FFF1C4' },
    glow: null,
  },
  royalGoldLuxe: {
    ring: gold,
    edge: '#7A5212',
    crest: { mark: 'gem', color: '#F6F0E2', accent: '#B8913F' },
    glow: 'rgba(255, 210, 120, 0.55)',
  },
  emeraldRoyal: {
    ring: gold,
    edge: '#053321',
    crest: { mark: 'gem', color: '#1FB86E', accent: '#B6FFD8' },
    glow: 'rgba(63, 208, 138, 0.45)',
  },
  infernoOnyx: {
    ring: 'linear-gradient(180deg, #FFB05A 0%, #3C3431 35%, #171312 65%, #FF8A2A 100%)',
    edge: '#2A0E04',
    crest: { mark: 'flame', color: '#FF8A2A', accent: '#FFD27A', plate: '#1A1210' },
    glow: 'rgba(255, 120, 30, 0.6)',
  },
};

export const chatSkins: Record<ThemeId, ChatSkin> = {
  classic: {
    bubble: '#FBF6EA',
    bubbleImage: null,
    border: 'rgba(0, 0, 0, 0.18)',
    text: colors.cardText,
    glow: null,
    mark: null,
  },
  emeraldFelt: {
    bubble: '#FBF4E2',
    bubbleImage: null,
    border: '#1E6B45',
    text: '#1B2A20',
    glow: null,
    mark: { mark: 'flower', color: '#1E6B45', accent: '#D9B45A' },
  },
  arcticBlue: {
    bubble: '#F6FAFF',
    bubbleImage: null,
    border: '#3B82D0',
    text: '#10284A',
    glow: 'rgba(90, 174, 255, 0.45)',
    mark: { mark: 'snowflake', color: '#2466B3', accent: '#9CCBFF' },
  },
  sunsetCoral: {
    bubble: '#FFF5EA',
    bubbleImage: null,
    border: '#D2654F',
    text: '#3A1812',
    glow: null,
    mark: { mark: 'flower', color: '#D2654F', accent: '#F2B35C' },
  },
  walnutPlus: {
    bubble: '#F8EEDA',
    bubbleImage: null,
    border: '#9C7424',
    text: '#2A1A0E',
    glow: null,
    mark: { mark: 'fleur', color: '#9C7424', accent: '#5A3720' },
  },
  kosovoDiamond: {
    bubble: '#1A3F8F',
    bubbleImage: 'linear-gradient(160deg, #2A5BC0 0%, #1A3F8F 60%, #0E2760 100%)',
    border: '#D9B45A',
    text: '#FFFFFF',
    glow: 'rgba(90, 150, 255, 0.5)',
    mark: { mark: 'kosovo', color: '#d0a650', accent: '#ffffff' },
  },
  eagleDiamond: {
    bubble: '#151212',
    bubbleImage: 'linear-gradient(160deg, #2A1E1E 0%, #151212 60%, #0A0808 100%)',
    border: '#F0402C',
    text: '#FFF4EE',
    glow: 'rgba(255, 90, 40, 0.6)',
    mark: { mark: 'eagle', color: '#E00000', accent: '#E00000' },
  },
  obsidianElite: {
    bubble: '#141414',
    bubbleImage: 'linear-gradient(160deg, #262626 0%, #141414 60%, #070707 100%)',
    border: '#D9B45A',
    text: '#F6EEDD',
    glow: null,
    mark: { mark: 'star', color: '#E2BE6A', accent: '#FFF1C4' },
  },
  royalGoldLuxe: {
    bubble: '#FFF8E8',
    bubbleImage: 'linear-gradient(160deg, #FFFDF6 0%, #F6EAD0 60%, #EAD7A8 100%)',
    border: '#C9A04A',
    text: '#3A2A0E',
    glow: 'rgba(255, 210, 120, 0.45)',
    mark: { mark: 'star', color: '#C08A2E', accent: '#7A5212' },
  },
  emeraldRoyal: {
    bubble: '#0C4A31',
    bubbleImage: 'linear-gradient(160deg, #157A4E 0%, #0C4A31 60%, #053321 100%)',
    border: '#D9B45A',
    text: '#F2FFF7',
    glow: 'rgba(63, 208, 138, 0.4)',
    mark: { mark: 'star', color: '#E2BE6A', accent: '#3FD08A' },
  },
  infernoOnyx: {
    bubble: '#181413',
    bubbleImage: 'linear-gradient(160deg, #2A2220 0%, #181413 60%, #0A0707 100%)',
    border: '#FF8A2A',
    text: '#FFF1E2',
    glow: 'rgba(255, 120, 30, 0.6)',
    mark: { mark: 'flame', color: '#FF8A2A', accent: '#FFD27A' },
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
