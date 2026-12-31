import type { Ack, LobbyState } from '@gur/server/protocol';
import { ANSWER_TIMEOUT_MS, Connection } from '@/online/connection';
import type { SessionStore, SocketLike } from '@/online/connection';

/** A stand-in for the socket: records what is sent and lets the test answer as the server. */
class FakeSocket implements SocketLike {
  connected = false;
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
  }
  /** The server side: fire an event at the app. */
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

const lobbyState = (over: Partial<LobbyState> = {}): LobbyState => ({
  code: 'ABCDE',
  you: 0,
  members: [
    { name: 'Ana', bot: false, connected: true, host: true, avatarUrl: null, publicId: null, chatId: 'chat-ana' },
  ],
  settings: { aceHigh: true, rounds: 1, fillWithBots: false },
  game: null,
  kind: 'friends',
  startsAt: null,
  turnEndsAt: null,
  nextRoundAt: null,
  now: 50_000,
  ...over,
});

/** Lets the connection finish looking up the sign-in token, which it does before it sends. */
async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

function setup(saved: Record<string, string> = {}, getToken?: () => Promise<string | null>) {
  const socket = new FakeSocket();
  const store = memoryStore(saved);
  const connection = new Connection(
    () => socket,
    store,
    () => 49_000,
    getToken,
  );
  const seen: string[] = [];
  connection.subscribe(() => seen.push(connection.get().status));
  return { socket, store, connection, seen };
}

