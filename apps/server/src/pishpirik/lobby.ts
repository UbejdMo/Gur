/**
 * One Pishpirik lobby: the players waiting together, and their game once it starts.
 *
 * It works like Gur's `Lobby` (../lobby.ts) and keeps its habits: the lobby owns the whole game
 * and is the only thing that changes it; players send intentions, `@gur/pishpirik` checks each
 * against the rules, and a broken rule comes back as a LobbyError with words for the player.
 * The lobby owns the clock: it plays for a player whose time runs out (rule 15.2), plays for
 * the bots, and starts the next round.
 *
 * Nothing here knows about the network. ./server.ts connects these lobbies to sockets.
 */
import {
  DEFAULT_SETTINGS as GAME_DEFAULTS,
  MODES,
  RuleError,
  TARGETS,
  TURN_SECONDS,
  botTurn,
  createGame,
  nextRound,
  play,
  playerCountOf,
  playerView,
  showHiddenCards,
  sideOf,
  timeoutMove,
} from '@gur/pishpirik';
import type { CardId, Game, Mode, Rng } from '@gur/pishpirik';
import {
  CHAT_KEPT,
  CHAT_PER_10S,
  LobbyError,
  MATCH_WAIT_MS,
  MAX_CHAT_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  cleanName,
} from '../lobby';
import type { Scheduler, SignedInPlayer } from '../lobby';
import type { ChatLine, OpponentLeft } from '../protocol';
import type { PishpirikLobbySettings, PishpirikLobbyState, PublicLength } from './protocol';
import { seatTheme, themeOf } from '../cosmetics';
import { AWAY_GRACE_MS, LEFT_ANSWER_MS, leftChoiceOf } from '../away';
import { COINS, pishpirikGame, seatLook } from '../rewards';
import type { GameReport, PishpirikTally, PlayerLook } from '../rewards';
import type { ThemeId } from '../cosmetics';

export interface PishpirikLobbyConfig {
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
  /** How long a player whose app went away during the game has to come back (away.ts, rule 15.3). */
  awayGraceMs?: number;
  /** How long after a round ends before the next one starts by itself (the app first leaves the last card on the table for 3 s). */
  nextRoundDelayMs?: number;
  /** A public table ("Play online"), as in Gur: no leader, no bots, it starts by itself. */
  open?: boolean;
  /** A public table: one round ('short', the default) or rounds up to the target ('full'). */
  length?: PublicLength;
  /** How long a public table waits, once two players are there, for a third and fourth before it starts. */
  matchWaitMs?: number;
}

/** At a public table the mode follows from how many sat down: each plays for themselves. */
const PUBLIC_MODES: Record<number, Mode> = { 2: '1v1', 3: 'three', 4: 'four' };

export const DEFAULT_LOBBY_SETTINGS: PishpirikLobbySettings = { ...GAME_DEFAULTS, fillWithBots: false };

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
  /** Their team, for a 2v2 game (rule 1.2): 0 or 1. Teammates sit opposite each other. */
  team: Team;
  /** They went from a game that is on (the app closed, or Leave): until when their seat waits for them (rule 15.3). */
  awayUntil?: number | null;
  /** It was the Leave button: once their seat has waited, they have left for good. */
  leaving?: boolean;
  /** What they use and have earned, from their account (rewards.ts); signed-in players only. */
  look?: PlayerLook | null;
}

type Team = 0 | 1;
/** Players in one team at most: a 2v2 game has two a side. */
const TEAM_SIZE = 2;

export class PishpirikLobby {
  readonly code: string;
  /** A public table: no leader, no bots, and it starts by itself. */
  readonly isOpen: boolean;
  /** One round ('short') or up to the target ('full'). Friends' lobbies always play to the target. */
  readonly length: PublicLength;
  private members: Member[] = [];
  /** How many games this lobby has dealt, and the round the design below was fixed for. */
  private games = 0;
  private themeFor: string | null = null;
  private roundTheme: ThemeId = 'classic';
  private hostId: string | null = null;
  /** A public table whose game is over: who asked for a rematch (member ids). */
  private rematchVotes = new Set<string>();
  /** A public table that is waiting: who asked to start now (member ids), as in Gur. */
  private readonly startVotes = new Set<string>();
  /** Who won the last game here (names): the plis. */
  private plis: string[] = [];
  /** Whether this game's winners have their plis already. */
  private crowned = false;
  private settings: PishpirikLobbySettings = { ...DEFAULT_LOBBY_SETTINGS };
  private game: Game | null = null;

