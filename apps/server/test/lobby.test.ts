import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '@gur/engine';
import { Lobby, LobbyError, cleanName, realScheduler } from '../src/lobby';
import type { LobbyConfig } from '../src/lobby';

/** A lobby on fake time, with a counter for how often it told its players something changed. */
function makeLobby(config: Partial<LobbyConfig> = {}) {
  let ids = 0;
  const seen = { changes: 0 };
  const lobby = new Lobby({
    code: 'ABCDE',
    rng: seededRng(42),
    scheduler: realScheduler,
    newId: () => `id-${++ids}`,
    onChange: () => seen.changes++,
    botDelayMs: [1000, 1000],
    ...config,
  });
  return { lobby, seen };
}

/** Two friends in a started game. */
function startedGame(config: Partial<LobbyConfig> = {}) {
  const made = makeLobby(config);
  const ana = made.lobby.join('Ana');
  const ben = made.lobby.join('Ben');
  made.lobby.start(ana);
  return { ...made, ana, ben, ids: [ana, ben] };
}

/** The current player draws from the middle if they still have to, then discards their first tile. */
function playTurn(lobby: Lobby, ids: string[]) {
  const seat = lobby.stateFor(ids[0]!).game!.round.current;
  const id = ids[seat]!;
  if (lobby.stateFor(id).game!.round.phase === 'draw') lobby.act(id, { type: 'draw', source: 'middle' });
  const mine = lobby.stateFor(id).game!.players[seat]!.groups!.flat();
  lobby.act(id, { type: 'discard', tile: mine[0]! });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('joining', () => {
  it('the first player is the host; everyone sees who is here', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('  Ben  ');
    const state = lobby.stateFor(ben);
    expect(state).toMatchObject({ code: 'ABCDE', you: 1, game: null, turnEndsAt: null, nextRoundAt: null });
    expect(state.members).toEqual([
      {
        name: 'Ana',
        bot: false,
        connected: true,
        host: true,
        avatarUrl: null,
        publicId: null,
        chatId: expect.any(String),
        awayUntil: null,
        look: null,
      },
      {
        name: 'Ben',
        bot: false,
        connected: true,
        host: false,
        avatarUrl: null,
        publicId: null,
        chatId: expect.any(String),
        awayUntil: null,
        look: null,
      },
    ]);
    expect(lobby.stateFor(ana).you).toBe(0);
    expect(lobby.memberIds()).toEqual([ana, ben]);
  });

  it('cleans names and never lets two players share one', () => {
    const { lobby } = makeLobby();
    lobby.join('Ana');
    lobby.join('ana');
    lobby.join('<b>Ana</b>   the   Great of Prishtina');
    expect(lobby.stateFor('id-1').members.map((m) => m.name)).toEqual(['Ana', 'ana 2', 'bAnab the Great']);
    expect(cleanName('  Ubejd  ')).toBe('Ubejd');
    expect(cleanName('Çelë Ö-1')).toBe('Çelë Ö-1');
    expect(() => cleanName('   ')).toThrow(LobbyError);
    expect(() => cleanName('<>')).toThrow(/choose a name/);
    expect(() => cleanName(42)).toThrow(LobbyError);
    // whatever somebody types that is no name: scripts, tags, database commands, letters piled up, text turned round
    expect(cleanName('<script>alert(1)</script>')).toBe('scriptalert1scri');
    expect(cleanName('"><img src=x onerror=alert(1)>')).toBe('img srcx onerror');
    expect(cleanName("'; drop table profiles; --")).toBe("' drop table pro");
    expect(cleanName('Z\u0335\u0321\u0334a\u0337l\u0335g\u0338o')).toBe('Zalgo');
    expect(cleanName('\u202eanA\u0000\u200b')).toBe('anA');
    // long ones are cut by whole letters, and a letter typed in two parts keeps its dots
    expect(cleanName('a'.repeat(5_000))).toBe('a'.repeat(16));
    expect(cleanName('𝒜'.repeat(20))).toBe('𝒜'.repeat(16));
    expect(cleanName('Ce\u0308le\u0308')).toBe('Cëlë');
  });

  it('holds four players, and nobody joins a game in progress', () => {
    const { lobby } = makeLobby();
    const host = lobby.join('A');
    lobby.join('B');
    lobby.join('C');
    lobby.join('D');
    expect(() => lobby.join('E')).toThrow(/full/);
    lobby.start(host);
    expect(() => lobby.join('E')).toThrow(/already started/);
  });

  it('a player who leaves before the game frees their place; the host role passes on', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.leave(ana);
    expect(lobby.stateFor(ben).members).toEqual([
      {
        name: 'Ben',
        bot: false,
        connected: true,
        host: true,
        avatarUrl: null,
        publicId: null,
        chatId: expect.any(String),
        awayUntil: null,
        look: null,
      },
    ]);
    expect(() => lobby.stateFor(ana)).toThrow(/not in this lobby/);
    expect(() => lobby.leave(ana)).toThrow(LobbyError);
    lobby.leave(ben);
    expect(lobby.abandoned).toBe(true);
  });
});

describe('players with an account', () => {
  const ana = { userId: 'user-ana', username: 'AnaK', publicId: '48213377', avatarUrl: 'https://example.com/ana.png' };

  it('go by their profile name and show their picture and id; guests show neither', () => {
    const { lobby } = makeLobby();
    const id = lobby.join('whatever they typed', ana);
    lobby.join('Ben');
    expect(lobby.stateFor(id).members).toEqual([
      {
        name: 'AnaK',
        bot: false,
        connected: true,
        host: true,
        avatarUrl: ana.avatarUrl,
        publicId: '48213377',
        chatId: expect.any(String),
        awayUntil: null,
        look: null,
      },
      {
        name: 'Ben',
        bot: false,
        connected: true,
        host: false,
        avatarUrl: null,
        publicId: null,
        chatId: expect.any(String),
        awayUntil: null,
        look: null,
      },
    ]);
  });

  it('are found again by their account, until they leave', () => {
    const { lobby } = makeLobby();
    const id = lobby.join('', ana);
    const guest = lobby.join('Ben');
    expect(lobby.seatOfAccount('user-ana')).toBe(id);
    expect(lobby.seatOfAccount('user-nobody')).toBeNull();
    lobby.start(id);
    expect(lobby.seatOfAccount('user-ana')).toBe(id);
    lobby.leave(id);
    expect(lobby.seatOfAccount('user-ana')).toBeNull();
    expect(lobby.has(guest)).toBe(true);
  });

  it('a guest who took the name first keeps it: the account holder gets a number', () => {
    const { lobby } = makeLobby();
    lobby.join('anak');
    const id = lobby.join('', ana);
    expect(lobby.stateFor(id).members.map((m) => m.name)).toEqual(['anak', 'AnaK 2']);
  });
});

