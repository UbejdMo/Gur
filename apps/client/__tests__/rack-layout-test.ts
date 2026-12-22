import {
  MIN_COLS,
  colsOf,
  initialLayout,
  layoutGroups,
  placeTile,
  reconcile,
  resizeLayout,
  sameGroups,
} from '@/game/rackLayout';
import type { Layout } from '@/game/rackLayout';
import { dropTarget, placeAt } from '@/components/Rack';

const hand14 = Array.from({ length: 14 }, (_, i) => i + 1);
const COLS = MIN_COLS;

/** A rack from a picture: '1 2 3 . 5' is a row, '.' an empty slot; short rows are padded. */
function rack(top: string, bottom = '', cols = COLS): Layout {
  const row = (s: string) => {
    const cells = s.trim()
      ? s
          .trim()
          .split(/\s+/)
          .map((c) => (c === '.' ? null : Number(c)))
      : [];
    return [...cells, ...new Array<null>(cols - cells.length).fill(null)];
  };
  return [...row(top), ...row(bottom)];
}

describe('rack layout', () => {
  it('deals 7 tiles to the top row and 7 to the bottom', () => {
    const layout = initialLayout(hand14);
    expect(layout).toHaveLength(COLS * 2);
    expect(layout.slice(0, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(layout.slice(COLS, COLS + 7)).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(layoutGroups(layout)).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [8, 9, 10, 11, 12, 13, 14],
    ]);
  });

  it('a wider rack has more columns, dealt the same way', () => {
    const layout = initialLayout(hand14, 20);
    expect(colsOf(layout)).toBe(20);
    expect(layout.slice(20, 27)).toEqual([8, 9, 10, 11, 12, 13, 14]);
  });

  it('puts a 15th tile in a slot of its own, away from other tiles', () => {
    const layout = initialLayout([...hand14, 99]);
    const slot = layout.indexOf(99);
    expect(layout[slot - 1]).toBeNull();
    expect(layoutGroups(layout)).toContainEqual([99]);
  });

  it('an empty slot splits a row into groups, and rows never join', () => {
    const layout = initialLayout(hand14);
    const moved = placeTile(layout, 4, 8);
    expect(layoutGroups(moved)).toEqual([[1, 2, 3], [5, 6, 7], [4], [8, 9, 10, 11, 12, 13, 14]]);
    // last slot of the top row and first of the bottom row are not neighbours
    const edge = placeTile(layout, 7, COLS - 1);
    expect(layoutGroups(edge)).toContainEqual([7]);
  });

  it('follows the hand: removes discards and places new tiles', () => {
    const layout = initialLayout(hand14);
    const next = reconcile(
      layout,
      hand14.filter((t) => t !== 3),
    );
    expect(next).not.toContain(3);
    expect(next[2]).toBeNull();
    expect(reconcile(layout, [...hand14, 50])).toContain(50);
  });

  it('compares groups regardless of order', () => {
    expect(sameGroups([[1, 2], [3]], [[3], [2, 1]])).toBe(true);
    expect(sameGroups([[1, 2], [3]], [[1], [2, 3]])).toBe(false);
  });

  it('rejects unknown slots', () => {
    const layout = initialLayout(hand14);
    expect(() => placeTile(layout, 1, 99)).toThrow();
    expect(() => placeTile(layout, 1, -1)).toThrow();
  });
});

