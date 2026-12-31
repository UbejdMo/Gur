/**
 * What the app and the server say to each other. Types only: the app imports this file for
 * its types and nothing else from the server.
 *
 * The app sends intentions ("I draw from the middle"); the server checks them against the
 * rules and sends every player their own view of the result. A player never receives
 * another player's rack or the order of the middle.
 */
import type { PlayerView, TileId } from '@gur/engine';
import type { ThemeId } from './cosmetics';

export type { ThemeId } from './cosmetics';

export interface LobbySettings {
  /** 12-13-1 allowed. */
  aceHigh: boolean;
  /** How many rounds the match has. */
  rounds: 1 | 3 | 5;
  /** Empty seats are filled with bots when the game starts, up to four players. */
  fillWithBots: boolean;
}

/** One line of the chat at a table, kept by the server while the lobby lasts and nowhere else. */
export interface ChatLine {
  /** Counts up within the lobby. */
  id: number;
  /** Who said it: their `chatId`, so a player can be muted however the seats change. */
  from: string;
  /** Their seat when they said it. */
  seat: number;
  name: string;
  /** Up to 200 characters; an emoji on its own is a reaction. */
  text: string;
  /** When (server clock, milliseconds). */
  at: number;
}

export interface MemberView {
  name: string;
  bot: boolean;
  /** False while a player's app is not connected; the turn timer plays for them meanwhile. */
  connected: boolean;
  /** The player who created the lobby: they choose the options and start the game. */
  host: boolean;
  /** Signed-in players only: their picture and the eight-digit id friends can add them by. */
  avatarUrl: string | null;
  publicId: string | null;
  /** Names the player in the chat (not secret; it is not their key to the lobby). */
  chatId: string;
  /**
   * A player who went from the game (their app closed, the connection lost, or Leave): until when
   * (on the server's clock) their seat waits for them. Null otherwise (and missing from an older server).
   */
  awayUntil?: number | null;
  /**
   * What a signed-in player brings to the table, from their account (never from their app):
   * the avatar, frame and chat bubble everyone sees, their tiles and cards (shown to everyone only
   * at a showcase moment: a Gur close, the end of a Pishpirik game), their title in this game, and
   * #owner. Null for guests and bots (and missing from an older server). Designs are ids of the
   * app's designs; 'classic' is left out.
   */
  look?: SeatLook | null;
}

export interface SeatLook {
  avatar: string | null;
  frame: string | null;
  chat: string | null;
  tiles: string | null;
  cards: string | null;
  /** 'beginner', 'amateur', 'skilled', 'pro', 'expert', 'master' or 'legend'. */
  title: string;
  owner: boolean;
}

/** Coins and honours a finished game brought you (only games with at least two real players). */
export interface RewardNews {
  game: 'gur' | 'pishpirik';
  coins: number;
  /** A title just reached in that game, or null. */
  title: string | null;
  /** Achievements just reached ('gur:mosaic', 'pishpirik:jack', ...). */
  achievements: string[];
}

/**
 * The other player of a two-player game has gone (their app away longer than AWAY_GRACE_MS, or
 * they left): the one still here is asked to end the game and take the win, or play on against a
 * bot in the empty seat (`leftChoice`). The game waits meanwhile; if the player who went comes
 * back first, it carries on as before. `ended`: the one still here chose to end it, and won.
 * `forGood`: the one who went pressed Leave, so they cannot come back any more (missing from an
 * older server).
 */
export interface OpponentLeft {
  name: string;
  chatId: string;
  ended: boolean;
  forGood?: boolean;
}

/** What the player still here chose when the other player of a two-player game has gone. */
export type LeftChoice = 'end' | 'bot';

