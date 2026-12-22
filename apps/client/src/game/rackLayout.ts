import type { TileId } from '@gur/engine';

/**
 * A physical two-row rack. Each row has the same number of slots; a slot holds
 * one tile or is empty. Tiles side by side in a row form a group, and an empty
 * slot separates groups, exactly like on a real rack.
 *
 * The rack is as wide as the screen allows: a layout is a flat list of
 * ROWS x columns slots, so its length says how many columns it has.
 */
export const ROWS = 2;
/**
 * The narrowest rack (a phone held upright). Wider screens get more columns. The fewer the columns, the
 * bigger the tiles, but a player also needs room to spread the tiles while sorting them: ten, the fewest
 * on which every closing hand fits with its gaps, felt cramped (the owner, 22 December 2026).
 */
export const MIN_COLS = 12;
export const MAX_COLS = 24;

export type Layout = (TileId | null)[];
/** Which half of a tile something was dropped on. */
export type Side = 'left' | 'right';

export function colsOf(layout: Layout): number {
  return layout.length / ROWS;
}

function emptyLayout(cols: number): Layout {
  return new Array<TileId | null>(ROWS * cols).fill(null);
}

/** Dealt tiles: 7 in the top row, the rest in the bottom row, each row starting at its first slot. */
export function initialLayout(hand: readonly TileId[], cols = MIN_COLS): Layout {
  const layout = emptyLayout(cols);
  hand.slice(0, 7).forEach((t, i) => (layout[i] = t));
  hand.slice(7, 14).forEach((t, i) => (layout[cols + i] = t));
  return reconcile(layout, hand);
}

/** An empty slot with no tile on either side in its row, so a new tile doesn't join a group by accident. */
function freeSlot(layout: Layout): number {
  const cols = colsOf(layout);
  const empty = (s: number) => layout[s] === null;
  const isolated = layout.findIndex(
    (_, s) => empty(s) && (s % cols === 0 || empty(s - 1)) && (s % cols === cols - 1 || empty(s + 1)),
  );
  return isolated !== -1 ? isolated : layout.findIndex((t) => t === null);
}

/** Keeps the layout in step with the hand: tiles that left are removed, new tiles go into a free slot. */
export function reconcile(layout: Layout, hand: readonly TileId[]): Layout {
  const inHand = new Set(hand);
  const next = layout.map((t) => (t !== null && inHand.has(t) ? t : null));
  for (const t of hand) {
    if (next.includes(t)) continue;
    const slot = freeSlot(next);
    if (slot === -1) throw new Error('The rack is full');
    next[slot] = t;
  }
  return next;
}

/** The two rows of a layout. */
function rowsOf(layout: Layout): Layout[] {
  const cols = colsOf(layout);
  return Array.from({ length: ROWS }, (_, r) => layout.slice(r * cols, (r + 1) * cols));
}

/** The groups of one row: runs of tiles side by side. */
function rowGroups(cells: Layout): TileId[][] {
  const groups: TileId[][] = [];
  cells.forEach((t, i) => {
    if (t === null) return;
    if (i > 0 && cells[i - 1] !== null) groups.at(-1)!.push(t);
    else groups.push([t]);
  });
  return groups;
}

/** Groups are runs of tiles side by side in a row. */
export function layoutGroups(layout: Layout): TileId[][] {
  return rowsOf(layout).flatMap(rowGroups);
}

/**
 * Puts a tile on a slot. The tile may already be on the rack (a move) or be new (just drawn).
 *
 * An empty slot simply takes it. Dropped on another tile, it is inserted next to that tile
 * (on the side it was dropped on) and the neighbours shift along to make room; nothing swaps.
 * At the end of a row, where there is no room on that side, the tiles shift the other way.
 */
