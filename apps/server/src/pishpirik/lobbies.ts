/** All the Pishpirik lobbies on this server, found by their code. Gur's lobbies are kept apart (../lobbies.ts). */
import { randomUUID } from 'node:crypto';
import type { Rng } from '@gur/pishpirik';
import { CODE_LENGTH, normalizeCode, secureRandom } from '../lobbies';
import { LobbyError, MAX_PLAYERS, realScheduler } from '../lobby';
import type { Scheduler } from '../lobby';
import { PishpirikLobby } from './lobby';
import type { PishpirikLobbyConfig } from './lobby';
import type { PublicLength } from './protocol';
import type { GameReport } from '../rewards';

/** The same easy-to-read letters as Gur's codes: no O/0, no I/1/L. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface PishpirikLobbiesConfig {
  rng?: Rng;
  scheduler?: Scheduler;
  /** The most lobbies kept at once; a new one is refused beyond that. */
  maxLobbies?: number;
  /** A lobby with no connected player is thrown away after this long. */
  emptyTtlMs?: number;
  /** Passed on to every lobby (bot speed and other timings). */
  lobby?: Pick<PishpirikLobbyConfig, 'botDelayMs' | 'awayDelayMs' | 'nextRoundDelayMs' | 'matchWaitMs'>;
  /** A code that is already taken by a lobby of another game (Gur), so the two never share a code. */
  takenElsewhere?: (code: string) => boolean;
  /** Called when a lobby changed, so its players can be sent the new state. */
  onChange: (lobby: PishpirikLobby) => void;
  /** What a game meant for a signed-in player at a lobby (coins, stats), to be recorded. */
  onReport?: (lobby: PishpirikLobby, memberId: string, report: GameReport) => void;
}

export class PishpirikLobbies {
  private readonly byCode = new Map<string, PishpirikLobby>();
  private readonly rng: Rng;
  private readonly scheduler: Scheduler;
  private readonly maxLobbies: number;
  private readonly emptyTtlMs: number;

  constructor(private readonly config: PishpirikLobbiesConfig) {
    this.rng = config.rng ?? secureRandom;
    this.scheduler = config.scheduler ?? realScheduler;
    this.maxLobbies = config.maxLobbies ?? 500;
    this.emptyTtlMs = config.emptyTtlMs ?? 10 * 60_000;
  }

  get size(): number {
    return this.byCode.size;
  }

  has(code: string): boolean {
    return this.byCode.has(code);
  }

  /** A new lobby; with `open`, a public table for anyone ("Play online"), one round or up to the target. */
  create(open = false, length: PublicLength = 'short'): PishpirikLobby {
    this.sweep();
    if (this.byCode.size >= this.maxLobbies)
      throw new LobbyError('The server is full right now. Please try again later');
    const code = this.freeCode();
    const lobby: PishpirikLobby = new PishpirikLobby({
      ...this.config.lobby,
      code,
      open,
      length,
      rng: this.rng,
      scheduler: this.scheduler,
      newId: randomUUID,
      onChange: () => this.changed(lobby),
      onReport: (memberId, report) => this.config.onReport?.(lobby, memberId, report),
    });
    this.byCode.set(code, lobby);
    return lobby;
  }

  find(rawCode: unknown): PishpirikLobby {
    const lobby = this.byCode.get(normalizeCode(rawCode));
    if (!lobby) throw new LobbyError('No lobby has that code. Check it and try again');
    return lobby;
  }

  /**
   * A public table to sit at, as in Gur, among those of the same length: the one where this
   * account is already waiting (from another device), or the one with the most players waiting
   * (the oldest of those), or null when none is waiting. A table where nobody is connected is skipped.
   */
  findOpen(length: PublicLength, userId?: string): PishpirikLobby | null {
    let best: PishpirikLobby | null = null;
    for (const lobby of this.byCode.values()) {
      if (!lobby.isOpen || !lobby.waiting || lobby.length !== length) continue;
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

  private changed(lobby: PishpirikLobby): void {
    // A lobby still being built (its first player is joining) is not in the map yet.
    if (!this.byCode.has(lobby.code)) return;
    if (lobby.abandoned) this.remove(lobby);
    else this.config.onChange(lobby);
  }

  private remove(lobby: PishpirikLobby): void {
    lobby.dispose();
    this.byCode.delete(lobby.code);
  }

  private freeCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)];
      if (!this.byCode.has(code) && !this.config.takenElsewhere?.(code)) return code;
    }
  }
}
