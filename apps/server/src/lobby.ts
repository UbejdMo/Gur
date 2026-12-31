/**
 * One lobby: the players waiting together, and their game once it starts.
 *
 * The lobby owns the whole game and is the only thing that changes it. Players send
 * intentions; each is checked against the rules by the engine, and a broken rule comes back
 * as a LobbyError with words for the player. The lobby also owns the clock: it plays the
 * timeout move when a turn runs out, plays for the bots, and starts the next round.
 *
 * Nothing here knows about the network. server.ts connects lobbies to sockets.
 */
import {
  RuleError,
  acceptRestart,
  arrange,
  botTurn,
  close,
  createGame,
  discard,
  draw,
  nextRound,
  playerView,
  timeoutMove,
  turnSeconds,
} from '@gur/engine';
import type { Game, Rng } from '@gur/engine';
import type { ChatLine, GameAction, LobbySettings, LobbyState, OpponentLeft } from './protocol';
import { seatTheme, themeOf } from './cosmetics';
import { AWAY_GRACE_MS, LEFT_ANSWER_MS, leftChoiceOf } from './away';
import { COINS, gurRound, seatLook } from './rewards';
import type { GameReport, PlayerLook } from './rewards';
import type { ThemeId } from './cosmetics';

/** Something a player asked for that the lobby refuses. The message is shown to that player. */
export class LobbyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LobbyError';
  }
}

