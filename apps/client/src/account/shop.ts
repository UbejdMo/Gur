import type { Account } from './account';
import { isThemeId } from '@/cosmetics/themes';
import { isAvatarId } from '@/cosmetics/skins';
import type { SeatLook } from '@gur/server/protocol';

/**
 * Coins, the shop and what a player uses, kept with their account (supabase/migrations/
 * 0009_shop.sql): the database decides everything (prices, what you own, what you may use, the
 * coins). Signed out, everything is Classic and the shop can only be looked at.
 *
 * What you use is kept on this device too, so a table is drawn in your designs at once, before
 * the account answers.
 */
export const KINDS = ['cards', 'tiles', 'table', 'rack', 'frame', 'chat', 'avatar'] as const;
export type Kind = (typeof KINDS)[number];
/** What a set holds: everything but an avatar. */
export const SET_KINDS: readonly Kind[] = KINDS.filter((kind) => kind !== 'avatar');
/** A design per kind; 'classic' when nothing is chosen (for the avatar: your own picture). */
export type Loadout = Record<Kind, string>;

export const CLASSIC: Loadout = {
  cards: 'classic',
  tiles: 'classic',
  table: 'classic',
  rack: 'classic',
  frame: 'classic',
  chat: 'classic',
  avatar: 'classic',
};

export type ShopItem = {
  /** '<kind>:<design>', or 'set:<design>' for a whole design. */
  id: string;
  kind: Kind | 'set';
  design: string;
  /** The price: in coins, or in euro cents (for real money). Exactly one is set. */
  coins: number | null;
  euroCents: number | null;
  /** A set: the items it gives. */
  contents: string[] | null;
};

export type GameStats = {
  played: number;
  won: number;
  bestStreak: number;
  /** Gur: closes, doubles, sevenPairs, mosaics, indicator. Pishpirik: pishpiriks, jackPishpiriks, majorities, bestInGame. */
  counts: Record<string, number>;
  title: string;
};

/** What anyone may see of a player: name, picture, #owner, what they use, titles, stats, achievements. */
export type PlayerCard = {
  username: string;
  publicId: string;
  avatarUrl: string | null;
  owner: boolean;
  loadout: Loadout;
  games: { gur: GameStats; pishpirik: GameStats };
  achievements: string[];
};

export type BuyStatus = 'ok' | 'owned' | 'notEnough' | 'notForCoins' | 'unknown' | 'failed';

/** One of today's missions (`my_missions`, 0012_missions.sql): how far you are, and whether its coins are claimed. */
export type Mission = {
  id: string;
  goal: number;
  /** At most the goal. */
  progress: number;
  reward: number;
  claimed: boolean;
};

/** Today's missions, as `my_missions` answers them. */
export function toMissions(raw: unknown): Mission[] {
  const list = (raw as { missions?: unknown } | null)?.missions;
  if (!Array.isArray(list)) return [];
  return list.flatMap((m): Mission[] => {
    if (!m || typeof m !== 'object' || typeof (m as { id?: unknown }).id !== 'string') return [];
    const r = m as Record<string, unknown>;
    return [
      {
        id: r.id as string,
        goal: Number(r.goal ?? 1),
        progress: Number(r.progress ?? 0),
        reward: Number(r.reward ?? 0),
        claimed: r.claimed === true,
      },
    ];
  });
}

/** The daily bonus by day of the streak, as `claim_daily` pays it (0009_shop.sql). */
export const DAILY_COINS = [10, 15, 20, 25, 30, 40, 50] as const;

export type Mine = {
  coins: number;
  owner: boolean;
  owned: string[];
  loadout: Partial<Loadout>;
  dailyStreak: number;
  dailyWaiting: boolean;
  /** Today's bonus, if it is waiting: its day of the streak (1 to 7) and its coins. */
  dailyDay: number;
  dailyNext: number;
};

export type ShopSnapshot = {
  /** 'idle' signed out; 'ready' once your coins and items are here. */
  status: 'idle' | 'loading' | 'ready' | 'failed';
  coins: number;
  owner: boolean;
  owned: readonly string[];
  loadout: Loadout;
  dailyStreak: number;
  dailyWaiting: boolean;
  dailyDay: number;
  dailyNext: number;
  catalogue: readonly ShopItem[];
  /** Your own public card: titles, stats and achievements (null until fetched, or signed out). */
  card: PlayerCard | null;
  /** Today's three missions (null until fetched, or signed out). */
  missions: readonly Mission[] | null;
};

/** What the shop needs from the service behind it (Supabase). Tests put a stand-in here. Each call may fail. */
export interface ShopBackend {
  catalogue: () => Promise<ShopItem[]>;
  mine: () => Promise<Mine>;
  buy: (item: string) => Promise<BuyStatus>;
  use: (kind: Kind, design: string) => Promise<boolean>;
  /** Uses a design for everything in a set, all at once. */
  useSet: (design: string) => Promise<boolean>;
  claimDaily: () => Promise<number>;
  claimPractice: () => Promise<number>;
  card: (publicId: string) => Promise<PlayerCard | null>;
  missions: () => Promise<Mission[]>;
  /** The coins added: 0 when the mission is not done, not today's, or claimed already. */
  claimMission: (id: string) => Promise<number>;
}

