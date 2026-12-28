/** One visitor cannot wear the server out, guess their way into a lobby, or pass for somebody else. */
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { Allowance, LIMITS, networkOf } from '../src/guard';
import { guestName, passesForAnother } from '../src/names';
import { createGameServer } from '../src/server';
import type { GameServer } from '../src/server';
import type { Ack, LobbyState } from '../src/protocol';

let server: GameServer | undefined;
const clients: Socket[] = [];

async function startServer(config: Parameters<typeof createGameServer>[0] = {}) {
  server = createGameServer(config);
  await new Promise<void>((resolve) => server!.http.listen(0, resolve));
  return `http://localhost:${(server.http.address() as AddressInfo).port}`;
}

/** A connection, or null when the server refused it. `address`: what the proxy says the player's address is. */
async function connect(url: string, options: { address?: string; transports?: string[] } = {}) {
  const socket = io(url, {
    transports: (options.transports ?? ['websocket']) as ['websocket'],
    forceNew: true,
    reconnection: false,
    extraHeaders: options.address ? { 'cf-connecting-ip': options.address } : undefined,
  });
  clients.push(socket);
  return new Promise<Socket | null>((resolve) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', () => resolve(null));
  });
}

type Answer = Ack<{ code: string; memberId: string }>;
const ask = (socket: Socket, event: string, ...payload: unknown[]) =>
  new Promise<Answer>((resolve) => socket.emit(event, ...payload, resolve));

afterEach(async () => {
  for (const socket of clients.splice(0)) socket.disconnect();
  await server?.close();
  server = undefined;
});

describe('an allowance', () => {
  it('lets a burst through, then as much as comes back with time, for each key on its own', () => {
    let time = 0;
    const allowance = new Allowance({ burst: 3, perSecond: 0.5 }, () => time);
    expect([1, 2, 3, 4].map(() => allowance.take('ana'))).toEqual([true, true, true, false]);
    expect(allowance.take('ben')).toBe(true);
    time += 1_900;
    expect(allowance.has('ana')).toBe(false);
    time += 200;
    expect(allowance.has('ana')).toBe(true);
    expect([allowance.take('ana'), allowance.take('ana')]).toEqual([true, false]);
    // never more than the burst, however long somebody was away
    time += 3_600_000;
    expect([1, 2, 3, 4].map(() => allowance.take('ana'))).toEqual([true, true, true, false]);
  });

  it('forgets everybody who has all of it again', () => {
    let time = 0;
    const allowance = new Allowance({ burst: 2, perSecond: 1 }, () => time);
    allowance.take('ana');
    allowance.sweep();
    expect(allowance.size).toBe(1);
    time += 1_000;
    allowance.sweep();
    expect(allowance.size).toBe(0);
  });
});

describe('a network', () => {
  it('is an IPv4 address, or the first half of an IPv6 one (all of a household)', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf('2001:db8:85a3:8d3:1319:8a2e:370:7348')).toBe('2001:db8:85a3:8d3');
    expect(networkOf('2001:0db8:85a3:08d3::1')).toBe('2001:db8:85a3:8d3');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0');
    expect(networkOf('::1')).toBe('0:0:0:0');
    expect(networkOf('fe80::1%eth0')).toBe('fe80:0:0:0');
    expect(networkOf('not an address')).toBe('not an address');
  });
});

