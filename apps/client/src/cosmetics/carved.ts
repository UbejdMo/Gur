import type { ImageSourcePropType } from 'react-native';
import type { Sprite } from './boardArt';
import type { ThemeId } from './themes';

/**
 * Gur's racks and the premium tables' emblems: wood, carving and paint, drawn by
 * assets/carved/make.py (run it to change them). A rack is wood in every design, with two rows and a
 * shelf under each; a design shows in its sides, in lines cut into the wood, or in a flag painted on
 * it. Sizes are the files' own, in pixels. RackBody.tsx puts a rack together.
 */
export type RackLook = {
  /** The body: both rows with their shelves, the light already on it. */
  wood: ImageSourcePropType;
  /** Lines cut into the walls behind the back and the front row: strips that repeat. */
  cuts: { back: Sprite; front: Sprite } | null;
  /** A flag painted on the right, over both rows. */
  flag: Sprite | null;
  /** The left side, as tall as the rack (the right one is its mirror image). A coin design has painted caps instead. */
  post: ImageSourcePropType | null;
  /** What stands on the middle of the top edge. */
  crest: Sprite | null;
};

/* eslint-disable @typescript-eslint/no-require-imports -- images are bundled with require */
const walnut = require('../../assets/carved/rack-walnut.webp') as ImageSourcePropType;

/** A coin design's rack: plain walnut, only its sides in the design's colours. */
const plain: RackLook = { wood: walnut, cuts: null, flag: null, post: null, crest: null };

export const racks: Record<ThemeId, RackLook> = {
  classic: { ...plain, post: require('../../assets/carved/post-classic.webp') },
  emeraldFelt: plain,
  arcticBlue: plain,
  sunsetCoral: plain,
  walnutPlus: plain,
  kosovoDiamond: {
    ...plain,
    flag: { source: require('../../assets/carved/flag-kosovo.webp'), w: 462, h: 330 },
    post: require('../../assets/carved/post-kosovoDiamond.webp'),
  },
  eagleDiamond: {
    ...plain,
    flag: { source: require('../../assets/carved/flag-eagle.webp'), w: 462, h: 330 },
    post: require('../../assets/carved/post-eagleDiamond.webp'),
  },
  obsidianElite: {
    wood: require('../../assets/carved/rack-ebony.webp'),
    cuts: {
      back: { source: require('../../assets/carved/cut-obsidianElite-back.webp'), w: 464, h: 168 },
      front: { source: require('../../assets/carved/cut-obsidianElite-front.webp'), w: 309, h: 168 },
    },
    flag: null,
    post: require('../../assets/carved/post-obsidianElite.webp'),
    crest: null,
  },
  royalGoldLuxe: {
    wood: require('../../assets/carved/rack-rosewood.webp'),
    cuts: {
      back: { source: require('../../assets/carved/cut-royalGoldLuxe-back.webp'), w: 444, h: 168 },
      front: { source: require('../../assets/carved/cut-royalGoldLuxe-front.webp'), w: 370, h: 168 },
    },
    flag: null,
    post: require('../../assets/carved/post-royalGoldLuxe.webp'),
    crest: { source: require('../../assets/carved/crest-royalGoldLuxe.webp'), w: 336, h: 84 },
  },
  emeraldRoyal: {
    wood: walnut,
    cuts: {
      back: { source: require('../../assets/carved/cut-emeraldRoyal-back.webp'), w: 403, h: 168 },
      front: { source: require('../../assets/carved/cut-emeraldRoyal-front.webp'), w: 336, h: 168 },
    },
    flag: null,
    post: require('../../assets/carved/post-emeraldRoyal.webp'),
    crest: { source: require('../../assets/carved/crest-emeraldRoyal.webp'), w: 336, h: 84 },
  },
  infernoOnyx: {
    wood: require('../../assets/carved/rack-charred.webp'),
    cuts: {
      back: { source: require('../../assets/carved/cut-infernoOnyx-back.webp'), w: 376, h: 168 },
      front: { source: require('../../assets/carved/cut-infernoOnyx-front.webp'), w: 383, h: 168 },
    },
    flag: null,
    post: require('../../assets/carved/post-infernoOnyx.webp'),
    crest: { source: require('../../assets/carved/crest-infernoOnyx.webp'), w: 336, h: 84 },
  },
};

/** What lies in the middle of a premium table; Kosovo's and Albania's have their flag's emblem instead (emblems.tsx). */
export const emblems: Partial<Record<ThemeId, Sprite>> = {
  /** A knight on a black horse, black on black, in lines of gold. */
  obsidianElite: { source: require('../../assets/carved/emblem-horseman.webp'), w: 640, h: 566 },
  royalGoldLuxe: { source: require('../../assets/carved/emblem-crown.webp'), w: 640, h: 490 },
  /** The lucky clover: four leaves. */
  emeraldRoyal: { source: require('../../assets/carved/emblem-clover.webp'), w: 560, h: 616 },
  infernoOnyx: { source: require('../../assets/carved/emblem-phoenix.webp'), w: 478, h: 600 },
};
/* eslint-enable @typescript-eslint/no-require-imports */