const KEY = 'gur.loadout';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Only designs this app knows; anything else is Classic. */
export function cleanLoadout(raw: unknown): Loadout {
  const loadout = { ...CLASSIC };
  if (!raw || typeof raw !== 'object') return loadout;
  for (const kind of KINDS) {
    const design = (raw as Record<string, unknown>)[kind];
    if (kind === 'avatar' ? isAvatarId(design) : isThemeId(design)) loadout[kind] = design as string;
  }
  return loadout;
}

const EMPTY: ShopSnapshot = {
  status: 'idle',
  coins: 0,
  owner: false,
  owned: [],
  loadout: CLASSIC,
  dailyStreak: 0,
  dailyWaiting: false,
  dailyDay: 1,
  dailyNext: 0,
  catalogue: [],
  card: null,
  missions: null,
};

export class Shop {
  private snapshot: ShopSnapshot = EMPTY;
  private readonly listeners = new Set<() => void>();
  private readonly loadoutListeners = new Set<(loadout: Loadout) => void>();
  private who: string | null = null;
  private publicId: string | null = null;
  private settled = false;
  private started = false;
  private asked = 0;

  constructor(
    private readonly account: Account | null,
    private readonly backend: ShopBackend | null,
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): ShopSnapshot => this.snapshot;

  /** Hears every change of what you use (the connections tell the game server). */
  onLoadout(listener: (loadout: Loadout) => void): () => void {
    this.loadoutListeners.add(listener);
    return () => this.loadoutListeners.delete(listener);
  }

  /** Follows the account: your shop while signed in, Classic while signed out. */
  start(): void {
    if (this.started || !this.account) return;
    this.started = true;
    this.account.observe(() => this.follow());
    this.follow();
  }

  private follow(): void {
    const { status, profile } = this.account!.get();
    if (status === 'starting') return;
    const who = status === 'signedIn' ? (profile?.id ?? null) : null;
    if (this.settled && who === this.who) return;
    this.settled = true;
    this.who = who;
    this.publicId = who ? (profile?.publicId ?? null) : null;
    if (!who) {
      this.set({ ...EMPTY, catalogue: this.snapshot.catalogue });
      return;
    }
    // What this device remembers you using, until the account answers.
    try {
      const saved = JSON.parse(storage()?.getItem(KEY) ?? 'null') as { who?: unknown; loadout?: unknown } | null;
      if (saved?.who === who) this.set({ ...this.snapshot, loadout: cleanLoadout(saved.loadout) });
    } catch {
      // a broken entry: Classic until the account answers
    }
    void this.refresh();
  }

  /** Fetches your coins and items (and the catalogue, once) again. */
  async refresh(): Promise<void> {
    if (!this.backend) return;
    const mine = ++this.asked;
    const who = this.who;
    if (this.snapshot.catalogue.length === 0) void this.loadCatalogue();
    if (!who) return;
    if (this.snapshot.status !== 'ready') this.set({ ...this.snapshot, status: 'loading' });
    try {
      const backend = this.backend;
      const [got, card, missions] = await Promise.all([
        backend.mine(),
        this.publicId ? backend.card(this.publicId).catch(() => null) : Promise.resolve(null),
        backend.missions().catch(() => null),
      ]);
      if (mine !== this.asked || who !== this.who) return;
      this.set({
        ...this.snapshot,
        status: 'ready',
        coins: got.coins,
        owner: got.owner,
        owned: got.owned,
        loadout: cleanLoadout({ ...CLASSIC, ...got.loadout }),
        dailyStreak: got.dailyStreak,
        dailyWaiting: got.dailyWaiting,
        dailyDay: got.dailyDay,
        dailyNext: got.dailyNext,
        card: card ?? this.snapshot.card,
        missions: missions ?? this.snapshot.missions,
      });
    } catch {
      if (mine === this.asked && this.snapshot.status !== 'ready') this.set({ ...this.snapshot, status: 'failed' });
    }
  }

  /** The prices: anyone can look, signed in or not. */
  async loadCatalogue(): Promise<void> {
    if (!this.backend) return;
    try {
      const catalogue = await this.backend.catalogue();
      this.set({ ...this.snapshot, catalogue });
    } catch {
      // the shop shows what it can; it asks again next time
    }
  }

  /** Whether you may use a design of a kind (Classic always). */
  owns(kind: Kind, design: string): boolean {
    return design === 'classic' || this.snapshot.owner || this.snapshot.owned.includes(`${kind}:${design}`);
  }

  async buy(item: string): Promise<BuyStatus> {
    if (!this.backend || !this.who) return 'failed';
    let status: BuyStatus;
    try {
      status = await this.backend.buy(item);
    } catch {
      // The answer got lost, but the purchase may have gone through: what you have now says so.
      await this.refresh();
      return this.has(item) ? 'ok' : 'failed';
    }
    await this.refresh();
    return status;
  }