describe('options and starting', () => {
  it('only the host changes the options, and only to valid ones', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.setSettings(ana, { aceHigh: false, rounds: 3 });
    expect(lobby.stateFor(ben).settings).toEqual({ aceHigh: false, rounds: 3, fillWithBots: false });
    expect(() => lobby.setSettings(ben, { rounds: 5 })).toThrow(/Only the player who created/);
    expect(() => lobby.setSettings(ana, { rounds: 2 as 1 })).toThrow(/1, 3 or 5/);
    expect(() => lobby.setSettings(ana, { aceHigh: 'yes' as unknown as boolean })).toThrow(LobbyError);
    expect(() => lobby.setSettings(ana, { fillWithBots: 1 as unknown as boolean })).toThrow(LobbyError);
    lobby.start(ana);
    expect(() => lobby.setSettings(ana, { rounds: 5 })).toThrow(/during a game/);
  });

  it('needs two players, or bots to fill the table', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    expect(() => lobby.start(ana)).toThrow(/at least 2 players/);
    lobby.setSettings(ana, { fillWithBots: true });
    lobby.start(ana);
    const state = lobby.stateFor(ana);
    expect(state.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Bot 1', true],
      ['Bot 2', true],
      ['Bot 3', true],
    ]);
    expect(state.game!.players).toHaveLength(4);
    expect(lobby.memberIds()).toEqual([ana]);
    expect(() => lobby.start(ana)).toThrow(/already started/);
  });

  it('only the host starts the game, with the options chosen', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.setSettings(ana, { aceHigh: false, rounds: 5 });
    expect(() => lobby.start(ben)).toThrow(/Only the player who created/);
    lobby.start(ana);
    expect(lobby.stateFor(ben).game!.settings).toEqual({ aceHigh: false, rounds: 5 });
    expect(lobby.stateFor(ben).game!.players.map((p) => p.id)).toEqual(['Ana', 'Ben']);
  });
});

describe('playing', () => {
  it('each player sees their own rack and only the size of the others', () => {
    const { lobby, ana, ben } = startedGame();
    const a = lobby.stateFor(ana).game!;
    const b = lobby.stateFor(ben).game!;
    expect(a.seat).toBe(0);
    expect(b.seat).toBe(1);
    expect(a.players[0]!.groups).not.toBeNull();
    expect(a.players[1]!.groups).toBeNull();
    expect(b.players[0]!.groups).toBeNull();
    expect(a.players[1]!.tileCount).toBe(b.players[1]!.groups!.flat().length);
    expect(a.round).not.toHaveProperty('middle');
  });

  it('the engine decides: a move out of turn or against the rules is refused in words', () => {
    const { lobby, ids } = startedGame();
    const current = lobby.stateFor(ids[0]!).game!.round.current;
    const other = ids[1 - current]!;
    expect(() => lobby.act(other, { type: 'draw', source: 'middle' })).toThrow(LobbyError);
    // the starter already holds 15 tiles: they must discard, not draw
    expect(() => lobby.act(ids[current]!, { type: 'draw', source: 'middle' })).toThrow(LobbyError);
    const view = lobby.stateFor(ids[current]!).game!;
    const mine = view.players[current]!.groups!.flat();
    const notMine = Array.from({ length: 106 }, (_, tile) => tile).find((tile) => !mine.includes(tile))!;
    expect(() => lobby.act(ids[current]!, { type: 'discard', tile: notMine })).toThrow(/not in your hand/);
    if (!view.round.restartOffered) {
      expect(() => lobby.act(ids[current]!, { type: 'acceptRestart' })).toThrow(/not offered a restart/);
    }
    expect(() => lobby.act('nobody', { type: 'draw', source: 'middle' })).toThrow(/not in this lobby/);
  });

  it('refuses anything that is not a proper move', () => {
    const { lobby, ids } = startedGame();
    const id = ids[lobby.stateFor(ids[0]!).game!.round.current]!;
    const bad = [
      null,
      { type: 'fly' },
      { type: 'draw', source: 'sleeve' },
      { type: 'discard', tile: 'R4' },
      { type: 'discard', tile: 106 },
      { type: 'close', tile: -1 },
      { type: 'arrange', groups: 'all' },
      { type: 'arrange', groups: [[1, 'x']] },
    ];
    for (const action of bad) expect(() => lobby.act(id, action as never)).toThrow(/not valid/);
  });

  it('players can arrange their rack at any time; a draw and a discard pass the turn', () => {
    const { lobby, ids, seen } = startedGame();
    const first = lobby.stateFor(ids[0]!).game!.round.current;
    const waiting = ids[1 - first]!;
    const rack = lobby.stateFor(waiting).game!.players[1 - first]!.groups!.flat();
    lobby.act(waiting, { type: 'arrange', groups: [rack.slice(0, 3), rack.slice(3)] });
    expect(lobby.stateFor(waiting).game!.players[1 - first]!.groups).toEqual([rack.slice(0, 3), rack.slice(3)]);
    expect(() => lobby.act(waiting, { type: 'arrange', groups: [rack.slice(1)] })).toThrow(/exactly your tiles/);

    const before = seen.changes;
    playTurn(lobby, ids);
    const round = lobby.stateFor(waiting).game!.round;
    expect(round.current).toBe(1 - first);
    expect(round.phase).toBe('draw');
    expect(round.lastDiscard?.by).toBe(first);
    expect(seen.changes).toBeGreaterThan(before);
  });
});

