import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MODES,
  RuleError,
  captures,
  dealerAfter,
  newRound,
  pishpirikFor,
  playCard,
  playerCountOf,
  randomNewRound,
  scoreRound,
  seededRng,
  showHidden,
  standingPishpiriks,
} from '../src';
import type { CardId, Mode, Round, RoundCards, Settings } from '../src';
import { c, cs, makeDeck } from './helpers';

const settings = (mode: Mode = '1v1', more: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  mode,
  ...more,
});

/**
 * A round whose deck starts with the hidden cards, the face-up card and then the first hands in deal order
 * (the first player's 4 cards first, the dealer's last). The dealer is the last seat, so seat 0 plays first.
 */
function round(mode: Mode, top: string, hands: string[], more: Partial<Settings> = {}): Round {
  const dealer = playerCountOf(mode) - 1;
  return newRound(settings(mode, more), dealer, makeDeck(`${top} ${hands.join(' ')}`));
}

/** The same round with some of its cards replaced: a position in the middle of a round, for one rule. */
function at(r: Round, cards: Partial<RoundCards>, more: Partial<Round> = {}): Round {
  return { ...r, cards: { ...r.cards, ...cards }, ...more };
}

/** Plays cards in turn, each given as [seat, card code]. */
function play(r: Round, ...moves: [number, string][]): Round {
  return moves.reduce((acc, [seat, code]) => playCard(acc, seat, c(code)), r);
}

const base = () => round('1v1', '2C 3C 4C 7H', ['7S 9S QD 5H', '9D KD 5C 6C']);

describe('a turn', () => {
  it('rule 7.1: the first player (after the dealer) plays first, then play goes around', () => {
    const r = base();
    expect(r.dealer).toBe(1);
    expect(r.current).toBe(0);
    expect(play(r, [0, '9S']).current).toBe(1);
    expect(play(r, [0, '9S'], [1, '5C']).current).toBe(0);
    const four = round('four', '2C 3C 4C 7H', ['AS 2S 3S 4S', '5S 6S 8S 9S', '10S QS KS AD', '2D 3D 4D 5D']);
    expect(four.current).toBe(0);
    expect(play(four, [0, '2S'], [1, '5S'], [2, '10S']).current).toBe(3);
  });

  it('rule 7.2: a player plays exactly one card from their hand onto the pile', () => {
    const r = play(base(), [0, '9S']);
    expect(r.cards.hands[0]).toEqual(cs('7S QD 5H'));
    expect(r.cards.pile).toEqual(cs('7H 9S'));
    expect(r.lastPlay).toEqual({ seat: 0, card: c('9S'), taken: [], tookHidden: false, pishpirik: null });
  });

  it('rule 7.3: a player never has to capture, even when they can', () => {
    const r = base();
    expect(captures(r, c('7S'))).toBe(true);
    const after = play(r, [0, '9S']);
    expect(after.cards.pile).toEqual(cs('7H 9S'));
    expect(after.captured).toEqual([[], []]);
  });

  it('refuses a card out of turn, a card not in the hand, and play after the round', () => {
    const r = base();
    expect(() => playCard(r, 1, c('9D'))).toThrow('It is not your turn');
    expect(() => playCard(r, 0, c('9D'))).toThrow('You do not have 9♦');
    expect(() => playCard(r, 0, c('9D'))).toThrow(RuleError);
    expect(() => playCard({ ...r, status: 'over' }, 0, c('9S'))).toThrow('The round is over');
  });

  it('playing a card does not change the round it was given', () => {
    const r = base();
    const copy = structuredClone(r);
    play(r, [0, '7S']);
    expect(r).toEqual(copy);
  });
});

