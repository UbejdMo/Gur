import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TURN_SECONDS, seededRng } from '@gur/pishpirik';
import { LobbyError, realScheduler } from '../src/lobby';
import { PishpirikLobbies } from '../src/pishpirik/lobbies';
import { DEFAULT_LOBBY_SETTINGS, PishpirikLobby } from '../src/pishpirik/lobby';
import type { PishpirikLobbyConfig } from '../src/pishpirik/lobby';

/** A Pishpirik lobby on fake time, with a counter for how often it told its players something changed. */
function makeLobby(config: Partial<PishpirikLobbyConfig> = {}) {
  let ids = 0;
  const seen = { changes: 0 };
  const lobby = new PishpirikLobby({
    code: 'PQRST',
    rng: seededRng(7),
    scheduler: realScheduler,
    newId: () => `id-${++ids}`,
    onChange: () => seen.changes++,
    botDelayMs: [1000, 1000],
    nextRoundDelayMs: 5000,
    ...config,
  });
  return { lobby, seen };
}

/** Two friends in a started 1v1 game. */
function started(config: Partial<PishpirikLobbyConfig> = {}) {
  const made = makeLobby(config);
  const ana = made.lobby.join('Ana');
  const ben = made.lobby.join('Ben');
  made.lobby.start(ana);
  const ids = [ana, ben];
  return { ...made, ana, ben, ids };
}

/** The player whose turn it is plays the first card in their hand. */
function playFirst(lobby: PishpirikLobby, ids: string[]) {
  const seat = lobby.stateFor(ids[0]!).game!.current;
  const id = ids[seat]!;
  lobby.play(id, lobby.stateFor(id).game!.hand[0]);
}

const refusal = (run: () => unknown) => {
  try {
    run();
  } catch (e) {
    expect(e).toBeInstanceOf(LobbyError);
    return (e as Error).message;
  }
  throw new Error('It was not refused');
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('a Pishpirik lobby: who is here', () => {
  it('the first player is the host; everyone sees who is here and the default options', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('  Ben ');
    const state = lobby.stateFor(ben);
    expect(state).toMatchObject({ code: 'PQRST', kind: 'friends', you: 1, game: null, turnEndsAt: null });
    expect(state.members.map((m) => [m.name, m.host])).toEqual([
      ['Ana', true],
      ['Ben', false],
    ]);
    expect(state.settings).toEqual(DEFAULT_LOBBY_SETTINGS);
    expect(lobby.memberIds()).toEqual([ana, ben]);
    expect(lobby.has(ana)).toBe(true);
    expect(lobby.has('nobody')).toBe(false);
  });

  it('two players never share a name, a lobby holds four, and a started game takes nobody new', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    lobby.join('ana');
    lobby.join('Ana');
    expect(lobby.stateFor(ana).members.map((m) => m.name)).toEqual(['Ana', 'ana 2', 'Ana 3']);
    lobby.join('Dea');
    expect(refusal(() => lobby.join('Eli'))).toBe('This lobby is full');
    lobby.setSettings(ana, { mode: 'four' });
    lobby.start(ana);
    expect(refusal(() => lobby.join('Eli'))).toBe('This game has already started');
  });

  it('a signed-in player goes by their profile and can find their own seat again', () => {
    const { lobby } = makeLobby();
    const account = { userId: 'u-1', username: 'Drita', publicId: '12345678', avatarUrl: 'https://x/a.png' };
    const id = lobby.join('whatever', account);
    expect(lobby.stateFor(id).members[0]).toMatchObject({ name: 'Drita', avatarUrl: 'https://x/a.png' });
    expect(lobby.seatOfAccount('u-1')).toBe(id);
    expect(lobby.seatOfAccount('u-2')).toBeNull();
  });

  it('leaving before the game frees the seat and passes on the host; an empty lobby is abandoned', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.leave(ana);
    expect(lobby.stateFor(ben).members).toHaveLength(1);
    expect(lobby.stateFor(ben).members[0]!.host).toBe(true);
    expect(refusal(() => lobby.stateFor(ana))).toBe('You are not in this lobby');
    lobby.leave(ben);
    expect(lobby.abandoned).toBe(true);
  });

  it('knows how long nobody has been connected', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    expect(lobby.emptyFor()).toBe(0);
    lobby.setConnected(ana, false);
    lobby.setConnected(ana, false);
    vi.advanceTimersByTime(3000);
    expect(lobby.emptyFor()).toBe(3000);
    lobby.setConnected(ana, true);
    expect(lobby.emptyFor()).toBe(0);
  });
});

describe('a Pishpirik lobby: before the game', () => {
  it('only the host changes the options, and only to real ones', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.setSettings(ana, {
      mode: 'teams',
      target: 151,
      lastCardPishpirik: false,
      rrezimi: false,
      fillWithBots: true,
    });
    expect(lobby.stateFor(ben).settings).toEqual({
      mode: 'teams',
      target: 151,
      lastCardPishpirik: false,
      rrezimi: false,
      fillWithBots: true,
    });
    expect(refusal(() => lobby.setSettings(ben, { target: 101 }))).toBe(
      'Only the player who created the lobby can do that',
    );
    for (const bad of [{ mode: 'five' }, { target: 100 }, { rrezimi: 'yes' }, null] as never[]) {
      expect(refusal(() => lobby.setSettings(ana, bad))).toBe('That option is not valid');
    }
  });

  it('the mode decides how many play: too many is refused, too few needs bots', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    lobby.join('Ben');
    lobby.join('Cen');
    expect(refusal(() => lobby.start(ana))).toBe('Too many players for this mode. Choose a bigger one');
    lobby.setSettings(ana, { mode: 'four' });
    expect(refusal(() => lobby.start(ana))).toBe('Not enough players for this mode. Invite friends, or turn on bots');
    lobby.setSettings(ana, { fillWithBots: true });
    lobby.start(ana);
    const state = lobby.stateFor(ana);
    expect(state.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Ben', false],
      ['Cen', false],
      ['Bot 1', true],
    ]);
    expect(state.game!.players).toHaveLength(4);
    expect(refusal(() => lobby.start(ana))).toBe('This game has already started');
    expect(refusal(() => lobby.setSettings(ana, { target: 101 }))).toBe('The options cannot change during a game');
  });
});

