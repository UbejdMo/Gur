/**
 * The app's line to the game server, for either game: everything Gur's `Connection` and Pishpirik's
 * have in common (./connection.ts). One line for the whole app, kept outside the screens so that
 * moving between them (lobby, table) never drops it.
 *
 * It remembers which lobby you are in and your key to it, so a lost connection, or a page reloaded by
 * accident, puts you back in your seat.
 *
 * A phone loses its connection all the time (a lift, a pocket), and the free server sleeps, so what
 * becomes of a request while there is none is decided here, not left to Socket.IO, which would send
 * whatever piled up before the seat is taken again (and have it refused), and would never answer what
 * was on its way when the connection went:
 *
 * - asked for before there is a connection (the server is waking), a request waits for it;
 * - at a table, with the connection lost, it is refused at once: by the time the seat is taken again
 *   it may be somebody else's turn, and a move nobody sees being made is worse than none;
 * - already on its way when the connection goes, it is refused then, and not minutes later.
 */
import type { Ack, ChatLine, LeftChoice, RewardNews } from '@gur/server/protocol';
import { shop } from '@/account';
import { strings } from '@/i18n';
import { NAME_KEY, cleanName } from './guestName';
import { reached, troubled } from './reach';
import { tellReward } from './rewardNews';

/** 'idle': not in use. 'connecting': first contact. 'online': connected. 'offline': lost, trying again. */
export type OnlineStatus = 'idle' | 'connecting' | 'online' | 'offline';

/** A chat line as the app keeps it: `fresh` lines were said while you were there (they pop up over the seat). */
export type TableLine = ChatLine & { fresh: boolean };

export type LineSnapshot<State> = {
  status: OnlineStatus;
  /** The lobby you are in, as the server last described it; null when you are in none. */
  lobby: State | null;
  /** Server clock minus this device's clock, in milliseconds: countdowns use it. */
  clockOffset: number;
  /** Why you are no longer in your lobby, when the server said so. */
  notice: string | null;
  /** The chat at your table, oldest first. */
  chat: readonly TableLine[];
};

/** The part of a Socket.IO socket this file uses: tests put a stand-in here. */
export interface SocketLike {
  connected: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each event has its own arguments
  on: (event: string, listener: (...args: any[]) => void) => unknown;
  emit: (event: string, ...args: unknown[]) => unknown;
  disconnect: () => unknown;
}

/**
 * Where the session is kept between visits: the device's storage (the browser's; on phones the one
 * `phoneStorage.native.ts` installs), or memory when there is none.
 */
export interface SessionStore {
  get: (key: string) => string | null;
  set: (key: string, value: string | null) => void;
}

const memory = new Map<string, string>();
export const defaultStore: SessionStore = {
  get: (key) => {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch {
      // Private browsing can refuse storage: fall back to memory.
    }
    return memory.get(key) ?? null;
  },
  set: (key, value) => {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
    try {
      if (typeof localStorage === 'undefined') return;
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Kept in memory only.
    }
  },
};

/**
 * What the server says about the seat saved from an earlier visit (`peekSaved`): 'held' (offer the
 * way back; `waitsMs`: how much longer it waits as if you never went, for the button's countdown,
 * or null when that is not counting down), 'gone' (the seat went, or its game is over: forgotten
 * here), or 'unknown' (no answer: offer the way back anyway).
 */
export type SeatPeek = { state: 'held' | 'gone' | 'unknown'; waitsMs: number | null };
const GONE: SeatPeek = { state: 'gone', waitsMs: null };
const UNKNOWN: SeatPeek = { state: 'unknown', waitsMs: null };
/** The server's answer to `peek` (an older server sends no `waitsMs`: no countdown then). */
type SeatAnswer = { held: boolean; over: boolean; waitsMs?: number | null };
const heldSeat = (answer: SeatAnswer): SeatPeek => ({
  state: 'held',
  waitsMs: typeof answer.waitsMs === 'number' && answer.waitsMs > 0 ? answer.waitsMs : null,
});

export type Session = { code: string; memberId: string };

const CHAT_KEPT = 50;
/**
 * A sleeping server (Render's free plan sleeps after 15 quiet minutes) takes about a minute to
 * wake, sometimes two, so a request waits up to three before it gives up.
 */
export const ANSWER_TIMEOUT_MS = 180_000;

/** The requests both games have. */
type Common =
  | 'create'
  | 'join'
  | 'find'
  | 'rejoin'
  | 'peek'
  | 'leave'
  | 'stepAway'
  | 'equip'
  | 'settings'
  | 'start'
  | 'next'
  | 'rematch'
  | 'leftChoice'
  | 'say'
  | 'report'
  | 'invite';