export function placeTile(layout: Layout, tile: TileId, slot: number, side: Side = 'left'): Layout {
  if (slot < 0 || slot >= layout.length || !Number.isInteger(slot)) throw new Error('No such slot');
  const cols = colsOf(layout);
  const from = layout.indexOf(tile);
  if (from === slot) return layout;
  const next = [...layout];
  if (from !== -1) next[from] = null;
  if (next[slot] === null) {
    next[slot] = tile;
    return next;
  }

  const rowStart = slot - (slot % cols);
  const rowEnd = rowStart + cols;
  // The gap the tile goes into is just before `want`.
  const want = side === 'left' ? slot : slot + 1;

  /** Shifts the tiles from `want` rightwards into the nearest empty slot, and takes `want`. */
  const pushRight = (): boolean => {
    let e = want;
    while (e < rowEnd && next[e] !== null) e++;
    if (e >= rowEnd) return false;
    for (let s = e; s > want; s--) next[s] = next[s - 1]!;
    next[want] = tile;
    return true;
  };
  /** Shifts the tiles before `want` leftwards into the nearest empty slot, and takes `want - 1`. */
  const pushLeft = (): boolean => {
    let e = want - 1;
    while (e >= rowStart && next[e] !== null) e--;
    if (e < rowStart) return false;
    for (let s = e; s < want - 1; s++) next[s] = next[s + 1]!;
    next[want - 1] = tile;
    return true;
  };

  // Moving a tile along its own group: close the gap it left behind instead of pushing the far side.
  const fromLeftInSameGroup =
    from !== -1 && from >= rowStart && from < slot && layout.slice(from, slot).every((t) => t !== null);
  if (fromLeftInSameGroup ? pushLeft() || pushRight() : pushRight() || pushLeft()) return next;

  // The row is full: nothing can shift, so the two tiles trade places (or a new tile goes to a free slot).
  if (from !== -1) {
    next[from] = layout[slot]!;
    next[slot] = tile;
  } else {
    const free = freeSlot(next);
    if (free === -1) throw new Error('The rack is full');
    next[free] = tile;
  }
  return next;
}

type Placed = { tiles: TileId[]; row: number };

/**
 * Packs groups onto two rows, kept apart by one empty slot, or null when they cannot be. Of all the
 * ways that fit it takes the one that moves the fewest tiles to the other row.
 */
function pack(groups: readonly Placed[], cols: number): Layout | null {
  let best = -1;
  let fewest = Infinity;
  // Each number is one way: its bits say which row each group goes on.
  for (let way = 0; way < 2 ** groups.length; way++) {
    const taken = [-1, -1];
    let moved = 0;
    groups.forEach((g, i) => {
      const row = (way >> i) & 1;
      taken[row]! += g.tiles.length + 1;
      if (row !== g.row) moved += g.tiles.length;
    });
    // Of two ways that move as many tiles, the later one keeps the first groups where they are.
    if (taken.every((slots) => slots <= cols) && moved <= fewest) [best, fewest] = [way, moved];
  }
  if (best === -1) return null;
  const next = emptyLayout(cols);
  const at = [0, cols];
  groups.forEach((g, i) => {
    const row = (best >> i) & 1;
    g.tiles.forEach((t) => (next[at[row]!++] = t));
    at[row]!++;
  });
  return next;
}

/**
 * Changes how many columns the rack has (the screen was resized or turned).
 * Tiles stay where they are when they still fit. Otherwise the groups are packed together, on the row
 * they were on where possible, still apart by one empty slot: what was a meld stays one, so a rack that
 * closes still closes. Where there is no room for every gap, the smallest groups (loose tiles) are put
 * side by side first; a group longer than a whole row is cut in the middle, which leaves two runs.
 */
export function resizeLayout(layout: Layout, cols: number): Layout {
  if (cols === colsOf(layout)) return layout;
  if (ROWS * cols < layout.filter((t) => t !== null).length) throw new Error('The rack is too small');
  const rows = rowsOf(layout);

  if (rows.every((row) => row.slice(cols).every((t) => t === null))) {
    return rows.flatMap((row) => Array.from({ length: cols }, (_, c) => row[c] ?? null));
  }

  let groups: Placed[] = rows.flatMap((cells, row) =>
    rowGroups(cells).flatMap((tiles) => {
      const middle = Math.ceil(tiles.length / 2);
      const parts = tiles.length > cols ? [tiles.slice(0, middle), tiles.slice(middle)] : [tiles];
      return parts.map((part) => ({ tiles: part, row }));
    }),
  );
  for (;;) {
    const packed = pack(groups, cols);
    if (packed) return packed;
    const [a, b] = [...groups].sort((x, y) => x.tiles.length - y.tiles.length) as [Placed, Placed];
    if (a.tiles.length + b.tiles.length > cols) break;
    const [first, second] = groups.indexOf(a) < groups.indexOf(b) ? [a, b] : [b, a];
    const joined = { tiles: [...first.tiles, ...second.tiles], row: first.row };
    groups = groups.filter((g) => g !== second).map((g) => (g === first ? joined : g));
  }

  // Too tight even for that: fill the slots in order.
  const tight = emptyLayout(cols);
  layout.filter((t) => t !== null).forEach((t, i) => (tight[i] = t));
  return tight;
}

/** Same groups regardless of order: used to keep the engine's arrangement in step with the rack. */
export function sameGroups(a: readonly TileId[][], b: readonly TileId[][]): boolean {
  const key = (gs: readonly TileId[][]) =>
    gs
      .map((g) => [...g].sort((x, y) => x - y).join(','))
      .sort()
      .join('|');
  return key(a) === key(b);
}
