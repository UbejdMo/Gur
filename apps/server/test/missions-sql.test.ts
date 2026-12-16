/**
 * The daily missions (supabase/migrations/0012_missions.sql), on a real Postgres (PGlite) with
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

const ANA = '00000000-0000-0000-0000-0000000000a1';
const BEN = '00000000-0000-0000-0000-0000000000b1';
const CAN = '00000000-0000-0000-0000-0000000000c1';

type Mission = { id: string; goal: number; progress: number; reward: number; claimed: boolean };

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
const mine = async (who: string) =>
  ((await as(who, 'select public.my_missions() as m')).rows[0] as { m: { day: string; missions: Mission[] } }).m;
const claim = async (who: string, mission: string) =>
  ((await as(who, 'select public.claim_mission($1) as c', [mission])).rows[0] as { c: number }).c;
const coins = async (who: string) =>
  (
    (await db.query('select coalesce((select coins from public.wallets where player = $1), 0)::int as c', [who]))
      .rows[0] as { c: number }
  ).c;
const missionsOf = async (day: string) =>
  (await db.query<{ id: string; slot: number }>('select id, slot from public.missions_of($1::date)', [day])).rows;

/** Everything any mission could ask for, done today by `who`. */
async function doEverything(who: string) {
  for (let i = 0; i < 3; i++)
    await record({ player: who, game: 'gur', coins: 0, played: 1, won: i < 2, counts: { closes: 1 } });
  for (let i = 0; i < 2; i++)
    await record({
      player: who,
      game: 'pishpirik',
      coins: 0,
      played: 1,
      won: false,
      counts: { pishpiriks: 1, majorities: 1, bestInGame: 1 },
    });
  for (let i = 0; i < 3; i++) await as(who, 'select public.claim_practice()');
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  await db.exec(migration);
  await signUp(ANA, 'Ana');
  await signUp(BEN, 'Ben');
  await signUp(CAN, 'Can');
});

describe('the daily missions', () => {
  it('are three a day, one of each kind, the same for everyone, and change from day to day', async () => {
    const seen = new Set<string>();
    let before = '';
    for (let d = 0; d < 30; d++) {
      const day = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
      const missions = await missionsOf(day);
      expect(missions.map((m) => m.slot)).toEqual([1, 2, 3]);
      const ids = missions.map((m) => m.id).join();
      expect(ids).not.toBe(before);
      before = ids;
      for (const m of missions) seen.add(m.id);
    }
    // in a month every mission has had its day
    expect([...seen].sort()).toEqual(
      ['both', 'bots3', 'closes2', 'gur2', 'majority1', 'pishpirik2', 'pishpiriks1', 'play3', 'win1', 'win2'].sort(),
    );
    const ana = await mine(ANA);
    const ben = await mine(BEN);
    expect(ana.missions.map((m) => m.id)).toEqual(ben.missions.map((m) => m.id));
    expect(ana.missions).toHaveLength(3);
    expect(ana.missions.every((m) => m.progress === 0 && !m.claimed && m.reward >= 20 && m.reward <= 50)).toBe(true);
  });

  it('count only what was done today', async () => {
    // a whole day of playing, yesterday
    await db.query(
      `insert into public.game_log (player, game, played, wins, counts, created_at)
       values ($1, 'gur', 5, 5, '{"closes": 5}', current_date::timestamptz - interval '1 hour'),
              ($1, 'pishpirik', 5, 5, '{"pishpiriks": 5, "majorities": 5}', current_date::timestamptz - interval '1 hour')`,
      [CAN],
    );
    expect((await mine(CAN)).missions.every((m) => m.progress === 0)).toBe(true);
  });

  it('cannot be claimed before they are done', async () => {
    for (const m of (await mine(ANA)).missions) expect(await claim(ANA, m.id)).toBe(0);
    expect(await coins(ANA)).toBe(0);
  });

  it('done today, each pays its coins once', async () => {
    await doEverything(ANA);
    const before = await coins(ANA);
    const { missions } = await mine(ANA);
    expect(missions.every((m) => m.progress === m.goal && !m.claimed)).toBe(true);
    let paid = 0;
    for (const m of missions) {
      expect(await claim(ANA, m.id)).toBe(m.reward);
      paid += m.reward;
      expect(await claim(ANA, m.id)).toBe(0);
    }
    expect(await coins(ANA)).toBe(before + paid);
    expect((await mine(ANA)).missions.every((m) => m.claimed)).toBe(true);
    // another player's claims are their own
    expect((await mine(BEN)).missions.every((m) => !m.claimed)).toBe(true);
  });

  it("only today's missions can be claimed", async () => {
    const today = new Set((await mine(ANA)).missions.map((m) => m.id));
    const other = [
      'play3',
      'gur2',
      'pishpirik2',
      'bots3',
      'both',
      'win1',
      'win2',
      'closes2',
      'pishpiriks1',
      'majority1',
    ].filter((id) => !today.has(id));
    expect(other.length).toBeGreaterThan(0);
    for (const id of other) expect(await claim(ANA, id)).toBe(0);
    expect(await claim(ANA, 'nothing')).toBe(0);
  });

  it('progress counts what each mission asks for', async () => {
    const day = (await db.query<{ d: string }>('select current_date::text as d')).rows[0]!.d;
    const progress = async (who: string, mission: string) =>
      (await db.query<{ p: number }>('select public.mission_progress($1, $2, $3::date) as p', [who, mission, day]))
        .rows[0]!.p;
    // Ana today: 3 Gur games (2 won, 3 closes), 2 Pishpirik games (2 pishpiriks, 2 majorities), 3 bots games
    expect(await progress(ANA, 'play3')).toBe(5);
    expect(await progress(ANA, 'gur2')).toBe(3);
    expect(await progress(ANA, 'pishpirik2')).toBe(2);
    expect(await progress(ANA, 'both')).toBe(2);
    expect(await progress(ANA, 'win1')).toBe(2);
    expect(await progress(ANA, 'closes2')).toBe(3);
    expect(await progress(ANA, 'pishpiriks1')).toBe(2);
    expect(await progress(ANA, 'majority1')).toBe(2);
    expect(await progress(ANA, 'bots3')).toBe(3);
    // a jack pishpirik is a pishpirik too
    await record({ player: BEN, game: 'pishpirik', coins: 0, played: 1, won: true, counts: { jackPishpiriks: 1 } });
    expect(await progress(BEN, 'pishpiriks1')).toBe(1);
    expect(await progress(BEN, 'both')).toBe(1);
  });

  it('are only for the signed-in player themselves', async () => {
    await expect(as(null, 'select public.my_missions()')).rejects.toThrow(/permission denied/);
    await expect(as(null, "select public.claim_mission('win1')")).rejects.toThrow(/permission denied/);
    await expect(as(ANA, 'select public.mission_progress($1, $2, current_date)', [BEN, 'win1'])).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(ANA, 'select * from public.missions_of(current_date)')).rejects.toThrow(/permission denied/);
  });
});
