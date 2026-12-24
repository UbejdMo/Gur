import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '@gur/engine';
import { CODE_LENGTH, Lobbies, normalizeCode, secureRandom } from '../src/lobbies';
import { LobbyError } from '../src/lobby';
import type { Lobby } from '../src/lobby';
import { PishpirikLobbies } from '../src/pishpirik/lobbies';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function makeLobbies(config: Partial<ConstructorParameters<typeof Lobbies>[0]> = {}) {
  const changed: Lobby[] = [];
  const lobbies = new Lobbies({ rng: seededRng(5), onChange: (lobby) => changed.push(lobby), ...config });
  return { lobbies, changed };
}

describe('lobby codes', () => {
  it('are five characters that are easy to read out, and never repeat', () => {
    const { lobbies } = makeLobbies({ maxLobbies: 300 });
    const codes = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const lobby = lobbies.create();
      lobby.join('Ana');
      codes.add(lobby.code);
      expect(lobby.code).toMatch(/^[A-HJKMNP-Z2-9]+$/);
      expect(lobby.code).toHaveLength(CODE_LENGTH);
    }
    expect(codes.size).toBe(200);
    expect(lobbies.size).toBe(200);
  });

  it('are found however they are typed', () => {
    const { lobbies } = makeLobbies();
    const lobby = lobbies.create();
    lobby.join('Ana');
    const typed = ` ${lobby.code.slice(0, 2).toLowerCase()} ${lobby.code.slice(2).toLowerCase()} `;
    expect(lobbies.find(typed)).toBe(lobby);
    expect(normalizeCode(typed)).toBe(lobby.code);
    expect(() => lobbies.find('ZZZZZ')).toThrow(/No lobby has that code/);
    expect(() => lobbies.find(undefined)).toThrow(LobbyError);
    expect(normalizeCode(12345)).toBe('');
  });
});

describe('chance', () => {
  it('deals and picks codes with secure random numbers, in both games, never with Math.random', () => {
    const guessable = vi.spyOn(Math, 'random');
    for (const lobbies of [new Lobbies({ onChange: () => {} }), new PishpirikLobbies({ onChange: () => {} })]) {
      const lobby = lobbies.create();
      const ana = lobby.join('Ana');
      lobby.join('Ben');
      lobby.start(ana);
      expect(lobby.stateFor(ana).game).not.toBeNull();
      lobbies.dispose();
    }
    expect(guessable).not.toHaveBeenCalled();
    guessable.mockRestore();
    const drawn = Array.from({ length: 2000 }, secureRandom);
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...drawn)).toBeLessThan(1);
    expect(new Set(drawn.map((x) => Math.floor(x * 10))).size).toBe(10);
  });
});

describe('keeping the list clean', () => {
  it('tells the server when a lobby changed', () => {
    const { lobbies, changed } = makeLobbies();
    const lobby = lobbies.create();
    lobby.join('Ana');
    lobby.join('Ben');
    expect(changed).toEqual([lobby, lobby]);
  });

  it('drops a lobby as soon as its last player leaves', () => {
    const { lobbies, changed } = makeLobbies();
    const lobby = lobbies.create();
    const ana = lobby.join('Ana');
    changed.length = 0;
    lobby.leave(ana);
    expect(lobbies.size).toBe(0);
    expect(changed).toEqual([]);
    expect(() => lobbies.find(lobby.code)).toThrow(LobbyError);
  });

  it('drops a lobby nobody has been connected to for ten minutes', () => {
    const { lobbies } = makeLobbies();
    const lobby = lobbies.create();
    const ana = lobby.join('Ana');
    lobby.setConnected(ana, false);
    vi.advanceTimersByTime(9 * 60_000);
    lobbies.sweep();
    expect(lobbies.size).toBe(1);
    vi.advanceTimersByTime(60_000);
    lobbies.sweep();
    expect(lobbies.size).toBe(0);
  });

  it('refuses new lobbies when the server is full, and makes room by clearing dead ones first', () => {
    const { lobbies } = makeLobbies({ maxLobbies: 2 });
    const first = lobbies.create();
    const ana = first.join('Ana');
    lobbies.create().join('Ben');
    expect(() => lobbies.create()).toThrow(/server is full/);
    // a lobby whose only player never arrived (a bad name) is cleared before counting
    first.leave(ana);
    expect(lobbies.create().code).toHaveLength(CODE_LENGTH);
  });

  it('stops every clock on shutdown', () => {
    const { lobbies } = makeLobbies();
    const lobby = lobbies.create();
    const ana = lobby.join('Ana');
    lobby.setSettings(ana, { fillWithBots: true });
    lobby.start(ana);
    lobbies.dispose();
    expect(lobbies.size).toBe(0);
    const turn = lobby.stateFor(ana).game!.round.turn;
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).game!.round.turn).toBe(turn);
  });
});

describe('matching players for Play online', () => {
  it('seats players who made the same 12-13-1 choice together, and keeps the others apart', () => {
    const { lobbies } = makeLobbies();
    expect(lobbies.findOpen(false)).toBeNull();
    const table = lobbies.create({ aceHigh: false });
    table.join('Ana');
    expect(lobbies.findOpen(false)).toBe(table);
    expect(lobbies.findOpen(true)).toBeNull();
    // a friends' lobby is never offered to strangers
    lobbies.create().join('Cem');
    expect(lobbies.findOpen(false)).toBe(table);
  });

  it('prefers the table with the most players, and skips full, started and empty ones', () => {
    const { lobbies } = makeLobbies();
    const first = lobbies.create({ aceHigh: true });
    first.join('Ana');
    const second = lobbies.create({ aceHigh: true });
    second.join('Ben');
    second.join('Cem');
    expect(lobbies.findOpen(true)).toBe(second);
    // nobody connected at the busier table any more: it is skipped
    for (const id of second.memberIds()) second.setConnected(id, false);
    expect(lobbies.findOpen(true)).toBe(first);
    first.join('Dua');
    first.join('Eda');
    first.join('Fis');
    expect(first.waiting).toBe(false);
    expect(lobbies.findOpen(true)).toBeNull();
  });

  it('seats players who chose the same number of rounds together: 1, 3 or 5 (1 when an older app says nothing)', () => {
    const { lobbies } = makeLobbies();
    const one = lobbies.create({ aceHigh: true });
    one.join('Ana');
    const three = lobbies.create({ aceHigh: true, rounds: 3 });
    three.join('Ben');
    expect(lobbies.findOpen(true)).toBe(one);
    expect(lobbies.findOpen(true, undefined, 1)).toBe(one);
    expect(lobbies.findOpen(true, undefined, 3)).toBe(three);
    expect(lobbies.findOpen(true, undefined, 5)).toBeNull();
    expect(three.stateFor(three.memberIds()[0]!).settings).toMatchObject({
      rounds: 3,
      aceHigh: true,
      fillWithBots: false,
    });
  });

  it('sends a signed-in player back to the table where they already wait', () => {
    const { lobbies } = makeLobbies();
    const busy = lobbies.create({ aceHigh: true });
    busy.join('Ana');
    busy.join('Ben');
    const mine = lobbies.create({ aceHigh: true });
    mine.join('', { userId: 'u-1', username: 'Ubejd', publicId: '12345678', avatarUrl: null });
    expect(lobbies.findOpen(true)).toBe(busy);
    expect(lobbies.findOpen(true, 'u-1')).toBe(mine);
  });
});
