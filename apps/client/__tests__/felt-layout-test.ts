import {
  BLOCK_BADGE,
  discardBlockHeight,
  discardBlockWidth,
  discardRowHeight,
  discardRowWidth,
  feltLayout,
  pileHeight,
  pileWidth,
  sidewaysRack,
} from '@/game/feltLayout';

describe('feltLayout, sideways', () => {
  it('on a desktop lays the table out as a cross, with your tiles under the pile', () => {
    const l = feltLayout(1216, 490, 44, { wide: true, panelWidth: 154, panelHeight: 50 });
    expect(l.arrangement).toBe('cross');
    expect(l.discardTile).toBe(34);
    expect(l.stacks).toBe(8);
    // across, pile and your row fit one under the other
    expect(2 * discardRowHeight(l.discardTile) + pileHeight(44)).toBeLessThanOrEqual(490);
  });

  it('on a phone lays only two rows, with the pile beside them, so the tiles stay readable on a low table', () => {
    // 800 x 300, a phone inside a browser: the felt is about 736 x 114 inside its rim
    const l = feltLayout(736, 114, 23, { wide: true, dense: true, panelWidth: 128, maxDiscard: 36 });
    expect(l.arrangement).toBe('crossFlat');
    expect(l.discardTile).toBeGreaterThanOrEqual(25);
    // the row across over yours; beside them the pile, under the panel of the player across
    expect(2 * discardRowHeight(l.discardTile) + 8).toBeLessThanOrEqual(114);
    expect(34 + 8 + pileHeight(23, true)).toBeLessThanOrEqual(114);
    // the players at the sides, with the pile and the two rows in the middle
    const centre = 736 - 2 * (discardBlockWidth(l.discardTile, l.sideCols) + 8);
    const beside = Math.max(128, pileWidth(l.stacks, 23));
    expect(beside + 8 + discardRowWidth(l.discardTile, 'none')).toBeLessThanOrEqual(centre);
  });

  it("lays the tiles of the players at the sides in two short lines when that makes everyone's bigger", () => {
    // an iPhone held sideways in the app: six in a row at each side left room for 25 points
    const l = feltLayout(695, 152, 28, { wide: true, dense: true, panelWidth: 128, maxDiscard: 36 });
    expect(l.sideCols).toBe(3);
    expect(l.discardTile).toBeGreaterThanOrEqual(33);
    expect(34 + discardBlockHeight(l.discardTile, 3)).toBeLessThanOrEqual(152);
    // on a big screen they keep their row
    expect(feltLayout(1216, 490, 44, { wide: true, panelWidth: 154, panelHeight: 50 }).sideCols).toBe(6);
  });

  it('gives the room of an empty seat to the tiles', () => {
    const at = (seats: number) =>
      feltLayout(612, 127, 24, { wide: true, dense: true, panelWidth: 128, maxDiscard: 60, seats }).discardTile;
    expect(at(2)).toBeGreaterThan(at(4)); // nobody at the sides
    expect(at(3)).toBeGreaterThanOrEqual(at(4)); // nobody across
  });

  it("keeps everybody's panel in its place, however long their names: over nobody's tiles and nobody's panel", () => {
    // the felt inside its rim, from a small Android phone in its browser to a big iPhone, a tablet and a desktop
    for (const [width, height, tile, tight] of [
      [582, 118, 23, true],
      [609, 127, 25, true],
      [692, 131, 26, true],
      [786, 152, 30, true],
      [874, 190, 28, false],
      [780, 250, 33, false],
      [866, 380, 42, false],
      [1130, 440, 44, false],
    ] as const) {
      const low = height < 200;
      const panelWidth = low ? 128 : 154;
      const l = feltLayout(width, height, tile, { wide: true, dense: tight, panelWidth, maxDiscard: 36 });
      const n = l.discardTile;
      const row = discardRowWidth(n, 'none');
      const beside = l.arrangement === 'crossFlat' ? Math.max(l.panelRoom.across, pileWidth(l.stacks, tile)) : 0;
      const centre =
        l.arrangement === 'crossFlat'
          ? beside + 8 + row
          : Math.max(l.panelRoom.across + 8 + row, pileWidth(3, tile), discardRowWidth(n));
      expect(l.panelRoom.side).toBeGreaterThanOrEqual(discardBlockWidth(n, l.sideCols));
      expect(centre + 2 * (l.panelRoom.side + 8)).toBeLessThanOrEqual(width);
    }
    // on a big screen there is room for the longest name, whole
    const desktop = feltLayout(1130, 440, 44, { wide: true, panelWidth: 154, panelHeight: 50, maxDiscard: 36 });
    expect(desktop.panelRoom.across).toBeGreaterThanOrEqual(200);
    expect(desktop.panelRoom.side).toBeGreaterThanOrEqual(200);
  });

  it('never makes tiles smaller than 12 points or larger than asked', () => {
    expect(feltLayout(300, 60, 22, { wide: true }).discardTile).toBe(12);
    expect(feltLayout(2000, 900, 44, { wide: true, maxDiscard: 30 }).discardTile).toBe(30);
  });
});