describe('guessing lobby codes', () => {
  const TOO_MANY = { ok: false, error: 'Too many codes that fit no lobby. Wait a few minutes and try again' };

  it.each(['', '/pishpirik'])('stops after too many that fit no lobby (%s), for that network only', async (game) => {
    const url = await startServer({
      addressHeader: 'cf-connecting-ip',
      limits: { wrongCodes: { burst: 5, perSecond: 0 } },
    });
    const guesser = (await connect(url + game, { address: '203.0.113.1' }))!;
    for (let i = 0; i < 5; i++) {
      expect(await ask(guesser, 'join', { code: `AAAA${i + 2}`, name: 'Guesser' })).toMatchObject({
        error: 'No lobby has that code. Check it and try again',
      });
    }
    expect(await ask(guesser, 'join', { code: 'AAAA9', name: 'Guesser' })).toEqual(TOO_MANY);

    // not even the right one now, nor from a new connection of theirs
    const ana = (await connect(url + game, { address: '203.0.113.2' }))!;
    const lobby = await ask(ana, 'create', { name: 'Ana' });
    if (!lobby.ok) throw new Error('no lobby');
    const again = (await connect(url + game, { address: '203.0.113.1' }))!;
    expect(await ask(again, 'join', { code: lobby.code, name: 'Guesser' })).toEqual(TOO_MANY);
    // everybody else comes in as ever
    const ben = (await connect(url + game, { address: '203.0.113.3' }))!;
    expect(await ask(ben, 'join', { code: lobby.code, name: 'Ben' })).toMatchObject({ ok: true });
  });

  it('coming back to a seat does not tell which codes are lobbies', async () => {
    const url = await startServer();
    for (const game of ['', '/pishpirik']) {
      const ana = (await connect(url + game))!;
      const lobby = await ask(ana, 'create', { name: 'Ana' });
      if (!lobby.ok) throw new Error('no lobby');
      const stranger = (await connect(url + game))!;
      const real = await ask(stranger, 'rejoin', { code: lobby.code, memberId: 'made-up' });
      const none = await ask(stranger, 'rejoin', { code: 'AAAA2', memberId: 'made-up' });
      expect(real).toEqual({ ok: false, error: 'You are no longer in that lobby' });
      expect(none).toEqual(real);
      expect(await ask(stranger, 'peek', { code: lobby.code, memberId: 'made-up' })).toEqual(
        await ask(stranger, 'peek', { code: 'AAAA2', memberId: 'made-up' }),
      );
    }
  });
});

describe('wearing the server out', () => {
  it('a connection that asks far too fast is told to wait, and closed when it goes on', async () => {
    const url = await startServer({ limits: { requests: { burst: 10, perSecond: 0 } } });
    const flood = (await connect(url))!;
    const closed = new Promise<string>((resolve) => flood.on('disconnect', resolve));
    const answers = await Promise.all(Array.from({ length: 30 }, () => ask(flood, 'next')));
    expect(answers.filter((a) => !a.ok && a.error === 'You are not in a lobby')).toHaveLength(10);
    expect(answers.filter((a) => !a.ok && /Too many requests/.test(a.error))).toHaveLength(20);
    for (let i = 0; i < 100; i++) flood.emit('next', () => undefined);
    expect(await closed).toBe('io server disconnect');
  });

  it('the usual limit is far above what a player does: a rack sorted tile by tile, and more', async () => {
    const url = await startServer();
    const ana = (await connect(url))!;
    await ask(ana, 'create', { name: 'Ana' });
    // forty moves in one breath, which nobody has the hands for
    const answers = await Promise.all(Array.from({ length: 40 }, () => ask(ana, 'settings', { rounds: 3 })));
    expect(answers.every((a) => a.ok)).toBe(true);
    expect(LIMITS.requests.perSecond).toBeGreaterThanOrEqual(5);
  });

  it.each(['', '/pishpirik'])('a network opens only so many tables (%s); sitting down at one is free', async (game) => {
    const url = await startServer({
      addressHeader: 'cf-connecting-ip',
      limits: { tables: { burst: 2, perSecond: 0 } },
    });
    const socket = (await connect(url + game, { address: '203.0.113.1' }))!;
    const find = { name: 'Ana', aceHigh: true, length: 'short' };
    expect(await ask(socket, 'create', { name: 'Ana' })).toMatchObject({ ok: true });
    expect(await ask(socket, 'find', find)).toMatchObject({ ok: true });
    const refused = { ok: false, error: 'Too many new tables from your network. Wait a few minutes and try again' };
    expect(await ask(socket, 'create', { name: 'Ana' })).toEqual(refused);
    // a public table is waiting (the one from before): somebody else from there still sits down at it
    const friend = (await connect(url + game, { address: '203.0.113.1' }))!;
    expect(await ask(friend, 'find', { ...find, name: 'Ben' })).toMatchObject({ ok: true });
  });

  it('a network has only so many connections open, and so does the server', async () => {
    const url = await startServer({
      addressHeader: 'cf-connecting-ip',
      limits: { connectionsPerAddress: 2, connections: 3 },
    });
    const first = (await connect(url, { address: '2001:db8:1:1::1' }))!;
    expect(await connect(url, { address: '2001:db8:1:1::2' })).not.toBeNull();
    // the same household, whatever the second half of the address
    expect(await connect(url, { address: '2001:db8:1:1:ffff::3' })).toBeNull();
    expect(await connect(url, { address: '203.0.113.2' })).not.toBeNull();
    // full
    expect(await connect(url, { address: '203.0.113.3' })).toBeNull();
    // somebody went: there is room again
    first.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await connect(url, { address: '203.0.113.3' })).not.toBeNull();
  });

  it('believes a header about the address only when it stands behind the proxy that writes it', async () => {
    const url = await startServer({ limits: { connectionsPerAddress: 1 } });
    expect(await connect(url, { address: '203.0.113.1' })).not.toBeNull();
    // another made-up address is still the same computer
    expect(await connect(url, { address: '203.0.113.2' })).toBeNull();
  });

  it('checks only so many sign-ins and names for a network', async () => {
    let asked = 0;
    const url = await startServer({
      limits: { checks: { burst: 3, perSecond: 0 } },
      verify: async () => {
        asked += 1;
        return null;
      },
      starOut: async (text) => {
        asked += 1;
        return text;
      },
    });
    const socket = (await connect(url))!;
    for (let i = 0; i < 3; i++) await ask(socket, 'create', { name: 'Ana', token: `made-up-${i}` });
    expect(await ask(socket, 'create', { name: 'Ana', token: 'made-up' })).toEqual({
      ok: false,
      error: 'Too many requests. Wait a moment and try again',
    });
    expect(await ask(socket, 'find', { name: 'Ana', aceHigh: true })).toMatchObject({ ok: false });
    expect(asked).toBe(3);
  });

  it('speaks only the way the app does (WebSocket)', async () => {
    const url = await startServer();
    expect(await connect(url, { transports: ['polling'] })).toBeNull();
    expect((await fetch(`${url}/socket.io/?EIO=4&transport=polling`)).ok).toBe(false);
  });
});

