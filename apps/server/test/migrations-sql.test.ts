/**
 * Runs the migrations on a real Postgres (PGlite, in this process), in the order of their
 * names, and checks the rules they set up. Supabase's own parts (the auth schema, the roles, auth.uid()) are
 * stood in for by the few lines at the top.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { THEME_IDS } from '../src/cosmetics';

const folder = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
const files = readdirSync(folder)
  .filter((name) => name.endsWith('.sql'))
  .sort();
const migration = files.map((name) => readFileSync(folder + name, 'utf8')).join('\n');

const SUPABASE_STAND_IN = readFileSync(fileURLToPath(new URL('./supabase-stand-in.sql', import.meta.url)), 'utf8');

const ANA = '00000000-0000-0000-0000-00000000000a';
const BEN = '00000000-0000-0000-0000-00000000000b';
/** Signed in before the migration was run. */
const EARLY = '00000000-0000-0000-0000-00000000000e';

let db: PGlite;
const profile = async (id: string) =>
  (
    await db.query<{ username: string; public_id: string; avatar_url: string | null }>(
      'select username, public_id, avatar_url from public.profiles where id = $1',
      [id],
    )
  ).rows[0]!;
/** A first sign-in with Google, as Supabase writes it: the account, then its identity. */
const signUp = async (id: string, meta: Record<string, string>) => {
  await db.query('insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)', [
    id,
    JSON.stringify(meta),
    JSON.stringify({ provider: 'google', providers: ['google'] }),
  ]);
  await db.query(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'google', $2)`, [
    id,
    JSON.stringify(meta),
  ]);
};
/** Google's account pictures live at such addresses. */
const picture = (name: string) => `https://lh3.googleusercontent.com/a/${name}=s96-c`;

/** Runs statements as a signed-in player (or as a visitor when `user` is null). */
async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}; set request.uid = '${user ?? ''}';`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; reset request.uid;`);
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [
    EARLY,
    JSON.stringify({ name: 'Early Bird' }),
  ]);
  await db.exec(migration);
});

describe('the migrations', () => {
  it('are numbered, so they run in the order they were written', () => {
    expect(files.length).toBeGreaterThan(1);
    files.forEach((name, i) => expect(name).toMatch(new RegExp(`^${String(i + 1).padStart(4, '0')}_[a-z_]+\\.sql$`)));
  });

  it('can be run a second time without harm', async () => {
    await expect(db.exec(migration)).resolves.toBeDefined();
  });

  it('gives a profile to anyone who signed in before it was run', async () => {
    expect(await profile(EARLY)).toMatchObject({ username: 'EarlyBird', public_id: expect.stringMatching(/^\d{8}$/) });
  });

  it('makes a profile on first sign-in: name without spaces, eight-digit id, the Google picture', async () => {
    await signUp(ANA, { name: 'Ana Krasniqi', avatar_url: picture('ana') });
    const ana = await profile(ANA);
    expect(ana.username).toBe('AnaKrasniqi');
    expect(ana.public_id).toMatch(/^\d{8}$/);
    expect(ana.avatar_url).toBe(picture('ana'));
  });

  it('never gives two players the same name, whatever the letter case', async () => {
    await signUp(BEN, { full_name: 'ana krasniqi', picture: picture('ben') });
    const ben = await profile(BEN);
    expect(ben.username).toMatch(/^anakrasniqi\d{4}$/);
    expect(ben.avatar_url).toBe(picture('ben'));
    expect(ben.public_id).not.toBe((await profile(ANA)).public_id);
  });

  it('copes with names it cannot use: too short, symbols only, very long, letters of other alphabets', async () => {
    const cases: [string, Record<string, string>, RegExp][] = [
      ['00000000-0000-0000-0000-000000000001', { name: 'Al' }, /^Player(\d{4})?$/],
      ['00000000-0000-0000-0000-000000000002', { name: '★ ☆ ★' }, /^Player\d{4}$/],
      ['00000000-0000-0000-0000-000000000003', {}, /^Player\d{4}$/],
      ['00000000-0000-0000-0000-000000000004', { name: 'Maximilian Alexander von Hohenzollern' }, /^MaximilianAlexan$/],
      ['00000000-0000-0000-0000-000000000005', { name: 'Çelë Shpëtim' }, /^ÇelëShpëtim$/],
    ];
    for (const [id, meta, expected] of cases) {
      await signUp(id, meta);
      const made = await profile(id);
      expect(made.username).toMatch(expected);
      expect(made.username.length).toBeLessThanOrEqual(16);
    }
  });

  it('gives nobody the list of players: each reads their own profile, a visitor none', async () => {
    const player = await as(BEN, 'select id, username from public.profiles');
    expect(player.rows).toEqual([{ id: BEN, username: (await profile(BEN)).username }]);
    expect((await as(BEN, 'select 1 from public.profiles where id = $1', [ANA])).rows).toEqual([]);
    await expect(as(null, 'select username from public.profiles')).rejects.toThrow(/permission denied/);
    // what others may see of a player is their card, by the id they give out
    const card = await as(null, 'select public.player_card($1) as card', [(await profile(ANA)).public_id]);
    expect((card.rows[0] as { card: { username: string } }).card.username).toBe('AnaKrasniqi');
  });

  it('makes accounts only through Google: a sign-up by email is refused, and leaves nothing behind', async () => {
    const id = '00000000-0000-0000-0000-0000000000e1';
    await expect(
      db.query('insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)', [
        id,
        JSON.stringify({ name: 'Somebody', avatar_url: 'https://example.com/anything.png' }),
        JSON.stringify({ provider: 'email', providers: ['email'] }),
      ]),
    ).rejects.toThrow(/signing in with Google/);
    expect((await db.query('select 1 from auth.users where id = $1', [id])).rows).toEqual([]);
    expect((await db.query('select 1 from public.profiles where id = $1', [id])).rows).toEqual([]);
  });

  it('lets a player rename themselves, within the rules', async () => {
    await as(ANA, `update public.profiles set username = 'Ana_K' where id = $1`, [ANA]);
    expect((await profile(ANA)).username).toBe('Ana_K');
    // taken by somebody else, in another case
    const taken = (await profile(BEN)).username.toUpperCase();
    await expect(as(ANA, `update public.profiles set username = $2 where id = $1`, [ANA, taken])).rejects.toMatchObject(
      { code: '23505' },
    );
    for (const bad of ['ab', 'has space', 'way_too_long_a_name_', 'semi;colon']) {
      await expect(as(ANA, `update public.profiles set username = $2 where id = $1`, [ANA, bad])).rejects.toMatchObject(
        { code: '23514' },
      );
    }
    expect((await profile(ANA)).username).toBe('Ana_K');
  });

  it('does not let a player touch another profile, their own id, or anything as a visitor', async () => {
    // somebody else's row: the rule hides it, so nothing changes
    await as(ANA, `update public.profiles set username = 'Hacked' where id = $1`, [BEN]);
    expect((await profile(BEN)).username).not.toBe('Hacked');
    // the eight-digit id is not theirs to change
    await expect(as(ANA, `update public.profiles set public_id = '00000000' where id = $1`, [ANA])).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(null, `update public.profiles set username = 'Visitor' where id = $1`, [ANA])).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(ANA, `delete from public.profiles where id = $1`, [ANA])).rejects.toThrow(/permission denied/);
    // the database's own profile maker is not theirs to call
    for (const who of [ANA, null]) {
      await expect(as(who, `select public.new_profile($1, '{"name":"Sneaky"}')`, [BEN])).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      as(ANA, `insert into public.profiles (id, public_id, username) values ($1, '12345678', 'Extra')`, [ANA]),
    ).rejects.toThrow(/permission denied/);
  });

  it('removes the profile when the account is deleted', async () => {
    await db.query('delete from auth.users where id = $1', [BEN]);
    expect((await db.query('select 1 from public.profiles where id = $1', [BEN])).rows).toHaveLength(0);
  });
});

