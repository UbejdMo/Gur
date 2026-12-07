import type { Color } from '@gur/engine';

export const themeIds = ['classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold'] as const;
export type ThemeId = (typeof themeIds)[number];

type Palette = {
  face: string;
  edge: string;
  red: string;
  black: string;
  back: string;
  accent: string;
  tile: string;
  gone: string;
  tileInk: Record<Color, string>;
  court: string;
};

const darkInk = { red: '#FF6268', yellow: '#F5CB60', blue: '#71B9FF', black: '#FFF4E3' };
const lightInk = { red: '#9C1830', yellow: '#795000', blue: '#124A99', black: '#19191B' };

export const palettes: Record<ThemeId, Palette> = {
  classic: {
    face: '#FFFCF5',
    edge: '#D9CFBA',
    red: '#C8102E',
    black: '#17191B',
    back: '#7B1F2C',
    accent: '#E3B341',
    tile: '#FBF6EA',
    gone: '#D3CAB8',
    tileInk: lightInk,
    court: '#ECEEF1',
  },
  obsidian: {
    face: '#191B20',
    edge: '#77746D',
    red: '#FF6268',
    black: '#F6F0E6',
    back: '#111319',
    accent: '#D5C4A0',
    tile: '#191B20',
    gone: '#353840',
    tileInk: darkInk,
    court: '#30343D',
  },
  kosovo: {
    face: '#FFF9E9',
    edge: '#D1AE64',
    red: '#B51C36',
    black: '#17366B',
    back: '#123570',
    accent: '#EAC16C',
    tile: '#142B51',
    gone: '#243D65',
    tileInk: darkInk,
    court: '#E2EAF5',
  },
  eagle: {
    face: '#19191C',
    edge: '#C83A42',
    red: '#FF6268',
    black: '#FFF5E7',
    back: '#C8212D',
    accent: '#F0C97B',
    tile: '#19191C',
    gone: '#393238',
    tileInk: darkInk,
    court: '#353239',
  },
  blackGold: {
    face: '#161514',
    edge: '#CFA45B',
    red: '#F6AD78',
    black: '#FFF0D1',
    back: '#111111',
    accent: '#F5D185',
    tile: '#161514',
    gone: '#353029',
    tileInk: darkInk,
    court: '#3A3023',
  },
  royalGold: {
    face: '#F4D487',
    edge: '#98681D',
    red: '#86132B',
    black: '#231B15',
    back: '#651020',
    accent: '#F4D07B',
    tile: '#F4D487',
    gone: '#E4B861',
    tileInk: lightInk,
    court: '#F8E1A4',
  },
};
