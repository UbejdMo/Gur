import { cleanLoadout } from './shop';

/**
 * The leaderboards (`leaderboard` in supabase/migrations/0011_leaderboards.sql): each game has its
 * own, of wins this week (since Monday) or of all time, among everyone (the top 50) or among you
 * and your friends. Only games against real players count; the database decides all of it.
 */
export type BoardGame = 'gur' | 'pishpirik';
export type BoardPeriod = 'week' | 'all';
export type BoardScope = 'everyone' | 'friends';

export type BoardRow = {
  /** Players with as many wins share a rank. */
  rank: number;
  publicId: string;
  username: string;
  /** Their Google picture. */
  avatarUrl: string | null;
  /** An avatar from the shop shown instead of the picture, or null. */
  avatar: string | null;
  /** A frame from the shop round the picture, or null. */
  frame: string | null;
  owner: boolean;
  wins: number;
  played: number;
  /** This row is you. */
  you: boolean;
};

export type Board = {
  rows: BoardRow[];
  /** Your own row wherever you are on the board (also below the top 50), or null. */
  you: BoardRow | null;
};

/** What the leaderboards need from the service behind them (Supabase). Tests put a stand-in here. */
export interface LeaderboardBackend {
  board: (game: BoardGame, period: BoardPeriod, scope: BoardScope) => Promise<Board>;
}

const toRow = (raw: unknown): BoardRow | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.publicId !== 'string' || typeof r.username !== 'string') return null;
  // Only designs this app knows; Classic (the Google picture, no frame) for anything else.
  const look = cleanLoadout({ avatar: r.avatar, frame: r.frame });
  return {
    rank: Number(r.rank ?? 0),
    publicId: r.publicId,
    username: r.username,
    avatarUrl: typeof r.avatarUrl === 'string' ? r.avatarUrl : null,
    avatar: look.avatar === 'classic' ? null : look.avatar,
    frame: look.frame === 'classic' ? null : look.frame,
    owner: r.owner === true,
    wins: Number(r.wins ?? 0),
    played: Number(r.played ?? 0),
    you: r.you === true,
  };
};

/** A board as `leaderboard` answers it. */
export function toBoard(raw: unknown): Board {
  const b = (raw ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(b.rows) ? b.rows.map(toRow).filter((r): r is BoardRow => r !== null) : [];
  return { rows, you: toRow(b.you) };
}