describe('what is open', () => {
  /** The functions a role may call through the database's API, which offers everything in the public schema. */
  const callable = async (role: string) =>
    (
      await db.query<{ name: string }>(
        `select p.proname as name from pg_proc p
         where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
           and has_function_privilege($1, p.oid, 'execute')
         order by p.proname`,
        [role],
      )
    ).rows.map((row) => row.name);
  /** What anybody may ask, signed in or not. */
  const FOR_ANYONE = ['leaderboard', 'player_card', 'shop_catalogue', 'star_out'];
  /** What a signed-in player may ask besides; each acts for the player who calls it. */
  const FOR_PLAYERS = [
    ...['accept_friend', 'add_friend', 'block_player', 'buy_with_coins', 'claim_daily', 'claim_mission'],
    ...['claim_practice', 'conversation', 'delete_account', 'hide_conversation', 'hide_message', 'mark_read'],
    ...['my_blocks', 'my_conversations', 'my_designs', 'my_friends', 'my_missions', 'my_shop', 'remove_friend'],
    ...['report_player', 'report_table_player', 'send_message', 'set_design', 'unblock_player', 'unsend_message'],
    ...['use_item', 'use_set'],
  ];

  it('only these functions can be called from outside: a new one goes on this list on purpose', async () => {
    expect(await callable('anon')).toEqual(FOR_ANYONE);
    expect(await callable('authenticated')).toEqual([...FOR_ANYONE, ...FOR_PLAYERS].sort());
  });

  it('no table can be read or changed from outside, but for your own profile', async () => {
    const { rows } = await db.query<{ role: string; name: string; may: string }>(
      `select r.role, c.relname as name, t.may
       from pg_class c, unnest(array['anon', 'authenticated']) r(role),
         unnest(array['select', 'insert', 'update', 'delete', 'truncate']) t(may)
       where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
         and has_table_privilege(r.role, c.oid, t.may)
       order by 1, 2, 3`,
    );
    expect(rows).toEqual([{ role: 'authenticated', name: 'profiles', may: 'select' }]);
    const { rows: open } = await db.query(
      `select c.relname from pg_class c
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(open).toEqual([]);
  });

  it('every function that acts with the owner rights names its schemas, so nobody can slip in their own', async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p
       where p.pronamespace = 'public'::regnamespace and p.prosecdef
         and not coalesce(p.proconfig, '{}') @> array['search_path=""']`,
    );
    expect(rows).toEqual([]);
  });
});

describe('the picture', () => {
  const PIC = '00000000-0000-0000-0000-0000000000a9';
  /** The next sign-in with Google, as Supabase writes it: what Google says, then the account's own copy. */
  const googleSaysNow = async (meta: Record<string, string>) => {
    await db.query('update auth.identities set identity_data = $2 where user_id = $1', [PIC, JSON.stringify(meta)]);
    await db.query('update auth.users set raw_user_meta_data = $2 where id = $1', [PIC, JSON.stringify(meta)]);
  };
  /** What a signed-in player can do by themselves: supabase.auth.updateUser({ data }). */
  const playerSays = (meta: Record<string, string>) =>
    db.query('update auth.users set raw_user_meta_data = raw_user_meta_data || $2 where id = $1', [
      PIC,
      JSON.stringify(meta),
    ]);

  beforeAll(async () => {
    await signUp(PIC, { name: 'Pia Cela', avatar_url: picture('first') });
  });

  it('is only ever the one from Google: a player cannot put any other picture on their profile', async () => {
    expect((await profile(PIC)).avatar_url).toBe(picture('first'));
    await expect(
      as(PIC, `update public.profiles set avatar_url = 'https://example.com/anything.png' where id = $1`, [PIC]),
    ).rejects.toThrow(/permission denied/);
    await expect(as(PIC, `update public.profiles set avatar_url = null where id = $1`, [PIC])).rejects.toThrow(
      /permission denied/,
    );
    // nor through what they may write about themselves: not any picture, and not another player's
    await playerSays({ avatar_url: 'https://example.com/anything.png' });
    expect((await profile(PIC)).avatar_url).toBe(picture('first'));
    await playerSays({ avatar_url: picture('somebody-else'), picture: picture('somebody-else') });
    expect((await profile(PIC)).avatar_url).toBe(picture('first'));
    // their name is still theirs to change
    await as(PIC, `update public.profiles set username = 'PiaC' where id = $1`, [PIC]);
    expect(await profile(PIC)).toMatchObject({ username: 'PiaC', avatar_url: picture('first') });
  });

  it('follows the Google account: a new picture there comes with the next sign-in; the name stays', async () => {
    await googleSaysNow({ name: 'Pia Cela', avatar_url: picture('second') });
    expect(await profile(PIC)).toMatchObject({ username: 'PiaC', avatar_url: picture('second') });
    await googleSaysNow({ name: 'Pia Cela', picture: picture('third') });
    expect((await profile(PIC)).avatar_url).toBe(picture('third'));
    await googleSaysNow({ name: 'Pia Cela' });
    expect((await profile(PIC)).avatar_url).toBeNull();
  });

  it('comes from nowhere but the address of its pictures at Google', async () => {
    for (const [i, address] of [
      'https://example.com/lh3.googleusercontent.com/a/x',
      'https://lh3.googleusercontent.com.example.com/a/x',
      'https://lh3.googleusercontent.com@example.com/a/x',
      'http://lh3.googleusercontent.com/a/x',
      'javascript:alert(1)',
      `https://lh3.googleusercontent.com/a/${'x'.repeat(500)}`,
    ].entries()) {
      const id = `00000000-0000-0000-0000-0000000001${String(i).padStart(2, '0')}`;
      await signUp(id, { name: `Picture ${i}`, avatar_url: address });
      expect((await profile(id)).avatar_url).toBeNull();
    }
  });

  it('stays while the account has no sign-in with Google to go by yet (the first one, half written)', async () => {
    const id = '00000000-0000-0000-0000-0000000000f9';
    const half = { name: 'Half Way', avatar_url: picture('half') };
    await db.query('insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)', [
      id,
      JSON.stringify(half),
      JSON.stringify({ provider: 'google' }),
    ]);
    await db.query('update auth.users set raw_user_meta_data = $2 where id = $1', [
      id,
      JSON.stringify({ ...half, email_verified: 'true' }),
    ]);
    expect((await profile(id)).avatar_url).toBe(picture('half'));
  });

  it('puts the Google picture back where one had been set by hand before', async () => {
    await googleSaysNow({ name: 'Pia Cela', avatar_url: picture('fourth') });
    await db.query(`update public.profiles set avatar_url = 'https://example.com/by-hand.png' where id = $1`, [PIC]);
    await db.exec(migration);
    expect((await profile(PIC)).avatar_url).toBe(picture('fourth'));
  });
});

describe('names nobody may take', () => {
  const NAMED = '00000000-0000-0000-0000-0000000000b9';
  const rename = (name: string) => as(NAMED, `update public.profiles set username = $2 where id = $1`, [NAMED, name]);

  beforeAll(async () => {
    await signUp(NAMED, { name: 'Named' });
    await db.query(`insert into public.blocked_words (word) values ('kot'), ('badword') on conflict do nothing`);
  });

  it('the game itself and its owners, words from the list, and letters mixed to look like another name', async () => {
    for (const name of ['Gurik', 'GurikSupport', 'the_gurik_team', 'Admin', 'admin_1', 'Support', 'Bot_2']) {
      await expect(rename(name)).rejects.toMatchObject({ code: 'GK001' });
    }
    for (const name of ['kot', 'KOT_99', 'badword', 'MyBadWord1', 'bad_word']) {
      await expect(rename(name)).rejects.toMatchObject({ code: 'GK001' });
    }
    // "Ana" with a Cyrillic а at the end
    await expect(rename('An\u0430')).rejects.toMatchObject({ code: 'GK001' });
    expect((await profile(NAMED)).username).toBe('Named');
  });

  it('good names that only look a little like those are fine, in any one alphabet', async () => {
    for (const name of ['Badminton', 'Kotorr', 'Botan', 'Ana', 'Çelë_1', 'Анна', 'Modest', 'Supporter']) {
      await rename(name);
      expect((await profile(NAMED)).username).toBe(name);
    }
  });

  it('somebody whose Google name is one of them starts with a plain name', async () => {
    const id = '00000000-0000-0000-0000-0000000000ba';
    await signUp(id, { name: 'Gurik Support' });
    expect((await profile(id)).username).toMatch(/^Player(\d{4})?$/);
  });
});

