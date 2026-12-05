/**
 * A whole game: rounds until a side reaches the target score (rulebook sections 3 and 13).
 *
 * Every action takes a game and returns a new one; the input is never changed.
 * Illegal actions throw RuleError.
 */
import type { CardId } from './cards';
import { randomDealer, shuffledDeck } from './deal';
import { RuleError } from './errors';
import type { Rng } from './random';
import { dealerAfter, newRound, playCard, showHidden } from './round';
import type { Round } from './round';
import { scoreRound } from './score';
import type { RoundScore } from './score';
import { checkSettings, playerCountOf, sideCountOf } from './settings';
import type { Settings } from './settings';

export interface Game {
  settings: Settings;
  /** One id per seat, in seat order (counter-clockwise). */
  players: string[];
  round: Round;
  /** 1 for the first round. */
  roundNumber: number;
  /** Each side's score so far (rule 13.2). */
  scores: number[];
  /** The scored rounds, oldest first. */
  results: RoundScore[];
  /** 'roundOver' while the results are shown, 'over' when the game has a winner. */
  status: 'playing' | 'roundOver' | 'over';
  /** The winning sides once the game is over: more than one when they share the win (rule 13.4). */
  winners: number[];
}

/** A game with a given first dealer and deck (for tests and replays). */
export function createGameWithDeck(
  settings: Settings,
  players: string[],
  dealer: number,
  deck: readonly CardId[],
): Game {
  checkSettings(settings);
  if (players.length !== playerCountOf(settings.mode)) {
    throw new RuleError(`This mode needs ${playerCountOf(settings.mode)} players`);
  }
  return {
    settings: { ...settings },
    players: [...players],
    round: newRound(settings, dealer, deck),
    roundNumber: 1,
    scores: Array(sideCountOf(settings.mode)).fill(0),
    results: [],
    status: 'playing',
    winners: [],
  };
}

/** A new game: a random first dealer (rule 3.2) and a shuffled deck. */
export function createGame(settings: Settings, players: string[], rng: Rng): Game {
  return createGameWithDeck(settings, players, randomDealer(players.length, rng), shuffledDeck(rng));
}

/** After a round: add its points, and end the game when a side has reached the target (rules 13.2 to 13.4). */
function afterRound(game: Game, round: Round): Game {
  const result = scoreRound(round);
  const scores = game.scores.map((s, side) => s + result.sides[side]!.total);
  const done = scores.some((s) => s >= game.settings.target);
  const best = Math.max(...scores);
  return {
    ...game,
    round,
    scores,
    results: [...game.results, result],
    status: done ? 'over' : 'roundOver',
    winners: done ? scores.flatMap((s, side) => (s === best ? [side] : [])) : [],
  };
}

function assertPlaying(game: Game): void {
  if (game.status !== 'playing') throw new RuleError('The round is over');
}

/** Plays a card for a seat (see playCard). When it ends the round, the round is scored. */
export function play(game: Game, seat: number, card: CardId): Game {
  assertPlaying(game);
  const round = playCard(game.round, seat, card);
  return round.status === 'over' ? afterRound(game, round) : { ...game, round };
}

/** The player who took the hidden cards shows them to everyone (rule 9.3). */
export function showHiddenCards(game: Game, seat: number): Game {
  return { ...game, round: showHidden(game.round, seat) };
}

/** The next round, with the next dealer (rule 3.3), from a given deck. */
export function nextRoundWithDeck(game: Game, deck: readonly CardId[]): Game {
  if (game.status !== 'roundOver') throw new RuleError('The round is not over, or the game has ended');
  return {
    ...game,
    round: newRound(game.settings, dealerAfter(game.round), deck),
    roundNumber: game.roundNumber + 1,
    status: 'playing',
  };
}

/** The next round from a shuffled deck. */
export function nextRound(game: Game, rng: Rng): Game {
  return nextRoundWithDeck(game, shuffledDeck(rng));
}

/** The latest round's score, once it has been scored. */
export function lastResult(game: Game): RoundScore | undefined {
  return game.results.at(-1);
}
