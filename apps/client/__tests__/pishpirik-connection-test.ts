import type { Ack } from '@gur/server/protocol';
import type { PishpirikLobbyState } from '@gur/server/pishpirik';
import { PishpirikConnection } from '@/online/connection';
import type { SessionStore, SocketLike } from '@/online/connection';
import { setLanguage } from '@/i18n';

/** A stand-in for the socket: records what is sent and lets the test answer as the server. */
class FakeSocket implements SocketLike {
  connected = false;
  disconnected = false;
  sent: { event: string; payload: unknown; reply: (answer: Ack<Record<string, unknown>>) => void }[] = [];
  private handlers = new Map<string, (...args: unknown[]) => void>();

  on(event: string, listener: (...args: unknown[]) => void) {
    this.handlers.set(event, listener);
  }
  emit(event: string, ...args: unknown[]) {
    const reply = args.pop() as (answer: Ack<Record<string, unknown>>) => void;
    this.sent.push({ event, payload: args[0], reply });
  }
  disconnect() {
    this.connected = false;
    this.disconnected = true;
  }
  fire(event: string, ...args: unknown[]) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect') this.connected = false;
    this.handlers.get(event)?.(...args);
  }
  last(event: string) {
    return this.sent.filter((s) => s.event === event).at(-1)!;
  }
}

function memoryStore(initial: Record<string, string> = {}): SessionStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => void (value === null ? data.delete(key) : data.set(key, value)),
  };
}

const lobbyState = (over: Partial<PishpirikLobbyState> = {}): PishpirikLobbyState => ({
  code: 'PQRST',
  kind: 'friends',
  length: 'full',
  you: 0,
  members: [
    { name: 'Ana', bot: false, connected: true, host: true, avatarUrl: null, publicId: null, chatId: 'chat-ana' },
  ],
  settings: { mode: '1v1', target: 121, lastCardPishpirik: true, rrezimi: true, fillWithBots: false },
  teams: [0],
  game: null,
  turnEndsAt: null,
  nextRoundAt: null,
  startsAt: null,
  now: 50_000,
  ...over,
});

async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

function make(store = memoryStore(), token: string | null = null) {
  const sockets: FakeSocket[] = [];
  const connection = new PishpirikConnection(
    () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    store,
    () => 40_000,
    async () => token,
  );
  return { connection, sockets, store };
}

beforeEach(() => setLanguage('en'));

