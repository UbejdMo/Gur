import { describe, expect, it } from 'vitest';
import {
  arrange,
  close,
  createGameWithDeal,
  isMosaic,
  isSevenPairs,
  orderMeld,
  orderMosaic,
  orderPairs,
  playerView,
} from '../src';
import type { Joker, Settings } from '../src';
import { makeDeal, t, ts } from './helpers';

// The indicator is red 12, so both red 13s are wild; a printed joker counts as red 13.
const JOKER: Joker = { color: 'red', number: 13 };
const order = (codes: string, aceHigh = true) => orderMeld(ts(codes), JOKER, aceHigh);

describe('a closed hand is shown in order', () => {
  it('a run goes from low to high, however it lay on the rack', () => {
    expect(order('Y7 Y9 Y8 Y10')).toEqual(ts('Y7 Y8 Y9 Y10'));
    expect(order('B5 B3 B4')).toEqual(ts('B3 B4 B5'));
    expect(order('Y3 Y1 Y2')).toEqual(ts('Y1 Y2 Y3'));
  });

  it('a wild stands where its number would be, and at the end when it could go either way', () => {
    expect(order('B9 R13 B7')).toEqual(ts('B7 R13 B9'));
    expect(order('R13 B8 B7')).toEqual(ts('B7 B8 R13'));
    expect(order('R13b R13 K4')).toEqual(ts('K4 R13b R13'));
    // a run that cannot go any higher keeps its wild in front; with 12-13-1 on, the wild can be the 1
    expect(order('K13 R13 K12', false)).toEqual(ts('R13 K12 K13'));
    expect(order('K13 R13 K12')).toEqual(ts('K12 K13 R13'));
  });

  it('12-13-1 shows the 1 after the 13; without the option it is no run and stays as it was', () => {
    expect(order('Y1 Y13 Y12')).toEqual(ts('Y12 Y13 Y1'));
    expect(order('Y13 Y1 R13')).toEqual(ts('R13 Y13 Y1'));
    expect(order('Y1 Y13 Y12', false)).toEqual(ts('Y1 Y13 Y12'));
  });

  it('a printed joker counts as the joker number, in its place', () => {
    expect(order('J R11 R12b')).toEqual(ts('R11 R12b J'));
  });

  it('a set goes by colour, wilds last', () => {
    expect(order('K5 R5 B5')).toEqual(ts('R5 B5 K5'));
    expect(order('R13 K5 Y5')).toEqual(ts('Y5 K5 R13'));
  });

  it('seven pairs are shown as seven pairs, a wild beside the tile it pairs with', () => {
    const hand = ts('Y3 K7 R1 B5 K7b Y3b R1b B5b R9 R9b Y11 B4 Y11b R13');
    expect(isSevenPairs(hand, JOKER)).toBe(true);
    expect(orderPairs(hand, JOKER)).toEqual(
      ['R1 R1b', 'R9 R9b', 'Y3 Y3b', 'Y11 Y11b', 'B4 R13', 'B5 B5b', 'K7 K7b'].map(ts),
    );
  });

  it('a mosaic runs from 1 to the last 1, wilds in the gaps', () => {
    const hand = ts('Y13 Y1 R2 B3 K4 R5 Y6 R13 K8 R9 Y10 K11 B12 K1');
    expect(isMosaic(hand, JOKER, true)).toBe(true);
    expect(orderMosaic(hand, JOKER)).toEqual(ts('Y1 R2 B3 K4 R5 Y6 R13 K8 R9 Y10 K11 B12 Y13 K1'));
  });
});

describe('closing', () => {
  const SETTINGS: Settings = { aceHigh: true, rounds: 1 };
  const NORMAL = 'K11 B11 R11 Y11 Y7 Y8 Y9 Y10 R3 R4 R5 K3 B3 R3b';
  const LOSER = 'B1b B2b B3b B5b B6b B7b K1b K2b K3b K5b K6b K7b B13b K13b';

  it("everyone sees the closer's melds in order, as they lay or not; the groups are the same tiles", () => {
    let g = createGameWithDeal(SETTINGS, ['a', 'b'], 0, makeDeal('R12', [NORMAL, LOSER], ['R4b']));
    // laid out on the rack the way a player (or a bot) might leave them
    const messy = ['Y11 K11 R11 B11', 'Y9 Y7 Y10 Y8', 'R5 R3 R4', 'R3b K3 B3'].map(ts);
    g = arrange(g, 0, [...messy, ts('R4b')]);
    g = close(g, 0, t('R4b'));

    const tidy = ['R11 Y11 B11 K11', 'Y7 Y8 Y9 Y10', 'R3 R4 R5', 'R3b B3 K3'].map(ts);
    expect(g.players[0]!.groups).toEqual(tidy);
    expect(g.results[0]!.closingHand).toEqual({ kind: 'melds', groups: tidy });
    // and that is what the other player is shown (online, the server sends this view)
    expect(playerView(g, 1).players[0]!.groups).toEqual(tidy);
    expect(g.results[0]!.scores).toEqual([-10, 26]);
  });

  it('seven pairs close as seven pairs on show', () => {
    const PAIRS = 'Y3 R7 R1 Y5 R7b Y3b R1b Y5b R9 R9b Y11 B4 Y11b R13';
    let g = createGameWithDeal(SETTINGS, ['a', 'b'], 0, makeDeal('R12', [PAIRS, LOSER], ['K2']));
    g = arrange(g, 0, [ts(PAIRS), ts('K2')]);
    g = close(g, 0, t('K2'));
    expect(g.results[0]!.closingHand).toEqual({ kind: 'sevenPairs' });
    expect(g.players[0]!.groups).toEqual(
      ['R1 R1b', 'R7 R7b', 'R9 R9b', 'Y3 Y3b', 'Y5 Y5b', 'Y11 Y11b', 'B4 R13'].map(ts),
    );
  });
});