describe('feltLayout, upright', () => {
  /** Everything on the felt, from what the layout says, has to be inside it. */
  const fits = (width: number, height: number, tile: number, seats: number) => {
    const l = feltLayout(width, height, tile, { wide: false, maxDiscard: 38, seats });
    const n = l.discardTile;
    const sides = seats > 2 ? 2 * (discardBlockWidth(n, 2) + 8) : 0;
    const middle = Math.max(pileHeight(tile), seats > 2 ? discardBlockHeight(n, 2) : 0);
    expect(l.arrangement).toBe('ring');
    expect(discardRowWidth(n)).toBeLessThanOrEqual(width);
    expect(pileWidth(l.stacks, tile) + sides).toBeLessThanOrEqual(width);
    expect((seats === 3 ? 1 : 2) * (discardRowHeight(n) + 8) + middle).toBeLessThanOrEqual(height);
    return n;
  };

  it("lays everyone's tiles round the pile, big enough to read on every phone", () => {
    // the felt inside its rim on an iPhone: in Safari, in the app; and on a small Android phone
    expect(fits(332, 274, 30, 4)).toBeGreaterThanOrEqual(30);
    expect(fits(328, 295, 30, 4)).toBeGreaterThanOrEqual(33);
    expect(fits(301, 228, 27, 4)).toBeGreaterThanOrEqual(23);
  });

  it('has room for the badges over the tiles at the sides, which must not cover their numbers', () => {
    for (const [width, height] of [
      [313, 178], // an iPhone SE in Safari
      [330, 290],
      [390, 420],
    ] as const) {
      // with nobody across there is no empty corner over the blocks: the badges stand between them and the edge
      const { discardTile: n, sideCols } = feltLayout(width, height, 24, { wide: false, seats: 3 });
      const beside = BLOCK_BADGE + discardBlockHeight(n, sideCols);
      expect(beside + 8 + discardRowHeight(n)).toBeLessThanOrEqual(height);
    }
  });

  it('with fewer players the tiles are at least as big', () => {
    const [two, three, four] = [2, 3, 4].map((seats) => fits(301, 228, 27, seats));
    expect(three).toBeGreaterThanOrEqual(four!);
    expect(two).toBeGreaterThanOrEqual(four!);
  });
});

describe('sidewaysRack', () => {
  it('has 14 columns at the size the height allows when the room is there', () => {
    expect(sidewaysRack(580, 29, 16)).toEqual({ cols: 14, slot: 29, width: 14 * 29 + 32 });
  });

  it('on a big screen shrinks the slots a little before it gives up columns: they are easy to read anyway', () => {
    // a desktop: 64-point slots would need 928 points; 852 are free
    expect(sidewaysRack(852, 64, 16)).toEqual({ cols: 14, slot: 58, width: 14 * 58 + 32 });
  });

  it('on a phone gives up columns, never the size of the tiles, down to 12, and never overflows its room', () => {
    // an iPhone held sideways: 14 columns would have made the slots 38 points instead of 43
    expect(sidewaysRack(588, 43, 22)).toEqual({ cols: 12, slot: 43, width: 12 * 43 + 44 });
    const small = sidewaysRack(371, 35, 16);
    expect(small.cols).toBe(12);
    expect(small.slot).toBe(28);
    expect(small.width).toBeLessThanOrEqual(371);
  });
});
