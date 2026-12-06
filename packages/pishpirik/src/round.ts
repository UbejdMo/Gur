/**
 * Playing a round: turns, capturing, the hidden cards, pishpiriks and the end of the round
 * (rulebook sections 7 to 11). Scoring the round comes from score.ts.
 *
 * Every action takes a round and returns a new one; the input is never changed.
 * Illegal actions throw RuleError.
 */
import { cardName, isJack, rankOf } from './cards';
import type { CardId } from './cards';
import { dealAgain, firstPlayer, nextDealer, shuffledDeck, startRound } from './deal';
import type { RoundCards } from './deal';
import { RuleError } from './errors';
import type { Rng } from './random';
import { checkSettings, playerCountOf, sideCountOf, sideOf } from './settings';
import type { Settings } from './settings';

export type PishpirikKind = 'normal' | 'jack';

/** What the latest card did, for the app to show. */
export interface Play {
  seat: number;
  card: CardId;
  /** The cards taken, including the playing card and any hidden cards; empty when nothing was captured. */
  taken: CardId[];
  /** Whether the hidden cards were among them (the first capture, rule 9.1). */
  tookHidden: boolean;
  pishpirik: PishpirikKind | null;
}

/** A pishpirik's card: the lone card that was taken, and what kind of pishpirik it was. */
export interface PishpirikCard {
  card: CardId;
  kind: PishpirikKind;
}

export interface Round {
  settings: Settings;
  dealer: number;
  cards: RoundCards;
  /** Whose turn it is; meaningless once the round is over. */
  current: number;
  /** The cards each side has captured (rule 8.5). */
  captured: CardId[][];
  /** Pishpiriks and jack pishpiriks made by each side (section 10), before rrëzimi. */
  pishpiriks: number[];
  jackPishpiriks: number[];
  /** The card each pishpirik was made on, by side, in order: laid face up under the side's captured cards (rule 10.6). */
  pishpirikCards: PishpirikCard[][];
  /** The side that made the latest capture, or null before the first one. */
  lastCapture: number | null;
  /** The hidden cards, once a side has taken them with the first capture (rule 9.1). */
  hiddenTaken: { seat: number; side: number; cards: CardId[]; shown: boolean } | null;
  lastPlay: Play | null;
  /** 'over' once every card is played (rule 11.1). */
  status: 'playing' | 'over';
  /** True when the round ended without a single capture and does not count (rule 11.2.1). */
  voided: boolean;
}

function emptyPerSide<T>(settings: Settings, make: () => T): T[] {
  return Array.from({ length: sideCountOf(settings.mode) }, make);
}

/** A round started from a deck in a given order (for tests and replays). */
export function newRound(settings: Settings, dealer: number, deck: readonly CardId[]): Round {
  checkSettings(settings);
  const playerCount = playerCountOf(settings.mode);
  const cards = startRound(deck, playerCount, dealer);
  return {
    settings,
    dealer,
    cards,
    current: firstPlayer(dealer, playerCount),
    captured: emptyPerSide(settings, () => []),
    pishpiriks: emptyPerSide(settings, () => 0),
    jackPishpiriks: emptyPerSide(settings, () => 0),
    pishpirikCards: emptyPerSide(settings, () => []),
    lastCapture: null,
    hiddenTaken: null,
    lastPlay: null,
    status: 'playing',
    voided: false,
  };
}

/** A round from a freshly shuffled deck. */
export function randomNewRound(settings: Settings, dealer: number, rng: Rng): Round {
  return newRound(settings, dealer, shuffledDeck(rng));
}

export function playerCount(round: Round): number {
  return round.cards.hands.length;
}

/** The dealer of the next round (rule 3.3). */
export function dealerAfter(round: Round): number {
  return nextDealer(round.dealer, playerCount(round));
}

function assertTurn(round: Round, seat: number): void {
  if (round.status !== 'playing') throw new RuleError('The round is over');
  if (round.current !== seat) throw new RuleError('It is not your turn');
}

/** Would this card capture the pile now? Matching the top card or a jack, never on an empty table (rules 8.1 to 8.4). */
export function captures(round: Round, card: CardId): boolean {
  const top = round.cards.pile.at(-1);
  if (top === undefined) return false;
  return isJack(card) || rankOf(card) === rankOf(top);
}

