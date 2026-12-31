/**
 * The network side of Pishpirik: its own Socket.IO namespace, `/pishpirik`, on the game
 * server's connection. Gur's events and lobbies (../server.ts) are untouched; a Gur app never
 * sees any of this.
 *
 * Every request is answered with "ok" or with the reason it was refused. After any change to
 * a lobby, each of its players is sent their own state; nobody is ever sent another hand.
 * Accounts, the bad-word filter and reports work as in Gur, with the same Supabase checks.
 */
import type { Namespace, Server, Socket } from 'socket.io';
import type { Guard } from '../guard';
import { LobbyError } from '../lobby';
import { guestName } from '../names';
import { assertHere, giveUpSeat, lobbyOfSeat, ownSeat } from '../seats';
import type { SignedInPlayer } from '../lobby';
import type { Ack } from '../protocol';
import { PishpirikLobbies } from './lobbies';
import type { PishpirikLobbiesConfig } from './lobbies';
import type { PishpirikLobby } from './lobby';
import type { PishpirikClientToServerEvents, PishpirikServerToClientEvents, PublicLength } from './protocol';
import type { GameReport, LookUp, Recorder } from '../rewards';
import type { Invitations } from '../invites';

export const PISHPIRIK_NAMESPACE = '/pishpirik';

/** Which lobby and which player a connection speaks for. */
interface Seat {
  code?: string;
  memberId?: string;
  /** The network it comes from (../guard.ts). */
  network?: string;
}
type PishpirikSocket = Socket<
  PishpirikClientToServerEvents,
  PishpirikServerToClientEvents,
  Record<string, never>,
  Seat
>;
type PishpirikNamespace = Namespace<
  PishpirikClientToServerEvents,
  PishpirikServerToClientEvents,
  Record<string, never>,
  Seat
>;

export interface PishpirikServerConfig extends Omit<PishpirikLobbiesConfig, 'onChange' | 'onReport'> {
  /** As in Gur's server: records a game with a player's account (coins, stats). */
  record?: Recorder;
  /** Reads what a signed-in player uses and has earned, to show at the table. */
  lookUp?: LookUp;
  /** As in Gur's server: checks a sign-in token and returns who it is, or null. */
  verify?: (token: string) => Promise<SignedInPlayer | null>;
  /** Stars out the words on the owner's list; without it, chat is passed on as typed. */
  starOut?: (text: string) => Promise<string>;
  /** Files a report about a player at a table. Answers like `report_table_player`. */
  reportPlayer?: (token: string, userId: string, why: string, note: string, said: string[]) => Promise<string>;
  /** Blocks a player, with the blocker's token. */
  blockPlayer?: (token: string, userId: string) => Promise<void>;
  /** How often abandoned lobbies are cleared out. */
  sweepEveryMs?: number;
  /** Gur's server's invitations (../invites.ts): friends reach each other on Gur's namespace. Without it nobody can be invited. */
  invitations?: Invitations;
  /** Gur's server's guard: one visitor's limits count for both games together. */
  guard: Guard;
}

export interface PishpirikServer {
  lobbies: PishpirikLobbies;
  /** Stops the clocks; the connections close with the game server's. */
  dispose: () => void;
}

const room = (memberId: string) => `member:${memberId}`;
const ACCOUNT_ID = /^[0-9a-f-]{36}$/i;