/** These ask for a seat; the rest of a table's requests are only worth something from the seat you have. */
const FOR_A_SEAT: ReadonlySet<string> = new Set(['create', 'join', 'find']);
/** A server from before `stepAway` never answers it: after this long the seat is left for good instead. */
const STEP_AWAY_MS = 5_000;
/** These change nothing by being asked again, so they outlive a lost connection. */
const ASKED_AGAIN: ReadonlySet<string> = new Set(['rejoin', 'peek']);
/** These have nothing to do with the table you are at. */
const NOT_THE_TABLE: ReadonlySet<string> = new Set([...FOR_A_SEAT, ...ASKED_AGAIN, 'poke']);

/** A request, and what to do with its answer: null when none ever came (too long, or the connection went). */
type Request = { event: string; payload: unknown; settle: (answer: Ack<never> | null) => void };

export abstract class GameLine<State extends { now: number }, Event extends string> {
  protected socket: SocketLike | null = null;
  protected session: Session | null = null;
  protected snapshot: LineSnapshot<State> = { status: 'idle', lobby: null, clockOffset: 0, notice: null, chat: [] };
  private resuming: Promise<boolean> | null = null;
  private readonly listeners = new Set<() => void>();
  /** Requests waiting for a connection, oldest first; and those sent, not answered yet. */
  private waiting: Request[] = [];
  private readonly sent = new Set<Request>();
  /** The seat the player is waiting for (a new lobby, a friend's, a public table); null when they are not. */
  private wanted: symbol | null = null;
  /** Seats are asked for one after another: the next once the last is answered (and given back, if need be). */
  private lastSeat: Promise<unknown> = Promise.resolve();

  protected constructor(
    /** Where this game's session is kept (`SessionStore`). */
    private readonly sessionKey: string,
    private readonly connect: () => SocketLike,
    private readonly store: SessionStore,
    private readonly now: () => number,
    /** The sign-in token of a player with an account, or null for a guest. */
    protected readonly getToken: () => Promise<string | null>,
  ) {
    // You changed what you use in the shop: the table reads your look from your account again.
    shop.onLoadout(() => {
      if (this.snapshot.lobby) void this.request('equip', { theme: 'classic' });
    });
  }

