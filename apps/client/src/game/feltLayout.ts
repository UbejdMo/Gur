import { MIN_COLS } from './rackLayout';

/**
 * Sizes for what lies on the felt: the middle pile in the centre and, in front of each
 * player, the row of tiles left for them. Everything has to fit screens from a phone held
 * sideways to a desktop, so the sizes are worked out from the room there is.
 */

/** How many of the tiles left for a player stay in view. */
export const DISCARDS_SHOWN = 6;

/** Width of the badge that says whose row it is. */
export const DISCARD_BADGE = 30;
const TILE_FRAME = 2; // a 1-point frame on each side of a tile
const TILE_GAP = 2;
const ROW_PAD = 4;
const BADGE_GAP = 4;

/** The name badge at the start of a row, or none when the player's panel is beside it. */
export type RowBadge = 'full' | 'none';

/** Width of one player's row for a given tile width. */
export function discardRowWidth(tile: number, badge: RowBadge = 'full'): number {
  const lead = badge === 'none' ? 0 : DISCARD_BADGE + BADGE_GAP;
  return lead + ROW_PAD * 2 + DISCARDS_SHOWN * (tile + TILE_FRAME) + (DISCARDS_SHOWN - 1) * TILE_GAP;
}

/** Height of a discard row. */
export function discardRowHeight(tile: number): number {
  return Math.round(tile * 1.4) + TILE_FRAME + ROW_PAD * 2;
}

/**
 * How far a block's badge stands up from its top edge: over the table's empty corner, beside the row
 * of the player across, and never on the tiles, whose numbers it would cover.
 */
export const BLOCK_BADGE = 18;

/**
 * A player at the side may have their six tiles in a block instead: two across and three down on an
 * upright table, three across and two down on a low one. Its badge, if any, stands on its top edge.
 */
export const BLOCK_COLS = { tall: 2, low: 3 } as const;

/** Width of a player's block, `cols` tiles across. */
export function discardBlockWidth(tile: number, cols: number): number {
  return ROW_PAD * 2 + cols * (tile + TILE_FRAME) + (cols - 1) * TILE_GAP;
}

/** Height of a player's block, `cols` tiles across. */
export function discardBlockHeight(tile: number, cols: number): number {
  const lines = Math.ceil(DISCARDS_SHOWN / cols);
  return ROW_PAD * 2 + lines * (Math.round(tile * 1.4) + TILE_FRAME) + (lines - 1) * TILE_GAP;
}

/** Width of the middle pile: its stacks, the indicator and the frame around them. */
export function pileWidth(stacks: number, tile: number): number {
  return (stacks + 1) * tile + 20;
}

/** Height of the middle pile with the count under it; `dense` is its tighter form for short screens. */
export function pileHeight(tile: number, dense = false): number {
  return Math.round(tile * 1.4) + (dense ? 30 : 46);
}

export type FeltLayout = {
  /**
   * 'cross': a table seen from above, each row in front of its player (left, across, right, you)
   * around the pile. 'crossFlat': the same on a very low table, where only two rows of readable tiles
   * fit: the row across over yours, and to their left the pile under the panel of the player across,
   * high up, so that a tile thrown up off the rack does not land on it.
   * 'ring', upright: the same table seen from above, taller than wide: the row across on top, the
   * players at the sides with their tiles in a block beside the pile, and your row at the bottom.
   */
  arrangement: 'cross' | 'crossFlat' | 'ring';
  /** How many tiles across the players at the sides have theirs: all six in a row, or a block. */
  sideCols: number;
  /** Width of a discarded tile. */
  discardTile: number;
  /** How many face-down stacks the middle shows at most. */
  stacks: number;
  /**
   * Sideways: how wide an opponent's panel may be. At the sides it stands over their tiles and on a phone is
   * no wider than those (a bigger table has room to spare); across it has what the tiles beside it leave. So a
   * long name is cut short, and lies over nobody else's panel or tiles.
   */
  panelRoom: { side: number; across: number };
};

export type FeltOptions = {
  /** Sideways table (the cross) or upright. */
  wide: boolean;
  /** The pile is drawn in its tighter form. */
  dense?: boolean;
  /** Size of an opponent's panel, which sits beside their row on the sideways table. */
  panelWidth?: number;
  panelHeight?: number;
  /** Discarded tiles are never larger than this. */
  maxDiscard?: number;
  /** How many play: with two, nobody sits at the sides; with three, nobody sits across. */
  seats?: number;
};

const GAP = 8;
const MIN_TILE = 12;
const MAX_STACKS = 8;
const MIN_STACKS = 3;
/** An opponent's panel this wide shows the longest name there is (16 letters) whole. */
const PANEL_ENOUGH = 210;

/**
 * Fits the pile and every player's six tiles into the felt's inner width and height, with those tiles
 * as big as they go. `tile` is the pile's tile width.
 */
