/** All the lobbies on this server, found by their code. */
import { randomInt, randomUUID } from 'node:crypto';
import type { Rng } from '@gur/engine';
import { Lobby, LobbyError, MAX_PLAYERS, realScheduler } from './lobby';
import type { LobbyConfig, Scheduler } from './lobby';
import type { LobbySettings } from './protocol';
import type { GameReport } from './rewards';

/**
 * Deals, starting players and lobby codes come from the computer's secure random numbers: unlike
 * with Math.random, what comes next cannot be worked out from what was dealt before.
 */
export const secureRandom: Rng = () => randomInt(2 ** 47) / 2 ** 47;

/** Letters and digits that are hard to mix up when read aloud or typed: no O/0, no I/1/L. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export interface LobbiesConfig {
  rng?: Rng;
  scheduler?: Scheduler;
  /** The most lobbies kept at once; a new one is refused beyond that. */
  maxLobbies?: number;
  /** A lobby with no connected player is thrown away after this long. */
  emptyTtlMs?: number;
  /** Passed on to every lobby (bot speed and other timings). */
  lobby?: Pick<LobbyConfig, 'botDelayMs' | 'awayDelayMs' | 'awayGraceMs' | 'nextRoundDelayMs' | 'matchWaitMs'>;
  /** Called when a lobby changed, so its players can be sent the new state. */
  onChange: (lobby: Lobby) => void;
  /** What a game meant for a signed-in player at a lobby (coins, stats), to be recorded. */
  onReport?: (lobby: Lobby, memberId: string, report: GameReport) => void;
}

/** What players type is forgiving: spaces and lower case are fine. */
export function normalizeCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, '').toUpperCase() : '';
}

export class Lobbies {
  private readonly byCode = new Map<string, Lobby>();
  private readonly rng: Rng;
  private readonly scheduler: Scheduler;
  private readonly maxLobbies: number;
  private readonly emptyTtlMs: number;

  constructor(private readonly config: LobbiesConfig) {
    this.rng = config.rng ?? secureRandom;
    this.scheduler = config.scheduler ?? realScheduler;
    this.maxLobbies = config.maxLobbies ?? 500;
    this.emptyTtlMs = config.emptyTtlMs ?? 10 * 60_000;
  }

  get size(): number {
    return this.byCode.size;
  }

  /** A new lobby; with `open`, a public table for players who made that 12-13-1 choice. */
  create(open?: { aceHigh: boolean; rounds?: LobbySettings['rounds'] }): Lobby {
    this.sweep();
    if (this.byCode.size >= this.maxLobbies)
      throw new LobbyError('The server is full right now. Please try again later');
    const code = this.freeCode();
    const lobby: Lobby = new Lobby({
      ...this.config.lobby,
      code,
      open,
      rng: this.rng,
      scheduler: this.scheduler,
      newId: randomUUID,
      onChange: () => this.changed(lobby),
      onReport: (memberId, report) => this.config.onReport?.(lobby, memberId, report),
    });
    this.byCode.set(code, lobby);
    return lobby;
  }

  find(rawCode: unknown): Lobby {
    const lobby = this.byCode.get(normalizeCode(rawCode));
    if (!lobby) throw new LobbyError('No lobby has that code. Check it and try again');
    return lobby;
  }

  /**
   * A public table for a player who chose this about 12-13-1 and the rounds (1 when not said):
   * the one where this account is already waiting (from another device), or the one with the
   * most players waiting (the oldest of those), or null when no table is waiting. A table where
   * nobody is connected is skipped.
   */
  findOpen(aceHigh: boolean, userId?: string, rounds = 1): Lobby | null {
    let best: Lobby | null = null;
    for (const lobby of this.byCode.values()) {
      if (!lobby.isOpen || !lobby.waiting || lobby.aceHigh !== aceHigh || lobby.rounds !== rounds) continue;
      if (userId && lobby.seatOfAccount(userId)) return lobby;
      if (lobby.size >= MAX_PLAYERS || lobby.here === 0) continue;
      if (!best || lobby.here > best.here) best = lobby;
    }
    return best;
  }

  /** Throws away lobbies everybody left, and lobbies nobody has been connected to for a long time. */
  sweep(): void {
    for (const lobby of [...this.byCode.values()]) {
      if (lobby.abandoned || lobby.emptyFor() >= this.emptyTtlMs) this.remove(lobby);
    }
  }

  /** Stops every lobby's clock: for shutting the server down. */
  dispose(): void {
    for (const lobby of [...this.byCode.values()]) this.remove(lobby);
  }

  private changed(lobby: Lobby): void {
    // A lobby still being built (its first player is joining) is not in the map yet.
    if (!this.byCode.has(lobby.code)) return;
    if (lobby.abandoned) this.remove(lobby);
    else this.config.onChange(lobby);
  }

  private remove(lobby: Lobby): void {
    lobby.dispose();
    this.byCode.delete(lobby.code);
  }

  private freeCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)];
      if (!this.byCode.has(code)) return code;
    }
  }
}
