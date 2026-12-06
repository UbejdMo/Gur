import { describe, expect, it } from 'vitest';
import {
  CARDS,
  CARD_COUNT,
  HAND_SIZE,
  RuleError,
  cardId,
  cardName,
  dealAgain,
  dealOrder,
  dealsPerRound,
  describeCards,
  firstPlayer,
  getCard,
  isJack,
  nextDealer,
  randomDealer,
  randomRound,
  seededRng,
  shuffle,
  shuffledDeck,
  startRound,
} from '../src';
import type { CardId, RoundCards } from '../src';
import { c, cs, makeDeck } from './helpers';

/** Plays out a round's deals without playing any rules: hands are emptied and dealt again until the stock is empty. */
function allDeals(start: RoundCards, dealer: number): { hands: CardId[][][]; last: RoundCards } {
  const hands = [start.hands];
  let cards = start;
  while (cards.stock.length > 0) {
    cards = dealAgain({ ...cards, hands: cards.hands.map(() => []) }, dealer);
    hands.push(cards.hands);
  }
  return { hands, last: cards };
}

const seats4 = { A: 0, B: 1, C: 2, D: 3 };

describe('the cards', () => {
  it('rule 2.1: a standard 52-card deck, four suits of A, 2-10, J, Q, K, no jokers', () => {
    expect(CARD_COUNT).toBe(52);
    expect(new Set(CARDS.map((x) => x.id)).size).toBe(52);
    for (const suit of ['clubs', 'diamonds', 'hearts', 'spades'] as const) {
      expect(
        CARDS.filter((x) => x.suit === suit)
          .map((x) => x.rank)
          .sort((a, b) => a - b),
      ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    }
  });

  it('card ids, names and jacks', () => {
    expect(getCard(cardId('diamonds', 10))).toEqual({ id: cardId('diamonds', 10), suit: 'diamonds', rank: 10 });
    expect(cardName(c('10D'))).toBe('10♦');
    expect(cardName(c('JS'))).toBe('J♠');
    expect(cardName(c('AH'))).toBe('A♥');
    expect(cardName(c('2C'))).toBe('2♣');
    expect(cardName(c('KC'))).toBe('K♣');
    expect(isJack(c('JH'))).toBe(true);
    expect(isJack(c('QH'))).toBe(false);
    expect(() => getCard(52)).toThrow(RangeError);
    expect(() => getCard(1.5)).toThrow(RangeError);
    expect(() => cardId('clubs', 0)).toThrow(RangeError);
    expect(() => cardId('clubs', 14)).toThrow(RangeError);
  });
});

describe('seats and the dealer', () => {
  it('rule 3.1: play and the deal go counter-clockwise, seat + 1, starting after the dealer', () => {
    expect(firstPlayer(seats4.A, 4)).toBe(seats4.B);
    expect(firstPlayer(seats4.D, 4)).toBe(seats4.A);
    expect(dealOrder(seats4.A, 4)).toEqual([seats4.B, seats4.C, seats4.D, seats4.A]);
    expect(dealOrder(2, 3)).toEqual([0, 1, 2]);
    expect(dealOrder(1, 2)).toEqual([0, 1]);
  });

  it('rule 3.2: the first dealer is chosen at random, and every seat can be chosen', () => {
    for (const players of [2, 3, 4]) {
      const seen = new Set<number>();
      for (let seed = 0; seed < 50; seed++) {
        const d = randomDealer(players, seededRng(seed));
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThan(players);
        seen.add(d);
      }
      expect(seen.size).toBe(players);
    }
    expect(randomDealer(4, () => 0.9999999999)).toBe(3);
    expect(randomDealer(3, seededRng(7))).toBe(randomDealer(3, seededRng(7)));
  });

  it('rule 3.3: after a round, the next player deals', () => {
    expect(nextDealer(0, 4)).toBe(1);
    expect(nextDealer(3, 4)).toBe(0);
    expect(nextDealer(1, 2)).toBe(0);
  });
});

describe('starting a round', () => {
  it('rule 4.1: the deck is shuffled, the same seed gives the same deck', () => {
    const deck = shuffledDeck(seededRng(1));
    expect([...deck].sort((a, b) => a - b)).toEqual(CARDS.map((x) => x.id));
    expect(shuffledDeck(seededRng(1))).toEqual(deck);
    expect(shuffledDeck(seededRng(2))).not.toEqual(deck);
    const input = [1, 2, 3, 4, 5];
    shuffle(input, seededRng(3));
    expect(input).toEqual([1, 2, 3, 4, 5]);
  });

  it('rule 4.2: 3 cards face down, then 1 face up on top', () => {
    const cards = startRound(makeDeck('2C 3C 4C 7H'), 4, seats4.A);
    expect(cards.hidden).toEqual(cs('2C 3C 4C'));
    expect(cards.pile).toEqual([c('7H')]);
  });

  it('rule 4.3: then every player gets 4 cards, from the first player to the dealer', () => {
    const cards = startRound(makeDeck('2C 3C 4C 7H  AS 2S 3S 4S  5S 6S 7S 8S  9S 10S QS KS  AD 2D 3D 4D'), 4, seats4.A);
    expect(cards.hands[seats4.B]).toEqual(cs('AS 2S 3S 4S'));
    expect(cards.hands[seats4.C]).toEqual(cs('5S 6S 7S 8S'));
    expect(cards.hands[seats4.D]).toEqual(cs('9S 10S QS KS'));
    expect(cards.hands[seats4.A]).toEqual(cs('AD 2D 3D 4D'));
    expect(cards.stock).toHaveLength(52 - 4 - 16);
  });

  it('rule 4.3: the dealer is dealt last in every player count', () => {
    const cards = startRound(makeDeck('2C 3C 4C 7H  AS 2S 3S 4S  5S 6S 7S 8S  9S 10S QS KS'), 3, 1);
    expect(cards.hands[2]).toEqual(cs('AS 2S 3S 4S'));
    expect(cards.hands[0]).toEqual(cs('5S 6S 7S 8S'));
    expect(cards.hands[1]).toEqual(cs('9S 10S QS KS'));
  });

  it('a face-down jack is not a face-up jack: it stays hidden', () => {
    const cards = startRound(makeDeck('JS JH JD 7H'), 2, 0);
    expect(cards.hidden).toEqual(cs('JS JH JD'));
    expect(cards.pile).toEqual([c('7H')]);
  });

  it('starting a round does not change the deck it was given', () => {
    const deck = makeDeck('2C 3C 4C JS 7H');
    const copy = [...deck];
    startRound(deck, 4, 0);
    expect(deck).toEqual(copy);
  });

  it('refuses a wrong player count, dealer or deck', () => {
    const deck = makeDeck('');
    expect(() => startRound(deck, 1, 0)).toThrow(RuleError);
    expect(() => startRound(deck, 5, 0)).toThrow('A game needs 2 to 4 players');
    expect(() => startRound(deck, 4, 4)).toThrow('There is no dealer at seat 4');
    expect(() => startRound(deck, 4, -1)).toThrow(RuleError);
    expect(() => startRound(deck.slice(1), 4, 0)).toThrow('A deck must hold each of the 52 cards exactly once');
    expect(() => startRound([deck[0]!, ...deck.slice(1, 51), deck[0]!], 4, 0)).toThrow(RuleError);
    expect(() => startRound([...deck.slice(0, 51), 99], 4, 0)).toThrow(RuleError);
    expect(() => dealsPerRound(1)).toThrow(RuleError);
  });

  it('randomRound deals a whole shuffled deck', () => {
    const cards = randomRound(3, 0, seededRng(5));
    const all = [...cards.hidden, ...cards.pile, ...cards.hands.flat(), ...cards.stock];
    expect(new Set(all).size).toBe(52);
    expect(randomRound(3, 0, seededRng(5))).toEqual(cards);
  });
});

describe('a jack turned face up at the start', () => {
  it('rule 5.1: a face-up card that is not a jack starts the pile', () => {
    const cards = startRound(makeDeck('2C 3C 4C QH'), 2, 0);
    expect(cards.pile).toEqual([c('QH')]);
    expect(cards.hands.every((h) => h.length === HAND_SIZE)).toBe(true);
  });

  it('rule 5.2: a face-up jack goes under the deck, the next card is turned, and the dealer gets the jack in the last deal', () => {
    for (const players of [2, 3, 4]) {
      const dealer = players - 1;
      const start = startRound(makeDeck('2C 3C 4C JS 7H'), players, dealer);
      expect(start.pile).toEqual([c('7H')]);
      expect(start.stock.at(-1)).toBe(c('JS'));
      expect(start.hands.flat()).not.toContain(c('JS'));
      const { hands } = allDeals(start, dealer);
      expect(hands).toHaveLength(dealsPerRound(players));
      expect(hands.at(-1)![dealer]).toContain(c('JS'));
    }
  });

  it('rule 5.3: a second face-up jack goes into the first player hand, who is then dealt only 3', () => {
    const cards = startRound(makeDeck('2C 3C 4C JS JH 7H  AS 2S 3S  5S 6S 7S 8S'), 4, seats4.A);
    expect(cards.pile).toEqual([c('7H')]);
    expect(cards.hands[seats4.B]).toEqual(cs('JH AS 2S 3S'));
    expect(cards.hands[seats4.C]).toEqual(cs('5S 6S 7S 8S'));
    expect(cards.hands.every((h) => h.length === HAND_SIZE)).toBe(true);
    expect(cards.stock.at(-1)).toBe(c('JS'));
  });

  it('rule 5.3: in 1v1 the second jack goes to the player who is not dealing', () => {
    const cards = startRound(makeDeck('2C 3C 4C JS JH 7H'), 2, 1);
    expect(cards.hands[0]).toContain(c('JH'));
    expect(cards.hands[1]).not.toContain(c('JH'));
  });

  it('rule 5.4: a third face-up jack in a row stays face up as the top card', () => {
    const cards = startRound(makeDeck('2C 3C 4C JS JH JD 7H'), 4, seats4.A);
    expect(cards.pile).toEqual([c('JD')]);
    expect(cards.hidden).toEqual(cs('2C 3C 4C'));
    expect(cards.hands[seats4.B]![0]).toBe(c('JH'));
    expect(cards.hands[seats4.B]![1]).toBe(c('7H'));
    expect(cards.stock.at(-1)).toBe(c('JS'));
  });

  it('the rulebook example: J♠ under the deck, J♥ to B, 7♣ face up, B dealt 3, A gets J♠ last', () => {
    const start = startRound(makeDeck('2D 3D 4D JS JH 7C'), 4, seats4.A);
    expect(start.pile).toEqual([c('7C')]);
    expect(start.hands[seats4.B]).toContain(c('JH'));
    expect(start.hands.map((h) => h.length)).toEqual([4, 4, 4, 4]);
    const { hands } = allDeals(start, seats4.A);
    expect(hands.at(-1)![seats4.A]).toContain(c('JS'));
  });
});

describe('dealing', () => {
  it('rule 6.1: each deal gives every player 4 cards, from the first player to the dealer', () => {
    const start = startRound(makeDeck('2C 3C 4C 7H'), 4, seats4.C);
    const emptied = { ...start, hands: start.hands.map(() => []) };
    const next = dealAgain(emptied, seats4.C);
    expect(next.hands[seats4.D]).toEqual(start.stock.slice(0, 4));
    expect(next.hands[seats4.A]).toEqual(start.stock.slice(4, 8));
    expect(next.hands[seats4.B]).toEqual(start.stock.slice(8, 12));
    expect(next.hands[seats4.C]).toEqual(start.stock.slice(12, 16));
    expect(next.stock).toEqual(start.stock.slice(16));
    expect(emptied.hands.every((h) => h.length === 0)).toBe(true);
  });

  it('rule 6.2: the next deal only comes when every hand is empty, until the deck runs out', () => {
    const start = startRound(makeDeck('2C 3C 4C 7H'), 2, 0);
    expect(() => dealAgain(start, 0)).toThrow('Cards are dealt again only when every hand is empty');
    const oneLeft = { ...start, hands: [[], [start.hands[1]![0]!]] };
    expect(() => dealAgain(oneLeft, 0)).toThrow(RuleError);
    const { last } = allDeals(start, 0);
    expect(last.stock).toEqual([]);
    expect(() => dealAgain({ ...last, hands: [[], []] }, 0)).toThrow('The deck is empty: the round is over');
    expect(() => dealAgain(start, 2)).toThrow(RuleError);
  });

  it('rule 6.3: 6 deals with 2 players, 4 with 3, 3 with 4, and every card is used once, whatever the face-up jacks', () => {
    expect([2, 3, 4].map(dealsPerRound)).toEqual([6, 4, 3]);
    const tops = ['2C 3C 4C 7H', '2C 3C 4C JS 7H', '2C 3C 4C JS JH 7H', '2C 3C 4C JS JH JD 7H'];
    for (const players of [2, 3, 4]) {
      for (const top of tops) {
        for (let dealer = 0; dealer < players; dealer++) {
          const start = startRound(makeDeck(top), players, dealer);
          const { hands } = allDeals(start, dealer);
          expect(hands).toHaveLength(dealsPerRound(players));
          for (const deal of hands) expect(deal.map((h) => h.length)).toEqual(Array(players).fill(HAND_SIZE));
          const all = [...start.hidden, ...start.pile, ...hands.flat(2)];
          expect(all).toHaveLength(52);
          expect(new Set(all).size).toBe(52);
        }
      }
    }
  });

  it('rule 6.3: the same holds for random decks', () => {
    for (let seed = 0; seed < 200; seed++) {
      const players = 2 + (seed % 3);
      const dealer = seed % players;
      const start = randomRound(players, dealer, seededRng(seed));
      const { hands } = allDeals(start, dealer);
      expect(hands).toHaveLength(dealsPerRound(players));
      expect(new Set([...start.hidden, ...start.pile, ...hands.flat(2)]).size).toBe(52);
    }
  });
});

it('describeCards gives a readable summary', () => {
  const text = describeCards(startRound(makeDeck('2C 3C 4C 7H  AS 2S 3S 4S'), 2, 1));
  expect(text).toContain('seat 0: A♠ 2♠ 3♠ 4♠');
  expect(text).toContain('pile: 7♥ (hidden: 3)');
  expect(text).toContain('stock: 40');
  expect(describeCards({ hands: [[]], stock: [], hidden: [], pile: [] })).toContain('seat 0: -');
});