describe('the clock', () => {
  it('gives each player 30 seconds for their first turn of the round and 20 after that, then plays the timeout move', () => {
    const { lobby, ids } = startedGame();
    const first = lobby.stateFor(ids[0]!).game!.round.current;
    const started = Date.now();
    expect(lobby.stateFor(ids[0]!).turnEndsAt).toBe(started + 30_000);
    vi.advanceTimersByTime(29_900);
    expect(lobby.stateFor(ids[0]!).game!.round.current).toBe(first);
    vi.advanceTimersByTime(200);
    const round = lobby.stateFor(ids[0]!).game!.round;
    expect(round.current).toBe(1 - first);
    expect(round.lastDiscard?.by).toBe(first);
    // the other player's first turn: 30 seconds too, counted from the moment the turn passed
    expect(lobby.stateFor(ids[0]!).turnEndsAt).toBe(started + 60_000);
    vi.advanceTimersByTime(29_900);
    // then the first player's second turn: 20 seconds
    expect(lobby.stateFor(ids[0]!).game!.round.current).toBe(first);
    expect(lobby.stateFor(ids[0]!).turnEndsAt).toBe(started + 80_000);
  });

  it('drawing or moving tiles does not buy more time', () => {
    const { lobby, ids } = startedGame();
    playTurn(lobby, ids);
    const seat = lobby.stateFor(ids[0]!).game!.round.current;
    const id = ids[seat]!;
    const ends = lobby.stateFor(id).turnEndsAt;
    vi.advanceTimersByTime(5_000);
    lobby.act(id, { type: 'draw', source: 'middle' });
    const rack = lobby.stateFor(id).game!.players[seat]!.groups!.flat();
    lobby.act(id, { type: 'arrange', groups: [rack] });
    expect(lobby.stateFor(id).turnEndsAt).toBe(ends);
    // their first turn of the round: 30 seconds in all
    vi.advanceTimersByTime(24_800);
    expect(lobby.stateFor(id).game!.round.current).toBe(seat);
    vi.advanceTimersByTime(300);
    expect(lobby.stateFor(id).game!.round.current).toBe(1 - seat);
  });

  it('bots take their turn after a short pause, with no countdown shown', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    lobby.setSettings(ana, { fillWithBots: true });
    lobby.start(ana);
    // let the table go round until it is a bot's turn
    while (lobby.stateFor(ana).game!.round.current === 0) playTurn(lobby, [ana]);
    const bot = lobby.stateFor(ana).game!.round.current;
    expect(lobby.stateFor(ana).turnEndsAt).toBeNull();
    vi.advanceTimersByTime(900);
    expect(lobby.stateFor(ana).game!.round.current).toBe(bot);
    vi.advanceTimersByTime(200);
    expect(lobby.stateFor(ana).game!.round.current).not.toBe(bot);
  });
});

