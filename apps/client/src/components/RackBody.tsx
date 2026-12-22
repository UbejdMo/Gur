import { Image, StyleSheet, View } from 'react-native';
import { tileId } from '@gur/engine';
import type { Color } from '@gur/engine';
import { Tile } from './Tile';
import { racks } from '@/cosmetics/carved';
import type { RackLook } from '@/cosmetics/carved';
import type { Sprite } from '@/cosmetics/boardArt';
import { RackCap, artOf } from '@/cosmetics/designArt';
import { isThemeId } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';

/**
 * A rack without its tiles, as a real one is made: two rows, one behind and above the other, each
 * with a wall to lean on and a shelf to stand on, between two sides as tall as the rack. The wood
 * and the carving are pictures (carved.ts), lit when they were drawn; this lays them out.
 *
 * From top to bottom, in tile heights: the rim; the wall that shows above a row of tiles; the shelf
 * the back row stands on; the front shelf. assets/carved/make.py lights the wood by the same numbers,
 * so a change here is a change there.
 */
const RIM = 0.12;
const WALL = 0.16;
const SHELF = 0.27;
const FRONT = 0.36;
/** Where a flag's emblem begins, and how tall its picture is: over both rows, clear of the rim and the front shelf. */
const MARK_TOP = 0.26;
const MARK_HIGH = 2.32;
/** How far it keeps from the right side: with that, three free slots of a phone's rack show all of it. */
const MARK_RIGHT = 0.05;
/** A crest's height. It stands on the rim: nothing of it reaches down to the tiles. */
const CREST = 0.42;
/** How far the sides stand out past the wood, above, below and at the ends. */
const OVER = 2;

/** How high a whole rack is, in tile heights. */
export const RACK_HIGH = RIM + 2 * (WALL + 1) + SHELF + FRONT;

export type RackSizes = {
  rim: number;
  wall: number;
  shelf: number;
  front: number;
  /** From the top of the back row's place to the top of the front row's. */
  stride: number;
  height: number;
};

/** A rack's measures in whole points, for tiles `tile` high. */
export function rackSizes(tile: number): RackSizes {
  const rim = Math.round(tile * RIM);
  const wall = Math.round(tile * WALL);
  const shelf = Math.round(tile * SHELF);
  const front = Math.round(tile * FRONT);
  const stride = wall + tile + shelf;
  return { rim, wall, shelf, front, stride, height: rim + stride + wall + tile + front };
}

/** A design's rack (Classic's for anything unknown). */
export function rackLook(design: string | null | undefined): RackLook {
  return racks[isThemeId(design) ? design : 'classic'];
}

/** How far a design's crest reaches above its rack, for tiles `tile` high; 0 when it has none. */
export function crestRise(design: string | null | undefined, tile: number): number {
  return rackLook(design).crest ? Math.round(tile * CREST) - Math.floor(rackSizes(tile).rim / 2) : 0;
}

type Props = {
  design: string | null | undefined;
  width: number;
  /** The height of its tiles. */
  tile: number;
  /** How wide each side is. */
  ends: number;
};

