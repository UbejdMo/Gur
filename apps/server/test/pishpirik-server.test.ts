import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import type { GameServer } from '../src/server';
import type { ClientToServerEvents, LobbyState, ServerToClientEvents } from '../src/protocol';
import type {
  Ack,
  ChatLine,
  PishpirikClientToServerEvents,
  PishpirikLobbyState,
  PishpirikServerToClientEvents,
} from '../src/pishpirik/protocol';

type Client = Socket<PishpirikServerToClientEvents, PishpirikClientToServerEvents>;
type GurClient = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: GameServer | undefined;
const clients: (Client | GurClient)[] = [];

const ANA = { userId: '00000000-0000-4000-8000-0000000000a1', username: 'AnaK', publicId: '11111111', avatarUrl: null };
const BEN = { userId: '00000000-0000-4000-8000-0000000000b1', username: 'BenM', publicId: '22222222', avatarUrl: null };
const accounts: Record<string, typeof ANA> = { 'token-ana': ANA, 'token-ben': BEN };

async function startServer(config: Parameters<typeof createGameServer>[0] = {}) {
  server = createGameServer({ lobby: { botDelayMs: [5, 10], nextRoundDelayMs: 50 }, ...config });
  await new Promise<void>((resolve) => server!.http.listen(0, resolve));
  return `http://localhost:${(server.http.address() as AddressInfo).port}`;
}