describe('dropping out', () => {
  it('a dropped connection keeps the seat; the clock plays for them until they are back', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.setConnected(ben, false);
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ name: 'Ben', connected: false });
    expect(lobby.emptyFor()).toBe(0);
    lobby.setConnected(ana, false);
    vi.advanceTimersByTime(60_000);
    expect(lobby.emptyFor()).toBe(60_000);
    expect(lobby.abandoned).toBe(false);
    // the game went on by timeout moves meanwhile (the two 30-second first turns in a minute)
    expect(lobby.stateFor(ana).game!.round.turn).toBe(2);
    lobby.setConnected(ben, true);
    lobby.setConnected(ben, true);
    expect(lobby.emptyFor()).toBe(0);
    expect(lobby.stateFor(ana).members[1]!.connected).toBe(true);
  });

  it('in a 1v1, a player who left for good: the other is asked at once, and the game waits for the answer', () => {
    const { lobby, ana, ben } = startedGame({ awayDelayMs: 1000 });
    lobby.leave(ben);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: false, forGood: true });
    expect(lobby.memberIds()).toEqual([ana]);
    expect(() => lobby.act(ben, { type: 'draw', source: 'middle' })).toThrow(/not in this lobby/);
    // nothing moves while Ana decides, and she has to decide first
    const before = lobby.stateFor(ana).game;
    vi.advanceTimersByTime(30_000);
    expect(lobby.stateFor(ana).game).toEqual(before);
    expect(lobby.stateFor(ana).turnEndsAt).toBeNull();
    expect(() => lobby.act(ana, { type: 'draw', source: 'middle' })).toThrow(/Choose first/);
  });

  it("a player whose app goes away keeps their seat for 30 seconds and their own clock; back in time, it's as if they never went", () => {
    const { lobby, ana, ben, ids } = startedGame({ awayDelayMs: 1000 });
    while (lobby.stateFor(ana).game!.round.current !== 1) playTurn(lobby, ids);
    const ends = lobby.stateFor(ana).turnEndsAt!;
    lobby.setConnected(ben, false);
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ connected: false, awayUntil: Date.now() + 30_000 });
    // what his "Go back to your game" counts down; nothing for the one still here, or a stranger
    expect(lobby.waitsFor(ben)).toBe(30_000);
    expect(lobby.waitsFor(ana)).toBeNull();
    expect(lobby.waitsFor('nobody')).toBeNull();
    // his turn is not played for him quickly: it keeps its clock
    expect(lobby.stateFor(ana).turnEndsAt).toBe(ends);
    vi.advanceTimersByTime(25_000);
    expect(lobby.waitsFor(ben)).toBe(5_000);
    expect(lobby.stateFor(ana).game!.round.current).toBe(1);
    lobby.setConnected(ben, true);
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ connected: true, awayUntil: null });
    expect(lobby.waitsFor(ben)).toBeNull();
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    playTurn(lobby, ids);
    expect(lobby.stateFor(ana).game!.round.current).toBe(0);
    // and the seconds that were running do not catch up with him later
    vi.advanceTimersByTime(40_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
  });

  it('in a 1v1, a player away for 30 seconds: the other is asked; if he comes back first, the game goes on', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.setConnected(ben, false);
    vi.advanceTimersByTime(29_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(lobby.stateFor(ana).opponentLeft).toEqual({
      name: 'Ben',
      chatId: expect.any(String),
      ended: false,
      forGood: false,
    });
    expect(lobby.stateFor(ana).turnEndsAt).toBeNull();
    // the 30 seconds are over: no countdown any more, but the seat is still his until Ana chooses
    expect(lobby.waitsFor(ben)).toBeNull();
    expect(lobby.has(ben)).toBe(true);
    lobby.setConnected(ben, true);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.stateFor(ana).turnEndsAt).not.toBeNull();
    expect(() => lobby.leftChoice(ana, 'end')).toThrow(/Nobody has left/);
  });

  it('the one still here ends the game and wins; the one who went cannot come back to it', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.setConnected(ben, false);
    vi.advanceTimersByTime(30_000);
    expect(() => lobby.leftChoice(ana, 'later')).toThrow(/end the game or to play on/);
    lobby.leftChoice(ana, 'end');
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: true });
    expect(() => lobby.setConnected(ben, true)).toThrow(/not in this lobby/);
    expect(lobby.memberIds()).toEqual([ana]);
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ ended: true });
    // the host takes the table back to the lobby
    lobby.next(ana);
    expect(lobby.stateFor(ana)).toMatchObject({ game: null, opponentLeft: null });
    expect(lobby.stateFor(ana).members.map((m) => m.name)).toEqual(['Ana']);
  });

  it('or plays on against a bot in the empty seat', () => {
    const { lobby, ana, ben } = startedGame({ botDelayMs: [1000, 1000] });
    lobby.leave(ben);
    lobby.leftChoice(ana, 'bot');
    const state = lobby.stateFor(ana);
    expect(state.opponentLeft).toBeNull();
    expect(state.members[1]).toMatchObject({ name: 'Ben', bot: true, connected: true });
    expect(() => lobby.leftChoice(ana, 'bot')).toThrow(/Nobody has left/);
    // the bot plays Ben's turns
    const ids = [ana, ana];
    while (lobby.stateFor(ana).game!.round.current !== 0) vi.advanceTimersByTime(1_000);
    playTurn(lobby, ids);
    expect(lobby.stateFor(ana).game!.round.current).toBe(1);
    vi.advanceTimersByTime(1_000);
    expect(lobby.stateFor(ana).game!.round.current).toBe(0);
  });

  it('with no answer for a minute (an older app cannot ask), the game plays on with a bot', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.leave(ben);
    vi.advanceTimersByTime(59_000);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ ended: false });
    vi.advanceTimersByTime(1_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ name: 'Ben', bot: true });
    expect(lobby.stateFor(ana).game!.status).toBe('playing');
  });

  it('at a table of three, a player away for 30 seconds is played for at once; nobody is asked', () => {
    const { lobby } = makeLobby({ awayDelayMs: 1000 });
    const ids = ['Ana', 'Ben', 'Cem'].map((n) => lobby.join(n));
    lobby.start(ids[0]!);
    const [ana, ben] = ids as [string, string, string];
    while (lobby.stateFor(ana).game!.round.current !== 0) playTurn(lobby, ids);
    lobby.setConnected(ben, false);
    playTurn(lobby, ids);
    // within his 30 seconds, his turn has its clock
    expect(lobby.stateFor(ana).game!.round.current).toBe(1);
    expect(lobby.stateFor(ana).turnEndsAt).not.toBeNull();
    vi.advanceTimersByTime(30_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    // then it is played for him at once, and the game goes on
    vi.advanceTimersByTime(1_100);
    expect(lobby.stateFor(ana).game!.round.current).toBe(2);
  });

  it('Leave in the middle of a game: the seat waits 30 seconds, and back in time the game goes on', () => {
    const { lobby, ana, ben, ids } = startedGame({ awayDelayMs: 1000 });
    expect(lobby.stepAway(ben)).toBe(true);
    // for Ana it is as if his app had been closed: she sees until when his seat waits, and is asked nothing
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ connected: false, awayUntil: Date.now() + 30_000 });
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.waitsFor(ben)).toBe(30_000);
    expect(lobby.has(ben)).toBe(true);
    vi.advanceTimersByTime(29_000);
    lobby.setConnected(ben, true);
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ connected: true, awayUntil: null });
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.stateFor(ben).game!.status).toBe('playing');
    playTurn(lobby, ids);

    // leaving again is leaving again; and closing the app after that changes nothing about it
    lobby.stepAway(ben);
    expect(lobby.waitsFor(ben)).toBe(30_000);
    lobby.setConnected(ben, true);
    lobby.setConnected(ben, false);
    vi.advanceTimersByTime(30_000);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ ended: false, forGood: false });
    expect(lobby.has(ben)).toBe(true);
  });

  it('Leave, and not back within 30 seconds: gone for good, and in a 1v1 the other player is asked', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.stepAway(ben);
    vi.advanceTimersByTime(29_999);
    expect(lobby.has(ben)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(lobby.has(ben)).toBe(false);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: false, forGood: true });
    expect(() => lobby.setConnected(ben, true)).toThrow(/not in this lobby/);
    lobby.leftChoice(ana, 'bot');
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ name: 'Ben', bot: true });
  });

  it('Leave at a table of three: 30 seconds on the normal clock, then played for at once; the leader is passed on then', () => {
    const { lobby } = makeLobby({ awayDelayMs: 1000 });
    const ids = ['Ana', 'Ben', 'Cem'].map((n) => lobby.join(n));
    const [ana, ben] = ids as [string, string, string];
    lobby.start(ana);
    lobby.stepAway(ana);
    expect(lobby.stateFor(ben).members[0]).toMatchObject({ host: true, connected: false });
    vi.advanceTimersByTime(30_000);
    expect(lobby.has(ana)).toBe(false);
    expect(lobby.stateFor(ben).opponentLeft).toBeNull();
    expect(lobby.stateFor(ben).members[1]).toMatchObject({ host: true });
    while (lobby.stateFor(ben).game!.round.current !== 0) playTurn(lobby, ids);
    expect(lobby.stateFor(ben).turnEndsAt).toBeNull();
    vi.advanceTimersByTime(1_100);
    expect(lobby.stateFor(ben).game!.round.current).toBe(1);
  });

  it('before a game Leave is leaving at once; with nobody left at the table, it is thrown away', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    expect(lobby.stepAway(ben)).toBe(false);
    expect(lobby.stateFor(ana).members).toHaveLength(1);
    // alone against bots: the seat waits, and then the table goes
    lobby.setSettings(ana, { fillWithBots: true });
    lobby.start(ana);
    expect(lobby.stepAway(ana)).toBe(true);
    expect(lobby.abandoned).toBe(false);
    vi.advanceTimersByTime(30_000);
    expect(lobby.abandoned).toBe(true);
  });

  it('both players of a 1v1 go: whoever comes back after the other is gone is asked then', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.stepAway(ben);
    vi.advanceTimersByTime(10_000);
    lobby.stepAway(ana);
    vi.advanceTimersByTime(25_000); // Ben's 30 seconds ran out with nobody to ask; Ana's have not
    expect(lobby.has(ben)).toBe(false);
    expect(lobby.has(ana)).toBe(true);
    lobby.setConnected(ana, true);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: false, forGood: true });
    lobby.leftChoice(ana, 'end');
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ ended: true });

    // the same with two closed apps, where the first one can still come back
    const two = startedGame();
    two.lobby.setConnected(two.ben, false);
    two.lobby.setConnected(two.ana, false);
    vi.advanceTimersByTime(45_000);
    two.lobby.setConnected(two.ana, true);
    expect(two.lobby.stateFor(two.ana).opponentLeft).toMatchObject({ ended: false, forGood: false });
    two.lobby.setConnected(two.ben, true);
    expect(two.lobby.stateFor(two.ana).opponentLeft).toBeNull();
  });

  it('once the match is over, a player who goes is just gone: nobody is asked to end it or to play on', () => {
    const { lobby, ana, ben, ids } = startedGame();
    const over = () => lobby.stateFor(ana).game!.status === 'matchOver';
    for (let i = 0; i < 6000 && !over(); i++) {
      if (lobby.stateFor(ana).game!.status === 'playing') playTurn(lobby, ids);
      else vi.advanceTimersByTime(1_000);
    }
    expect(over()).toBe(true);
    expect(lobby.stepAway(ben)).toBe(false);
    expect(lobby.has(ben)).toBe(false);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    vi.advanceTimersByTime(120_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ name: 'Ben', bot: false });

    // the same when the app is closed over the results, or somebody left as the match was ending
    const two = startedGame();
    for (let i = 0; i < 6000 && two.lobby.stateFor(two.ana).game!.status !== 'matchOver'; i++) {
      const { game } = two.lobby.stateFor(two.ana);
      if (game!.status === 'playing' && game!.round.middleCount === 1) two.lobby.stepAway(two.ben);
      if (game!.status === 'playing') playTurn(two.lobby, two.ids);
      else vi.advanceTimersByTime(1_000);
    }
    two.lobby.setConnected(two.ana, false);
    two.lobby.setConnected(two.ana, true);
    vi.advanceTimersByTime(30_000);
    expect(two.lobby.stateFor(two.ana).opponentLeft).toBeNull();
    expect(two.lobby.has(two.ben)).toBe(false);
  });

  it('with nobody connected at the table, the game does not race on: it keeps the normal clock', () => {
    const { lobby, ana, ben } = startedGame({ awayDelayMs: 1000 });
    lobby.setConnected(ana, false);
    lobby.setConnected(ben, false);
    const first = lobby.stateFor(ana).game!.round.turn;
    vi.advanceTimersByTime(29_000);
    expect(lobby.stateFor(ana).game!.round.turn).toBe(first);
    vi.advanceTimersByTime(1_100);
    expect(lobby.stateFor(ana).game!.round.turn).toBe(first + 1);
    // and the next turn has the full clock too
    vi.advanceTimersByTime(28_000);
    expect(lobby.stateFor(ana).game!.round.turn).toBe(first + 1);
  });

  it('when the host leaves a game, the next player becomes the host; when all leave, the lobby is done', () => {
    const { lobby, ana, ben } = startedGame();
    lobby.leave(ana);
    expect(lobby.stateFor(ben).members.map((m) => m.host)).toEqual([false, true]);
    expect(lobby.abandoned).toBe(false);
    lobby.leave(ben);
    expect(lobby.abandoned).toBe(true);
  });
});

