import { describe, expect, it } from 'vitest';
import {
  CARDS,
  DEFAULT_SETTINGS,
  JACK_PISHPIRIK_POINTS,
  MAJORITY_POINTS,
  PISHPIRIK_POINTS,
  RuleError,
  cardPoints,
  newRound,
  rrezimiApplies,
  scoreRound,
} from '../src';
import type { CardId, Mode, Round, Settings } from '../src';
import { c, cs, makeDeck } from './helpers';

const settings = (mode: Mode = '1v1', more: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  mode,
  ...more,
});

/** A finished round with the given captures and pishpiriks per side. */
function finished(
  mode: Mode,
  captured: CardId[][],
  pishpiriks: number[],
  jackPishpiriks: number[],
  more: Partial<Settings> = {},
): Round {
  const r = newRound(settings(mode, more), 0, makeDeck(''));
  return { ...r, captured, pishpiriks, jackPishpiriks, status: 'over', lastCapture: 0 };
}

const all = CARDS.map((x) => x.id);
const zeroCards = all.filter((id) => cardPoints(id) === 0);

describe('card points', () => {
  it('rule 12.1: A, K, Q, J and 10 are 1 each, 10♦ is 2, 2♣ is 1, the rest 0; 22 in all', () => {
    expect(cs('AS KH QD JC 10S 10H 10C').map(cardPoints)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(cardPoints(c('10D'))).toBe(2);
    expect(cardPoints(c('2C'))).toBe(1);
    expect(cs('2D 2H 2S 3C 5D 9H').map(cardPoints)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(all.reduce((s, id) => s + cardPoints(id), 0)).toBe(22);
    expect(all.filter((id) => cardPoints(id) > 0)).toHaveLength(21);
  });
});

describe('scoring a round', () => {
  it('refuses to score a round that is still being played', () => {
    expect(() => scoreRound(newRound(settings(), 0, makeDeck('')))).toThrow('The round is not over yet');
    expect(() => scoreRound(newRound(settings(), 0, makeDeck('')))).toThrow(RuleError);
  });

  it('rule 12.2: the side with the most cards gets 3 (27 or more of 52 with two sides)', () => {
    const s = scoreRound(finished('1v1', [all.slice(0, 27), all.slice(27)], [0, 0], [0, 0]));
    expect(s.sides.map((x) => x.cards)).toEqual([27, 25]);
    expect(s.sides.map((x) => x.majority)).toEqual([MAJORITY_POINTS, 0]);
  });

  it('rule 12.2: at 26 to 26 nobody gets the majority', () => {
    const s = scoreRound(finished('1v1', [all.slice(0, 26), all.slice(26)], [0, 0], [0, 0]));
    expect(s.sides.map((x) => x.majority)).toEqual([0, 0]);
  });

  it('rule 12.2: with more sides, the single most cards wins it, and a tie for the most gives it to nobody', () => {
    const three = scoreRound(
      finished('three', [all.slice(0, 20), all.slice(20, 36), all.slice(36)], [0, 0, 0], [0, 0, 0]),
    );
    expect(three.sides.map((x) => x.majority)).toEqual([3, 0, 0]);
    const tied = scoreRound(
      finished(
        'four',
        [all.slice(0, 15), all.slice(15, 30), all.slice(30, 41), all.slice(41)],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ),
    );
    expect(tied.sides.map((x) => x.majority)).toEqual([0, 0, 0, 0]);
  });

  it('rule 12.3: a pishpirik is 10 and a jack pishpirik 15', () => {
    expect([PISHPIRIK_POINTS, JACK_PISHPIRIK_POINTS]).toEqual([10, 15]);
    const s = scoreRound(
      finished('1v1', [zeroCards.slice(0, 16), zeroCards.slice(16)], [2, 0], [1, 0], { rrezimi: false }),
    );
    expect(s.sides[0]!.pishpirikPoints).toBe(35);
    expect(s.sides[0]!.total).toBe(35 + MAJORITY_POINTS); // 16 cards against 15: the majority too
  });

  it('rule 12.4: card points, majority and pishpiriks add up; without pishpiriks a round gives out 25', () => {
    const s = scoreRound(finished('1v1', [all.slice(0, 30), all.slice(30)], [0, 0], [0, 0]));
    expect(s.sides.reduce((n, x) => n + x.total, 0)).toBe(25);
    for (const side of s.sides) expect(side.total).toBe(side.cardPoints + side.majority + side.pishpirikPoints);
  });

  it('rule 12.4: the rulebook example: 26 to 24 (rrëzimi off)', () => {
    const theirs = [...cs('AC AD AH AS KC KD KH KS QC'), ...zeroCards.slice(0, 14)];
    const yours = all.filter((id) => !theirs.includes(id));
    const s = scoreRound(finished('1v1', [yours, theirs], [1, 0], [0, 1], { rrezimi: false }));
    expect(s.sides.map((x) => [x.cards, x.cardPoints])).toEqual([
      [29, 13],
      [23, 9],
    ]);
    expect(s.sides.map((x) => x.total)).toEqual([26, 24]);
  });

  it('rule 12.5: with rrëzimi, pishpiriks cancel one for one (the rulebook example: 35 and 0)', () => {
    const s = scoreRound(finished('1v1', [zeroCards.slice(0, 16), zeroCards.slice(16)], [3, 1], [1, 0]));
    expect(s.sides.map((x) => [x.pishpiriks, x.jackPishpiriks])).toEqual([
      [2, 1],
      [0, 0],
    ]);
    expect(s.sides.map((x) => [x.cancelledPishpiriks, x.cancelledJackPishpiriks])).toEqual([
      [1, 0],
      [1, 0],
    ]);
    expect(s.sides.map((x) => x.pishpirikPoints)).toEqual([35, 0]);
  });

  it('rule 12.5: a jack pishpirik only cancels a jack pishpirik', () => {
    const s = scoreRound(finished('1v1', [zeroCards.slice(0, 16), zeroCards.slice(16)], [0, 1], [1, 0]));
    expect(s.sides.map((x) => x.pishpirikPoints)).toEqual([15, 10]);
    const jacks = scoreRound(finished('1v1', [zeroCards.slice(0, 16), zeroCards.slice(16)], [0, 0], [2, 1]));
    expect(jacks.sides.map((x) => x.jackPishpiriks)).toEqual([1, 0]);
  });

  it('rule 12.5: rrëzimi works between teams too', () => {
    const s = scoreRound(finished('teams', [zeroCards.slice(0, 16), zeroCards.slice(16)], [1, 2], [0, 0]));
    expect(s.sides.map((x) => x.pishpiriks)).toEqual([0, 1]);
  });

  it('rule 12.5: rrëzimi is off by choice, and never applies with 3 or 4 players each for themselves', () => {
    expect(rrezimiApplies(settings('1v1'))).toBe(true);
    expect(rrezimiApplies(settings('teams'))).toBe(true);
    expect(rrezimiApplies(settings('1v1', { rrezimi: false }))).toBe(false);
    expect(rrezimiApplies(settings('three'))).toBe(false);
    expect(rrezimiApplies(settings('four'))).toBe(false);
    const off = scoreRound(
      finished('1v1', [zeroCards.slice(0, 16), zeroCards.slice(16)], [3, 1], [0, 0], { rrezimi: false }),
    );
    expect(off.sides.map((x) => x.pishpiriks)).toEqual([3, 1]);
    const three = scoreRound(
      finished('three', [zeroCards.slice(0, 10), zeroCards.slice(10, 20), zeroCards.slice(20)], [2, 1, 1], [0, 0, 0]),
    );
    expect(three.sides.map((x) => x.pishpiriks)).toEqual([2, 1, 1]);
  });

  it('rule 11.2.1: a round without a capture scores nothing', () => {
    const r = { ...finished('1v1', [[], []], [0, 0], [0, 0]), voided: true, lastCapture: null };
    const s = scoreRound(r);
    expect(s.voided).toBe(true);
    expect(s.sides.map((x) => x.total)).toEqual([0, 0]);
  });
});
