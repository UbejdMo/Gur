/**
 * What becomes of a request while there is no connection, the same in both games (src/online/gameLine.ts):
 * a phone in a pocket or a lift, and a free server that takes a minute or two to wake.
 */
import type { Ack } from '@gur/server/protocol';
import { Connection, PishpirikConnection } from '@/online/connection';
import type { SessionStore, SocketLike } from '@/online/connection';

type Answer = Ack<Record<string, unknown>>;

/** A stand-in for the socket, which, like the real one, never answers what was on its way when the line went. */
class FakeSocket implements SocketLike {
  connected = false;
  sent: { event: string; payload: unknown; reply: (answer: Answer) => void }[] = [];
  private handlers = new Map<string, (...args: unknown[]) => void>();

  on(event: string, listener: (...args: unknown[]) => void) {
    this.handlers.set(event, listener);
  }
  emit(event: string, ...args: unknown[]) {
    const reply = args.pop() as (answer: Answer) => void;
    this.sent.push({ event, payload: args[0], reply });
  }
  disconnect() {
    this.fire('disconnect');
  }
  fire(event: string, ...args: unknown[]) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect') this.connected = false;
    this.handlers.get(event)?.(...args);
  }
  events() {
    return this.sent.map((s) => s.event);
  }
  last(event: string) {
    return this.sent.filter((s) => s.event === event).at(-1)!;
  }
}

function memoryStore(): SessionStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => void (value === null ? data.delete(key) : data.set(key, value)),
  };
}