describe('rounds and the end of the match', () => {
  /** One player and three bots; the player never moves, so the clock plays for them. */
  function soloMatch(rounds: 1 | 3) {
    const made = makeLobby({ nextRoundDelayMs: 12_000 });
    const ana = made.lobby.join('Ana');
    made.lobby.setSettings(ana, { fillWithBots: true, rounds });
    made.lobby.start(ana);
    const status = () => made.lobby.stateFor(ana).game?.status;
    const runUntil = (wanted: string) => {
      for (let i = 0; i < 4000 && status() !== wanted; i++) vi.advanceTimersByTime(1_000);
      expect(status()).toBe(wanted);
    };
    return { ...made, ana, status, runUntil };
  }

  it('after a round the results stay up, then the next round starts by itself', () => {
    const { lobby, ana, runUntil } = soloMatch(3);
    runUntil('roundOver');
    const state = lobby.stateFor(ana);
    expect(state.nextRoundAt).toBe(Date.now() + 12_000);
    expect(state.turnEndsAt).toBeNull();
    // every rack is shown with the results
    expect(state.game!.players.every((p) => p.groups !== null)).toBe(true);
    expect(() => lobby.act(ana, { type: 'draw', source: 'middle' })).toThrow(LobbyError);
    vi.advanceTimersByTime(12_100);
    const next = lobby.stateFor(ana);
    expect(next.game!.status).toBe('playing');
    expect(next.game!.round.number).toBe(2);
    expect(next.nextRoundAt).toBeNull();
  });

  it('the host can start the next round at once; nobody else can', () => {
    const made = makeLobby();
    const ana = made.lobby.join('Ana');
    const ben = made.lobby.join('Ben');
    made.lobby.setSettings(ana, { rounds: 3 });
    made.lobby.start(ana);
    expect(() => made.lobby.next(ana)).toThrow(/still being played/);
    for (let i = 0; i < 4000 && made.lobby.stateFor(ana).game!.status === 'playing'; i++) vi.advanceTimersByTime(1_000);
    expect(made.lobby.stateFor(ana).game!.status).toBe('roundOver');
    expect(() => made.lobby.next(ben)).toThrow(/Only the player who created/);
    made.lobby.next(ana);
    expect(made.lobby.stateFor(ben).game!.round.number).toBe(2);
    // the timer that would have started the round was cancelled: it does not skip a round later
    vi.advanceTimersByTime(13_000);
    expect(made.lobby.stateFor(ben).game!.round.number).toBe(2);
  });

  it('after the match the host takes everyone back to the lobby, without the bots', () => {
    const { lobby, ana, runUntil } = soloMatch(1);
    runUntil('matchOver');
    const over = lobby.stateFor(ana);
    expect(over.game!.matchWinners.length).toBeGreaterThan(0);
    expect(over.nextRoundAt).toBeNull();
    expect(over.turnEndsAt).toBeNull();
    lobby.next(ana);
    const back = lobby.stateFor(ana);
    expect(back.game).toBeNull();
    expect(back.members).toEqual([
      {
        name: 'Ana',
        bot: false,
        connected: true,
        host: true,
        avatarUrl: null,
        publicId: null,
        chatId: expect.any(String),
        awayUntil: null,
        look: null,
      },
    ]);
    // and a new game can start
    lobby.start(ana);
    expect(lobby.stateFor(ana).game!.status).toBe('playing');
  });

  /** Players with nobody moving, so the clock plays every turn, until their one-round match is over. */
  function overMatch(names: string[], settings: { rounds?: 1 | 3 | 5; fillWithBots?: boolean } = {}) {
    const made = makeLobby({ nextRoundDelayMs: 12_000 });
    const ids = names.map((name) => made.lobby.join(name));
    made.lobby.setSettings(ids[0]!, { rounds: 1, ...settings });
    made.lobby.start(ids[0]!);
    for (let i = 0; i < 6000 && made.lobby.stateFor(ids[0]!).game!.status !== 'matchOver'; i++) {
      vi.advanceTimersByTime(1_000);
    }
    expect(made.lobby.stateFor(ids[0]!).game!.status).toBe('matchOver');
    const chat = (id: string) => made.lobby.stateFor(id).members[made.lobby.stateFor(id).you]!.chatId;
    return { ...made, ids, chat };
  }

  it('after the match everyone may ask for a rematch: 1/2, and the last one starts a new match with the same options', () => {
    const { lobby, ids, chat } = overMatch(['Ana', 'Ben']);
    const [ana, ben] = ids as [string, string];
    expect(lobby.over).toBe(true);
    expect(lobby.stateFor(ben).rematch).toEqual([]);
    // Ben asks first (not only the leader may); asking twice counts once
    lobby.rematch(ben);
    lobby.rematch(ben);
    const asked = lobby.stateFor(ana);
    expect(asked.rematch).toEqual([chat(ben)]);
    expect(asked.game!.status).toBe('matchOver');
    lobby.rematch(ana);
    const again = lobby.stateFor(ana);
    expect(lobby.over).toBe(false);
    expect(again.game!.status).toBe('playing');
    expect(again.game!.round.number).toBe(1);
    expect(again.game!.settings).toMatchObject({ rounds: 1 });
    expect(again.members.map((m) => [m.name, m.bot, m.host])).toEqual([
      ['Ana', false, true],
      ['Ben', false, false],
    ]);
    expect(again.rematch).toEqual([]);
    expect(() => lobby.rematch(ana)).toThrow('The match is not over yet');
  });

  it('a rematch is played by those still here: who went, or whose app closed, is left out', () => {
    const { lobby, ids, chat } = overMatch(['Ana', 'Ben', 'Cem']);
    const [ana, ben, cem] = ids as [string, string, string];
    lobby.rematch(ana);
    lobby.rematch(cem);
    expect(lobby.stateFor(ana).game!.status).toBe('matchOver');
    // Ben's app closes without his asking: Ana and Cem play on, without him
    lobby.setConnected(ben, false);
    const again = lobby.stateFor(ana);
    expect(again.game!.status).toBe('playing');
    expect(again.members.map((m) => m.name)).toEqual(['Ana', 'Cem']);
    expect(lobby.has(ben)).toBe(false);
    expect(lobby.stateFor(cem).members.map((m) => m.chatId)).toEqual([chat(ana), chat(cem)]);
  });

  it('alone with bots a rematch starts at once; alone without them there is nobody to play with', () => {
    const solo = overMatch(['Ana'], { fillWithBots: true });
    solo.lobby.rematch(solo.ids[0]!);
    const again = solo.lobby.stateFor(solo.ids[0]!);
    expect(again.game!.status).toBe('playing');
    expect(again.members.map((m) => m.bot)).toEqual([false, true, true, true]);

    const { lobby, ids } = overMatch(['Ana', 'Ben']);
    lobby.leave(ids[1]!);
    expect(() => lobby.rematch(ids[0]!)).toThrow('You need at least 2 players. Invite a friend, or turn on bots');
    expect(lobby.stateFor(ids[0]!).game!.status).toBe('matchOver');
  });

  it('the leader can still take everyone back to the lobby, which drops the asks for a rematch', () => {
    const { lobby, ids } = overMatch(['Ana', 'Ben']);
    const [ana, ben] = ids as [string, string];
    lobby.rematch(ben);
    lobby.next(ana);
    expect(lobby.stateFor(ben)).toMatchObject({ game: null, rematch: [] });
    expect(() => lobby.rematch(ben)).toThrow('The match is not over yet');
    // a public table has no rematch: Play again finds a new table
    const open = makeLobby({ open: { aceHigh: false } }).lobby;
    const dea = open.join('Dea');
    expect(open.stateFor(dea).rematch).toBeUndefined();
    expect(() => open.rematch(dea)).toThrow('At a public table, play again at a new table');
  });

  it('stops its clocks when it is thrown away', () => {
    const { lobby, ana } = soloMatch(1);
    const turn = lobby.stateFor(ana).game!.round.turn;
    lobby.dispose();
    vi.advanceTimersByTime(120_000);
    expect(lobby.stateFor(ana).game!.round.turn).toBe(turn);
  });
});

