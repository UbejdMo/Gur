/**
 * The leaderboards (supabase/migrations/0011_leaderboards.sql), on a real Postgres (PGlite) with
 * every migration run in order, as in migrations-sql.test.ts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const folder = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
const migration = readdirSync(folder)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => readFileSync(folder + name, 'utf8'))
  .join('\n');
const SUPABASE_STAND_IN = readFileSync(fileURLToPath(new URL('./supabase-stand-in.sql', import.meta.url)), 'utf8');

/** Player ids: 0...0 followed by a number of two hex digits. */
const id = (n: number) => `00000000-0000-0000-0000-0000000000${n.toString(16).padStart(2, '0')}`;
const ANA = id(1);
const BEN = id(2);
const CAN = id(3);
const DEA = id(4);
const ERA = id(5);

type Row = {
  rank: number;
  publicId: string;
  username: string;
  avatarUrl: string | null;
  avatar: string;
  frame: string;
  owner: boolean;
  wins: number;
  played: number;
  you: boolean;
};
type Board = { rows: Row[]; you: Row | null };

let db: PGlite;

/** Runs statements as a signed-in player (or as a visitor when `user` is null). */
async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}; set request.uid = '${user ?? ''}';`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; reset request.uid;`);
  }
}

/** Runs statements as the game server (the project's secret key). */
async function asServer(sql: string, params: unknown[] = []) {
  await db.exec('set role service_role;');
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role;');
  }
}

const signUp = (who: string, name: string) =>
  db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [who, JSON.stringify({ name })]);
const record = (report: object) => asServer('select public.record_game($1)', [JSON.stringify(report)]);
/** A game won (or lost) as the game server reports it. */
const game = (player: string, which: 'gur' | 'pishpirik', won: boolean, counts: object = {}) =>
  record({ player, game: which, coins: 0, played: 1, won, counts });
const board = async (who: string | null, which: string, period: string, scope: string) =>
  ((await as(who, 'select public.leaderboard($1, $2, $3) as b', [which, period, scope])).rows[0] as { b: Board }).b;
const names = (b: Board) => b.rows.map((r) => `${r.rank}. ${r.username} ${r.wins}`);
const befriend = (a: string, b: string, accepted = true) =>
  db.query('insert into public.friendships (requester, addressee, accepted) values ($1, $2, $3)', [a, b, accepted]);
const log = async (who: string) =>
  (
    await db.query<{ game: string; played: number; wins: number; counts: Record<string, number> }>(
      'select game, played, wins, counts from public.game_log where player = $1 order by id',
      [who],
    )
  ).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  await db.exec(migration);
  for (const [who, name] of [
    [ANA, 'Ana'],
    [BEN, 'Ben'],
    [CAN, 'Can'],
    [DEA, 'Dea'],
    [ERA, 'Era'],
  ] as const)
    await signUp(who, name);
});