describe('capturing', () => {
  it('rule 8.1: a card of the same rank as the top card captures the whole pile', () => {
    const r = play(base(), [0, '9S'], [1, '9D']);
    expect(r.cards.pile).toEqual([]);
    expect(r.cards.hidden).toEqual([]);
    expect(r.captured[1]).toEqual(cs('2C 3C 4C 7H 9S 9D'));
    expect(r.lastCapture).toBe(1);
    expect(r.lastPlay?.taken).toEqual(cs('2C 3C 4C 7H 9S 9D'));
  });

  it('rule 8.2: a jack captures the whole pile, whatever the top card is', () => {
    const r = round('1v1', '2C 3C 4C 7H', ['9S QD 5H 6H', 'JD KD 5C 6C']);
    const after = play(r, [0, '9S'], [1, 'JD']);
    expect(after.captured[1]).toEqual(cs('2C 3C 4C 7H 9S JD'));
    expect(after.cards.pile).toEqual([]);
  });

  it('rule 8.3: otherwise the card stays and becomes the new top card', () => {
    const r = play(base(), [0, '9S'], [1, '5C']);
    expect(r.cards.pile).toEqual(cs('7H 9S 5C'));
    expect(r.captured).toEqual([[], []]);
  });

  it('rule 8.4: a jack on an empty table captures nothing and stays as the only card', () => {
    const r = at(
      round('1v1', '2C 3C 4C 7H', ['JS QD 5H 6H', 'JD KD 5C 6C']),
      { pile: [], hidden: [] },
      { lastCapture: 1 },
    );
    expect(captures(r, c('JS'))).toBe(false);
    const after = play(r, [0, 'JS']);
    expect(after.cards.pile).toEqual([c('JS')]);
    expect(after.captured).toEqual([[], []]);
    expect(after.lastCapture).toBe(1);
  });

  it('rule 8.5: captured cards go to the capturing side; in teams, partners share them', () => {
    const r = round('teams', '2C 3C 4C 7H', ['AS 2S 3S 4S', '5S 6S 8S 9S', '7S QS KS AD', '2D 3D 4D 5D']);
    const mid = at(r, { pile: cs('9H 7H'), hidden: [] }, { current: 2 });
    const after = play(mid, [2, '7S'], [3, '2D'], [0, '2S'], [1, '5S'], [2, 'QS'], [3, '3D'], [0, '3S']);
    expect(after.captured[0]).toEqual(cs('9H 7H 7S 2D 2S 5S QS 3D 3S'));
    expect(after.captured[1]).toEqual([]);
    const other = play(at(r, { pile: cs('6H'), hidden: [] }, { current: 1 }), [1, '6S']);
    expect(other.captured).toEqual([[], cs('6H 6S')]);
  });

  it('rule 8.6: only the top card counts: a card further down can never be matched', () => {
    const r = play(base(), [0, '9S'], [1, '5C']); // pile 7H 9S 5C
    expect(captures(r, c('7S'))).toBe(false);
    const after = play(r, [0, '7S']);
    expect(after.cards.pile).toEqual(cs('7H 9S 5C 7S'));
    expect(after.captured).toEqual([[], []]);
  });
});

describe('the hidden cards', () => {
  it('rule 9.1: the first capture also takes the 3 face-down cards', () => {
    const r = play(base(), [0, '7S']);
    expect(r.captured[0]).toEqual(cs('2C 3C 4C 7H 7S'));
    expect(r.cards.hidden).toEqual([]);
    expect(r.lastPlay?.tookHidden).toBe(true);
    expect(r.hiddenTaken).toEqual({ seat: 0, side: 0, cards: cs('2C 3C 4C'), shown: false });
    const next = play(r, [1, '9D'], [0, '9S']);
    expect(next.lastPlay?.tookHidden).toBe(false);
    expect(next.hiddenTaken).toEqual(r.hiddenTaken);
  });

  it('rule 9.3: the player who captured them can show them to everyone, nobody else can', () => {
    const r = play(base(), [0, '7S']);
    expect(() => showHidden(base(), 0)).toThrow('Only the player who took the hidden cards can show them');
    expect(() => showHidden(r, 1)).toThrow(RuleError);
    const shown = showHidden(r, 0);
    expect(shown.hiddenTaken?.shown).toBe(true);
    expect(showHidden(shown, 0)).toBe(shown);
    expect(r.hiddenTaken?.shown).toBe(false);
    const teams = round('teams', '2C 3C 4C 7H', ['7S 2S 3S 4S', '5S 6S 8S 9S', 'QS KS AD 10S', '2D 3D 4D 5D']);
    const taken = play(teams, [0, '7S']);
    expect(() => showHidden(taken, 2)).toThrow(RuleError);
  });
});

