/**
 * What the app and the server say to each other about Pishpirik. Types only: the app imports
 * this file for its types (`@gur/server/pishpirik`) and nothing else from the server.
 *
 * Pishpirik has its own Socket.IO namespace, `/pishpirik`, next to Gur's: its own lobbies and
 * its own events, so nothing Gur's app sends or receives changes. The same rules hold: the app
 * sends intentions ("I play the 7 of spades"), the server checks them with `@gur/pishpirik` and
 * sends every player their own view. A player never receives another player's hand, the order
 * of the deck, or hidden cards they did not take.
 */
import type { ThemeId } from '../cosmetics';
import type { CardId, PlayerView, Settings } from '@gur/pishpirik';
import type { Ack, ChatLine, LeftChoice, MemberView, OpponentLeft, RewardNews, SeatKey, SeatLook } from '../protocol';

export type { Ack, ChatLine, LeftChoice, MemberView, OpponentLeft, RewardNews, SeatLook };

/** The options of a Pishpirik lobby: the game's own settings, and bots for empty seats. */
export interface PishpirikLobbySettings extends Settings {
  /** Empty seats are filled with bots when the game starts, up to the mode's number of players. */
  fillWithBots: boolean;
}

/**
 * How long a public table ("Play online") plays, chosen before looking for players; players are
 * only matched with players who chose the same. 'short': one round, the most points win (what
 * every public table played before the choice). 'full': rounds until a side reaches the target
 * (121), as with friends.
 */
export type PublicLength = 'short' | 'full';

/** Everything one player sees: the lobby, and their view of the game once it has started. */
export interface PishpirikLobbyState {
  /** The code friends type in to join. */
  code: string;
  /**
   * 'friends': a lobby somebody created; its leader chooses the options and starts the game.
   * 'public': a table for anyone ("Play online"): no leader, no bots, one round, it starts by itself.
   */
  kind: 'friends' | 'public';
  /** A public table: one round ('short') or to the target ('full'). A friends' lobby always plays to the target. */
  length: PublicLength;
  /** Your place in `members`. In a game it is also your seat. */
  you: number;
  members: MemberView[];
  settings: PishpirikLobbySettings;
  /** Each member's team for a 2v2 game (0 or 1), in the order of `members`. */
  teams: number[];
  /** Null while waiting in the lobby. */
  game: PlayerView | null;
  /** When the current player's time runs out, on the server's clock (milliseconds). Null for bots. */
  turnEndsAt: number | null;
  /** When the next round starts by itself, on the server's clock. Null unless a round just ended. */
  nextRoundAt: number | null;
  /** A public table still waiting: when it starts with the players who are there. Null otherwise. */
  startsAt: number | null;
  /**
   * As in Gur: a public table that is waiting, the `chatId`s of the players who asked to start
   * now; once everyone there has asked (two at least), it starts. Missing for a friends table
   * and from an older server.
   */
  startVotes?: string[];
  /**
   * A public table whose game is over: the `chatId`s of the players who asked for a rematch. Once
   * everyone still at the table has asked (two at least), a new game starts at the same table.
   * Empty otherwise (and missing from an older server).
   */
  rematch?: string[];
  /**
   * Who won the last game at this table (their names): they wear the plis until someone beats
   * them. It stays through "Back to the table" and a rematch. Missing from an older server.
   */
  plis?: string[];
  /**
   * The design the cards are drawn in this round, the same for everyone: the dealer's (Classic
   * for a guest or a bot), fixed when the round is dealt. Classic outside a game (and when missing: an older server).
   */
  theme?: ThemeId;
  /** A two-player game whose other player has gone (see OpponentLeft, as in Gur); null otherwise, missing from an older server. */
  opponentLeft?: OpponentLeft | null;
  /** The server's clock when this was sent, so the app can correct for a clock that is off. */
  now: number;
}

type Reply<T = unknown> = (answer: Ack<T>) => void;