describe('deleting an account', () => {
  const CEM = '00000000-0000-0000-0000-00000000000c';
  const DEA = '00000000-0000-0000-0000-00000000000d';
  const count = async (table: string, id: string) =>
    Number((await db.query<{ n: string }>(`select count(*) as n from ${table} where ${id}`)).rows[0]!.n);

  it('a player deletes their own account: the sign-in, the profile and what was kept with it', async () => {
    await signUp(CEM, { name: 'Cem' });
    await signUp(DEA, { name: 'Dea' });
    await db.query('insert into auth.sessions (user_id) values ($1), ($2)', [CEM, DEA]);

    await as(CEM, 'select public.delete_account()');
    expect(await count('auth.users', `id = '${CEM}'`)).toBe(0);
    expect(await count('public.profiles', `id = '${CEM}'`)).toBe(0);
    expect(await count('auth.sessions', `user_id = '${CEM}'`)).toBe(0);

    // nobody else is touched
    expect(await count('auth.users', `id = '${DEA}'`)).toBe(1);
    expect(await count('auth.sessions', `user_id = '${DEA}'`)).toBe(1);
    expect((await profile(DEA)).username).toBe('Dea');

    // the name is free again
    await as(DEA, `update public.profiles set username = 'Cem' where id = $1`, [DEA]);
    expect((await profile(DEA)).username).toBe('Cem');
  });

  it('is only for a signed-in player, and takes nobody to name', async () => {
    await expect(as(null, 'select public.delete_account()')).rejects.toThrow(/permission denied/);
    await expect(as(DEA, 'select public.delete_account($1)', [ANA])).rejects.toThrow(/does not exist/);
    // deleting twice does nothing the second time
    await as(DEA, 'select public.delete_account()');
    await as(DEA, 'select public.delete_account()');
    expect(await count('auth.users', `id = '${ANA}'`)).toBe(1);
  });
});

