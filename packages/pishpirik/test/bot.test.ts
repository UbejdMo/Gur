import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MODES,
  RuleError,
  TURN_SECONDS,
  botCard,
  botTurn,
  createGame,
  createGameWithDeck,
  nextRound,
  play,
  playerCountOf,
  seededRng,
  timeoutMove,
} from '../src';
import type { CardId, Game, Mode } from '../src';
import { c, cs, makeDeck } from './helpers';

const names = (mode: Mode) => ['ana', 'besa', 'dren', 'era'].slice(0, playerCountOf(mode));

/** A 1v1 game in the middle of a round: seat 0 to play with the given hand and pile; seat 1 holds 4 low cards. */
function position(hand: string, pile: string, more: { hidden?: CardId[]; captured?: CardId[][] } = {}): Game {
  const g = createGameWithDeck(DEFAULT_SETTINGS, names('1v1'), 1, makeDeck(''));
  return {
    ...g,
    round: {
      ...g.round,
      cards: {
        ...g.round.cards,
        hands: [cs(hand), cs('3D 4D 5D 6D')],
        pile: pile ? cs(pile) : [],
        hidden: more.hidden ?? [],
      },
      captured: more.captured ?? [[], []],
      lastCapture: 1,
      current: 0,
    },
  };
}

describe('the bot', () => {
  it('takes a pishpirik when it can', () => {
    expect(botCard(position('9C 7S 4C 3H', '7H'))).toBe(c('7S'));
  });

  it('takes a jack pishpirik when it can', () => {
    expect(botCard(position('9C JS 7S 3H', 'JH'))).toBe(c('JS'));
  });

  it('takes a valuable pile', () => {
    expect(botCard(position('9C 6S 4C KC', 'AH 10D KH'))).toBe(c('KC'));
  });

  it('matches with a plain card rather than spend a jack', () => {
    expect(botCard(position('JS 8C 4C 3H', 'QH 8D'))).toBe(c('8C'));
  });

  it('does not spend a jack on a poor pile when it can play something harmless', () => {
    expect(botCard(position('JS 9C 4C 6H', '3H 5S'))).not.toBe(c('JS'));
  });

  it('spends a jack on a rich pile', () => {
    expect(botCard(position('JS 9C 4C 6H', 'AH 10D KH QS AS'))).toBe(c('JS'));
  });

  it('on an empty table, prefers a card whose rank is all gone, so nobody can pishpirik it', () => {
    const captured = [cs('5C 5H 5S'), []];
    expect(botCard(position('KS 5D 9C 8H', '', { captured }))).toBe(c('5D'));
  });

  it('does not throw a jack on an empty table when it has another card', () => {
    expect(botCard(position('JS 9C', ''))).toBe(c('9C'));
  });

  it('keeps valuable cards rather than giving them away', () => {
    expect(botCard(position('AS 10D 4C 2C', '9H 7D'))).toBe(c('4C'));
  });

  it('only counts hidden cards it may know about', () => {
    const hidden = cs('5C 5H 5S');
    const notMine = position('9C 8H 5D KS', '', { captured: [[], hidden] });
    notMine.round.hiddenTaken = { seat: 1, side: 1, cards: hidden, shown: false };
    expect(botCard(notMine)).not.toBe(c('5D'));
    const shown = {
      ...notMine,
      round: { ...notMine.round, hiddenTaken: { seat: 1, side: 1, cards: hidden, shown: true } },
    };
    expect(botCard(shown)).toBe(c('5D'));
  });

  it('botTurn plays its card for the seat whose turn it is', () => {
    const g = position('9C 7S 4C 3H', '7H');
    const after = botTurn(g);
    expect(after.round.lastPlay?.card).toBe(c('7S'));
    expect(after.round.current).toBe(1);
  });

  it('refuses to play when the round is over', () => {
    const g = { ...position('9C', '7H'), status: 'roundOver' as const };
    expect(() => botCard(g)).toThrow(RuleError);
  });

  it('plays whole games to the end in every mode', () => {
    for (let seed = 0; seed < 40; seed++) {
      const mode = MODES[seed % 4]!;
      const rng = seededRng(seed);
      let g = createGame({ ...DEFAULT_SETTINGS, mode }, names(mode), rng);
      for (let i = 0; i < 2000 && g.status !== 'over'; i++)
        g = g.status === 'roundOver' ? nextRound(g, rng) : botTurn(g);
      expect(g.status).toBe('over');
    }
  });

  it('beats a player who plays random cards', () => {
    let botWins = 0;
    const games = 60;
    for (let seed = 0; seed < games; seed++) {
      const rng = seededRng(seed);
      let g = createGame(DEFAULT_SETTINGS, names('1v1'), rng);
      while (g.status !== 'over') {
        if (g.status === 'roundOver') g = nextRound(g, rng);
        else if (g.round.current === 0) g = botTurn(g);
        else {
          const hand = g.round.cards.hands[1]!;
          g = play(g, 1, hand[Math.floor(rng() * hand.length)]!);
        }
      }
      if (g.winners.includes(0)) botWins++;
    }
    expect(botWins / games).toBeGreaterThan(0.8);
  });
});

describe('when time runs out', () => {
  it('rule 15.1: a turn lasts 15 seconds (Gur gives 20)', () => {
    expect(TURN_SECONDS).toBe(15);
  });

  it('rule 15.2: the bot plays the turn: the best move it can find, never a random card', () => {
    const g = position('9C 7S 4C 3H', '7H');
    expect(timeoutMove(g).round.lastPlay?.card).toBe(c('7S'));
    expect(timeoutMove(g)).toEqual(botTurn(g));
  });
});
