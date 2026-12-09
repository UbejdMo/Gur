import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, createGameWithDeck, play, playerView, showHiddenCards } from '../src';
import type { Game, Mode } from '../src';
import { c, cs, makeDeck } from './helpers';

const game = (mode: Mode, top: string, hands: string[]): Game => {
  const players = ['ana', 'besa', 'dren', 'era'].slice(0, mode === '1v1' ? 2 : mode === 'three' ? 3 : 4);
  return createGameWithDeck(
    { ...DEFAULT_SETTINGS, mode },
    players,
    players.length - 1,
    makeDeck(`${top} ${hands.join(' ')}`),
  );
};

describe('what a player can see', () => {
  const g = game('1v1', '2C 3C 4C 7H', ['7S 9S QD 5H', '9D KD 5C 6C']);

  it('rule 16.1: their own hand', () => {
    expect(playerView(g, 0).hand).toEqual(cs('7S 9S QD 5H'));
    expect(playerView(g, 1).hand).toEqual(cs('9D KD 5C 6C'));
  });

  it('rule 16.2: the whole face-up pile, and only how many cards are hidden under it', () => {
    const v = playerView(play(g, 0, c('9S')), 1);
    expect(v.pile).toEqual(cs('7H 9S'));
    expect(v.hiddenCount).toBe(3);
  });

  it('rule 16.3: for the others, their name and how many cards they hold, never the cards', () => {
    const v = playerView(play(g, 0, c('9S')), 1);
    expect(v.players).toEqual([
      { id: 'ana', side: 0, cardCount: 3 },
      { id: 'besa', side: 1, cardCount: 4 },
    ]);
    expect(JSON.stringify(v)).not.toContain('"hands"');
  });

  it('rule 16.4: how many cards are left in the deck, never their order', () => {
    const v = playerView(g, 0);
    expect(v.stockCount).toBe(52 - 4 - 8);
    expect(v).not.toHaveProperty('stock');
  });

  it('rule 16.5: captured counts and pishpiriks of every side, live', () => {
    const v = playerView(play(play(g, 0, c('9S')), 1, c('9D')), 0);
    expect(v.sides.map((s) => s.captured)).toEqual([0, 6]);
    expect(v.sides.map((s) => s.pishpiriks)).toEqual([0, 0]);
    expect(v.sides.map((s) => s.score)).toEqual([0, 0]);
  });

  it('rules 10.6 and 16.5: every player sees the card of each pishpirik, under the side that made it', () => {
    const made: Game = {
      ...g,
      round: { ...g.round, pishpirikCards: [[], [{ card: c('7S'), kind: 'normal' }]] },
    };
    expect(playerView(made, 0).sides.map((s) => s.pishpirikCards)).toEqual([[], [{ card: c('7S'), kind: 'normal' }]]);
    expect(playerView(made, 1).sides[1]!.pishpirikCards).toEqual([{ card: c('7S'), kind: 'normal' }]);
  });

  it('rule 16.6: card points only come with the results, at the end of a round', () => {
    const v = playerView(g, 0);
    expect(v.results).toEqual([]);
    expect(JSON.stringify(v.sides)).not.toContain('cardPoints');
  });

  it('rules 9.2 and 16.7: the hidden cards are seen by the side that took them, and by everyone once shown', () => {
    const taken = play(g, 0, c('7S'));
    expect(playerView(taken, 0).hidden).toEqual({ seat: 0, side: 0, cards: cs('2C 3C 4C'), shown: false });
    expect(playerView(taken, 1).hidden).toEqual({ seat: 0, side: 0, cards: null, shown: false });
    expect(playerView(taken, 1).lastPlay).toEqual({
      seat: 0,
      card: c('7S'),
      taken: cs('7H 7S'),
      takenCount: 5,
      tookHidden: true,
      pishpirik: null,
      knockedDown: false,
    });
    expect(playerView(taken, 0).lastPlay?.taken).toEqual(cs('2C 3C 4C 7H 7S'));
    const v1 = playerView(taken, 1);
    const visible = [...v1.hand, ...v1.pile, ...(v1.lastPlay?.taken ?? []), ...(v1.hidden?.cards ?? [])];
    for (const id of cs('2C 3C 4C')) expect(visible).not.toContain(id);

    expect(playerView(taken, 0).canShowHidden).toBe(true);
    expect(playerView(taken, 1).canShowHidden).toBe(false);
    const shown = showHiddenCards(taken, 0);
    expect(playerView(shown, 1).hidden?.cards).toEqual(cs('2C 3C 4C'));
    expect(playerView(shown, 1).lastPlay?.taken).toEqual(cs('2C 3C 4C 7H 7S'));
    expect(playerView(shown, 0).canShowHidden).toBe(false);
  });

  it('rule 9.2: in teams the partner sees the hidden cards too, the opponents do not', () => {
    const t = game('teams', '2C 3C 4C 7H', ['7S 2S 3S 4S', '5S 6S 8S 9S', 'QS KS AD 10S', '2D 3D 4D 5D']);
    const taken = play(t, 0, c('7S'));
    expect(playerView(taken, 2).hidden?.cards).toEqual(cs('2C 3C 4C'));
    expect(playerView(taken, 2).canShowHidden).toBe(false);
    expect(playerView(taken, 1).hidden?.cards).toBeNull();
    expect(playerView(taken, 3).hidden?.cards).toBeNull();
    expect(playerView(taken, 1).sides).toHaveLength(2);
  });

  it('before any capture, nobody has the hidden cards and nothing was played', () => {
    const v = playerView(g, 1);
    expect(v.hidden).toBeNull();
    expect(v.canShowHidden).toBe(false);
    expect(v.lastPlay).toBeNull();
    expect([v.seat, v.side, v.dealer, v.current, v.roundNumber, v.status]).toEqual([1, 1, 1, 0, 1, 'playing']);
  });
});