/** Would this card be the last one played in the round? */
function isLastCard(round: Round): boolean {
  return round.cards.stock.length === 0 && round.cards.hands.reduce((n, h) => n + h.length, 0) === 1;
}

/** What kind of pishpirik this card would make now, if any (section 10). */
export function pishpirikFor(round: Round, card: CardId): PishpirikKind | null {
  const { pile, hidden } = round.cards;
  if (pile.length !== 1 || hidden.length > 0) return null; // rules 10.1 and 10.4
  if (rankOf(card) !== rankOf(pile[0]!)) return null; // rule 10.3: a jack on another lone card is not one
  if (isLastCard(round) && !round.settings.lastCardPishpirik) return null; // rule 10.5
  return isJack(card) ? 'jack' : 'normal';
}

/** Plays one card from the hand onto the pile (rule 7.2), capturing if it can (section 8). */
export function playCard(round: Round, seat: number, card: CardId): Round {
  assertTurn(round, seat);
  const hand = round.cards.hands[seat]!;
  if (!hand.includes(card)) throw new RuleError(`You do not have ${cardName(card)}`);

  const side = sideOf(round.settings.mode, seat);
  const hands = round.cards.hands.map((h, s) => (s === seat ? h.filter((c) => c !== card) : h));
  let { pile, hidden } = round.cards;
  let captured = round.captured;
  let pishpiriks = round.pishpiriks;
  let jackPishpiriks = round.jackPishpiriks;
  let pishpirikCards = round.pishpirikCards;
  let lastCapture = round.lastCapture;
  let hiddenTaken = round.hiddenTaken;
  let play: Play;

  if (captures(round, card)) {
    const kind = pishpirikFor(round, card);
    const taken = [...hidden, ...pile, card];
    captured = captured.map((cs, s) => (s === side ? [...cs, ...taken] : cs));
    if (hidden.length > 0) hiddenTaken = { seat, side, cards: hidden, shown: false };
    if (kind === 'normal') pishpiriks = pishpiriks.map((n, s) => (s === side ? n + 1 : n));
    if (kind === 'jack') jackPishpiriks = jackPishpiriks.map((n, s) => (s === side ? n + 1 : n));
    if (kind) pishpirikCards = pishpirikCards.map((ps, s) => (s === side ? [...ps, { card: pile[0]!, kind }] : ps));
    play = { seat, card, taken, tookHidden: hidden.length > 0, pishpirik: kind };
    pile = [];
    hidden = [];
    lastCapture = side;
  } else {
    pile = [...pile, card];
    play = { seat, card, taken: [], tookHidden: false, pishpirik: null };
  }

  const next: Round = {
    ...round,
    cards: { ...round.cards, hands, pile, hidden },
    current: (seat + 1) % playerCount(round),
    captured,
    pishpiriks,
    jackPishpiriks,
    pishpirikCards,
    lastCapture,
    hiddenTaken,
    lastPlay: play,
  };
  if (hands.some((h) => h.length > 0)) return next;
  if (next.cards.stock.length > 0) return { ...next, cards: dealAgain(next.cards, round.dealer) }; // rule 6.2
  return endRound(next);
}

/** Rule 11: leftovers go to the side that captured last; a round with no capture does not count. */
function endRound(round: Round): Round {
  const { pile, hidden } = round.cards;
  if (round.lastCapture === null) return { ...round, status: 'over', voided: true }; // rule 11.2.1
  const side = round.lastCapture;
  return {
    ...round,
    cards: { ...round.cards, pile: [], hidden: [] },
    captured: round.captured.map((cs, s) => (s === side ? [...cs, ...hidden, ...pile] : cs)),
    status: 'over',
  };
}

/** The player who took the hidden cards shows them to everyone (rule 9.3). */
export function showHidden(round: Round, seat: number): Round {
  const taken = round.hiddenTaken;
  if (!taken || taken.seat !== seat) {
    throw new RuleError('Only the player who took the hidden cards can show them');
  }
  if (taken.shown) return round;
  return { ...round, hiddenTaken: { ...taken, shown: true } };
}