export interface PishpirikClientToServerEvents {
  /**
   * Open a new lobby. `memberId` is your key to it: keep it to get back in after a dropped connection.
   * `insteadOf` (here, and with `join` and `find`), as in Gur: the seat you had before, given up for good now.
   */
  create: (
    request: {
      name: string;
      settings?: Partial<PishpirikLobbySettings>;
      token?: string | null;
      theme?: string;
      insteadOf?: SeatKey;
    },
    reply: Reply<{ code: string; memberId: string }>,
  ) => void;
  /** Join a friend's lobby by its code. `token` as in Gur: a signed-in player goes by their profile. */
  join: (
    request: { code: string; name: string; token?: string | null; theme?: string; insteadOf?: SeatKey },
    reply: Reply<{ code: string; memberId: string }>,
  ) => void;
  /**
   * Sits you at a public table with whoever else is looking for one and chose the same `length`
   * (or opens a new one). Without `length`, a short game: one round.
   */
  find: (
    request: {
      name: string;
      length?: PublicLength;
      token?: string | null;
      theme?: string;
      insteadOf?: SeatKey;
    },
    reply: Reply<{ code: string; memberId: string }>,
  ) => void;
  /** Come back to your seat: after losing the connection, or after Leave while it still waits for you. */
  rejoin: (request: { code: string; memberId: string; theme?: string }, reply: Reply) => void;
  /**
   * As in Gur: whether your seat from an earlier visit is still held (`held`), and if its game is over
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
  settings: (request: Partial<PishpirikLobbySettings>, reply: Reply) => void;
  /** Moves a player (by `chatId`) to a team, before the game: yourself, or anyone if you are the host. */
  team: (request: { chatId: string; team: number }, reply: Reply) => void;
  /** A friends table: the host starts the game. A public table: asks to start now (see `startVotes`), as in Gur. */
  start: (reply: Reply) => void;
  /** Plays a card from your hand. */
  play: (request: { card: CardId }, reply: Reply) => void;
  /** The player who took the hidden cards shows them to everyone (rule 9.3). */
  showHidden: (reply: Reply) => void;
  /**
   * The next round now (the host only), or back to the lobby once the game is over (anyone at the
   * table, so a host who has gone away never holds the others up).
   */
  next: (reply: Reply) => void;
  /** A public table whose game is over: you would play again with the same players, at the same table. */
  rematch: (reply: Reply) => void;
  /** Leaves the lobby for good, at any time. */
  leave: (reply: Reply) => void;
  /** As in Gur: leaves the table with the way back open for a while, in the middle of a game (`held`). */
  stepAway: (reply: Reply<{ held: boolean }>) => void;
  /** The other player of a two-player game has gone: end the game and win, or play on with a bot. */
  leftChoice: (request: { choice: LeftChoice }, reply: Reply) => void;
  /** Says something to the table: up to 200 characters, or one emoji. */
  say: (request: { text: string }, reply: Reply) => void;
  /** Reports a player at your table (their `chatId`), as in Gur. Both of you must have an account. */
  report: (
    request: { chatId: string; why: string; note?: string; alsoBlock?: boolean; token?: string | null },
    reply: Reply,
  ) => void;
  /**
   * As in Gur: anyone at a friends table, before the game, invites a friend (their account id)
   * who has the game open. `token` is yours. The invite reaches the friend's apps on Gur's
   * namespace as `pishpirikInvited` and lasts `seconds`; until then it cannot be sent again.
   */
  invite: (request: { userId: string; token?: string | null }, reply: Reply<{ seconds: number }>) => void;
}

export interface PishpirikServerToClientEvents {
  state: (state: PishpirikLobbyState) => void;
  /** New chat lines at your table; `reset` means these are all of them (on joining). */
  chat: (update: { lines: ChatLine[]; reset?: boolean }) => void;
  /** What the game you just played paid you. */
  reward: (news: RewardNews) => void;
}