describe('pishpirik', () => {
  /** The pile is empty after an earlier capture; seat 0 plays first. */
  const cleared = (hands: string[], more: Partial<Settings> = {}) =>
    at(round('1v1', '2C 3C 4C 7H', hands, more), { pile: [], hidden: [] }, { lastCapture: 1 });

  it('rule 10.1: taking a pile of exactly one card with the same rank is a pishpirik, worth 10', () => {
    const r = play(cleared(['7S QD 5H 6H', '7D KD 5C 6C']), [0, '7S'], [1, '7D']);
    expect(r.pishpiriks).toEqual([0, 1]);
    expect(r.jackPishpiriks).toEqual([0, 0]);
    expect(r.lastPlay?.pishpirik).toBe('normal');
    expect(r.captured[1]).toEqual(cs('7S 7D'));
  });

  it('rule 10.1: a pile of two cards is not a pishpirik', () => {
    const r = play(cleared(['7S QD 5H 6H', '9D 7D 5C 6C']), [0, '7S'], [1, '9D'], [0, 'QD'], [1, '5C'], [0, '5H']);
    expect(r.captured[0]).toEqual(cs('7S 9D QD 5C 5H'));
    expect(r.pishpiriks).toEqual([0, 0]);
  });

  it('rule 10.2: a jack taking a lone jack is a jack pishpirik, worth 15', () => {
    const r = play(cleared(['JS QD 5H 6H', 'JD KD 5C 6C']), [0, 'JS'], [1, 'JD']);
    expect(r.jackPishpiriks).toEqual([0, 1]);
    expect(r.pishpiriks).toEqual([0, 0]);
    expect(r.lastPlay?.pishpirik).toBe('jack');
  });

  it('rule 10.3: a jack taking a lone card that is not a jack is an ordinary capture', () => {
    const r = play(cleared(['9S QD 5H 6H', 'JD KD 5C 6C']), [0, '9S'], [1, 'JD']);
    expect(r.captured[1]).toEqual(cs('9S JD'));
    expect(r.pishpiriks).toEqual([0, 0]);
    expect(r.jackPishpiriks).toEqual([0, 0]);
    expect(r.lastPlay?.pishpirik).toBeNull();
  });

  it('rule 10.6: the card a pishpirik was made on is kept face up for the side that made it, in order', () => {
    const r = play(cleared(['7S JS 5H 6H', '7D JD 5C 6C']), [0, '7S'], [1, '7D'], [0, 'JS'], [1, 'JD']);
    expect(r.pishpirikCards).toEqual([
      [],
      [
        { card: c('7S'), kind: 'normal' },
        { card: c('JS'), kind: 'jack' },
      ],
    ]);
  });

  it('rule 10.6: an ordinary capture adds no pishpirik card', () => {
    const r = play(cleared(['9S QD 5H 6H', 'JD KD 5C 6C']), [0, '9S'], [1, 'JD']);
    expect(r.pishpirikCards).toEqual([[], []]);
  });

  it('rule 10.4: the first capture is never a pishpirik, because the hidden cards are under the top card', () => {
    const r = play(base(), [0, '7S']);
    expect(r.pishpiriks).toEqual([0, 0]);
    expect(r.lastPlay?.pishpirik).toBeNull();
    expect(pishpirikFor(base(), c('7S'))).toBeNull();
  });

  it('rule 10.4: a jack taking a third face-up jack at the start is not a jack pishpirik either', () => {
    const r = round('1v1', '2C 3C 4C JS JH JD', ['QD 5H 6H', 'JC KD 5C 6C']); // JH goes to seat 0 (rule 5.3)
    expect(r.cards.pile).toEqual([c('JD')]);
    const after = play(r, [0, 'QD'], [1, 'JC']);
    expect(after.jackPishpiriks).toEqual([0, 0]);
    const direct = playCard(r, 0, c('JH'));
    expect(direct.captured[0]).toEqual(cs('2C 3C 4C JD JH'));
    expect(direct.jackPishpiriks).toEqual([0, 0]);
  });

  /** The last two cards of a round: seat 0 plays 7S onto an empty table, seat 1 takes it with the very last card. */
  const lastTwo = (more: Partial<Settings>) =>
    at(
      round('1v1', '2C 3C 4C 7H', ['7S QD 5H 6H', '7D KD 5C 6C'], more),
      {
        pile: [],
        hidden: [],
        stock: [],
        hands: [[c('7S')], [c('7D')]],
      },
      { lastCapture: 0 },
    );

  it('rule 10.5: with the option on (the default), the last card of the round can make a pishpirik', () => {
    expect(DEFAULT_SETTINGS.lastCardPishpirik).toBe(true);
    const r = play(lastTwo({}), [0, '7S'], [1, '7D']);
    expect(r.status).toBe('over');
    expect(r.pishpiriks).toEqual([0, 1]);
  });

  it('rule 10.5: with the option off, the last card of the round only makes an ordinary capture', () => {
    const r = play(lastTwo({ lastCardPishpirik: false }), [0, '7S'], [1, '7D']);
    expect(r.pishpiriks).toEqual([0, 0]);
    expect(r.captured[1]).toEqual(cs('7S 7D'));
  });

  it('rule 10.5: the option only touches the very last card', () => {
    const r = play(cleared(['7S QD 5H 6H', '7D KD 5C 6C'], { lastCardPishpirik: false }), [0, '7S'], [1, '7D']);
    expect(r.pishpiriks).toEqual([0, 1]);
  });
});

