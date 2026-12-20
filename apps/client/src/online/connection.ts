/**
 * The app's line to the game server. One connection for the whole app, kept outside the
 * screens so that moving between them (lobby, table) never drops it.
 *
 * It remembers which lobby you are in and your key to it, so a lost connection, or a page
 * reloaded by accident, puts you back in your seat.
 *
 * A signed-in player stays connected while the app is open ("present"), so friends can
 * invite them into a lobby; a guest is only connected while in a lobby.
 */
import { io } from 'socket.io-client';
import type {
  Ack,
  ChatLine,
  ClientToServerEvents,
  GameAction,
  Invite,
  LeftChoice,
  LobbySettings,
  LobbyState,
  News,
  RewardNews,
} from '@gur/server/protocol';
import type {
  PishpirikClientToServerEvents,
  PishpirikLobbySettings,
  PishpirikLobbyState,
  PublicLength,
} from '@gur/server/pishpirik';
import type { CardId } from '@gur/pishpirik';
import { account, shop } from '@/account';
import { serverUrl } from './config';
import { strings, translateRefusal } from '@/i18n';
import { tellReward } from './rewardNews';

/** 'idle': not in use. 'connecting': first contact. 'online': connected. 'offline': lost, trying again. */
export type OnlineStatus = 'idle' | 'connecting' | 'online' | 'offline';

export type OnlineSnapshot = {
  status: OnlineStatus;
  /** The lobby you are in, as the server last described it; null when you are in none. */
  lobby: LobbyState | null;
  /** Server clock minus this device's clock, in milliseconds: countdowns use it. */
  clockOffset: number;
  /** Why you are no longer in your lobby, when the server said so. */
  notice: string | null;
  /** The chat at your table, oldest first. */
  chat: readonly TableLine[];
};

/** A chat line as the app keeps it: `fresh` lines were said while you were there (they pop up over the seat). */
export type TableLine = ChatLine & { fresh: boolean };

/** An invitation into a friend's lobby, and which game it is for (Pishpirik's come as `pishpirikInvited`). */
export type GameInvite = Invite & { game: 'gur' | 'pishpirik' };

const CHAT_KEPT = 50;

type Session = { code: string; memberId: string };

/** The part of a Socket.IO socket this file uses: tests put a stand-in here. */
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

const SESSION_KEY = 'gur.session';
const NAME_KEY = 'gur.name';
/**
 * A sleeping server (Render's free plan sleeps after 15 quiet minutes) takes about a minute to
 * wake, sometimes two, so a request waits up to three before it gives up.
 */
export const ANSWER_TIMEOUT_MS = 180_000;

export class Connection {
  private socket: SocketLike | null = null;
  private session: Session | null = null;
  private resuming: Promise<boolean> | null = null;
  private snapshot: OnlineSnapshot = { status: 'idle', lobby: null, clockOffset: 0, notice: null, chat: [] };
  private readonly listeners = new Set<() => void>();
  private readonly inviteListeners = new Set<(invite: GameInvite) => void>();
  private readonly newsListeners = new Set<(news: News) => void>();
  /** Signed in with the app open: the server knows, so friends can invite you. */
  private present = false;
  /** The server has been told who you are on the current connection. */
  private greeted = false;

