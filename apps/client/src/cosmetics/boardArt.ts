import type { ImageSourcePropType } from 'react-native';
import type { ThemeId } from './themes';

/**
 * The pictures of each design, cut from its design board (assets/designs/<design>/): the card back,
 * the jack, queen and king, the avatar frame, and the small pieces (the rack's ends and crest, the
 * cap ornament of a coin rack, the chat bubble's glyph, the emblem). Upscaled from the boards, the
 * corner letters taken off the court cards (the game prints its own, in the card's suit), and the
 * cards brought to the game's shape. Kosovo's map and six stars and Albania's eagle on them are the
 * flags' own (flagPaths.ts), painted in where the boards had their own versions.
 *
 * Sizes are the files' own, in pixels: the code places pieces by them.
 */
export type Design = Exclude<ThemeId, 'classic'>;

/** A piece with a see-through background, and its size in pixels. */
export type Sprite = { source: ImageSourcePropType; w: number; h: number };

/** A frame, and the hole in it where the picture goes (pixels in the frame's file). */
export type FramePiece = Sprite & { hole: { x: number; y: number; w: number; h: number }; round: boolean };

export type BoardPieces = {
  back: ImageSourcePropType;
  /** The jack, queen and king (11, 12, 13), without their corner letters. */
  courts: Record<11 | 12 | 13, ImageSourcePropType>;
  frame: FramePiece;
  /** The glyph on a chat bubble (a coin design's, and Obsidian's star). */
  glyph: Sprite | null;
  /** The ornament on a coin rack's caps. */
  cap: Sprite | null;
  /** A premium rack's left end (the right one is its mirror image). */
  rackEnd: Sprite | null;
  /** The crest standing on top of a rack. */
  crest: Sprite | null;
  /** The emblem in the middle of the back, alone: on the felt and the rack. */
  emblem: Sprite | null;
};

const frame = (
  source: ImageSourcePropType,
  w: number,
  h: number,
  hole: [number, number, number, number],
  round: boolean,
): FramePiece => ({ source, w, h, hole: { x: hole[0], y: hole[1], w: hole[2], h: hole[3] }, round });

