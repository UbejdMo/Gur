/**
 * Keeps one visitor from wearing the server out, or from trying lobby codes until one fits. Both
 * games' servers ask it (./server.ts, ./pishpirik/server.ts). The limits are far above what the app
 * ever does, and what is counted is forgotten again by itself; nothing is written down.
 *
 * Some limits are for one connection, some for one network address. Phone companies put many phones
 * behind one address, so those for an address leave room for a good many players.
 */
import { isIPv6 } from 'node:net';
import type { IncomingHttpHeaders } from 'node:http';
import { LobbyError } from './lobby';

export interface Limit {
  /** How many at once... */
  burst: number;
  /** ...and how many come back a second. */
  perSecond: number;
}

export interface Limits {
  /** Requests of one connection. */
  requests: Limit;
  /** Lobby codes of one address that fit no lobby. */
  wrongCodes: Limit;
  /** New lobbies and public tables of one address. */
  tables: Limit;
  /** Sign-ins and names of one address to check: each asks the accounts' database. */
  checks: Limit;
  /** Connections open at the same time, of one address and altogether. */
  connectionsPerAddress: number;
  connections: number;
}

export const LIMITS: Limits = {
  requests: { burst: 60, perSecond: 10 },
  // There are 28 million codes: at this pace even the first thousand would take most of a day.
  wrongCodes: { burst: 20, perSecond: 1 / 60 },
  tables: { burst: 40, perSecond: 1 / 10 },
  checks: { burst: 120, perSecond: 2 },
  connectionsPerAddress: 150,
  connections: 3_000,
};

/** A connection whose requests were refused this many times over is closed. */
const REFUSED_TOO_OFTEN = 100;

/** What is left for each key of what may be used at once; it fills up again with time. */
export class Allowance {
  private readonly left = new Map<string, { n: number; at: number }>();

  constructor(
    private readonly limit: Limit,
    private readonly now: () => number,
  ) {}

  /** Whether there is some left for this key, without using it. */
  has(key: string): boolean {
    return this.level(key) >= 1;
  }

  /** Uses one; false when there is none left. */
  take(key: string): boolean {
    const n = this.level(key);
    if (n < 1) return false;
    this.left.set(key, { n: n - 1, at: this.now() });
    return true;
  }

  /** Forgets the keys that have everything again. */
  sweep(): void {
    for (const key of [...this.left.keys()]) if (this.level(key) >= this.limit.burst) this.left.delete(key);
  }

  forget(key: string): void {
    this.left.delete(key);
  }

  get size(): number {
    return this.left.size;
  }

  private level(key: string): number {
    const known = this.left.get(key);
    if (!known) return this.limit.burst;
    return Math.min(this.limit.burst, known.n + ((this.now() - known.at) / 1000) * this.limit.perSecond);
  }
}

/** An address as one network: an IPv6 household has billions of addresses that share the first half. */
export function networkOf(address: string): string {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!isIPv6(plain)) return plain;
  const [head = '', tail] = plain.split('%')[0]!.toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const middle = tail === undefined ? [] : Array<string>(Math.max(0, 8 - start.length - end.length)).fill('0');
  return [...start, ...middle, ...end]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}

/** The part of a Socket.IO connection the guard needs. */
interface Watched {
  id: string;
  handshake: { headers: IncomingHttpHeaders; address: string };
  use: (check: (packet: unknown[], next: () => void) => void) => unknown;
  on: (event: 'disconnect', listener: () => void) => unknown;
  disconnect: (close?: boolean) => unknown;
}

export class Guard {
  private readonly limits: Limits;
  private readonly requests: Allowance;
  private readonly wrongCodes: Allowance;
  private readonly tables: Allowance;
  private readonly checks: Allowance;
  private readonly open = new Map<string, number>();
  private all = 0;

  constructor(
    private readonly options: {
      now: () => number;
      limits?: Partial<Limits>;
      /**
       * The header with the player's own address, when the server stands behind a proxy that always
       * writes it itself. Without one it is the address of whoever connected.
       */
      addressHeader?: string;
    },
  ) {
    this.limits = { ...LIMITS, ...options.limits };
    this.requests = new Allowance(this.limits.requests, options.now);
    this.wrongCodes = new Allowance(this.limits.wrongCodes, options.now);
    this.tables = new Allowance(this.limits.tables, options.now);
    this.checks = new Allowance(this.limits.checks, options.now);
  }

  /** Which network a connection comes from. */
  from(headers: IncomingHttpHeaders, address: string | undefined): string {
    const said = this.options.addressHeader ? headers[this.options.addressHeader] : undefined;
    return networkOf(typeof said === 'string' && said ? said.trim() : (address ?? ''));
  }

  /** Whether one more connection is taken from there. */
  admits(network: string): boolean {
    return this.all < this.limits.connections && (this.open.get(network) ?? 0) < this.limits.connectionsPerAddress;
  }

  /** Counts a connection until the function it returns is called. */
  count(network: string): () => void {
    this.all += 1;
    this.open.set(network, (this.open.get(network) ?? 0) + 1);
    let gone = false;
    return () => {
      if (gone) return;
      gone = true;
      this.all -= 1;
      const left = (this.open.get(network) ?? 1) - 1;
      if (left > 0) this.open.set(network, left);
      else this.open.delete(network);
    };
  }

  /** Watches how many requests a connection sends, and answers those over the limit itself. */
  watch(socket: Watched): void {
    let refused = 0;
    socket.use((packet, next) => {
      if (this.requests.take(socket.id)) return next();
      const reply = packet.at(-1);
      if (typeof reply === 'function') reply({ ok: false, error: 'Too many requests. Wait a moment and try again' });
      refused += 1;
      if (refused >= REFUSED_TOO_OFTEN) socket.disconnect(true);
    });
    socket.on('disconnect', () => this.requests.forget(socket.id));
  }

  /**
   * Looks a lobby up by a code somebody typed. A code that fits none is counted; after too many,
   * no code is looked at for a while.
   */
  byCode<T>(network: string, find: () => T): T {
    if (!this.wrongCodes.has(network)) {
      throw new LobbyError('Too many codes that fit no lobby. Wait a few minutes and try again');
    }
    try {
      return find();
    } catch (e) {
      this.wrongCodes.take(network);
      throw e;
    }
  }

  /** One more lobby or public table is about to be made. */
  table(network: string): void {
    if (!this.tables.take(network)) {
      throw new LobbyError('Too many new tables from your network. Wait a few minutes and try again');
    }
  }

  /** The accounts' database is about to be asked something for a player. */
  check(network: string): void {
    if (!this.checks.take(network)) throw new LobbyError('Too many requests. Wait a moment and try again');
  }

  /** Forgets what no longer matters. */
  sweep(): void {
    for (const allowance of [this.requests, this.wrongCodes, this.tables, this.checks]) allowance.sweep();
  }
}
