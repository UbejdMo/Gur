/**
 * What one player may know (rulebook section 16). The server only ever sends a player their own view,
 * and the app draws the table from it.
 *
 * Never in a view: another player's hand, the order of the deck, or hidden cards the viewer may not see.
 */
import type { CardId } from './cards';
import type { Game } from './game';
import type { PishpirikCard, PishpirikKind } from './round';
import { standingPishpiriks } from './score';
import type { RoundScore } from './score';
import { sideOf } from './settings';
import type { Settings } from './settings';

export interface SeatView {
  id: string;
  side: number;
  /** How many cards they hold (rule 16.3). */
  cardCount: number;
}

export interface SideView {
  /** Their total score in the game (rule 16.3). */
  score: number;
  /** Cards captured this round, and pishpiriks standing (not knocked down by rrëzimi), live (rule 16.5). */
  captured: number;
  pishpiriks: number;
  jackPishpiriks: number;
  /** The card of each pishpirik under the side's captured cards for everyone to see (rule 10.6), `knocked` once rrëzimi took it. */
  pishpirikCards: PishpirikCard[];
}

export interface PlayView {
  seat: number;
  card: CardId;
  /** The cards taken that the viewer may see: the hidden ones only if the viewer may see them. */
  taken: CardId[];
  /** How many cards were taken in all, the hidden ones included. */
  takenCount: number;
  tookHidden: boolean;
  pishpirik: PishpirikKind | null;
  /** The pishpirik knocked down one of the other side's on the spot (rule 12.5). */
  knockedDown?: boolean;
}

export interface PlayerView {
  settings: Settings;
  /** The viewer's seat and side. */
  seat: number;
  side: number;
  players: SeatView[];
  sides: SideView[];
  roundNumber: number;
  dealer: number;
  current: number;
  /** The viewer's own hand (rule 16.1). */
  hand: CardId[];
  /** The whole face-up pile, bottom first, the top card last (rule 16.2). */
  pile: CardId[];
  /** How many face-down cards are still under the pile. */
  hiddenCount: number;
  /** How many cards are left in the deck (rule 16.4). */
  stockCount: number;
  /** The hidden cards once taken: the cards themselves only for the taker's side, or for everyone once shown (rules 9.2, 9.3). */
  hidden: { seat: number; side: number; cards: CardId[] | null; shown: boolean } | null;
  /** Whether the viewer may press "Show opponents" now. */
  canShowHidden: boolean;
  lastPlay: PlayView | null;
  /** The cards left on the pile when the round ended, and the side that took them (rule 11.2). */
  leftovers?: { side: number; cards: CardId[] } | null;
  status: Game['status'];
  /** Round results, with card points, only once a round is over (rule 16.6). */
  results: RoundScore[];
  winners: number[];
}

export function playerView(game: Game, seat: number): PlayerView {
  const { round, settings } = game;
  const side = sideOf(settings.mode, seat);
  const taken = round.hiddenTaken;
  const seesHidden = taken !== null && (taken.side === side || taken.shown);
  const last = round.lastPlay;
  const standing = standingPishpiriks(round);
  return {
    settings,
    seat,
    side,
    players: game.players.map((id, s) => ({
      id,
      side: sideOf(settings.mode, s),
      cardCount: round.cards.hands[s]!.length,
    })),
    sides: game.scores.map((score, s) => ({
      score,
      captured: round.captured[s]!.length,
      pishpiriks: standing.pishpiriks[s]!,
      jackPishpiriks: standing.jackPishpiriks[s]!,
      pishpirikCards: round.pishpirikCards[s]!.map((p) => ({ ...p })),
    })),
    roundNumber: game.roundNumber,
    dealer: round.dealer,
    current: round.current,
    hand: [...round.cards.hands[seat]!],
    pile: [...round.cards.pile],
    hiddenCount: round.cards.hidden.length,
    stockCount: round.cards.stock.length,
    hidden: taken && {
      seat: taken.seat,
      side: taken.side,
      cards: seesHidden ? [...taken.cards] : null,
      shown: taken.shown,
    },
    canShowHidden: taken !== null && taken.seat === seat && !taken.shown,
    lastPlay: last && {
      seat: last.seat,
      card: last.card,
      taken: last.tookHidden && !seesHidden ? last.taken.slice(taken!.cards.length) : [...last.taken],
      takenCount: last.taken.length,
      tookHidden: last.tookHidden,
      pishpirik: last.pishpirik,
      knockedDown: last.knockedDown ?? false,
    },
    leftovers: round.leftovers && { side: round.leftovers.side, cards: [...round.leftovers.cards] },
    status: game.status,
    results: game.results,
    winners: game.winners,
  };
}