describe("the app's line to Pishpirik", () => {
  it('creates a lobby (with the sign-in token), remembers it, and follows what the server sends', async () => {
    const { connection, sockets, store } = make(memoryStore(), 'tok');
    expect(connection.get().status).toBe('idle');
    const answer = connection.create(' Ana ', { mode: 'teams' });
    await settle();
    const socket = sockets[0]!;
    expect(connection.get().status).toBe('connecting');
    socket.fire('connect');
    expect(connection.get().status).toBe('online');
    expect(socket.last('create').payload).toEqual({
      name: ' Ana ',
      settings: { mode: 'teams' },
      token: 'tok',
      theme: 'classic',
    });
    socket.last('create').reply({ ok: true, code: 'PQRST', memberId: 'key-1' });
    expect(await answer).toMatchObject({ ok: true, code: 'PQRST' });
    expect(JSON.parse(store.data.get('gur.pishpirik.session')!)).toEqual({ code: 'PQRST', memberId: 'key-1' });
    expect(connection.savedName()).toBe('Ana');
    expect(connection.hasSavedSession()).toBe(true);

    const seen: number[] = [];
    const stop = connection.subscribe(() => seen.push(1));
    socket.fire('state', lobbyState());
    expect(connection.get().lobby!.code).toBe('PQRST');
    expect(connection.get().clockOffset).toBe(10_000);
    stop();
    socket.fire('state', lobbyState({ you: 0 }));
    expect(seen).toHaveLength(1);
  });

  it('looks for a public table and keeps the seat it gets', async () => {
    const { connection, sockets, store } = make();
    const found = connection.find('Ana', 'full');
    await settle();
    const socket = sockets[0]!;
    socket.fire('connect');
    expect(socket.last('find').payload).toEqual({ name: 'Ana', length: 'full', theme: 'classic' });
    socket.last('find').reply({ ok: true, code: 'PUBLC', memberId: 'key-9' });
    expect(await found).toMatchObject({ ok: true, code: 'PUBLC' });
    expect(JSON.parse(store.data.get('gur.pishpirik.session')!)).toEqual({ code: 'PUBLC', memberId: 'key-9' });
  });

  it('joins by code, sends moves and options, and passes refusals on as the server said them', async () => {
    const { connection, sockets } = make();
    const joined = connection.join('pqrst', 'Ben');
    await settle();
    const socket = sockets[0]!;
    socket.fire('connect');
    expect(socket.last('join').payload).toEqual({ code: 'pqrst', name: 'Ben', theme: 'classic' });
    socket.last('join').reply({ ok: true, code: 'PQRST', memberId: 'key-2' });
    await joined;

    const asks: [Promise<Ack>, string, unknown][] = [
      [connection.settings({ target: 151 }), 'settings', { target: 151 }],
      [connection.start(), 'start', undefined],
      [connection.play(7), 'play', { card: 7 }],
      [connection.showHidden(), 'showHidden', undefined],
      [connection.next(), 'next', undefined],
      [connection.say('hi'), 'say', { text: 'hi' }],
    ];
    for (const [, event, payload] of asks) {
      expect(socket.last(event).payload).toEqual(payload);
      socket.last(event).reply({ ok: false, error: 'It is not your turn' });
    }
    setLanguage('sq');
    for (const [answer] of asks) expect(await answer).toEqual({ ok: false, error: 'It is not your turn' });
    setLanguage('en');
    const reported = connection.report('chat-x', 'insults', 'rude', true);
    await settle();
    expect(socket.last('report').payload).toEqual({ chatId: 'chat-x', why: 'insults', note: 'rude', alsoBlock: true });
    socket.last('report').reply({ ok: true });
    expect(await reported).toEqual({ ok: true });
  });

  it('as in Gur, asks whether a saved seat is still held without sitting down, and forgets one that went', async () => {
    const store = memoryStore({ 'gur.pishpirik.session': JSON.stringify({ code: 'PQRST', memberId: 'key-3' }) });
    const { connection, sockets } = make(store);
    const held = connection.peekSaved();
    const socket = sockets[0]!;
    socket.fire('connect');
    await settle();
    expect(socket.last('peek').payload).toEqual({ code: 'PQRST', memberId: 'key-3' });
    socket.last('peek').reply({ ok: true, held: true, over: false, waitsMs: 9_000 });
    expect(await held).toEqual({ state: 'held', waitsMs: 9_000 });
    const gone = connection.peekSaved();
    socket.last('peek').reply({ ok: true, held: false, over: false, waitsMs: null });
    expect(await gone).toEqual({ state: 'gone', waitsMs: null });
    expect(connection.hasSavedSession()).toBe(false);
  });

  it('invites a friend to your table with your sign-in token, as in Gur', async () => {
    const { connection, sockets } = make(memoryStore(), 'token-ana');
    const sent = connection.invite('user-ben');
    const socket = sockets[0]!;
    socket.fire('connect');
    await settle();
    expect(socket.last('invite').payload).toEqual({ userId: 'user-ben', token: 'token-ana' });
    socket.last('invite').reply({ ok: true, seconds: 10 });
    expect(await sent).toEqual({ ok: true, seconds: 10 });
  });

  it('keeps the chat in order, without doubles, fresh only when said while you were there', async () => {
    const { connection, sockets } = make();
    void connection.start();
    const socket = sockets[0]!;
    socket.fire('connect');
    const line = (id: number) => ({ id, from: 'c', seat: 0, name: 'Ana', text: `l${id}`, at: id });
    socket.fire('chat', { lines: [line(2), line(1)], reset: true });
    expect(connection.get().chat.map((l) => [l.id, l.fresh])).toEqual([
      [1, false],
      [2, false],
    ]);
    socket.fire('chat', { lines: [line(3), line(2)] });
    expect(connection.get().chat.map((l) => [l.id, l.fresh])).toEqual([
      [1, false],
      [2, true],
      [3, true],
    ]);
    socket.fire('chat', {});
    expect(connection.get().chat).toHaveLength(3);
    // Answered, so its wait for an answer ends with the test (left waiting, Jest could not end for three minutes).
    socket.last('start').reply({ ok: true });
  });

  it('after a dropped connection takes the seat again; if the seat is gone, says so', async () => {
    const { connection, sockets } = make();
    const created = connection.create('Ana');
    await settle();
    const socket = sockets[0]!;
    socket.fire('connect');
    socket.last('create').reply({ ok: true, code: 'PQRST', memberId: 'key-1' });
    await created;
    socket.fire('state', lobbyState());
    socket.fire('disconnect');
    expect(connection.get().status).toBe('offline');
    socket.fire('connect');
    expect(socket.last('rejoin').payload).toEqual({ code: 'PQRST', memberId: 'key-1', theme: 'classic' });
    socket.last('rejoin').reply({ ok: true });
    expect(connection.get().lobby).not.toBeNull();
    socket.fire('disconnect');
    socket.fire('connect');
    socket.last('rejoin').reply({ ok: false, error: 'You are no longer in that lobby' });
    expect(connection.get()).toMatchObject({ lobby: null, notice: 'You are no longer in that lobby' });
    expect(connection.hasSavedSession()).toBe(false);
  });

  it('goes back to the lobby from an earlier visit, and forgets one that is gone', async () => {
    const saved = { 'gur.pishpirik.session': JSON.stringify({ code: 'PQRST', memberId: 'key-1' }) };
    const { connection, sockets } = make(memoryStore(saved));
    const back = connection.resume();
    sockets[0]!.fire('connect');
    sockets[0]!.last('rejoin').reply({ ok: true });
    expect(await back).toBe(true);

    const gone = make(memoryStore(saved));
    const again = gone.connection.resume();
    gone.sockets[0]!.fire('connect');
    gone.sockets[0]!.last('rejoin').reply({ ok: false, error: 'You are no longer in that lobby' });
    expect(await again).toBe(false);
    expect(gone.connection.hasSavedSession()).toBe(false);

    expect(await make(memoryStore()).connection.resume()).toBe(false);
    expect(make(memoryStore({ 'gur.pishpirik.session': '{bad' })).connection.hasSavedSession()).toBe(false);
    // asked twice before the server answers (the app opening, the table screen): one question
    const twice = make(memoryStore(saved));
    const [one, two] = [twice.connection.resume(), twice.connection.resume()];
    twice.sockets[0]!.fire('connect');
    expect(twice.sockets[0]!.sent.filter((s) => s.event === 'rejoin')).toHaveLength(1);
    twice.sockets[0]!.last('rejoin').reply({ ok: true });
    expect([await one, await two]).toEqual([true, true]);
    expect(make(memoryStore({ 'gur.pishpirik.session': '{"code":1}' })).connection.hasSavedSession()).toBe(false);
  });

  it('leaving tells the server, forgets the lobby and hangs up; Gur keeps its own session', async () => {
    const store = memoryStore({ 'gur.session': 'gur-stays' });
    const { connection, sockets } = make(store);
    const created = connection.create('Ana');
    await settle();
    const socket = sockets[0]!;
    socket.fire('connect');
    socket.last('create').reply({ ok: true, code: 'PQRST', memberId: 'key-1' });
    await created;
    const left = connection.leave();
    socket.last('leave').reply({ ok: true });
    await left;
    expect(socket.disconnected).toBe(true);
    expect(connection.get()).toMatchObject({ status: 'idle', lobby: null });
    expect(store.data.get('gur.session')).toBe('gur-stays');
    // leaving when the line is down only forgets
    await connection.leave();
  });

  it('a request nobody answers gives up after a long wait', async () => {
    jest.useFakeTimers();
    const { connection } = make();
    const answer = connection.start();
    jest.advanceTimersByTime(180_000);
    expect(await answer).toEqual({ ok: false, error: expect.any(String) });
    jest.useRealTimers();
  });
});
