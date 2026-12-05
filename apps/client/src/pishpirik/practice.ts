/**
 * A game against bots on this device, as a pure reducer: every action takes the state and
 * returns a new one. The hook in usePishpirikPractice runs the clock and the bots around it.
 */
import {
  RuleError,
  botTurn,
  createGame,
  nextRound,
  play,
  playerCountOf,
  showHiddenCards,
  timeoutMove,
} from '@gur/pishpirik';
import type { CardId, Game, Settings } from '@gur/pishpirik';

/** You always sit at seat 0; the bots take the other seats. */
export const YOU = 0;

export type PracticeState = {
  game: Game;
  /** The card you picked in your hand, before playing it. */
  selected: CardId | null;
  /** Why your last move was refused, if it was (in English, from the engine). */
  message: string | null;
  /** Counts every card played, so the table can tell one play from the next. */
  moves: number;
};

export type PracticeAction =
  | { type: 'tap'; card: CardId }
  | { type: 'play'; card: CardId }
  | { type: 'bot' }
  | { type: 'timeout' }
  | { type: 'showHidden' }
  | { type: 'nextRound'; rng: () => number }
  | { type: 'restart'; game: Game };

export function playerIds(settings: Settings): string[] {
  return Array.from({ length: playerCountOf(settings.mode) }, (_, seat) => (seat === YOU ? 'you' : `bot${seat}`));
}

export function newPracticeGame(settings: Settings, rng: () => number = Math.random): Game {
  return createGame(settings, playerIds(settings), rng);
}

export function initialState(game: Game): PracticeState {
  return { game, selected: null, message: null, moves: 0 };
}

function attempt(state: PracticeState, change: (game: Game) => Game, counts: boolean): PracticeState {
  try {
    return { ...state, game: change(state.game), selected: null, message: null, moves: state.moves + (counts ? 1 : 0) };
  } catch (e) {
    if (e instanceof RuleError) return { ...state, message: e.message };
    throw e;
  }
}

export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  const { game } = state;
  const yourTurn = game.status === 'playing' && game.round.current === YOU;
  switch (action.type) {
    case 'tap':
      // The first tap picks a card, a second tap on the same card plays it.
      if (yourTurn && state.selected === action.card) return attempt(state, (g) => play(g, YOU, action.card), true);
      return { ...state, selected: state.selected === action.card ? null : action.card, message: null };
    case 'play':
      return attempt(state, (g) => play(g, YOU, action.card), true);
    case 'bot':
      if (game.status !== 'playing' || game.round.current === YOU) return state;
      return { ...state, game: botTurn(game), moves: state.moves + 1 };
    case 'timeout':
      if (!yourTurn) return state;
      return { ...state, game: timeoutMove(game), selected: null, moves: state.moves + 1 };
    case 'showHidden':
      return attempt(state, (g) => showHiddenCards(g, YOU), false);
    case 'nextRound':
      if (game.status !== 'roundOver') return state;
      return { ...state, game: nextRound(game, action.rng), selected: null, message: null };
    case 'restart':
      return initialState(action.game);
  }
}