describe('rrëzimi on the spot', () => {
  /** The pile is empty after an earlier capture; seat 0 plays first. */
  const cleared = (hands: string[], more: Partial<Settings> = {}) =>
    at(round('1v1', '2C 3C 4C 7H', hands, more), { pile: [], hidden: [] }, { lastCapture: 1 });
  /** Seat 1 makes a pishpirik on 7S, seat 0 takes QH KD with KS, seat 1 throws its third card alone, seat 0 plays its fourth. */
  const both = (last: string, third: string, more: Partial<Settings> = {}) =>
    play(
      cleared([`7S QH KS ${last}`, `7D KD ${third} 6C`], more),
      [0, '7S'],
      [1, '7D'],
      [0, 'QH'],
      [1, 'KD'],
      [0, 'KS'],
      [1, third],
      [0, last],
    );

  it('rule 12.5: a pishpirik knocks down one of the other side has, right when it is made, and falls with it', () => {
    const r = both('5H', '5C');
    expect(r.lastPlay).toMatchObject({ seat: 0, pishpirik: 'normal', knockedDown: true });
    expect(r.pishpirikCards).toEqual([
      [{ card: c('5C'), kind: 'normal', knocked: true }],
      [{ card: c('7S'), kind: 'normal', knocked: true }],
    ]);
    // both were made, neither stands
    expect(r.pishpiriks).toEqual([1, 1]);
    expect(standingPishpiriks(r).pishpiriks).toEqual([0, 0]);
  });

  it('rule 12.5: the first pishpirik stands until the other side makes one', () => {
    const r = play(cleared(['7S QH KS 5H', '7D KD 5C 6C']), [0, '7S'], [1, '7D']);
    expect(r.lastPlay?.knockedDown).toBe(false);
    expect(r.pishpirikCards[1]).toEqual([{ card: c('7S'), kind: 'normal' }]);
    expect(standingPishpiriks(r).pishpiriks).toEqual([0, 1]);
  });

  it('rule 12.5: a jack pishpirik does not knock down a normal one', () => {
    const r = both('JH', 'JC');
    expect(r.lastPlay).toMatchObject({ pishpirik: 'jack', knockedDown: false });
    expect(r.pishpirikCards).toEqual([[{ card: c('JC'), kind: 'jack' }], [{ card: c('7S'), kind: 'normal' }]]);
    expect(standingPishpiriks(r)).toEqual({ pishpiriks: [0, 1], jackPishpiriks: [1, 0] });
  });

  it('rule 12.5: with rrëzimi off nothing is knocked down', () => {
    const r = both('5H', '5C', { rrezimi: false });
    expect(r.lastPlay?.knockedDown).toBe(false);
    expect(r.pishpirikCards.flat().some((p) => p.knocked)).toBe(false);
    expect(standingPishpiriks(r).pishpiriks).toEqual([1, 1]);
  });

  it('rule 12.5: what stands at the end is what the score counts, in every mode', () => {
    for (const mode of MODES) {
      for (let seed = 1; seed <= 25; seed++) {
        const rng = seededRng(seed);
        let r = randomNewRound(settings(mode), seed % playerCountOf(mode), rng);
        while (r.status === 'playing') {
          const hand = r.cards.hands[r.current]!;
          r = playCard(r, r.current, hand[Math.floor(rng() * hand.length)]!);
        }
        const scored = scoreRound(r);
        r.pishpirikCards.forEach((cards, side) => {
          const up = (kind: string) => cards.filter((p) => p.kind === kind && !p.knocked).length;
          expect(up('normal')).toBe(scored.sides[side]!.pishpiriks);
          expect(up('jack')).toBe(scored.sides[side]!.jackPishpiriks);
        });
      }
    }
  });
});