describe('the connection to the game server', () => {
  it('opens a lobby, remembers the key to it, and follows the state the server sends', async () => {
    const { socket, store, connection } = setup();
    expect(connection.get()).toMatchObject({ status: 'idle', lobby: null });
    const asked = connection.create('  Ana ', { rounds: 3 });
    expect(connection.get().status).toBe('connecting');
    socket.fire('connect');
    await settle();
    expect(connection.get().status).toBe('online');
    expect(socket.last('create').payload).toEqual({ name: '  Ana ', settings: { rounds: 3 }, theme: 'classic' });
    socket.last('create').reply({ ok: true, code: 'ABCDE', memberId: 'key-1' });
    expect(await asked).toMatchObject({ ok: true, code: 'ABCDE' });
    expect(JSON.parse(store.data.get('gur.session')!)).toEqual({ code: 'ABCDE', memberId: 'key-1' });
    expect(connection.savedName()).toBe('Ana');
    expect(connection.hasSavedSession()).toBe(true);

    socket.fire('state', lobbyState());
    expect(connection.get().lobby?.code).toBe('ABCDE');
    // the server's clock is a second ahead of this device's
    expect(connection.get().clockOffset).toBe(1_000);
  });

  it('passes a refusal on, and keeps no key for a lobby it did not get into', async () => {
    const { socket, store, connection } = setup();
    const asked = connection.join('zzzzz', 'Ben');
    socket.fire('connect');
    await settle();
    socket.last('join').reply({ ok: false, error: 'No lobby has that code. Check it and try again' });
    expect(await asked).toEqual({ ok: false, error: 'No lobby has that code. Check it and try again' });
    expect(store.data.has('gur.session')).toBe(false);
    expect(connection.hasSavedSession()).toBe(false);
  });

  it('sends the sign-in token of a player with an account, and none for a guest', async () => {
    const signedIn = setup({}, () => Promise.resolve('token-1'));
    const created = signedIn.connection.create('Ana');
    signedIn.socket.fire('connect');
    await settle();
    expect(signedIn.socket.last('create').payload).toEqual({
      name: 'Ana',
      settings: undefined,
      token: 'token-1',
      theme: 'classic',
    });
    signedIn.socket.last('create').reply({ ok: false, error: 'Not now' });
    await created;
    void signedIn.connection.join('ABCDE', 'Ana');
    await settle();
    expect(signedIn.socket.last('join').payload).toEqual({
      code: 'ABCDE',
      name: 'Ana',
      token: 'token-1',
      theme: 'classic',
    });

    // a sign-in that cannot be read is no reason not to play: the player goes in as a guest
    const broken = setup({}, () => Promise.reject(new Error('storage is blocked')));
    void broken.connection.join('ABCDE', 'Ben');
    broken.socket.fire('connect');
    await settle();
    expect(broken.socket.last('join').payload).toEqual({ code: 'ABCDE', name: 'Ben', theme: 'classic' });
    // Answered, so no request is left waiting after the test (Jest could not end for three minutes).
    for (const sent of [...signedIn.socket.sent, ...broken.socket.sent]) sent.reply({ ok: false, error: 'Not now' });
  });

  it('sends lobby and game requests as they are', async () => {
    const { socket, connection } = setup();
    socket.fire('connect');
    const requests = [
      connection.settings({ aceHigh: false }),
      connection.start(),
      connection.next(),
      connection.act({ type: 'draw', source: 'middle' }),
    ];
    expect(socket.sent.map((s) => [s.event, s.payload])).toEqual([
      ['settings', { aceHigh: false }],
      ['start', undefined],
      ['next', undefined],
      ['action', { type: 'draw', source: 'middle' }],
    ]);
    socket.sent.forEach((s) => s.reply({ ok: true }));
    expect(await Promise.all(requests)).toEqual([{ ok: true }, { ok: true }, { ok: true }, { ok: true }]);
  });

  it('finds a public table: sends the name, the 12-13-1 choice and the rounds (and a token), and keeps the seat', async () => {
    const { socket, connection } = setup({}, () => Promise.resolve('token-1'));
    const found = connection.find('Ana', false);
    socket.fire('connect');
    await settle();
    expect(socket.last('find').payload).toEqual({
      name: 'Ana',
      aceHigh: false,
      rounds: 1,
      token: 'token-1',
      theme: 'classic',
    });
    socket.last('find').reply({ ok: true, code: 'QWERT', memberId: 'key-9' });
    expect(await found).toMatchObject({ ok: true, code: 'QWERT' });
    expect(connection.hasSavedSession()).toBe(true);
    expect(connection.savedName()).toBe('Ana');
    // three rounds, as chosen
    const again = connection.find('Ana', true, 3);
    await settle();
    expect(socket.last('find').payload).toMatchObject({ aceHigh: true, rounds: 3 });
    socket.last('find').reply({ ok: true, code: 'ASDFG', memberId: 'key-10' });
    expect(await again).toMatchObject({ ok: true, code: 'ASDFG' });
  });

  it('asks for a rematch once a friends match is over', async () => {
    const { socket, connection } = setup();
    const asked = connection.rematch();
    socket.fire('connect');
    await settle();
    socket.last('rematch').reply({ ok: true });
    expect(await asked).toEqual({ ok: true });
  });

  it('keeps the chat at the table: history on (re)joining, new lines as they come, and none after leaving', async () => {
    const { socket, connection } = setup({}, () => Promise.resolve('token-1'));
    const joined = connection.join('ABCDE', 'Ana');
    socket.fire('connect');
    await settle();
    socket.last('join').reply({ ok: true, code: 'ABCDE', memberId: 'key-1' });
    await joined;
    const line = (id: number, text: string) => ({ id, from: 'chat-ben', seat: 1, name: 'Ben', text, at: id });
    // what was said before you came in is history: it does not pop up over the seats
    socket.fire('chat', { lines: [line(1, 'hi'), line(2, 'hello')], reset: true });
    expect(connection.get().chat.map((l) => [l.text, l.fresh])).toEqual([
      ['hi', false],
      ['hello', false],
    ]);
    socket.fire('chat', { lines: [line(3, '🔥')] });
    socket.fire('chat', { lines: [line(3, '🔥')] });
    expect(connection.get().chat.map((l) => [l.text, l.fresh])).toEqual([
      ['hi', false],
      ['hello', false],
      ['🔥', true],
    ]);
    // a long chat keeps the newest 50
    socket.fire('chat', { lines: Array.from({ length: 60 }, (_, i) => line(10 + i, `line ${i}`)) });
    expect(connection.get().chat).toHaveLength(50);
    expect(connection.get().chat.at(-1)?.text).toBe('line 59');

    void connection.say('Good luck');
    expect(socket.last('say').payload).toEqual({ text: 'Good luck' });
    void connection.report('chat-ben', 'spam', 'links', true);
    await settle();
    expect(socket.last('report').payload).toEqual({
      chatId: 'chat-ben',
      why: 'spam',
      note: 'links',
      alsoBlock: true,
      token: 'token-1',
    });
    socket.last('say').reply({ ok: true });
    socket.last('report').reply({ ok: true });

    const left = connection.leave();
    socket.last('leave').reply({ ok: true });
    await left;
    expect(connection.get().chat).toEqual([]);
  });

  it('takes the seat again by itself after a dropped connection', async () => {
    const { socket, connection, seen } = setup();
    const asked = connection.join('ABCDE', 'Ben');
    socket.fire('connect');
    await settle();
    socket.last('join').reply({ ok: true, code: 'ABCDE', memberId: 'key-2' });
    await asked;
    socket.fire('state', lobbyState());

    socket.fire('disconnect');
    expect(connection.get().status).toBe('offline');
    socket.fire('connect');
    expect(socket.last('rejoin').payload).toEqual({ code: 'ABCDE', memberId: 'key-2', theme: 'classic' });
    socket.last('rejoin').reply({ ok: true });
    expect(connection.get()).toMatchObject({ status: 'online', lobby: { code: 'ABCDE' } });
    expect(seen).toContain('offline');
  });

  it('says so when the lobby is gone by the time the connection is back', async () => {
    const { socket, store, connection } = setup();
    const asked = connection.join('ABCDE', 'Ben');
    socket.fire('connect');
    await settle();
    socket.last('join').reply({ ok: true, code: 'ABCDE', memberId: 'key-2' });
    await asked;
    socket.fire('state', lobbyState());
    socket.fire('disconnect');
    socket.fire('connect');
    socket.last('rejoin').reply({ ok: false, error: 'You are no longer in that lobby' });
    expect(connection.get()).toMatchObject({ lobby: null, notice: 'You are no longer in that lobby' });
    expect(store.data.has('gur.session')).toBe(false);
  });

  it('goes back into the lobby from an earlier visit, if it is still there', async () => {
    const saved = { 'gur.session': JSON.stringify({ code: 'ABCDE', memberId: 'key-9' }), 'gur.name': 'Ana' };
    const here = setup(saved);
    expect(here.connection.savedName()).toBe('Ana');
    const back = here.connection.resume();
    here.socket.fire('connect');
    expect(here.socket.sent.filter((s) => s.event === 'rejoin')).toHaveLength(1);
    here.socket.last('rejoin').reply({ ok: true });
    expect(await back).toBe(true);

    const gone = setup(saved);
    const tried = gone.connection.resume();
    gone.socket.fire('connect');
    gone.socket.last('rejoin').reply({ ok: false, error: 'No lobby has that code' });
    expect(await tried).toBe(false);
    expect(gone.connection.hasSavedSession()).toBe(false);

    // nothing saved, or something unreadable: nothing to go back to, and nothing is sent
    const unusable: Record<string, string>[] = [{}, { 'gur.session': 'not json' }, { 'gur.session': '{"code":5}' }];
    for (const bad of unusable) {
      const none = setup(bad);
      expect(await none.connection.resume()).toBe(false);
      expect(none.socket.sent).toHaveLength(0);
    }
  });

  it('asks whether a saved seat is still held without sitting down, and forgets one that has gone', async () => {
    const saved = { 'gur.session': JSON.stringify({ code: 'ABCDE', memberId: 'key-9' }) };
    const { socket, connection } = setup(saved);
    const held = connection.peekSaved();
    socket.fire('connect');
    await settle();
    expect(socket.last('peek').payload).toEqual({ code: 'ABCDE', memberId: 'key-9' });
    expect(socket.sent.some((s) => s.event === 'rejoin')).toBe(false);
    socket.last('peek').reply({ ok: true, held: true, over: false, waitsMs: 14_000 });
    // with how much longer it waits as if you never went, for the countdown on the button
    expect(await held).toEqual({ state: 'held', waitsMs: 14_000 });
    expect(connection.hasSavedSession()).toBe(true);
    // not counting down (after the 30 seconds), or a server from before the countdown: no seconds
    const after = connection.peekSaved();
    socket.last('peek').reply({ ok: true, held: true, over: false, waitsMs: null });
    expect(await after).toEqual({ state: 'held', waitsMs: null });
    const older = connection.peekSaved();
    socket.last('peek').reply({ ok: true, held: true, over: false });
    expect(await older).toEqual({ state: 'held', waitsMs: null });

    // no answer worth trusting (an older server, a refusal): offered anyway, kept
    const unsure = connection.peekSaved();
    socket.last('peek').reply({ ok: false, error: 'Something went wrong on the server' });
    expect(await unsure).toEqual({ state: 'unknown', waitsMs: null });
    expect(connection.hasSavedSession()).toBe(true);

    // its game is over: nothing to go back to, forgotten
    const over = connection.peekSaved();
    socket.last('peek').reply({ ok: true, held: true, over: true, waitsMs: null });
    expect(await over).toEqual({ state: 'gone', waitsMs: null });
    expect(connection.hasSavedSession()).toBe(false);
    expect(await connection.peekSaved()).toEqual({ state: 'gone', waitsMs: null });
  });

  it('asked to go back twice before the server answers (the app opening, the table screen), it asks once', async () => {
    const saved = { 'gur.session': JSON.stringify({ code: 'ABCDE', memberId: 'key-9' }) };
    const { socket, connection } = setup(saved);
    const first = connection.resume();
    const second = connection.resume();
    socket.fire('connect');
    expect(socket.sent.filter((s) => s.event === 'rejoin')).toHaveLength(1);
    socket.last('rejoin').reply({ ok: true });
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    // once answered, asking again asks the server again
    const later = connection.resume();
    expect(socket.sent.filter((s) => s.event === 'rejoin')).toHaveLength(2);
    socket.last('rejoin').reply({ ok: true });
    expect(await later).toBe(true);
  });

  it('an old seat that is gone does not take away a lobby joined meanwhile', async () => {
    const saved = { 'gur.session': JSON.stringify({ code: 'OLDER', memberId: 'key-9' }) };
    const { socket, store, connection } = setup(saved);
    const tried = connection.resume();
    const created = connection.create('Ana');
    socket.fire('connect');
    await settle();
    socket.last('create').reply({ ok: true, code: 'NEWER', memberId: 'key-1' });
    await created;
    socket.fire('state', lobbyState({ code: 'NEWER' }));
    socket.last('rejoin').reply({ ok: false, error: 'You are no longer in that lobby' });
    expect(await tried).toBe(false);
    expect(JSON.parse(store.data.get('gur.session')!)).toEqual({ code: 'NEWER', memberId: 'key-1' });
    expect(connection.get().lobby?.code).toBe('NEWER');
  });

  it('leaving tells the server, forgets the lobby and hangs up', async () => {
    const { socket, store, connection } = setup();
    const asked = connection.create('Ana');
    socket.fire('connect');
    await settle();
    socket.last('create').reply({ ok: true, code: 'ABCDE', memberId: 'key-1' });
    await asked;
    socket.fire('state', lobbyState());
    const left = connection.leave();
    socket.last('leave').reply({ ok: true });
    await left;
    expect(connection.get()).toMatchObject({ status: 'idle', lobby: null });
    expect(store.data.has('gur.session')).toBe(false);
    expect(socket.connected).toBe(false);
  });

  /** Seated at a table, with a game on. */
  async function atTheTable() {
    const made = setup();
    const asked = made.connection.join('ABCDE', 'Ben');
    made.socket.fire('connect');
    await settle();
    made.socket.last('join').reply({ ok: true, code: 'ABCDE', memberId: 'key-2' });
    await asked;
    made.socket.fire('state', lobbyState());
    return made;
  }
  const events = (socket: FakeSocket) => socket.sent.map((s) => s.event);

  it('Leave in the middle of a game: the server keeps the seat, the key is kept, and the line stays to ask about it', async () => {
    const { socket, store, connection } = await atTheTable();
    const left = connection.stepAway();
    // asked in the same breath by the screen that comes up, it is sent after it, on the same line
    const peeked = connection.peekSaved();
    expect(events(socket).slice(-2)).toEqual(['stepAway', 'peek']);
    socket.last('stepAway').reply({ ok: true, held: true });
    await left;
    expect(connection.get().lobby).toBeNull();
    expect(connection.get().chat).toEqual([]);
    expect(connection.hasSavedSession()).toBe(true);
    socket.last('peek').reply({ ok: true, held: true, over: false, waitsMs: 30_000 });
    expect(await peeked).toEqual({ state: 'held', waitsMs: 30_000 });
    expect(socket.connected).toBe(true);
    expect(events(socket)).not.toContain('leave');

    // the line lost and back: the player is not sat down again by itself, only when they ask
    socket.fire('disconnect');
    socket.fire('connect');
    expect(events(socket)).not.toContain('rejoin');
    const back = connection.resume();
    await settle();
    expect(socket.last('rejoin').payload).toMatchObject({ code: 'ABCDE', memberId: 'key-2' });
    socket.last('rejoin').reply({ ok: true });
    expect(await back).toBe(true);
    expect(store.data.has('gur.session')).toBe(true);
  });

  it('Leave with nothing to wait for (the game was over), or with an older server, is leaving for good', async () => {
    const over = await atTheTable();
    const left = over.connection.stepAway();
    over.socket.last('stepAway').reply({ ok: true, held: false });
    await settle();
    over.socket.last('leave').reply({ ok: true });
    await left;
    expect(over.connection.get()).toMatchObject({ lobby: null, status: 'idle' });
    expect(over.connection.hasSavedSession()).toBe(false);

    jest.useFakeTimers();
    try {
      // a server from before this never answers it: after a few seconds the seat is left as before
      const older = await atTheTable();
      const leaving = older.connection.stepAway();
      jest.advanceTimersByTime(5_000);
      await settle();
      expect(events(older.socket).slice(-2)).toEqual(['stepAway', 'leave']);
      older.socket.last('leave').reply({ ok: true });
      await leaving;
      expect(older.connection.hasSavedSession()).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('Leave with the connection lost, before it or meanwhile: the seat waits all the same, and is offered later', async () => {
    const lost = await atTheTable();
    lost.socket.fire('disconnect');
    await lost.connection.stepAway();
    expect(events(lost.socket)).not.toContain('stepAway');
    expect(lost.connection.get().lobby).toBeNull();
    expect(lost.connection.hasSavedSession()).toBe(true);
    lost.socket.fire('connect');
    expect(events(lost.socket)).not.toContain('rejoin');

    const meanwhile = await atTheTable();
    const left = meanwhile.connection.stepAway();
    meanwhile.socket.fire('disconnect');
    await left;
    expect(meanwhile.connection.get().lobby).toBeNull();
    expect(meanwhile.connection.hasSavedSession()).toBe(true);
  });

  it('a new table is asked for instead of the seat that still waits, so nobody waits for you there', async () => {
    const { socket, connection } = await atTheTable();
    const left = connection.stepAway();
    socket.last('stepAway').reply({ ok: true, held: true });
    await left;
    const found = connection.find('Ben', false, 1);
    await settle();
    expect(socket.last('find').payload).toEqual({
      name: 'Ben',
      aceHigh: false,
      rounds: 1,
      theme: 'classic',
      insteadOf: { code: 'ABCDE', memberId: 'key-2' },
    });
    // refused, the old seat is still theirs; found, the key is the new one's
    socket.last('find').reply({ ok: false, error: 'The server is full right now. Please try again later' });
    await found;
    expect(JSON.parse(connection['store'].get('gur.session')!)).toEqual({ code: 'ABCDE', memberId: 'key-2' });
    const again = connection.find('Ben', false, 1);
    await settle();
    socket.last('find').reply({ ok: true, code: 'NEWCD', memberId: 'key-3' });
    await again;
    expect(JSON.parse(connection['store'].get('gur.session')!)).toEqual({ code: 'NEWCD', memberId: 'key-3' });
  });

  it('left for good, the way back is not offered for a moment: the key goes before the server has answered', async () => {
    const { socket, connection } = await atTheTable();
    const left = connection.leave();
    expect(connection.hasSavedSession()).toBe(false);
    expect(await connection.peekSaved()).toEqual({ state: 'gone', waitsMs: null });
    expect(events(socket)).not.toContain('peek');
    socket.last('leave').reply({ ok: true });
    await left;
  });

  it('a new table asked for while the last one is still being left is found: the line is not hung up on it', async () => {
    const { socket, store, connection } = setup();
    const asked = connection.create('Ana');
    socket.fire('connect');
    await settle();
    socket.last('create').reply({ ok: true, code: 'ABCDE', memberId: 'key-1' });
    await asked;
    socket.fire('state', lobbyState());
    // on a slow line: Leave, and straight on to Find players, before the server has answered the first
    const left = connection.leave();
    const found = connection.find('Ana', true);
    await settle();
    socket.last('leave').reply({ ok: true });
    await left;
    expect(socket.connected).toBe(true);
    socket.last('find').reply({ ok: true, code: 'FGHJK', memberId: 'key-2' });
    expect(await found).toMatchObject({ ok: true, code: 'FGHJK' });
    expect(JSON.parse(store.data.get('gur.session')!)).toEqual({ code: 'FGHJK', memberId: 'key-2' });
  });

  it('waits for a server slow to wake (two minutes), and answers for one that never does after three', async () => {
    jest.useFakeTimers();
    try {
      const { connection } = setup();
      let settled = false;
      const asked = connection.start();
      void asked.then(() => (settled = true));
      await jest.advanceTimersByTimeAsync(120_000);
      expect(settled).toBe(false);
      await jest.advanceTimersByTimeAsync(ANSWER_TIMEOUT_MS - 120_000);
      expect(await asked).toEqual({ ok: false, error: expect.stringMatching(/did not answer/) });
      expect(ANSWER_TIMEOUT_MS).toBe(180_000);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('being reachable for friends', () => {
  const token = () => Promise.resolve('token-1');

  it('signed in, the line opens and the server is told who you are, again after every reconnect', async () => {
    const { socket, connection } = setup({}, token);
    connection.setPresent(true);
    expect(connection.get().status).toBe('connecting');
    socket.fire('connect');
    await settle();
    expect(socket.last('hello').payload).toEqual({ token: 'token-1' });
    // setting it again changes nothing
    connection.setPresent(true);
    await settle();
    expect(socket.sent.filter((s) => s.event === 'hello')).toHaveLength(1);

    socket.fire('disconnect');
    socket.fire('connect');
    await settle();
    expect(socket.sent.filter((s) => s.event === 'hello')).toHaveLength(2);
  });

  it('signing out tells the server and hangs up, unless you are in a lobby', async () => {
    const { socket, connection } = setup({}, token);
    connection.setPresent(true);
    socket.fire('connect');
    await settle();
    connection.setPresent(false);
    expect(socket.last('hello').payload).toEqual({ token: null });
    expect(socket.connected).toBe(false);
    expect(connection.get().status).toBe('idle');

    // in a lobby the line stays: the game goes on
    const other = setup({}, token);
    other.connection.setPresent(true);
    other.socket.fire('connect');
    await settle();
    const asked = other.connection.create('Ana');
    await settle();
    other.socket.last('create').reply({ ok: true, code: 'ABCDE', memberId: 'key-1' });
    await asked;
    other.connection.setPresent(false);
    expect(other.socket.connected).toBe(true);
  });

  it('leaving a lobby while signed in keeps the line, so invites still arrive', async () => {
    const { socket, connection } = setup({}, token);
    connection.setPresent(true);
    socket.fire('connect');
    await settle();
    const asked = connection.create('Ana');
    await settle();
    socket.last('create').reply({ ok: true, code: 'ABCDE', memberId: 'key-1' });
    await asked;
    const left = connection.leave();
    socket.last('leave').reply({ ok: true });
    await left;
    expect(connection.get().lobby).toBeNull();
    expect(socket.connected).toBe(true);
  });

  it("passes invitations on, Gur's and Pishpirik's, and sends invites with your token", async () => {
    const { socket, connection } = setup({}, token);
    const got: unknown[] = [];
    const stop = connection.onInvite((invite) => got.push(invite));
    connection.setPresent(true);
    socket.fire('connect');
    const invite = { code: 'ABCDE', from: { name: 'Ben', avatarUrl: null }, seconds: 10 };
    socket.fire('invited', invite);
    socket.fire('pishpirikInvited', { ...invite, code: 'PQRST' });
    expect(got).toEqual([
      { ...invite, game: 'gur' },
      { ...invite, code: 'PQRST', game: 'pishpirik' },
    ]);
    stop();
    socket.fire('invited', invite);
    expect(got).toHaveLength(2);

    const sent = connection.invite('user-ben');
    await settle();
    expect(socket.last('invite').payload).toEqual({ userId: 'user-ben', token: 'token-1' });
    socket.last('invite').reply({ ok: true, seconds: 10 });
    expect(await sent).toEqual({ ok: true, seconds: 10 });
  });

  it('says nothing to the server when there is no token to give', async () => {
    const { socket, connection } = setup({}, () => Promise.resolve(null));
    connection.setPresent(true);
    socket.fire('connect');
    await settle();
    expect(socket.sent.filter((s) => s.event === 'hello')).toHaveLength(0);
    connection.setPresent(false);
  });

  it('tells it again in a while when that did not work: the sign-in could not be read or checked just then', async () => {
    jest.useFakeTimers();
    try {
      let signedIn: string | null = null;
      const { socket, connection } = setup({}, () => Promise.resolve(signedIn));
      const hellos = () => socket.sent.filter((s) => s.event === 'hello');
      connection.setPresent(true);
      socket.fire('connect');
      await jest.advanceTimersByTimeAsync(1_000);
      expect(hellos()).toHaveLength(0);
      signedIn = 'token-1';
      await jest.advanceTimersByTimeAsync(30_000);
      expect(hellos()).toHaveLength(1);
      // the server could not reach the accounts: friends could not invite you for as long as the app stayed open
      hellos()[0]!.reply({ ok: false, error: 'Something went wrong on the server' });
      await jest.advanceTimersByTimeAsync(30_000);
      expect(hellos()).toHaveLength(2);
      hellos()[1]!.reply({ ok: true });
      await jest.advanceTimersByTimeAsync(120_000);
      expect(hellos()).toHaveLength(2);
      connection.setPresent(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
