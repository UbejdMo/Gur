import { CARDS, DEFAULT_SETTINGS, cardId, createGameWithDeck } from '@gur/pishpirik';
import type { CardId, Game, Settings, Suit } from '@gur/pishpirik';
import { playerIds } from './practice';

/**
 * Pishpirik's guided first game: one deal of one round, you against one bot, from a deck fixed
 * so it always goes the same way (the bot is the dealer, so you play first):
 *   - the table shows the 7 of hearts over three face-down cards; your 7 takes them all;
 *   - the bot, with nothing to take, leaves its 9 alone; your 9 takes it: a pishpirik;
 *   - the bot leaves its king; nothing of yours matches, so you leave your 5; it adds its queen;
 *   - your jack takes the whole pile.
 * Then the lesson is over (the round would go on with four new cards each).
 */
export const GUIDED_SETTINGS: Settings = { ...DEFAULT_SETTINGS, mode: '1v1' };

const SUIT: Record<string, Suit> = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };
const RANK: Record<string, number> = { A: 1, J: 11, Q: 12, K: 13 };
/** '7H' = the 7 of hearts, 'JD' = the jack of diamonds. */
const card = (code: string): CardId =>
  cardId(SUIT[code.slice(-1)]!, RANK[code.slice(0, -1)] ?? Number(code.slice(0, -1)));
const cards = (codes: string) => codes.split(' ').map(card);

export const LESSON = {
  top: card('7H'),
  seven: card('7C'),
  nine: card('9S'),
  five: card('5D'),
  jack: card('JD'),
};

const HIDDEN = cards('3C 4D 6S');
const YOURS = [LESSON.seven, LESSON.nine, LESSON.five, LESSON.jack];
// The bot leaves the 9 first (no points, so it gives least away), then the king, then the queen.
const BOT = cards('9H KC QD AS');

/** The guided game's deck: three hidden, the face-up 7, your four, the bot's four, the rest in order. */
export function guidedGame(): Game {
  const dealt = [...HIDDEN, LESSON.top, ...YOURS, ...BOT];
  const used = new Set(dealt);
  const rest = CARDS.map((c) => c.id).filter((id) => !used.has(id));
  return createGameWithDeck(GUIDED_SETTINGS, playerIds(GUIDED_SETTINGS), 1, [...dealt, ...rest]);
}

export type PishpirikStep = 'welcome' | 'table' | 'capture' | 'bot' | 'pishpirik' | 'leave' | 'jack' | 'done';
const INTRO: readonly PishpirikStep[] = ['welcome', 'table'];
/** Your turns of the lesson, by how many cards have been played before them. */
const YOUR_TURNS: Record<number, PishpirikStep> = { 0: 'capture', 2: 'pishpirik', 4: 'leave', 6: 'jack' };
/** The one card each of your turns asks for. */
export const ASKED: Partial<Record<PishpirikStep, CardId>> = {
  welcome: LESSON.seven,
  table: LESSON.seven,
  capture: LESSON.seven,
  pishpirik: LESSON.nine,
  leave: LESSON.five,
  jack: LESSON.jack,
};

/** The lesson's steps in all: two of words, then seven cards played (yours and the bot's), then the end. */
export const LESSON_STEPS = 10;

/** Which step of the lesson this is, from 1 (the bot's turns count as steps too). */
export function stepNumber(moves: number, intro: number): number {
  return moves === 0 && intro < INTRO.length ? intro + 1 : Math.min(INTRO.length + 1 + moves, LESSON_STEPS);
}

/** Where the lesson is, from the cards played so far and the words already read. */
export function pishpirikStep(moves: number, intro: number, yourTurn: boolean): PishpirikStep {
  if (moves === 0 && intro < INTRO.length) return INTRO[intro]!;
  if (moves >= 7) return 'done';
  if (!yourTurn) return 'bot';
  return YOUR_TURNS[moves] ?? 'bot';
}
