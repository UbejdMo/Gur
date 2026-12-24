/**
 * The app's lines to the game server, one for each game. What they have in common (a seat, the key to
 * it, coming back after a lost connection) is in ./gameLine.ts; here is what each game asks of its own.
 *
 * A signed-in player stays connected to Gur's while the app is open ("present"), so friends can
 * invite them into a lobby of either game; a guest is only connected while in a lobby.
 */
import { io } from 'socket.io-client';
import type {
  Ack,
  ClientToServerEvents,
  GameAction,
  Invite,
  LobbySettings,
  LobbyState,
  News,
} from '@gur/server/protocol';
import type {
  PishpirikClientToServerEvents,
  PishpirikLobbySettings,
  PishpirikLobbyState,
  PublicLength,
} from '@gur/server/pishpirik';
import type { CardId } from '@gur/pishpirik';
import { account } from '@/account';
import { strings, translateRefusal } from '@/i18n';
import { serverUrl } from './config';
import { GameLine, defaultStore } from './gameLine';
import type { LineSnapshot, SessionStore, SocketLike } from './gameLine';

export { ANSWER_TIMEOUT_MS } from './gameLine';
export type { OnlineStatus, SeatPeek, SessionStore, SocketLike, TableLine } from './gameLine';

export type OnlineSnapshot = LineSnapshot<LobbyState>;
export type PishpirikSnapshot = LineSnapshot<PishpirikLobbyState>;

/** An invitation into a friend's lobby, and which game it is for (Pishpirik's come as `pishpirikInvited`). */
export type GameInvite = Invite & { game: 'gur' | 'pishpirik' };

/** When the server could not be told who you are, it is told again after this long. */
const HELLO_AGAIN_MS = 30_000;

const socketTo = (address: string) => io(address, { transports: ['websocket'] }) as unknown as SocketLike;
const guest = async () => null;

export class Connection extends GameLine<LobbyState, keyof ClientToServerEvents> {
  private readonly inviteListeners = new Set<(invite: GameInvite) => void>();
  private readonly newsListeners = new Set<(news: News) => void>();
  /** Signed in with the app open: the server knows, so friends can invite you. */
  private present = false;
  /** The server has been told who you are on the current connection. */
  private greeted = false;
  private greetAgain: ReturnType<typeof setTimeout> | null = null;

  constructor(
    connect: () => SocketLike = () => socketTo(serverUrl()),
    store: SessionStore = defaultStore,
    now: () => number = Date.now,
    getToken: () => Promise<string | null> = guest,
  ) {
    super('gur.session', connect, store, now, getToken);
  }

  // ---------- lobbies ----------

  create(name: string, settings?: Partial<LobbySettings>): Promise<Ack<{ code: string }>> {
    return this.takeSeat('create', name, { settings });
  }

  join(code: string, name: string): Promise<Ack<{ code: string }>> {
    return this.takeSeat('join', name, { code });
  }

  /**
   * Play online: a seat at a public table with players who made the same choices (12-13-1, and 1, 3
   * or 5 rounds), or a new table others will join. Leaves the table you were at.
   */
  find(name: string, aceHigh: boolean, rounds: 1 | 3 | 5 = 1): Promise<Ack<{ code: string }>> {
    return this.takeSeat('find', name, { aceHigh, rounds });
  }

  settings(change: Partial<LobbySettings>): Promise<Ack> {
    return this.request('settings', change);
  }