  constructor(
    private readonly connect: () => SocketLike = () =>
      io(serverUrl(), { transports: ['websocket'] }) as unknown as SocketLike,
    private readonly store: SessionStore = defaultStore,
    private readonly now: () => number = Date.now,
    /** The sign-in token of a player with an account, or null for a guest. */
    private readonly getToken: () => Promise<string | null> = async () => null,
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

  get = (): OnlineSnapshot => this.snapshot;

  /** The name you last played under, to fill the name box. */
  savedName(): string {
    return this.store.get(NAME_KEY) ?? '';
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
    if (this.readSession()?.memberId === session.memberId && !this.snapshot.lobby) this.store.set(SESSION_KEY, null);
    return GONE;
  }

  // ---------- lobbies ----------

  async create(name: string, settings?: Partial<LobbySettings>): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, name.trim());
    const answer = await this.request<{ code: string; memberId: string }>(
      'create',
      await this.signed({ name, settings, theme: 'classic' }),
    );
    if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
    return answer;
  }

  async join(code: string, name: string): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, name.trim());
    const answer = await this.request<{ code: string; memberId: string }>(
      'join',
      await this.signed({ code, name, theme: 'classic' }),
    );
    if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
    return answer;
  }

  /**
   * Play online: a seat at a public table with players who made the same 12-13-1 choice (or a
   * new table others will join). Leaves the table you were at.
   */
  /** Play online: a public table with players who made the same choices (12-13-1, and 1, 3 or 5 rounds). */
  async find(name: string, aceHigh: boolean, rounds: 1 | 3 | 5 = 1): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, name.trim());
    const answer = await this.request<{ code: string; memberId: string }>(
      'find',
      await this.signed({ name, aceHigh, rounds, theme: 'classic' }),
    );
    if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
    return answer;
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
    const answer = await this.request('rejoin', { ...session, theme: 'classic' });
    // Only the seat that was asked for is forgotten: a new table may have been joined meanwhile.
    if (!answer.ok && this.session === session) this.forget(null);
    return answer.ok;
  }

  settings(change: Partial<LobbySettings>): Promise<Ack> {
    return this.request('settings', change);
  }

  start(): Promise<Ack> {
    return this.request('start');
  }

  next(): Promise<Ack> {
    return this.request('next');
  }

  /** The other player of a two-player game has gone: end the game and win, or play on with a bot. */
  leftChoice(choice: LeftChoice): Promise<Ack> {
    return this.request('leftChoice', { choice });
  }

  act(action: GameAction): Promise<Ack> {
    return this.request('action', action);
  }

  /** Leaves the lobby for good. Hangs up too, unless friends should still be able to reach you. */
  async leave(): Promise<void> {
    if (this.socket?.connected) await this.request('leave');
    this.forget(null);
    if (!this.present) this.hangUp();
  }

  // ---------- friends ----------

  /**
   * Signed in (true) or not (false). While signed in the line stays open and the server is
   * told who you are, so friends can invite you; signing out tells it to forget that.
   */
  setPresent(present: boolean): void {
    if (present === this.present) return;
    this.present = present;
    if (present) {
      void this.hello();
    } else if (this.socket) {
      this.greeted = false;
      if (this.socket.connected) this.socket.emit('hello', { token: null }, () => undefined);
      if (!this.session) this.hangUp();
    }
  }

  /** Calls `listener` with every invitation into a friend's lobby, Gur's or Pishpirik's. Returns a way to stop. */
  onInvite(listener: (invite: GameInvite) => void): () => void {
    this.inviteListeners.add(listener);
    return () => this.inviteListeners.delete(listener);
  }

  /** Says something to everybody at your table: up to 200 characters, or one emoji. */
  async say(text: string): Promise<Ack> {
    return this.request('say', { text });
  }

  /** Reports a player at your table (their chat id). You need to be signed in, and so do they. */
  async report(chatId: string, why: string, note: string, alsoBlock: boolean): Promise<Ack> {
    return this.request('report', await this.signed({ chatId, why, note, alsoBlock }));
  }

  /** Calls `listener` whenever a conversation has something new. Returns a way to stop. */
  onNews(listener: (news: News) => void): () => void {
    this.newsListeners.add(listener);
    return () => this.newsListeners.delete(listener);
  }

  /** Tells the server you just wrote to a friend (their account id), so their apps show it at once. */
  async poke(to: string): Promise<Ack> {
    if (!this.present) return { ok: false, error: strings().common.signInFirst };
    return this.request('poke', await this.signed({ to }));
  }

  /** A friends match that is over: asks for a rematch with the same options (it starts once everyone here asked). */
  async rematch(): Promise<Ack> {
    return this.request('rematch');
  }

  /** Invites a friend (their account id) into your lobby: anyone in a friends lobby can, before the game. */
  async invite(userId: string): Promise<Ack<{ seconds: number }>> {
    return this.request<{ seconds: number }>('invite', await this.signed({ userId }));
  }

  // ---------- the line ----------

  private open(): SocketLike {
    if (this.socket) return this.socket;
    const socket = this.connect();
    this.socket = socket;
    this.update({ status: 'connecting' });

    socket.on('connect', () => {
      this.update({ status: 'online' });
      if (this.present) void this.hello();
      // Back after a dropped connection: take the seat again.
      const session = this.session;
      if (session && this.snapshot.lobby) {
        socket.emit('rejoin', { ...session, theme: 'classic' }, (answer: Ack) => {
          if (!answer.ok && this.session === session) this.forget(strings().connection.noLongerIn);
        });
      }
    });
    socket.on('disconnect', () => {
      if (this.socket !== socket) return;
      this.greeted = false;
      this.update({ status: 'offline' });
    });
    socket.on('state', (lobby: LobbyState) => {
      this.update({ lobby, clockOffset: lobby.now - this.now(), notice: null });
    });
    // Friends reach you here whatever you play: Gur's invites, and Pishpirik's under their own name.
    socket.on('invited', (invite: Invite) => {
      for (const listener of [...this.inviteListeners]) listener({ ...invite, game: 'gur' });
    });
    socket.on('pishpirikInvited', (invite: Invite) => {
      for (const listener of [...this.inviteListeners]) listener({ ...invite, game: 'pishpirik' });
    });
    socket.on('reward', (news: RewardNews) => {
      shop.paid(news.coins);
      tellReward(news);
    });
    socket.on('chat', (update: { lines: ChatLine[]; reset?: boolean }) => {
      const incoming = (update.lines ?? []).map((line) => ({ ...line, fresh: !update.reset }));
      const known = update.reset ? [] : this.snapshot.chat;
      const byId = new Map<number, TableLine>();
      for (const line of [...known, ...incoming]) if (!byId.has(line.id) || !update.reset) byId.set(line.id, line);
      this.update({ chat: [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_KEPT) });
    });
    socket.on('news', (news: News) => {
      for (const listener of [...this.newsListeners]) listener(news);
    });
    return socket;
  }

  /** Tells the server who you are, so friends can reach you. Again after every reconnect. */
  private async hello(): Promise<void> {
    const socket = this.open();
    const token = await this.getToken().catch(() => null);
    if (!this.present || this.socket !== socket || !socket.connected || !token || this.greeted) return;
    this.greeted = true;
    socket.emit('hello', { token }, () => undefined);
  }

  private hangUp(): void {
    this.greeted = false;
    this.socket?.disconnect();
    this.socket = null;
    this.update({ status: 'idle' });
  }

  /** Sends a request and waits for the server's answer. Never throws: no answer is an answer too. */
  private request<T = unknown>(event: keyof ClientToServerEvents, payload?: unknown): Promise<Ack<T>> {
    const socket = this.open();
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ ok: false, error: strings().connection.noAnswer }), ANSWER_TIMEOUT_MS);
      const reply = (answer: Ack<T>) => {
        clearTimeout(timer);
        // The server writes its refusals in English: show them in the player's language.
        resolve(answer.ok ? answer : { ok: false, error: translateRefusal(answer.error) });
      };
      if (payload === undefined) socket.emit(event, reply);
      else socket.emit(event, payload, reply);
    });
  }

  /**
   * Adds the sign-in token of a player with an account, so the server knows who they are.
   * The line is opened first: looking the token up can take a moment, and the server may be waking.
   */
  private async signed<T extends object>(payload: T): Promise<T & { token?: string }> {
    this.open();
    const token = await this.getToken().catch(() => null);
    return token ? { ...payload, token } : payload;
  }

  private keep(session: Session): void {
    this.session = session;
    this.store.set(SESSION_KEY, JSON.stringify(session));
  }

  private forget(notice: string | null): void {
    this.session = null;
    this.store.set(SESSION_KEY, null);
    this.update({ lobby: null, notice, chat: [] });
  }

  private readSession(): Session | null {
    try {
      const saved = JSON.parse(this.store.get(SESSION_KEY) ?? 'null') as Partial<Session> | null;
      return saved && typeof saved.code === 'string' && typeof saved.memberId === 'string'
        ? { code: saved.code, memberId: saved.memberId }
        : null;
    } catch {
      return null;
    }
  }

  private update(change: Partial<OnlineSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}