/** A player connected to Pishpirik's namespace, with the latest state and the chat it was sent. */
async function connect(url: string) {
  const socket: Client = io(`${url}/pishpirik`, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  const seen: { state: PishpirikLobbyState | null } = { state: null };
  const lines: ChatLine[] = [];
  socket.on('state', (state) => (seen.state = state));
  socket.on('chat', (update) => {
    if (update.reset) lines.length = 0;
    lines.push(...update.lines);
  });
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
  return { socket, seen, lines };
}

function ask<T>(send: (reply: (answer: Ack<T>) => void) => void): Promise<Ack<T>> {
  return new Promise((resolve) => send(resolve));
}

async function until(seen: { state: PishpirikLobbyState | null }, ready: (state: PishpirikLobbyState) => boolean) {
  for (let i = 0; i < 500; i++) {
    if (seen.state && ready(seen.state)) return seen.state;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('The expected state never arrived');
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

/** Ana creates a lobby; Ben joins it by code. */
async function twoFriends(url: string, tokens: [string | null, string | null] = [null, null]) {
  const ana = await connect(url);
  const ben = await connect(url);
  const created = await ask<{ code: string; memberId: string }>((reply) =>
    ana.socket.emit('create', { name: 'Ana', token: tokens[0] }, reply),
  );
  if (!created.ok) throw new Error(created.error);
  const joined = await ask<{ code: string; memberId: string }>((reply) =>
    ben.socket.emit('join', { code: created.code, name: 'Ben', token: tokens[1] }, reply),
  );
  if (!joined.ok) throw new Error(joined.error);
  await until(ana.seen, (s) => s.members.length === 2);
  return { ana, ben, code: created.code, anaKey: created.memberId, benKey: joined.memberId };
}

afterEach(async () => {
  for (const socket of clients.splice(0)) socket.disconnect();
  await server?.close();
  server = undefined;
});

describe('Pishpirik on the game server', () => {
  it('two friends meet by code, start, and each sees only their own hand', async () => {
    const url = await startServer();
    const { ana, ben, code } = await twoFriends(url);
    expect(code).toHaveLength(5);
    expect(await ask((reply) => ana.socket.emit('settings', { target: 151, rrezimi: false }, reply))).toEqual({
      ok: true,
    });
    expect(await ask((reply) => ben.socket.emit('settings', { target: 101 }, reply))).toMatchObject({ ok: false });
    expect(await ask((reply) => ben.socket.emit('start', reply))).toMatchObject({ ok: false });
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });

    const a = await until(ana.seen, (s) => s.game !== null);
    const b = await until(ben.seen, (s) => s.game !== null);
    expect(a.settings).toMatchObject({ target: 151, rrezimi: false });
    expect(a.game!.settings.target).toBe(151);
    expect([a.you, b.you]).toEqual([0, 1]);
    expect(a.game!.hand).toHaveLength(4);
    expect(a.game!.hand.some((c) => b.game!.hand.includes(c))).toBe(false);
    expect(a.turnEndsAt).toBeGreaterThan(a.now);

    // the player to move plays; out of turn is refused with words
    const [mover, other] = a.game!.current === 0 ? [ana, ben] : [ben, ana];
    const card = mover.seen.state!.game!.hand[0]!;
    expect(await ask((reply) => other.socket.emit('play', { card: other.seen.state!.game!.hand[0]! }, reply))).toEqual({
      ok: false,
      error: 'It is not your turn',
    });
    expect(await ask((reply) => mover.socket.emit('play', { card }, reply))).toEqual({ ok: true });
    const seen = await until(other.seen, (s) => s.game!.lastPlay?.card === card);
    expect(seen.game!.players[mover.seen.state!.you]!.cardCount).toBe(3);
    // only who took the hidden cards can show them: the other player has not played yet
    expect(await ask((reply) => other.socket.emit('showHidden', reply))).toEqual({
      ok: false,
      error: 'Only the player who took the hidden cards can show them',
    });
    expect(await ask((reply) => ana.socket.emit('next', reply))).toEqual({
      ok: false,
      error: 'The round is still being played',
    });
  });

  it('in 2v2, a friend joins the host’s team and the bots make the other team', async () => {
    const url = await startServer();
    const { ana, ben } = await twoFriends(url);
    await ask((reply) => ana.socket.emit('settings', { mode: 'teams', fillWithBots: true }, reply));
    const benChat = ben.seen.state!.members[1]!.chatId;
    expect(await ask((reply) => ana.socket.emit('team', { chatId: 'nobody', team: 0 }, reply))).toEqual({
      ok: false,
      error: 'That player is not at this table',
    });
    expect(await ask((reply) => ben.socket.emit('team', { chatId: benChat, team: 0 }, reply))).toEqual({ ok: true });
    await until(ana.seen, (s) => s.teams[1] === 0);
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });
    const state = await until(ben.seen, (s) => s.game !== null);
    expect(state.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Bot 1', true],
      ['Ben', false],
      ['Bot 2', true],
    ]);
    expect(state.game!.side).toBe(state.game!.players[0]!.side);
  });

  it('plays a whole game against bots and goes back to the lobby', async () => {
    // (faster than anybody could: past what one connection may usually ask)
    const url = await startServer({ limits: { requests: { burst: 10_000, perSecond: 1_000 } } });
    const ana = await connect(url);
    await ask((reply) =>
      ana.socket.emit('create', { name: 'Ana', settings: { fillWithBots: true, mode: 'three', target: 101 } }, reply),
    );
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });
    await until(ana.seen, (s) => s.game !== null);
    // Ana plays her first card whenever it is her turn; the bots play theirs; rounds follow each other.
    for (let i = 0; i < 4000 && ana.seen.state!.game?.status !== 'over'; i++) {
      const s = ana.seen.state!;
      if (s.game!.status === 'playing' && s.game!.current === s.you && s.game!.hand.length > 0) {
        await ask((reply) => ana.socket.emit('play', { card: s.game!.hand[0]! }, reply));
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(ana.seen.state!.game!.status).toBe('over');
    expect(await ask((reply) => ana.socket.emit('next', reply))).toEqual({ ok: true });
    const back = await until(ana.seen, (s) => s.game === null);
    expect(back.members.map((m) => m.name)).toEqual(['Ana']);
  }, 60_000);

  it('refuses a bad code, a bad name and requests from outside a lobby; a broken request is a server fault', async () => {
    const url = await startServer();
    const cem = await connect(url);
    expect(await ask((reply) => cem.socket.emit('join', { code: 'ZZZZZ', name: 'Cem' }, reply))).toEqual({
      ok: false,
      error: 'No lobby has that code. Check it and try again',
    });
    expect(await ask((reply) => cem.socket.emit('create', { name: '<>' }, reply))).toEqual({
      ok: false,
      error: 'Please choose a name',
    });
    for (const send of [
      (reply: (a: Ack) => void) => cem.socket.emit('start', reply),
      (reply: (a: Ack) => void) => cem.socket.emit('settings', { target: 101 }, reply),
      (reply: (a: Ack) => void) => cem.socket.emit('play', { card: 1 }, reply),
      (reply: (a: Ack) => void) => cem.socket.emit('showHidden', reply),
      (reply: (a: Ack) => void) => cem.socket.emit('next', reply),
      (reply: (a: Ack) => void) => cem.socket.emit('say', { text: 'hi' }, reply),
    ]) {
      expect(await ask(send)).toEqual({ ok: false, error: 'You are not in a lobby' });
    }
    expect(await ask((reply) => cem.socket.emit('leave', reply))).toEqual({ ok: true });
    // A request without an answer function is still handled.
    cem.socket.emit('leave', undefined as never);
    await ask((reply) => cem.socket.emit('create', { name: 'Cem' }, reply));
    // Something only a program error could cause goes back as a plain server fault.
    const lobby = server!.pishpirik.lobbies.find(cem.seen.state!.code);
    const original = lobby.setSettings.bind(lobby);
    lobby.setSettings = () => {
      throw new Error('boom');
    };
    const quiet = console.error;
    console.error = () => {};
    expect(await ask((reply) => cem.socket.emit('settings', { target: 101 }, reply))).toEqual({
      ok: false,
      error: 'Something went wrong on the server',
    });
    console.error = quiet;
    lobby.setSettings = original;
  });

  it('a player who loses the connection keeps their seat and gets back in with their key', async () => {
    const url = await startServer();
    const { ana, ben, code, benKey } = await twoFriends(url);
    ben.socket.disconnect();
    await until(ana.seen, (s) => !s.members[1]!.connected);
    const again = await connect(url);
    // as in Gur, his app can ask whether the seat is still held, without sitting down at it
    const peek = (memberId: string, at = code) =>
      ask<{ held: boolean; over: boolean; waitsMs: number | null }>((reply) =>
        again.socket.emit('peek', { code: at, memberId }, reply),
      );
    // in the waiting room nothing counts down (the 30 seconds are for a game under way)
    expect(await peek(benKey)).toEqual({ ok: true, held: true, over: false, waitsMs: null });
    expect(await peek('made-up')).toEqual({ ok: true, held: false, over: false, waitsMs: null });
    expect(await peek(benKey, 'NOPE1')).toEqual({ ok: true, held: false, over: false, waitsMs: null });
    expect(ana.seen.state!.members[1]!.connected).toBe(false);
    expect(await ask((reply) => again.socket.emit('rejoin', { code, memberId: 'made-up' }, reply))).toEqual({
      ok: false,
      error: 'You are no longer in that lobby',
    });
    expect(await ask((reply) => again.socket.emit('rejoin', { code, memberId: benKey }, reply))).toEqual({ ok: true });
    await until(ana.seen, (s) => s.members[1]!.connected);
    expect((await until(again.seen, (s) => s.you === 1)).members[1]!.name).toBe('Ben');
  });

  it('Leave in the middle of a game keeps the seat for a while, as in Gur; at another table it is given up', async () => {
    const url = await startServer();
    const { ana, ben, code, benKey } = await twoFriends(url);
    const bens = { code, memberId: benKey };
    await ask((reply) => ana.socket.emit('start', reply));
    await until(ben.seen, (s) => s.game !== null);
    const peek = () =>
      ask<{ held: boolean; over: boolean; waitsMs: number | null }>((reply) => ben.socket.emit('peek', bens, reply));
    expect(await ask((reply) => ben.socket.emit('stepAway', reply))).toEqual({ ok: true, held: true });
    const held = await peek();
    expect(held.ok && held.waitsMs).toBeGreaterThan(25_000);
    await until(ana.seen, (s) => !s.members[1]!.connected && s.opponentLeft === null);
    expect(await ask((reply) => ben.socket.emit('rejoin', bens, reply))).toEqual({ ok: true });
    await until(ana.seen, (s) => s.members[1]!.connected);

    await ask((reply) => ben.socket.emit('stepAway', reply));
    expect(
      await ask((reply) => ben.socket.emit('find', { name: 'Ben', length: 'short', insteadOf: bens }, reply)),
    ).toMatchObject({ ok: true });
    await until(ana.seen, (s) => s.opponentLeft?.forGood === true);
    expect(await peek()).toMatchObject({ held: false });
  });

  it('leaving frees the seat; when everyone has left the lobby is gone', async () => {
    const url = await startServer();
    const { ana, ben, code } = await twoFriends(url);
    expect(await ask((reply) => ben.socket.emit('leave', reply))).toEqual({ ok: true });
    await until(ana.seen, (s) => s.members.length === 1);
    expect(await ask((reply) => ana.socket.emit('leave', reply))).toEqual({ ok: true });
    await settle();
    expect(server!.pishpirik.lobbies.has(code)).toBe(false);
  });

  it('a table that cannot be joined or made leaves you in the seat you have, and nothing behind', async () => {
    const url = await startServer();
    const { ana, code } = await twoFriends(url);
    const cem = await connect(url);
    const mine = await ask<{ code: string; memberId: string }>((reply) =>
      cem.socket.emit('create', { name: 'Cem' }, reply),
    );
    if (!mine.ok) throw new Error(mine.error);
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });
    // Ana and Ben's game has started: Cem stays at his own table
    expect(await ask((reply) => cem.socket.emit('join', { code, name: 'Cem' }, reply))).toEqual({
      ok: false,
      error: 'This game has already started',
    });
    expect(await ask((reply) => cem.socket.emit('create', { name: '  ' }, reply))).toMatchObject({ ok: false });
    const odd = { name: 'Cem', settings: { target: 7 as never } };
    expect(await ask((reply) => cem.socket.emit('create', odd, reply))).toMatchObject({ ok: false });
    expect(server!.pishpirik.lobbies.size).toBe(2);
    expect(await ask((reply) => cem.socket.emit('settings', { target: 151 }, reply))).toEqual({ ok: true });
    // and typing his own table's code changes nothing
    expect(await ask((reply) => cem.socket.emit('join', { code: mine.code, name: 'Cem' }, reply))).toEqual(mine);
    expect(cem.seen.state!.members.map((m) => m.name)).toEqual(['Cem']);
  });

  it('an app that went away while its sign-in was being checked is not given a seat', async () => {
    let letHerIn: () => void = () => {};
    const url = await startServer({
      verify: async (token) => {
        await new Promise<void>((resolve) => (letHerIn = resolve));
        return accounts[token] ?? null;
      },
    });
    for (const event of ['find', 'create'] as const) {
      const ana = await connect(url);
      ana.socket.emit(event, { name: '', token: 'token-ana' }, () => {});
      await settle();
      ana.socket.disconnect();
      await settle();
      letHerIn();
      await settle();
      expect(server!.pishpirik.lobbies.size).toBe(0);
    }
  });

  it('takes a signed-in player name from their profile, gives them their own seat back, and refuses an expired sign-in', async () => {
    const url = await startServer({ verify: async (token) => accounts[token] ?? null });
    const { ana, code, anaKey } = await twoFriends(url, ['token-ana', null]);
    expect(ana.seen.state!.members[0]).toMatchObject({ name: 'AnaK', publicId: '11111111' });
    const phone = await connect(url);
    expect(await ask((reply) => phone.socket.emit('join', { code, name: '', token: 'token-ana' }, reply))).toEqual({
      ok: true,
      code,
      memberId: anaKey,
    });
    expect(await ask((reply) => phone.socket.emit('create', { name: 'x', token: 'made-up' }, reply))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/sign-in has expired/),
    });
  });

  it('keeps Gur and Pishpirik apart: a Pishpirik code is not a Gur lobby', async () => {
    const url = await startServer();
    const { code } = await twoFriends(url);
    const gur: GurClient = io(url, { transports: ['websocket'], forceNew: true });
    clients.push(gur);
    await new Promise<void>((resolve) => gur.on('connect', () => resolve()));
    const answer = await new Promise<Ack>((resolve) => gur.emit('join', { code, name: 'Dea' }, resolve));
    expect(answer).toEqual({ ok: false, error: 'No lobby has that code. Check it and try again' });
    // and Gur still works as before
    const gurState: { state: LobbyState | null } = { state: null };
    gur.on('state', (s) => (gurState.state = s));
    const made = await new Promise<Ack<{ code: string }>>((resolve) => gur.emit('create', { name: 'Dea' }, resolve));
    expect(made.ok).toBe(true);
    expect(server!.lobbies.size).toBe(1);
    expect(server!.pishpirik.lobbies.size).toBe(1);
  });
});