describe('a Pishpirik lobby: the game', () => {
  it('each player sees only their own hand, never the deck or the other hand', () => {
    const { lobby, ana, ben } = started();
    const a = lobby.stateFor(ana).game!;
    const b = lobby.stateFor(ben).game!;
    expect(a.seat).toBe(0);
    expect(b.seat).toBe(1);
    expect(a.hand).toHaveLength(4);
    expect(a.hand.some((c) => b.hand.includes(c))).toBe(false);
    expect(JSON.stringify(a)).not.toContain('stock"');
    expect(a.players[1]!.cardCount).toBe(4);
  });

  it('plays a card for the player whose turn it is; refuses out of turn, cards you do not have, and nonsense', () => {
    const { lobby, ids } = started();
    const current = lobby.stateFor(ids[0]!).game!.current;
    const mover = ids[current]!;
    const other = ids[1 - current]!;
    const hand = lobby.stateFor(mover).game!.hand;
    expect(refusal(() => lobby.play(other, lobby.stateFor(other).game!.hand[0]))).toBe('It is not your turn');
    const notMine = [...Array(52).keys()].find((c) => !hand.includes(c))!;
    expect(refusal(() => lobby.play(mover, notMine))).toMatch(/^You do not have /);
    for (const bad of [-1, 52, 1.5, '7', null]) {
      expect(refusal(() => lobby.play(mover, bad))).toBe('That move is not valid');
    }
    lobby.play(mover, hand[0]);
    expect(lobby.stateFor(mover).game!.hand).toHaveLength(3);
    expect(lobby.stateFor(other).game!.lastPlay!.card).toBe(hand[0]);
  });

  it('refuses moves before the game, and from players who are not here', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    expect(refusal(() => lobby.play(ana, 1))).toBe('The game has not started yet');
    expect(refusal(() => lobby.showHidden(ana))).toBe('The game has not started yet');
    expect(refusal(() => lobby.play('nobody', 1))).toBe('You are not in this lobby');
  });

  it('only the player who took the hidden cards can show them', () => {
    const { lobby, ids } = started();
    expect(refusal(() => lobby.showHidden(ids[0]!))).toBe('Only the player who took the hidden cards can show them');
    for (let i = 0; i < 60 && !lobby.stateFor(ids[0]!).game!.hidden; i++) playFirst(lobby, ids);
    const hidden = lobby.stateFor(ids[0]!).game!.hidden!;
    expect(hidden).not.toBeNull();
    const taker = ids[hidden.seat]!;
    const other = ids[1 - hidden.seat]!;
    expect(lobby.stateFor(other).game!.hidden!.cards).toBeNull();
    lobby.showHidden(taker);
    expect(lobby.stateFor(other).game!.hidden!.cards).toHaveLength(3);
  });

  it('a player whose time runs out has their best card played for them; the clock starts again each turn', () => {
    const { lobby, ids } = started();
    const before = lobby.stateFor(ids[0]!);
    expect(before.turnEndsAt).toBe(Date.now() + TURN_SECONDS * 1000);
    vi.advanceTimersByTime(TURN_SECONDS * 1000 - 1);
    expect(lobby.stateFor(ids[0]!).game!.lastPlay).toBeNull();
    vi.advanceTimersByTime(1);
    const after = lobby.stateFor(ids[0]!);
    expect(after.game!.lastPlay!.seat).toBe(before.game!.current);
    expect(after.game!.current).not.toBe(before.game!.current);
    expect(after.turnEndsAt).toBe(Date.now() + TURN_SECONDS * 1000);
  });

  it('bots play their own turns', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    lobby.setSettings(ana, { fillWithBots: true });
    lobby.start(ana);
    const game = lobby.stateFor(ana).game!;
    if (game.current === 0) lobby.play(ana, game.hand[0]);
    expect(lobby.stateFor(ana).turnEndsAt).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(lobby.stateFor(ana).game!.current).toBe(0);
    expect(lobby.stateFor(ana).game!.lastPlay!.seat).toBe(1);
  });

  it('rule 15.3: an app that goes away keeps its seat 30 seconds, on its own clock; back in time, as if it never went', () => {
    const { lobby, ids } = started({ awayDelayMs: 500 });
    const current = lobby.stateFor(ids[0]!).game!.current;
    const away = ids[current]!;
    const other = ids[1 - current]!;
    const ends = lobby.stateFor(other).turnEndsAt!;
    lobby.setConnected(away, false);
    expect(lobby.stateFor(other).members[current]).toMatchObject({ connected: false, awayUntil: Date.now() + 30_000 });
    expect(lobby.waitsFor(away)).toBe(30_000); // what their "Go back to your game" counts down
    expect(lobby.waitsFor(other)).toBeNull();
    expect(lobby.stateFor(other).turnEndsAt).toBe(ends);
    vi.advanceTimersByTime(10_000);
    expect(lobby.waitsFor(away)).toBe(20_000);
    expect(lobby.stateFor(other).game!.current).toBe(current); // nothing played for them yet
    lobby.setConnected(away, true);
    expect(lobby.stateFor(other).members[current]).toMatchObject({ connected: true, awayUntil: null });
    expect(lobby.waitsFor(away)).toBeNull();
    lobby.play(away, lobby.stateFor(away).game!.hand[0]);
    expect(lobby.stateFor(other).game!.current).toBe(1 - current);
    vi.advanceTimersByTime(30_000);
    expect(lobby.stateFor(other).opponentLeft).toBeNull();
  });

  it('rule 15.3: Leave keeps the seat 30 seconds as well; back in time the game goes on, and then they are gone for good', () => {
    const { lobby, ana, ben } = started();
    expect(lobby.stepAway(ben)).toBe(true);
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ connected: false, awayUntil: Date.now() + 30_000 });
    vi.advanceTimersByTime(29_000);
    expect(lobby.waitsFor(ben)).toBe(1_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    lobby.setConnected(ben, true);
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ connected: true, awayUntil: null });
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();

    lobby.stepAway(ben);
    vi.advanceTimersByTime(30_000);
    expect(lobby.has(ben)).toBe(false);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: false, forGood: true });
  });

  it('rule 15.4: in a 1v1, gone for 30 seconds, the other chooses; the game waits; back first, it goes on', () => {
    const { lobby, ana, ben } = started();
    lobby.setConnected(ben, false);
    vi.advanceTimersByTime(30_000);
    expect(lobby.stateFor(ana).opponentLeft).toEqual({
      name: 'Ben',
      chatId: expect.any(String),
      ended: false,
      forGood: false,
    });
    expect(lobby.waitsFor(ben)).toBeNull(); // no countdown any more, but the seat is still his
    expect(lobby.has(ben)).toBe(true);
    expect(lobby.stateFor(ana).turnEndsAt).toBeNull();
    const before = lobby.stateFor(ana).game;
    vi.advanceTimersByTime(30_000);
    expect(lobby.stateFor(ana).game).toEqual(before);
    expect(refusal(() => lobby.play(ana, lobby.stateFor(ana).game!.hand[0]))).toMatch(/Choose first/);
    lobby.setConnected(ben, true);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.stateFor(ana).turnEndsAt).not.toBeNull();

    // left for good (an older app's Leave, or Ben sat down at another table): asked at once
    lobby.leave(ben);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: false });
  });

  it('rule 15.4: ending the game wins it and puts on the plis; the one who went cannot come back', () => {
    const { lobby, ana, ben } = started();
    lobby.leave(ben);
    expect(refusal(() => lobby.leftChoice(ana, 'maybe'))).toBe('Choose to end the game or to play on with a bot');
    lobby.leftChoice(ana, 'end');
    expect(lobby.stateFor(ana)).toMatchObject({ opponentLeft: { name: 'Ben', ended: true }, plis: ['Ana'] });
    expect(lobby.has(ben)).toBe(false);
    lobby.next(ana);
    expect(lobby.stateFor(ana)).toMatchObject({ game: null, opponentLeft: null, plis: ['Ana'] });
  });

  it('rule 15.4: or a bot takes the empty seat and the game goes on', () => {
    const { lobby, ana, ben } = started();
    lobby.setConnected(ben, false);
    vi.advanceTimersByTime(30_000);
    lobby.leftChoice(ana, 'bot');
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ name: 'Ben', bot: true });
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.has(ben)).toBe(false);
    for (let i = 0; i < 4; i++) {
      if (lobby.stateFor(ana).game!.current === 0) playFirst(lobby, [ana, ana]);
      else vi.advanceTimersByTime(1_000);
    }
    expect(lobby.stateFor(ana).game!.status).toBe('playing');
  });

  it('rule 15.4: with no answer for a minute, the game plays on with a bot by itself', () => {
    const { lobby, ana, ben } = started();
    lobby.setConnected(ben, false);
    vi.advanceTimersByTime(30_000 + 59_000);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ ended: false });
    vi.advanceTimersByTime(1_000);
    expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    expect(lobby.stateFor(ana).members[1]).toMatchObject({ name: 'Ben', bot: true });
  });

  it('rule 15.4: both of a 1v1 go: whoever comes back once the other is gone is asked then', () => {
    const { lobby, ana, ben } = started();
    lobby.stepAway(ben);
    vi.advanceTimersByTime(10_000);
    lobby.stepAway(ana);
    vi.advanceTimersByTime(25_000);
    expect(lobby.has(ben)).toBe(false);
    lobby.setConnected(ana, true);
    expect(lobby.stateFor(ana).opponentLeft).toMatchObject({ name: 'Ben', ended: false });
  });

  it('rule 15.4: nobody is asked before a game, or once it is over (a short public game after its one round)', () => {
    const waiting = makeLobby().lobby;
    const [first, second] = [waiting.join('Ana'), waiting.join('Ben')];
    expect(waiting.stepAway(second)).toBe(false);
    expect(waiting.stateFor(first).members).toHaveLength(1);

    for (const config of [{}, { open: true, length: 'short' as const }]) {
      const { lobby } = makeLobby(config);
      const [ana, ben] = [lobby.join('Ana'), lobby.join('Ben')] as [string, string];
      if (config.open) vi.advanceTimersByTime(30_000);
      else lobby.start(ana);
      const done = () => {
        const status = lobby.stateFor(ana).game?.status;
        return status === 'over' || (config.open && status === 'roundOver');
      };
      for (let i = 0; i < 20_000 && !done(); i++) {
        if (lobby.stateFor(ana).game!.status === 'playing') playFirst(lobby, [ana, ben]);
        else vi.advanceTimersByTime(1_000);
      }
      expect(done()).toBe(true);
      expect(lobby.over).toBe(true); // nothing to go back to
      expect(lobby.stepAway(ben)).toBe(false);
      expect(lobby.has(ben)).toBe(false);
      vi.advanceTimersByTime(120_000);
      expect(lobby.stateFor(ana).opponentLeft).toBeNull();
    }
  });

  it('rule 15.3: at a table of three, gone for 30 seconds, the game plays on for them; nobody is asked', () => {
    const { lobby } = makeLobby({ awayDelayMs: 500 });
    const ids = ['Ana', 'Ben', 'Cem'].map((n) => lobby.join(n));
    lobby.setSettings(ids[0]!, { mode: 'three' });
    lobby.start(ids[0]!);
    const seatAway = lobby.stateFor(ids[0]!).game!.current;
    const away = ids[seatAway]!;
    const here = ids[(seatAway + 1) % 3]!;
    lobby.setConnected(away, false);
    // within the 30 seconds, their turn keeps its own clock (15 seconds, rule 15.1)
    vi.advanceTimersByTime(10_000);
    expect(lobby.stateFor(here).game!.current).toBe(seatAway);
    vi.advanceTimersByTime(5_000);
    expect(lobby.stateFor(here).game!.current).toBe((seatAway + 1) % 3);
    vi.advanceTimersByTime(15_000);
    expect(lobby.stateFor(here).opponentLeft).toBeNull();
    // past the 30 seconds, the others play on and their turn is played for them at once
    while (lobby.stateFor(here).game!.current !== seatAway) playFirst(lobby, ids);
    expect(lobby.stateFor(here).turnEndsAt).toBeNull();
    vi.advanceTimersByTime(600);
    expect(lobby.stateFor(here).game!.current).toBe((seatAway + 1) % 3);
  });

  it('after a round the results stay up, then the next round deals itself; the host may start it sooner', () => {
    const { lobby, ids, ana, ben } = started();
    expect(refusal(() => lobby.next(ana))).toBe('The round is still being played');
    for (let i = 0; i < 60 && lobby.stateFor(ana).game!.status === 'playing'; i++) playFirst(lobby, ids);
    const over = lobby.stateFor(ana);
    expect(over.game!.status).toBe('roundOver');
    expect(over.nextRoundAt).toBe(Date.now() + 5000);
    expect(refusal(() => lobby.next(ben))).toBe('Only the player who created the lobby can do that');
    vi.advanceTimersByTime(5000);
    expect(lobby.stateFor(ana).game!.roundNumber).toBe(2);
    for (let i = 0; i < 60 && lobby.stateFor(ana).game!.status === 'playing'; i++) playFirst(lobby, ids);
    lobby.next(ana);
    expect(lobby.stateFor(ana).game!.roundNumber).toBe(3);
    expect(lobby.stateFor(ana).nextRoundAt).toBeNull();
  });

  it('plays to the end; then the host takes everybody back to the lobby, bots gone', () => {
    const { lobby } = makeLobby({ botDelayMs: [10, 10], nextRoundDelayMs: 10 });
    const ana = lobby.join('Ana');
    lobby.setSettings(ana, { fillWithBots: true, target: 101 });
    lobby.start(ana);
    for (let i = 0; i < 5000 && lobby.stateFor(ana).game!.status !== 'over'; i++) {
      vi.advanceTimersByTime(TURN_SECONDS * 1000);
    }
    const end = lobby.stateFor(ana);
    expect(end.game!.status).toBe('over');
    expect(end.game!.winners.length).toBeGreaterThan(0);
    lobby.next(ana);
    expect(lobby.stateFor(ana)).toMatchObject({ game: null });
    expect(lobby.stateFor(ana).members.map((m) => m.name)).toEqual(['Ana']);
  });
});