describe('friends', () => {
  const EDA = '00000000-0000-0000-0000-0000000000e1';
  const FLO = '00000000-0000-0000-0000-0000000000f1';
  const GON = '00000000-0000-0000-0000-000000000091';
  type Row = { id: string; username: string; public_id: string; state: string };
  const add = async (me: string, who: string) =>
    (await as(me, 'select * from public.add_friend($1)', [who])).rows[0] as { status: string; username: string | null };
  const list = async (me: string) =>
    ((await as(me, 'select * from public.my_friends()')).rows as Row[]).map((r) => `${r.username}:${r.state}`);

  beforeAll(async () => {
    await signUp(EDA, { name: 'Eda' });
    await signUp(FLO, { name: 'Flo' });
    await signUp(GON, { name: 'Gon' });
  });

  it('a request is sent by username in any letter case, and waits for an answer', async () => {
    expect(await add(EDA, '  fLO ')).toEqual({ status: 'sent', username: 'Flo' });
    expect(await list(EDA)).toEqual(['Flo:outgoing']);
    expect(await list(FLO)).toEqual(['Eda:incoming']);
    // asking again changes nothing
    expect(await add(EDA, 'Flo')).toEqual({ status: 'waiting', username: 'Flo' });
    expect(await list(FLO)).toEqual(['Eda:incoming']);
  });

  it('accepting makes both friends; the list comes with the other player and their id', async () => {
    await as(FLO, 'select public.accept_friend($1)', [EDA]);
    expect(await list(EDA)).toEqual(['Flo:friend']);
    expect(await list(FLO)).toEqual(['Eda:friend']);
    expect(await add(FLO, 'Eda')).toEqual({ status: 'already', username: 'Eda' });
    const row = (await as(EDA, 'select * from public.my_friends()')).rows[0] as Row;
    expect(row).toMatchObject({ id: FLO, username: 'Flo', public_id: (await profile(FLO)).public_id });
  });

  it('a request can be sent by player id; asking somebody who asked you makes you friends at once', async () => {
    expect(await add(GON, (await profile(EDA)).public_id)).toEqual({ status: 'sent', username: 'Eda' });
    expect(await list(EDA)).toEqual(['Gon:incoming', 'Flo:friend']);
    expect(await add(EDA, 'Gon')).toEqual({ status: 'friends', username: 'Gon' });
    expect(await list(EDA)).toEqual(['Flo:friend', 'Gon:friend']);
    expect(await list(GON)).toEqual(['Eda:friend']);
  });

  it('says so when there is nobody by that name or id, and when it is you', async () => {
    expect(await add(EDA, 'Nobody_Here')).toEqual({ status: 'not_found', username: null });
    expect(await add(EDA, '99999999')).toEqual({ status: 'not_found', username: null });
    expect(await add(EDA, '')).toEqual({ status: 'not_found', username: null });
    expect(await add(EDA, 'eda')).toEqual({ status: 'yourself', username: 'Eda' });
  });

  it('an id is looked for before a name, so a name of eight digits cannot hide a player', async () => {
    const id = (await profile(GON)).public_id;
    await as(FLO, `update public.profiles set username = $1 where id = $2`, [id, FLO]);
    expect(await add(FLO, id)).toMatchObject({ status: 'sent', username: 'Gon' });
    await as(FLO, 'select public.remove_friend($1)', [GON]);
    await as(FLO, `update public.profiles set username = 'Flo' where id = $1`, [FLO]);
  });

  it('removing ends a friendship for both, takes a request back, or declines one', async () => {
    await as(GON, 'select public.remove_friend($1)', [EDA]);
    expect(await list(EDA)).toEqual(['Flo:friend']);
    expect(await list(GON)).toEqual([]);

    // taking a request back
    await add(GON, 'Flo');
    await as(GON, 'select public.remove_friend($1)', [FLO]);
    expect(await list(FLO)).toEqual(['Eda:friend']);
    // declining one; after that it cannot be accepted any more
    await add(GON, 'Flo');
    await as(FLO, 'select public.remove_friend($1)', [GON]);
    await as(FLO, 'select public.accept_friend($1)', [GON]);
    expect(await list(GON)).toEqual([]);
  });

  it('nobody can accept for somebody else, or make themselves a friend without being asked', async () => {
    await add(GON, 'Flo');
    // Gon accepts "his own" request, Eda accepts one that is not hers: nothing happens
    await as(GON, 'select public.accept_friend($1)', [FLO]);
    await as(EDA, 'select public.accept_friend($1)', [GON]);
    expect(await list(FLO)).toEqual(['Gon:incoming', 'Eda:friend']);
    expect(await list(GON)).toEqual(['Flo:outgoing']);
    await as(GON, 'select public.remove_friend($1)', [FLO]);
  });

  it('is closed to visitors, and the table cannot be read or written directly', async () => {
    for (const call of ["add_friend('Eda')", `accept_friend('${EDA}')`, `remove_friend('${EDA}')`, 'my_friends()']) {
      await expect(as(null, `select public.${call}`)).rejects.toThrow(/permission denied/);
    }
    for (const who of [EDA, null]) {
      await expect(as(who, 'select * from public.friendships')).rejects.toThrow(/permission denied/);
      await expect(
        as(who, 'insert into public.friendships (requester, addressee, accepted) values ($1, $2, true)', [GON, FLO]),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it('holds back a player who floods others with requests', async () => {
    const SPAM = '00000000-0000-0000-0000-0000000000aa';
    await signUp(SPAM, { name: 'Spammer' });
    for (let i = 0; i < 50; i++) {
      const id = `00000000-0000-0000-0001-${String(i).padStart(12, '0')}`;
      await signUp(id, { name: `Crowd${i}` });
      expect((await add(SPAM, `Crowd${i}`)).status).toBe('sent');
    }
    expect(await add(SPAM, 'Eda')).toEqual({ status: 'full', username: 'Eda' });
    // an answer makes room again
    await as('00000000-0000-0000-0001-000000000000', 'select public.accept_friend($1)', [SPAM]);
    expect((await add(SPAM, 'Eda')).status).toBe('sent');
    await as(SPAM, 'select public.delete_account()');
  });

  it('a deleted account disappears from its friends lists', async () => {
    expect(await list(FLO)).toEqual(['Eda:friend']);
    await as(EDA, 'select public.delete_account()');
    expect(await list(FLO)).toEqual([]);
  });
});

describe('messages, blocking and reporting', () => {
  const HAL = '00000000-0000-0000-0000-0000000000a2';
  const IVA = '00000000-0000-0000-0000-0000000000b2';
  const JON = '00000000-0000-0000-0000-0000000000c2';
  type Sent = { status: string; id: string | null; body: string | null };
  type Line = { id: string; from_me: boolean; body: string; read_at: string | null };
  type Chat = { username: string; last_body: string; last_from_me: boolean; unread: number };

  const send = async (me: string, to: string, message: string) =>
    (await as(me, 'select * from public.send_message($1, $2)', [to, message])).rows[0] as Sent;
  const thread = async (me: string, other: string, before: string | null = null, max = 50) =>
    (await as(me, 'select * from public.conversation($1, $2, $3)', [other, before, max])).rows as Line[];
  const chats = async (me: string) =>
    ((await as(me, 'select * from public.my_conversations()')).rows as Chat[]).map(
      (c) => `${c.username}:${c.last_body}:${c.last_from_me ? 'me' : 'them'}:${c.unread}`,
    );
  const befriend = async (a: string, b: string) => {
    await as(a, 'select * from public.add_friend($1)', [(await profile(b)).public_id]);
    await as(b, 'select public.accept_friend($1)', [a]);
  };
  const report = async (me: string, who: string, why: string, note: string | null = null) =>
    (await as(me, 'select public.report_player($1, $2, $3) as status', [who, why, note])).rows[0] as { status: string };

  beforeAll(async () => {
    await signUp(HAL, { name: 'Hal' });
    await signUp(IVA, { name: 'Iva' });
    await signUp(JON, { name: 'Jon' });
    await befriend(HAL, IVA);
  });

  it('friends write to each other; each sees the conversation from their side, newest first', async () => {
    expect(await send(HAL, IVA, '  Hi Iva!  ')).toMatchObject({ status: 'sent', body: 'Hi Iva!' });
    expect(await send(IVA, HAL, 'Hey Hal')).toMatchObject({ status: 'sent' });
    expect((await thread(HAL, IVA)).map((l) => `${l.from_me ? 'me' : 'them'}:${l.body}`)).toEqual([
      'them:Hey Hal',
      'me:Hi Iva!',
    ]);
    expect((await thread(IVA, HAL)).map((l) => l.from_me)).toEqual([true, false]);
  });

  it('lists conversations with the last message and the unread count; reading clears it', async () => {
    expect(await chats(HAL)).toEqual(['Iva:Hey Hal:them:1']);
    expect(await chats(IVA)).toEqual(['Hal:Hey Hal:me:1']);
    await as(HAL, 'select public.mark_read($1)', [IVA]);
    expect(await chats(HAL)).toEqual(['Iva:Hey Hal:them:0']);
    // the sender sees that it was read
    expect((await thread(IVA, HAL))[0]!.read_at).not.toBeNull();
    // her own unread messages are not touched by his reading
    expect(await chats(IVA)).toEqual(['Hal:Hey Hal:me:1']);
  });

  it('comes in pages', async () => {
    const all = await thread(HAL, IVA);
    const first = await thread(HAL, IVA, null, 1);
    expect(first.map((l) => l.body)).toEqual(['Hey Hal']);
    expect((await thread(HAL, IVA, first[0]!.id, 1)).map((l) => l.body)).toEqual(['Hi Iva!']);
    expect(await thread(HAL, IVA, all.at(-1)!.id)).toEqual([]);
  });

  it('refuses empty and over-long messages, and messages to anyone who is not a friend', async () => {
    expect((await send(HAL, IVA, '   ')).status).toBe('empty');
    expect((await send(HAL, IVA, 'x'.repeat(501))).status).toBe('too_long');
    expect((await send(HAL, IVA, 'x'.repeat(500))).status).toBe('sent');
    expect((await send(HAL, JON, 'hello stranger')).status).toBe('not_friends');
    // a request that was not accepted is not enough
    await as(HAL, 'select * from public.add_friend($1)', ['Jon']);
    expect((await send(HAL, JON, 'hello?')).status).toBe('not_friends');
    await as(HAL, 'select public.remove_friend($1)', [JON]);
    // nobody can read somebody else's conversation
    expect(await thread(JON, IVA)).toEqual([]);
  });

  it('stars out the words on the blocked list, as whole words, in any letter case', async () => {
    await db.query("insert into public.blocked_words (word) values ('darn'), ('silly goose')");
    await expect(db.query("insert into public.blocked_words (word) values ('Shout')")).rejects.toThrow(/check/);
    await expect(db.query("insert into public.blocked_words (word) values ('a.*')")).rejects.toThrow(/check/);
    expect((await send(HAL, IVA, 'DARN it, you Silly Goose! darnation')).body).toBe(
      '**** it, you ***********! darnation',
    );
    await db.query('delete from public.blocked_words');
  });

  it('holds back a player who sends more than 20 messages in a minute', async () => {
    await db.query("delete from public.messages where sender = $1 and created_at > now() - interval '1 minute'", [IVA]);
    for (let i = 0; i < 20; i++) expect((await send(IVA, HAL, `message ${i}`)).status).toBe('sent');
    expect((await send(IVA, HAL, 'one more')).status).toBe('too_fast');
    // a minute later it is fine again
    await db.query("update public.messages set created_at = now() - interval '2 minutes' where sender = $1", [IVA]);
    expect((await send(IVA, HAL, 'one more')).status).toBe('sent');
  });

  it('blocking ends the friendship, stops messages and requests both ways, and hides the conversation', async () => {
    await as(IVA, 'select public.block_player($1)', [HAL]);
    expect(((await as(HAL, 'select * from public.my_friends()')).rows as unknown[]).length).toBe(0);
    expect((await send(HAL, IVA, 'are you there?')).status).toBe('not_friends');
    expect((await send(IVA, HAL, 'bye')).status).toBe('not_friends');
    // he is told nobody has that name; she is told she blocked him
    expect((await as(HAL, 'select * from public.add_friend($1)', ['Iva'])).rows[0]).toEqual({
      status: 'not_found',
      username: null,
    });
    expect((await as(IVA, 'select * from public.add_friend($1)', ['Hal'])).rows[0]).toEqual({
      status: 'blocked',
      username: 'Hal',
    });
    // she no longer sees the conversation in her list; he still has his copy
    expect(await chats(IVA)).toEqual([]);
    expect((await chats(HAL)).length).toBe(1);
    expect(
      ((await as(IVA, 'select * from public.my_blocks()')).rows as { username: string }[]).map((r) => r.username),
    ).toEqual(['Hal']);
    // blocking twice, yourself, or nobody does nothing
    await as(IVA, 'select public.block_player($1)', [HAL]);
    await as(IVA, 'select public.block_player($1)', [IVA]);
    await as(IVA, 'select public.block_player($1)', ['00000000-0000-0000-0000-00000000ffff']);
    expect(Number((await db.query<{ n: string }>('select count(*) as n from public.blocks')).rows[0]!.n)).toBe(1);
  });

  it('unblocking lets them become friends again (by a new request)', async () => {
    await as(IVA, 'select public.unblock_player($1)', [HAL]);
    expect((await as(IVA, 'select * from public.my_blocks()')).rows).toEqual([]);
    expect((await send(HAL, IVA, 'hi again')).status).toBe('not_friends');
    await befriend(HAL, IVA);
    expect((await send(HAL, IVA, 'hi again')).status).toBe('sent');
    expect((await chats(IVA))[0]).toMatch(/^Hal:hi again:them:/);
  });

  it('a report keeps the reason, the note and the last messages, for the owner only', async () => {
    expect(await report(IVA, HAL, 'harassment', '  He keeps writing  ')).toEqual({ status: 'sent' });
    const row = (
      await db.query<{
        reporter: string;
        reported: string;
        reported_username: string;
        reason: string;
        details: string;
        recent_messages: { from: string; body: string }[];
      }>('select * from public.reports')
    ).rows[0]!;
    expect(row).toMatchObject({ reporter: IVA, reported: HAL, reported_username: 'Hal', reason: 'harassment' });
    expect(row.details).toBe('He keeps writing');
    expect(row.recent_messages.length).toBe(20);
    expect(row.recent_messages.at(-1)).toMatchObject({ from: 'reported', body: 'hi again' });
    // players cannot read, change or remove reports
    for (const sql of [
      'select * from public.reports',
      'delete from public.reports',
      'update public.reports set handled = true',
    ]) {
      await expect(as(HAL, sql)).rejects.toThrow(/permission denied/);
    }
  });

  it('refuses a report without a proper reason, about nobody, or about yourself, and too many in a day', async () => {
    expect(await report(IVA, HAL, 'boring')).toEqual({ status: 'invalid' });
    expect(await report(IVA, HAL, 'other', 'x'.repeat(501))).toEqual({ status: 'invalid' });
    expect(await report(IVA, '00000000-0000-0000-0000-00000000ffff', 'spam')).toEqual({ status: 'not_found' });
    expect(await report(IVA, IVA, 'spam')).toEqual({ status: 'yourself' });
    // a report about somebody you never wrote to is fine: it has no messages
    expect(await report(JON, HAL, 'name_or_picture')).toEqual({ status: 'sent' });
    for (let i = 0; i < 9; i++) expect((await report(JON, IVA, 'spam')).status).toBe('sent');
    expect(await report(JON, IVA, 'spam')).toEqual({ status: 'too_many' });
  });

  it('a report outlives the account it is about; it is gone after a year', async () => {
    const TMP = '00000000-0000-0000-0000-0000000000d2';
    await signUp(TMP, { name: 'Gone Soon' });
    await report(HAL, TMP, 'hate');
    await as(TMP, 'select public.delete_account()');
    const kept = (
      await db.query<{ reported: string | null; reported_username: string }>(
        "select reported, reported_username from public.reports where reported_username = 'GoneSoon'",
      )
    ).rows;
    expect(kept).toEqual([{ reported: null, reported_username: 'GoneSoon' }]);
    await db.query(
      "update public.reports set created_at = now() - interval '13 months' where reported_username = 'GoneSoon'",
    );
    await send(HAL, IVA, 'tidy up');
    expect((await db.query("select * from public.reports where reported_username = 'GoneSoon'")).rows).toEqual([]);
  });

  it('is closed to visitors, and the tables cannot be read or written directly', async () => {
    for (const call of [
      `send_message('${IVA}', 'hi')`,
      `conversation('${IVA}')`,
      `mark_read('${IVA}')`,
      'my_conversations()',
      `block_player('${IVA}')`,
      `unblock_player('${IVA}')`,
      'my_blocks()',
      `report_player('${IVA}', 'spam')`,
    ]) {
      await expect(as(null, `select public.${call}`)).rejects.toThrow(/permission denied/);
    }
    for (const table of ['messages', 'blocks', 'blocked_words', 'reports']) {
      await expect(as(HAL, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(as(HAL, `select public.blocked_between('${HAL}', '${IVA}')`)).rejects.toThrow(/permission denied/);
    await expect(
      as(HAL, 'insert into public.messages (sender, recipient, body) values ($1, $2, $3)', [IVA, HAL, 'fake']),
    ).rejects.toThrow(/permission denied/);
  });

  it('a deleted account takes its messages and blocks with it', async () => {
    await as(IVA, 'select public.block_player($1)', [JON]);
    await as(HAL, 'select public.delete_account()');
    expect(await chats(IVA)).toEqual([]);
    expect(Number((await db.query<{ n: string }>('select count(*) as n from public.messages')).rows[0]!.n)).toBe(0);
    await as(JON, 'select public.delete_account()');
    expect((await as(IVA, 'select * from public.my_blocks()')).rows).toEqual([]);
  });
});

describe('the chat at a table', () => {
  const KAI = '00000000-0000-0000-0000-0000000000a3';
  const LEA = '00000000-0000-0000-0000-0000000000b3';
  const star = async (who: string | null, text: string) =>
    ((await as(who, 'select public.star_out($1) as s', [text])).rows[0] as { s: string }).s;

  beforeAll(async () => {
    await signUp(KAI, { name: 'Kai' });
    await signUp(LEA, { name: 'Lea' });
  });

  it('stars out the blocked words for anybody, guests included, as whole words in any case', async () => {
    await db.query("insert into public.blocked_words (word) values ('darn'), ('silly goose')");
    expect(await star(null, 'Darn, a SILLY goose! darnation')).toBe('****, a ***********! darnation');
    expect(await star(KAI, 'all fine')).toBe('all fine');
    expect(await star(null, 'x'.repeat(1500))).toHaveLength(1000);
    await db.query('delete from public.blocked_words');
    expect(await star(null, 'darn')).toBe('darn');
  });

  it('a report from the table keeps what the player said there, at most 20 short lines', async () => {
    const said = Array.from({ length: 25 }, (_, i) => (i === 24 ? 'y'.repeat(300) : `line ${i}`));
    const status = (
      await as(KAI, 'select public.report_table_player($1, $2, $3, $4) as s', [
        LEA,
        'hate',
        'At the table',
        JSON.stringify(said),
      ])
    ).rows[0] as { s: string };
    expect(status.s).toBe('sent');
    const row = (
      await db.query<{ reason: string; details: string; table_chat: string[]; recent_messages: unknown[] }>(
        "select * from public.reports where reported_username = 'Lea'",
      )
    ).rows[0]!;
    expect(row).toMatchObject({ reason: 'hate', details: 'At the table', recent_messages: [] });
    expect(row.table_chat).toHaveLength(20);
    expect(row.table_chat).toContain('line 5');
    expect(row.table_chat).not.toContain('line 4');
    expect(Math.max(...row.table_chat.map((l) => l.length))).toBe(200);
  });

  it('refuses what report_player refuses, and keeps nothing but a list of lines', async () => {
    const report = async (who: string, why: string, said: unknown) =>
      (
        (await as(KAI, 'select public.report_table_player($1, $2, null, $3) as s', [who, why, JSON.stringify(said)]))
          .rows[0] as { s: string }
      ).s;
    expect(await report(LEA, 'boring', [])).toBe('invalid');
    expect(await report(KAI, 'spam', [])).toBe('yourself');
    expect(await report('00000000-0000-0000-0000-00000000ffff', 'spam', [])).toBe('not_found');
    expect(await report(LEA, 'spam', { not: 'a list' })).toBe('sent');
    const kept = (
      await db.query<{ table_chat: unknown }>("select table_chat from public.reports where reason = 'spam'")
    ).rows;
    expect(kept.at(-1)!.table_chat).toEqual([]);
    await expect(as(null, `select public.report_table_player('${LEA}', 'spam', null, '[]')`)).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('designs', () => {
  const MIA = '00000000-0000-0000-0000-0000000000a4';
  const NOA = '00000000-0000-0000-0000-0000000000b4';
  const mine = async (who: string) => (await as(who, 'select * from public.my_designs()')).rows;
  const set = async (who: string | null, game: string, design: string | null) =>
    ((await as(who, 'select public.set_design($1, $2) as ok', [game, design])).rows[0] as { ok: boolean }).ok;

  beforeAll(async () => {
    await signUp(MIA, { name: 'Mia' });
    await signUp(NOA, { name: 'Noa' });
  });

  it('keeps each player their own two designs, which nobody else can read or change', async () => {
    expect(await mine(MIA)).toEqual([]); // nothing chosen yet
    expect(await set(MIA, 'gur', 'royalGold')).toBe(true);
    expect(await mine(MIA)).toEqual([{ gur: 'royalGold', pishpirik: 'classic' }]);
    expect(await set(MIA, 'pishpirik', 'kosovo')).toBe(true);
    expect(await set(MIA, 'gur', 'eagle')).toBe(true);
    expect(await mine(MIA)).toEqual([{ gur: 'eagle', pishpirik: 'kosovo' }]);
    expect(await mine(NOA)).toEqual([]);
    await expect(as(NOA, 'select * from public.player_designs')).rejects.toThrow(/permission denied/);
    await expect(as(NOA, `update public.player_designs set gur = 'classic'`)).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select * from public.my_designs()')).rejects.toThrow(/permission denied/);
    await expect(as(null, "select public.set_design('gur', 'eagle')")).rejects.toThrow(/permission denied/);
  });

  it('knows exactly the designs the game server knows, and refuses any other game or design', async () => {
    for (const id of THEME_IDS) expect(await set(NOA, 'pishpirik', id)).toBe(true);
    expect(await set(NOA, 'pishpirik', 'diamond')).toBe(false);
    expect(await set(NOA, 'chess', 'eagle')).toBe(false);
    expect(await set(NOA, 'gur', null)).toBe(false);
    expect(await mine(NOA)).toEqual([{ gur: 'classic', pishpirik: THEME_IDS.at(-1) }]);
  });

  it('goes with the account', async () => {
    await as(MIA, 'select public.delete_account()');
    expect((await db.query('select 1 from public.player_designs where id = $1', [MIA])).rows).toEqual([]);
  });
});

describe('deleting messages', () => {
  const KAI = '00000000-0000-0000-0000-0000000000a5';
  const LEA = '00000000-0000-0000-0000-0000000000b5';
  const MOS = '00000000-0000-0000-0000-0000000000c5';
  type Sent = { status: string; id: string };

  const send = async (me: string, to: string, message: string) =>
    ((await as(me, 'select * from public.send_message($1, $2)', [to, message])).rows[0] as Sent).id;
  const thread = async (me: string, other: string) =>
    ((await as(me, 'select * from public.conversation($1)', [other])).rows as { body: string }[]).map((l) => l.body);
  const chats = async (me: string) =>
    (
      (await as(me, 'select * from public.my_conversations()')).rows as {
        username: string;
        last_body: string;
        unread: number;
      }[]
    ).map((c) => `${c.username.replace(/\d+$/, '')}:${c.last_body}:${c.unread}`);
  const unsend = async (me: string, id: string) =>
    ((await as(me, 'select public.unsend_message($1) as ok', [id])).rows[0] as { ok: boolean }).ok;
  const hide = async (me: string, id: string) =>
    ((await as(me, 'select public.hide_message($1) as ok', [id])).rows[0] as { ok: boolean }).ok;

  beforeAll(async () => {
    await signUp(KAI, { name: 'Kai' });
    await signUp(LEA, { name: 'Lea' });
    await signUp(MOS, { name: 'Mos' });
    await as(KAI, 'select * from public.add_friend($1)', [(await profile(LEA)).public_id]);
    await as(LEA, 'select public.accept_friend($1)', [KAI]);
  });

  it('only whoever sent a message can unsend it, and then it is gone for both', async () => {
    const one = await send(KAI, LEA, 'one');
    const oops = await send(KAI, LEA, 'oops');
    expect(await unsend(LEA, oops)).toBe(false); // not hers
    expect(await unsend(MOS, oops)).toBe(false); // not his
    expect(await thread(LEA, KAI)).toEqual(['oops', 'one']);
    expect(await chats(LEA)).toEqual(['Kai:oops:2']);

    expect(await unsend(KAI, oops)).toBe(true);
    expect(await unsend(KAI, oops)).toBe(false); // already gone
    expect(await thread(KAI, LEA)).toEqual(['one']);
    expect(await thread(LEA, KAI)).toEqual(['one']);
    expect(await chats(LEA)).toEqual(['Kai:one:1']); // and it is no longer unread
    expect(one).toBeTruthy();
  });

  it('delete for me: gone from your side only, unread included; nobody else can', async () => {
    const hello = await send(LEA, KAI, 'hello');
    await send(LEA, KAI, 'how are you');
    expect(await hide(MOS, hello)).toBe(false); // not in his conversations
    expect(await hide(KAI, hello)).toBe(true);
    expect(await hide(KAI, hello)).toBe(true); // twice is fine
    expect(await thread(KAI, LEA)).toEqual(['how are you', 'one']);
    expect(await thread(LEA, KAI)).toEqual(['how are you', 'hello', 'one']); // she still has it
    expect(await chats(KAI)).toEqual(['Lea:how are you:1']);

    // deleting the last one shows the one before it in the list
    const last = ((await as(KAI, 'select * from public.conversation($1)', [LEA])).rows as { id: string }[])[0]!.id;
    expect(await hide(KAI, last)).toBe(true);
    expect(await chats(KAI)).toEqual(['Lea:one:0']);

    // the table is closed, and nothing works signed out
    await expect(as(KAI, 'select * from public.message_hides')).rejects.toThrow(/permission denied/);
    await expect(as(null, `select public.hide_message(${hello})`)).rejects.toThrow(/permission denied/);
    await expect(as(null, `select public.unsend_message(${hello})`)).rejects.toThrow(/permission denied/);
  });

  it('a conversation you emptied for yourself leaves your list, until a new message comes', async () => {
    for (const body of await thread(KAI, LEA)) expect(body).toBeTruthy();
    const ids = ((await as(KAI, 'select * from public.conversation($1)', [LEA])).rows as { id: string }[]).map(
      (l) => l.id,
    );
    for (const id of ids) await hide(KAI, id);
    expect(await chats(KAI)).toEqual([]);
    expect(await chats(LEA)).toEqual(['Kai:how are you:1']); // hers is untouched (Kai's "one" still unread)
    await send(LEA, KAI, 'still there?');
    expect(await chats(KAI)).toEqual(['Lea:still there?:1']);
    expect(await thread(KAI, LEA)).toEqual(['still there?']);
  });

  it('an unsent message takes its hides with it, and an account takes its hides', async () => {
    const id = await send(KAI, LEA, 'gone soon');
    await hide(LEA, id);
    await unsend(KAI, id);
    expect((await db.query('select 1 from public.message_hides where message = $1', [id])).rows).toEqual([]);
    await as(KAI, 'select public.delete_account()');
    expect((await db.query('select 1 from public.message_hides where owner = $1', [KAI])).rows).toEqual([]);
  });
});

describe('deleting a chat', () => {
  const NIA = '00000000-0000-0000-0000-0000000000a6';
  const OTO = '00000000-0000-0000-0000-0000000000b6';
  const PIA = '00000000-0000-0000-0000-0000000000c6';
  type Sent = { status: string; id: string };
  const send = async (me: string, to: string, message: string) =>
    ((await as(me, 'select * from public.send_message($1, $2)', [to, message])).rows[0] as Sent).id;
  const thread = async (me: string, other: string) =>
    ((await as(me, 'select * from public.conversation($1)', [other])).rows as { body: string }[]).map((l) => l.body);
  const chats = async (me: string) =>
    ((await as(me, 'select * from public.my_conversations()')).rows as { username: string; last_body: string }[]).map(
      (c) => `${c.username.replace(/\d+$/, '')}:${c.last_body}`,
    );
  const deleteChat = async (me: string, other: string) =>
    ((await as(me, 'select public.hide_conversation($1) as n', [other])).rows[0] as { n: number }).n;

  beforeAll(async () => {
    for (const [id, name] of [
      [NIA, 'Nia'],
      [OTO, 'Oto'],
      [PIA, 'Pia'],
    ] as const)
      await signUp(id, { name });
    for (const other of [OTO, PIA]) {
      await as(NIA, 'select * from public.add_friend($1)', [(await profile(other)).public_id]);
      await as(other, 'select public.accept_friend($1)', [NIA]);
    }
  });

  it('takes the chat off your list only; the other player keeps it, and a new message brings it back', async () => {
    await send(NIA, OTO, 'hi Oto');
    await send(OTO, NIA, 'hi Nia');
    await send(NIA, PIA, 'hi Pia');
    // (messages sent in the same millisecond have no order between them, so these are compared as sets)
    expect((await chats(NIA)).sort()).toEqual(['Oto:hi Nia', 'Pia:hi Pia']);

    expect(await deleteChat(NIA, OTO)).toBe(2);
    expect(await chats(NIA)).toEqual(['Pia:hi Pia']);
    expect(await thread(NIA, OTO)).toEqual([]);
    expect(await thread(OTO, NIA)).toEqual(['hi Nia', 'hi Oto']); // Oto keeps everything
    expect(await deleteChat(NIA, OTO)).toBe(0); // already gone

    await send(OTO, NIA, 'still there?');
    expect((await chats(NIA)).sort()).toEqual(['Oto:still there?', 'Pia:hi Pia']);
    expect(await thread(NIA, OTO)).toEqual(['still there?']);
  });

  it('only for whoever asks, and not signed out', async () => {
    expect(await deleteChat(PIA, OTO)).toBe(0); // nothing between them
    expect(await chats(NIA)).toContain('Pia:hi Pia');
    await expect(as(null, `select public.hide_conversation('${OTO}')`)).rejects.toThrow(/permission denied/);
  });
});

describe('the shop, coins, stats and titles', () => {
  const RIA = '00000000-0000-0000-0000-0000000000a7';
  const SAM = '00000000-0000-0000-0000-0000000000b7';
  const OWN = '00000000-0000-0000-0000-0000000000c7';

  /** Runs statements as the game server (the project's secret key). */
  async function asServer(sql: string, params: unknown[] = []) {
    await db.exec('set role service_role;');
    try {
      return await db.query(sql, params);
    } finally {
      await db.exec('reset role;');
    }
  }
  const record = async (report: object) =>
    ((await asServer('select public.record_game($1) as r', [JSON.stringify(report)])).rows[0] as { r: unknown }).r as {
      coins: number;
      title: string | null;
      achievements: string[];
    };
  const shop = async (who: string) =>
    ((await as(who, 'select public.my_shop() as s')).rows[0] as { s: Record<string, unknown> }).s as {
      coins: number;
      owner: boolean;
      owned: string[];
      loadout: Record<string, string>;
      dailyStreak: number;
      dailyWaiting: boolean;
      dailyDay: number;
      dailyNext: number;
    };
  const buy = async (who: string, item: string) =>
    ((await as(who, 'select public.buy_with_coins($1) as r', [item])).rows[0] as { r: string }).r;
  const use = async (who: string, kind: string, design: string) =>
    ((await as(who, 'select public.use_item($1, $2) as r', [kind, design])).rows[0] as { r: boolean }).r;
  const give = (who: string, coins: number) =>
    db.query(
      'insert into public.wallets (player, coins) values ($1, $2) on conflict (player) do update set coins = $2',
      [who, coins],
    );
  const card = async (publicId: string, who: string | null = null) =>
    ((await as(who, 'select public.player_card($1) as c', [publicId])).rows[0] as { c: Record<string, unknown> }).c as {
      username: string;
      owner: boolean;
      loadout: Record<string, string>;
      games: Record<
        'gur' | 'pishpirik',
        { played: number; won: number; title: string; bestStreak: number; counts: Record<string, number> }
      >;
      achievements: string[];
    };

  beforeAll(async () => {
    await signUp(RIA, { name: 'Ria' });
    await signUp(SAM, { name: 'Sam' });
    await signUp(OWN, { name: 'Owner' });
  });

  it('lists 4 designs for coins and 6 for money, six kinds each, sets, and 10 avatars for coins; anyone can look', async () => {
    const items = (await as(null, 'select * from public.shop_catalogue()')).rows as {
      id: string;
      kind: string;
      coins: number | null;
      euro_cents: number | null;
      contents: string[] | null;
    }[];
    const forCoins = items.filter((i) => i.coins !== null && i.kind !== 'avatar' && i.kind !== 'set');
    const forMoney = items.filter((i) => i.euro_cents !== null && i.kind !== 'set');
    expect(new Set(forCoins.map((i) => i.id.split(':')[1])).size).toBe(4);
    expect(new Set(forMoney.map((i) => i.id.split(':')[1])).size).toBe(6);
    expect(forCoins).toHaveLength(24);
    expect(forMoney).toHaveLength(36);
    expect(items.filter((i) => i.kind === 'avatar' && i.coins === 1500)).toHaveLength(10);
    expect(items.find((i) => i.id === 'cards:emeraldFelt')).toMatchObject({ coins: 4000, euro_cents: null });
    expect(items.find((i) => i.id === 'table:emeraldFelt')).toMatchObject({ coins: 5000 });
    expect(items.find((i) => i.id === 'cards:kosovoDiamond')).toMatchObject({ coins: null, euro_cents: 299 });
    expect(items.find((i) => i.id === 'set:kosovoDiamond')).toMatchObject({
      euro_cents: 999,
      contents: ['cards', 'tiles', 'table', 'rack', 'frame', 'chat'].map((k) => `${k}:kosovoDiamond`),
    });
    expect(items.find((i) => i.id === 'set:emeraldFelt')).toMatchObject({ coins: 16000 });
    expect(items.find((i) => i.id === 'set:allPremium')!.contents).toHaveLength(36);
    // the tables themselves stay closed
    for (const table of ['shop_items', 'wallets', 'coin_ledger', 'owned_items', 'loadouts', 'game_stats', 'staff']) {
      await expect(as(RIA, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    }
  });

  it('puts a whole set to use in one go: all of it when all of it is yours, else nothing; the avatar stays', async () => {
    const TIA = '00000000-0000-0000-0000-0000000000c9';
    await signUp(TIA, { name: 'Tia' });
    const useSet = async (who: string | null, design: string | null) =>
      ((await as(who, 'select public.use_set($1) as r', [design])).rows[0] as { r: boolean }).r;
    await expect(useSet(null, 'emeraldFelt')).rejects.toThrow(/permission denied/);
    await give(TIA, 16000 + 4000 + 1500);
    expect(await buy(TIA, 'avatar:jokerSmile')).toBe('ok');
    expect(await use(TIA, 'avatar', 'jokerSmile')).toBe(true);
    // one piece of it is not the set
    expect(await buy(TIA, 'cards:arcticBlue')).toBe('ok');
    expect(await useSet(TIA, 'arcticBlue')).toBe(false);
    expect((await shop(TIA)).loadout).toEqual({ avatar: 'jokerSmile' });
    expect(await buy(TIA, 'set:emeraldFelt')).toBe('ok');
    expect(await useSet(TIA, 'emeraldFelt')).toBe(true);
    const pieces = ['cards', 'tiles', 'table', 'rack', 'frame', 'chat'];
    const worn = (design: string) => ({ avatar: 'jokerSmile', ...Object.fromEntries(pieces.map((p) => [p, design])) });
    expect((await shop(TIA)).loadout).toEqual(worn('emeraldFelt'));
    for (const nothing of ['noSuchDesign', '', null]) expect(await useSet(TIA, nothing)).toBe(false);
    expect((await shop(TIA)).loadout).toEqual(worn('emeraldFelt'));
    expect(await useSet(TIA, 'classic')).toBe(true);
    expect((await shop(TIA)).loadout).toEqual(worn('classic'));
  });

  it('only the game server pays coins for a game, up to 400 a day, with +50 for the first win of the day', async () => {
    const report = { player: RIA, game: 'gur', coins: 30, played: 0, won: null, counts: { closes: 1 } };
    await expect(as(RIA, 'select public.record_game($1)', [JSON.stringify(report)])).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(null, 'select public.record_game($1)', [JSON.stringify(report)])).rejects.toThrow(
      /permission denied/,
    );

    // a closed round: 30, and the first close (+100)
    expect(await record(report)).toEqual({ coins: 130, title: null, achievements: ['gur:firstClose'] });
    // a won game: the first win of the day, once
    expect((await record({ player: RIA, game: 'gur', coins: 0, played: 1, won: true })).coins).toBe(50);
    expect((await record({ player: RIA, game: 'gur', coins: 0, played: 1, won: true })).coins).toBe(0);
    // the day's cap on game coins
    expect((await record({ player: RIA, game: 'gur', coins: 300, played: 0 })).coins).toBe(300);
    expect((await record({ player: RIA, game: 'gur', coins: 300, played: 0 })).coins).toBe(70);
    expect((await record({ player: RIA, game: 'gur', coins: 10, played: 0 })).coins).toBe(0);
    expect((await shop(RIA)).coins).toBe(130 + 50 + 300 + 70);
  });

  it('counts stats and win streaks, pays a title when reached, and shows it all on the public card', async () => {
    for (let i = 0; i < 7; i++)
      await record({
        player: SAM,
        game: 'pishpirik',
        coins: 0,
        played: 1,
        won: true,
        counts: { pishpiriks: 2, bestInGame: 2 + i },
      });
    const last = await record({
      player: SAM,
      game: 'pishpirik',
      coins: 0,
      played: 1,
      won: false,
      counts: { pishpiriks: 1, bestInGame: 1 },
    });
    expect(last.achievements).toEqual([]);
    const sam = (await profile(SAM)).public_id;
    const seen = await card(sam); // a guest may look
    expect(seen.games.pishpirik).toMatchObject({
      played: 8,
      won: 7,
      title: 'amateur', // 7 Pishpirik wins
      bestStreak: 7,
      counts: { pishpiriks: 15, bestInGame: 8 },
    });
    expect(seen.games.gur).toMatchObject({ played: 0, won: 0, title: 'beginner' });
    expect(seen.achievements).toEqual(
      expect.arrayContaining(['pishpirik:first', 'pishpirik:five', 'pishpirik:streak5']),
    );
    // amateur pays 200, the achievements 100 + 500 + 500, plus the first win of the day
    expect((await shop(SAM)).coins).toBe(200 + 100 + 500 + 500 + 50);
  });

  it('buys with coins: not with too few, not twice, not what costs money; a set gives all six pieces', async () => {
    await give(RIA, 3000);
    expect(await buy(RIA, 'cards:emeraldFelt')).toBe('notEnough');
    expect(await buy(RIA, 'frame:emeraldFelt')).toBe('ok');
    expect(await buy(RIA, 'frame:emeraldFelt')).toBe('owned');
    expect(await buy(RIA, 'cards:kosovoDiamond')).toBe('notForCoins');
    expect(await buy(RIA, 'cards:nothing')).toBe('unknown');
    expect((await shop(RIA)).coins).toBe(0);
    await give(RIA, 16000);
    expect(await buy(RIA, 'set:emeraldFelt')).toBe('ok');
    expect((await shop(RIA)).owned).toEqual(
      expect.arrayContaining(['cards:emeraldFelt', 'table:emeraldFelt', 'chat:emeraldFelt']),
    );
    expect(await buy(RIA, 'set:emeraldFelt')).toBe('owned');
    const spent = (
      await db.query("select sum(amount)::int as s from public.coin_ledger where player = $1 and reason like 'buy:%'", [
        RIA,
      ])
    ).rows[0] as { s: number };
    expect(spent.s).toBe(-19000);
  });

  it('uses only what you own (Classic always), and others see it on your card', async () => {
    expect(await use(RIA, 'cards', 'emeraldFelt')).toBe(true);
    expect(await use(RIA, 'tiles', 'arcticBlue')).toBe(false);
    expect(await use(RIA, 'tiles', 'classic')).toBe(true);
    expect(await use(RIA, 'shoes', 'classic')).toBe(false);
    expect((await shop(RIA)).loadout).toEqual({ cards: 'emeraldFelt', tiles: 'classic' });
    expect((await card((await profile(RIA)).public_id, SAM)).loadout).toEqual({
      cards: 'emeraldFelt',
      tiles: 'classic',
    });
  });

  it('a daily bonus once a day, growing with the streak; 5 coins for a bots game, five a day', async () => {
    const daily = async () => ((await as(SAM, 'select public.claim_daily() as d')).rows[0] as { d: number }).d;
    const before = (await shop(SAM)).coins;
    expect(await shop(SAM)).toMatchObject({ dailyWaiting: true, dailyDay: 1, dailyNext: 10 });
    expect(await daily()).toBe(10);
    expect(await daily()).toBe(0);
    expect((await shop(SAM)).dailyWaiting).toBe(false);
    // came back the next day: day 2 of the streak
    await db.query('update public.wallets set daily_last = current_date - 1 where player = $1', [SAM]);
    expect(await shop(SAM)).toMatchObject({ dailyWaiting: true, dailyDay: 2, dailyNext: 15 });
    expect(await daily()).toBe(15);
    // missed a day: the streak starts again
    await db.query('update public.wallets set daily_last = current_date - 2 where player = $1', [SAM]);
    expect(await daily()).toBe(10);
    const practice = async () => ((await as(SAM, 'select public.claim_practice() as p')).rows[0] as { p: number }).p;
    for (let i = 0; i < 5; i++) expect(await practice()).toBe(5);
    expect(await practice()).toBe(0);
    expect((await shop(SAM)).coins).toBe(before + 10 + 15 + 10 + 25);
    await expect(as(null, 'select public.claim_daily()')).rejects.toThrow(/permission denied/);
  });

  it('moves coins one request at a time: each takes the player wallet before it looks', async () => {
    // Two taps at once each looked before the other had finished: an item was paid for twice, and
    // more than five bots games a day paid. This database has only one connection, so the test reads
    // the functions instead (0013 was tried with many connections at once on a full Postgres).
    const looks = {
      buy_with_coins: 'from public.owned_items',
      claim_practice: 'from public.coin_ledger',
      claim_mission: 'from public.coin_ledger',
      claim_daily: 'daily_last = current_date',
    };
    for (const [name, look] of Object.entries(looks)) {
      const { rows } = await db.query<{ code: string }>('select prosrc as code from pg_proc where proname = $1', [
        name,
      ]);
      const code = rows[0]!.code;
      const takes = Math.max(code.indexOf('public.take_wallet(me)'), code.indexOf('for update'));
      expect(takes, name).toBeGreaterThan(0);
      expect(code.indexOf(look), name).toBeGreaterThan(takes);
    }
    // it is a tool of the database's own functions: no player can hold a wallet up with it
    await expect(as(SAM, 'select public.take_wallet($1)', [SAM])).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select public.take_wallet($1)', [SAM])).rejects.toThrow(/permission denied/);
  });

  it('the owners (by player id) own everything and wear #owner', async () => {
    await db.query("update public.profiles set public_id = '63589976' where id = $1", [OWN]);
    await db.exec(migration); // as when it runs on the real database, where the owners already have profiles
    const mine = await shop(OWN);
    expect(mine.owner).toBe(true);
    expect(mine.owned).toContain('table:kosovoDiamond');
    expect(mine.owned).toContain('avatar:jokerSmile');
    expect(await use(OWN, 'table', 'infernoOnyx')).toBe(true);
    expect(await buy(OWN, 'set:emeraldFelt')).toBe('owned');
    expect((await card('63589976')).owner).toBe(true);
    expect((await card((await profile(RIA)).public_id)).owner).toBe(false);
  });

  it('goes with the account', async () => {
    await as(RIA, 'select public.delete_account()');
    for (const table of ['wallets', 'coin_ledger', 'owned_items', 'loadouts', 'game_stats', 'achievements']) {
      expect((await db.query(`select 1 from public.${table} where player = $1`, [RIA])).rows).toEqual([]);
    }
  });
});