describe('Play online: public Pishpirik tables', () => {
  it('two strangers looking for a table sit at the same one, and play 1v1 when the wait is over', async () => {
    const url = await startServer({ lobby: { botDelayMs: [5, 10], matchWaitMs: 150 } });
    const ana = await connect(url);
    const ben = await connect(url);
    const a = await ask<{ code: string }>((reply) => ana.socket.emit('find', { name: 'Ana' }, reply));
    const b = await ask<{ code: string }>((reply) => ben.socket.emit('find', { name: 'Ben' }, reply));
    expect(a.ok && b.ok && a.code === b.code).toBe(true);
    const waiting = await until(ana.seen, (s) => s.members.length === 2);
    expect(waiting).toMatchObject({ kind: 'public', game: null, startVotes: [] });
    expect(waiting.startsAt).not.toBeNull();
    const playing = await until(ben.seen, (s) => s.game !== null);
    expect(playing.game!.settings.mode).toBe('1v1');
  });

  it('the two strangers both ask to start now: no waiting out the clock', async () => {
    const url = await startServer({ lobby: { botDelayMs: [5, 10], matchWaitMs: 60_000 } });
    const ana = await connect(url);
    const ben = await connect(url);
    await ask((reply) => ana.socket.emit('find', { name: 'Ana' }, reply));
    await ask((reply) => ben.socket.emit('find', { name: 'Ben' }, reply));
    await until(ana.seen, (s) => s.members.length === 2);
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });
    const asked = await until(ben.seen, (s) => (s.startVotes ?? []).length === 1);
    expect(asked.game).toBeNull();
    expect(await ask((reply) => ben.socket.emit('start', reply))).toEqual({ ok: true });
    const playing = await until(ana.seen, (s) => s.game !== null);
    expect(playing.game!.settings.mode).toBe('1v1');
  });

  it('players who chose a game to 121 sit together, apart from those who chose a short game (or did not choose)', async () => {
    const url = await startServer({ lobby: { matchWaitMs: 60_000 } });
    const [ana, ben, cen] = await Promise.all([connect(url), connect(url), connect(url)]);
    const a = await ask<{ code: string }>((reply) => ana.socket.emit('find', { name: 'Ana', length: 'full' }, reply));
    const b = await ask<{ code: string }>((reply) => ben.socket.emit('find', { name: 'Ben' }, reply));
    const c = await ask<{ code: string }>((reply) => cen.socket.emit('find', { name: 'Cen', length: 'full' }, reply));
    expect(a.ok && b.ok && c.ok).toBe(true);
    if (!a.ok || !b.ok || !c.ok) return;
    expect(c.code).toBe(a.code);
    expect(b.code).not.toBe(a.code);
    expect((await until(ana.seen, (s) => s.members.length === 2)).length).toBe('full');
    expect((await until(ben.seen, (s) => s.members.length === 1)).length).toBe('short');
  });

  it('a rematch is asked over the socket, and refused while the game is still on', async () => {
    const url = await startServer({ lobby: { matchWaitMs: 60_000 } });
    const ana = await connect(url);
    const found = await ask<{ code: string }>((reply) => ana.socket.emit('find', { name: 'Ana' }, reply));
    expect(found.ok).toBe(true);
    const asked = await ask((reply) => ana.socket.emit('rematch', reply));
    expect(asked).toEqual({ ok: false, error: 'The game is not over yet' });
  });

  it('a guest needs a name; a signed-in player looking again from another device gets their own seat', async () => {
    const url = await startServer({ verify: async (token) => accounts[token] ?? null });
    const guest = await connect(url);
    expect(await ask((reply) => guest.socket.emit('find', { name: '  ' }, reply))).toEqual({
      ok: false,
      error: 'Please choose a name',
    });
    const laptop = await connect(url);
    const phone = await connect(url);
    const first = await ask<{ code: string; memberId: string }>((reply) =>
      laptop.socket.emit('find', { name: '', token: 'token-ana' }, reply),
    );
    const again = await ask<{ code: string; memberId: string }>((reply) =>
      phone.socket.emit('find', { name: '', token: 'token-ana' }, reply),
    );
    expect(again).toEqual(first);
    expect((await until(phone.seen, (s) => s.members.length === 1)).members[0]!.name).toBe('AnaK');
  });
});