describe("a guest's name", () => {
  const stars = async (text: string) => text.replace(/kot/gi, '***');

  it('is refused when it could pass for the game, its owners, a bot, or somebody else in another alphabet', async () => {
    for (const name of ['Gurik', 'gurik support', 'G.u.r.i.k', 'Admin', 'the owner', 'Bot 2', 'An\u0430']) {
      expect(passesForAnother(name)).toBe(true);
      await expect(guestName(name, stars)).rejects.toThrow('Please choose another name');
    }
    for (const name of ['Ana', 'Badminton', 'Botan', 'Çelë 1', 'Анна', "O'Brien-Gashi"]) {
      expect(passesForAnother(name)).toBe(false);
      expect(await guestName(name, stars)).toBe(name);
    }
  });

  it('is refused when it holds a word from the list; cleaned and cut like before', async () => {
    await expect(guestName('kot', stars)).rejects.toThrow('Please choose another name');
    expect(await guestName('  Ana   Maria ', stars)).toBe('Ana Maria');
    expect(await guestName('<script>alert(1)</script>', stars)).toBe('scriptalert1scri');
    await expect(guestName('<>', stars)).rejects.toThrow('Please choose a name');
  });

  it.each(['', '/pishpirik'])('is checked before a guest sits down anywhere (%s)', async (game) => {
    const url = await startServer({ starOut: stars });
    const ana = (await connect(url + game))!;
    const seen: { state: LobbyState | null } = { state: null };
    ana.on('state', (state: LobbyState) => (seen.state = state));
    const lobby = await ask(ana, 'create', { name: 'Ana' });
    if (!lobby.ok) throw new Error('no lobby');
    const bad = (await connect(url + game))!;
    const refused = { ok: false, error: 'Please choose another name' };
    expect(await ask(bad, 'create', { name: 'Admin' })).toEqual(refused);
    expect(await ask(bad, 'join', { code: lobby.code, name: 'kot' })).toEqual(refused);
    expect(await ask(bad, 'find', { name: 'Gurik', aceHigh: true })).toEqual(refused);
    expect(await ask(bad, 'join', { code: lobby.code, name: 'Ben' })).toMatchObject({ ok: true });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(seen.state?.members.map((m) => m.name)).toEqual(['Ana', 'Ben']);
    // typing the code of the lobby you are in asks for no name
    expect(await ask(bad, 'join', { code: lobby.code, name: '' })).toMatchObject({ ok: true });
  });
});
