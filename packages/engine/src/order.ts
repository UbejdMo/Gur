/**
 * Showing a closed hand in order. A rack can hold a run as 7-9-8-10; that closes just the same
 * (the tiles in a group are unordered), but whoever looks at the closing hand should see
 * 7-8-9-10. These only put tiles in order: they never change which tiles make a group.
 */
import { COLORS, faceOf } from './tiles';
import type { Face, Joker, TileId } from './tiles';
import { isRun, isSet } from './melds';

const colourRank = (f: Face) => (f.wild ? COLORS.length : COLORS.indexOf(f.color));

/**
 * One meld, in order. A run runs from low to high, a 1 after 13 when 12-13-1 is on, and a wild
 * stands where the number it stands for would be (at the end when it could go either way:
 * 7-8-wild, not wild-7-8). A set goes by colour, wilds last. Anything else is left as it is.
 */
export function orderMeld(ids: readonly TileId[], joker: Joker, aceHigh: boolean): TileId[] {
  const faces = ids.map((id) => faceOf(id, joker));
  if (isRun(faces, aceHigh)) return orderRun(ids, faces, aceHigh) ?? [...ids];
  if (isSet(faces)) {
    return ids
      .map((id, i) => ({ id, rank: colourRank(faces[i]!) }))
      .sort((a, b) => a.rank - b.rank)
      .map((t) => t.id);
  }
  return [...ids];
}

function orderRun(ids: readonly TileId[], faces: readonly Face[], aceHigh: boolean): TileId[] | null {
  const len = ids.length;
  const maxPos = aceHigh ? 14 : 13;
  let best: (TileId | null)[] | null = null;
  // Every place the run could start; the best puts a real tile first and starts as high as it can
  // (so a wild that could go either end goes to the end).
  for (let start = 1; start + len - 1 <= maxPos; start++) {
    const end = start + len - 1;
    const slots: (TileId | null)[] = new Array<TileId | null>(len).fill(null);
    let fits = true;
    for (let i = 0; i < ids.length && fits; i++) {
      const f = faces[i]!;
      if (f.wild) continue;
      const places = f.number === 1 ? [1, 14] : [f.number];
      const at = places.find((p) => p >= start && p <= end && slots[p - start] === null);
      if (at === undefined) fits = false;
      else slots[at - start] = ids[i]!;
    }
    if (!fits) continue;
    if (best === null || (best[0] === null && slots[0] !== null) || (best[0] === null) === (slots[0] === null)) {
      best = slots;
    }
  }
  if (!best) return null;
  const wilds = ids.filter((_, i) => faces[i]!.wild);
  return best.map((t) => t ?? wilds.shift()!);
}

/**
 * Seven pairs, as seven groups of two: identical tiles side by side, by colour and number, and a
 * wild beside the tile it pairs with.
 */
export function orderPairs(ids: readonly TileId[], joker: Joker): TileId[][] {
  const faces = new Map(ids.map((id) => [id, faceOf(id, joker)]));
  const real = ids
    .filter((id) => !faces.get(id)!.wild)
    .sort((a, b) => {
      const fa = faces.get(a)! as Extract<Face, { wild: false }>;
      const fb = faces.get(b)! as Extract<Face, { wild: false }>;
      return colourRank(fa) - colourRank(fb) || fa.number - fb.number;
    });
  const wilds = ids.filter((id) => faces.get(id)!.wild);
  const same = (a: TileId, b: TileId) => {
    const fa = faces.get(a)! as Extract<Face, { wild: false }>;
    const fb = faces.get(b)! as Extract<Face, { wild: false }>;
    return fa.color === fb.color && fa.number === fb.number;
  };
  const pairs: TileId[][] = [];
  for (let i = 0; i < real.length; i++) {
    if (i + 1 < real.length && same(real[i]!, real[i + 1]!)) {
      pairs.push([real[i]!, real[i + 1]!]);
      i++;
    } else pairs.push([real[i]!, wilds.shift()!]);
  }
  for (let i = 0; i < wilds.length; i += 2) pairs.push(wilds.slice(i, i + 2));
  return pairs;
}

/** Mosaic: 1 to 13 and the last 1, in order, wilds where the numbers they stand for would be. */
export function orderMosaic(ids: readonly TileId[], joker: Joker): TileId[] {
  const slots: (TileId | null)[] = new Array<TileId | null>(14).fill(null);
  const wilds: TileId[] = [];
  for (const id of ids) {
    const f = faceOf(id, joker);
    if (f.wild) wilds.push(id);
    else if (f.number === 1) slots[slots[0] === null ? 0 : 13] = id;
    else slots[f.number - 1] = id;
  }
  return slots.map((t) => t ?? wilds.shift()!).filter((t): t is TileId => t !== undefined);
}
