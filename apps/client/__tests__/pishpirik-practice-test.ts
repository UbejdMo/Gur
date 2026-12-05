import { DEFAULT_SETTINGS, createGameWithDeck } from '@gur/pishpirik';
import type { Settings } from '@gur/pishpirik';
import { c, deck } from '../test-utils/pishpirik';
import { YOU, initialState, newPracticeGame, playerIds, practiceReducer } from '@/pishpirik/practice';
import {
  DEFAULT_PRACTICE,
  botSeconds,
  cleanSettings,
  loadPracticeSettings,
  practiceAddress,
  savePracticeSettings,
} from '@/pishpirik/settings';
import { PISHPIRIK_STRINGS } from '@/pishpirik/strings';
import { seatsAround } from '@/pishpirik/model';

/** 1v1, the bot deals, so you play first: pile 7H on 3 hidden cards; you hold 7S 9S QD 5H. */
const fixed = (settings: Settings = DEFAULT_SETTINGS) =>
  createGameWithDeck(settings, playerIds(settings), 1, deck('2C 3C 4C 7H 7S 9S QD 5H 9D KD 5C 6C'));

describe('the practice game', () => {
  it('seats you at seat 0 and the bots around you', () => {
    expect(YOU).toBe(0);
    expect(playerIds({ ...DEFAULT_SETTINGS, mode: 'teams' })).toEqual(['you', 'bot1', 'bot2', 'bot3']);
    expect(newPracticeGame({ ...DEFAULT_SETTINGS, mode: 'three' }).players).toHaveLength(3);
  });

  it('a first tap picks a card, a second tap on it plays it', () => {
    let s = initialState(fixed());
    s = practiceReducer(s, { type: 'tap', card: c('9S') });
    expect(s.selected).toBe(c('9S'));
    expect(s.moves).toBe(0);
    s = practiceReducer(s, { type: 'tap', card: c('9S') });
    expect(s.game.round.cards.pile).toEqual([c('7H'), c('9S')]);
    expect(s.selected).toBeNull();
    expect(s.moves).toBe(1);
  });

  it('tapping another card picks that one instead; Play plays the picked card', () => {
    let s = practiceReducer(initialState(fixed()), { type: 'tap', card: c('9S') });
    s = practiceReducer(s, { type: 'tap', card: c('7S') });
    expect(s.selected).toBe(c('7S'));
    s = practiceReducer(s, { type: 'play', card: c('7S') });
    expect(s.game.round.captured[0]).toHaveLength(5);
  });

  it('a refused move keeps the game and says why', () => {
    const s = practiceReducer(initialState(fixed()), { type: 'play', card: c('9D') });
    expect(s.message).toBe('You do not have 9♦');
    expect(s.moves).toBe(0);
    expect(() => practiceReducer(initialState(fixed()), { type: 'play', card: 99 })).toThrow(RangeError);
  });

  it('the bot only plays on its own turn, and the timeout only on yours', () => {
    let s = initialState(fixed());
    expect(practiceReducer(s, { type: 'bot' })).toBe(s);
    s = practiceReducer(s, { type: 'timeout' });
    expect(s.game.round.lastPlay?.card).toBe(c('7S')); // the best card: the first capture
    expect(practiceReducer(s, { type: 'timeout' })).toBe(s);
    s = practiceReducer(s, { type: 'bot' });
    expect(s.game.round.current).toBe(0);
    expect(s.moves).toBe(2);
  });

  it('the player who took the hidden cards can show them; a new round only when one is over', () => {
    let s = practiceReducer(initialState(fixed()), { type: 'play', card: c('7S') });
    s = practiceReducer(s, { type: 'showHidden' });
    expect(s.game.round.hiddenTaken?.shown).toBe(true);
    expect(practiceReducer(s, { type: 'nextRound', rng: Math.random })).toBe(s);
    const over = { ...s, game: { ...s.game, status: 'roundOver' as const } };
    expect(practiceReducer(over, { type: 'nextRound', rng: Math.random }).game.roundNumber).toBe(2);
    expect(practiceReducer(s, { type: 'restart', game: fixed() }).moves).toBe(0);
  });
});

describe('the options against bots', () => {
  beforeEach(() => localStorage.clear());

  it('start from the rulebook defaults, 5 seconds a bot turn', () => {
    expect(loadPracticeSettings()).toEqual({
      mode: '1v1',
      target: 121,
      lastCardPishpirik: true,
      rrezimi: true,
      seconds: 5,
    });
  });

  it('are remembered on the device and turned into the address of the table', () => {
    const s = { ...DEFAULT_PRACTICE, mode: 'teams' as const, target: 151 as const, rrezimi: false, seconds: 2 };
    savePracticeSettings(s);
    expect(loadPracticeSettings()).toEqual(s);
    expect(practiceAddress(s)).toBe('/pishpirik/play?mode=teams&target=151&last=1&rr=0&seconds=2');
  });

  it('anything unknown falls back to the default', () => {
    expect(cleanSettings({ mode: 'five', target: '99', last: 'x', rr: '0', seconds: '42' })).toEqual({
      ...DEFAULT_PRACTICE,
      rrezimi: false,
      seconds: 10,
    });
    expect(cleanSettings(null)).toEqual(DEFAULT_PRACTICE);
    expect(botSeconds('abc')).toBe(5);
    expect(botSeconds(0)).toBe(1);
    localStorage.setItem('gur.pishpirik.bots', '{not json');
    expect(loadPracticeSettings()).toEqual(DEFAULT_PRACTICE);
  });
});

it('every Pishpirik text exists in English and Albanian', () => {
  const keys = (o: object) => Object.keys(o).sort();
  expect(keys(PISHPIRIK_STRINGS.sq)).toEqual(keys(PISHPIRIK_STRINGS.en));
  for (const key of keys(PISHPIRIK_STRINGS.en)) {
    const value = PISHPIRIK_STRINGS.sq[key as keyof typeof PISHPIRIK_STRINGS.sq];
    expect(value).toBeTruthy();
  }
});

it('places the other players around you: across in 1v1, left and right with three', () => {
  expect(seatsAround(0, 2)).toEqual({ right: null, across: 1, left: null });
  expect(seatsAround(0, 3)).toEqual({ right: 1, across: null, left: 2 });
  expect(seatsAround(0, 4)).toEqual({ right: 1, across: 2, left: 3 });
});