describe('a Pishpirik lobby: the chat', () => {
  it('tidies a line, keeps it, and knows who said what', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    const text = lobby.checkSay(ana, '  hello   there ');
    expect(text).toBe('hello there');
    const line = lobby.say(ana, text);
    expect(line).toMatchObject({ id: 1, seat: 0, name: 'Ana', text: 'hello there' });
    expect(lobby.chatHistory()).toEqual([line]);
    expect(lobby.chatAuthor(line.from)).toEqual({ account: null, said: ['hello there'] });
    expect(refusal(() => lobby.chatAuthor('nobody'))).toBe('That player is not at this table');
  });

  it('refuses nothing, too much, and too fast', () => {
    const { lobby } = makeLobby();
    const ana = lobby.join('Ana');
    expect(refusal(() => lobby.checkSay(ana, '   '))).toBe('Type something first');
    expect(refusal(() => lobby.checkSay(ana, 42))).toBe('Type something first');
    expect(refusal(() => lobby.checkSay(ana, 'x'.repeat(201)))).toBe('Keep it under 200 characters');
    for (let i = 0; i < 5; i++) lobby.say(ana, lobby.checkSay(ana, `line ${i}`));
    expect(refusal(() => lobby.checkSay(ana, 'one more'))).toBe('Slow down a little');
    vi.advanceTimersByTime(10_001);
    expect(lobby.checkSay(ana, 'one more')).toBe('one more');
  });
});