describe('the chat', () => {
  function chatLobby() {
    let clock = 1_000;
    const lobby = new Lobby({
      code: 'CHATS',
      rng: seededRng(5),
      scheduler: { now: () => clock, set: () => null, clear: () => undefined },
      newId: (() => {
        let n = 0;
        return () => `secret-id-number-${++n}`;
      })(),
      onChange: () => undefined,
    });
    return { lobby, tick: (ms: number) => (clock += ms) };
  }

  it('every player has a chat id that is not their key to the lobby', () => {
    const { lobby } = chatLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    const members = lobby.stateFor(ana).members;
    expect(new Set(members.map((m) => m.chatId)).size).toBe(2);
    for (const m of members) expect([ana, ben]).not.toContain(m.chatId);
  });

  it('keeps what was said, tidied up, with who said it and from which seat', () => {
    const { lobby } = chatLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.say(ana, lobby.checkSay(ana, '  Good   luck\n everyone  '));
    lobby.say(ben, lobby.checkSay(ben, '👍'));
    const chatIds = lobby.stateFor(ana).members.map((m) => m.chatId);
    expect(lobby.chatHistory()).toEqual([
      { id: 1, from: chatIds[0], seat: 0, name: 'Ana', text: 'Good luck everyone', at: 1_000 },
      { id: 2, from: chatIds[1], seat: 1, name: 'Ben', text: '👍', at: 1_000 },
    ]);
  });

  it('refuses empty and over-long lines, and players who are not here', () => {
    const { lobby } = chatLobby();
    const ana = lobby.join('Ana');
    expect(() => lobby.checkSay(ana, '   ')).toThrow('Type something first');
    expect(() => lobby.checkSay(ana, 42)).toThrow('Type something first');
    expect(() => lobby.checkSay(ana, 'x'.repeat(201))).toThrow(/under 200/);
    expect(lobby.checkSay(ana, '😂'.repeat(200))).toHaveLength(400);
    expect(() => lobby.checkSay('stranger', 'hi')).toThrow(/not in this lobby/);
  });

  it('lets a player say 5 lines in 10 seconds, then asks them to slow down', () => {
    const { lobby, tick } = chatLobby();
    const ana = lobby.join('Ana');
    for (let i = 0; i < 5; i++) lobby.say(ana, lobby.checkSay(ana, `line ${i}`));
    expect(() => lobby.checkSay(ana, 'one more')).toThrow('Slow down a little');
    tick(10_001);
    expect(lobby.checkSay(ana, 'one more')).toBe('one more');
  });

  it('keeps the last 50 lines', () => {
    const { lobby, tick } = chatLobby();
    const ana = lobby.join('Ana');
    for (let i = 0; i < 60; i++) {
      lobby.say(ana, `line ${i}`);
      tick(3_000);
    }
    const history = lobby.chatHistory();
    expect(history).toHaveLength(50);
    expect(history[0]!.text).toBe('line 10');
    expect(history.at(-1)!.id).toBe(60);
  });

  it('tells a report who a chat id belongs to, and the last 20 things they said', () => {
    const { lobby, tick } = chatLobby();
    const account = { userId: 'user-ben', username: 'BenM', publicId: '22222222', avatarUrl: null };
    const ana = lobby.join('Ana');
    const ben = lobby.join('', account);
    for (let i = 0; i < 25; i++) {
      lobby.say(ben, `ben ${i}`);
      lobby.say(ana, `ana ${i}`);
      tick(3_000);
    }
    const [anaChat, benChat] = lobby.stateFor(ana).members.map((m) => m.chatId);
    const author = lobby.chatAuthor(benChat!);
    expect(author.account).toEqual(account);
    expect(author.said).toHaveLength(20);
    expect(author.said[0]).toBe('ben 5');
    expect(lobby.chatAuthor(anaChat!).account).toBeNull();
    expect(() => lobby.chatAuthor('nobody')).toThrow(/not at this table/);
  });
});