/** Behind the tiles: the wood and what is cut into it. */
export function RackBody({ design, width, tile, ends }: Props) {
  const look = rackLook(design);
  const s = rackSizes(tile);
  const inner = Math.max(0, width - ends * 2);
  const mark = look.mark && { height: tile * MARK_HIGH, width: (tile * MARK_HIGH * look.mark.w) / look.mark.h };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="rack-body">
      {/* The wood ends under the sides. */}
      <Image
        source={look.wood}
        style={[styles.picture, { left: ends / 2, width: Math.max(0, width - ends), top: 0, height: s.height }]}
        resizeMode="stretch"
        accessibilityIgnoresInvertColors
      />
      {look.cuts && (
        <>
          <Cut strip={look.cuts.back} top={s.rim} left={ends} width={inner} height={s.wall + tile} />
          <Cut strip={look.cuts.front} top={s.rim + s.stride} left={ends} width={inner} height={s.wall + tile} />
        </>
      )}
      {look.mark && mark && (
        <Image
          source={look.mark.source}
          style={[styles.picture, mark, { top: tile * MARK_TOP, right: ends + Math.round(tile * MARK_RIGHT) }]}
          resizeMode="stretch"
          testID="rack-mark"
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

/** Lines cut along a wall: as many whole strips as fit, each stretched a little, so the last ends as the first began. */
function Cut({
  strip,
  top,
  left,
  width,
  height,
}: {
  strip: Sprite;
  top: number;
  left: number;
  width: number;
  height: number;
}) {
  const n = Math.max(1, Math.round(width / ((strip.w / strip.h) * height)));
  const at = (i: number) => Math.round((i * width) / n);
  return (
    <View style={[styles.picture, { top, left, width, height }]} testID="rack-cut">
      {Array.from({ length: n }, (_, i) => (
        <Image
          key={i}
          source={strip.source}
          style={[styles.picture, { top: 0, left: at(i), width: at(i + 1) - at(i), height }]}
          resizeMode="stretch"
          accessibilityIgnoresInvertColors
        />
      ))}
    </View>
  );
}

/** Over the wood: the two sides that hold the rack, as tall as it is, and the crest on its top edge. */
export function RackSides({ design, width, tile, ends }: Props) {
  const look = rackLook(design);
  const art = artOf(design);
  const s = rackSizes(tile);
  const box = { top: -OVER, width: ends + OVER, height: s.height + OVER * 2 };
  const crest = look.crest && { height: tile * CREST, width: (tile * CREST * look.crest.w) / look.crest.h };
  return (
    <View style={[StyleSheet.absoluteFill, styles.over]} pointerEvents="none" testID="rack-sides">
      {look.post ? (
        <>
          <Image
            source={look.post}
            style={[styles.picture, box, { left: -OVER }]}
            resizeMode="stretch"
            accessibilityIgnoresInvertColors
          />
          <Image
            source={look.post}
            style={[styles.picture, box, styles.mirror, { right: -OVER }]}
            resizeMode="stretch"
            accessibilityIgnoresInvertColors
          />
        </>
      ) : (
        art && (
          <>
            <View style={[styles.picture, { left: 0, top: 0 }]}>
              <RackCap art={art} width={ends} height={s.height} />
            </View>
            <View style={[styles.picture, styles.mirror, { right: 0, top: 0 }]}>
              <RackCap art={art} width={ends} height={s.height} />
            </View>
          </>
        )
      )}
      {look.crest && crest && (
        <Image
          source={look.crest.source}
          style={[
            styles.picture,
            crest,
            { left: (width - crest.width) / 2, top: Math.floor(s.rim / 2) - Math.round(tile * CREST) },
          ]}
          resizeMode="stretch"
          testID="rack-crest"
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

/**
 * A rack to look at, in the shop: `width` wide with room for `cols` tiles in a row, some tiles on the
 * left of each row, so the wood on the right shows what the design is.
 */
export function RackPicture({
  design,
  width,
  cols,
  ends,
  rows,
  tiles = design,
}: {
  design: ThemeId;
  width: number;
  cols: number;
  ends: number;
  rows: readonly (readonly [Color, number][])[];
  /** The design of the tiles, when it is not the rack's. */
  tiles?: ThemeId;
}) {
  const slot = Math.floor((width - ends * 2) / cols);
  const side = Math.floor((width - cols * slot) / 2);
  const tile = Math.round((slot - 1) * 1.4);
  const s = rackSizes(tile);
  return (
    <View style={[styles.standing, { width, height: s.height, paddingTop: s.rim }]} testID="rack-picture">
      <RackBody design={design} width={width} tile={tile} ends={side} />
      {rows.map((row, r) => (
        <View key={r} style={[styles.row, { height: s.stride, paddingTop: s.wall, paddingLeft: side }]}>
          {row.map(([color, number], i) => (
            <Tile key={i} id={tileId(color, number)} width={slot - 1} themeId={tiles} />
          ))}
        </View>
      ))}
      <RackSides design={design} width={width} tile={tile} ends={side} />
    </View>
  );
}

const styles = StyleSheet.create({
  standing: { borderRadius: 6, boxShadow: '0px 10px 22px rgba(0, 0, 0, 0.55)' },
  row: { flexDirection: 'row', gap: 1, alignItems: 'flex-start' },
  picture: { position: 'absolute' },
  mirror: { transform: [{ scaleX: -1 }] },
  over: { zIndex: 1 },
});