/** The clock and timers, replaceable in tests. */
export interface Scheduler {
  now: () => number;
  set: (run: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
}

export const realScheduler: Scheduler = {
  now: () => Date.now(),
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface LobbyConfig {
  code: string;
  rng: Rng;
  scheduler: Scheduler;
  /** Makes the secret id each player keeps to get back into the lobby. */
  newId: () => string;
  /** Called after every change, so the new state can be sent to the players. */
  onChange: () => void;
  /** What a game meant for a signed-in player (coins, stats), to be recorded with their account. */
  onReport?: (memberId: string, report: GameReport) => void;
  /** How long a bot takes over its turn: [shortest, longest] in milliseconds. */
  botDelayMs?: readonly [number, number];
  /** How long before the game plays for a player who has left, or whose app dropped, while others wait. */
  awayDelayMs?: number;
  /** How long a player whose app went away during the game has to come back (away.ts). */
  awayGraceMs?: number;
  /** How long the results stay up before the next round starts by itself. */
  nextRoundDelayMs?: number;
  /**
   * A public table ("Play online") for players who chose this about 12-13-1 and how many rounds
   * (1 when not said, as older apps). Without it, a friends' lobby.
   */
  open?: { aceHigh: boolean; rounds?: LobbySettings['rounds'] };
  /** How long a public table waits, once two players are there, for a third and fourth before it starts. */
  matchWaitMs?: number;
}

export const MAX_PLAYERS = 4;
/** The chat: the longest line, how many lines are kept, and how many a player may say in 10 seconds. */
export const MAX_CHAT_LENGTH = 200;
export const CHAT_KEPT = 50;
export const CHAT_PER_10S = 5;
export const MAX_NAME_LENGTH = 16;
/** A public table starts this long after the second player sat down, with the two or three who are there. */
export const MATCH_WAIT_MS = 30_000;
export const DEFAULT_SETTINGS: LobbySettings = { aceHigh: true, rounds: 1, fillWithBots: false };

/** A player whose sign-in the server has checked. */
export interface SignedInPlayer {
  userId: string;
  username: string;
  publicId: string;
  avatarUrl: string | null;
}

interface Member {
  /** Secret: only this player's app knows it. */
  id: string;
  name: string;
  /** Set for players with an account. */
  account?: SignedInPlayer;
  bot: boolean;
  connected: boolean;
  /** Walked away from a game in progress. Their seat stays and the game plays for them. */
  left: boolean;
  /** Names them in the chat; not secret. */
  chatId: string;
  /** The design they chose for the pieces; used for a round only if they are signed in. */
  theme?: ThemeId;
  /** They went from a game that is on (the app closed, or Leave): until when their seat waits for them (away.ts). */
  awayUntil?: number | null;
  /** It was the Leave button: once their seat has waited, they have left for good. */
  leaving?: boolean;
  /** What they use and have earned, from their account (rewards.ts); signed-in players only. */
  look?: PlayerLook | null;
}

export class Lobby {
  readonly code: string;
  /** A public table: no leader and no bots, one match of 1, 3 or 5 rounds, and it starts by itself. */
  readonly isOpen: boolean;
  private members: Member[] = [];
  /** How many games this lobby has dealt, and the round the design below was fixed for. */
  private games = 0;
  private themeFor: string | null = null;
  private roundTheme: ThemeId = 'classic';
  private hostId: string | null = null;
  private settings: LobbySettings = { ...DEFAULT_SETTINGS };
  private game: Game | null = null;

  private turnKey: string | null = null;
  private turnTimer: unknown = null;
  private turnEndsAt: number | null = null;
  private nextRoundTimer: unknown = null;
  private nextRoundAt: number | null = null;
  /** When the last connected player went away; null while somebody is here. */
  private emptySince: number | null;
  /** The chat, newest last, at most CHAT_KEPT lines. */
  private chat: ChatLine[] = [];
  private chatCount = 0;
  /** When each player last spoke, for the limit on how fast they may. */
  private spoke = new Map<string, number[]>();
  /** A public table still waiting: when it starts without waiting for a fourth. Null once that time has passed. */
  private startsAt: number | null = null;
  private waitTimer: unknown = null;
  /** A public table that is waiting: who asked to start now (member ids). */
  private readonly startVotes = new Set<string>();
  /** A friends lobby whose match is over: who asked for a rematch (member ids). */
  private readonly rematchVotes = new Set<string>();

  /** The clocks of players whose app went away during the game, by their id. */
  private graceTimers = new Map<string, unknown>();
  /** A two-player game whose other player has gone: who, and whether the one still here ended it. */
  private leftBy: { memberId: string; ended: boolean } | null = null;
  /** Plays on with a bot if the player still here does not answer in time. */
  private answerTimer: unknown = null;
  /** The rounds of this game already paid, and how many real players it started with. */
  private paidRounds = 0;
  private realPlayers = 0;

  private readonly botDelayMs: readonly [number, number];
  private readonly awayDelayMs: number;
  private readonly awayGraceMs: number;
  private readonly nextRoundDelayMs: number;

  constructor(private readonly config: LobbyConfig) {
    this.code = config.code;
    this.botDelayMs = config.botDelayMs ?? [1500, 4000];
    this.awayDelayMs = config.awayDelayMs ?? 1500;
    this.awayGraceMs = config.awayGraceMs ?? AWAY_GRACE_MS;
    this.nextRoundDelayMs = config.nextRoundDelayMs ?? 12_000;
    this.emptySince = config.scheduler.now();
    this.isOpen = config.open !== undefined;
    if (config.open) {
      // No bots online: only people play at a public table.
      this.settings = { aceHigh: config.open.aceHigh, rounds: config.open.rounds ?? 1, fillWithBots: false };
    }
  }

  // ---------- who is here ----------

  /**
   * A new player comes in. Returns their secret id. A signed-in player goes by the name on
   * their profile; a guest by the name they typed.
   */
  join(rawName: string, account?: SignedInPlayer, theme?: unknown): string {
    if (this.game) throw new LobbyError('This game has already started');
    if (this.members.length >= MAX_PLAYERS) throw new LobbyError('This lobby is full');
    const member: Member = {
      id: this.config.newId(),
      name: this.freeName(account ? account.username : cleanName(rawName)),
      account,
      theme: themeOf(theme),
      bot: false,
      connected: true,
      left: false,
      chatId: this.config.newId(),
    };
    this.members.push(member);
    if (!this.isOpen) this.hostId ??= member.id;
    this.settle();
    return member.id;
  }

  // ---------- a public table ----------

  /** Still waiting for players, before the game. */
  get waiting(): boolean {
    return this.game === null;
  }

  /** Whether 12-13-1 is allowed at this table. */
  get aceHigh(): boolean {
    return this.settings.aceHigh;
  }

  /** How many rounds the match has. */
  get rounds(): number {
    return this.settings.rounds;
  }

  /** How many seats are taken. */
  get size(): number {
    return this.members.length;
  }

  /** How many players are here (connected) right now. */
  get here(): number {
    return this.humans().filter((m) => m.connected).length;
  }

  /**
   * After somebody sat down, left, dropped or came back. At a public table that is waiting: four
   * players start at once; with two or three the clock runs, from when the second player came
   * (however long the first waited alone), so a third or fourth can still sit down; with one the
   * clock stops, and starts again when somebody else comes.
   */
  private settle(): void {
    if (this.isOpen && !this.game) {
      if (this.here >= MAX_PLAYERS || this.everyoneAskedToStart()) return this.begin();
      if (this.here >= 2 && this.waitTimer === null) {
        const wait = this.config.matchWaitMs ?? MATCH_WAIT_MS;
        this.startsAt = this.config.scheduler.now() + wait;
        this.waitTimer = this.config.scheduler.set(() => this.waitOver(), wait);
      } else if (this.here < 2) {
        this.clearWaitTimer();
        this.startsAt = null;
      }
    }
    if (this.rematchIfAgreed()) return;
    this.changed();
  }

  /**
   * A friends lobby whose match is over, and everyone still here asked for a rematch: a new
   * match with the same options (12-13-1, the rounds, bots for empty seats), with the players
   * who are here. Anyone not here (gone, or their app closed) is left out of it.
   */
  private rematchIfAgreed(): boolean {
    if (this.isOpen || this.game?.status !== 'matchOver') return false;
    const here = this.humans().filter((m) => m.connected);
    if (here.length === 0 || !here.every((m) => this.rematchVotes.has(m.id))) return false;
    if (here.length < 2 && !this.settings.fillWithBots) return false;
    this.members = here.map((m) => ({ ...m, left: false, awayUntil: null }));
    if (!here.some((m) => m.id === this.hostId)) this.hostId = here[0]!.id;
    this.game = null;
    this.leftBy = null;
    this.begin();
    return true;
  }

  /** Everyone here at a waiting public table (two at least) asked to start now. */
  private everyoneAskedToStart(): boolean {
    const here = this.humans().filter((m) => m.connected);
    return here.length >= 2 && here.every((m) => this.startVotes.has(m.id));
  }

  /** The time at a public table is up: the two or three players who are here play. */
  private waitOver(): void {
    this.waitTimer = null;
    if (this.game) return;
    if (this.here >= 2) return this.begin();
    this.startsAt = null;
    this.changed();
  }

  /**
   * Checks that the player may invite somebody with an account into this lobby now, and
   * returns their own account. Any signed-in player at a friends lobby can, only before the
   * game, and only while there is room. Throws LobbyError with the reason otherwise.
   */
  checkInvite(memberId: string, userId: string): SignedInPlayer {
    // Anyone at a friends lobby may invite, not only its leader; a public table fills by itself.
    const inviter = this.member(memberId);
    if (this.isOpen) throw new LobbyError('This table starts by itself');
    if (!inviter.account) throw new LobbyError('Sign in to invite your friends');
    if (this.game) throw new LobbyError('The game has already started');
    if (inviter.account.userId === userId) throw new LobbyError('You are already in the lobby');
    if (this.seatOfAccount(userId)) throw new LobbyError('Your friend is already in the lobby');
    if (this.members.length >= MAX_PLAYERS) throw new LobbyError('The lobby is full');
    return inviter.account;
  }

  /** The seat a signed-in player already has in this lobby (their secret id), or null. */
  seatOfAccount(userId: string): string | null {
    return this.humans().find((m) => m.account?.userId === userId)?.id ?? null;
  }

  has(memberId: string): boolean {
    return this.members.some((m) => m.id === memberId && !m.bot && !m.left);
  }

  /**
   * How much longer a player who went from the game keeps their seat as if they never did (ms), or
   * null when that is not counting down: they are here, or that time has passed (then the game
   * plays on for them, or the other player chooses, and the seat can still be theirs).
   */
  waitsFor(memberId: string): number | null {
    const until = this.members.find((m) => m.id === memberId)?.awayUntil ?? null;
    return until === null ? null : Math.max(0, until - this.config.scheduler.now());
  }

  /** Whether the match is over, by its end or because the other player went: nothing to go back to. */
  get over(): boolean {
    return this.game?.status === 'matchOver' || this.leftBy?.ended === true;
  }

  /** The player's app connected or dropped. A dropped player keeps their seat. */
  setConnected(memberId: string, connected: boolean): void {
    const member = this.member(memberId);
    if (member.connected === connected) return;
    member.connected = connected;
    if (!connected && this.inGame()) this.startGrace(member);
    if (connected) {
      member.leaving = false;
      this.endGrace(member);
      // Back before the player still here answered: the game carries on as if they never went.
      if (this.leftBy?.memberId === member.id && !this.leftBy.ended) {
        this.leftBy = null;
        this.clearAnswerTimer();
        this.turnKey = null;
      }
      // Both were away, and the other one's time ran out with nobody here to ask: now there is somebody.
      const other = this.members.length === 2 ? this.members.find((m) => m !== member) : undefined;
      if (this.leftBy === null && other && this.isGone(other)) this.gone(other);
    }
    // Back during a turn the game was about to play for them: their own clock starts again.
    const game = this.game;
    if (
      connected &&
      game?.status === 'playing' &&
      this.members[game.round.current] === member &&
      this.turnEndsAt === null
    ) {
      this.turnKey = null;
    }
    this.settle();
  }

  /**
   * The player pressed Leave. In the middle of a game their seat waits for them, as for an app that
   * was closed (away.ts); if they do not come back meanwhile, they have left for good. Before a
   * game, and once it is over, they leave at once. Returns whether their seat is still held.
   */
  stepAway(memberId: string): boolean {
    const member = this.member(memberId);
    if (!this.inGame()) {
      this.leave(memberId);
      return false;
    }
    member.leaving = true;
    this.setConnected(memberId, false);
    return true;
  }

  /** The player goes for good. Before the game their place is freed; during it the game plays on for them. */
  leave(memberId: string): void {
    const member = this.member(memberId);
    if (this.game) {
      // If it was their turn, the game should not wait out their clock.
      if (this.game.round.current === this.members.indexOf(member)) this.turnKey = null;
      member.left = true;
      member.connected = false;
      this.endGrace(member);
      // In a two-player game, the other player is asked now.
      this.gone(member);
    } else {
      this.members = this.members.filter((m) => m !== member);
    }
    if (this.hostId === memberId) this.hostId = this.humans()[0]?.id ?? null;
    this.startVotes.delete(memberId);
    this.rematchVotes.delete(memberId);
    this.settle();
  }

  /** Nobody is left who could come back: the lobby can be thrown away. */
  get abandoned(): boolean {
    return this.humans().length === 0;
  }

  /** How long the lobby has had no connected player, in milliseconds. */
  emptyFor(): number {
    return this.emptySince === null ? 0 : this.config.scheduler.now() - this.emptySince;
  }

  /** The secret ids of the players to send state to. */
  memberIds(): string[] {
    return this.humans().map((m) => m.id);
  }

  // ---------- before the game ----------

  setSettings(memberId: string, change: Partial<LobbySettings>): void {
    this.assertHost(memberId);
    if (this.game) throw new LobbyError('The options cannot change during a game');
    const next = { ...this.settings };
    if (change.aceHigh !== undefined) {
      if (typeof change.aceHigh !== 'boolean') throw new LobbyError('That option is not valid');
      next.aceHigh = change.aceHigh;
    }
    if (change.fillWithBots !== undefined) {
      if (typeof change.fillWithBots !== 'boolean') throw new LobbyError('That option is not valid');
      next.fillWithBots = change.fillWithBots;
    }
    if (change.rounds !== undefined) {
      if (![1, 3, 5].includes(change.rounds)) throw new LobbyError('A match has 1, 3 or 5 rounds');
      next.rounds = change.rounds;
    }
    this.settings = next;
    this.changed();
  }

  /**
   * A friends lobby: its leader starts the game. A public table: a player asks to start now,
   * without waiting out the clock; once everyone there has asked (two at least), it starts.
   */
  start(memberId: string): void {
    if (this.isOpen) {
      this.member(memberId);
      if (this.game) throw new LobbyError('This game has already started');
      if (this.here < 2) throw new LobbyError('Wait until somebody else sits down');
      this.startVotes.add(memberId);
      return this.settle();
    }
    this.assertHost(memberId);
    if (this.game) throw new LobbyError('This game has already started');
    this.begin();
  }

  /** Seats the players (and bots) and deals. At a public table, players who are not here lose their seat. */
  private begin(): void {
    this.clearWaitTimer();
    this.startsAt = null;
    this.startVotes.clear();
    this.rematchVotes.clear();
    if (this.isOpen) this.members = this.members.filter((m) => m.connected);
    const seats = [...this.members];
    if (this.settings.fillWithBots) {
      for (let n = 1; seats.length < MAX_PLAYERS; n++) {
        seats.push({
          id: this.config.newId(),
          name: this.freeName(`Bot ${n}`, seats),
          bot: true,
          connected: true,
          left: false,
          chatId: this.config.newId(),
        });
      }
    }
    if (seats.length < 2) throw new LobbyError('You need at least 2 players. Invite a friend, or turn on bots');
    this.members = seats;
    this.games += 1;
    this.paidRounds = 0;
    this.realPlayers = seats.filter((m) => !m.bot).length;
    this.game = createGame(
      { aceHigh: this.settings.aceHigh, rounds: this.settings.rounds },
      seats.map((m) => m.name),
      this.config.rng,
    );
    this.changed();
  }

  // ---------- during the game ----------

  /** A player's move. The engine decides whether it is allowed. */
  act(memberId: string, action: GameAction): void {
    const seat = this.seatOf(memberId);
    this.assertNotWaiting();
    const game = this.playing();
    try {
      this.game = applyAction(game, seat, action, this.config.rng);
    } catch (e) {
      if (e instanceof RuleError) throw new LobbyError(e.message);
      throw e;
    }
    this.changed();
  }

  /** Host only: the next round now, or back to the lobby once the match is over. */
  next(memberId: string): void {
    this.assertHost(memberId);
    if (this.leftBy?.ended) {
      // The game ended because the other player went: back to the lobby.
      this.game = null;
      this.leftBy = null;
      this.members = this.humans().map((m) => ({ ...m, left: false, awayUntil: null }));
      this.changed();
      return;
    }
    this.assertNotWaiting();
    if (!this.game || this.game.status === 'playing') throw new LobbyError('The round is still being played');
    if (this.game.status === 'roundOver') {
      this.game = nextRound(this.game, this.config.rng);
    } else {
      // The leader takes everyone back to the lobby (to change the options): no rematch now.
      this.game = null;
      this.members = this.humans().map((m) => ({ ...m, left: false }));
      this.rematchVotes.clear();
    }
    this.changed();
  }

  /**
   * A friends lobby whose match is over: the player would play again, with the same options.
   * Once everyone still here has asked, a new match starts (see `rematchIfAgreed`).
   */
  rematch(memberId: string): void {
    this.member(memberId);
    if (this.isOpen) throw new LobbyError('At a public table, play again at a new table');
    if (this.game?.status !== 'matchOver') throw new LobbyError('The match is not over yet');
    if (this.here < 2 && !this.settings.fillWithBots) {
      throw new LobbyError('You need at least 2 players. Invite a friend, or turn on bots');
    }
    this.rematchVotes.add(memberId);
    this.settle();
  }

  // ---------- a player whose app went away (away.ts) ----------

  /** A match is on: being played, or between rounds; not over, and not ended for a player who went. */
  private inGame(): boolean {
    return this.game !== null && !this.over;
  }

  private startGrace(member: Member): void {
    this.endGrace(member);
    member.awayUntil = this.config.scheduler.now() + this.awayGraceMs;
    this.graceTimers.set(
      member.id,
      this.config.scheduler.set(() => {
        this.graceTimers.delete(member.id);
        const away = this.members.find((m) => m.id === member.id);
        if (!away) return;
        away.awayUntil = null;
        if (away.connected || away.bot || away.left) return;
        // They pressed Leave and did not come back: gone for good (also from a game that ended meanwhile).
        if (away.leaving) return this.leave(away.id);
        if (!this.inGame()) return;
        this.gone(away);
        this.changed();
      }, this.awayGraceMs),
    );
  }

  private endGrace(member: Member): void {
    const timer = this.graceTimers.get(member.id);
    if (timer !== undefined) this.config.scheduler.clear(timer);
    this.graceTimers.delete(member.id);
    member.awayUntil = null;
  }

  /** Gone from the table: they left, or their app has been away longer than their seat waited. */
  private isGone(member: Member): boolean {
    return !member.bot && (member.left || (!member.connected && (member.awayUntil ?? null) === null));
  }

  /**
   * A player is gone (away too long, or left). In a two-player game whose other player is here,
   * the game waits for that player's choice; otherwise it plays on for them, at once.
   */
  private gone(member: Member): void {
    const game = this.game;
    // A game that is over asks nobody: it has been won and counted already.
    if (!game || !this.inGame()) return;
    const other = this.members.length === 2 ? this.members.find((m) => m !== member) : undefined;
    if (other && !other.bot && !other.left && other.connected) {
      this.leftBy = { memberId: member.id, ended: false };
      this.clearAnswerTimer();
      this.answerTimer = this.config.scheduler.set(() => {
        this.answerTimer = null;
        if (this.leftBy?.memberId === member.id && !this.leftBy.ended) this.resolve(other, 'bot');
      }, LEFT_ANSWER_MS);
    }
    // With others at the table, their turn is played at once from now on (schedule); with nobody
    // here, it keeps the clock it has.
    const others = this.humans().some((m) => m.connected);
    if (others && game.status === 'playing' && game.round.current === this.members.indexOf(member)) this.turnKey = null;
  }

  /**
   * The player still here answers: 'end' ends the game and they win (a walkover: coins only for playing);
   * 'bot' puts a bot in the empty seat and the game goes on.
   */
  leftChoice(memberId: string, raw: unknown): void {
    const asker = this.member(memberId);
    const choice = leftChoiceOf(raw);
    if (!choice) throw new LobbyError('Choose to end the game or to play on with a bot');
    const asked = this.leftBy;
    if (!asked || asked.ended || asked.memberId === memberId) throw new LobbyError('Nobody has left your game');
    this.resolve(asker, choice);
  }

  private resolve(asker: Member, choice: 'end' | 'bot'): void {
    const asked = this.leftBy;
    if (!asked) return;
    this.clearAnswerTimer();
    const leaver = this.members.find((m) => m.id === asked.memberId)!;
    this.endGrace(leaver);
    if (choice === 'bot') {
      this.report(leaver, { coins: 0, played: 1, won: false, counts: {} });
      leaver.bot = true;
      leaver.left = false;
      leaver.connected = true;
      leaver.account = undefined;
      leaver.look = null;
      this.leftBy = null;
      this.turnKey = null;
    } else {
      // The player who went cannot come back to a game that has ended.
      leaver.left = true;
      leaver.connected = false;
      this.leftBy = { ...asked, ended: true };
      // A walkover pays only for playing: the round under way, no win to count.
      const playing = this.game?.status === 'playing';
      this.report(leaver, { coins: 0, played: 1, won: false, counts: {} });
      this.report(asker, { coins: playing ? COINS.gur.round : 0, played: 1, won: null, counts: {} });
    }
    this.changed();
  }

  /**
   * Pays the rounds that ended since the last change: every round for playing (and closing), and
   * the last one also counts the game as played, won or lost. Only games that started with two
   * real players or more; a player who left gets no coins.
   */
  private pay(): void {
    const game = this.game;
    if (!game) return;
    while (this.paidRounds < game.results.length) {
      const result = game.results[this.paidRounds]!;
      this.paidRounds += 1;
      if (this.realPlayers < 2) continue;
      const ends = game.status === 'matchOver' && this.paidRounds === game.results.length;
      this.members.forEach((m, seat) => {
        const { coins, counts } = gurRound(game, result, seat);
        this.report(m, {
          coins: m.left ? 0 : coins,
          counts,
          played: ends ? 1 : 0,
          won: ends ? game.matchWinners.includes(seat) : null,
        });
      });
    }
  }

  private report(member: Member, report: Omit<GameReport, 'player' | 'game'>): void {
    if (member.bot || !member.account || this.realPlayers < 2) return;
    this.config.onReport?.(member.id, { player: member.account.userId, game: 'gur', ...report });
  }

  /** A signed-in player's look, read from their account (by the server, after they sit down). */
  setLook(memberId: string, look: PlayerLook | null): void {
    const member = this.members.find((m) => m.id === memberId);
    if (!member?.account) return;
    member.look = look;
    this.changed();
  }

  /** The account of a player at this table, if they are signed in. */
  accountOf(memberId: string): SignedInPlayer | undefined {
    return this.members.find((m) => m.id === memberId)?.account;
  }

  private clearAnswerTimer(): void {
    if (this.answerTimer !== null) this.config.scheduler.clear(this.answerTimer);
    this.answerTimer = null;
  }

  private assertNotWaiting(): void {
    if (this.leftBy) throw new LobbyError('Choose first: end the game, or play on with a bot');
  }

  // ---------- the design of the pieces ----------

  /** A player chose a design (an unknown one is Classic). It counts from the next round dealt. */
  equip(memberId: string, theme: unknown): void {
    const member = this.members.find((m) => m.id === memberId);
    if (!member) throw new LobbyError('You are not in this lobby');
    member.theme = themeOf(theme);
  }

  /**
   * The design of the round being played: the starting player's (Classic for a guest or a bot), fixed the first time the
   * round is shown, so a change of mind during the round waits for the next one.
   */
  private theme(): ThemeId {
    if (!this.game) {
      this.themeFor = null;
      return 'classic';
    }
    const round = `${this.games}/${this.game.round.number}`;
    if (this.themeFor !== round) {
      this.themeFor = round;
      this.roundTheme = seatTheme(this.members[this.game.round.starter]);
    }
    return this.roundTheme;
  }

  // ---------- what a player sees ----------

  stateFor(memberId: string): LobbyState {
    const you = this.members.findIndex((m) => m.id === memberId);
    if (you === -1) throw new LobbyError('You are not in this lobby');
    return {
      code: this.code,
      kind: this.isOpen ? 'public' : 'friends',
      startsAt: this.startsAt,
      startVotes: this.isOpen ? this.members.filter((m) => this.startVotes.has(m.id)).map((m) => m.chatId) : undefined,
      rematch: this.isOpen ? undefined : this.members.filter((m) => this.rematchVotes.has(m.id)).map((m) => m.chatId),
      you,
      members: this.members.map((m) => ({
        name: m.name,
        bot: m.bot,
        connected: m.connected && !m.left,
        host: m.id === this.hostId,
        avatarUrl: m.account?.avatarUrl ?? null,
        publicId: m.account?.publicId ?? null,
        chatId: m.chatId,
        awayUntil: m.awayUntil ?? null,
        look: m.account ? seatLook(m.look, 'gur') : null,
      })),
      settings: { ...this.settings },
      game: this.game ? playerView(this.game, you) : null,
      turnEndsAt: this.turnEndsAt,
      nextRoundAt: this.nextRoundAt,
      theme: this.theme(),
      opponentLeft: this.opponentLeft(),
      now: this.config.scheduler.now(),
    };
  }

  private opponentLeft(): OpponentLeft | null {
    const asked = this.leftBy;
    const leaver = asked && this.members.find((m) => m.id === asked.memberId);
    return asked && leaver
      ? { name: leaver.name, chatId: leaver.chatId, ended: asked.ended, forGood: leaver.left }
      : null;
  }

  // ---------- the chat ----------

  /**
   * Checks what a player wants to say, and returns it tidied up: one line, no more than
   * MAX_CHAT_LENGTH characters, at most CHAT_PER_10S lines in 10 seconds. Throws LobbyError.
   */
  checkSay(memberId: string, raw: unknown): string {
    this.member(memberId);
    const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
    if (!text) throw new LobbyError('Type something first');
    if ([...text].length > MAX_CHAT_LENGTH) throw new LobbyError(`Keep it under ${MAX_CHAT_LENGTH} characters`);
    const now = this.config.scheduler.now();
    const recent = (this.spoke.get(memberId) ?? []).filter((at) => at > now - 10_000);
    if (recent.length >= CHAT_PER_10S) throw new LobbyError('Slow down a little');
    return text;
  }

  /** Adds a line to the chat (checked with checkSay first) and returns it. */
  say(memberId: string, text: string): ChatLine {
    const member = this.member(memberId);
    const now = this.config.scheduler.now();
    this.spoke.set(memberId, [...(this.spoke.get(memberId) ?? []).filter((at) => at > now - 10_000), now]);
    const line: ChatLine = {
      id: ++this.chatCount,
      from: member.chatId,
      seat: this.members.indexOf(member),
      name: member.name,
      text,
      at: now,
    };
    this.chat = [...this.chat, line].slice(-CHAT_KEPT);
    return line;
  }

  /** The chat so far, oldest first. */
  chatHistory(): ChatLine[] {
    return [...this.chat];
  }

  /**
   * Who a chat id belongs to, for a report: their account (null for a guest or a bot), and
   * the last 20 things they said here.
   */
  chatAuthor(chatId: string): { account: SignedInPlayer | null; said: string[] } {
    const member = this.members.find((m) => m.chatId === chatId);
    if (!member) throw new LobbyError('That player is not at this table');
    return {
      account: member.account ?? null,
      said: this.chat
        .filter((l) => l.from === chatId)
        .slice(-20)
        .map((l) => l.text),
    };
  }

  /** Stops the clocks. Call before throwing the lobby away. */
  dispose(): void {
    for (const timer of this.graceTimers.values()) this.config.scheduler.clear(timer);
    this.graceTimers.clear();
    this.clearAnswerTimer();
    this.clearTurnTimer();
    this.clearNextRoundTimer();
    this.clearWaitTimer();
  }

  // ---------- the clock ----------

  /** After every change: keep the timers right and tell the players. */
  private changed(): void {
    this.pay();
    const present = this.humans().some((m) => m.connected);
    if (present) this.emptySince = null;
    else this.emptySince ??= this.config.scheduler.now();
    this.schedule();
    this.config.onChange();
  }

  private schedule(): void {
    const game = this.game;
    if (this.leftBy) {
      // Waiting for the player still here to choose (or the game ended): no clocks run.
      this.clearTurnTimer();
      this.clearNextRoundTimer();
      this.turnKey = null;
      return;
    }
    if (!game || game.status !== 'playing') {
      this.clearTurnTimer();
      this.turnKey = null;
    } else {
      // A turn keeps its clock when the player draws or moves tiles: only a new turn restarts it.
      const key = `${game.round.number}:${game.round.turn}:${game.round.current}`;
      if (key !== this.turnKey) {
        this.clearTurnTimer();
        this.turnKey = key;
        const member = this.members[game.round.current]!;
        if (member.bot) {
          const [min, max] = this.botDelayMs;
          this.turnTimer = this.config.scheduler.set(
            () => this.autoPlay(botTurn),
            min + this.config.rng() * (max - min),
          );
        } else if (
          member.left ||
          (!member.connected && (member.awayUntil ?? null) === null && this.humans().some((m) => m.connected))
        ) {
          // Gone (left, or the app away longer than its seat waited) while others are playing: the
          // game plays for them at once rather than making everybody wait out their clock. While
          // their seat still waits for them, their turn runs on the normal clock.
          this.turnTimer = this.config.scheduler.set(() => this.autoPlay(timeoutMove), this.awayDelayMs);
        } else {
          const ms = turnSeconds(game) * 1000;
          this.turnEndsAt = this.config.scheduler.now() + ms;
          this.turnTimer = this.config.scheduler.set(() => this.autoPlay(timeoutMove), ms);
        }
      }
    }

    if (game?.status === 'roundOver') {
      if (this.nextRoundTimer === null) {
        this.nextRoundAt = this.config.scheduler.now() + this.nextRoundDelayMs;
        this.nextRoundTimer = this.config.scheduler.set(() => {
          this.nextRoundTimer = null;
          this.nextRoundAt = null;
          if (this.game?.status !== 'roundOver') return;
          this.game = nextRound(this.game, this.config.rng);
          this.changed();
        }, this.nextRoundDelayMs);
      }
    } else {
      this.clearNextRoundTimer();
    }
  }

  /** A move the game makes itself: a bot's turn, or the timeout move for a player out of time. */
  private autoPlay(move: (game: Game) => Game): void {
    this.turnTimer = null;
    this.turnEndsAt = null;
    if (!this.game || this.game.status !== 'playing') return;
    this.game = move(this.game);
    this.changed();
  }

  private clearTurnTimer(): void {
    if (this.turnTimer !== null) this.config.scheduler.clear(this.turnTimer);
    this.turnTimer = null;
    this.turnEndsAt = null;
  }

  private clearWaitTimer(): void {
    if (this.waitTimer !== null) this.config.scheduler.clear(this.waitTimer);
    this.waitTimer = null;
  }

  private clearNextRoundTimer(): void {
    if (this.nextRoundTimer !== null) this.config.scheduler.clear(this.nextRoundTimer);
    this.nextRoundTimer = null;
    this.nextRoundAt = null;
  }

  // ---------- helpers ----------

  private humans(): Member[] {
    return this.members.filter((m) => !m.bot && !m.left);
  }

  private member(memberId: string): Member {
    const member = this.members.find((m) => m.id === memberId && !m.bot && !m.left);
    if (!member) throw new LobbyError('You are not in this lobby');
    return member;
  }

  private seatOf(memberId: string): number {
    return this.members.indexOf(this.member(memberId));
  }

  private playing(): Game {
    if (!this.game) throw new LobbyError('The game has not started yet');
    return this.game;
  }

  private assertHost(memberId: string): void {
    this.member(memberId);
    if (this.isOpen) throw new LobbyError('This table starts by itself');
    if (memberId !== this.hostId) throw new LobbyError('Only the player who created the lobby can do that');
  }

  /** Two players never share a name: the second "Ana" becomes "Ana 2". */
  private freeName(name: string, taken: readonly Member[] = this.members): string {
    const used = new Set(taken.map((m) => m.name.toLowerCase()));
    if (!used.has(name.toLowerCase())) return name;
    for (let n = 2; ; n++) {
      const candidate = `${name.slice(0, MAX_NAME_LENGTH - 2)} ${n}`;
      if (!used.has(candidate.toLowerCase())) return candidate;
    }
  }
}

/** Trims a name, squeezes its spaces, and cuts it to length. An empty name is refused. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') throw new LobbyError('Please choose a name');
  // Letters, digits, spaces and a few marks from any alphabet; nothing that could pose as markup.
  // A letter typed in two parts ("e" and its dots) is put together first, so it keeps them.
  const allowed = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Cut by whole letters: some take two places in a string.
  const name = [...allowed].slice(0, MAX_NAME_LENGTH).join('').trim();
  if (!name) throw new LobbyError('Please choose a name');
  return name;
}

const isTile = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 106;

/** Checks the shape of what came over the network, then lets the engine apply the rules. */
function applyAction(game: Game, seat: number, action: GameAction, rng: Rng): Game {
  if (typeof action !== 'object' || action === null) throw new LobbyError('That move is not valid');
  switch (action.type) {
    case 'arrange':
      if (!Array.isArray(action.groups) || !action.groups.every((g) => Array.isArray(g) && g.every(isTile))) {
        throw new LobbyError('That move is not valid');
      }
      return arrange(game, seat, action.groups);
    case 'draw':
      if (!['middle', 'discard', 'indicator'].includes(action.source)) throw new LobbyError('That move is not valid');
      return draw(game, seat, action.source);
    case 'discard':
      if (!isTile(action.tile)) throw new LobbyError('That move is not valid');
      return discard(game, seat, action.tile);
    case 'close':
      if (!isTile(action.tile)) throw new LobbyError('That move is not valid');
      return close(game, seat, action.tile);
    case 'acceptRestart':
      return acceptRestart(game, seat, rng);
    default:
      throw new LobbyError('That move is not valid');
  }
}
