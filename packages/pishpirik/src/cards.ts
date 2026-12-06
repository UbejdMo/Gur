/**
 * The cards: a standard 52-card deck, no jokers (rule 2.1).
 *
 * Card ids: suitIndex * 13 + (rank - 1), so 0-51.
 * Ranks are numbers: 1 is the ace, 2-10 are the numbers, 11 the jack, 12 the queen, 13 the king.
 */

export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export type Suit = (typeof SUITS)[number];
export type CardId = number;

export const ACE = 1;
export const JACK = 11;
export const QUEEN = 12;
export const KING = 13;

export const CARD_COUNT = 52;

export interface Card {
  id: CardId;
  suit: Suit;
  /** 1 (ace) to 13 (king) */
  rank: number;
}

export const CARDS: readonly Card[] = SUITS.flatMap((suit, si) =>
  Array.from({ length: 13 }, (_, i) => ({ id: si * 13 + i, suit, rank: i + 1 })),
);

export function getCard(id: CardId): Card {
  const c = Number.isInteger(id) ? CARDS[id] : undefined;
  if (!c) throw new RangeError(`Unknown card id ${id}`);
  return c;
}

export function cardId(suit: Suit, rank: number): CardId {
  if (!Number.isInteger(rank) || rank < 1 || rank > 13) throw new RangeError(`Rank must be 1-13, got ${rank}`);
  return SUITS.indexOf(suit) * 13 + (rank - 1);
}

export function rankOf(id: CardId): number {
  return getCard(id).rank;
}

export function isJack(id: CardId): boolean {
  return rankOf(id) === JACK;
}

const RANK_NAMES: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
const SUIT_SYMBOLS: Record<Suit, string> = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' };

/** A short English name such as "10♦" or "J♠", for tests, logs and refusals. The app has its own names. */
export function cardName(id: CardId): string {
  const c = getCard(id);
  return `${RANK_NAMES[c.rank] ?? String(c.rank)}${SUIT_SYMBOLS[c.suit]}`;
}