  private turnKey: string | null = null;
  private turnTimer: unknown = null;
  private turnEndsAt: number | null = null;
  private nextRoundTimer: unknown = null;
  private nextRoundAt: number | null = null;
  private waitTimer: unknown = null;
  /** A public table still waiting: when it starts without waiting for a fourth. */
  private startsAt: number | null = null;
  /** When the last connected player went away; null while somebody is here. */
  private emptySince: number | null;
  /** The chat, newest last, at most CHAT_KEPT lines. */
  private chat: ChatLine[] = [];
  private chatCount = 0;
  /** When each player last spoke, for the limit on how fast they may. */
  private spoke = new Map<string, number[]>();

  /** The clocks of players whose app went away during the game, by their id. */
  private graceTimers = new Map<string, unknown>();
  /** A two-player game whose other player has gone: who, and whether the one still here ended it (rule 15.4). */
  private leftBy: { memberId: string; ended: boolean } | null = null;
  /** Plays on with a bot if the player still here does not answer in time. */
  private answerTimer: unknown = null;
  /**
   * For coins and stats: how many real players this game started with, what each seat did (its
   * pishpiriks as they are made, its side's majorities), the last play and round counted, and
   * whether the game has been paid.
   */
  private realPlayers = 0;
  private tally: PishpirikTally[] = [];
  private countedPlay: unknown = null;
  private countedRounds = 0;
  private paid = false;

  private readonly botDelayMs: readonly [number, number];
  private readonly awayDelayMs: number;
  private readonly awayGraceMs: number;
  private readonly nextRoundDelayMs: number;

  constructor(private readonly config: PishpirikLobbyConfig) {
    this.code = config.code;
    this.isOpen = config.open === true;
    this.length = this.isOpen && config.length !== 'full' ? 'short' : 'full';
    this.botDelayMs = config.botDelayMs ?? [1500, 4000];
    this.awayDelayMs = config.awayDelayMs ?? 1500;
    this.awayGraceMs = config.awayGraceMs ?? AWAY_GRACE_MS;
    // The app lets the last card sit on the table for 3 seconds before the results: 12 left for the score.
    this.nextRoundDelayMs = config.nextRoundDelayMs ?? 15_000;
    this.emptySince = config.scheduler.now();
  }

  // ---------- who is here ----------

