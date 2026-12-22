import { TILES, createGameWithDeal, tileId } from '@gur/engine';
import type { Color, Game, TileId } from '@gur/engine';
import { MIN_COLS } from './rackLayout';
import type { Layout } from './rackLayout';

/**
 * Gur's guided first game: one round against one bot, from a deal fixed so it always goes the
 * same way. You start with your tiles already in groups: a yellow run with the joker in it, a
 * set of 11s, a red run, a blue pair short of a run, and two tiles that fit nowhere (the blue 1,
 * your 15th, and the black 2). You discard one of the two; the bot plays (it has nothing to do
 * with them, so it draws from the middle); you draw the blue 8, move it next to the blue 6 and 7,
 * and close with the other tile. The indicator is the black 9, so the black 10s are the jokers.
 */
export const GUIDED_NAMES = ['You', 'Bot 1'];

const COLORS: Record<string, Color> = { R: 'red', Y: 'yellow', B: 'blue', K: 'black' };
/** 'R4' = red 4, 'Y7b' = the second yellow 7. */
const tile = (code: string): TileId => {
  const copy = code.endsWith('b') ? 1 : 0;
  const body = copy ? code.slice(0, -1) : code;
  return tileId(COLORS[body[0]!]!, Number(body.slice(1)), copy as 0 | 1);
};
const tiles = (codes: string) => codes.split(' ').map(tile);

export const GUIDED = {
  indicator: tile('K9'),
  joker: tile('K10'),
  /** Fits nowhere: dealt as your 15th tile. */
  blueOne: tile('B1'),
  /** Fits nowhere either. */
  blackTwo: tile('K2'),
  /** The tile you draw: a blue 8, which makes the blue 6 and 7 a run (either copy: both lie on top). */
  blueEight: tile('B8b'),
  blueEights: [tile('B8'), tile('B8b')] as readonly TileId[],
  blueSix: tile('B6'),
  blueSeven: tile('B7'),
};

const YOURS = tiles('Y3 Y4 Y5 K10 Y7 R11 B11 Y11 R5 R6 R7 B6 B7 K2');
// The bot's tiles have nothing to do with the blue 1 or the black 2 (no blue 12 or 13 for a 12-13-1,
// no 1s or 2s), and it is far from closing.
const BOT = tiles('R3 R6b R9 R11b R13 Y4b Y7b Y9 Y12 B10 K5 K6 K8 K12');

/** The guided game's deal: you play first. */
export function guidedGame(): Game {
  // Your 15th tile is the first of the middle, then both blue 8s: whether the bot draws one or
  // takes your discard, the tile you draw next is a blue 8.
  const top = [GUIDED.blueOne, ...GUIDED.blueEights];
  const used = new Set([GUIDED.indicator, ...YOURS, ...BOT, ...top]);
  const rest = TILES.map((x) => x.id).filter((id) => !used.has(id));
  return createGameWithDeal({ aceHigh: true, rounds: 1 }, GUIDED_NAMES, 0, {
    indicator: GUIDED.indicator,
    hands: [YOURS, BOT],
    middle: [...top, ...rest],
  });
}

/**
 * Your rack as the guided game starts, already in groups (the dealt rows of a normal game are
 * one long group each):
 *   top:     yellow 3 4 5 joker 7 · red, blue and yellow 11
 *   bottom:  red 5 6 7 · blue 6 7 · (room for the 8) · blue 1 and black 2, which fit nowhere
 */
export function guidedLayout(cols = MIN_COLS): Layout {
  const layout: Layout = new Array<TileId | null>(2 * cols).fill(null);
  const put = (slot: number, code: string) => (layout[slot] = tile(code));
  ['Y3', 'Y4', 'Y5', 'K10', 'Y7'].forEach((c, i) => put(i, c));
  ['R11', 'B11', 'Y11'].forEach((c, i) => put(6 + i, c));
  ['R5', 'R6', 'R7'].forEach((c, i) => put(cols + i, c));
  ['B6', 'B7'].forEach((c, i) => put(cols + 4 + i, c));
  put(cols + 8, 'B1');
  put(cols + 9, 'K2');
  return layout;
}

/** Where the guided game is, from the game itself once the three words of welcome are read. */
export type GuidedStep = 'welcome' | 'groups' | 'joker' | 'discard' | 'bot' | 'draw' | 'arrange' | 'close' | 'done';
const INTRO: readonly GuidedStep[] = ['welcome', 'groups', 'joker'];

export function guidedStep(game: Game, intro: number, canClose: boolean): GuidedStep {
  if (game.status !== 'playing') return 'done';
  const { round } = game;
  // Words first, unless you have already played on.
  if (intro < INTRO.length && round.turn === 0) return INTRO[intro]!;
  if (round.current !== 0) return 'bot';
  if (round.turn === 0) return 'discard';
  if (round.phase === 'draw') return 'draw';
  return canClose ? 'close' : 'arrange';
}

/** The tile of the two that fit nowhere still on your rack (the one to close with). */
export function looseTile(hand: readonly TileId[]): TileId {
  return hand.includes(GUIDED.blackTwo) ? GUIDED.blackTwo : GUIDED.blueOne;
}

/** Why a move is not part of the guided game, or null when it is. */
export type GuidedRefusal = 'keep' | 'middle' | 'arrangeFirst' | 'closeWith' | 'putOnMiddle' | 'middleCloses' | 'wait';

/**
 * Playing a tile off the rack: only the moves the lesson is about. `onMiddle`: it was put on the
 * middle, which closes; anywhere else (or with Discard) it is thrown away.
 */
export function playRefusal(
  step: GuidedStep,
  tilePlayed: TileId,
  closing: ReadonlySet<TileId>,
  onMiddle = false,
): GuidedRefusal | null {
  switch (step) {
    case 'welcome':
    case 'groups':
    case 'joker':
    case 'discard':
      if (onMiddle) return 'middleCloses';
      return tilePlayed === GUIDED.blueOne || tilePlayed === GUIDED.blackTwo ? null : 'keep';
    case 'arrange':
      return 'arrangeFirst';
    case 'close':
      if (!closing.has(tilePlayed)) return 'closeWith';
      return onMiddle ? null : 'putOnMiddle';
    default:
      return 'wait';
  }
}
