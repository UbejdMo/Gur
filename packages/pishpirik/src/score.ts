/**
 * Scoring a round (rulebook section 12).
 */
import { ACE, JACK, KING, QUEEN, getCard } from './cards';
import type { CardId } from './cards';
import { RuleError } from './errors';
import type { Round } from './round';
import { rrezimiApplies } from './settings';

export const PISHPIRIK_POINTS = 10;
export const JACK_PISHPIRIK_POINTS = 15;
export const MAJORITY_POINTS = 3;

/** The points of one card (rule 12.1): A, K, Q, J and 10 are 1, but 10♦ is 2; 2♣ is 1; the rest 0. */
export function cardPoints(id: CardId): number {
  const { suit, rank } = getCard(id);
  if (rank === 10) return suit === 'diamonds' ? 2 : 1;
  if (rank === 2) return suit === 'clubs' ? 1 : 0;
  return rank === ACE || rank === JACK || rank === QUEEN || rank === KING ? 1 : 0;
}

export interface SideScore {
  /** How many cards the side captured. */
  cards: number;
  /** Card points (rule 12.1). */
  cardPoints: number;
  /** 3 for the most cards, 0 otherwise (rule 12.2). */
  majority: number;
  /** Pishpiriks that count, after rrëzimi (rule 12.5). */
  pishpiriks: number;
  jackPishpiriks: number;
  /** Pishpiriks knocked down by rrëzimi. */
  cancelledPishpiriks: number;
  cancelledJackPishpiriks: number;
  /** Points from pishpiriks (rule 12.3). */
  pishpirikPoints: number;
  /** The side's points for the round (rule 12.4). */
  total: number;
}

export interface RoundScore {
  sides: SideScore[];
  /** A round without a capture does not count (rule 11.2.1): every total is 0. */
  voided: boolean;
}

/** Two sides' counts after cancelling one for one (rule 12.5). */
function cancel(counts: number[]): number[] {
  const [a = 0, b = 0] = counts;
  return [Math.max(0, a - b), Math.max(0, b - a)];
}

/**
 * The pishpiriks each side has standing, the ones rrëzimi has not knocked down (rule 12.5). They are
 * knocked down on the spot, one for one, so this is the made ones less what the other side made.
 */
export function standingPishpiriks(round: Pick<Round, 'settings' | 'pishpiriks' | 'jackPishpiriks'>): {
  pishpiriks: number[];
  jackPishpiriks: number[];
} {
  const rrezimi = rrezimiApplies(round.settings);
  return {
    pishpiriks: rrezimi ? cancel(round.pishpiriks) : [...round.pishpiriks],
    jackPishpiriks: rrezimi ? cancel(round.jackPishpiriks) : [...round.jackPishpiriks],
  };
}

export function scoreRound(round: Round): RoundScore {
  if (round.status !== 'over') throw new RuleError('The round is not over yet');
  const counts = round.captured.map((cs) => cs.length);
  const most = Math.max(...counts);
  const majoritySide = counts.filter((n) => n === most).length === 1 ? counts.indexOf(most) : -1; // rule 12.2
  const { pishpiriks, jackPishpiriks } = standingPishpiriks(round);

  const sides = round.captured.map((cards, side): SideScore => {
    const p = pishpiriks[side]!;
    const j = jackPishpiriks[side]!;
    const points = cards.reduce((sum, id) => sum + cardPoints(id), 0);
    const majority = side === majoritySide ? MAJORITY_POINTS : 0;
    const pishpirikPoints = p * PISHPIRIK_POINTS + j * JACK_PISHPIRIK_POINTS;
    return {
      cards: cards.length,
      cardPoints: points,
      majority,
      pishpiriks: p,
      jackPishpiriks: j,
      cancelledPishpiriks: round.pishpiriks[side]! - p,
      cancelledJackPishpiriks: round.jackPishpiriks[side]! - j,
      pishpirikPoints,
      total: round.voided ? 0 : points + majority + pishpirikPoints,
    };
  });
  return { sides, voided: round.voided };
}