describe('the chat at a Pishpirik table', () => {
  async function table(extra: Parameters<typeof startServer>[0] = {}) {
    const reports: unknown[][] = [];
    const blocks: unknown[][] = [];
    const url = await startServer({
      verify: async (token) => accounts[token] ?? null,
      starOut: async (text) => text.replace(/\bdarn\b/gi, '****'),
      reportPlayer: async (...args) => {
        reports.push(args);
        return args[2] === 'boring'
          ? 'invalid'
          : args[2] === 'often'
            ? 'too_many'
            : args[2] === 'fail'
              ? 'error'
              : 'sent';
      },
      blockPlayer: async (...args) => {
        blocks.push(args);
      },
      ...extra,
    });
    const friends = await twoFriends(url, ['token-ana', 'token-ben']);
    const guest = await connect(url);
    await ask((reply) => guest.socket.emit('join', { code: friends.code, name: 'Cem' }, reply));
    const lobby = await until(friends.ana.seen, (s) => s.members.length === 3);
    return { ...friends, guest, chatIds: lobby.members.map((m) => m.chatId), reports, blocks };
  }

  it('what one player says reaches everybody, bad words starred out; someone who comes back gets it all', async () => {
    const { ana, ben, guest, code, benKey } = await table();
    expect(await ask((reply) => ana.socket.emit('say', { text: 'well darn' }, reply))).toEqual({ ok: true });
    await settle();
    for (const p of [ana, ben, guest]) expect(p.lines.map((l) => l.text)).toEqual(['well ****']);
    expect(await ask((reply) => ana.socket.emit('say', { text: '   ' }, reply))).toEqual({
      ok: false,
      error: 'Type something first',
    });
    const again = await connect(`http://localhost:${(server!.http.address() as AddressInfo).port}`);
    await ask((reply) => again.socket.emit('rejoin', { code, memberId: benKey }, reply));
    await settle();
    expect(again.lines.map((l) => l.text)).toEqual(['well ****']);
  });

  it('chat still works when the bad-words list cannot be reached, or without one', async () => {
    const { ana, ben } = await table({
      starOut: async () => {
        throw new Error('offline');
      },
    });
    await ask((reply) => ana.socket.emit('say', { text: 'darn' }, reply));
    await settle();
    expect(ben.lines.map((l) => l.text)).toEqual(['darn']);
    await server!.close();
    server = undefined;
    const url = await startServer();
    const plain = await twoFriends(url);
    await ask((reply) => plain.ana.socket.emit('say', { text: 'darn' }, reply));
    await settle();
    expect(plain.ben.lines.map((l) => l.text)).toEqual(['darn']);
  });

  it('a signed-in player reports another, with what they said, and can block them too', async () => {
    const { ana, ben, chatIds, reports, blocks } = await table();
    await ask((reply) => ben.socket.emit('say', { text: 'you are slow' }, reply));
    const report = (why: string, alsoBlock = false) =>
      ask((reply) =>
        ana.socket.emit('report', { chatId: chatIds[1]!, why, note: '  rude  ', alsoBlock, token: 'token-ana' }, reply),
      );
    expect(await report('insults', true)).toEqual({ ok: true });
    expect(reports[0]).toEqual(['token-ana', BEN.userId, 'insults', 'rude', ['you are slow']]);
    expect(blocks).toEqual([['token-ana', BEN.userId]]);
    expect(await report('boring')).toMatchObject({ ok: false, error: expect.stringMatching(/Choose a reason/) });
    expect(await report('often')).toMatchObject({ ok: false, error: expect.stringMatching(/a lot of reports/) });
    expect(await report('fail')).toMatchObject({ ok: false, error: expect.stringMatching(/could not be sent/) });
  });

  it('guests cannot report or be reported; nobody reports themselves; it needs the reporting service', async () => {
    const { ana, guest, chatIds } = await table();
    const send = (who: typeof ana, chatId: string, token: string | null) =>
      ask((reply) => who.socket.emit('report', { chatId, why: 'insults', token }, reply));
    expect(await send(guest, chatIds[0]!, null)).toMatchObject({ ok: false, error: expect.stringMatching(/^Sign in/) });
    expect(await send(ana, chatIds[2]!, 'token-ana')).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Only players who signed in/),
    });
    expect(await send(ana, chatIds[0]!, 'token-ana')).toEqual({ ok: false, error: 'You cannot report yourself' });
    await server!.close();
    server = undefined;
    const url = await startServer({ verify: async (token) => accounts[token] ?? null });
    const plain = await twoFriends(url, ['token-ana', 'token-ben']);
    const ids = plain.ana.seen.state!.members.map((m) => m.chatId);
    expect(await send(plain.ana, ids[1]!, 'token-ana')).toEqual({
      ok: false,
      error: 'Reporting is not available right now',
    });
  });
});