describe('the Pishpirik lobbies', () => {
  it('give every lobby its own code, never one another game uses, and find it however it is typed', () => {
    const taken = new Set<string>();
    let calls = 0;
    const lobbies = new PishpirikLobbies({
      rng: seededRng(1),
      onChange: () => {},
      takenElsewhere: (code) => {
        calls++;
        // the first code it tries is taken by a Gur lobby
        if (calls === 1) {
          taken.add(code);
          return true;
        }
        return false;
      },
    });
    const lobby = lobbies.create();
    expect(taken.has(lobby.code)).toBe(false);
    expect(lobbies.has(lobby.code)).toBe(true);
    expect(lobbies.find(` ${lobby.code.toLowerCase()} `)).toBe(lobby);
    expect(() => lobbies.find('ZZZZZ')).toThrow('No lobby has that code. Check it and try again');
    expect(lobbies.size).toBe(1);
  });

  it('refuse new lobbies when full, and clear out abandoned and long-empty ones', () => {
    const changed: string[] = [];
    const lobbies = new PishpirikLobbies({
      maxLobbies: 2,
      emptyTtlMs: 1000,
      onChange: (l) => changed.push(l.code),
    });
    const first = lobbies.create();
    const ana = first.join('Ana');
    expect(changed).toEqual([first.code]);
    const second = lobbies.create();
    second.join('Ben');
    expect(() => lobbies.create()).toThrow('The server is full right now. Please try again later');
    first.leave(ana); // abandoned: removed at once
    expect(lobbies.size).toBe(1);
    second.setConnected(second.memberIds()[0]!, false);
    vi.advanceTimersByTime(1000);
    lobbies.sweep();
    expect(lobbies.size).toBe(0);
    lobbies.create();
    lobbies.dispose();
    expect(lobbies.size).toBe(0);
  });
});