async function settle() {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

const seat = (code: string, memberId: string) => ({ ok: true as const, code, memberId });

const LINES = {
  Gur: {
    make: (socket: FakeSocket, store: SessionStore) => {
      const line = new Connection(
        () => socket,
        store,
        () => 0,
      );
      return { line, move: () => line.act({ type: 'draw', source: 'middle' }), find: () => line.find('Ana', true) };
    },
    move: 'action',
    key: 'gur.session',
  },
  Pishpirik: {
    make: (socket: FakeSocket, store: SessionStore) => {
      const line = new PishpirikConnection(
        () => socket,
        store,
        () => 0,
      );
      return { line, move: () => line.play(7), find: () => line.find('Ana', 'short') };
    },
    move: 'play',
    key: 'gur.pishpirik.session',
  },
};

describe.each(Object.entries(LINES))('%s, without a connection', (_game, { make, move: moveEvent, key }) => {
  /** Ana at a table, with the line up. */
  async function atTable() {
    const socket = new FakeSocket();
    const store = memoryStore();
    const player = make(socket, store);
    const joined = player.line.join('ABCDE', 'Ana');
    socket.fire('connect');
    await settle();
    socket.last('join').reply(seat('ABCDE', 'key-1'));
    await joined;
    socket.fire('state', { code: 'ABCDE', now: 0 });
    socket.sent = [];
    return { socket, store, ...player };
  }

  it('a move made at a table is refused at once and never sent late; the seat is taken again first', async () => {
    const { socket, line, move } = await atTable();
    socket.fire('disconnect');
    // sent as soon as the line was back, before the seat was taken again, it was refused: "You are not in a lobby"
    expect(await move()).toMatchObject({ ok: false, error: expect.stringMatching(/Connection lost/) });
    expect(await line.say('Hello')).toMatchObject({ ok: false });
    socket.fire('connect');
    expect(socket.events()).toEqual(['rejoin']);
    socket.last('rejoin').reply({ ok: true });
    const moved = move();
    expect(socket.events()).toEqual(['rejoin', moveEvent]);
    socket.last(moveEvent).reply({ ok: true });
    expect(await moved).toEqual({ ok: true });
  });

  it('a move on its way when the connection goes is answered then, not minutes later', async () => {
    const { socket, line, move } = await atTable();
    const lost = move();
    const told = socket.last(moveEvent);
    socket.fire('disconnect');
    expect(await lost).toMatchObject({ ok: false, error: expect.stringMatching(/Connection lost/) });
    expect(line.get()).toMatchObject({ status: 'offline', lobby: { code: 'ABCDE' } });
    // an answer that comes after all changes nothing
    told.reply({ ok: true });
    socket.fire('connect');
    expect(socket.events()).toEqual([moveEvent, 'rejoin']);
  });

  it('what was asked before there was a connection waits for it, in order', async () => {
    const socket = new FakeSocket();
    const { line, find } = make(socket, memoryStore());
    const found = find();
    await settle();
    expect(socket.sent).toEqual([]);
    socket.fire('connect');
    expect(socket.events()).toEqual(['find']);
    socket.last('find').reply(seat('QWERT', 'key-2'));
    expect(await found).toMatchObject({ ok: true, code: 'QWERT' });
    expect(line.hasSavedSession()).toBe(true);
  });

  it('a seat asked for as the connection goes can be asked for again at once', async () => {
    const socket = new FakeSocket();
    const { find } = make(socket, memoryStore());
    socket.fire('connect');
    const found = find();
    await settle();
    socket.fire('disconnect');
    expect(await found).toMatchObject({ ok: false, error: expect.stringMatching(/did not answer/) });
  });

  it('the way back to an earlier seat is asked again, and only a refusal forgets the seat', async () => {
    const store = memoryStore();
    store.set(key, JSON.stringify({ code: 'ABCDE', memberId: 'key-9' }));
    const socket = new FakeSocket();
    const { line } = make(socket, store);
    const back = line.resume();
    socket.fire('connect');
    expect(socket.events()).toEqual(['rejoin']);
    socket.fire('disconnect');
    socket.fire('connect');
    expect(socket.events()).toEqual(['rejoin', 'rejoin']);
    socket.last('rejoin').reply({ ok: true });
    expect(await back).toBe(true);

    // a server that never answers says nothing about the seat: the way back is offered again
    jest.useFakeTimers();
    try {
      const asleep = make(new FakeSocket(), store).line;
      const tried = asleep.resume();
      await jest.advanceTimersByTimeAsync(180_000);
      expect(await tried).toBe(false);
      expect(asleep.hasSavedSession()).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe.each(Object.entries(LINES))('%s, going away while the server wakes', (_game, { make }) => {
  it('a seat asked for and given up before the server was there is never asked for', async () => {
    const socket = new FakeSocket();
    const { line, find } = make(socket, memoryStore());
    const found = find();
    await settle();
    line.giveUp();
    expect(await found).toMatchObject({ ok: false });
    socket.fire('connect');
    await settle();
    expect(socket.sent).toEqual([]);
    expect(line.get().lobby).toBeNull();
    // given up as the sign-in was still being looked up: the same
    const early = find();
    line.giveUp();
    expect(await early).toMatchObject({ ok: false });
    expect(socket.sent).toEqual([]);
  });

  it('one that comes after all is given back, so no game starts with nobody in it', async () => {
    const socket = new FakeSocket();
    const store = memoryStore();
    const { line, find } = make(socket, store);
    socket.fire('connect');
    const found = find();
    await settle();
    line.giveUp();
    socket.fire('state', { code: 'QWERT', now: 0 });
    socket.last('find').reply(seat('QWERT', 'key-2'));
    await settle();
    expect(socket.events()).toEqual(['find', 'leave']);
    socket.last('leave').reply({ ok: true });
    expect(await found).toMatchObject({ ok: false });
    expect(line.get().lobby).toBeNull();
    expect(line.hasSavedSession()).toBe(false);
  });

  it('a new seat asked for meanwhile is asked for once the old one is given back, and kept', async () => {
    const socket = new FakeSocket();
    const { line, find } = make(socket, memoryStore());
    socket.fire('connect');
    const first = find();
    await settle();
    line.giveUp();
    const second = line.create('Ana');
    await settle();
    expect(socket.events()).toEqual(['find']);
    socket.last('find').reply(seat('QWERT', 'key-2'));
    await settle();
    socket.last('leave').reply({ ok: true });
    expect(await first).toMatchObject({ ok: false });
    await settle();
    expect(socket.events()).toEqual(['find', 'leave', 'create']);
    socket.fire('state', { code: 'ASDFG', now: 0 });
    socket.last('create').reply(seat('ASDFG', 'key-3'));
    expect(await second).toMatchObject({ ok: true, code: 'ASDFG' });
    expect(line.get().lobby).toMatchObject({ code: 'ASDFG' });
    expect(line.hasSavedSession()).toBe(true);
  });

  it('with nothing asked for, there is nothing to give up', async () => {
    const socket = new FakeSocket();
    const { line, find } = make(socket, memoryStore());
    socket.fire('connect');
    const found = find();
    await settle();
    socket.last('find').reply(seat('QWERT', 'key-2'));
    expect(await found).toMatchObject({ ok: true });
    line.giveUp();
    await settle();
    expect(socket.events()).toEqual(['find']);
    expect(line.hasSavedSession()).toBe(true);
  });
});
