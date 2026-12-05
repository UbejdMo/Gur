import { CARDS, cardId } from '@gur/pishpirik';
import type { CardId, Suit } from '@gur/pishpirik';

const SUIT: Record<string, Suit> = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };
const RANK: Record<string, number> = { A: 1, J: 11, Q: 12, K: 13 };

/** c('10D') = 10 of diamonds, c('JS') = jack of spades. */
export const c = (code: string): CardId =>
  cardId(SUIT[code.slice(-1)]!, RANK[code.slice(0, -1)] ?? Number(code.slice(0, -1)));

/** A full deck with these cards on top, then the rest, non-jacks first. */
export function deck(top: string): CardId[] {
  const ids = top.split(/\s+/).filter(Boolean).map(c);
  const rest = CARDS.filter((x) => !ids.includes(x.id));
  return [
    ...ids,
    ...rest.filter((x) => x.rank !== 11).map((x) => x.id),
    ...rest.filter((x) => x.rank === 11).map((x) => x.id),
  ];
}