describe('a public Pishpirik table ("Play online")', () => {
  const open = (config: Partial<PishpirikLobbyConfig> = {}) =>
    makeLobby({ open: true, matchWaitMs: 30_000, ...config });

  it('has no host, takes no options, and a player alone cannot ask to start', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    const state = lobby.stateFor(ana);
    expect(state.kind).toBe('public');
    expect(state.members[0]!.host).toBe(false);
    expect(state.startVotes).toEqual([]);
    for (const run of [() => lobby.setSettings(ana, { target: 151 }), () => lobby.next(ana)]) {
      expect(refusal(run)).toBe('This table starts by itself');
    }
    expect(refusal(() => lobby.start(ana))).toBe('Wait until somebody else sits down');
  });

  it('as in Gur, the players there start sooner: each asks (1/3, 2/3), and the last one starts it', () => {
    const { lobby } = open();
    const [ana, ben, cen] = ['Ana', 'Ben', 'Cen'].map((n) => lobby.join(n)) as [string, string, string];
    const chat = (id: string) => lobby.stateFor(id).members[lobby.stateFor(id).you]!.chatId;
    lobby.start(ana);
    lobby.start(ana);
    expect(lobby.stateFor(cen)).toMatchObject({ game: null, startVotes: [chat(ana)] });
    lobby.start(ben);
    expect(lobby.stateFor(cen).startVotes).toEqual([chat(ana), chat(ben)]);
    // the one who has not asked goes: everyone left has asked, and the two play 1v1
    lobby.leave(cen);
    const state = lobby.stateFor(ana);
    expect(state.game!.settings.mode).toBe('1v1');
    expect(state).toMatchObject({ startsAt: null, startVotes: [] });
    expect(refusal(() => lobby.start(ben))).toBe('This game has already started');
    // a friends table has no votes: its host starts it
    const friends = makeLobby().lobby;
    expect(friends.stateFor(friends.join('Ana')).startVotes).toBeUndefined();
  });

  it('a player alone waits with no clock; with two the clock runs, and they play 1v1 when it is up', () => {
    const { lobby } = open();
    const ana = lobby.join('Ana');
    expect(lobby.stateFor(ana).startsAt).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ana).game).toBeNull();
    const ben = lobby.join('Ben');
    expect(lobby.stateFor(ana).startsAt).toBe(Date.now() + 30_000);
    // Ben going away stops the clock; coming back starts it again
    lobby.setConnected(ben, false);
    expect(lobby.stateFor(ana).startsAt).toBeNull();
    lobby.setConnected(ben, true);
    vi.advanceTimersByTime(30_000);
    const state = lobby.stateFor(ana);
    expect(state.game!.settings.mode).toBe('1v1');
    expect(state.startsAt).toBeNull();
    expect(state.members.map((m) => m.bot)).toEqual([false, false]);
  });

  it('three play each for themselves; four start at once; who is not here loses their seat', () => {
    const three = open();
    const t = ['Ana', 'Ben', 'Cen'].map((n) => three.lobby.join(n));
    vi.advanceTimersByTime(30_000);
    expect(three.lobby.stateFor(t[0]!).game!.settings.mode).toBe('three');

    const { lobby } = open();
    const ana = lobby.join('Ana');
    lobby.join('Ben');
    lobby.join('Cen');
    const dea = lobby.join('Dea');
    expect(lobby.stateFor(ana).game!.settings.mode).toBe('four');
    expect(lobby.stateFor(dea).you).toBe(3);

    const away = open();
    const a = away.lobby.join('Ana');
    away.lobby.join('Ben');
    const cen = away.lobby.join('Cen');
    away.lobby.setConnected(cen, false);
    vi.advanceTimersByTime(30_000);
    const state = away.lobby.stateFor(a);
    expect(state.game!.settings.mode).toBe('1v1');
    expect(state.members.map((m) => m.name)).toEqual(['Ana', 'Ben']);
  });

  it('plays one round: its results are the end, with no next round', () => {
    const { lobby } = open();
    const ids = [lobby.join('Ana'), lobby.join('Ben')];
    // without a choice, a short game
    expect(lobby.stateFor(ids[0]!).length).toBe('short');
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 60 && lobby.stateFor(ids[0]!).game!.status === 'playing'; i++) playFirst(lobby, ids);
    const state = lobby.stateFor(ids[0]!);
    expect(state.game!.status).toBe('roundOver');
    expect(state.nextRoundAt).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(lobby.stateFor(ids[0]!).game!.roundNumber).toBe(1);
  });

  it('a game to 121 plays round after round, each starting by itself, and nobody can hurry it', () => {
    const { lobby } = open({ length: 'full', nextRoundDelayMs: 12_000 });
    const ids = [lobby.join('Ana'), lobby.join('Ben')];
    const before = lobby.stateFor(ids[0]!);
    expect(before.length).toBe('full');
    expect(before.settings.target).toBe(121);
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 60 && lobby.stateFor(ids[0]!).game!.status === 'playing'; i++) playFirst(lobby, ids);
    const state = lobby.stateFor(ids[0]!);
    expect(state.game!.status).toBe('roundOver');
    expect(state.nextRoundAt).toBe(Date.now() + 12_000);
    expect(refusal(() => lobby.next(ids[0]!))).toBe('This table starts by itself');
    vi.advanceTimersByTime(12_000);
    const next = lobby.stateFor(ids[0]!).game!;
    expect(next.roundNumber).toBe(2);
    expect(next.status).toBe('playing');
  });

  it('a friends lobby always plays to the target', () => {
    const { lobby } = makeLobby();
    expect(lobby.stateFor(lobby.join('Ana')).length).toBe('full');
  });

  it('players are only matched with players who chose the same length', () => {
    const lobbies = new PishpirikLobbies({ onChange: () => {}, lobby: { matchWaitMs: 30_000 } });
    const full = lobbies.create(true, 'full');
    full.join('Ana');
    expect(lobbies.findOpen('short')).toBeNull();
    expect(lobbies.findOpen('full')).toBe(full);
    const short = lobbies.create(true);
    short.join('Ben');
    expect(lobbies.findOpen('short')).toBe(short);
    expect(lobbies.findOpen('full')).toBe(full);
    lobbies.dispose();
  });

  it('the registry finds the fullest waiting table, your own from another device, and skips started, full or empty ones', () => {
    const lobbies = new PishpirikLobbies({ onChange: () => {}, lobby: { matchWaitMs: 30_000 } });
    expect(lobbies.findOpen('short')).toBeNull();
    const friends = lobbies.create();
    friends.join('Fia');
    expect(lobbies.findOpen('short')).toBeNull();
    const small = lobbies.create(true);
    small.join('Ana');
    const big = lobbies.create(true);
    big.join('Ben');
    big.join('Cen');
    expect(lobbies.findOpen('short')).toBe(big);
    const account = { userId: 'u-9', username: 'Gent', publicId: '99999999', avatarUrl: null };
    small.join('x', account);
    expect(lobbies.findOpen('short', 'u-9')).toBe(small);
    // started: four sat down
    big.join('Dea');
    big.join('Eda');
    expect(big.waiting).toBe(false);
    // nobody connected at the small one any more
    for (const id of small.memberIds()) small.setConnected(id, false);
    expect(lobbies.findOpen('short')).toBeNull();
    lobbies.dispose();
  });
});