/* eslint-disable @typescript-eslint/no-require-imports -- images are bundled with require */
export const pieces: Record<Design, BoardPieces> = {
  emeraldFelt: {
    back: require('../../assets/designs/emeraldFelt/back.jpg'),
    courts: {
      11: require('../../assets/designs/emeraldFelt/j.jpg'),
      12: require('../../assets/designs/emeraldFelt/q.jpg'),
      13: require('../../assets/designs/emeraldFelt/k.jpg'),
    },
    frame: frame(require('../../assets/designs/emeraldFelt/frame.webp'), 198, 204, [17.5, 16.9, 160, 168.8], false),
    glyph: { source: require('../../assets/designs/emeraldFelt/glyph.webp'), w: 91, h: 92 },
    cap: { source: require('../../assets/designs/emeraldFelt/cap.webp'), w: 76, h: 81 },
    rackEnd: null,
    crest: null,
    emblem: null,
  },
  arcticBlue: {
    back: require('../../assets/designs/arcticBlue/back.jpg'),
    courts: {
      11: require('../../assets/designs/arcticBlue/j.jpg'),
      12: require('../../assets/designs/arcticBlue/q.jpg'),
      13: require('../../assets/designs/arcticBlue/k.jpg'),
    },
    frame: frame(require('../../assets/designs/arcticBlue/frame.webp'), 191, 189, [15.6, 15.6, 160, 157.7], false),
    glyph: { source: require('../../assets/designs/arcticBlue/glyph.webp'), w: 103, h: 99 },
    cap: { source: require('../../assets/designs/arcticBlue/cap.webp'), w: 75, h: 93 },
    rackEnd: null,
    crest: null,
    emblem: null,
  },
  sunsetCoral: {
    back: require('../../assets/designs/sunsetCoral/back.jpg'),
    courts: {
      11: require('../../assets/designs/sunsetCoral/j.jpg'),
      12: require('../../assets/designs/sunsetCoral/q.jpg'),
      13: require('../../assets/designs/sunsetCoral/k.jpg'),
    },
    frame: frame(require('../../assets/designs/sunsetCoral/frame.webp'), 198, 201, [18, 18.6, 160, 163.1], false),
    glyph: { source: require('../../assets/designs/sunsetCoral/glyph.webp'), w: 120, h: 75 },
    cap: { source: require('../../assets/designs/sunsetCoral/cap.webp'), w: 95, h: 52 },
    rackEnd: null,
    crest: null,
    emblem: null,
  },
  walnutPlus: {
    back: require('../../assets/designs/walnutPlus/back.jpg'),
    courts: {
      11: require('../../assets/designs/walnutPlus/j.jpg'),
      12: require('../../assets/designs/walnutPlus/q.jpg'),
      13: require('../../assets/designs/walnutPlus/k.jpg'),
    },
    frame: frame(require('../../assets/designs/walnutPlus/frame.webp'), 188, 189, [14.1, 14.7, 160, 157.1], false),
    glyph: { source: require('../../assets/designs/walnutPlus/glyph.webp'), w: 104, h: 108 },
    cap: { source: require('../../assets/designs/walnutPlus/cap.webp'), w: 78, h: 82 },
    rackEnd: null,
    crest: null,
    emblem: null,
  },
  kosovoDiamond: {
    back: require('../../assets/designs/kosovoDiamond/back.jpg'),
    courts: {
      11: require('../../assets/designs/kosovoDiamond/j.jpg'),
      12: require('../../assets/designs/kosovoDiamond/q.jpg'),
      13: require('../../assets/designs/kosovoDiamond/k.jpg'),
    },
    frame: frame(require('../../assets/designs/kosovoDiamond/frame.webp'), 247, 254, [43.9, 65.6, 160, 135.9], true),
    glyph: null,
    cap: null,
    rackEnd: { source: require('../../assets/designs/kosovoDiamond/rack-end.webp'), w: 116, h: 260 },
    crest: null,
    emblem: null,
  },
  eagleDiamond: {
    back: require('../../assets/designs/eagleDiamond/back.jpg'),
    courts: {
      11: require('../../assets/designs/eagleDiamond/j.jpg'),
      12: require('../../assets/designs/eagleDiamond/q.jpg'),
      13: require('../../assets/designs/eagleDiamond/k.jpg'),
    },
    frame: frame(require('../../assets/designs/eagleDiamond/frame.webp'), 258, 256, [46.7, 68.5, 160, 139.4], true),
    glyph: null,
    cap: null,
    rackEnd: { source: require('../../assets/designs/eagleDiamond/rack-end.webp'), w: 117, h: 260 },
    crest: null,
    emblem: null,
  },
  obsidianElite: {
    back: require('../../assets/designs/obsidianElite/back.jpg'),
    courts: {
      11: require('../../assets/designs/obsidianElite/j.jpg'),
      12: require('../../assets/designs/obsidianElite/q.jpg'),
      13: require('../../assets/designs/obsidianElite/k.jpg'),
    },
    frame: frame(require('../../assets/designs/obsidianElite/frame.webp'), 233, 243, [37, 51.8, 160, 149.2], true),
    glyph: { source: require('../../assets/designs/obsidianElite/glyph.webp'), w: 116, h: 120 },
    cap: null,
    rackEnd: { source: require('../../assets/designs/obsidianElite/rack-end.webp'), w: 123, h: 260 },
    crest: null,
    emblem: { source: require('../../assets/designs/obsidianElite/emblem.webp'), w: 300, h: 294 },
  },
  royalGoldLuxe: {
    back: require('../../assets/designs/royalGoldLuxe/back.jpg'),
    courts: {
      11: require('../../assets/designs/royalGoldLuxe/j.jpg'),
      12: require('../../assets/designs/royalGoldLuxe/q.jpg'),
      13: require('../../assets/designs/royalGoldLuxe/k.jpg'),
    },
    frame: frame(require('../../assets/designs/royalGoldLuxe/frame.webp'), 228, 231, [35.1, 47.6, 160, 129], true),
    glyph: null,
    cap: null,
    rackEnd: { source: require('../../assets/designs/royalGoldLuxe/rack-end.webp'), w: 135, h: 220 },
    crest: { source: require('../../assets/designs/royalGoldLuxe/crest.webp'), w: 300, h: 87 },
    emblem: { source: require('../../assets/designs/royalGoldLuxe/emblem.webp'), w: 251, h: 300 },
  },
  emeraldRoyal: {
    back: require('../../assets/designs/emeraldRoyal/back.jpg'),
    courts: {
      11: require('../../assets/designs/emeraldRoyal/j.jpg'),
      12: require('../../assets/designs/emeraldRoyal/q.jpg'),
      13: require('../../assets/designs/emeraldRoyal/k.jpg'),
    },
    frame: frame(require('../../assets/designs/emeraldRoyal/frame.webp'), 231, 243, [35.3, 52.2, 160, 145.4], true),
    glyph: null,
    cap: null,
    rackEnd: { source: require('../../assets/designs/emeraldRoyal/rack-end.webp'), w: 159, h: 220 },
    crest: { source: require('../../assets/designs/emeraldRoyal/crest.webp'), w: 300, h: 103 },
    emblem: { source: require('../../assets/designs/emeraldRoyal/emblem.webp'), w: 248, h: 300 },
  },
  infernoOnyx: {
    back: require('../../assets/designs/infernoOnyx/back.jpg'),
    courts: {
      11: require('../../assets/designs/infernoOnyx/j.jpg'),
      12: require('../../assets/designs/infernoOnyx/q.jpg'),
      13: require('../../assets/designs/infernoOnyx/k.jpg'),
    },
    frame: frame(require('../../assets/designs/infernoOnyx/frame.webp'), 240, 238, [39.4, 54.4, 160, 128.3], true),
    glyph: null,
    cap: null,
    rackEnd: { source: require('../../assets/designs/infernoOnyx/rack-end.webp'), w: 117, h: 260 },
    crest: { source: require('../../assets/designs/infernoOnyx/crest.webp'), w: 300, h: 91 },
    emblem: { source: require('../../assets/designs/infernoOnyx/emblem.webp'), w: 239, h: 300 },
  },
};

/** The walnut inside a coin rack: a strip from the board, stretched along the rack. */
export const WOOD: ImageSourcePropType = require('../../assets/designs/wood.jpg');
/* eslint-enable @typescript-eslint/no-require-imports */

/** A design's pictures, or none (Classic and anything unknown). */
export function piecesOf(design: string | null | undefined): BoardPieces | null {
  return design && Object.hasOwn(pieces, design) ? pieces[design as Design] : null;
}
