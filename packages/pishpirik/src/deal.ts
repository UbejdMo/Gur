/**
 * Starting a round and dealing (rulebook sections 3 to 6).
 *
 * Seats are numbered counter-clockwise, as in Gur, so the next player is seat + 1 (rule 3.1).
 * A deck is an array of card ids: index 0 is the top card (dealt first), the last is the bottom.
 * Nothing here changes its input.
 */
import { CARD_COUNT, CARDS, cardName, isJack } from './cards';
import type { CardId } from './cards';
import { RuleError } from './errors';
import { shuffle } from './random';
import type { Rng } from './random';

/** Cards each player holds after a deal (rule 6.1). */
export const HAND_SIZE = 4;
/** Cards put face down on the table at the start of a round (rule 4.2). */
export const HIDDEN_COUNT = 3;

/** The cards of a round while it is played. */
export interface RoundCards {
  /** One hand per seat. */
  hands: CardId[][];
  /** The cards still to be dealt: index 0 is dealt next, the last is the bottom card. */
  stock: CardId[];
  /** The face-down cards under the pile, until the first capture takes them (rule 9.1). */
  hidden: CardId[];
  /** The face-up cards of the pile, from the bottom up: the last one is the top card. */
  pile: CardId[];
}

export function assertPlayerCount(playerCount: number): void {
  if (!Number.isInteger(playerCount) || playerCount < 2 || playerCount > 4) {
    throw new RuleError('A game needs 2 to 4 players');
  }
}

function assertSeat(seat: number, playerCount: number, what: string): void {
  if (!Number.isInteger(seat) || seat < 0 || seat >= playerCount)
    throw new RuleError(`There is no ${what} at seat ${seat}`);
}

/** The player after the dealer plays first and is dealt first (rules 4.3 and 7.1). */
export function firstPlayer(dealer: number, playerCount: number): number {
  return (dealer + 1) % playerCount;
}

/** The seats in the order cards are dealt: from the first player round to the dealer (rule 6.1). */
export function dealOrder(dealer: number, playerCount: number): number[] {
  return Array.from({ length: playerCount }, (_, i) => (dealer + 1 + i) % playerCount);
}

/** The next dealer, after a round has been scored (rule 3.3). */
export function nextDealer(dealer: number, playerCount: number): number {
  return (dealer + 1) % playerCount;
}

/** The dealer of the first round, chosen at random (rule 3.2). */
export function randomDealer(playerCount: number, rng: Rng): number {
  assertPlayerCount(playerCount);
  return Math.min(playerCount - 1, Math.floor(rng() * playerCount));
}

/** A shuffled 52-card deck (rules 2.1 and 4.1). */
export function shuffledDeck(rng: Rng): CardId[] {
  return shuffle(
    CARDS.map((c) => c.id),
    rng,
  );
}

/** How many deals a round has: 6 with 2 players, 4 with 3, 3 with 4 (rule 6.3). */
export function dealsPerRound(playerCount: number): number {
  assertPlayerCount(playerCount);
  return (CARD_COUNT - HIDDEN_COUNT - 1) / (HAND_SIZE * playerCount);
}

function assertFullDeck(deck: readonly CardId[]): void {
  if (deck.length !== CARD_COUNT || new Set(deck).size !== CARD_COUNT || deck.some((id) => !CARDS[id])) {
    throw new RuleError('A deck must hold each of the 52 cards exactly once');
  }
}

/** Every player gets cards from the top of the stock until they hold 4, in deal order (rule 6.1). */
function deal(cards: RoundCards, dealer: number): RoundCards {
  const playerCount = cards.hands.length;
  const hands = cards.hands.map((h) => [...h]);
  const stock = [...cards.stock];
  for (const seat of dealOrder(dealer, playerCount)) {
    const need = HAND_SIZE - hands[seat]!.length;
    hands[seat]!.push(...stock.splice(0, need));
  }
  return { ...cards, hands, stock };
}

/**
 * Starts a round from a deck in a given order (rules 4 and 5): 3 cards face down, 1 face up,
 * the face-up jacks handled, then the first deal.
 */
export function startRound(deck: readonly CardId[], playerCount: number, dealer: number): RoundCards {
  assertPlayerCount(playerCount);
  assertSeat(dealer, playerCount, 'dealer');
  assertFullDeck(deck);

  const stock = [...deck];
  const hidden = stock.splice(0, HIDDEN_COUNT);
  const hands: CardId[][] = Array.from({ length: playerCount }, () => []);
  let faceUpJacks = 0;
  let top: CardId | undefined;
  while (top === undefined) {
    const card = stock.shift()!;
    if (!isJack(card)) {
      top = card; // rule 5.1
    } else if (++faceUpJacks === 1) {
      stock.push(card); // rule 5.2: under the deck, so the dealer gets it in the last deal
    } else if (faceUpJacks === 2) {
      hands[firstPlayer(dealer, playerCount)]!.push(card); // rule 5.3
    } else {
      top = card; // rule 5.4: a third jack stays face up
    }
  }
  return deal({ hands, stock, hidden, pile: [top] }, dealer);
}

/** Starts a round from a freshly shuffled deck. */
export function randomRound(playerCount: number, dealer: number, rng: Rng): RoundCards {
  return startRound(shuffledDeck(rng), playerCount, dealer);
}

/** The next deal, once every hand is empty (rule 6.2). */
export function dealAgain(cards: RoundCards, dealer: number): RoundCards {
  assertSeat(dealer, cards.hands.length, 'dealer');
  if (cards.hands.some((h) => h.length > 0)) throw new RuleError('Cards are dealt again only when every hand is empty');
  if (cards.stock.length === 0) throw new RuleError('The deck is empty: the round is over');
  return deal(cards, dealer);
}

/** A readable summary of a round's cards, for test failures and logs. */
export function describeCards(cards: RoundCards): string {
  const names = (ids: readonly CardId[]) => ids.map(cardName).join(' ') || '-';
  return [
    ...cards.hands.map((h, seat) => `seat ${seat}: ${names(h)}`),
    `pile: ${names(cards.pile)} (hidden: ${cards.hidden.length})`,
    `stock: ${cards.stock.length}`,
  ].join('\n');
}