describe('playing again at the same table', () => {
  const open = (config: Partial<PishpirikLobbyConfig> = {}) =>
    makeLobby({ open: true, matchWaitMs: 30_000, ...config });

  /** A short public table of `names`, its one round played to the end. */
  function finishedTable(names: string[]) {
    const { lobby } = open();
    const ids = names.map((n) => lobby.join(n));
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 80 && lobby.stateFor(ids[0]!).game!.status === 'playing'; i++) playFirst(lobby, ids);
    expect(lobby.stateFor(ids[0]!).game!.status).toBe('roundOver');
    return { lobby, ids };
  }

  it('a rematch: once everyone at the table has asked, a new game starts with the same players', () => {
    const { lobby, ids } = finishedTable(['Ana', 'Ben']);
    const [ana, ben] = ids as [string, string];
    lobby.rematch(ana);
    const asked = lobby.stateFor(ben);
    // Ben sees that Ana would play again; nothing starts until he asks too
    expect(asked.rematch).toEqual([asked.members[0]!.chatId]);
    expect(asked.game!.status).toBe('roundOver');
    lobby.rematch(ben);
    const again = lobby.stateFor(ana);
    expect(again.game!.status).toBe('playing');
    expect(again.game!.roundNumber).toBe(1);
    expect(again.code).toBe(lobby.code);
    expect(again.members.map((m) => m.name)).toEqual(['Ana', 'Ben']);
    expect(again.rematch).toEqual([]);
  });

  it('who leaves is not waited for; alone at the table, there is no rematch', () => {
    const three = finishedTable(['Ana', 'Ben', 'Cen']);
    const [a, b, c] = three.ids as [string, string, string];
    three.lobby.rematch(a);
    three.lobby.rematch(b);
    expect(three.lobby.stateFor(a).game!.status).toBe('roundOver');
    // Cen goes to another table: Ana and Ben play again, the two of them
    three.lobby.leave(c);
    const again = three.lobby.stateFor(a);
    expect(again.game!.status).toBe('playing');
    expect(again.game!.settings.mode).toBe('1v1');
    expect(again.members.map((m) => m.name)).toEqual(['Ana', 'Ben']);

    const two = finishedTable(['Ana', 'Ben']);
    two.lobby.rematch(two.ids[0]!);
    two.lobby.leave(two.ids[1]!);
    expect(two.lobby.stateFor(two.ids[0]!).game!.status).toBe('roundOver');
  });

  it('a rematch only once the game is over, and only at a public table', () => {
    const { lobby } = open();
    const ids = ['Ana', 'Ben'].map((n) => lobby.join(n));
    expect(refusal(() => lobby.rematch(ids[0]!))).toBe('The game is not over yet');
    vi.advanceTimersByTime(30_000);
    expect(refusal(() => lobby.rematch(ids[0]!))).toBe('The game is not over yet');
    const friends = makeLobby().lobby;
    expect(refusal(() => friends.rematch(friends.join('Ana')))).toBe(
      'At a friends table, go back to the table to play again',
    );
  });

  it('a game to 121 can be played again too, once a side has won', () => {
    const { lobby } = open({ length: 'full', nextRoundDelayMs: 10, botDelayMs: [10, 10] });
    const ids = ['Ana', 'Ben'].map((n) => lobby.join(n));
    vi.advanceTimersByTime(30_000);
    // round over, not the game: no rematch yet
    for (let i = 0; i < 80 && lobby.stateFor(ids[0]!).game!.status === 'playing'; i++) playFirst(lobby, ids);
    expect(refusal(() => lobby.rematch(ids[0]!))).toBe('The game is not over yet');
    for (let i = 0; i < 5000 && lobby.stateFor(ids[0]!).game!.status !== 'over'; i++) {
      if (lobby.stateFor(ids[0]!).game!.status === 'playing') playFirst(lobby, ids);
      else vi.advanceTimersByTime(10);
    }
    expect(lobby.stateFor(ids[0]!).game!.status).toBe('over');
    lobby.rematch(ids[0]!);
    lobby.rematch(ids[1]!);
    expect(lobby.stateFor(ids[0]!).game!.status).toBe('playing');
  });

  it('with friends, anyone takes the table back after the game, and a host who is away hands over', () => {
    const { lobby } = makeLobby({ botDelayMs: [10, 10], nextRoundDelayMs: 10 });
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.setSettings(ana, { target: 101 });
    lobby.start(ana);
    for (let i = 0; i < 5000 && lobby.stateFor(ana).game!.status !== 'over'; i++) {
      if (lobby.stateFor(ana).game!.status === 'playing') playFirst(lobby, [ana, ben]);
      else vi.advanceTimersByTime(10);
    }
    expect(lobby.stateFor(ana).game!.status).toBe('over');
    // Ana, the host, closes the app: Ben takes everybody back, and starts the next game
    lobby.setConnected(ana, false);
    lobby.next(ben);
    const back = lobby.stateFor(ben);
    expect(back.game).toBeNull();
    expect(back.members.find((m) => m.host)!.name).toBe('Ben');
    lobby.start(ben);
    expect(lobby.stateFor(ben).game!.status).toBe('playing');
  });

  it('between rounds, only the host may hurry the next one', () => {
    const { lobby } = makeLobby({ nextRoundDelayMs: 60_000 });
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.start(ana);
    for (let i = 0; i < 80 && lobby.stateFor(ana).game!.status === 'playing'; i++) playFirst(lobby, [ana, ben]);
    expect(lobby.stateFor(ana).game!.status).toBe('roundOver');
    expect(refusal(() => lobby.next(ben))).toBe('Only the player who created the lobby can do that');
  });
});

