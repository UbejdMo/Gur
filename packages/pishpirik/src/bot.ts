/**
 * A simple, sensible bot, and the move played when a player's time runs out (rule 15.2).
 *
 * The bot only uses what a player at its seat could know: its own hand, the pile, the cards
 * played face up so far, and the hidden cards only if its side took them. It never looks at
 * another hand or the order of the deck.
 *
 * For each card in its hand it weighs what playing it would bring, and plays the best:
 * - a capture is worth the points and cards it takes, a pishpirik its bonus;
 * - a jack is precious, so taking a poor pile with one costs something;
 * - a card left on the pile may be taken by the next player: a lone card risks a pishpirik,
 *   and a valuable card risks being given away. Ranks whose other cards are all gone are safe.
 */
import { CARD_COUNT, CARDS, isJack, rankOf } from './cards';
import type { CardId } from './cards';
import { RuleError } from './errors';
import type { Game } from './game';
import { play } from './game';
import { captures, pishpirikFor } from './round';
import type { Round } from './round';
import { JACK_PISHPIRIK_POINTS, PISHPIRIK_POINTS, cardPoints } from './score';
import { sideOf } from './settings';

/**
 * The bots' names, online and in the game against the device: people from home, not "Bot 1".
 * A table gives them out in its own shuffled order (a game against the device, one per game).
 */
export const BOT_NAMES = ['Bujar', 'Drita', 'Axhi Ilir', 'Teta Shpresë', 'Baca Ramë'] as const;

/** What a jack is worth keeping for a better pile. */
const JACK_KEEP = 2.5;
/** Each captured card helps towards the majority (3 points for most of the cards). */
const CARD_WEIGHT = 0.3;
/** After a capture the table is empty, and the next player has to risk a lone card. */
const CLEAR_TABLE = 0.5;
/** The average points of a card nobody has seen (22 card points in 52 cards). */
const UNSEEN_CARD_POINTS = 22 / CARD_COUNT;

/** The cards this seat has seen: its hand, the pile, everything captured face up, and hidden cards its side took. */
function seenCards(round: Round, seat: number): Set<CardId> {
  const side = sideOf(round.settings.mode, seat);
  const taken = round.hiddenTaken;
  const unknown = new Set(taken && taken.side !== side && !taken.shown ? taken.cards : []);
  return new Set([
    ...round.cards.hands[seat]!,
    ...round.cards.pile,
    ...round.captured.flat().filter((id) => !unknown.has(id)),
  ]);
}

/** How many cards of this rank this seat has not seen: they may be in another hand. */
function unseenOfRank(seen: Set<CardId>, rank: number): number {
  return CARDS.filter((x) => x.rank === rank && !seen.has(x.id)).length;
}

/** How good playing this card is for the seat, now. Higher is better. */
export function cardValue(round: Round, seat: number, card: CardId): number {
  const seen = seenCards(round, seat);
  const { pile, hidden } = round.cards;
  const jackCost = isJack(card) ? JACK_KEEP : 0;

  if (captures(round, card)) {
    const kind = pishpirikFor(round, card);
    const bonus = kind === 'jack' ? JACK_PISHPIRIK_POINTS : kind === 'normal' ? PISHPIRIK_POINTS : 0;
    // The playing card's own points are kept either way; only the pile's points are won.
    const visible = pile.reduce((n, id) => n + cardPoints(id), 0);
    const count = pile.length + hidden.length + 1;
    // A capture that matches (not a jack on a different card) keeps the jack in hand.
    const jackUse = isJack(card) && rankOf(pile.at(-1)!) !== rankOf(card) ? jackCost : 0;
    return bonus + visible + hidden.length * UNSEEN_CARD_POINTS + count * CARD_WEIGHT + CLEAR_TABLE - jackUse;
  }

  // Not a capture: the card is left for the others.
  const lonely = pile.length === 0;
  const unseen = unseenOfRank(seen, rankOf(card));
  // A jack is never matched by rank alone: any unseen jack takes a lone jack (worth 15).
  const pishpirikRisk = lonely
    ? (Math.min(unseen, 3) / 3) * (isJack(card) ? JACK_PISHPIRIK_POINTS : PISHPIRIK_POINTS)
    : 0;
  const giveaway = cardPoints(card) * 1.5 + jackCost * 2;
  // Building up a pile is a small risk too: the next player may take it with a jack or a match.
  const pileRisk = (pile.reduce((n, id) => n + cardPoints(id), 0) + cardPoints(card)) * 0.1;
  return -(pishpirikRisk + giveaway + pileRisk) - unseen * 0.2;
}

/** The card the bot plays for the seat whose turn it is. */
export function botCard(game: Game): CardId {
  if (game.status !== 'playing') throw new RuleError('The round is over');
  const { round } = game;
  const seat = round.current;
  const hand = round.cards.hands[seat]!;
  let best = hand[0]!;
  let bestValue = -Infinity;
  for (const card of hand) {
    const value = cardValue(round, seat, card);
    if (value > bestValue) {
      best = card;
      bestValue = value;
    }
  }
  return best;
}

/** The bot plays the turn of the seat whose turn it is. */
export function botTurn(game: Game): Game {
  return play(game, game.round.current, botCard(game));
}

/** When a player's time runs out, the bot plays their turn: the best move it can find, never a random card (rule 15.2). */
export function timeoutMove(game: Game): Game {
  return botTurn(game);
}

/** The seconds a player has for a turn online and in friends' lobbies (rule 15.1), as in Gur. */
export const TURN_SECONDS = 15;
