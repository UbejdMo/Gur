import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { createGameServer, PING_INTERVAL_MS, PING_TIMEOUT_MS } from '../src/server';
import type { GameServer } from '../src/server';
import type { Ack, ClientToServerEvents, LobbyState, ServerToClientEvents } from '../src/protocol';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: GameServer | undefined;
const clients: Client[] = [];
const ANA_SIGNED_IN = {
  userId: '00000000-0000-4000-8000-0000000000a1',
  username: 'AnaK',
  publicId: '11111111',
  avatarUrl: null,
};

async function startServer(config: Parameters<typeof createGameServer>[0] = {}) {
  server = createGameServer({ lobby: { botDelayMs: [5, 10], nextRoundDelayMs: 50 }, ...config });
  await new Promise<void>((resolve) => server!.http.listen(0, resolve));
  return `http://localhost:${(server.http.address() as AddressInfo).port}`;
}

/** A connected player, with the latest state it was sent. */
async function connect(url: string) {
  const socket: Client = io(url, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  const seen: { state: LobbyState | null } = { state: null };
  socket.on('state', (state) => (seen.state = state));
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
  return { socket, seen };
}

/** Sends a request and waits for the server's answer. */
function ask<T>(send: (reply: (answer: Ack<T>) => void) => void): Promise<Ack<T>> {
  return new Promise((resolve) => send(resolve));
}

/** Waits until the latest state satisfies a condition. */
async function until(seen: { state: LobbyState | null }, ready: (state: LobbyState) => boolean) {
  for (let i = 0; i < 400; i++) {
    if (seen.state && ready(seen.state)) return seen.state;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('The expected state never arrived');
}

afterEach(async () => {
  for (const socket of clients.splice(0)) socket.disconnect();
  await server?.close();
  server = undefined;
});

describe('the game server', () => {
  it('answers a health check', async () => {
    const url = await startServer();
    expect(await (await fetch(`${url}/health`)).text()).toBe('Gurik game server: ok (guests only)\n');
    expect((await fetch(`${url}/nothing-here`)).status).toBe(404);
  });

  it('notices an app that went quiet within 15 seconds: it asks every 10, and waits 5 for the answer', async () => {
    const url = await startServer();
    // Engine.IO's first message to a new connection ("0" and its settings), which every app follows.
    const line = new WebSocket(`${url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`);
    const opened = await new Promise<string>((resolve) =>
      line.addEventListener('message', (event) => resolve(String(event.data)), { once: true }),
    );
    line.close();
    expect(opened[0]).toBe('0');
    expect(JSON.parse(opened.slice(1))).toMatchObject({ pingInterval: 10_000, pingTimeout: 5_000 });
    expect(PING_INTERVAL_MS + PING_TIMEOUT_MS).toBeLessThanOrEqual(15_000);
  });

  it('two friends meet in a lobby by code, start, and each sees only their own tiles', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const ben = await connect(url);

    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana', settings: { rounds: 3 } }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    expect(created.code).toHaveLength(5);

    const joined = await ask<{ code: string; memberId: string }>((reply) =>
      ben.socket.emit('join', { code: created.code.toLowerCase(), name: 'Ben' }, reply),
    );
    expect(joined).toMatchObject({ ok: true, code: created.code });
    const lobby = await until(ana.seen, (s) => s.members.length === 2);
    expect(lobby.members.map((m) => m.name)).toEqual(['Ana', 'Ben']);
    expect(lobby.settings.rounds).toBe(3);

    // only the host starts; a rematch waits for the end of the match
    expect(lobby.rematch).toEqual([]);
    expect(await ask((reply) => ben.socket.emit('rematch', reply))).toEqual({
      ok: false,
      error: 'The match is not over yet',
    });
    expect(await ask((reply) => ben.socket.emit('start', reply))).toMatchObject({ ok: false });
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });

    const a = await until(ana.seen, (s) => s.game !== null);
    const b = await until(ben.seen, (s) => s.game !== null);
    expect(a.you).toBe(0);
    expect(b.you).toBe(1);
    expect(a.game!.players[1]!.groups).toBeNull();
    expect(b.game!.players[0]!.groups).toBeNull();
    expect(b.game!.players[1]!.groups!.flat().length).toBeGreaterThanOrEqual(14);

    // a move by the player to move reaches both; a move out of turn is refused with words
    const [mover, other] = a.game!.round.current === 0 ? [ana, ben] : [ben, ana];
    const refused = await ask((reply) => other.socket.emit('action', { type: 'draw', source: 'middle' }, reply));
    expect(refused.ok).toBe(false);
    const seat = mover.seen.state!.you;
    const tile = mover.seen.state!.game!.players[seat]!.groups!.flat()[0]!;
    expect(await ask((reply) => mover.socket.emit('action', { type: 'discard', tile }, reply))).toEqual({ ok: true });
    const after = await until(other.seen, (s) => s.game!.round.lastDiscard !== null);
    expect(after.game!.round.lastDiscard).toEqual({ tile, by: seat });
    expect(after.turnEndsAt).toBeGreaterThan(after.now);
  });

  it('refuses a bad code, a bad name, and requests from outside a lobby', async () => {
    const url = await startServer();
    const ana = await connect(url);
    expect(await ask((reply) => ana.socket.emit('join', { code: 'NOPE1', name: 'Ana' }, reply))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/No lobby has that code/),
    });
    expect(await ask((reply) => ana.socket.emit('create', { name: '   ' }, reply))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/choose a name/),
    });
    for (const send of [
      (reply: (a: Ack) => void) => ana.socket.emit('start', reply),
      (reply: (a: Ack) => void) => ana.socket.emit('next', reply),
      (reply: (a: Ack) => void) => ana.socket.emit('settings', { rounds: 3 }, reply),
      (reply: (a: Ack) => void) => ana.socket.emit('action', { type: 'draw', source: 'middle' }, reply),
    ]) {
      expect(await ask(send)).toEqual({ ok: false, error: 'You are not in a lobby' });
    }
    // malformed requests are refused, not fatal
    expect(await ask((reply) => ana.socket.emit('create', undefined as never, reply))).toMatchObject({ ok: false });
    expect(await ask((reply) => ana.socket.emit('rejoin', { code: 'NOPE1', memberId: 'x' }, reply))).toMatchObject({
      ok: false,
    });
    expect(server!.lobbies.size).toBeLessThanOrEqual(2);
  });

  it('a player who loses the connection keeps their seat and gets back in with their key', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const ben = await connect(url);
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    const joined = await ask<{ code: string; memberId: string }>((reply) =>
      ben.socket.emit('join', { code: created.code, name: 'Ben' }, reply),
    );
    if (!joined.ok) throw new Error(joined.error);
    await ask((reply) => ana.socket.emit('start', reply));

    ben.socket.disconnect();
    await until(ana.seen, (s) => s.members[1]!.connected === false);

    const back = await connect(url);
    // his app opened again can ask whether the seat is still held, without sitting down at it
    const peek = (code: string, memberId: string) =>
      ask<{ held: boolean; over: boolean; waitsMs: number | null }>((reply) =>
        back.socket.emit('peek', { code, memberId }, reply),
      );
    const held = await peek(created.code, joined.memberId);
    expect(held).toMatchObject({ ok: true, held: true, over: false });
    // and for how much longer, for the countdown on his "Go back to your game"
    expect(held.ok && held.waitsMs).toBeGreaterThan(25_000);
    expect(held.ok && held.waitsMs).toBeLessThanOrEqual(30_000);
    expect(await peek(created.code, 'not-the-key')).toEqual({ ok: true, held: false, over: false, waitsMs: null });
    expect(await peek('NOPE1', joined.memberId)).toEqual({ ok: true, held: false, over: false, waitsMs: null });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(ana.seen.state!.members[1]!.connected).toBe(false);
    // a wrong key does not get in
    expect(
      await ask((reply) => back.socket.emit('rejoin', { code: created.code, memberId: 'not-the-key' }, reply)),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/no longer in that lobby/) });
    expect(
      await ask((reply) => back.socket.emit('rejoin', { code: created.code, memberId: joined.memberId }, reply)),
    ).toEqual({ ok: true });
    const state = await until(back.seen, (s) => s.game !== null);
    expect(state.you).toBe(1);
    expect(state.game!.players[1]!.groups).not.toBeNull();
    await until(ana.seen, (s) => s.members[1]!.connected === true);
  });

  /** Ana and Ben at a table with friends, the game started, with Ben's key to his seat. */
  async function gameOfTwo(config: Parameters<typeof createGameServer>[0] = {}) {
    const url = await startServer(config);
    const [ana, ben] = [await connect(url), await connect(url)];
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    const joined = await ask<{ code: string; memberId: string }>((reply) =>
      ben.socket.emit('join', { code: created.code, name: 'Ben' }, reply),
    );
    if (!joined.ok) throw new Error(joined.error);
    await ask((reply) => ana.socket.emit('start', reply));
    await until(ben.seen, (s) => s.game !== null);
    return { url, ana, ben, bens: { code: created.code, memberId: joined.memberId } };
  }
  const peekAt = (socket: Client, seat: { code: string; memberId: string }) =>
    ask<{ held: boolean; over: boolean; waitsMs: number | null }>((reply) => socket.emit('peek', seat, reply));

  it('Leave in the middle of a game keeps the seat for a while: asked at once whether it waits, it does, and he comes back', async () => {
    const { ana, ben, bens } = await gameOfTwo();
    // asked on the same line without waiting for the first answer, as the app does
    const left = ask<{ held: boolean }>((reply) => ben.socket.emit('stepAway', reply));
    const peeked = peekAt(ben.socket, bens);
    expect(await left).toEqual({ ok: true, held: true });
    const held = await peeked;
    expect(held).toMatchObject({ ok: true, held: true, over: false });
    expect(held.ok && held.waitsMs).toBeGreaterThan(25_000);
    const seen = await until(ana.seen, (s) => !s.members[1]!.connected);
    expect(seen.members[1]!.awayUntil).toBeGreaterThan(seen.now);
    expect(seen.opponentLeft).toBeNull();

    // away, he is told nothing about the game, and cannot play in it
    ben.seen.state = null;
    await ask((reply) => ana.socket.emit('settings', { rounds: 3 }, reply));
    expect(await ask((reply) => ben.socket.emit('stepAway', reply))).toEqual({
      ok: false,
      error: 'You are not in a lobby',
    });
    expect(ben.seen.state).toBeNull();

    expect(await ask((reply) => ben.socket.emit('rejoin', bens, reply))).toEqual({ ok: true });
    await until(ben.seen, (s) => s.game !== null && s.you === 1);
    await until(ana.seen, (s) => s.members[1]!.connected && s.members[1]!.awayUntil === null);
  });

  it('not back in time, he is gone for good, and Ana is asked', async () => {
    const { ana, ben, bens } = await gameOfTwo({ lobby: { awayGraceMs: 60 } });
    await ask((reply) => ben.socket.emit('stepAway', reply));
    const asked = await until(ana.seen, (s) => (s.opponentLeft ?? null) !== null);
    expect(asked.opponentLeft).toMatchObject({ name: 'Ben', ended: false, forGood: true });
    expect(await peekAt(ben.socket, bens)).toEqual({ ok: true, held: false, over: false, waitsMs: null });
    expect(await ask((reply) => ben.socket.emit('rejoin', bens, reply))).toMatchObject({ ok: false });
  });

  it('sitting down at another table gives the old seat up at once, by its key; not one he is still at elsewhere', async () => {
    const { url, ana, ben, bens } = await gameOfTwo();
    await ask((reply) => ben.socket.emit('stepAway', reply));
    // refused, a new table costs him nothing
    expect(
      await ask((reply) => ben.socket.emit('join', { code: 'NOPE1', name: 'Ben', insteadOf: bens }, reply)),
    ).toMatchObject({ ok: false });
    expect(await peekAt(ben.socket, bens)).toMatchObject({ held: true });
    // the app opened again (a new line) and looking for players instead
    const again = await connect(url);
    expect(
      await ask((reply) => again.socket.emit('find', { name: 'Ben', aceHigh: false, insteadOf: bens }, reply)),
    ).toMatchObject({ ok: true });
    await until(ana.seen, (s) => s.opponentLeft?.forGood === true);
    expect(await peekAt(ben.socket, bens)).toMatchObject({ held: false });

    // nothing that is no key to a seat does anything; and a seat somebody sits in is not given up from another tab
    const anas = { code: bens.code, memberId: server!.lobbies.find(bens.code).memberIds()[0]! };
    for (const insteadOf of [anas, { code: 'NOPE1', memberId: anas.memberId }, { memberId: 7 }, 'x', null]) {
      expect(
        await ask((reply) => again.socket.emit('create', { name: 'Ben', insteadOf: insteadOf as never }, reply)),
      ).toMatchObject({ ok: true });
    }
    expect(await peekAt(ben.socket, anas)).toMatchObject({ held: true, waitsMs: null });
  });

  it('gone from one tab while he plays on in another: the seat is as it was', async () => {
    const { url, ana, ben, bens } = await gameOfTwo();
    const tab = await connect(url);
    expect(await ask((reply) => tab.socket.emit('rejoin', bens, reply))).toEqual({ ok: true });
    expect(await ask((reply) => tab.socket.emit('stepAway', reply))).toEqual({ ok: true, held: true });
    expect(await peekAt(ben.socket, bens)).toEqual({ ok: true, held: true, over: false, waitsMs: null });
    expect(ana.seen.state!.members[1]).toMatchObject({ connected: true, awayUntil: null });
  });

  it('before a game Leave is leaving, whichever way the app asks for it', async () => {
    const url = await startServer();
    const [ana, ben] = [await connect(url), await connect(url)];
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    await ask((reply) => ben.socket.emit('join', { code: created.code, name: 'Ben' }, reply));
    expect(await ask((reply) => ben.socket.emit('stepAway', reply))).toEqual({ ok: true, held: false });
    await until(ana.seen, (s) => s.members.length === 1);
  });

  it('leaving frees the seat; when everyone has left the lobby is gone', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const ben = await connect(url);
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    await ask((reply) => ben.socket.emit('join', { code: created.code, name: 'Ben' }, reply));
    expect(await ask((reply) => ben.socket.emit('leave', reply))).toEqual({ ok: true });
    const alone = await until(ana.seen, (s) => s.members.length === 1);
    expect(alone.members[0]).toMatchObject({ name: 'Ana', host: true });
    // creating a new lobby leaves the old one
    const second = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!second.ok) throw new Error(second.error);
    expect(second.code).not.toBe(created.code);
    expect(server!.lobbies.size).toBe(1);
    expect(await ask((reply) => ben.socket.emit('join', { code: created.code, name: 'Ben' }, reply))).toMatchObject({
      ok: false,
    });
  });

  it('a join that is refused leaves you in the seat you have', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const mine = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!mine.ok) throw new Error(mine.error);
    // a friend's lobby whose four seats went while Ana was reading the invitation
    const others = await Promise.all(
      ['Ben', 'Cem', 'Dea', 'Era'].map(async (name) => ({ name, ...(await connect(url)) })),
    );
    const [ben, ...rest] = others;
    const full = await ask<{ code: string; memberId: string }>((reply) =>
      ben!.socket.emit('create', { name: 'Ben' }, reply),
    );
    if (!full.ok) throw new Error(full.error);
    for (const other of rest) {
      const joined = await ask((reply) => other.socket.emit('join', { code: full.code, name: other.name }, reply));
      expect(joined.ok).toBe(true);
    }
    const join = () => ask((reply) => ana.socket.emit('join', { code: full.code, name: 'Ana' }, reply));
    expect(await join()).toEqual({ ok: false, error: 'This lobby is full' });
    expect(await ask((reply) => ana.socket.emit('settings', { rounds: 3 }, reply))).toEqual({ ok: true });
    // the same once their game has started
    await ask((reply) => ben!.socket.emit('start', reply));
    expect(await join()).toEqual({ ok: false, error: 'This game has already started' });
    expect(await ask((reply) => ana.socket.emit('settings', { rounds: 5 }, reply))).toEqual({ ok: true });
    expect((await until(ana.seen, (s) => s.settings.rounds === 5)).code).toBe(mine.code);
  });

  it('a lobby that cannot be made leaves you in the seat you have, and nothing behind', async () => {
    const url = await startServer();
    const ana = await connect(url);
    await ask((reply) => ana.socket.emit('create', { name: 'Ana' }, reply));
    expect(await ask((reply) => ana.socket.emit('create', { name: '   ' }, reply))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/choose a name/),
    });
    const odd = { name: 'Ana', settings: { rounds: 99 as never } };
    expect(await ask((reply) => ana.socket.emit('create', odd, reply))).toMatchObject({ ok: false });
    expect(server!.lobbies.size).toBe(1);
    expect(await ask((reply) => ana.socket.emit('settings', { rounds: 3 }, reply))).toEqual({ ok: true });
  });

  it('a guest who types the code of the lobby they are in keeps their own seat and name', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const mine = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana' }, reply),
    );
    if (!mine.ok) throw new Error(mine.error);
    expect(await ask((reply) => ana.socket.emit('join', { code: mine.code, name: 'Ana' }, reply))).toEqual(mine);
    expect(ana.seen.state!.members.map((m) => m.name)).toEqual(['Ana']);
  });

  it('an app that went away while its sign-in was being checked is not given a seat', async () => {
    // Seated anyway, it would count as here for good: the others would wait out its every turn.
    let checked: (player: null) => void = () => {};
    const asked: string[] = [];
    const url = await startServer({
      verify: (token) => {
        asked.push(token);
        return new Promise((resolve) => {
          checked = () => resolve({ ...ANA_SIGNED_IN });
        });
      },
    });
    const send = {
      find: (client: Client) => client.emit('find', { name: '', aceHigh: true, token: 'token-ana' }, () => {}),
      create: (client: Client) => client.emit('create', { name: '', token: 'token-ana' }, () => {}),
    };
    for (const [n, go] of Object.values(send).entries()) {
      const ana = await connect(url);
      go(ana.socket);
      for (let i = 0; i < 100 && asked.length <= n; i++) await new Promise((resolve) => setTimeout(resolve, 10));
      ana.socket.disconnect();
      await new Promise((resolve) => setTimeout(resolve, 50));
      checked(null);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(server!.lobbies.size).toBe(0);
    }
  });

  it('does not read a message far bigger than any the app sends', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const gone = new Promise<void>((resolve) => ana.socket.on('disconnect', () => resolve()));
    ana.socket.emit('create', { name: 'A'.repeat(200_000) }, () => {});
    await gone;
    expect(server!.lobbies.size).toBe(0);
  });

  it('uses the checked name and picture of a signed-in player, and gives them their own seat back', async () => {
    const accounts: Record<string, { userId: string; username: string; publicId: string; avatarUrl: string | null }> = {
      'token-ana': {
        userId: 'u-ana',
        username: 'AnaK',
        publicId: '48213377',
        avatarUrl: 'https://example.com/ana.png',
      },
    };
    const url = await startServer({ verify: async (token) => accounts[token] ?? null });
    expect(await (await fetch(`${url}/health`)).text()).toBe('Gurik game server: ok (accounts on)\n');
    const ana = await connect(url);
    const ben = await connect(url);

    // the name she typed is ignored: the profile decides
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'Queen of Gur', token: 'token-ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    await ask((reply) => ben.socket.emit('join', { code: created.code, name: 'Ben', token: null }, reply));
    const lobby = await until(ben.seen, (s) => s.members.length === 2);
    expect(lobby.members[0]).toMatchObject({
      name: 'AnaK',
      avatarUrl: 'https://example.com/ana.png',
      publicId: '48213377',
    });
    expect(lobby.members[1]).toMatchObject({ name: 'Ben', avatarUrl: null, publicId: null });

    // a token that is not valid (any more) is refused, for creating and for joining
    const expired = { ok: false, error: expect.stringMatching(/sign-in has expired/) };
    expect(await ask((reply) => ben.socket.emit('create', { name: 'Ben', token: 'made-up' }, reply))).toMatchObject(
      expired,
    );
    expect(
      await ask((reply) =>
        ben.socket.emit('join', { code: created.code, name: 'Ben', token: { not: 'a string' } as never }, reply),
      ),
    ).toMatchObject(expired);

    // Ana opens the game on a second device, mid-game, without her key to the lobby:
    // her account gets her the same seat, and nobody new appears at the table
    await ask((reply) => ana.socket.emit('start', reply));
    const phone = await connect(url);
    const again = await ask<{ code: string; memberId: string }>((reply) =>
      phone.socket.emit('join', { code: created.code, name: '', token: 'token-ana' }, reply),
    );
    expect(again).toEqual({ ok: true, code: created.code, memberId: created.memberId });
    const onPhone = await until(phone.seen, (s) => s.game !== null);
    expect(onPhone.you).toBe(0);
    expect(onPhone.members).toHaveLength(2);
    expect(onPhone.game!.players[0]!.groups).not.toBeNull();
    // a guest still cannot walk into a game in progress
    const late = await connect(url);
    expect(await ask((reply) => late.socket.emit('join', { code: created.code, name: 'Cem' }, reply))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/already started/),
    });
  });

  it('without accounts set up, a token is ignored and everybody is a guest', async () => {
    const url = await startServer();
    const ana = await connect(url);
    const created = await ask<{ code: string }>((reply) =>
      ana.socket.emit('create', { name: 'Ana', token: 'anything' }, reply),
    );
    expect(created.ok).toBe(true);
    expect((await until(ana.seen, (s) => s.members.length === 1)).members[0]).toMatchObject({
      name: 'Ana',
      publicId: null,
    });
  });

  it('plays a whole match against bots and returns to the lobby', async () => {
    const url = await startServer();
    const ana = await connect(url);
    await ask((reply) => ana.socket.emit('create', { name: 'Ana', settings: { fillWithBots: true } }, reply));
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });
    await until(ana.seen, (s) => s.game !== null);

    // Ana plays the simplest legal game: draw, then discard her first tile
    for (let i = 0; i < 400 && ana.seen.state!.game!.status === 'playing'; i++) {
      const { game, you } = ana.seen.state!;
      if (game!.round.current === you) {
        if (game!.round.phase === 'draw') {
          await ask((reply) => ana.socket.emit('action', { type: 'draw', source: 'middle' }, reply));
        } else {
          const tile = game!.players[you]!.groups!.flat()[0]!;
          await ask((reply) => ana.socket.emit('action', { type: 'discard', tile }, reply));
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const over = await until(ana.seen, (s) => s.game?.status === 'matchOver');
    expect(over.game!.results).toHaveLength(1);
    expect(over.game!.players.every((p) => p.groups !== null)).toBe(true);
    expect(await ask((reply) => ana.socket.emit('next', reply))).toEqual({ ok: true });
    const back = await until(ana.seen, (s) => s.game === null);
    expect(back.members).toHaveLength(1);
  }, 30_000);
});