  // ---------- for screens ----------

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): LineSnapshot<State> => this.snapshot;

  /** The name you last played under (the same in both games), to fill the name box. */
  savedName(): string {
    return this.store.get(NAME_KEY) ?? '';
  }

  /** The player has read why they are no longer in their lobby. */
  clearNotice(): void {
    if (this.snapshot.notice !== null) this.update({ notice: null });
  }

  /** Whether there is a lobby from an earlier visit to go back to. */
  hasSavedSession(): boolean {
    return this.readSession() !== null;
  }

  /**
   * Whether the seat saved from an earlier visit is still held for you and its game still on,
   * asked without sitting you down at it (`SeatPeek`).
   */
  async peekSaved(): Promise<SeatPeek> {
    const session = this.readSession();
    if (!session) return GONE;
    const answer = await this.request<SeatAnswer>('peek', session);
    if (!answer.ok) return UNKNOWN;
    if (answer.held && !answer.over) return heldSeat(answer);
    // Forgotten only while it is still the saved seat and you are not at that table now.
    if (this.readSession()?.memberId === session.memberId && !this.snapshot.lobby) {
      this.store.set(this.sessionKey, null);
      this.update({}); // whoever offers the way back stops
    }
    return GONE;
  }

  // ---------- a seat ----------

  /**
   * Asks for a seat and keeps the key to it. The server may have to wake first, which takes a minute
   * or two: a player who goes elsewhere meanwhile gives it up (`giveUp`). A seat they went from and
   * could still go back to (`stepAway`) is let go of once they have the new one (`insteadOf`), so
   * nobody there waits for them any longer.
   */
  protected takeSeat(event: 'create' | 'join' | 'find', name: string, details: object): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, cleanName(name));
    this.giveUp(); // whatever was asked for before: only the last one counts
    this.open();
    const wanted = Symbol(event);
    this.wanted = wanted;
    const before = this.lastSeat;
    const seat = (async (): Promise<Ack<{ code: string }>> => {
      const givenUp = { ok: false as const, error: strings().connection.noAnswer };
      await before;
      const old = this.readSession();
      const payload = await this.signed({ name, ...details, theme: 'classic', ...(old && { insteadOf: old }) });
      if (this.wanted !== wanted) return givenUp;
      const answer = await this.request<{ code: string; memberId: string }>(event, payload);
      if (this.wanted !== wanted) {
        // Nobody is waiting for it any more: given back, or a game would start with nobody in that seat.
        if (answer.ok) {
          await this.request('leave');
          this.forget(null);
        }
        return givenUp;
      }
      this.wanted = null;
      if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
      return answer;
    })();
    this.lastSeat = seat.catch(() => undefined);
    return seat;
  }

  /**
   * The player went away from the screen that asked for a seat before the answer came (the server was
   * waking, and they started a game against bots). The answer is no longer waited for: the screen's
   * request is refused, and a seat that comes after all is given back. Without this they were taken
   * out of whatever they were doing and sat down at a table a minute later.
   */
  giveUp(): void {
    if (this.wanted === null) return;
    this.wanted = null;
    for (const request of this.waiting.filter((r) => FOR_A_SEAT.has(r.event))) request.settle(null);
  }

  /**
   * Goes back into the lobby from an earlier visit, if it is still there. Asked again before the
   * server has answered (the app opening and the table's screen both ask), it asks only once.
   */
  resume(): Promise<boolean> {
    this.resuming ??= this.rejoinSaved().finally(() => {
      this.resuming = null;
    });
    return this.resuming;
  }

  private async rejoinSaved(): Promise<boolean> {
    const session = this.readSession();
    if (!session) return false;
    this.session = session;
    const answer = await this.ask('rejoin', { ...session, theme: 'classic' });
    // Only the seat that was asked for is let go of: a new table may have been joined meanwhile.
    if (!answer?.ok && this.session === session) {
      // Refused, it is gone; never answered, it may still be there, and the way back is offered again.
      if (answer) this.forget(null);
      else this.session = null;
    }
    return answer?.ok === true;
  }

  /** The player no longer waits to get back to their seat (the server is asleep): it is offered again later. */
  stopResuming(): void {
    for (const request of this.waiting.filter((r) => r.event === 'rejoin')) request.settle(null);
  }

  /**
   * Leave, pressed at the table in the middle of a game. The seat waits for the player for a while (the
   * server's away.ts), and the key to it is kept: the screens before the table offer the way back
   * (`useHeldSeat`). When there is nothing to wait for (the game was over), it is leaving for good.
   */
  async stepAway(): Promise<void> {
    const answer = this.socket?.connected
      ? await this.ask<{ held: boolean }>('stepAway', undefined, STEP_AWAY_MS)
      : null;
    // Without a connection the server cannot be told, but it notices by itself and keeps the seat all the same.
    const held = answer ? answer.ok && answer.held : !this.socket?.connected;
    if (!held) return this.leave();
    this.session = null;
    this.update({ lobby: null, notice: null, chat: [] });
  }

  /** Leaves the lobby for good. Hangs up too, unless there is a reason to stay on the line. */
  async leave(): Promise<void> {
    // The key goes first: a screen that opens meanwhile must not offer the way back to a seat being given up.
    this.store.set(this.sessionKey, null);
    if (this.socket?.connected) await this.request('leave');
    this.forget(null);
    // Unless a new table was asked for meanwhile: hanging up would refuse it.
    if (this.wanted === null && !this.staysOpen()) this.hangUp();
  }

  // ---------- at the table ----------

  start(): Promise<Ack> {
    return this.request('start');
  }

  next(): Promise<Ack> {
    return this.request('next');
  }

  /** A match that is over: asks to play again with the same players (it starts once everyone here asked). */
  rematch(): Promise<Ack> {
    return this.request('rematch');
  }

  /** The other player of a two-player game has gone: end the game and win, or play on with a bot. */
  leftChoice(choice: LeftChoice): Promise<Ack> {
    return this.request('leftChoice', { choice });
  }

  /** Says something to everybody at your table: up to 200 characters, or one emoji. */
  say(text: string): Promise<Ack> {
    return this.request('say', { text });
  }

  /** Reports a player at your table (their chat id). You need to be signed in, and so do they. */
  async report(chatId: string, why: string, note: string, alsoBlock: boolean): Promise<Ack> {
    return this.request('report', await this.signed({ chatId, why, note, alsoBlock }));
  }

  /** Invites a friend (their account id) to your table: anyone in a friends lobby can, before the game. */
  async invite(userId: string): Promise<Ack<{ seconds: number }>> {
    return this.request<{ seconds: number }>('invite', await this.signed({ userId }));
  }

  // ---------- what a game adds ----------

  /** The server's refusals are written in English: the player's words for one. */
  protected abstract words(refusal: string): string;

  /** Whether the line is kept open outside a lobby. */
  protected staysOpen(): boolean {
    return false;
  }

  /** Listens for what only this game's server says. */
  protected listen(_socket: SocketLike): void {}

  /** The line is there (again), or it was lost. */
  protected connected(): void {}
  protected dropped(): void {}

  // ---------- the line ----------

  protected open(): SocketLike {
    if (this.socket) return this.socket;
    const socket = this.connect();
    this.socket = socket;
    this.update({ status: 'connecting' });

    socket.on('connect', () => {
      if (this.socket !== socket) return;
      reached();
      this.update({ status: 'online' });
      this.connected();
      // Back after a dropped connection: the seat is taken again, before anything that waited is sent.
      const session = this.session;
      if (session && this.snapshot.lobby) {
        socket.emit('rejoin', { ...session, theme: 'classic' }, (answer: Ack) => {
          if (!answer.ok && this.session === session) this.forget(strings().connection.noLongerIn);
        });
      }
      for (const request of this.waiting.splice(0)) this.send(socket, request);
    });
    socket.on('connect_error', troubled);
    socket.on('disconnect', (why?: string) => {
      if (this.socket !== socket) return;
      if (why !== 'io client disconnect') troubled(); // hanging up is no trouble
      this.dropped();
      this.update({ status: 'offline' });
      for (const request of [...this.sent]) {
        this.sent.delete(request);
        if (ASKED_AGAIN.has(request.event)) this.waiting.push(request);
        else request.settle(null);
      }
    });
    socket.on('state', (lobby: State) => {
      this.update({ lobby, clockOffset: lobby.now - this.now(), notice: null });
    });
    socket.on('reward', (news: RewardNews) => {
      shop.paid(news.coins);
      tellReward(news);
    });
    socket.on('chat', (update: { lines: ChatLine[]; reset?: boolean }) => {
      const incoming = (update.lines ?? []).map((line) => ({ ...line, fresh: !update.reset }));
      const known = update.reset ? [] : this.snapshot.chat;
      const byId = new Map<number, TableLine>();
      for (const line of [...known, ...incoming]) byId.set(line.id, line);
      this.update({ chat: [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_KEPT) });
    });
    this.listen(socket);
    return socket;
  }

  protected hangUp(): void {
    this.socket?.disconnect();
    this.socket = null;
    for (const request of [...this.sent, ...this.waiting]) request.settle(null);
    this.update({ status: 'idle' });
  }

  /** Sends a request and waits for the server's answer. Never throws: no answer is a refusal too. */
  protected async request<T = unknown>(event: Event | Common, payload?: unknown): Promise<Ack<T>> {
    const answer = await this.ask<T>(event, payload);
    if (answer) return answer.ok ? answer : { ok: false, error: this.words(answer.error) };
    const lost = this.snapshot.lobby && !NOT_THE_TABLE.has(event) && this.snapshot.status === 'offline';
    return { ok: false, error: lost ? strings().table.connectionLost : strings().connection.noAnswer };
  }

  /** The same, with null when no answer came (see the top of this file). */
  private ask<T = unknown>(
    event: Event | Common,
    payload?: unknown,
    limit = ANSWER_TIMEOUT_MS,
  ): Promise<Ack<T> | null> {
    const socket = this.open();
    return new Promise((resolve) => {
      const request: Request = {
        event,
        payload,
        settle: (answer) => {
          clearTimeout(timer);
          this.sent.delete(request);
          this.waiting = this.waiting.filter((r) => r !== request);
          resolve(answer);
        },
      };
      const timer = setTimeout(() => request.settle(null), limit);
      if (socket.connected) this.send(socket, request);
      else if (this.snapshot.lobby && !NOT_THE_TABLE.has(event)) request.settle(null);
      else this.waiting.push(request);
    });
  }

  private send(socket: SocketLike, request: Request): void {
    this.sent.add(request);
    if (request.payload === undefined) socket.emit(request.event, request.settle);
    else socket.emit(request.event, request.payload, request.settle);
  }

  /**
   * Adds the sign-in token of a player with an account, so the server knows who they are.
   * The line is opened first: looking the token up can take a moment, and the server may be waking.
   */
  protected async signed<T extends object>(payload: T): Promise<T & { token?: string }> {
    this.open();
    const token = await this.getToken().catch(() => null);
    return token ? { ...payload, token } : payload;
  }

  private keep(session: Session): void {
    this.session = session;
    this.store.set(this.sessionKey, JSON.stringify(session));
  }

  private forget(notice: string | null): void {
    this.session = null;
    this.store.set(this.sessionKey, null);
    this.update({ lobby: null, notice, chat: [] });
  }

  private readSession(): Session | null {
    try {
      const saved = JSON.parse(this.store.get(this.sessionKey) ?? 'null') as Partial<Session> | null;
      return saved && typeof saved.code === 'string' && typeof saved.memberId === 'string'
        ? { code: saved.code, memberId: saved.memberId }
        : null;
    } catch {
      return null;
    }
  }

  protected update(change: Partial<LineSnapshot<State>>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}