describe('a public table (Play online)', () => {
  const open = (aceHigh = false) => makeLobby({ open: { aceHigh }, matchWaitMs: 30_000 });

  it('has no leader, one round, no bots, and the 12-13-1 choice its players made', () => {
    const { lobby } = open(true);
    const ana = lobby.join('Ana');
    const state = lobby.stateFor(ana);
    expect(state).toMatchObject({ kind: 'public', settings: { aceHigh: true, rounds: 1, fillWithBots: false } });
    // alone, there is no clock yet
    expect(state.startsAt).toBeNull();
    expect(state.members[0]!.host).toBe(false);
    // nobody changes the options, and alone nobody can ask to start
    expect(() => lobby.setSettings(ana, { rounds: 3 })).toThrow('This table starts by itself');
    expect(() => lobby.start(ana)).toThrow('Wait until somebody else sits down');
    expect(state.startVotes).toEqual([]);
    expect(() => lobby.checkInvite(ana, '00000000-0000-0000-0000-000000000000')).toThrow('This table starts by itself');
    // a friends' lobby says what it is too, and has no votes to start (its leader starts it)
    const friends = makeLobby().lobby;
    const host = friends.stateFor(friends.join('Ana'));
    expect(host).toMatchObject({ kind: 'friends', startsAt: null });
    expect(host.startVotes).toBeUndefined();
  });

  it('the players there can start sooner: each asks, it shows 1/3 and 2/3, and the last one starts it', () => {
    const { lobby } = open();
    const [ana, ben, cem] = ['Ana', 'Ben', 'Cem'].map((name) => lobby.join(name)) as [string, string, string];
    const chat = (id: string) => lobby.stateFor(id).members[lobby.stateFor(id).you]!.chatId;
    lobby.start(ana);
    expect(lobby.stateFor(ben)).toMatchObject({ game: null, startVotes: [chat(ana)] });
    // asking twice counts once
    lobby.start(ana);
    lobby.start(cem);
    expect(lobby.stateFor(ben).startVotes).toEqual([chat(ana), chat(cem)]);
    expect(lobby.stateFor(ben).game).toBeNull();
    lobby.start(ben);
    const state = lobby.stateFor(ben);
    expect(state.game).not.toBeNull();
    expect(state.game!.players).toHaveLength(3);
    expect(state).toMatchObject({ startsAt: null, startVotes: [] });
    expect(() => lobby.start(ana)).toThrow('This game has already started');
  });

  it('somebody who sits down after the others asked has a say too; one who leaves no longer counts', () => {
    const { lobby } = open();
    const [ana, ben] = ['Ana', 'Ben'].map((name) => lobby.join(name)) as [string, string];
    lobby.start(ana);
    const cem = lobby.join('Cem');
    lobby.start(ben);
    expect(lobby.stateFor(ana).game).toBeNull();
    // Cem, the one who has not asked, goes: everyone left has asked
    lobby.leave(cem);
    expect(lobby.stateFor(ana).game!.players).toHaveLength(2);
  });

  it('a player whose app dropped does not hold the others up, and a lone player left asking does not start', () => {
    const { lobby } = open();
    const [ana, ben, cem] = ['Ana', 'Ben', 'Cem'].map((name) => lobby.join(name)) as [string, string, string];
    lobby.start(ana);
    lobby.start(ben);
    lobby.setConnected(cem, false);
    const state = lobby.stateFor(ana);
    expect(state.game).not.toBeNull();
    // Cem was not there: he lost his seat, as at any public table that starts
    expect(state.members.map((m) => m.name)).toEqual(['Ana', 'Ben']);

    const other = open().lobby;
    const [dea, eli] = ['Dea', 'Eli'].map((name) => other.join(name)) as [string, string];
    other.start(dea);
    other.leave(eli);
    expect(other.stateFor(dea)).toMatchObject({ game: null, startsAt: null });
  });

  it('starts the moment a fourth player sits down', () => {
    const { lobby } = open();
    const ids = ['Ana', 'Ben', 'Cem'].map((name) => lobby.join(name));
    expect(lobby.stateFor(ids[0]!).game).toBeNull();
    const dua = lobby.join('Dua');
    const state = lobby.stateFor(dua);
    expect(state.game).not.toBeNull();
    expect(state.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Ben', false],
      ['Cem', false],
      ['Dua', false],
    ]);
    expect(state.startsAt).toBeNull();
    expect(() => lobby.join('Eda')).toThrow('This game has already started');
  });

  it('after 30 seconds starts with the players who are there, if there are at least two: never with bots', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    lobby.join('Ben');
    vi.advanceTimersByTime(29_999);
    expect(lobby.stateFor(ana).game).toBeNull();
    vi.advanceTimersByTime(1);
    const state = lobby.stateFor(ana);
    expect(state.game).not.toBeNull();
    expect(state.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Ben', false],
    ]);
    expect(state.game!.players).toHaveLength(2);
    expect(state.game!.settings.rounds).toBe(1);
  });

  it('a player alone never starts; when somebody comes, the 30 seconds start then, so others can still sit down', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    vi.advanceTimersByTime(5 * 60_000);
    expect(lobby.stateFor(ana)).toMatchObject({ game: null, startsAt: null });
    // Ben comes after five minutes: the game does not start at once
    lobby.join('Ben');
    expect(lobby.stateFor(ana)).toMatchObject({ game: null, startsAt: Date.now() + 30_000 });
    vi.advanceTimersByTime(20_000);
    // Cem sits down in time; the clock goes on, it does not start over
    lobby.join('Cem');
    expect(lobby.stateFor(ana)).toMatchObject({ game: null, startsAt: Date.now() + 10_000 });
    vi.advanceTimersByTime(9_999);
    expect(lobby.stateFor(ana).game).toBeNull();
    vi.advanceTimersByTime(1);
    expect(lobby.stateFor(ana).game).not.toBeNull();
    expect(lobby.stateFor(ana).members.map((m) => m.name)).toEqual(['Ana', 'Ben', 'Cem']);
  });

  it('a fourth player starts the game at once, however much time is left', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    lobby.join('Ben');
    lobby.join('Cem');
    vi.advanceTimersByTime(3_000);
    lobby.join('Dua');
    expect(lobby.stateFor(ana).game).not.toBeNull();
  });

  it('players whose app dropped before the start lose their seat; one who comes back in time keeps it', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    const cem = lobby.join('Cem');
    lobby.setConnected(ben, false);
    lobby.setConnected(cem, false);
    lobby.setConnected(cem, true);
    expect(lobby.here).toBe(2);
    vi.advanceTimersByTime(30_000);
    const state = lobby.stateFor(ana);
    expect(state.members.map((m) => m.name)).toEqual(['Ana', 'Cem']);
    expect(lobby.has(ben)).toBe(false);
    expect(() => lobby.stateFor(ben)).toThrow('You are not in this lobby');
  });

  it('the clock stops when the table is down to one player, and starts again from the beginning', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    vi.advanceTimersByTime(25_000);
    lobby.setConnected(ben, false);
    expect(lobby.stateFor(ana).startsAt).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).game).toBeNull();
    lobby.setConnected(ben, true);
    expect(lobby.stateFor(ana).startsAt).toBe(Date.now() + 30_000);
    // and the same when somebody leaves
    const cem = lobby.join('Cem');
    lobby.leave(cem);
    lobby.leave(ben);
    expect(lobby.stateFor(ana)).toMatchObject({ game: null, startsAt: null });
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).game).toBeNull();
  });

  it('a player who leaves before the start frees their seat; the last one out closes the table', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.leave(ben);
    expect(lobby.size).toBe(1);
    lobby.leave(ana);
    expect(lobby.abandoned).toBe(true);
    lobby.dispose();
    // its clock is stopped: nothing starts later
    vi.advanceTimersByTime(60_000);
  });

  it('after its one round the match is over, and does not go on by itself', () => {
    const { lobby } = open();
    const ids = ['Ana', 'Ben', 'Cem', 'Dua'].map((name) => lobby.join(name));
    for (let i = 0; i < 400 && lobby.stateFor(ids[0]!).game!.status === 'playing'; i++) vi.advanceTimersByTime(20_000);
    expect(lobby.stateFor(ids[0]!).game!.status).toBe('matchOver');
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ids[0]!)).toMatchObject({ nextRoundAt: null, game: { status: 'matchOver' } });
    expect(() => lobby.next(ids[0]!)).toThrow('This table starts by itself');
  });
});