export function feltLayout(width: number, height: number, tile: number, options: FeltOptions): FeltLayout {
  const { wide, dense = false, panelWidth = 130, panelHeight = 34, maxDiscard = 34, seats = 4 } = options;
  const pile = pileHeight(tile, dense);
  const pileAtLeast = pileWidth(MIN_STACKS, tile);
  const stacksIn = (room: number) => Math.max(MIN_STACKS, Math.min(MAX_STACKS, Math.floor((room - 20) / tile) - 1));
  const biggest = (fits: (n: number) => boolean) => {
    let n = maxDiscard;
    while (n > MIN_TILE && !fits(n)) n--;
    return n;
  };
  /** The width both sides take from the middle; the same on an empty side, so the pile stays in the middle. */
  const sides = (n: number, cols: number) => (seats > 2 ? 2 * (discardBlockWidth(n, cols) + GAP) : 0);

  if (wide) {
    // At each side: a panel with its tiles under it. In the centre: the panel and row of the player
    // across, the pile and your row, one under the other; or, flat, the two rows with the pile beside them.
    const across = seats === 3 ? 0 : 1;
    const ways = [DISCARDS_SHOWN, BLOCK_COLS.low].flatMap((sideCols) =>
      (['cross', 'crossFlat'] as const).map((arrangement): FeltLayout => {
        const flat = arrangement === 'crossFlat';
        /** The width the centre needs. */
        const middle = (n: number) =>
          flat
            ? Math.max(across * panelWidth, pileAtLeast) + GAP + discardRowWidth(n, 'none')
            : Math.max(across * (panelWidth + GAP + discardRowWidth(n, 'none')), pileAtLeast, discardRowWidth(n));
        const discardTile = biggest((n) => {
          const row = discardRowHeight(n);
          const down = flat
            ? Math.max(across * (row + GAP) + row, across * (panelHeight + GAP) + pile)
            : across * (row + GAP) + pile + GAP + row;
          const side = seats > 2 ? panelHeight + GAP + discardBlockHeight(n, sideCols) : 0;
          return Math.max(down, side) <= height && middle(n) <= width - sides(n, sideCols);
        });
        const centre = width - sides(discardTile, sideCols);
        // What a bigger table has to spare goes to the names: across first, then at the sides.
        const spare = flat ? 0 : Math.max(0, centre - middle(discardTile));
        const forAcross = across * Math.min(spare, PANEL_ENOUGH - panelWidth);
        const stacks = stacksIn(flat ? centre - GAP - discardRowWidth(discardTile, 'none') : centre);
        const panelRoom = {
          side: discardBlockWidth(discardTile, sideCols) + Math.floor((spare - forAcross) / 2),
          across: flat ? Math.max(panelWidth, pileWidth(stacks, tile)) : panelWidth + forAcross,
        };
        return { arrangement, sideCols, discardTile, stacks, panelRoom };
      }),
    );
    // The biggest tiles win; where it makes no difference, everything in rows and the pile in the centre.
    return ways.reduce((best, way) => (way.discardTile > best.discardTile ? way : best));
  }

  // Upright: rows above and below, blocks beside the pile.
  const sideCols = BLOCK_COLS.tall;
  const rows = seats === 3 ? 1 : 2;
  const discardTile = biggest((n) => {
    // With nobody across there is no empty corner over the blocks: their badges need the room there.
    const badge = seats === 3 ? BLOCK_BADGE : 0;
    const middle = Math.max(pile, seats > 2 ? badge + discardBlockHeight(n, sideCols) : 0);
    const down = rows * (discardRowHeight(n) + GAP) + middle;
    return down <= height && Math.max(discardRowWidth(n), pileAtLeast + sides(n, sideCols)) <= width;
  });
  const stacks = stacksIn(width - sides(discardTile, sideCols));
  // (the panels are in a line above the table)
  return { arrangement: 'ring', sideCols, discardTile, stacks, panelRoom: { side: width, across: width } };
}

/** The most columns the rack gets when the phone is sideways: enough room to sort a hand, no more. */
export const SIDEWAYS_RACK_COLS = 14;
/** A slot this wide is easy to read: only beyond it does a wider screen give more columns rather than bigger tiles. */
const EASY_SLOT = 44;

/**
 * The sideways rack: the tiles first. As many columns (12 to 14) as fit at the size the height allows,
 * or at a size that is easy to read where the height allows more, and the width and slot size that
 * takes. `pad` is the width of each of the rack's sides.
 */
export function sidewaysRack(room: number, slot: number, pad: number): { cols: number; slot: number; width: number } {
  const inner = Math.max(0, room - pad * 2);
  const cols = Math.max(MIN_COLS, Math.min(SIDEWAYS_RACK_COLS, Math.floor(inner / Math.min(slot, EASY_SLOT))));
  const size = Math.min(slot, Math.floor(inner / cols));
  return { cols, slot: size, width: Math.min(room, cols * size + pad * 2) };
}