describe('the bots and the plis', () => {
  /** A friends' table of Ana and Ben (and bots for four), its game to 101 played to the end. */
  function playedTo(lobby: PishpirikLobby, ana: string, ben: string) {
    for (let i = 0; i < 6000 && lobby.stateFor(ana).game?.status !== 'over'; i++) {
      const game = lobby.stateFor(ana).game!;
      const human = [ana, ben].find((id) => lobby.stateFor(id).you === game.current);
      if (game.status === 'playing' && human) lobby.play(human, lobby.stateFor(human).game!.hand[0]!);
      else vi.advanceTimersByTime(10);
    }
    expect(lobby.stateFor(ana).game!.status).toBe('over');
  }

  it('the bots keep their names from one game to the next at the same table', () => {
    const { lobby } = makeLobby({ botDelayMs: [10, 10], nextRoundDelayMs: 10 });
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.setSettings(ana, { mode: 'four', fillWithBots: true, target: 101 });
    lobby.start(ana);
    const bots = lobby
      .stateFor(ana)
      .members.filter((m) => m.bot)
      .map((m) => m.name);
    expect(bots).toEqual(['Bot 1', 'Bot 2']);
    playedTo(lobby, ana, ben);
    lobby.next(ana);
    lobby.start(ana);
    expect(
      lobby
        .stateFor(ana)
        .members.filter((m) => m.bot)
        .map((m) => m.name),
    ).toEqual(bots);
  });

  it('the winners of a game wear the plis, through Back to the table, until someone beats them', () => {
    const { lobby } = makeLobby({ botDelayMs: [10, 10], nextRoundDelayMs: 10 });
    const ana = lobby.join('Ana');
    const ben = lobby.join('Ben');
    lobby.setSettings(ana, { target: 101 });
    expect(lobby.stateFor(ana).plis).toEqual([]);
    lobby.start(ana);
    playedTo(lobby, ana, ben);
    const over = lobby.stateFor(ana);
    const winners = over.game!.winners.map((side) => over.members[side]!.name);
    expect(over.plis).toEqual(winners);
    lobby.next(ana);
    expect(lobby.stateFor(ben).plis).toEqual(winners);
    lobby.start(ana);
    expect(lobby.stateFor(ben).plis).toEqual(winners);
  });

  it("at a short public table, the round's winner takes the plis", () => {
    const { lobby } = makeLobby({ open: true, matchWaitMs: 30_000 });
    const ids = ['Ana', 'Ben'].map((n) => lobby.join(n));
    vi.advanceTimersByTime(30_000);
    for (let i = 0; i < 80 && lobby.stateFor(ids[0]!).game!.status === 'playing'; i++) playFirst(lobby, ids);
    const state = lobby.stateFor(ids[0]!);
    const totals = state.game!.results.at(-1)!.sides.map((s) => s.total);
    const best = Math.max(...totals);
    expect(state.plis).toEqual(state.members.filter((_, seat) => totals[seat] === best).map((m) => m.name));
  });
});