/** Everything one player sees: the lobby, and their view of the game once it has started. */
export interface LobbyState {
  /** The code friends type in to join. */
  code: string;
  /**
   * 'friends': a lobby somebody created; its leader chooses the options and starts the game.
   * 'public': a table of players who were matched by the server ("Play online"): it has no
   * leader and no bots, plays one match of 1, 3 or 5 rounds, and starts by itself.
   */
  kind: 'friends' | 'public';
  /**
   * A public table that is still waiting with two or three players: when it starts with them,
   * on the server's clock (30 seconds after the second player sat down). Null while a player is
   * alone: the clock starts when somebody else comes.
   */
  startsAt: number | null;
  /**
   * A public table that is waiting: the `chatId`s of the players who asked to start now. Once
   * everyone there has asked (two at least), the game starts without waiting out the clock.
   * Missing for a friends lobby, and from an older server.
   */
  startVotes?: string[];
  /**
   * A friends lobby: the `chatId`s of the players who asked for a rematch once the match is over
   * (empty before). Once everyone still here has asked, a new match starts with the same
   * options. Missing for a public table, and from an older server.
   */
  rematch?: string[];
  /** Your place in `members`. In a game it is also your seat. */
  you: number;
  members: MemberView[];
  settings: LobbySettings;
  /** Null while waiting in the lobby. */
  game: PlayerView | null;
  /** When the current player's time runs out, on the server's clock (milliseconds). Null for bots. */
  turnEndsAt: number | null;
  /** When the next round starts by itself, on the server's clock. Null unless a round just ended. */
  nextRoundAt: number | null;
  /**
   * The design the tiles are drawn in this round, the same for everyone: the starting player's
   * (Classic for a guest or a bot), fixed when the round is dealt. Classic outside a game (and when missing: an older server).
   */
  theme?: ThemeId;
  /** A two-player game whose other player has gone (see OpponentLeft); null otherwise, missing from an older server. */
  opponentLeft?: OpponentLeft | null;
  /** The server's clock when this was sent, so the app can correct for a clock that is off. */
  now: number;
}

export type GameAction =
  | { type: 'arrange'; groups: TileId[][] }
  | { type: 'draw'; source: 'middle' | 'discard' | 'indicator' }
  | { type: 'discard'; tile: TileId }
  | { type: 'close'; tile: TileId }
  | { type: 'acceptRestart' };

/** Every request is answered: it worked, or it didn't and here is why (in words for the player). */
export type Ack<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };
type Reply<T = unknown> = (answer: Ack<T>) => void;

/** A seat at a lobby, by its key (`memberId`, which only its player's app knows). */
export interface SeatKey {
  code: string;
  memberId: string;
}

