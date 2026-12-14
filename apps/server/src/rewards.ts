/**
 * Coins, stats and the look players bring to a table.
 *
 * The lobbies work out what a game means for each signed-in player (a `GameReport`); the server
 * hands it to the database (`record_game`, with the project's secret key), which pays it up to
 * the day's cap and answers with what was added, and tells the player. Only games with at least
 * two real players count; a game against bots pays through the app (a small capped amount).
 */
import type { Game as GurGame, RoundResult } from '@gur/engine';
import type { SeatLook } from './protocol';

export type GameName = 'gur' | 'pishpirik';

/** The coins a game pays (before the day's cap of 400, kept by the database). */
export const COINS = {
  gur: { round: 10, close: 20, double: 15, special: 25 },
  pishpirik: { game: 30, win: 40, pishpirik: 2, jack: 5 },
} as const;

/** What one game means for one signed-in player (record_game in 0009_shop.sql). */
export interface GameReport {
  /** Their account id. */
  player: string;
  game: GameName;
  coins: number;
  /** 1 when this report ends a game for them (it counts as played), else 0. */
  played: 0 | 1;
  /** Won or lost; null when there is no win or loss to count (a round mid-match, the other player left). */
  won: boolean | null;
  /** Added to their stats ("bestInGame" is kept as a highest, not added). */
  counts: Record<string, number>;
}

/** What the database added: shown to the player. */
export interface Reward {
  game: GameName;
  coins: number;
  /** A title just reached, or null. */
  title: string | null;
  achievements: string[];
}

export type Recorder = (report: GameReport) => Promise<Omit<Reward, 'game'> | null>;

/** The coins and stats of one Gur round, for the player in `seat`. */
export function gurRound(game: GurGame, result: RoundResult, seat: number): Pick<GameReport, 'coins' | 'counts'> {
  const closed = result.reason === 'close' && result.winners.includes(seat);
  if (!closed) return { coins: COINS.gur.round, counts: {} };
  const kind = result.closingHand?.kind;
  const special = kind === 'sevenPairs' || kind === 'mosaic';
  const counts: Record<string, number> = { closes: 1 };
  if (result.double) counts.doubles = 1;
  if (kind === 'sevenPairs') counts.sevenPairs = 1;
  if (kind === 'mosaic') counts.mosaics = 1;
  if (game.round.number === result.round && game.round.indicatorTakenBy === seat) counts.indicator = 1;
  return {
    coins:
      COINS.gur.round + COINS.gur.close + (result.double ? COINS.gur.double : 0) + (special ? COINS.gur.special : 0),
    counts,
  };
}

/** What a player did in a Pishpirik game so far. */
export interface PishpirikTally {
  pishpiriks: number;
  jackPishpiriks: number;
  majorities: number;
}

/** The coins and stats of a whole Pishpirik game. */
export function pishpirikGame(tally: PishpirikTally, won: boolean): Pick<GameReport, 'coins' | 'counts'> {
  const c = COINS.pishpirik;
  return {
    coins: c.game + (won ? c.win : 0) + tally.pishpiriks * c.pishpirik + tally.jackPishpiriks * c.jack,
    counts: {
      pishpiriks: tally.pishpiriks,
      jackPishpiriks: tally.jackPishpiriks,
      majorities: tally.majorities,
      bestInGame: tally.pishpiriks + tally.jackPishpiriks,
    },
  };
}

// ---------- the look ----------

/** The kinds of item a player can use (0009_shop.sql). */
export const LOOK_KINDS = ['cards', 'tiles', 'table', 'rack', 'frame', 'chat', 'avatar'] as const;
export type LookKind = (typeof LOOK_KINDS)[number];

/** What a signed-in player uses and has earned, from their public card in the database. */
export interface PlayerLook {
  loadout: Partial<Record<LookKind, string>>;
  owner: boolean;
  titles: Record<GameName, string>;
}

export type LookUp = (publicId: string) => Promise<PlayerLook | null>;

const DESIGN = /^[A-Za-z0-9]{1,40}$/;
const TITLES = ['beginner', 'amateur', 'skilled', 'pro', 'expert', 'master', 'legend'];

/** A player's public card (`player_card`), trimmed to what may be shown; null if it is not one. */
export function lookOf(card: unknown): PlayerLook | null {
  if (!card || typeof card !== 'object') return null;
  const raw = card as { loadout?: unknown; owner?: unknown; games?: Record<string, { title?: unknown } | undefined> };
  const loadout: PlayerLook['loadout'] = {};
  if (raw.loadout && typeof raw.loadout === 'object') {
    for (const kind of LOOK_KINDS) {
      const design = (raw.loadout as Record<string, unknown>)[kind];
      if (typeof design === 'string' && DESIGN.test(design) && design !== 'classic') loadout[kind] = design;
    }
  }
  const title = (game: GameName) => {
    const t = raw.games?.[game]?.title;
    return typeof t === 'string' && TITLES.includes(t) ? t : 'beginner';
  };
  return { loadout, owner: raw.owner === true, titles: { gur: title('gur'), pishpirik: title('pishpirik') } };
}

/** What everyone at a table may see of a player's look in this game (MemberView.look). */
export function seatLook(look: PlayerLook | null | undefined, game: GameName): SeatLook | null {
  if (!look) return null;
  const l = look.loadout;
  return {
    avatar: l.avatar ?? null,
    frame: l.frame ?? null,
    chat: l.chat ?? null,
    tiles: l.tiles ?? null,
    cards: l.cards ?? null,
    title: look.titles[game],
    owner: look.owner,
  };
}