describe('dropping a tile on another tile', () => {
  it('never swaps: it slides in on the side it was dropped on', () => {
    // 9 comes from the bottom row and lands between 1 and 2
    expect(placeTile(rack('1 2 3', '9'), 9, 1, 'left')).toEqual(rack('1 9 2 3'));
    expect(placeTile(rack('1 2 3', '9'), 9, 0, 'right')).toEqual(rack('1 9 2 3'));
    // left half of the first tile: it goes in front
    expect(placeTile(rack('1 2 3', '9'), 9, 0, 'left')).toEqual(rack('9 1 2 3'));
    // right half of the last tile: it goes after
    expect(placeTile(rack('1 2 3', '9'), 9, 2, 'right')).toEqual(rack('1 2 3 9'));
  });

  it('only shifts the tiles up to the next empty slot', () => {
    expect(placeTile(rack('1 2 . 4 5', '9'), 9, 0, 'right')).toEqual(rack('1 9 2 4 5'));
    expect(placeTile(rack('1 2 . . 5', '9'), 9, 0, 'right')).toEqual(rack('1 9 2 . 5'));
  });

  it('reorders inside a group without moving the group', () => {
    expect(placeTile(rack('1 2 3'), 1, 2, 'right')).toEqual(rack('2 3 1'));
    expect(placeTile(rack('1 2 3'), 1, 2, 'left')).toEqual(rack('2 1 3'));
    expect(placeTile(rack('1 2 3'), 3, 0, 'left')).toEqual(rack('3 1 2'));
    expect(placeTile(rack('1 2 3'), 3, 0, 'right')).toEqual(rack('1 3 2'));
    // dropped on its own neighbour's near half: nothing changes
    expect(placeTile(rack('1 2 3'), 2, 2, 'left')).toEqual(rack('1 2 3'));
    expect(placeTile(rack('1 2 3'), 2, 0, 'right')).toEqual(rack('1 2 3'));
    expect(placeTile(rack('1 2 3'), 2, 1, 'right')).toEqual(rack('1 2 3'));
  });

  it('at the end of a row the tiles shift the other way', () => {
    const end = rack('. . . . . . . . . 1 2 3', '9');
    expect(placeTile(end, 9, COLS - 1, 'right')).toEqual(rack('. . . . . . . . 1 2 3 9'));
    expect(placeTile(end, 9, COLS - 1, 'left')).toEqual(rack('. . . . . . . . 1 2 9 3'));
    const start = rack('1 2 3 4 5 6 7 8 9 .', '99');
    expect(placeTile(start, 99, 0, 'left')).toEqual(rack('99 1 2 3 4 5 6 7 8 9'));
  });

  it('places a newly drawn tile the same way', () => {
    expect(placeTile(rack('1 2 3'), 9, 1, 'right')).toEqual(rack('1 2 9 3'));
    expect(placeTile(rack('1 2 3'), 9, 6)).toEqual(rack('1 2 3 . . . 9'));
  });

  it('in a full row, where nothing can shift, the two trade places', () => {
    const full = rack('1 2 3 4 5 6 7 8 9 10 11 12', '99');
    const next = placeTile(full, 99, 3, 'left');
    expect(next[3]).toBe(99);
    expect(next[COLS]).toBe(4);
    // a new tile that cannot fit there goes to a free slot instead
    const drawn = placeTile(rack('1 2 3 4 5 6 7 8 9 10 11 12'), 50, 3, 'left');
    expect(drawn.slice(0, COLS)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(drawn).toContain(50);
  });
});

describe('resizing the rack', () => {
  it('keeps every tile in place when the rack gets wider', () => {
    const wide = resizeLayout(rack('1 2 . 4', '. 9'), 18);
    expect(colsOf(wide)).toBe(18);
    expect(wide).toEqual(rack('1 2 . 4', '. 9', 18));
    expect(resizeLayout(wide, 18)).toBe(wide);
  });

  it('keeps tiles in place when it gets narrower and they still fit', () => {
    expect(resizeLayout(rack('1 2 . 4', '. 9', 18), COLS)).toEqual(rack('1 2 . 4', '. 9'));
  });

  it('packs the groups together, still apart and on their own rows, when they no longer fit', () => {
    const wide = rack('1 2 3 . . . . . . . . . . 4 5', '. . . . . . . . . . . . . . . 6', 18);
    expect(resizeLayout(wide, COLS)).toEqual(rack('1 2 3 . 4 5', '6'));
  });

  it('moves a group to the other row when that is what it takes, the fewest tiles it can', () => {
    // 4 and 4 leave no room for another 4 in the top row; below there is
    const wide = rack('1 2 3 4 . 5 6 7 8 . 9 10 11 12', '13 14 15', 14);
    expect(resizeLayout(wide, COLS)).toEqual(rack('1 2 3 4 . 5 6 7 8', '9 10 11 12 . 13 14 15'));
    // on two rows of ten they do not fit in the order they lie (3, 3, 4, 4, 1), but 3 with 4 does
    const tricky = rack('1 2 3 . 4 5 6 . 7 8 9 10', '11 12 13 14 . . 15', 14);
    expect(layoutGroups(resizeLayout(tricky, 10)).map((g) => g.length)).toEqual(
      expect.arrayContaining([3, 3, 4, 4, 1]),
    );
  });

  it('whatever closed before the phone was turned still closes: no meld is cut or joined to another tile', () => {
    // every way 14 tiles can lie in melds of 3 to 7, and the 15th on its own, on a rack of 14 columns
    const ways: number[][] = [];
    const split = (left: number, most: number, so: number[]) => {
      if (left === 0) ways.push(so);
      for (let n = Math.min(left, most); n >= 3; n--) split(left - n, n, [...so, n]);
    };
    split(14, 7, []);
    expect(ways).toContainEqual([4, 4, 3, 3]);
    for (const way of ways) {
      let next = 1;
      const groups = [...way, 1].map((n) => Array.from({ length: n }, () => next++));
      // laid out one after the other, on to the second row when the first is full
      const layout: Layout = new Array<number | null>(28).fill(null);
      let at = 0;
      for (const g of groups) {
        if (at < 14 && at + g.length > 14) at = 14;
        g.forEach((t, i) => (layout[at + i] = t));
        at += g.length + 1;
      }
      // an upright phone's rack, and one as narrow as will do
      for (const cols of [COLS, 10]) {
        expect(sameGroups(layoutGroups(resizeLayout(layout, cols)), groups)).toBe(true);
      }
    }
  });

  it('cuts a run longer than a row in the middle, so both halves are still runs', () => {
    const wide = rack('1 2 3 4 5 6 7 8 9 10 11 12 13', '14 15', 14);
    expect(resizeLayout(wide, COLS)).toEqual(rack('1 2 3 4 5 6 7', '8 9 10 11 12 13 . 14 15'));
  });

  it('without room for every gap, puts the loose tiles side by side first and leaves the groups whole', () => {
    // three groups of three and six loose tiles: 15 tiles in nine groups need 22 slots, two rows of ten have 20
    const wide = rack('1 2 3 . 4 5 6 . 7 8 9 . 10', '11 . 12 . 13 . 14 . 15', 14);
    const groups = layoutGroups(resizeLayout(wide, 10));
    for (const meld of [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]) {
      expect(groups).toContainEqual(meld);
    }
    expect(groups.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it('as a last resort fills the slots in order, and never loses a tile', () => {
    const tiles = Array.from({ length: 15 }, (_, i) => i + 1);
    const wide = rack(tiles.join(' '), '', 18);
    const narrow = resizeLayout(wide, 8);
    expect(narrow.filter((t) => t !== null).sort((a, b) => a - b)).toEqual(tiles);
    expect(() => resizeLayout(wide, 5)).toThrow();
  });
});

describe('dropTarget', () => {
  const slot = 30;
  const stride = 60;
  const at = (from: number, dx: number, dy: number) => dropTarget(from, dx, dy, slot, stride, COLS);

  it('finds the slot from how far the tile moved', () => {
    expect(at(0, 0, 0)).toMatchObject({ slot: 0 });
    expect(at(0, 95, 0)).toMatchObject({ slot: 3 });
    expect(at(2, -61, 0)).toMatchObject({ slot: 0 });
    expect(at(0, 0, 58)).toMatchObject({ slot: COLS });
    expect(at(COLS + 1, 0, -62)).toMatchObject({ slot: 1 });
  });

  it('tells which half of the slot the tile landed on', () => {
    expect(at(0, 80, 0)).toEqual({ slot: 3, side: 'left' });
    expect(at(0, 100, 0)).toEqual({ slot: 3, side: 'right' });
    expect(at(5, -40, 0)).toEqual({ slot: 4, side: 'left' });
  });

  it('treats a drag up off the rack as a discard', () => {
    expect(at(3, 0, -45)).toBe('up');
    expect(at(COLS + 3, 10, -120)).toBe('up');
  });

  it('just past either end still counts as the end slot; further out snaps back', () => {
    expect(at(0, -20, 0)).toEqual({ slot: 0, side: 'left' });
    expect(at(COLS - 1, 20, 0)).toEqual({ slot: COLS - 1, side: 'right' });
    expect(at(0, -40, 0)).toBeNull();
    expect(at(COLS - 1, 40, 0)).toBeNull();
    expect(at(COLS, 0, 70)).toBeNull();
  });

  it('finds the place under a point for tiles dragged in from the table', () => {
    expect(placeAt(2.2, 0.5, COLS)).toEqual({ slot: 2, side: 'left' });
    expect(placeAt(2.8, 1.5, COLS)).toEqual({ slot: COLS + 2, side: 'right' });
    expect(placeAt(2, -0.2, COLS)).toBeNull();
    expect(placeAt(2, 2.1, COLS)).toBeNull();
    expect(placeAt(20, 0.5, 18)).toBeNull();
  });
});