describe('inviting friends to a Pishpirik table, as in Gur', () => {
  const CEM = {
    userId: '00000000-0000-4000-8000-0000000000c1',
    username: 'CemB',
    publicId: '33333333',
    avatarUrl: null,
  };
  const people: Record<string, typeof ANA> = { ...accounts, 'token-cem': CEM };
  /** Ana and Ben are friends; Cem is nobody's friend. */
  const friendsOf: Record<string, string[]> = { [ANA.userId]: [BEN.userId], [BEN.userId]: [ANA.userId] };

  async function setUp() {
    let clock = 1_000_000;
    const url = await startServer({
      verify: async (token) => people[token] ?? null,
      areFriends: async (token, userId) => (friendsOf[people[token]?.userId ?? ''] ?? []).includes(userId),
      inviteMs: 10_000,
      now: () => clock,
    });
    return { url, tick: (ms: number) => (clock += ms) };
  }

  /** A signed-in player with the app open (on Gur's namespace, which every app says hello on), collecting invites. */
  async function present(url: string, token: string) {
    const socket: GurClient = io(url, { transports: ['websocket'], forceNew: true });
    clients.push(socket);
    await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
    const gur: unknown[] = [];
    const pishpirik: unknown[] = [];
    socket.on('invited', (invite) => gur.push(invite));
    socket.on('pishpirikInvited', (invite) => pishpirik.push(invite));
    expect(await ask((reply) => socket.emit('hello', { token }, reply))).toEqual({ ok: true });
    return { gur, pishpirik };
  }

  async function tableOf(player: { socket: Client }, token: string | null) {
    const created = await ask<{ code: string }>((reply) =>
      player.socket.emit('create', { name: 'Guest', token }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    return created.code;
  }

  const invite = (player: { socket: Client }, userId: string, token: string | null) =>
    ask<{ seconds: number }>((reply) => player.socket.emit('invite', { userId, token }, reply));

  it("reaches the friend's open apps as a Pishpirik invite, and they join the table with its code", async () => {
    const { url, tick } = await setUp();
    const ana = await connect(url);
    const benApp = await present(url, 'token-ben');
    const code = await tableOf(ana, 'token-ana');

    expect(await invite(ana, BEN.userId, 'token-ana')).toEqual({ ok: true, seconds: 10 });
    await settle();
    expect(benApp.pishpirik).toEqual([{ code, from: { name: 'AnaK', avatarUrl: null }, seconds: 10 }]);
    // an app that only knows Gur's invites never hears of it
    expect(benApp.gur).toEqual([]);
    // it lasts ten seconds before it can be sent again
    expect(await invite(ana, BEN.userId, 'token-ana')).toMatchObject({ error: expect.stringMatching(/Wait until/) });
    tick(10_000);
    expect(await invite(ana, BEN.userId, 'token-ana')).toMatchObject({ ok: true });

    const ben = await connect(url);
    expect(await ask((reply) => ben.socket.emit('join', { code, name: '', token: 'token-ben' }, reply))).toMatchObject({
      ok: true,
    });
    await until(ana.seen, (s) => s.members.length === 2);
    expect(await invite(ana, BEN.userId, 'token-ana')).toMatchObject({ error: 'Your friend is already in the lobby' });
  });

  it('anyone at the table may invite their own friends, signed in, before the game; never to a public table', async () => {
    const { url } = await setUp();
    const cem = await connect(url);
    await present(url, 'token-ben');
    const code = await tableOf(cem, 'token-cem');
    // Ana comes to Cem's table and invites her friend Ben; Cem cannot, Ben is not his friend
    const ana = await connect(url);
    await ask((reply) => ana.socket.emit('join', { code, name: '', token: 'token-ana' }, reply));
    expect(await invite(cem, BEN.userId, 'token-cem')).toMatchObject({ error: 'You can only invite your friends' });
    expect(await invite(ana, BEN.userId, 'token-ana')).toMatchObject({ ok: true });
    // somebody else's token, nonsense, yourself
    expect(await invite(ana, BEN.userId, 'token-cem')).toMatchObject({ error: expect.stringMatching(/sign-in/) });
    expect(await invite(ana, 'not-an-id', 'token-ana')).toMatchObject({ error: 'That player does not exist' });
    expect(await invite(ana, ANA.userId, 'token-ana')).toMatchObject({ error: 'You are already in the lobby' });

    // a guest cannot, nor anyone outside a table
    const guest = await connect(url);
    expect(await invite(guest, BEN.userId, null)).toMatchObject({ error: 'You are not in a lobby' });
    await ask((reply) => guest.socket.emit('join', { code, name: 'Dea' }, reply));
    expect(await invite(guest, BEN.userId, null)).toMatchObject({ error: 'Sign in to invite your friends' });

    // after the start
    await ask((reply) => cem.socket.emit('settings', { mode: 'three' }, reply));
    await ask((reply) => cem.socket.emit('start', reply));
    await until(ana.seen, (s) => s.game !== null);
    expect(await invite(ana, BEN.userId, 'token-ana')).toMatchObject({ error: 'This game has already started' });

    // a public table fills by itself
    const lone = await connect(url);
    await ask((reply) => lone.socket.emit('find', { name: '', token: 'token-ana' }, reply));
    expect(await invite(lone, BEN.userId, 'token-ana')).toMatchObject({ error: 'This table starts by itself' });
  });
});