describe('inviting friends', () => {
  const ANA = {
    userId: '00000000-0000-4000-8000-0000000000a1',
    username: 'AnaK',
    publicId: '11111111',
    avatarUrl: null,
  };
  const BEN = {
    userId: '00000000-0000-4000-8000-0000000000b1',
    username: 'BenM',
    publicId: '22222222',
    avatarUrl: null,
  };
  const CEM = {
    userId: '00000000-0000-4000-8000-0000000000c1',
    username: 'CemB',
    publicId: '33333333',
    avatarUrl: null,
  };
  const accounts: Record<string, typeof ANA> = { 'token-ana': ANA, 'token-ben': BEN, 'token-cem': CEM };
  /** Ana and Ben are friends; Cem is nobody's friend. */
  const friendsOf: Record<string, string[]> = { [ANA.userId]: [BEN.userId], [BEN.userId]: [ANA.userId] };

  async function setUp() {
    let clock = 1_000_000;
    const checks: string[] = [];
    const url = await startServer({
      verify: async (token) => accounts[token] ?? null,
      areFriends: async (token, userId) => {
        checks.push(`${accounts[token]?.username}->${userId}`);
        return (friendsOf[accounts[token]?.userId ?? ''] ?? []).includes(userId);
      },
      inviteMs: 10_000,
      now: () => clock,
    });
    const tick = (ms: number) => (clock += ms);
    return { url, checks, tick };
  }

  /** A signed-in player with the game open, collecting the invites they get. */
  async function present(url: string, token: string) {
    const player = await connect(url);
    const invites: unknown[] = [];
    player.socket.on('invited', (invite) => invites.push(invite));
    expect(await ask((reply) => player.socket.emit('hello', { token }, reply))).toEqual({ ok: true });
    return { ...player, invites };
  }

  async function lobbyOf(player: { socket: Client }, token: string | null) {
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      player.socket.emit('create', { name: 'Guest', token }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    return created.code;
  }

  const invite = (player: { socket: Client }, userId: string, token: string | null = 'token-ana') =>
    ask<{ seconds: number }>((reply) => player.socket.emit('invite', { userId, token }, reply));

  /** Lets the server's messages arrive. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  it('the leader invites a friend who has the game open; the invite reaches all their open apps', async () => {
    const { url, checks } = await setUp();
    const ana = await present(url, 'token-ana');
    const benPhone = await present(url, 'token-ben');
    const benLaptop = await present(url, 'token-ben');
    const code = await lobbyOf(ana, 'token-ana');

    expect(await invite(ana, BEN.userId)).toEqual({ ok: true, seconds: 10 });
    await settle();
    const expected = { code, from: { name: 'AnaK', avatarUrl: null }, seconds: 10 };
    expect(benPhone.invites).toEqual([expected]);
    expect(benLaptop.invites).toEqual([expected]);
    expect(ana.invites).toEqual([]);
    expect(checks).toEqual([`AnaK->${BEN.userId}`]);

    // Ben accepts by joining with the code
    const joined = await ask((reply) => benPhone.socket.emit('join', { code, name: '', token: 'token-ben' }, reply));
    expect(joined).toMatchObject({ ok: true });
    const lobby = await until(ana.seen, (s) => s.members.length === 2);
    expect(lobby.members[1]!.name).toBe('BenM');
    // once he is in, he cannot be invited again
    expect(await invite(ana, BEN.userId)).toMatchObject({ error: 'Your friend is already in the lobby' });
  });

  it('an invite lasts ten seconds; until then it cannot be sent again', async () => {
    const { url, tick } = await setUp();
    const ana = await present(url, 'token-ana');
    const ben = await present(url, 'token-ben');
    await lobbyOf(ana, 'token-ana');

    expect(await invite(ana, BEN.userId)).toMatchObject({ ok: true });
    tick(9_999);
    expect(await invite(ana, BEN.userId)).toMatchObject({ ok: false, error: expect.stringMatching(/Wait until/) });
    tick(1);
    expect(await invite(ana, BEN.userId)).toMatchObject({ ok: true });
    await settle();
    expect(ben.invites).toHaveLength(2);
  });

  it('only friends can be invited, with a valid sign-in, and only before the game', async () => {
    const { url } = await setUp();
    const ana = await present(url, 'token-ana');
    const ben = await present(url, 'token-ben');
    const cem = await present(url, 'token-cem');
    const code = await lobbyOf(ana, 'token-ana');

    // Cem is not Ana's friend
    expect(await invite(ana, CEM.userId)).toMatchObject({ error: 'You can only invite your friends' });
    // a made-up account id, and nonsense
    expect(await invite(ana, 'not-an-id')).toMatchObject({ error: 'That player does not exist' });
    expect(await ask((reply) => ana.socket.emit('invite', null as never, reply))).toMatchObject({ ok: false });
    // somebody else's token, or none
    expect(await invite(ana, BEN.userId, 'token-cem')).toMatchObject({ error: expect.stringMatching(/sign-in/) });
    expect(await invite(ana, BEN.userId, null)).toMatchObject({ error: expect.stringMatching(/sign-in/) });
    // yourself
    expect(await invite(ana, ANA.userId)).toMatchObject({ error: 'You are already in the lobby' });

    // a player who is not the leader may invite too, but only their own friends: Ben is not Cem's
    await ask((reply) => cem.socket.emit('join', { code, name: '', token: 'token-cem' }, reply));
    expect(await invite(cem, BEN.userId, 'token-cem')).toMatchObject({ error: 'You can only invite your friends' });

    // after the start
    await ask((reply) => ana.socket.emit('start', reply));
    expect(await invite(ana, BEN.userId)).toMatchObject({ error: 'The game has already started' });
    await settle();
    expect(ben.invites).toEqual([]);
    expect(cem.invites).toEqual([]);
  });

  it('anyone at a friends lobby invites their own friends, not only its leader', async () => {
    const { url } = await setUp();
    const cem = await present(url, 'token-cem');
    const ana = await present(url, 'token-ana');
    const ben = await present(url, 'token-ben');
    // Cem's lobby; Ana (not Cem's friend) comes in by its code and invites her friend Ben
    const code = await lobbyOf(cem, 'token-cem');
    await ask((reply) => ana.socket.emit('join', { code, name: '', token: 'token-ana' }, reply));
    expect(await invite(ana, BEN.userId)).toEqual({ ok: true, seconds: 10 });
    await settle();
    expect(ben.invites).toEqual([{ code, from: { name: 'AnaK', avatarUrl: null }, seconds: 10 }]);
    expect(await ask((reply) => ben.socket.emit('join', { code, name: '', token: 'token-ben' }, reply))).toMatchObject({
      ok: true,
    });
    const lobby = await until(cem.seen, (s) => s.members.length === 3);
    expect(lobby.members.map((m) => m.name)).toEqual(['CemB', 'AnaK', 'BenM']);
  });

  it('nobody invites to a public table: it fills by itself', async () => {
    const { url } = await setUp();
    const ana = await present(url, 'token-ana');
    await present(url, 'token-ben');
    const found = await ask((reply) => ana.socket.emit('find', { name: '', aceHigh: true, token: 'token-ana' }, reply));
    expect(found).toMatchObject({ ok: true });
    expect(await invite(ana, BEN.userId)).toMatchObject({ error: 'This table starts by itself' });
  });

  it('a guest cannot invite, and nobody can from outside a lobby', async () => {
    const { url } = await setUp();
    const guest = await connect(url);
    expect(await invite(guest, BEN.userId)).toMatchObject({ error: 'You are not in a lobby' });
    await lobbyOf(guest, null);
    expect(await invite(guest, BEN.userId)).toMatchObject({ error: 'Sign in to invite your friends' });
  });

  it('says so when the friend does not have the game open, or signed out, or the lobby is full', async () => {
    const { url } = await setUp();
    const ana = await present(url, 'token-ana');
    const code = await lobbyOf(ana, 'token-ana');
    expect(await invite(ana, BEN.userId)).toMatchObject({ error: 'Your friend does not have the game open right now' });

    // he opens the game, then signs out on it
    const ben = await present(url, 'token-ben');
    expect(await ask((reply) => ben.socket.emit('hello', { token: null }, reply))).toEqual({ ok: true });
    expect(await invite(ana, BEN.userId)).toMatchObject({
      error: expect.stringMatching(/does not have the game open/),
    });
    // and closes it after signing in again
    await ask((reply) => ben.socket.emit('hello', { token: 'token-ben' }, reply));
    ben.socket.disconnect();
    await settle();
    expect(await invite(ana, BEN.userId)).toMatchObject({
      error: expect.stringMatching(/does not have the game open/),
    });

    // a full lobby
    for (const name of ['Cem', 'Dea', 'Eli']) {
      const guest = await connect(url);
      await ask((reply) => guest.socket.emit('join', { code, name }, reply));
    }
    await present(url, 'token-ben');
    expect(await invite(ana, BEN.userId)).toMatchObject({ error: 'The lobby is full' });

    // a bad sign-in in hello is refused
    const stranger = await connect(url);
    expect(await ask((reply) => stranger.socket.emit('hello', { token: 'made-up' }, reply))).toMatchObject({
      ok: false,
      error: expect.stringMatching(/sign-in has expired/),
    });
  });

  it('without a friends check nobody can be invited', async () => {
    const url = await startServer({ verify: async (token) => accounts[token] ?? null });
    const ana = await present(url, 'token-ana');
    await present(url, 'token-ben');
    await lobbyOf(ana, 'token-ana');
    expect(await invite(ana, BEN.userId)).toMatchObject({ error: 'You can only invite your friends' });
  });
});

describe('nudging a friend about a new message', () => {
  const ANA = {
    userId: '00000000-0000-4000-8000-0000000000a1',
    username: 'AnaK',
    publicId: '11111111',
    avatarUrl: null,
  };
  const BEN = {
    userId: '00000000-0000-4000-8000-0000000000b1',
    username: 'BenM',
    publicId: '22222222',
    avatarUrl: null,
  };
  const CEM = {
    userId: '00000000-0000-4000-8000-0000000000c1',
    username: 'CemB',
    publicId: '33333333',
    avatarUrl: null,
  };
  const accounts: Record<string, typeof ANA> = { 'token-ana': ANA, 'token-ben': BEN, 'token-cem': CEM };
  const friendsOf: Record<string, string[]> = { [ANA.userId]: [BEN.userId], [BEN.userId]: [ANA.userId] };

  async function setUp() {
    let clock = 5_000_000;
    const url = await startServer({
      verify: async (token) => accounts[token] ?? null,
      areFriends: async (token, userId) => (friendsOf[accounts[token]?.userId ?? ''] ?? []).includes(userId),
      now: () => clock,
    });
    return { url, tick: (ms: number) => (clock += ms) };
  }
  async function present(url: string, token: string) {
    const player = await connect(url);
    const news: unknown[] = [];
    player.socket.on('news', (n) => news.push(n));
    await ask((reply) => player.socket.emit('hello', { token }, reply));
    return { ...player, news };
  }
  const poke = (player: { socket: Client }, to: string, token: string | null = 'token-ana') =>
    ask((reply) => player.socket.emit('poke', { to, token }, reply));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  it("reaches all the friend's open apps, and the sender's other apps, but not the sending one", async () => {
    const { url } = await setUp();
    const anaPhone = await present(url, 'token-ana');
    const anaLaptop = await present(url, 'token-ana');
    const ben = await present(url, 'token-ben');
    expect(await poke(anaPhone, BEN.userId)).toEqual({ ok: true });
    await settle();
    expect(ben.news).toEqual([{ with: ANA.userId }]);
    expect(anaLaptop.news).toEqual([{ with: BEN.userId }]);
    expect(anaPhone.news).toEqual([]);
  });

  it('only between friends, with a valid sign-in, about a real account', async () => {
    const { url } = await setUp();
    const ana = await present(url, 'token-ana');
    const cem = await present(url, 'token-cem');
    expect(await poke(ana, CEM.userId)).toMatchObject({ ok: false, error: 'You can only write to your friends' });
    expect(await poke(ana, BEN.userId, 'token-nobody')).toMatchObject({ error: expect.stringMatching(/sign-in/) });
    expect(await poke(ana, BEN.userId, null)).toMatchObject({ error: expect.stringMatching(/sign-in/) });
    expect(await poke(ana, 'not-an-id')).toMatchObject({ error: 'That player does not exist' });
    expect(await ask((reply) => ana.socket.emit('poke', null as never, reply))).toMatchObject({ ok: false });
    await settle();
    expect(cem.news).toEqual([]);
    const lonely = await startServer({ verify: async (token) => accounts[token] ?? null });
    const alone = await present(lonely, 'token-ana');
    expect(await poke(alone, BEN.userId)).toMatchObject({ error: 'You can only write to your friends' });
  });

  it('more than 30 pokes a minute from one app are let through quietly but not passed on', async () => {
    const { url, tick } = await setUp();
    const ana = await present(url, 'token-ana');
    const ben = await present(url, 'token-ben');
    for (let i = 0; i < 32; i++) expect(await poke(ana, BEN.userId)).toEqual({ ok: true });
    await settle();
    expect(ben.news).toHaveLength(30);
    tick(60_001);
    await poke(ana, BEN.userId);
    await settle();
    expect(ben.news).toHaveLength(31);
  });

  it('pokes over the limit do not reach the database either', async () => {
    let lookedUp = 0;
    const url = await startServer({
      verify: async (token) => {
        lookedUp += 1;
        return accounts[token] ?? null;
      },
      areFriends: async () => {
        lookedUp += 1;
        return true;
      },
    });
    const ana = await present(url, 'token-ana');
    lookedUp = 0;
    for (let i = 0; i < 40; i++) expect(await poke(ana, BEN.userId)).toEqual({ ok: true });
    expect(lookedUp).toBe(30 * 2);
  });
});

describe('playing online with strangers', () => {
  const find = (
    client: { socket: Client },
    request: { name: string; aceHigh: boolean; rounds?: number; token?: string },
  ) => ask<{ code: string; memberId: string }>((reply) => client.socket.emit('find', request, reply));

  it('matches players who made the same 12-13-1 choice, and starts when four are there', async () => {
    const url = await startServer();
    const [ana, ben, cem, dua, eda] = await Promise.all([1, 2, 3, 4, 5].map(() => connect(url)));
    const first = await find(ana!, { name: 'Ana', aceHigh: false });
    if (!first.ok) throw new Error(first.error);
    const waiting = await until(ana!.seen, (s) => s.code === first.code);
    expect(waiting).toMatchObject({ kind: 'public', game: null, settings: { aceHigh: false, rounds: 1 } });
    // alone: no clock until somebody else comes
    expect(waiting.startsAt).toBeNull();

    // a player who wants 12-13-1 goes to another table
    const other = await find(eda!, { name: 'Eda', aceHigh: true });
    expect(other).toMatchObject({ ok: true });
    expect((other as { code: string }).code).not.toBe(first.code);

    for (const [client, name] of [
      [ben!, 'Ben'],
      [cem!, 'Cem'],
    ] as const) {
      expect(await find(client, { name, aceHigh: false })).toMatchObject({ ok: true, code: first.code });
    }
    const three = await until(ana!.seen, (s) => s.members.length === 3);
    expect(three.game).toBeNull();
    expect(three.startsAt).toBeGreaterThan(three.now);
    expect(await find(dua!, { name: 'Dua', aceHigh: false })).toMatchObject({ ok: true, code: first.code });
    const playing = await until(ana!.seen, (s) => s.game !== null);
    expect(playing.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Ben', false],
      ['Cem', false],
      ['Dua', false],
    ]);
    // nobody started it by hand, and nobody can steer it
    expect(await ask((reply) => ana!.socket.emit('next', reply))).toEqual({
      ok: false,
      error: 'This table starts by itself',
    });
  });

  it('starts after the wait with the two who are there, without bots; a friend can join a waiting table by its code', async () => {
    const url = await startServer({ lobby: { botDelayMs: [5, 10], matchWaitMs: 300 } });
    const ana = await connect(url);
    const ben = await connect(url);
    const found = await find(ana, { name: 'Ana', aceHigh: true });
    if (!found.ok) throw new Error(found.error);
    expect(await ask((reply) => ben.socket.emit('join', { code: found.code, name: 'Ben' }, reply))).toMatchObject({
      ok: true,
    });
    const playing = await until(ana.seen, (s) => s.game !== null);
    expect(playing.members.map((m) => [m.name, m.bot])).toEqual([
      ['Ana', false],
      ['Ben', false],
    ]);
    expect(playing.game!.players).toHaveLength(2);
  });

  it('the players there can start sooner: once both have asked, the game starts without the wait', async () => {
    const url = await startServer({ lobby: { botDelayMs: [5, 10], matchWaitMs: 60_000 } });
    const ana = await connect(url);
    const ben = await connect(url);
    const found = await find(ana, { name: 'Ana', aceHigh: true });
    if (!found.ok) throw new Error(found.error);
    // alone, there is nobody to start with
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({
      ok: false,
      error: 'Wait until somebody else sits down',
    });
    await find(ben, { name: 'Ben', aceHigh: true });
    await until(ana.seen, (s) => s.members.length === 2);
    expect(await ask((reply) => ben.socket.emit('start', reply))).toEqual({ ok: true });
    const asked = await until(ana.seen, (s) => s.startVotes?.length === 1);
    expect(asked.startVotes).toEqual([asked.members[1]!.chatId]);
    expect(await ask((reply) => ana.socket.emit('start', reply))).toEqual({ ok: true });
    const playing = await until(ana.seen, (s) => s.game !== null);
    expect(playing.game!.players).toHaveLength(2);
  });

  it('players who chose 3 rounds sit together, apart from those who chose one (or did not say)', async () => {
    const url = await startServer({ lobby: { botDelayMs: [5, 10], matchWaitMs: 60_000 } });
    const [ana, ben, cem] = await Promise.all([connect(url), connect(url), connect(url)]);
    const a = await find(ana, { name: 'Ana', aceHigh: true, rounds: 3 });
    const b = await find(ben, { name: 'Ben', aceHigh: true });
    const c = await find(cem, { name: 'Cem', aceHigh: true, rounds: 3 });
    if (!a.ok || !b.ok || !c.ok) throw new Error('not seated');
    expect(c.code).toBe(a.code);
    expect(b.code).not.toBe(a.code);
    const table = await until(ana.seen, (s) => s.members.length === 2);
    expect(table.settings.rounds).toBe(3);
    expect(await find(ben, { name: 'Ben', aceHigh: true, rounds: 4 })).toEqual({
      ok: false,
      error: 'A match has 1, 3 or 5 rounds',
    });
  });

  it('a player alone is told the wait is over, and Play again finds a new table after the game', async () => {
    const url = await startServer({ lobby: { botDelayMs: [5, 10], matchWaitMs: 200 } });
    const ana = await connect(url);
    const found = await find(ana, { name: 'Ana', aceHigh: false });
    if (!found.ok) throw new Error(found.error);
    await until(ana.seen, (s) => s.startsAt === null && s.game === null);
    // looking again from a table leaves it: the old one is gone
    const again = await find(ana, { name: 'Ana', aceHigh: false });
    if (!again.ok) throw new Error(again.error);
    expect(again.code).not.toBe(found.code);
    expect(server!.lobbies.size).toBe(1);
  });

  it('refuses a missing choice or name, and takes a signed-in player name from their profile', async () => {
    const accounts: Record<string, { userId: string; username: string; publicId: string; avatarUrl: string | null }> = {
      'token-ana': { userId: 'u-ana', username: 'AnaK', publicId: '48213377', avatarUrl: null },
    };
    const url = await startServer({ verify: async (token) => accounts[token] ?? null });
    const ana = await connect(url);
    expect(await ask((reply) => ana.socket.emit('find', { name: 'Ana' } as never, reply))).toEqual({
      ok: false,
      error: 'Choose whether 12-13-1 is allowed',
    });
    expect(await find(ana, { name: '  ', aceHigh: true })).toMatchObject({ ok: false, error: 'Please choose a name' });
    expect(await find(ana, { name: 'x', aceHigh: true, token: 'nope' })).toMatchObject({ ok: false });
    expect(await find(ana, { name: 'Someone', aceHigh: true, token: 'token-ana' })).toMatchObject({ ok: true });
    const state = await until(ana.seen, (s) => s.kind === 'public');
    expect(state.members[0]).toMatchObject({ name: 'AnaK', publicId: '48213377' });
    // the same account from a second device sits in the same seat
    const tablet = await connect(url);
    const twice = await find(tablet, { name: 'x', aceHigh: true, token: 'token-ana' });
    expect(twice).toMatchObject({ ok: true, code: state.code });
    expect((await until(tablet.seen, (s) => s.kind === 'public')).members).toHaveLength(1);
  });
});

describe('the chat at a table', () => {
  const ANA = {
    userId: '00000000-0000-4000-8000-0000000000a1',
    username: 'AnaK',
    publicId: '11111111',
    avatarUrl: null,
  };
  const BEN = {
    userId: '00000000-0000-4000-8000-0000000000b1',
    username: 'BenM',
    publicId: '22222222',
    avatarUrl: null,
  };
  const accounts: Record<string, typeof ANA> = { 'token-ana': ANA, 'token-ben': BEN };
  type Line = { id: number; from: string; seat: number; name: string; text: string };

  async function table(extra: Partial<Parameters<typeof startServer>[0]> = {}) {
    const reports: unknown[][] = [];
    const blocks: unknown[][] = [];
    const url = await startServer({
      verify: async (token) => accounts[token] ?? null,
      starOut: async (text) => text.replace(/\bdarn\b/gi, '****'),
      reportPlayer: async (...args) => {
        reports.push(args);
        return args[2] === 'boring' ? 'invalid' : 'sent';
      },
      blockPlayer: async (...args) => {
        blocks.push(args);
      },
      ...extra,
    });
    /** A player in a browser, collecting the chat lines they get. */
    const player = async () => {
      const p = await connect(url);
      const lines: Line[] = [];
      const resets: number[] = [];
      p.socket.on('chat', (update) => {
        if (update.reset) {
          resets.push(update.lines.length);
          lines.length = 0;
        }
        lines.push(...(update.lines as Line[]));
      });
      return { ...p, lines, resets };
    };
    const ana = await player();
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: '', token: 'token-ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    const ben = await player();
    await ask((reply) => ben.socket.emit('join', { code: created.code, name: '', token: 'token-ben' }, reply));
    const guest = await player();
    await ask((reply) => guest.socket.emit('join', { code: created.code, name: 'Cem' }, reply));
    const lobby = await until(ana.seen, (s) => s.members.length === 3);
    return {
      url,
      code: created.code,
      ana,
      ben,
      guest,
      player,
      chatIds: lobby.members.map((m) => m.chatId),
      reports,
      blocks,
    };
  }
  const say = (who: { socket: Client }, text: unknown) =>
    ask((reply) => who.socket.emit('say', { text } as never, reply));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

  it('what one player says reaches everybody at the table, bad words starred out', async () => {
    const { ana, ben, guest, chatIds } = await table();
    expect(await say(ben, 'Good luck, darn it')).toEqual({ ok: true });
    expect(await say(guest, '🔥')).toEqual({ ok: true });
    await settle();
    for (const p of [ana, ben, guest]) {
      expect(p.lines.map((l) => `${l.name}:${l.text}`)).toEqual(['BenM:Good luck, **** it', 'Cem:🔥']);
    }
    expect(ana.lines[0]).toMatchObject({ from: chatIds[1], seat: 1 });
  });

  it('someone who joins gets what was said so far', async () => {
    const { code, ana, player } = await table();
    await say(ana, 'Welcome');
    const dea = await player();
    await ask((reply) => dea.socket.emit('join', { code, name: 'Dea' }, reply));
    await settle();
    expect(dea.resets).toEqual([1]);
    expect(dea.lines.map((l) => l.text)).toEqual(['Welcome']);
  });

  it('refuses nonsense, too much at once, and players who are not at a table', async () => {
    const { ana, player } = await table();
    expect(await say(ana, '   ')).toMatchObject({ ok: false, error: 'Type something first' });
    expect(await say(ana, { not: 'text' })).toMatchObject({ ok: false });
    for (let i = 0; i < 5; i++) await say(ana, `line ${i}`);
    expect(await say(ana, 'too fast')).toMatchObject({ error: 'Slow down a little' });
    const stranger = await player();
    expect(await say(stranger, 'hi')).toMatchObject({ error: 'You are not in a lobby' });
  });

  it('chat still works when the bad-words list cannot be reached', async () => {
    const slow = await table({ starOut: () => Promise.reject(new Error('down')) });
    expect(await say(slow.ana, 'still here')).toEqual({ ok: true });
    await settle();
    expect(slow.ben.lines.map((l) => l.text)).toEqual(['still here']);
    const none = await table({ starOut: undefined });
    expect(await say(none.ana, 'darn')).toEqual({ ok: true });
    await settle();
    expect(none.ben.lines.map((l) => l.text)).toEqual(['darn']);
  });

  it('a signed-in player reports another, with what they said here, and can block them too', async () => {
    const { ana, ben, chatIds, reports, blocks } = await table();
    await say(ben, 'you are terrible');
    await say(ben, 'quit the game');
    const report = (request: object) => ask((reply) => ana.socket.emit('report', request as never, reply));
    expect(
      await report({ chatId: chatIds[1], why: 'harassment', note: ' rude ', alsoBlock: true, token: 'token-ana' }),
    ).toEqual({ ok: true });
    expect(reports).toEqual([['token-ana', BEN.userId, 'harassment', 'rude', ['you are terrible', 'quit the game']]]);
    expect(blocks).toEqual([['token-ana', BEN.userId]]);
    // a wrong reason is refused in words; without alsoBlock nobody is blocked
    expect(await report({ chatId: chatIds[1], why: 'boring', token: 'token-ana' })).toMatchObject({
      error: expect.stringMatching(/Choose a reason/),
    });
    expect(blocks).toHaveLength(1);
  });

  it('guests cannot report or be reported (they can be muted); nobody reports themselves', async () => {
    const { ana, guest, chatIds } = await table();
    const report = (who: { socket: Client }, request: object) =>
      ask((reply) => who.socket.emit('report', request as never, reply));
    expect(await report(guest, { chatId: chatIds[0], why: 'spam' })).toMatchObject({
      error: expect.stringMatching(/Sign in to report/),
    });
    expect(await report(ana, { chatId: chatIds[2], why: 'spam', token: 'token-ana' })).toMatchObject({
      error: expect.stringMatching(/Only players who signed in/),
    });
    expect(await report(ana, { chatId: chatIds[0], why: 'spam', token: 'token-ana' })).toMatchObject({
      error: 'You cannot report yourself',
    });
    expect(await report(ana, { chatId: 'nobody', why: 'spam', token: 'token-ana' })).toMatchObject({
      error: expect.stringMatching(/not at this table/),
    });
    const offline = await table({ reportPlayer: undefined });
    expect(await report(offline.ana, { chatId: offline.chatIds[1], why: 'spam', token: 'token-ana' })).toMatchObject({
      error: 'Reporting is not available right now',
    });
  });
});

