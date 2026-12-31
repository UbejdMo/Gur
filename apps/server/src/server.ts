/**
 * The network side: connects players' apps to lobbies over Socket.IO.
 *
 * Every request is answered with "ok" or with the reason it was refused. After any change
 * to a lobby, each of its players is sent their own state; nobody is ever sent another
 * player's rack.
 */
import { createServer } from 'node:http';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { Socket } from 'socket.io';
import { Lobbies } from './lobbies';
import type { LobbiesConfig } from './lobbies';
import { Guard } from './guard';
import type { Limits } from './guard';
import { LobbyError } from './lobby';
import type { Lobby, SignedInPlayer } from './lobby';
import { guestName } from './names';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from './protocol';
import { assertHere, giveUpSeat, lobbyOfSeat, ownSeat } from './seats';
import { attachPishpirik } from './pishpirik/server';
import { Invitations, userRoom } from './invites';
import type { PishpirikServer } from './pishpirik/server';
import type { GameReport, LookUp, Recorder } from './rewards';

/** Which lobby and which player a connection speaks for, and whose app it is (signed-in players). */
interface Seat {
  code?: string;
  memberId?: string;
  userId?: string;
  /** When this connection last poked, for the limit on pokes. */
  pokes?: number[];
  /** The network it comes from (./guard.ts). */
  network?: string;
}
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, Seat>;

export interface GameServerConfig extends Omit<LobbiesConfig, 'onChange' | 'onReport'> {
  /** Records a game with a player's account (coins, stats); without it games pay nothing. */
  record?: Recorder;
  /** Reads what a signed-in player uses and has earned, to show at the table. */
  lookUp?: LookUp;
  /** Web addresses allowed to connect; "*" (the default) allows any. */
  corsOrigin?: string | string[];
  /** How often abandoned lobbies are cleared out. */
  sweepEveryMs?: number;
  /**
   * Checks a player's sign-in token and returns who they are, or null when it is not valid.
   * Without it the server has no accounts: everybody plays as a guest under the name they type.
   */
  verify?: (token: string) => Promise<SignedInPlayer | null>;
  /**
   * Whether the player whose token this is and the player with account id `userId` are
   * friends. Without it nobody can be invited.
   */
  areFriends?: (token: string, userId: string) => Promise<boolean>;
  /** Stars out the words on the owner's list (Supabase); without it, chat is passed on as typed. */
  starOut?: (text: string) => Promise<string>;
  /** Files a report about a player at a table, with the reporter's token. Answers like `report_table_player`. */
  reportPlayer?: (token: string, userId: string, why: string, note: string, said: string[]) => Promise<string>;
  /** Blocks a player, with the blocker's token. */
  blockPlayer?: (token: string, userId: string) => Promise<void>;
  /** How long an invitation lasts, in milliseconds. */
  inviteMs?: number;
  /** The clock, for invitations and limits (tests set their own). */
  now?: () => number;
  /**
   * The header in which the proxy in front of the server says a player's own address. Only for a
   * proxy that always writes it itself: anybody can send a header (./guard.ts).
   */
  addressHeader?: string;
  /** What one connection and one address may ask for (./guard.ts has the usual ones). */
  limits?: Partial<Limits>;
}

export interface GameServer {
  http: HttpServer;
  lobbies: Lobbies;
  /** Pishpirik's lobbies, on their own namespace (./pishpirik/server.ts). */
  pishpirik: PishpirikServer;
  /** Stops the clocks and closes every connection. */
  close: () => Promise<void>;
}

const room = (memberId: string) => `member:${memberId}`;
const ACCOUNT_ID = /^[0-9a-f-]{36}$/i;
export const INVITE_MS = 10_000;

/**
 * How soon an app that went quiet (a locked phone, no signal) is noticed: the server asks every
 * PING_INTERVAL_MS whether it is still there and gives up PING_TIMEOUT_MS after asking. Only then
 * does its seat start waiting for it (`AWAY_GRACE_MS`, 30 seconds), so this is kept short:
 * Socket.IO's own 25 and 20 seconds let a quiet phone hold up a game for 45 seconds first. An app
 * that closes properly is noticed at once.
 */
export const PING_INTERVAL_MS = 10_000;
export const PING_TIMEOUT_MS = 5_000;
/** At most this many pokes a minute from one connection; more are ignored. */
export const POKES_PER_MINUTE = 30;
/**
 * The most one message to the server may weigh; a connection that sends more is closed. The biggest
 * the app sends is a sign-in token with a few words beside it, a few thousand characters.
 */