  /** Whether something from the catalogue is yours: an item, or everything in a set. */
  private has(item: string): boolean {
    const contents = this.snapshot.catalogue.find((i) => i.id === item)?.contents;
    return (contents ?? [item]).every((id) => this.snapshot.owned.includes(id));
  }

  /** Uses a design you own; shown at once, saved with your account. False when it is not yours, or was not saved. */
  use(kind: Kind, design: string): Promise<boolean> {
    return this.wear([kind], design, (backend) => backend.use(kind, design));
  }

  /** The same for everything in a set, in one go: closing the game halfway leaves nobody with half of it. */
  useSet(design: string): Promise<boolean> {
    return this.wear(SET_KINDS, design, (backend) => backend.useSet(design));
  }

  private async wear(
    kinds: readonly Kind[],
    design: string,
    save: (backend: ShopBackend) => Promise<boolean>,
  ): Promise<boolean> {
    if (!this.backend || !this.who || !kinds.every((kind) => this.owns(kind, design))) return false;
    const before = this.snapshot.loadout;
    // What was asked for before this tap still has the old design in its answer: no longer wanted.
    if (this.snapshot.status === 'ready') this.asked += 1;
    const pick = (of: (kind: Kind) => string) => Object.fromEntries(kinds.map((kind) => [kind, of(kind)]));
    this.set({ ...this.snapshot, loadout: { ...before, ...pick(() => design) } });
    let ok: boolean;
    try {
      ok = await save(this.backend);
    } catch {
      ok = false;
    }
    if (!ok) {
      this.set({ ...this.snapshot, loadout: { ...this.snapshot.loadout, ...pick((kind) => before[kind]) } });
      // Without an answer it may have been saved after all.
      void this.refresh();
    }
    return ok;
  }

  /** Today's bonus, if it is waiting: the coins added (0 when already taken), or null when there was no answer. */
  async claimDaily(): Promise<number | null> {
    if (!this.snapshot.dailyWaiting) return 0;
    return this.claim((backend) => backend.claimDaily());
  }

  /** Claims one of today's missions once it is done: the coins added (0 when it cannot be claimed), or null. */
  claimMission(id: string): Promise<number | null> {
    return this.claim((backend) => backend.claimMission(id));
  }

  private async claim(ask: (backend: ShopBackend) => Promise<number>): Promise<number | null> {
    if (!this.backend || !this.who) return 0;
    let coins: number | null;
    try {
      coins = await ask(this.backend);
    } catch {
      coins = null;
    }
    // Also without an answer: the coins may be there already.
    await this.refresh();
    return coins;
  }

  /** A game against bots played to the end: a few coins, a few times a day. */
  async claimPractice(): Promise<number> {
    if (!this.backend || !this.who) return 0;
    try {
      const coins = await this.backend.claimPractice();
      if (coins > 0) await this.refresh();
      return coins;
    } catch {
      return 0;
    }
  }

  /** Coins a game just paid (told by the game server): shown at once, then fetched for real. */
  paid(coins: number): void {
    if (this.who && coins > 0) this.set({ ...this.snapshot, coins: this.snapshot.coins + coins });
    void this.refresh();
  }

  /** A player's public card, by their eight-digit id. */
  async card(publicId: string): Promise<PlayerCard | null> {
    if (!this.backend) return null;
    try {
      return await this.backend.card(publicId);
    } catch {
      return null;
    }
  }

  private set(next: ShopSnapshot): void {
    const changedLoadout = KINDS.some((k) => next.loadout[k] !== this.snapshot.loadout[k]);
    this.snapshot = next;
    if (changedLoadout) {
      try {
        if (this.who) storage()?.setItem(KEY, JSON.stringify({ who: this.who, loadout: next.loadout }));
      } catch {
        // storage full or blocked: the account still has it
      }
      for (const listener of [...this.loadoutListeners]) listener(next.loadout);
    }
    for (const listener of [...this.listeners]) listener();
  }
}

/** How many things wait to be claimed: today's bonus, and the missions done but not yet claimed. */
export function waitingToClaim(snapshot: ShopSnapshot): number {
  if (snapshot.status !== 'ready') return 0;
  const daily = snapshot.dailyWaiting && snapshot.dailyNext > 0 ? 1 : 0;
  return daily + (snapshot.missions ?? []).filter((m) => !m.claimed && m.progress >= m.goal).length;
}

/** How you look at a table against bots (online, the game server says it): your avatar, frame, title. */
export function ownLook(snapshot: ShopSnapshot, game: 'gur' | 'pishpirik'): SeatLook | null {
  if (snapshot.status === 'idle') return null;
  const l = snapshot.loadout;
  const design = (kind: Kind) => (l[kind] === 'classic' ? null : l[kind]);
  return {
    avatar: design('avatar'),
    frame: design('frame'),
    chat: design('chat'),
    tiles: design('tiles'),
    cards: design('cards'),
    title: snapshot.card?.games[game].title ?? '',
    owner: snapshot.owner,
  };
}