describe('coins and looks', () => {
  it('shows a signed-in player look read from their account, and tells them what a game paid', async () => {
    const accounts: Record<string, { userId: string; username: string; publicId: string; avatarUrl: null }> = {
      'token-ana': { userId: 'u-ana', username: 'Ana', publicId: '11111111', avatarUrl: null },
      'token-ben': { userId: 'u-ben', username: 'Ben', publicId: '22222222', avatarUrl: null },
    };
    const recorded: unknown[] = [];
    const url = await startServer({
      verify: async (token) => accounts[token] ?? null,
      lookUp: async (publicId) =>
        publicId === '11111111'
          ? { loadout: { frame: 'royalGoldLuxe' }, owner: true, titles: { gur: 'pro', pishpirik: 'beginner' } }
          : null,
      record: async (report) => {
        recorded.push(report);
        return { coins: report.coins + 50, title: null, achievements: [] };
      },
    });
    const ana = await connect(url);
    const ben = await connect(url);
    const rewards: unknown[] = [];
    ana.socket.on('reward', (news) => rewards.push(news));
    const created = await ask<{ code: string; memberId: string }>((reply) =>
      ana.socket.emit('create', { name: 'x', token: 'token-ana' }, reply),
    );
    if (!created.ok) throw new Error(created.error);
    await ask((reply) => ben.socket.emit('join', { code: created.code, name: 'y', token: 'token-ben' }, reply));
    const seen = await until(ben.seen, (s) => s.members.length === 2 && (s.members[0]!.look ?? null) !== null);
    expect(seen.members[0]!.look).toMatchObject({ frame: 'royalGoldLuxe', title: 'pro', owner: true });
    expect(seen.members[1]!.look).toBeNull();

    await ask((reply) => ana.socket.emit('start', reply));
    await until(ana.seen, (s) => s.game !== null);
    await ask((reply) => ben.socket.emit('leave', reply));
    await until(ana.seen, (s) => (s.opponentLeft ?? null) !== null);
    await ask((reply) => ana.socket.emit('leftChoice', { choice: 'end' }, reply));
    for (let i = 0; i < 100 && rewards.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
    expect(rewards).toEqual([{ game: 'gur', coins: 60, title: null, achievements: [] }]);
    expect(recorded).toHaveLength(2);
  });
});
