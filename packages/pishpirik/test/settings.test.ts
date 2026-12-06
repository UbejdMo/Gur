import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MODES,
  TARGETS,
  checkSettings,
  playerCountOf,
  rrezimiAllowed,
  seatsOf,
  sideCountOf,
  sideOf,
} from '../src';

describe('modes and options', () => {
  it('rule 1.1: 1v1, three or four players each for themselves, and two teams of two', () => {
    expect(MODES).toEqual(['1v1', 'three', 'four', 'teams']);
    expect(MODES.map(playerCountOf)).toEqual([2, 3, 4, 4]);
    expect(MODES.map(sideCountOf)).toEqual([2, 3, 4, 2]);
    expect([0, 1, 2, 3].map((seat) => sideOf('four', seat))).toEqual([0, 1, 2, 3]);
    expect(seatsOf('three', 2)).toEqual([2]);
  });

  it('rule 1.2: in teams, partners sit opposite and play as one side', () => {
    expect([0, 1, 2, 3].map((seat) => sideOf('teams', seat))).toEqual([0, 1, 0, 1]);
    expect(seatsOf('teams', 0)).toEqual([0, 2]);
    expect(seatsOf('teams', 1)).toEqual([1, 3]);
  });

  it('rule 14: the defaults are 1v1, target 121, last card counts, rrëzimi on', () => {
    expect(DEFAULT_SETTINGS).toEqual({ mode: '1v1', target: 121, lastCardPishpirik: true, rrezimi: true });
    expect(TARGETS).toEqual([101, 121, 151]);
    expect(checkSettings(DEFAULT_SETTINGS)).toBe(DEFAULT_SETTINGS);
  });

  it('rule 12.5: rrëzimi is only offered in 1v1 and teams', () => {
    expect(MODES.filter(rrezimiAllowed)).toEqual(['1v1', 'teams']);
  });
});