describe('the game log', () => {
  it('writes what each recorded game changed, but not a round that only paid coins', async () => {
    await game(ANA, 'gur', true, { closes: 1, doubles: 1 });
    await record({ player: ANA, game: 'gur', coins: 10, played: 0, won: null });
    await game(ANA, 'pishpirik', false, { pishpiriks: 2, bestInGame: 2 });
    expect(await log(ANA)).toEqual([
      { game: 'gur', played: 1, wins: 1, counts: { closes: 1, doubles: 1 } },
      // the most in one game is a highest, not something added up
      { game: 'pishpirik', played: 1, wins: 0, counts: { pishpiriks: 2 } },
    ]);
  });

  it('keeps four weeks: older rows go when a new game comes in', async () => {
    await db.query(
      "insert into public.game_log (player, game, played, wins, created_at) values ($1, 'gur', 1, 1, now() - interval '29 days')",
      [ERA],
    );
    expect(await log(ERA)).toHaveLength(1);
    await game(ERA, 'pishpirik', false);
    expect(await log(ERA)).toEqual([{ game: 'pishpirik', played: 1, wins: 0, counts: {} }]);
  });

  it('is closed to players and visitors', async () => {
    await expect(as(ANA, 'select * from public.game_log')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select * from public.game_log')).rejects.toThrow(/permission denied/);
    await expect(as(ANA, "insert into public.game_log (player, game) values ($1, 'gur')", [ANA])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('the leaderboards', () => {
  beforeAll(async () => {
    // Gur: Ben 3 wins in 3 games, Can 3 wins in 5, Ana 1 (from above), Dea none yet.
    for (let i = 0; i < 3; i++) await game(BEN, 'gur', true);
    for (let i = 0; i < 3; i++) await game(CAN, 'gur', true);
    for (let i = 0; i < 2; i++) await game(CAN, 'gur', false);
    await game(DEA, 'gur', false);
    // Dea has a frame and an avatar from the shop, and is one of the owners.
    await db.query(
      "insert into public.loadouts (player, kind, design) values ($1, 'avatar', 'kingOfSpades'), ($1, 'frame', 'emeraldFelt')",
      [DEA],
    );
    await db.query('insert into public.staff (player) values ($1)', [DEA]);
  });

  it('ranks everyone with a win, all time: as many wins share a rank, fewer games first; anyone may look', async () => {
    const all = await board(null, 'gur', 'all', 'everyone');
    expect(names(all)).toEqual(['1. Ben 3', '1. Can 3', '3. Ana 1']);
    expect(all.rows[0]).toMatchObject({ played: 3, you: false, avatar: 'classic', frame: 'classic', owner: false });
    expect(all.rows[0]!.publicId).toMatch(/^\d{8}$/);
    // a visitor has no row of their own
    expect(all.you).toBeNull();
  });

  it('each game has its own board', async () => {
    expect(names(await board(null, 'pishpirik', 'all', 'everyone'))).toEqual([]);
    await game(DEA, 'pishpirik', true);
    expect(names(await board(null, 'pishpirik', 'all', 'everyone'))).toEqual(['1. Dea 1']);
  });

  it('shows your own row, wherever you are; none before your first win', async () => {
    const ana = await board(ANA, 'gur', 'all', 'everyone');
    expect(ana.you).toMatchObject({ rank: 3, username: 'Ana', wins: 1, you: true });
    expect(ana.rows.find((r) => r.username === 'Ana')!.you).toBe(true);
    expect((await board(DEA, 'gur', 'all', 'everyone')).you).toBeNull();
  });

  it("shows a player's shop avatar, frame and #owner", async () => {
    await game(DEA, 'gur', true);
    const row = (await board(null, 'gur', 'all', 'everyone')).rows.find((r) => r.username === 'Dea')!;
    expect(row).toMatchObject({ avatar: 'kingOfSpades', frame: 'emeraldFelt', owner: true, wins: 1, played: 2 });
  });

  it('this week counts only the wins since Monday', async () => {
    // an old win of Ana's, last week (eight days ago is always before this Monday)
    await db.query(
      "insert into public.game_log (player, game, played, wins, created_at) values ($1, 'gur', 1, 1, now() - interval '8 days')",
      [ANA],
    );
    const week = await board(ANA, 'gur', 'week', 'everyone');
    expect(names(week)).toEqual(['1. Ben 3', '1. Can 3', '3. Ana 1', '3. Dea 1']);
    expect(week.you).toMatchObject({ rank: 3, wins: 1, played: 1 });
  });

  it('friends: you and your friends, with wins or not; never strangers or unanswered requests', async () => {
    await befriend(ANA, DEA);
    await befriend(CAN, ANA);
    await befriend(ANA, BEN, false);
    const mine = await board(ANA, 'gur', 'all', 'friends');
    expect(names(mine)).toEqual(['1. Can 3', '2. Ana 1', '2. Dea 1']);
    expect(mine.you).toMatchObject({ username: 'Ana', rank: 2 });
    // Era has no friends and no Gur win: only herself
    expect(names(await board(ERA, 'gur', 'all', 'friends'))).toEqual(['1. Era 0']);
  });

  it('friends only when signed in; an unknown board is refused', async () => {
    await expect(board(null, 'gur', 'all', 'friends')).rejects.toThrow(/Sign in first/);
    await expect(board(ANA, 'chess', 'all', 'everyone')).rejects.toThrow(/Unknown leaderboard/);
    await expect(board(ANA, 'gur', 'month', 'everyone')).rejects.toThrow(/Unknown leaderboard/);
    await expect(board(ANA, 'gur', 'all', 'world')).rejects.toThrow(/Unknown leaderboard/);
  });

  it('shows the top 50, and your own row even below them', async () => {
    // 50 more players with 2 Pishpirik wins each, above Dea's 1
    for (let n = 0; n < 50; n++) {
      const who = id(0x40 + n);
      await signUp(who, `Player${n}`);
      await game(who, 'pishpirik', true);
      await game(who, 'pishpirik', true);
    }
    const dea = await board(DEA, 'pishpirik', 'all', 'everyone');
    expect(dea.rows).toHaveLength(50);
    expect(dea.rows.every((r) => r.wins === 2 && r.rank === 1)).toBe(true);
    expect(dea.you).toMatchObject({ username: 'Dea', rank: 51, wins: 1 });
  });
});