  /** A new player comes in. Returns their secret id. A signed-in player goes by the name on their profile. */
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
      team: this.smallerTeam(),
    };
    this.members.push(member);
    if (!this.isOpen) this.hostId ??= member.id;
    this.settle();
    return member.id;
  }

  /**
   * Moves a player to a team, before the game. You can move yourself; the host can move anyone.
   * A team holds two players at most.
   */
  setTeam(memberId: string, chatId: unknown, team: unknown): void {
    const mover = this.member(memberId);
    if (this.isOpen) throw new LobbyError('This table starts by itself');
    if (this.game) throw new LobbyError('The options cannot change during a game');
    if (team !== 0 && team !== 1) throw new LobbyError('That option is not valid');
    const player = this.humans().find((m) => m.chatId === chatId);
    if (!player) throw new LobbyError('That player is not at this table');
    if (player !== mover && memberId !== this.hostId) {
      throw new LobbyError('Only the player who created the lobby can do that');
    }
    if (player.team === team) return;
    if (this.humans().filter((m) => m.team === team).length >= TEAM_SIZE) throw new LobbyError('That team is full');
    player.team = team;
    this.changed();
  }

  /** The team a new player joins: the one with fewer players, Team 1 when they are even. */
  private smallerTeam(): Team {
    const inFirst = this.members.filter((m) => m.team === 0).length;
    return inFirst <= this.members.length - inFirst ? 0 : 1;
  }

  // ---------- a public table ----------

  /** Still waiting for players, before the game. */
  get waiting(): boolean {
    return this.game === null;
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
   * After somebody sat down, left, dropped or came back. At a public table that is waiting, as in
   * Gur: four players start at once; with two or three the clock runs, from when the second
   * player came, so a third or fourth can still sit down; with one the clock stops.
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
      }
    }
    this.changed();
  }

  /** Everyone here at a waiting public table (two at least) asked to start now. */
  private everyoneAskedToStart(): boolean {
    const here = this.humans().filter((m) => m.connected);
    return here.length >= 2 && here.every((m) => this.startVotes.has(m.id));
  }

  /** The time at a public table is up: the two or three players who are here play. */
  private waitOver(): void {
    this.waitTimer = null;
    this.startsAt = null;
    if (this.game) return;
    if (this.here >= 2) return this.begin();
    this.changed();
  }

  private clearWaitTimer(): void {
    if (this.waitTimer !== null) this.config.scheduler.clear(this.waitTimer);
    this.waitTimer = null;
    this.startsAt = null;
  }

  /**
   * As in Gur: checks that the player may invite somebody with an account to this table now,
   * and returns their own account. Any signed-in player at a friends table can, before the
   * game, while there is room. Throws LobbyError with the reason otherwise.
   */
  checkInvite(memberId: string, userId: string): SignedInPlayer {
    const inviter = this.member(memberId);
    if (this.isOpen) throw new LobbyError('This table starts by itself');
    if (!inviter.account) throw new LobbyError('Sign in to invite your friends');
    if (this.game) throw new LobbyError('This game has already started');
    if (inviter.account.userId === userId) throw new LobbyError('You are already in the lobby');
    if (this.seatOfAccount(userId)) throw new LobbyError('Your friend is already in the lobby');
    if (this.members.length >= MAX_PLAYERS) throw new LobbyError('This lobby is full');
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

  /** As in Gur: whether the game is over, by its end (a short public game's one round) or because the other player went. */
  get over(): boolean {
    return this.finished || this.leftBy?.ended === true;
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
    this.passHostIfAway();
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
      // In a two-player game, the other player is asked now (rule 15.4).
      this.gone(member);
    } else {
      this.members = this.members.filter((m) => m !== member);
    }
    if (this.hostId === memberId && !this.isOpen) this.hostId = this.humans()[0]?.id ?? null;
    this.rematchVotes.delete(memberId);
    this.startVotes.delete(memberId);
    this.settle();
    // Somebody going can leave a table where everyone who stays has asked for a rematch.
    this.rematchIfAgreed();
  }

  /**
   * A friends' table between games (or at the end of one) whose host's app is closed: the host's
   * part passes to a player who is here, so the others can go back to the table and start again.
   * A host who comes back is an ordinary player then.
   */
  private passHostIfAway(): void {
    if (this.isOpen || (this.game && this.game.status !== 'over')) return;
    const host = this.members.find((m) => m.id === this.hostId);
    if (host?.connected) return;
    const here = this.humans().find((m) => m.connected);
    if (here) this.hostId = here.id;
  }

  // ---------- a rematch at a public table ----------

  /** A public table's game is over: its one round for a short game, the whole game to 121 otherwise. */
  private get finished(): boolean {
    const status = this.game?.status;
    return status === 'over' || (status === 'roundOver' && this.length === 'short');
  }

  /** You would play again with the same players at this public table. */
  rematch(memberId: string): void {
    this.member(memberId);
    if (!this.isOpen) throw new LobbyError('At a friends table, go back to the table to play again');
    if (!this.finished) throw new LobbyError('The game is not over yet');
    this.rematchVotes.add(memberId);
    this.changed();
    this.rematchIfAgreed();
  }

  /**
   * The game is over (the one round of a short public game, or a side past the target): its
   * winners take the plis from whoever had it. A tie shares it.
   */
  private crown(): void {
    const game = this.game;
    if (!game || this.crowned) return;
    const short = game.status === 'roundOver' && this.isOpen && this.length === 'short';
    if (game.status !== 'over' && !short) return;
    this.crowned = true;
    const sides = this.winningSides();
    this.plis = this.members.filter((_, seat) => sides.includes(sideOf(game.settings.mode, seat))).map((m) => m.name);
  }

  /** The sides that won a finished game: of the one round of a short public game, or past the target. */
  private winningSides(): number[] {
    const game = this.game;
    if (!game) return [];
    if (game.status === 'over') return game.winners;
    const totals = game.results.at(-1)?.sides.map((s) => s.total) ?? [];
    const best = Math.max(...totals);
    return totals.flatMap((t, side) => (t === best ? [side] : []));
  }

  /** Everyone still at the table asked (two at least): a new game, the same players, the same table. */
  private rematchIfAgreed(): void {
    if (!this.isOpen || !this.finished) return;
    const here = this.humans().filter((m) => m.connected);
    if (here.length < 2 || !here.every((m) => this.rematchVotes.has(m.id))) return;
    this.game = null;
    this.clearNextRoundTimer();
    this.begin();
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

  setSettings(memberId: string, change: Partial<PishpirikLobbySettings>): void {
    this.assertNotOpen(memberId);
    this.assertHost(memberId);
    if (this.game) throw new LobbyError('The options cannot change during a game');
    if (typeof change !== 'object' || change === null) throw new LobbyError('That option is not valid');
    const next = { ...this.settings };
    if (change.mode !== undefined) {
      if (!MODES.includes(change.mode)) throw new LobbyError('That option is not valid');
      next.mode = change.mode;
    }
    if (change.target !== undefined) {
      if (!TARGETS.includes(change.target)) throw new LobbyError('That option is not valid');
      next.target = change.target;
    }
    for (const key of ['lastCardPishpirik', 'rrezimi', 'fillWithBots'] as const) {
      if (change[key] === undefined) continue;
      if (typeof change[key] !== 'boolean') throw new LobbyError('That option is not valid');
      next[key] = change[key];
    }
    this.settings = next;
    this.changed();
  }

  /**
   * A friends table: its host starts the game. A public table, as in Gur: a player asks to start
   * now, without waiting out the clock; once everyone there has asked (two at least), it starts.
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
    this.rematchVotes.clear();
    this.startVotes.clear();
    this.crowned = false;
    if (this.isOpen) {
      this.members = this.members.filter((m) => m.connected);
      this.settings = { ...this.settings, mode: PUBLIC_MODES[this.members.length]! };
    }
    const need = playerCountOf(this.settings.mode);
    if (this.members.length > need) throw new LobbyError('Too many players for this mode. Choose a bigger one');
    let bots = 0;
    const bot = (team: Team, taken: readonly Member[]): Member => ({
      id: this.config.newId(),
      name: this.freeName(`Bot ${++bots}`, taken),
      bot: true,
      connected: true,
      left: false,
      chatId: this.config.newId(),
      team,
    });
    let seats: Member[];
    if (this.settings.mode === 'teams') {
      // Teammates sit opposite each other: Team 1 in seats 0 and 2, Team 2 in seats 1 and 3 (rule 1.2).
      const sides = ([0, 1] as const).map((team) => this.members.filter((m) => m.team === team));
      for (const [team, side] of sides.entries()) {
        while (this.settings.fillWithBots && side.length < TEAM_SIZE)
          side.push(bot(team as Team, [...sides[0]!, ...sides[1]!]));
      }
      if (sides.some((side) => side.length < TEAM_SIZE)) {
        throw new LobbyError('Not enough players for this mode. Invite friends, or turn on bots');
      }
      seats = [sides[0]![0]!, sides[1]![0]!, sides[0]![1]!, sides[1]![1]!];
    } else {
      seats = [...this.members];
      while (this.settings.fillWithBots && seats.length < need) seats.push(bot(0, seats));
    }
    if (seats.length < need) throw new LobbyError('Not enough players for this mode. Invite friends, or turn on bots');
    this.members = seats;
    const { fillWithBots: _bots, ...rules } = this.settings;
    this.games += 1;
    this.realPlayers = seats.filter((m) => !m.bot).length;
    this.tally = seats.map(() => ({ pishpiriks: 0, jackPishpiriks: 0, majorities: 0 }));
    this.countedPlay = null;
    this.countedRounds = 0;
    this.paid = false;
    this.game = createGame(
      rules,
      seats.map((m) => m.name),
      this.config.rng,
    );
    this.changed();
  }

  // ---------- during the game ----------

  /** A player plays a card. The engine decides whether it is allowed. */
  play(memberId: string, card: unknown): void {
    const seat = this.seatOf(memberId);
    this.assertNotWaiting();
    const game = this.playing();
    if (!Number.isInteger(card) || (card as number) < 0 || (card as number) > 51) {
      throw new LobbyError('That move is not valid');
    }
    this.rule(() => play(game, seat, card as CardId));
  }

  /** The player who took the hidden cards shows them to everyone (rule 9.3). */
  showHidden(memberId: string): void {
    const seat = this.seatOf(memberId);
    this.assertNotWaiting();
    const game = this.playing();
    this.rule(() => showHiddenCards(game, seat));
  }

  /** Host only: the next round now, or back to the lobby once the game is over. */
  next(memberId: string): void {
    this.assertNotOpen(memberId);
    if (this.leftBy?.ended) {
      // The game ended because the other player went: back to the table.
      this.game = null;
      this.leftBy = null;
      this.members = this.humans().map((m) => ({ ...m, left: false, awayUntil: null }));
      this.passHostIfAway();
      this.changed();
      return;
    }
    this.assertNotWaiting();
    if (!this.game || this.game.status === 'playing') throw new LobbyError('The round is still being played');
    if (this.game.status === 'roundOver') {
      this.assertHost(memberId);
      this.game = nextRound(this.game, this.config.rng);
    } else {
      // Anyone at the table takes everybody back to it: a host who has gone away holds nobody up.
      this.game = null;
      this.members = this.humans().map((m) => ({ ...m, left: false }));
      this.passHostIfAway();
    }
    this.changed();
  }

  // ---------- a player whose app went away (away.ts; rules 15.3 and 15.4) ----------

  /** A game is on: being played, or between rounds; not over, and not ended for a player who went. */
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
   * the game waits for that player's choice (rule 15.4); otherwise it plays on for them, at once.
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
    if (game.status === 'playing' && game.round.current === this.members.indexOf(member)) this.turnKey = null;
  }

  /**
   * The player still here answers (rule 15.4): 'end' ends the game and they win, and wear the plis
   * (a walkover: coins only for playing); 'bot' puts a bot in the empty seat and the game goes on.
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
      this.plis = [asker.name];
      this.crowned = true;
      // A walkover pays only for playing; what was made is still counted, but no win.
      this.paid = true;
      const seat = this.members.indexOf(asker);
      this.report(leaver, { coins: 0, played: 1, won: false, counts: {} });
      this.report(asker, {
        coins: COINS.pishpirik.game,
        played: 1,
        won: null,
        counts: pishpirikGame(this.tally[seat] ?? { pishpiriks: 0, jackPishpiriks: 0, majorities: 0 }, false).counts,
      });
    }
    this.changed();
  }

  /**
   * Counts what happened since the last change: a pishpirik for the player who made it, a
   * majority for each player of the side that took it; and once the game is over (the one round of
   * a short public game, or a side past the target), pays it. Only games that started with two
   * real players or more; a player who left gets no coins.
   */
  private pay(): void {
    const game = this.game;
    if (!game) return;
    const last = game.round.lastPlay;
    if (last && last !== this.countedPlay) {
      const tally = this.tally[last.seat];
      if (tally && last.pishpirik === 'normal') tally.pishpiriks += 1;
      if (tally && last.pishpirik === 'jack') tally.jackPishpiriks += 1;
    }
    this.countedPlay = last;
    while (this.countedRounds < game.results.length) {
      const result = game.results[this.countedRounds]!;
      this.countedRounds += 1;
      this.tally.forEach((tally, seat) => {
        if ((result.sides[sideOf(game.settings.mode, seat)]?.majority ?? 0) > 0) tally.majorities += 1;
      });
    }
    if (this.paid || !this.finished) return;
    this.paid = true;
    const sides = this.winningSides();
    this.members.forEach((m, seat) => {
      const won = sides.includes(sideOf(game.settings.mode, seat));
      const { coins, counts } = pishpirikGame(this.tally[seat]!, won);
      this.report(m, { coins: m.left ? 0 : coins, counts, played: 1, won });
    });
  }

  private report(member: Member, report: Omit<GameReport, 'player' | 'game'>): void {
    if (member.bot || !member.account || this.realPlayers < 2) return;
    this.config.onReport?.(member.id, { player: member.account.userId, game: 'pishpirik', ...report });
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

  private opponentLeft(): OpponentLeft | null {
    const asked = this.leftBy;
    const leaver = asked && this.members.find((m) => m.id === asked.memberId);
    return asked && leaver
      ? { name: leaver.name, chatId: leaver.chatId, ended: asked.ended, forGood: leaver.left }
      : null;
  }

  // ---------- the design of the pieces ----------

  /** A player chose a design (an unknown one is Classic). It counts from the next round dealt. */
  equip(memberId: string, theme: unknown): void {
    const member = this.members.find((m) => m.id === memberId);
    if (!member) throw new LobbyError('You are not in this lobby');
    member.theme = themeOf(theme);
  }

  /**
   * The design of the round being played: the dealer's (Classic for a guest or a bot), fixed the first time the
   * round is shown, so a change of mind during the round waits for the next one.
   */
  private theme(): ThemeId {
    if (!this.game) {
      this.themeFor = null;
      return 'classic';
    }
    const round = `${this.games}/${this.game.roundNumber}`;
    if (this.themeFor !== round) {
      this.themeFor = round;
      this.roundTheme = seatTheme(this.members[this.game.round.dealer]);
    }
    return this.roundTheme;
  }

  // ---------- what a player sees ----------

  stateFor(memberId: string): PishpirikLobbyState {
    const you = this.members.findIndex((m) => m.id === memberId);
    if (you === -1) throw new LobbyError('You are not in this lobby');
    return {
      code: this.code,
      kind: this.isOpen ? 'public' : 'friends',
      length: this.length,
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
        look: m.account ? seatLook(m.look, 'pishpirik') : null,
      })),
      settings: { ...this.settings },
      teams: this.members.map((m) => m.team),
      // Only this player's own view: never another hand, the deck, or hidden cards they may not see.
      game: this.game ? playerView(this.game, you) : null,
      turnEndsAt: this.turnEndsAt,
      nextRoundAt: this.nextRoundAt,
      theme: this.theme(),
      startsAt: this.startsAt,
      startVotes: this.isOpen ? this.members.filter((m) => this.startVotes.has(m.id)).map((m) => m.chatId) : undefined,
      rematch: this.members.filter((m) => this.rematchVotes.has(m.id)).map((m) => m.chatId),
      plis: this.plis,
      opponentLeft: this.opponentLeft(),
      now: this.config.scheduler.now(),
    };
  }

  // ---------- the chat (as in Gur's lobby) ----------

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

  /** Who a chat id belongs to, for a report: their account (null for a guest or a bot), and the last 20 things they said. */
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
    this.crown();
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
      // Waiting for the player still here to choose (or the game ended): no clocks run (rule 15.4).
      this.clearTurnTimer();
      this.clearNextRoundTimer();
      this.turnKey = null;
      return;
    }
    if (!game || game.status !== 'playing') {
      this.clearTurnTimer();
      this.turnKey = null;
    } else {
      // Every card played changes the cards left somewhere: that makes each turn's key new.
      // Showing the hidden cards does not, so it keeps the clock running.
      const { cards, current } = game.round;
      const inHands = cards.hands.reduce((n, h) => n + h.length, 0);
      const key = `${game.roundNumber}:${cards.stock.length}:${inHands}:${current}`;
      if (key !== this.turnKey) {
        this.clearTurnTimer();
        this.turnKey = key;
        const member = this.members[current]!;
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
          // Gone (left, or away longer than their seat waited) while others are playing: the game
          // plays for them at once (rule 15.3), rather than making everybody wait out their clock.
          // While their seat still waits for them, their turn runs on the normal clock.
          this.turnTimer = this.config.scheduler.set(() => this.autoPlay(timeoutMove), this.awayDelayMs);
        } else {
          const ms = TURN_SECONDS * 1000;
          this.turnEndsAt = this.config.scheduler.now() + ms;
          this.turnTimer = this.config.scheduler.set(() => this.autoPlay(timeoutMove), ms);
        }
      }
    }

    // The next round starts by itself, except at a short public table: its one round is the end.
    if (game?.status === 'roundOver' && this.length === 'full') {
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

  /** A move the game makes itself: a bot's turn, or the best card for a player out of time. */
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

  private clearNextRoundTimer(): void {
    if (this.nextRoundTimer !== null) this.config.scheduler.clear(this.nextRoundTimer);
    this.nextRoundTimer = null;
    this.nextRoundAt = null;
  }

  // ---------- helpers ----------

  /** Applies a move with the engine; a broken rule goes back to the player in words. */
  private rule(move: () => Game): void {
    try {
      this.game = move();
    } catch (e) {
      if (e instanceof RuleError) throw new LobbyError(e.message);
      throw e;
    }
    this.changed();
  }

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

  private assertNotOpen(memberId: string): void {
    this.member(memberId);
    if (this.isOpen) throw new LobbyError('This table starts by itself');
  }

  private assertHost(memberId: string): void {
    this.member(memberId);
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
