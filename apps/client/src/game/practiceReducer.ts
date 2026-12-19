import { RuleError, arrange, botTurn, close, discard, draw, handOf, timeoutMove } from '@gur/engine';
import type { Game, TileId } from '@gur/engine';
import { colsOf, initialLayout, layoutGroups, placeTile, reconcile, resizeLayout, sameGroups } from './rackLayout';
import type { Layout, Side } from './rackLayout';
import { closingTilesFor, pickClosingTile } from './tableModel';
import type { Place } from './tableModel';
import { strings, tileName } from '@/i18n';

export type { Place };

export const YOU = 0;

export type PracticeState = {
  game: Game;
  /** Your rack, slot by slot. The engine's arrangement for you always matches it. */
  layout: Layout;
  selected: TileId | null;
  message: string | null;
  /** The last thing that happened at the table, in words. */
  log: string | null;
};

export type PracticeAction =
  | { type: 'select'; tile: TileId }
  | { type: 'moveSelected'; slot: number }
  | { type: 'drop'; tile: TileId; slot: number; side?: Side }
  | { type: 'dropUp'; tile: TileId; onMiddle?: boolean }
  | { type: 'drawMiddle'; at?: Place }
  | { type: 'takeDiscard'; at?: Place }
  | { type: 'takeIndicator'; at?: Place }
  | { type: 'resize'; cols: number }
  | { type: 'discard'; tile?: TileId }
  | { type: 'close'; tile?: TileId }
  | { type: 'bot' }
  | { type: 'timeout' }
  | { type: 'newGame'; game: Game };

/** A new game's state: your rack as dealt, or laid out as `layout` says (the guided game). */
export function initialState(game: Game, cols?: number, layout?: Layout): PracticeState {
  return withRack(
    { game, layout: [], selected: null, message: null, log: null },
    layout ?? initialLayout(handOf(game.players[YOU]!), cols),
  );
}

/** Tiles you could discard right now to close, real jokers first. Empty unless it is your turn to discard. */
export function closingTiles(game: Game): TileId[] {
  const { round } = game;
  if (game.status !== 'playing' || round.current !== YOU || round.phase !== 'discard') return [];
  return closingTilesFor(game.players[YOU]!.groups, round.joker, game.settings.aceHigh);
}

/**
 * The tile Close uses when you haven't picked one: the tile you picked if it closes, otherwise
 * the tile you left on its own outside your melds, otherwise a real joker (a double), otherwise any.
 */
export function chooseClosingTile(state: PracticeState): TileId | null {
  const { joker } = state.game.round;
  return pickClosingTile(
    closingTiles(state.game),
    state.selected,
    layoutGroups(state.layout),
    joker,
    state.game.settings.aceHigh,
  );
}

/** Puts the rack in step with your hand, and the engine's arrangement in step with the rack. */
function withRack(state: PracticeState, layout: Layout = state.layout): PracticeState {
  const fitted = reconcile(layout, handOf(state.game.players[YOU]!));
  const groups = layoutGroups(fitted);
  let game = state.game;
  if (game.status === 'playing' && !sameGroups(groups, game.players[YOU]!.groups)) {
    game = arrange(game, YOU, groups);
  }
  return { ...state, game, layout: fitted };
}

/** Applies an engine action; a rule error becomes a message and nothing changes. */
function play(state: PracticeState, fn: (g: Game) => Game, log: string, at?: Place): PracticeState {
  try {
    const game = fn(state.game);
    // A tile drawn by dragging it onto the rack goes where it was dropped.
    const drawn = at && handOf(game.players[YOU]!).find((t) => !state.layout.includes(t));
    const layout =
      at && drawn !== undefined && at.slot < state.layout.length
        ? placeTile(state.layout, drawn, at.slot, at.side)
        : state.layout;
    return withRack({ ...state, game, selected: null, message: null, log }, layout);
  } catch (e) {
    if (e instanceof RuleError) return { ...state, message: e.message };
    throw e;
  }
}

/** Describes a bot's turn by comparing the table before and after it. */
function describeBotTurn(before: Game, after: Game): string {
  const seat = before.round.current;
  const name = before.players[seat]!.id;
  const t = strings();
  if (after.round.indicatorTakenBy === seat) return t.moves.closedWithIndicator(name);
  if (after.results.length > before.results.length) return t.moves.closed(name);
  // The middle didn't shrink, so the bot took the last discard instead.
  const took = before.round.lastDiscard !== null && after.round.middle.length === before.round.middle.length;
  const out = after.round.lastDiscard ? tileName(after.round.lastDiscard.tile, t) : t.moves.aTile;
  return t.moves.playedTurn(name, took, out);
}

export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  const { game } = state;
  const t = strings();
  switch (action.type) {
    case 'select':
      return { ...state, selected: state.selected === action.tile ? null : action.tile };
    case 'moveSelected':
      if (state.selected === null) return state;
      return { ...withRack(state, placeTile(state.layout, state.selected, action.slot)), selected: null };
    case 'drop':
      if (!state.layout.includes(action.tile)) return state;
      return { ...withRack(state, placeTile(state.layout, action.tile, action.slot, action.side)), selected: null };
    case 'resize':
      return withRack(state, resizeLayout(state.layout, action.cols));
    case 'dropUp':
      // Dragging a tile up off the rack plays it. Put on the middle, it closes (the engine says why
      // not, when the rack does not close with it); dropped anywhere else it is thrown away and the
      // round goes on, even when it could have closed: a player may play on for a double.
      if (game.status !== 'playing' || game.round.current !== YOU || game.round.phase !== 'discard') return state;
      if (action.onMiddle) return play(state, (g) => close(g, YOU, action.tile), t.moves.youClosed);
      return play(state, (g) => discard(g, YOU, action.tile), t.moves.youDiscarded(tileName(action.tile, t)));
    case 'drawMiddle':
      return play(state, (g) => draw(g, YOU, 'middle'), t.moves.youDrew, action.at);
    case 'takeDiscard':
      return play(state, (g) => draw(g, YOU, 'discard'), t.moves.youTookDiscard, action.at);
    case 'takeIndicator':
      // Only allowed when it completes your hand; the engine says so otherwise.
      return play(state, (g) => draw(g, YOU, 'indicator'), t.moves.youTookIndicator, action.at);
    case 'discard': {
      const tile = action.tile ?? state.selected;
      return tile === null ? state : play(state, (g) => discard(g, YOU, tile), t.moves.youDiscarded(tileName(tile, t)));
    }
    case 'close': {
      const tile = action.tile ?? chooseClosingTile(state);
      if (tile === null) return { ...state, message: t.moves.connectToClose };
      return play(state, (g) => close(g, YOU, tile), t.moves.youClosed);
    }
    case 'bot': {
      if (game.status !== 'playing' || game.round.current === YOU) return state;
      const next = botTurn(game);
      return withRack({ ...state, game: next, log: describeBotTurn(game, next) });
    }
    case 'timeout':
      if (game.status !== 'playing' || game.round.current !== YOU) return state;
      return withRack({
        ...state,
        game: timeoutMove(game),
        selected: null,
        log: t.moves.timeRanOut,
      });
    case 'newGame':
      return initialState(action.game, colsOf(state.layout));
  }
}