export const MAX_MESSAGE_BYTES = 50_000;

export function createGameServer(config: GameServerConfig = {}): GameServer {
  const http = createServer((req, res) => {
    // For the host's health check, and for a person who opens the address in a browser.
    const ok = req.url === '/' || req.url === '/health';
    res.writeHead(ok ? 200 : 404, { 'content-type': 'text/plain; charset=utf-8' });
    // It also says whether signed-in players are checked, so that can be seen from any browser.
    res.end(
      ok
        ? `Gurik game server: ok (${config.verify ? 'accounts on' : 'guests only'}${config.record ? ', coins on' : ''})\n`
        : 'Not found\n',
    );
  });
  const inviteMs = config.inviteMs ?? INVITE_MS;
  const now = config.now ?? Date.now;
  const guard = new Guard({ now, limits: config.limits, addressHeader: config.addressHeader });
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, Seat>(http, {
    cors: { origin: config.corsOrigin ?? '*' },
    // The only way the app has ever connected; the other one Socket.IO offers would be one more thing to guard.
    transports: ['websocket'],
    pingInterval: PING_INTERVAL_MS,
    pingTimeout: PING_TIMEOUT_MS,
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    allowRequest: (req, decide) => decide(null, guard.admits(guard.from(req.headers, req.socket.remoteAddress))),
  });
  io.engine.on('connection', (line: { request: IncomingMessage; on: (event: 'close', done: () => void) => void }) => {
    line.on('close', guard.count(guard.from(line.request.headers, line.request.socket.remoteAddress)));
  });

  /** Sends each player of a lobby their own state. */
  const send = (lobby: Lobby) => {
    for (const id of lobby.memberIds()) io.to(room(id)).emit('state', lobby.stateFor(id));
  };
  /** Reads a signed-in player's look from their account and shows it at the table. */
  const dress = (lobby: Lobby, memberId: string) => {
    const account = lobby.accountOf(memberId);
    if (!account || !config.lookUp) return;
    config.lookUp(account.publicId).then(
      (look) => lobby.setLook(memberId, look),
      () => {},
    );
  };
  /** Records a game with the player's account and tells their open apps what it paid. */
  const onReport = (lobby: Lobby, memberId: string, report: GameReport) => {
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
  const lobbies = new Lobbies({ ...config, onChange: send, onReport });
  /** Invitations into a friend's lobby, Gur's or Pishpirik's (./invites.ts). */
  const invitations = new Invitations(io as unknown as Server, { areFriends: config.areFriends, inviteMs, now });
  // Pishpirik lives on its own namespace, `/pishpirik`: nothing above or below changes for Gur.
  const pishpirik = attachPishpirik(io as unknown as Server, {
    ...config,
    guard,
    invitations,
    takenElsewhere: (code) => {
      try {
        lobbies.find(code);
        return true;
      } catch {
        return false;
      }
    },
  });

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
  const identify = async (socket: GameSocket, token: unknown): Promise<SignedInPlayer | undefined> => {
    if (token === undefined || token === null || token === '' || !config.verify) return undefined;
    guard.check(networkOf(socket));
    const player = typeof token === 'string' && token.length < 5000 ? await config.verify(token) : null;
    if (!player) throw new LobbyError('Your sign-in has expired. Please sign in again');
    return player;
  };

  /** The network a connection comes from (it is found out when it connects). */
  const networkOf = (socket: GameSocket) => socket.data.network ?? '';

  /** The lobby and player this connection speaks for. */
  const seatOf = (socket: GameSocket) => {
    const { code, memberId } = socket.data;
    if (!code || !memberId) throw new LobbyError('You are not in a lobby');
    return { lobby: lobbies.find(code), memberId };
  };

  /** Whether a player is at their table right now, from any tab or device. */
  const isHere = (memberId: string) => (io.sockets.adapter.rooms.get(room(memberId))?.size ?? 0) > 0;

  /** Lets go of the connection's seat. `forGood` is leaving; otherwise the seat is kept for a reconnect. */
  const release = (socket: GameSocket, forGood: boolean) => {
    const { code, memberId } = socket.data;
    socket.data.code = undefined;
    socket.data.memberId = undefined;
    if (!code || !memberId) return;
    void socket.leave(room(memberId));
    let lobby: Lobby;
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

  const sit = (socket: GameSocket, lobby: Lobby, memberId: string) => {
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

  /** The name a guest typed, checked (./names.ts); a signed-in player's comes from their account. */
  const nameOf = async (socket: GameSocket, player: SignedInPlayer | undefined, typed: unknown) => {
    if (player) return '';
    return guestName(typed, (name) => {
      if (config.starOut) guard.check(networkOf(socket));
      return clean(name);
    });
  };

  io.on('connection', (socket: GameSocket) => {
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
        // Someone already in this lobby takes their own seat again: a signed-in player (they opened
        // the game on another device, or lost their key to the lobby), or a guest who typed the code
        // of the lobby they are in.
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
        const aceHigh = request?.aceHigh;
        if (typeof aceHigh !== 'boolean') throw new LobbyError('Choose whether 12-13-1 is allowed');
        // An older app does not say how many rounds: one, as before.
        const rounds = request?.rounds ?? 1;
        if (rounds !== 1 && rounds !== 3 && rounds !== 5) throw new LobbyError('A match has 1, 3 or 5 rounds');
        const player = await identify(socket, request?.token);
        // A guest's name is checked before they leave the table they were at.
        const name = await nameOf(socket, player, request?.name);
        assertHere(socket);
        release(socket, true);
        const open = lobbies.findOpen(aceHigh, player?.userId, rounds);
        if (!open) guard.table(networkOf(socket));
        const lobby = open ?? lobbies.create({ aceHigh, rounds });
        const seat = player ? lobby.seatOfAccount(player.userId) : null;
        const memberId = seat ?? lobby.join(name, player, request?.theme);
        if (seat && request?.theme !== undefined) lobby.equip(seat, request.theme);
        sit(socket, lobby, memberId);
        giveUpSeat(lobbies, request?.insteadOf, isHere);
        return { code: lobby.code, memberId };
      }),
    );

    // Whether a seat from an earlier visit is still held, without sitting down at it: the app
    // offers "Go back to your game" only then, and the player chooses whether to go back.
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

    socket.on('start', (reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.start(memberId);
      }),
    );

    socket.on('action', (action, reply) =>
      answer(reply, () => {
        const { lobby, memberId } = seatOf(socket);
        lobby.act(memberId, action);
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

    // Leave, in the middle of a game: the seat waits for them a while (./away.ts), and they may come back to it.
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

    socket.on('hello', (request, reply) =>
      answer(reply, async () => {
        const player = request?.token ? await identify(socket, request.token) : undefined;
        if (socket.data.userId) void socket.leave(userRoom(socket.data.userId));
        socket.data.userId = player?.userId;
        if (player) void socket.join(userRoom(player.userId));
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

    socket.on('poke', (request, reply) =>
      answer(reply, async () => {
        const to = request?.to;
        if (typeof to !== 'string' || !ACCOUNT_ID.test(to)) throw new LobbyError('That player does not exist');
        // Counted first: over the limit, a poke does not reach the database either.
        const time = now();
        const recent = (socket.data.pokes ?? []).filter((at) => at > time - 60_000);
        if (recent.length >= POKES_PER_MINUTE) return;
        socket.data.pokes = [...recent, time];
        const player = await identify(socket, request?.token);
        if (!player) throw new LobbyError('Your sign-in has expired. Please sign in again');
        // A poke carries nothing but "look at your conversation with me", and only between friends.
        if (!config.areFriends || !(await config.areFriends(request.token as string, to))) {
          throw new LobbyError('You can only write to your friends');
        }
        io.to(userRoom(to)).emit('news', { with: player.userId });
        // Your own other tabs and devices show what you sent too.
        socket.to(userRoom(player.userId)).emit('news', { with: to });
      }),
    );

    // Anyone in a friends lobby who is signed in invites their friends, before the game.
    socket.on('invite', (request, reply) =>
      answer(reply, async () => {
        const userId = request?.userId;
        if (typeof userId !== 'string' || !ACCOUNT_ID.test(userId)) throw new LobbyError('That player does not exist');
        const { lobby, memberId } = seatOf(socket);
        return invitations.send({
          game: 'gur',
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

  const sweeper = setInterval(() => {
    lobbies.sweep();
    guard.sweep();
  }, config.sweepEveryMs ?? 60_000);
  sweeper.unref();

  return {
    http,
    lobbies,
    pishpirik,
    close: async () => {
      clearInterval(sweeper);
      lobbies.dispose();
      pishpirik.dispose();
      await io.close();
    },
  };
}