describe('teams in a friends lobby (rule 1.2)', () => {
  /** Ana (host) and Ben in a 2v2 lobby with bots for the empty seats. */
  function teamsLobby() {
    const made = makeLobby();
    const ana = made.lobby.join('Ana');
    const ben = made.lobby.join('Ben');
    made.lobby.setSettings(ana, { mode: 'teams', fillWithBots: true });
    const chat = (id: string) => made.lobby.stateFor(id).members[made.lobby.stateFor(id).you]!.chatId;
    return { ...made, ana, ben, chat };
  }

  it('players are spread over the two teams as they join', () => {
    const { lobby } = makeLobby();
    const id = lobby.join('Ana');
    for (const name of ['Ben', 'Cen', 'Dea']) lobby.join(name);
    expect(lobby.stateFor(id).teams).toEqual([0, 1, 0, 1]);
  });

  it('without a choice, the second player is on the other team, and bots fill both', () => {
    const { lobby, ana } = teamsLobby();
    lobby.start(ana);
    const state = lobby.stateFor(ana);
    expect(state.members.map((m) => m.name)).toEqual(['Ana', 'Ben', 'Bot 1', 'Bot 2']);
    expect(state.members[2]!.name).not.toBe(state.members[3]!.name);
    expect(state.game!.players.map((p) => p.side)).toEqual([0, 1, 0, 1]);
  });

  it('a friend joins your team: you sit opposite each other, and the bots make the other team', () => {
    const { lobby, ana, ben, chat } = teamsLobby();
    lobby.setTeam(ben, chat(ben), 0);
    expect(lobby.stateFor(ana).teams).toEqual([0, 0]);
    lobby.start(ana);
    const state = lobby.stateFor(ben);
    expect(state.members.map((m) => m.name)).toEqual(['Ana', 'Bot 1', 'Ben', 'Bot 2']);
    expect(state.you).toBe(2);
    expect(state.game!.players[0]!.side).toBe(state.game!.players[2]!.side);
    expect(state.members.filter((m) => m.bot).map((_, i) => state.game!.players[[1, 3][i]!]!.side)).toEqual([1, 1]);
  });

  it('the host moves anyone; others only themselves; a team holds two; nonsense is refused', () => {
    const { lobby, ana, ben, chat } = teamsLobby();
    const cen = lobby.join('Cen');
    // Ana 0, Ben 1, Cen 0
    expect(refusal(() => lobby.setTeam(ben, chat(cen), 1))).toBe('Only the player who created the lobby can do that');
    lobby.setTeam(ana, chat(cen), 1);
    expect(lobby.stateFor(ana).teams).toEqual([0, 1, 1]);
    expect(refusal(() => lobby.setTeam(ana, chat(ana), 1))).toBe('That team is full');
    lobby.setTeam(ana, chat(ana), 0); // already there: nothing happens
    expect(refusal(() => lobby.setTeam(ana, chat(ben), 2))).toBe('That option is not valid');
    expect(refusal(() => lobby.setTeam(ana, 'nobody', 1))).toBe('That player is not at this table');
    lobby.start(ana);
    expect(refusal(() => lobby.setTeam(ana, chat(ana), 1))).toBe('The options cannot change during a game');
  });

  it('without bots, a team that is short cannot start, even with enough players', () => {
    const { lobby, ana, chat } = teamsLobby();
    lobby.setSettings(ana, { fillWithBots: false });
    const cen = lobby.join('Cen');
    lobby.join('Dea');
    // Ana and Cen are Team 1, Ben and Dea Team 2: Cen moves over, leaving Team 1 with only Ana
    lobby.setTeam(ana, chat(ana), 0);
    expect(refusal(() => lobby.setTeam(cen, chat(cen), 1))).toBe('That team is full');
    lobby.leave(lobby.memberIds()[1]!); // Ben goes
    lobby.setTeam(cen, chat(cen), 1);
    lobby.join('Eda'); // joins the smaller team: Team 1
    expect(lobby.stateFor(ana).teams).toEqual([0, 1, 1, 0]);
    lobby.start(ana);
    expect(lobby.stateFor(ana).members.map((m) => m.name)).toEqual(['Ana', 'Cen', 'Eda', 'Dea']);
  });

  it('without bots, a team of one cannot start', () => {
    const { lobby, ana, ben, chat } = teamsLobby();
    lobby.setSettings(ana, { fillWithBots: false });
    lobby.setTeam(ben, chat(ben), 0);
    lobby.join('Cen');
    expect(refusal(() => lobby.start(ana))).toBe('Not enough players for this mode. Invite friends, or turn on bots');
  });

  it('a public table has no teams to choose', () => {
    const { lobby } = makeLobby({ open: true });
    const ana = lobby.join('Ana');
    expect(refusal(() => lobby.setTeam(ana, lobby.stateFor(ana).members[0]!.chatId, 1))).toBe(
      'This table starts by itself',
    );
  });
});

describe('the design of the cards (a round is drawn in the dealer’s design)', () => {
  const ana = { userId: 'user-ana', username: 'AnaK', publicId: '11111111', avatarUrl: null };
  const ben = { userId: 'user-ben', username: 'BenM', publicId: '22222222', avatarUrl: null };

  it('is Classic outside a game; in a game, the dealer’s, the same for everyone', () => {
    const { lobby } = makeLobby();
    const a = lobby.join('', ana, 'obsidian');
    const b = lobby.join('', ben, 'eagle');
    expect(lobby.stateFor(a).theme).toBe('classic');
    lobby.start(a);
    const dealer = lobby.stateFor(a).game!.dealer;
    const expected = dealer === 0 ? 'obsidian' : 'eagle';
    expect(lobby.stateFor(a).theme).toBe(expected);
    expect(lobby.stateFor(b).theme).toBe(expected);
  });

  it('a guest’s design or a bot dealing is Classic', () => {
    const guests = makeLobby().lobby;
    const g = guests.join('Ana', undefined, 'royalGold');
    guests.join('Ben', undefined, 'kosovo');
    guests.start(g);
    expect(guests.stateFor(g).theme).toBe('classic');

    const withBots = makeLobby().lobby;
    const solo = withBots.join('', ana, 'blackGold');
    withBots.setSettings(solo, { fillWithBots: true });
    withBots.start(solo);
    const state = withBots.stateFor(solo);
    expect(state.theme).toBe(state.game!.dealer === 0 ? 'blackGold' : 'classic');
  });

  it('the next round has the next dealer’s design; a change of mind waits for it', () => {
    const { lobby } = makeLobby();
    const a = lobby.join('', ana, 'kosovo');
    const b = lobby.join('', ben, 'royalGold');
    lobby.start(a);
    const ids = [a, b];
    const first = lobby.stateFor(a);
    const theme = (seat: number, mine: string, theirs: string) => (seat === 0 ? mine : theirs);
    expect(first.theme).toBe(theme(first.game!.dealer, 'kosovo', 'royalGold'));
    lobby.equip(a, 'eagle');
    expect(lobby.stateFor(a).theme).toBe(first.theme);
    for (let i = 0; i < 60 && lobby.stateFor(a).game!.status === 'playing'; i++) playFirst(lobby, ids);
    lobby.next(a);
    const second = lobby.stateFor(b);
    expect(second.game!.dealer).not.toBe(first.game!.dealer);
    expect(second.theme).toBe(theme(second.game!.dealer, 'eagle', 'royalGold'));
  });
});