/** The app's one connection. A signed-in player's token goes along when they open or join a lobby. */
export const online = new Connection(undefined, undefined, undefined, () => account.token());

// ---------- Pishpirik ----------

export type PishpirikSnapshot = {
  status: OnlineStatus;
  /** The Pishpirik lobby you are in, as the server last described it; null when you are in none. */
  lobby: PishpirikLobbyState | null;
  /** Server clock minus this device's clock, in milliseconds: countdowns use it. */
  clockOffset: number;
  /** Why you are no longer in your lobby, when the server said so. */
  notice: string | null;
  /** The chat at your table, oldest first. */
  chat: readonly TableLine[];
};

const PISHPIRIK_SESSION_KEY = 'gur.pishpirik.session';

/**
 * The app's line to Pishpirik on the game server: its own namespace (`/pishpirik`), so Gur's
 * `Connection` above is untouched. It keeps the same habits: one line for the whole app, a
 * session remembered between visits, back in your seat after a dropped connection.
 *
 * Refusals come back in the server's English: Pishpirik's screens translate them, with their
 * own words first (src/pishpirik/strings.ts) and Gur's refusals after.
 */
export class PishpirikConnection {
  private socket: SocketLike | null = null;
  private session: Session | null = null;
  private resuming: Promise<boolean> | null = null;
  private snapshot: PishpirikSnapshot = { status: 'idle', lobby: null, clockOffset: 0, notice: null, chat: [] };
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly connect: () => SocketLike = () =>
      io(`${serverUrl()}/pishpirik`, { transports: ['websocket'] }) as unknown as SocketLike,
    private readonly store: SessionStore = defaultStore,
    private readonly now: () => number = Date.now,
    /** The sign-in token of a player with an account, or null for a guest. */
    private readonly getToken: () => Promise<string | null> = async () => null,
  ) {
    // You changed what you use in the shop: the table reads your look from your account again.
    shop.onLoadout(() => {
      if (this.snapshot.lobby) void this.request('equip', { theme: 'classic' });
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): PishpirikSnapshot => this.snapshot;

  /** The name you last played under (shared with Gur), to fill the name box. */
  savedName(): string {
    return this.store.get(NAME_KEY) ?? '';
  }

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
    if (this.readSession()?.memberId === session.memberId && !this.snapshot.lobby)
      this.store.set(PISHPIRIK_SESSION_KEY, null);
    return GONE;
  }

  async create(name: string, settings?: Partial<PishpirikLobbySettings>): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, name.trim());
    const answer = await this.request<{ code: string; memberId: string }>(
      'create',
      await this.signed({ name, settings, theme: 'classic' }),
    );
    if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
    return answer;
  }

  /** Sits you at a public table ("Play online") with whoever else is looking for one of the same length. */
  async find(name: string, length: PublicLength): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, name.trim());
    const answer = await this.request<{ code: string; memberId: string }>(
      'find',
      await this.signed({ name, length, theme: 'classic' }),
    );
    if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
    return answer;
  }

  async join(code: string, name: string): Promise<Ack<{ code: string }>> {
    this.store.set(NAME_KEY, name.trim());
    const answer = await this.request<{ code: string; memberId: string }>(
      'join',
      await this.signed({ code, name, theme: 'classic' }),
    );
    if (answer.ok) this.keep({ code: answer.code, memberId: answer.memberId });
    return answer;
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
    const answer = await this.request('rejoin', { ...session, theme: 'classic' });
    // Only the seat that was asked for is forgotten: a new table may have been joined meanwhile.
    if (!answer.ok && this.session === session) this.forget(null);
    return answer.ok;
  }

  settings(change: Partial<PishpirikLobbySettings>): Promise<Ack> {
    return this.request('settings', change);
  }

  /** Moves a player (by their chat id) to a team for 2v2: yourself, or anyone if you are the host. */
  team(chatId: string, team: number): Promise<Ack> {
    return this.request('team', { chatId, team });
  }

  start(): Promise<Ack> {
    return this.request('start');
  }

  play(card: CardId): Promise<Ack> {
    return this.request('play', { card });
  }

  showHidden(): Promise<Ack> {
    return this.request('showHidden');
  }

  next(): Promise<Ack> {
    return this.request('next');
  }

  /** A public table whose game is over: play again with the same players, at the same table. */
  rematch(): Promise<Ack> {
    return this.request('rematch');
  }

  /** The other player of a two-player game has gone: end the game and win, or play on with a bot (rule 15.4). */
  leftChoice(choice: LeftChoice): Promise<Ack> {
    return this.request('leftChoice', { choice });
  }

  say(text: string): Promise<Ack> {
    return this.request('say', { text });
  }

  async report(chatId: string, why: string, note: string, alsoBlock: boolean): Promise<Ack> {
    return this.request('report', await this.signed({ chatId, why, note, alsoBlock }));
  }

  /** As in Gur: invites a friend (their account id) to your table, before the game. */
  async invite(userId: string): Promise<Ack<{ seconds: number }>> {
    return this.request<{ seconds: number }>('invite', await this.signed({ userId }));
  }

  /** Leaves the lobby for good and hangs up. */
  async leave(): Promise<void> {
    if (this.socket?.connected) await this.request('leave');
    this.forget(null);
    this.socket?.disconnect();
    this.socket = null;
    this.update({ status: 'idle' });
  }

  private open(): SocketLike {
    if (this.socket) return this.socket;
    const socket = this.connect();
    this.socket = socket;
    this.update({ status: 'connecting' });
    socket.on('connect', () => {
      this.update({ status: 'online' });
      // Back after a dropped connection: take the seat again.
      const session = this.session;
      if (session && this.snapshot.lobby) {
        socket.emit('rejoin', { ...session, theme: 'classic' }, (answer: Ack) => {
          if (!answer.ok && this.session === session) this.forget(strings().connection.noLongerIn);
        });
      }
    });
    socket.on('disconnect', () => {
      if (this.socket === socket) this.update({ status: 'offline' });
    });
    socket.on('state', (lobby: PishpirikLobbyState) => {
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
    return socket;
  }

  /** Sends a request and waits for the server's answer. Never throws: no answer is an answer too. */
  private request<T = unknown>(event: keyof PishpirikClientToServerEvents, payload?: unknown): Promise<Ack<T>> {
    const socket = this.open();
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ ok: false, error: strings().connection.noAnswer }), ANSWER_TIMEOUT_MS);
      const reply = (answer: Ack<T>) => {
        clearTimeout(timer);
        resolve(answer);
      };
      if (payload === undefined) socket.emit(event, reply);
      else socket.emit(event, payload, reply);
    });
  }

  private async signed<T extends object>(payload: T): Promise<T & { token?: string }> {
    this.open();
    const token = await this.getToken().catch(() => null);
    return token ? { ...payload, token } : payload;
  }

  private keep(session: Session): void {
    this.session = session;
    this.store.set(PISHPIRIK_SESSION_KEY, JSON.stringify(session));
  }

  private forget(notice: string | null): void {
    this.session = null;
    this.store.set(PISHPIRIK_SESSION_KEY, null);
    this.update({ lobby: null, notice, chat: [] });
  }

  private readSession(): Session | null {
    try {
      const saved = JSON.parse(this.store.get(PISHPIRIK_SESSION_KEY) ?? 'null') as Partial<Session> | null;
      return saved && typeof saved.code === 'string' && typeof saved.memberId === 'string'
        ? { code: saved.code, memberId: saved.memberId }
        : null;
    } catch {
      return null;
    }
  }

  private update(change: Partial<PishpirikSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of [...this.listeners]) listener();
  }
}

/** The app's one line to Pishpirik. A signed-in player's token goes along when they open or join a lobby. */
export const pishpirikOnline = new PishpirikConnection(undefined, undefined, undefined, () => account.token());