describe('the design of the tiles (a round is drawn in the starting player’s design)', () => {
  const ana = { userId: 'user-ana', username: 'AnaK', publicId: '11111111', avatarUrl: null };
  const ben = { userId: 'user-ben', username: 'BenM', publicId: '22222222', avatarUrl: null };

  it('is Classic outside a game; in a game, the starting player’s, the same for everyone', () => {
    const { lobby } = makeLobby();
    const a = lobby.join('', ana, 'kosovo');
    const b = lobby.join('', ben, 'royalGold');
    expect(lobby.stateFor(a).theme).toBe('classic');
    lobby.start(a);
    const starter = lobby.stateFor(a).game!.round.starter;
    const expected = starter === 0 ? 'kosovo' : 'royalGold';
    expect(lobby.stateFor(a).theme).toBe(expected);
    expect(lobby.stateFor(b).theme).toBe(expected);
  });

  it('a guest’s design, a bot’s turn to start or an unknown design is Classic', () => {
    const guests = makeLobby().lobby;
    const g1 = guests.join('Ana', undefined, 'obsidian');
    guests.join('Ben', undefined, 'eagle');
    guests.start(g1);
    expect(guests.stateFor(g1).theme).toBe('classic');

    const odd = makeLobby().lobby;
    const a = odd.join('', ana, 'paper-crown');
    odd.join('', ben, 'nonsense');
    odd.start(a);
    expect(odd.stateFor(a).theme).toBe('classic');

    const withBots = makeLobby().lobby;
    const solo = withBots.join('', ana, 'blackGold');
    withBots.setSettings(solo, { fillWithBots: true });
    withBots.start(solo);
    const state = withBots.stateFor(solo);
    expect(state.theme).toBe(state.game!.round.starter === 0 ? 'blackGold' : 'classic');
  });

  it('a change of mind during the round waits for the next round', () => {
    const { lobby } = makeLobby();
    const a = lobby.join('', ana, 'kosovo');
    const b = lobby.join('', ben, 'kosovo');
    lobby.setSettings(a, { rounds: 3 });
    lobby.start(a);
    expect(lobby.stateFor(a).theme).toBe('kosovo');
    lobby.equip(a, 'eagle');
    lobby.equip(b, 'eagle');
    expect(lobby.stateFor(b).theme).toBe('kosovo');
    for (let i = 0; i < 400 && lobby.stateFor(a).game!.status === 'playing'; i++) vi.advanceTimersByTime(20_000);
    expect(lobby.stateFor(a).game!.status).toBe('roundOver');
    expect(lobby.stateFor(a).theme).toBe('kosovo');
    lobby.next(a);
    expect(lobby.stateFor(a).game!.round.number).toBe(2);
    expect(lobby.stateFor(a).theme).toBe('eagle');
    expect(lobby.stateFor(b).theme).toBe('eagle');
    expect(() => lobby.equip('somebody-else', 'eagle')).toThrow('You are not in this lobby');
  });
});