/** Opens the `/pishpirik` namespace on the game server's Socket.IO server. */
export function attachPishpirik(server: Server, config: PishpirikServerConfig): PishpirikServer {
  const { guard } = config;
  const io = server.of(PISHPIRIK_NAMESPACE) as unknown as PishpirikNamespace;

  /** Sends each player of a lobby their own state. */
  const send = (lobby: PishpirikLobby) => {
    for (const id of lobby.memberIds()) io.to(room(id)).emit('state', lobby.stateFor(id));
  };
  /** Reads a signed-in player's look from their account and shows it at the table. */
  const dress = (lobby: PishpirikLobby, memberId: string) => {
    const account = lobby.accountOf(memberId);
    if (!account || !config.lookUp) return;
    config.lookUp(account.publicId).then(
      (look) => lobby.setLook(memberId, look),
      () => {},
    );
  };
  /** Records a game with the player's account and tells their open apps what it paid. */
  const onReport = (lobby: PishpirikLobby, memberId: string, report: GameReport) => {
    if (!config.record) return;
    config.record(report).then(
      (reward) => {
        if (!reward) return;
        io.to(room(memberId)).emit('reward', { game: report.game, ...reward });
        if (reward.title) dress(lobby, memberId);
      },
      (e: unknown) => console.error('Could not record a game:', e instanceof Error ? e.message : e),
    );
  };
  const lobbies = new PishpirikLobbies({ ...config, onChange: send, onReport });

  /** Runs a request and answers it; a refusal goes back as words, anything else is a server fault. */
  const answer = <T>(reply: unknown, run: () => T | Promise<T>) => {
    const respond = typeof reply === 'function' ? (reply as (a: Ack<T>) => void) : () => {};
    const refuse = (e: unknown) => {
      if (e instanceof LobbyError) {
        respond({ ok: false, error: e.message });
      } else {
        console.error(e);
        respond({ ok: false, error: 'Something went wrong on the server' });
      }
    };
    try {
      const result = run();
      if (result instanceof Promise) result.then((extra) => respond({ ok: true, ...extra } as Ack<T>), refuse);
      else respond({ ok: true, ...result } as Ack<T>);
    } catch (e) {
      refuse(e);
    }
  };

  /** Who a request comes from, when it carries a sign-in token. Guests carry none. */
  const identify = async (socket: PishpirikSocket, token: unknown): Promise<SignedInPlayer | undefined> => {
    if (token === undefined || token === null || token === '' || !config.verify) return undefined;
    guard.check(networkOf(socket));
    const player = typeof token === 'string' && token.length < 5000 ? await config.verify(token) : null;
    if (!player) throw new LobbyError('Your sign-in has expired. Please sign in again');
    return player;
  };

  /** The network a connection comes from (it is found out when it connects). */
  const networkOf = (socket: PishpirikSocket) => socket.data.network ?? '';

  /** The lobby and player this connection speaks for. */
  const seatOf = (socket: PishpirikSocket) => {
    const { code, memberId } = socket.data;
    if (!code || !memberId) throw new LobbyError('You are not in a lobby');
    return { lobby: lobbies.find(code), memberId };
  };

  /** Whether a player is at their table right now, from any tab or device. */
  const isHere = (memberId: string) => (io.adapter.rooms.get(room(memberId))?.size ?? 0) > 0;

  /** Lets go of the connection's seat. `forGood` is leaving; otherwise the seat is kept for a reconnect. */
  const release = (socket: PishpirikSocket, forGood: boolean) => {
    const { code, memberId } = socket.data;
    socket.data.code = undefined;
    socket.data.memberId = undefined;
    if (!code || !memberId) return;
    void socket.leave(room(memberId));
    let lobby: PishpirikLobby;
    try {
      lobby = lobbies.find(code);
    } catch {
      return; // the lobby is already gone
    }
    if (!lobby.has(memberId)) return;
    if (forGood) lobby.leave(memberId);
    // The same player may still be connected from another tab or device.
    else if (!isHere(memberId)) lobby.setConnected(memberId, false);
  };

  const sit = (socket: PishpirikSocket, lobby: PishpirikLobby, memberId: string) => {
    socket.data.code = lobby.code;
    socket.data.memberId = memberId;
    void socket.join(room(memberId));
    lobby.setConnected(memberId, true);
    socket.emit('state', lobby.stateFor(memberId));
    socket.emit('chat', { lines: lobby.chatHistory(), reset: true });
    dress(lobby, memberId);
  };

  /** Stars out bad words, if the owner's list can be reached in time; otherwise the text as it is. */
  const clean = async (text: string): Promise<string> => {
    if (!config.starOut) return text;
    try {
      const starred = await Promise.race([
        config.starOut(text),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2_000)),
      ]);
      return typeof starred === 'string' && starred ? starred : text;
    } catch {
      return text;
    }
  };

  /** The name a guest typed, checked (../names.ts); a signed-in player's comes from their account. */
  const nameOf = async (socket: PishpirikSocket, player: SignedInPlayer | undefined, typed: unknown) => {
    if (player) return '';
    return guestName(typed, (name) => {
      if (config.starOut) guard.check(networkOf(socket));
      return clean(name);
    });
  };

  io.on('connection', (socket: PishpirikSocket) => {
    socket.data.network = guard.from(socket.handshake.headers, socket.handshake.address);
    guard.watch(socket);

    socket.on('create', (request, reply) =>
      answer(reply, async () => {
        const player = await identify(socket, request?.token);
        const name = await nameOf(socket, player, request?.name); // before a lobby is made for them
        assertHere(socket);
        guard.table(networkOf(socket));
        const lobby = lobbies.create();
        const memberId = lobby.join(name, player, request?.theme);
        try {
          if (request?.settings) lobby.setSettings(memberId, request.settings);
        } catch (e) {
          lobby.leave(memberId); // nobody is in it then, so the lobby goes too
          throw e;
        }
        // The seat they had is given up only now that the new one is theirs.
        release(socket, true);
        sit(socket, lobby, memberId);
        giveUpSeat(lobbies, request?.insteadOf, isHere);
        return { code: lobby.code, memberId };
      }),
    );

    socket.on('join', (request, reply) =>
      answer(reply, async () => {
        const asked = guard.byCode(networkOf(socket), () => lobbies.find(request?.code));
        const player = await identify(socket, request?.token);
        const name = ownSeat(socket, asked) ? '' : await nameOf(socket, player, request?.name);
        // Those checks took a moment: look the lobby up again, it may be gone.
        const lobby = lobbies.find(request?.code);
        assertHere(socket);
        // Someone already in this lobby takes their own seat again, as in Gur.
        const seat = player ? lobby.seatOfAccount(player.userId) : ownSeat(socket, lobby);
        const memberId = seat ?? lobby.join(name, player, request?.theme);
        // Only now is the seat they had given up: a lobby that is full, or has started, leaves them in it.
        if (memberId !== socket.data.memberId) release(socket, true);
        if (seat && request?.theme !== undefined) lobby.equip(seat, request.theme);
        sit(socket, lobby, memberId);
        giveUpSeat(lobbies, request?.insteadOf, isHere);
        return { code: lobby.code, memberId };
      }),
    );

    socket.on('find', (request, reply) =>
      answer(reply, async () => {
        const player = await identify(socket, request?.token);
        // A guest's name is checked before they leave the table they were at.
        const name = await nameOf(socket, player, request?.name);
        assertHere(socket);
        release(socket, true);
        // Without a choice (an app from before there was one), a short game: one round.
        const length: PublicLength = request?.length === 'full' ? 'full' : 'short';
        const open = lobbies.findOpen(length, player?.userId);
        if (!open) guard.table(networkOf(socket));
        const lobby = open ?? lobbies.create(true, length);
        const seat = player ? lobby.seatOfAccount(player.userId) : null;
        const memberId = seat ?? lobby.join(name, player, request?.theme);
        if (seat && request?.theme !== undefined) lobby.equip(seat, request.theme);
        sit(socket, lobby, memberId);
        giveUpSeat(lobbies, request?.insteadOf, isHere);
        return { code: lobby.code, memberId };
      }),
    );

    // Whether a seat from an earlier visit is still held, without sitting down at it: the app
    // offers "Go back to your game", as in Gur, only then, and the player chooses whether to go back.
    socket.on('peek', (request, reply) =>
      answer(reply, () => {
        let lobby;
        try {
          lobby = lobbies.find(request?.code);
        } catch {
          return { held: false, over: false, waitsMs: null };
        }
        const held = typeof request?.memberId === 'string' && lobby.has(request.memberId);
        return { held, over: held && lobby.over, waitsMs: held ? lobby.waitsFor(request.memberId) : null };
      }),
    );

    socket.on('rejoin', (request, reply) =>
      answer(reply, () => {
        const lobby = lobbyOfSeat(lobbies, request);
        if (socket.data.memberId !== request.memberId) release(socket, true);
        if (request.theme !== undefined) lobby.equip(request.memberId, request.theme);
        sit(socket, lobby, request.memberId);
      }),
    );

    socket.on('settings', (request, reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.setSettings(memberId, request ?? {});
      }),
    );

    socket.on('team', (request, reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.setTeam(memberId, request?.chatId, request?.team);
      }),
    );

    socket.on('start', (reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.start(memberId);
      }),
    );

    socket.on('play', (request, reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.play(memberId, request?.card);
      }),
    );

    socket.on('showHidden', (reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.showHidden(memberId);
      }),
    );

    socket.on('next', (reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.next(memberId);
      }),
    );

    socket.on('rematch', (reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.rematch(memberId);
      }),
    );

    socket.on('leave', (reply) => answer(reply, () => release(socket, true)));

    // Leave, in the middle of a game: the seat waits for them a while (../away.ts), and they may come back to it.
    socket.on('stepAway', (reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        socket.data.code = undefined;
        socket.data.memberId = undefined;
        void socket.leave(room(memberId));
        // Still at the table from another tab or device: only this one went.
        return { held: isHere(memberId) || lobby.stepAway(memberId) };
      }),
    );

    socket.on('leftChoice', (request, reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.leftChoice(memberId, request?.choice);
      }),
    );

    socket.on('equip', (request, reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.equip(memberId, request?.theme);
        dress(lobby, memberId); // what they use may have changed in the shop
      }),
    );

    socket.on('say', (request, reply) =>
      answer(reply, async () => {
        const { lobby, memberId } = seatOf(socket);
        const text = await clean(lobby.checkSay(memberId, request?.text));
        // Cleaning took a moment: the lobby or the player may be gone.
        const { lobby: still, memberId: same } = seatOf(socket);
        if (still !== lobby || same !== memberId || !lobby.has(memberId))
          throw new LobbyError('You are not in a lobby');
        const line = lobby.say(memberId, text);
        for (const id of lobby.memberIds()) io.to(room(id)).emit('chat', { lines: [line] });
      }),
    );

    socket.on('report', (request, reply) =>
      answer(reply, async () => {
        const { lobby } = seatOf(socket);
        const reporter = await identify(socket, request?.token);
        if (!reporter) throw new LobbyError('Sign in to report a player. You can mute them instead');
        const target = lobby.chatAuthor(String(request?.chatId ?? ''));
        if (!target.account)
          throw new LobbyError('Only players who signed in can be reported. You can mute them instead');
        if (target.account.userId === reporter.userId) throw new LobbyError('You cannot report yourself');
        if (!config.reportPlayer) throw new LobbyError('Reporting is not available right now');
        const note = typeof request?.note === 'string' ? request.note.trim().slice(0, 500) : '';
        const status = await config.reportPlayer(
          request.token as string,
          target.account.userId,
          String(request?.why ?? ''),
          note,
          target.said,
        );
        if (status === 'invalid') throw new LobbyError('Choose a reason, and keep the note under 500 characters');
        if (status === 'too_many')
          throw new LobbyError('You have sent a lot of reports today. Try again tomorrow, or write to us');
        if (status !== 'sent') throw new LobbyError('The report could not be sent. Please try again');
        if (request?.alsoBlock && config.blockPlayer)
          await config.blockPlayer(request.token as string, target.account.userId);
      }),
    );

    // As in Gur: anyone at a friends table who is signed in invites their friends, before the game.
    socket.on('invite', (request, reply) =>
      answer(reply, async () => {
        const userId = request?.userId;
        if (typeof userId !== 'string' || !ACCOUNT_ID.test(userId)) throw new LobbyError('That player does not exist');
        const { lobby, memberId } = seatOf(socket);
        if (!config.invitations) throw new LobbyError('You can only invite your friends');
        return config.invitations.send({
          game: 'pishpirik',
          code: lobby.code,
          userId,
          token: request?.token,
          identify: (token) => identify(socket, token),
          check: () => lobby.checkInvite(memberId, userId),
        });
      }),
    );

    socket.on('disconnect', () => release(socket, false));
  });

  const sweeper = setInterval(() => lobbies.sweep(), config.sweepEveryMs ?? 60_000);
  sweeper.unref();

  return {
    lobbies,
    dispose: () => {
      clearInterval(sweeper);
      lobbies.dispose();
    },
  };
}