  act(action: GameAction): Promise<Ack> {
    return this.request('action', action);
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
      this.forgetGreeting();
      if (this.socket.connected) this.socket.emit('hello', { token: null }, () => undefined);
      if (!this.session) this.hangUp();
    }
  }

  /** Calls `listener` with every invitation into a friend's lobby, Gur's or Pishpirik's. Returns a way to stop. */
  onInvite(listener: (invite: GameInvite) => void): () => void {
    this.inviteListeners.add(listener);
    return () => this.inviteListeners.delete(listener);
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

  // ---------- the line ----------

  protected override words(refusal: string): string {
    return translateRefusal(refusal);
  }

  protected override staysOpen(): boolean {
    return this.present;
  }

  protected override connected(): void {
    if (this.present) void this.hello();
  }

  protected override dropped(): void {
    this.forgetGreeting();
  }

  protected override hangUp(): void {
    this.forgetGreeting();
    super.hangUp();
  }

  /** Friends reach you on this line whatever you play: Gur's invites, and Pishpirik's under their own name. */
  protected override listen(socket: SocketLike): void {
    socket.on('invited', (invite: Invite) => {
      for (const listener of [...this.inviteListeners]) listener({ ...invite, game: 'gur' });
    });
    socket.on('pishpirikInvited', (invite: Invite) => {
      for (const listener of [...this.inviteListeners]) listener({ ...invite, game: 'pishpirik' });
    });
    socket.on('news', (news: News) => {
      for (const listener of [...this.newsListeners]) listener(news);
    });
  }

  /**
   * Tells the server who you are, so friends can reach you. Again after every reconnect, and in a
   * while when it did not work (the sign-in could not be read or checked just then): friends could
   * not invite you until the app was opened again.
   */
  private async hello(): Promise<void> {
    const socket = this.open();
    const token = await this.getToken().catch(() => null);
    if (!this.present || this.socket !== socket || !socket.connected || this.greeted) return;
    if (!token) return this.helloLater();
    this.greeted = true;
    socket.emit('hello', { token }, (answer: Ack) => {
      if (answer.ok || this.socket !== socket || !this.greeted) return;
      this.greeted = false;
      this.helloLater();
    });
  }

  private helloLater(): void {
    if (this.greetAgain !== null) clearTimeout(this.greetAgain);
    this.greetAgain = setTimeout(() => {
      this.greetAgain = null;
      if (this.present && this.socket?.connected) void this.hello();
    }, HELLO_AGAIN_MS);
  }

  private forgetGreeting(): void {
    this.greeted = false;
    if (this.greetAgain !== null) clearTimeout(this.greetAgain);
    this.greetAgain = null;
  }
}

/** The app's one connection. A signed-in player's token goes along when they open or join a lobby. */
export const online = new Connection(undefined, undefined, undefined, () => account.token());

/**
 * The app's line to Pishpirik on the game server: its own namespace (`/pishpirik`).
 *
 * Refusals come back in the server's English: Pishpirik's screens translate them, with their
 * own words first (src/pishpirik/strings.ts) and Gur's refusals after.
 */
export class PishpirikConnection extends GameLine<PishpirikLobbyState, keyof PishpirikClientToServerEvents> {
  constructor(
    connect: () => SocketLike = () => socketTo(`${serverUrl()}/pishpirik`),
    store: SessionStore = defaultStore,
    now: () => number = Date.now,
    getToken: () => Promise<string | null> = guest,
  ) {
    super('gur.pishpirik.session', connect, store, now, getToken);
  }

  create(name: string, settings?: Partial<PishpirikLobbySettings>): Promise<Ack<{ code: string }>> {
    return this.takeSeat('create', name, { settings });
  }

  join(code: string, name: string): Promise<Ack<{ code: string }>> {
    return this.takeSeat('join', name, { code });
  }

  /** Sits you at a public table ("Play online") with whoever else is looking for one of the same length. */
  find(name: string, length: PublicLength): Promise<Ack<{ code: string }>> {
    return this.takeSeat('find', name, { length });
  }

  settings(change: Partial<PishpirikLobbySettings>): Promise<Ack> {
    return this.request('settings', change);
  }

  /** Moves a player (by their chat id) to a team for 2v2: yourself, or anyone if you are the host. */
  team(chatId: string, team: number): Promise<Ack> {
    return this.request('team', { chatId, team });
  }

  play(card: CardId): Promise<Ack> {
    return this.request('play', { card });
  }

  showHidden(): Promise<Ack> {
    return this.request('showHidden');
  }

  protected override words(refusal: string): string {
    return refusal;
  }
}

/** The app's one line to Pishpirik. A signed-in player's token goes along when they open or join a lobby. */
export const pishpirikOnline = new PishpirikConnection(undefined, undefined, undefined, () => account.token());