export interface ClientToServerEvents {
  /**
   * Open a new lobby. `memberId` is your key to this lobby: keep it to get back in after a dropped
   * connection. `insteadOf` (here, and with `join` and `find`): the seat you had before, which is
   * given up for good now, so nobody waits for you there.
   */
  create: (
    request: {
      name: string;
      settings?: Partial<LobbySettings>;
      token?: string | null;
      theme?: string;
      insteadOf?: SeatKey;
    },
    reply: Reply<{ code: string; memberId: string }>,
  ) => void;
  /**
   * `token` is the sign-in token of a player with an account. With it the server uses their
   * profile's name and picture instead of `name`, and puts them back in their own seat if
   * they are already in this lobby (from another device, say).
   */
  join: (
    request: { code: string; name: string; token?: string | null; theme?: string; insteadOf?: SeatKey },
    reply: Reply<{ code: string; memberId: string }>,
  ) => void;
  /**
   * Play online: sits you at a public table with players who made the same choices (12-13-1,
   * and 1, 3 or 5 rounds; one when not said), or at a new one where others will join you.
   * Leaves the lobby you were in.
   */
  find: (
    request: {
      name: string;
      aceHigh: boolean;
      rounds?: number;
      token?: string | null;
      theme?: string;
      insteadOf?: SeatKey;
    },
    reply: Reply<{ code: string; memberId: string }>,
  ) => void;
  /** Come back to your seat: after losing the connection, or after Leave while it still waits for you. */
  rejoin: (request: { code: string; memberId: string; theme?: string }, reply: Reply) => void;
  /**
   * Whether your seat from an earlier visit is still held (`held`), and if its game is over
   * (`over`), without sitting you down at it: the app offers "Go back to your game" only for a
   * held seat whose game is still on, and you choose whether to go back. `waitsMs`: how much
   * longer the seat waits as if you never went (30 seconds, `AWAY_GRACE_MS`), for the
   * button's countdown; null when that is not counting down (after it the seat can still be held).
   */
  peek: (
    request: { code: string; memberId: string },
    reply: Reply<{ held: boolean; over: boolean; waitsMs: number | null }>,
  ) => void;
  /**
   * The design you chose for this game's pieces (a `ThemeId`). It counts from the next round you
   * start or deal; a guest's is not used (Classic).
   */
  equip: (request: { theme: string }, reply: Reply) => void;
  /** Host only, before the game starts. */
  settings: (request: Partial<LobbySettings>, reply: Reply) => void;
  /**
   * A friends lobby: the leader starts the game. A public table: asks to start now (see
   * `startVotes`); it starts once everyone there has asked.
   */
  start: (reply: Reply) => void;
  action: (action: GameAction, reply: Reply) => void;
  /** Host only: start the next round now, or go back to the lobby once the match is over. */
  next: (reply: Reply) => void;
  /**
   * A friends lobby whose match is over: you would play again with the same options. Once
   * everyone still here has asked (`LobbyState.rematch`), a new match starts.
   */
  rematch: (reply: Reply) => void;
  /** Leaves the lobby for good, at any time. */
  leave: (reply: Reply) => void;
  /**
   * Leaves the table with the way back open: in the middle of a game your seat waits for you as if your
   * app had been closed (`AWAY_GRACE_MS`), and only then have you left for good. `held`: whether it
   * waits; false before a game and once it is over, where this is leaving.
   */
  stepAway: (reply: Reply<{ held: boolean }>) => void;
  /** The other player of a two-player game has gone: end the game and win, or play on with a bot. */
  leftChoice: (request: { choice: LeftChoice }, reply: Reply) => void;
  /**
   * A signed-in player says they have the game open, so friends can invite them; `token: null`
   * (signing out) takes that back. Sent again after every reconnect.
   */
  hello: (request: { token: string | null }, reply: Reply) => void;
  /**
   * Anyone at a friends lobby, before the game: invites a friend (their account id, `Person.id`
   * in the app) into your lobby. `token` is yours: the server checks with it that you are
   * friends. The invite lasts `seconds`; until then it cannot be sent again.
   */
  invite: (request: { userId: string; token?: string | null }, reply: Reply<{ seconds: number }>) => void;
  /**
   * Says you just sent a friend (their account id) a message, so their open apps fetch it at
   * once. The message itself goes to the database, not through here. `token` is yours.
   */
  poke: (request: { to: string; token?: string | null }, reply: Reply) => void;
  /** Says something to the table (or the waiting room): up to 200 characters, or one emoji. */
  say: (request: { text: string }, reply: Reply) => void;
  /**
   * Reports a player at your table (their `chatId`) to the game's owner. Both of you must have
   * an account. What they said at the table goes with the report. `token` is yours.
   */
  report: (
    request: { chatId: string; why: string; note?: string; alsoBlock?: boolean; token?: string | null },
    reply: Reply,
  ) => void;
}

/** An invitation into a friend's lobby. */
export interface Invite {
  code: string;
  /** Who invites you. */
  from: { name: string; avatarUrl: string | null };
  /** How long it lasts from now. */
  seconds: number;
}

/** Something new in your conversation with a player (their account id): fetch it. */
export interface News {
  with: string;
}

export interface ServerToClientEvents {
  state: (state: LobbyState) => void;
  invited: (invite: Invite) => void;
  /**
   * An invitation to a friend's Pishpirik table, to join with `join` on `/pishpirik`. Its own
   * event, so an app from before Pishpirik's invites never tries to join it as a Gur lobby.
   */
  pishpirikInvited: (invite: Invite) => void;
  news: (news: News) => void;
  /** New chat lines at your table; `reset` means these are all of them (on joining). */
  chat: (update: { lines: ChatLine[]; reset?: boolean }) => void;
  /** What the game you just played paid you. */
  reward: (news: RewardNews) => void;
}
