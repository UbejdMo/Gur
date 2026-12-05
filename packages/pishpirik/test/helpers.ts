import { CARDS, cardId } from '../src';
import type { CardId, Suit } from '../src';

const SUIT: Record<string, Suit> = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };
const RANK: Record<string, number> = { A: 1, J: 11, Q: 12, K: 13 };

/** c('10D') = 10 of diamonds, c('JS') = jack of spades, c('AC') = ace of clubs. */
export function c(code: string): CardId {
  const suit = SUIT[code.slice(-1)];
  const body = code.slice(0, -1);
  if (!suit || !body) throw new Error(`Bad card code ${code}`);
  return cardId(suit, RANK[body] ?? Number(body));
}

export function cs(codes: string): CardId[] {
  return codes.trim().split(/\s+/).map(c);
}

/**
 * A full 52-card deck: the given cards on top (in order), the given cards at the bottom (in order,
 * the last one is the bottom card), and every other card in between, non-jacks first.
 */
export function makeDeck(top: string, bottom = ''): CardId[] {
  const topIds = top.trim() ? cs(top) : [];
  const bottomIds = bottom.trim() ? cs(bottom) : [];
  const used = new Set([...topIds, ...bottomIds]);
  const rest = CARDS.filter((x) => !used.has(x.id));
  const middle = [...rest.filter((x) => x.rank !== 11), ...rest.filter((x) => x.rank === 11)].map((x) => x.id);
  return [...topIds, ...middle, ...bottomIds];
}
