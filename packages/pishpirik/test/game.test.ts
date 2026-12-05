import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MODES,
  RuleError,
  TARGETS,
  createGame,
  createGameWithDeck,
  lastResult,
  nextRound,
  nextRoundWithDeck,
  play,
  playerCountOf,
  seededRng,
  showHiddenCards,
} from '../src';
import type { Game, Mode, Settings } from '../src';
import { c, cs, makeDeck } from './helpers';

const settings = (mode: Mode = '1v1', more: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  mode,
  ...more,
});
const names = (mode: Mode) => ['ana', 'besa', 'dren', 'era'].slice(0, playerCountOf(mode));

/** A 1v1 game at the last two cards of a round: seat 0 holds 7S, seat 1 holds 5D, and 9H 7H lie on the pile. */
function lastTwoCards(scores: number[], more: Partial<Settings> = {}): Game {
  const g = createGameWithDeck(settings('1v1', more), names('1v1'), 1, makeDeck(''));
  return {
    ...g,
    scores,
    round: {
      ...g.round,
      cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: cs('9H 7H') },
      captured: [[], []],
      lastCapture: 1,
    },
  };
}

/** Plays a whole round with random legal cards. */
function playRound(game: Game, rng: () => number): Game {
  let g = game;
  while (g.status === 'playing') {
    const seat = g.round.current;
    const hand = g.round.cards.hands[seat]!;
    g = play(g, seat, hand[Math.floor(rng() * hand.length)]!);
  }
  return g;
}

describe('starting a game', () => {
  it('rule 3.2: a new game has a random first dealer and a shuffled deck; the same seed gives the same game', () => {
    const dealers = new Set<number>();
    for (let seed = 0; seed < 40; seed++)
      dealers.add(createGame(settings('four'), names('four'), seededRng(seed)).round.dealer);
    expect(dealers.size).toBe(4);
    expect(createGame(settings(), names('1v1'), seededRng(9))).toEqual(
      createGame(settings(), names('1v1'), seededRng(9)),
    );
  });

  it('needs exactly the players of its mode, and checks its settings', () => {
    expect(() => createGame(settings('three'), names('1v1'), seededRng(1))).toThrow('This mode needs 3 players');
    expect(() => createGame({ ...settings(), target: 99 as 101 }, names('1v1'), seededRng(1))).toThrow(RuleError);
    const g = createGame(settings('teams'), names('teams'), seededRng(1));
    expect(g.scores).toEqual([0, 0]);
    expect(g.roundNumber).toBe(1);
    expect(g.status).toBe('playing');
  });
});

describe('rounds and the end of the game', () => {
  it('rule 13.2: points add up after each round, and the game waits for the next round', () => {
    const g = play(play(lastTwoCards([40, 30]), 0, c('7S')), 1, c('5D'));
    expect(g.status).toBe('roundOver');
    expect(lastResult(g)!.sides.map((s) => s.total)).toEqual([3, 0]); // 4 cards to 0: the majority, no card points
    expect(g.scores).toEqual([43, 30]);
    expect(g.winners).toEqual([]);
    expect(() => play(g, 0, c('7S'))).toThrow('The round is over');
  });

  it('rule 3.3: the next round is dealt by the next player', () => {
    const g = play(play(lastTwoCards([0, 0]), 0, c('7S')), 1, c('5D'));
    expect(g.round.dealer).toBe(1);
    const next = nextRoundWithDeck(g, makeDeck(''));
    expect(next.round.dealer).toBe(0);
    expect(next.round.current).toBe(1);
    expect(next.roundNumber).toBe(2);
    expect(next.status).toBe('playing');
    expect(next.scores).toEqual([3, 0]);
    expect(() => nextRound(next, seededRng(1))).toThrow('The round is not over, or the game has ended');
  });

  it('rule 13.3: when a side reaches the target, the side with the most points wins', () => {
    const g = play(play(lastTwoCards([119, 100]), 0, c('7S')), 1, c('5D'));
    expect(g.scores).toEqual([122, 100]);
    expect(g.status).toBe('over');
    expect(g.winners).toEqual([0]);
    expect(() => nextRound(g, seededRng(1))).toThrow(RuleError);
  });

  it('rule 13.3: the target can be 101, 121 or 151', () => {
    expect(play(play(lastTwoCards([98, 0], { target: 101 }), 0, c('7S')), 1, c('5D')).status).toBe('over');
    expect(play(play(lastTwoCards([98, 0], { target: 121 }), 0, c('7S')), 1, c('5D')).status).toBe('roundOver');
    expect(play(play(lastTwoCards([148, 0], { target: 151 }), 0, c('7S')), 1, c('5D')).status).toBe('over');
  });

  it('rule 13.3: if both pass the target in the same round, the higher score wins', () => {
    const g = play(play(lastTwoCards([125, 121]), 0, c('7S')), 1, c('5D'));
    expect(g.winners).toEqual([0]);
  });

  it('rule 13.4: a tie for the most points at or above the target is a shared win', () => {
    const g = play(play(lastTwoCards([122, 125]), 0, c('7S')), 1, c('5D'));
    expect(g.scores).toEqual([125, 125]);
    expect(g.status).toBe('over');
    expect(g.winners).toEqual([0, 1]);
  });

  it('rule 11.2.1: a round without a capture gives no points, and the next player deals a new round', () => {
    const base = lastTwoCards([10, 20]);
    const g: Game = {
      ...base,
      round: {
        ...base.round,
        cards: { ...base.round.cards, hands: [[c('7S')], []], pile: cs('9H') },
        lastCapture: null,
      },
    };
    const after = play(g, 0, c('7S'));
    expect(after.round.voided).toBe(true);
    expect(after.scores).toEqual([10, 20]);
    expect(after.status).toBe('roundOver');
    expect(nextRound(after, seededRng(1)).round.dealer).toBe(0);
  });

  it('showing the hidden cards works through the game', () => {
    const g = createGameWithDeck(settings(), names('1v1'), 1, makeDeck('2C 3C 4C 7H 7S'));
    const taken = play(g, 0, c('7S'));
    expect(showHiddenCards(taken, 0).round.hiddenTaken?.shown).toBe(true);
    expect(() => showHiddenCards(taken, 1)).toThrow(RuleError);
  });

  it('whole games end in every mode and with every target, and the scores always add up', () => {
    for (let seed = 0; seed < 120; seed++) {
      const mode = MODES[seed % MODES.length]!;
      const target = TARGETS[seed % TARGETS.length]!;
      const rng = seededRng(seed);
      let g = createGame(settings(mode, { target, rrezimi: seed % 2 === 0 }), names(mode), rng);
      for (let rounds = 0; rounds < 60 && g.status !== 'over'; rounds++) {
        g = playRound(g, rng);
        if (g.status === 'roundOver') g = nextRound(g, rng);
      }
      expect(g.status).toBe('over');
      expect(g.winners.length).toBeGreaterThan(0);
      expect(Math.max(...g.scores)).toBeGreaterThanOrEqual(target);
      for (const w of g.winners) expect(g.scores[w]).toBe(Math.max(...g.scores));
      const sums = g.scores.map((_, side) => g.results.reduce((n, r) => n + r.sides[side]!.total, 0));
      expect(sums).toEqual(g.scores);
      expect(g.results).toHaveLength(g.roundNumber);
    }
  });
});
