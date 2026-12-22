import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { tileId } from '@gur/engine';
import type { Color, TileId } from '@gur/engine';
import { Rack } from '@/components/Rack';
import { RACK_HIGH, RackPicture, crestRise, rackLook, rackSizes } from '@/components/RackBody';
import { themeIds } from '@/cosmetics/themes';
import { MIN_COLS } from '@/game/rackLayout';
import type { Layout } from '@/game/rackLayout';

/** Every height a tile can have on a rack: a shop picture's, a small phone's, a big screen's. */
const TILES = Array.from({ length: 80 }, (_, i) => i + 12);

const style = (node: { props: Record<string, unknown> }): ViewStyle =>
  StyleSheet.flatten(node.props.style as ViewStyle) ?? {};

/** The pictures and boxes laid directly on a part of the rack. */
const parts = (testID: string) =>
  screen.getByTestId(testID).children.filter((c) => typeof c !== 'string') as { props: Record<string, unknown> }[];

const rows: [Color, number][][] = [
  [
    ['red', 1],
    ['red', 2],
  ],
  [['blue', 7]],
];

describe('the rack', () => {
  it('has two rows, each with a wall over its tiles and a shelf under them', () => {
    for (const tile of TILES) {
      const s = rackSizes(tile);
      // between the rows: the back row's shelf, and the wall of the front one
      expect(s.shelf).toBeGreaterThanOrEqual(3);
      expect(s.stride).toBe(s.wall + tile + s.shelf);
      expect(s.height).toBe(s.rim + 2 * (s.wall + tile) + s.shelf + s.front);
      // the front shelf is the deeper one, as on a rack seen from a chair
      expect(s.front).toBeGreaterThanOrEqual(s.shelf);
      // the table plans with RACK_HIGH: right to the point or two that rounding takes
      expect(Math.abs(s.height - tile * RACK_HIGH)).toBeLessThanOrEqual(3);
    }
  });

  it('has sides as tall as itself, in every design', async () => {
    for (const design of themeIds) {
      const { unmount } = await render(<RackPicture design={design} width={360} cols={12} ends={20} rows={rows} />);
      const height = style(screen.getByTestId('rack-picture')).height as number;
      const tile = style(screen.getAllByTestId('tile')[0]!).height as number;
      expect(height).toBe(rackSizes(tile).height);
      const [left, right] = parts('rack-sides').map(style);
      for (const side of [left!, right!]) {
        const box = side.height === undefined ? null : side; // a coin design's cap has its size inside
        if (box) {
          expect(box.top as number).toBeLessThanOrEqual(0);
          expect((box.top as number) + (box.height as number)).toBeGreaterThanOrEqual(height);
        } else expect(side.top).toBe(0);
      }
      await unmount();
    }
  });

  it('a crest stands on the top edge: nothing of it comes down to the tiles', async () => {
    const crested = themeIds.filter((d) => rackLook(d).crest);
    expect(crested).toEqual(['royalGoldLuxe', 'emeraldRoyal', 'infernoOnyx']);
    for (const design of crested) {
      for (const width of [180, 360, 700]) {
        const { unmount } = await render(<RackPicture design={design} width={width} cols={12} ends={20} rows={rows} />);
        const crest = style(screen.getByTestId('rack-crest'));
        const tile = style(screen.getAllByTestId('tile')[0]!).height as number;
        const s = rackSizes(tile);
        const foot = (crest.top as number) + (crest.height as number);
        expect(foot).toBeLessThanOrEqual(s.rim + 1); // it ends on the rim...
        expect(foot).toBeLessThan(s.rim + s.wall); // ...above where the tiles begin
        expect(crestRise(design, tile)).toBeGreaterThan(0);
        await unmount();
      }
    }
    expect(crestRise('kosovoDiamond', 50)).toBe(0);
    expect(crestRise('classic', 50)).toBe(0);
    expect(crestRise('nothing we know', 50)).toBe(0);
  });

  it("Kosovo's and Albania's emblems are marked in the wood on the right, over both rows; other racks have none", async () => {
    for (const design of themeIds) {
      const { unmount } = await render(<RackPicture design={design} width={360} cols={12} ends={20} rows={rows} />);
      const marked = design === 'kosovoDiamond' || design === 'eagleDiamond';
      expect(Boolean(screen.queryByTestId('rack-mark'))).toBe(marked);
      if (marked) {
        const mark = style(screen.getByTestId('rack-mark'));
        const s = rackSizes(style(screen.getAllByTestId('tile')[0]!).height as number);
        expect(360 - (mark.right as number) - (mark.width as number)).toBeGreaterThan(180); // the right half
        expect(mark.top as number).toBeGreaterThanOrEqual(s.rim);
        expect((mark.top as number) + (mark.height as number)).toBeLessThanOrEqual(s.height - s.front + 1);
        expect((mark.top as number) + (mark.height as number)).toBeGreaterThan(s.rim + s.stride);
      }
      await unmount();
    }
  });

  it('leaves a crest the room it needs above, and only what is missing', async () => {
    const layout: Layout = Array.from({ length: 2 * MIN_COLS }, (_, i): TileId | null =>
      i < 3 ? tileId('red', i + 1) : null,
    );
    const rack = (design: string, above?: number) => (
      <Rack
        design={design}
        above={above}
        layout={layout}
        joker={{ color: 'red', number: 9 }}
        aceHigh={false}
        selected={null}
        onSelect={() => undefined}
        onMoveSelected={() => undefined}
        onDrop={() => undefined}
        onDropUp={() => undefined}
      />
    );
    const { rerender } = await render(rack('royalGoldLuxe'));
    const tile = style(screen.getAllByTestId('rack-tile')[0]!).height as number;
    const gap = () => style(screen.getByTestId('rack')).marginTop as number;
    expect(gap()).toBe(crestRise('royalGoldLuxe', tile));
    await rerender(rack('royalGoldLuxe', 8));
    expect(gap()).toBe(crestRise('royalGoldLuxe', tile) - 8);
    await rerender(rack('royalGoldLuxe', 60));
    expect(gap()).toBe(0);
    await rerender(rack('kosovoDiamond'));
    expect(gap()).toBe(0);
  });
});