describe('the end of a round', () => {
  it('rule 6.2: when every hand is empty the next deal comes by itself, and play goes on from the first player', () => {
    let r = base();
    const order: [number, string][] = [
      [0, '9S'],
      [1, '5C'],
      [0, 'QD'],
      [1, '6C'],
      [0, '5H'],
      [1, 'KD'],
      [0, '7S'],
      [1, '9D'],
    ];
    r = play(r, ...order);
    expect(r.cards.hands.map((h) => h.length)).toEqual([4, 4]);
    expect(r.cards.stock).toHaveLength(52 - 4 - 16);
    expect(r.current).toBe(0);
    expect(r.status).toBe('playing');
  });

  it('rule 11.1 and 11.2: the round ends when every card is played; cards left on the pile go to the last side that captured', () => {
    const r = at(
      base(),
      { pile: cs('9H 7H'), hidden: [], stock: [], hands: [[c('7S')], [c('5D')]] },
      { lastCapture: 1 },
    );
    const mid = play(r, [0, '7S']);
    expect(mid.status).toBe('playing');
    expect(mid.lastCapture).toBe(0);
    const end = play(mid, [1, '5D']);
    expect(end.status).toBe('over');
    expect(end.voided).toBe(false);
    expect(end.cards.pile).toEqual([]);
    expect(end.captured[0]).toEqual(cs('9H 7H 7S 5D'));
    expect(end.leftovers).toEqual({ side: 0, cards: cs('5D') });
    expect(() => playCard(end, 0, c('5D'))).toThrow('The round is over');
    // when the last card captures, nothing is left over
    expect(
      play(
        at(base(), { pile: cs('9H'), hidden: [], stock: [], hands: [[], [c('9D')]] }, { current: 1, lastCapture: 0 }),
        [1, '9D'],
      ).leftovers,
    ).toBeNull();
    expect(dealerAfter(end)).toBe(0);
  });

  it('rule 11.2.1: a round without any capture does not count (only reachable from a made-up position)', () => {
    const r = at(
      base(),
      { pile: cs('9H'), hidden: cs('2C 3C 4C'), stock: [], hands: [[c('7S')], []] },
      { lastCapture: null },
    );
    const end = play(r, [0, '7S']);
    expect(end.status).toBe('over');
    expect(end.voided).toBe(true);
    expect(end.captured).toEqual([[], []]);
  });

  it('rule 11.2.1: in real rounds there is always a capture; every card ends with a side', () => {
    const modes: Mode[] = ['1v1', 'three', 'four', 'teams'];
    for (let seed = 0; seed < 800; seed++) {
      const mode = modes[seed % 4]!;
      const rng = seededRng(seed);
      let r = randomNewRound(settings(mode), seed % playerCountOf(mode), rng);
      let plays = 0;
      while (r.status === 'playing') {
        const hand = r.cards.hands[r.current]!;
        r = playCard(r, r.current, hand[Math.floor(rng() * hand.length)]!);
        plays++;
      }
      expect(plays).toBe(48);
      expect(r.voided).toBe(false);
      const all: CardId[] = r.captured.flat();
      expect(all).toHaveLength(52);
      expect(new Set(all).size).toBe(52);
    }
  });
});

it('refuses bad settings', () => {
  const deck = makeDeck('');
  expect(() => newRound({ ...DEFAULT_SETTINGS, mode: 'five' as Mode }, 0, deck)).toThrow('Unknown game mode');
  expect(() => newRound({ ...DEFAULT_SETTINGS, target: 100 as 101 }, 0, deck)).toThrow(RuleError);
  expect(() => newRound({ ...DEFAULT_SETTINGS, rrezimi: 'yes' as unknown as boolean }, 0, deck)).toThrow(
    'Options must be on or off',
  );
});
