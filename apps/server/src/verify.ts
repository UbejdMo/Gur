/**
 * Checks who a signed-in player is. The app sends the token it got when the player signed
 * in with Google; this asks Supabase (which issued it) whose it is, and reads that player's
 * profile. The server never takes a player's word for their name.
 */
import type { SignedInPlayer } from './lobby';
import { lookOf } from './rewards';
import type { LookUp, Recorder } from './rewards';

export type Verifier = (token: string) => Promise<SignedInPlayer | null>;

/** Pictures are only ever shown from https addresses of a sane length. */
export function safePictureUrl(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length <= 500 && /^https:\/\/[^\s"'<>]+$/.test(raw) ? raw : null;
}

/**
 * A verifier for a Supabase project. `key` is the project's publishable key (the one that is
 * safe to show in public); the player's own token decides what may be read.
 * Returns null when the token is not valid (any more), or the player has no profile.
 */
export function supabaseVerifier(url: string, key: string, fetcher: typeof fetch = fetch): Verifier {
  const base = url.replace(/\/+$/, '');
  return async (token) => {
    const headers = { apikey: key, Authorization: `Bearer ${token}` };
    const signal = AbortSignal.timeout(8_000);

    const who = await fetcher(`${base}/auth/v1/user`, { headers, signal });
    if (!who.ok) return null;
    const user = (await who.json()) as { id?: unknown };
    if (typeof user.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(user.id)) return null;

    const found = await fetcher(
      `${base}/rest/v1/profiles?id=eq.${user.id}&select=username,public_id,avatar_url&limit=1`,
      { headers, signal },
    );
    if (!found.ok) throw new Error(`Reading the profile failed: ${found.status}`);
    const [profile] = (await found.json()) as { username?: unknown; public_id?: unknown; avatar_url?: unknown }[];
    if (!profile || typeof profile.username !== 'string' || typeof profile.public_id !== 'string') return null;

    return {
      userId: user.id,
      username: profile.username,
      publicId: profile.public_id,
      avatarUrl: safePictureUrl(profile.avatar_url),
    };
  };
}

export type FriendsCheck = (token: string, userId: string) => Promise<boolean>;

/**
 * Asks the database whether the player whose token this is has `userId` among their friends
 * (accepted, not just asked). It reads the player's own list, as the app does, so it can see
 * nothing the player could not.
 */
export function supabaseFriendsCheck(url: string, key: string, fetcher: typeof fetch = fetch): FriendsCheck {
  const base = url.replace(/\/+$/, '');
  return async (token, userId) => {
    const answer = await fetcher(`${base}/rest/v1/rpc/my_friends`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8_000),
    });
    if (!answer.ok) return false;
    const rows = (await answer.json()) as { id?: unknown; state?: unknown }[];
    return Array.isArray(rows) && rows.some((row) => row.id === userId && row.state === 'friend');
  };
}

/** What the game server asks of the database for the chat at a table. */
export interface TableTools {
  starOut: (text: string) => Promise<string>;
  reportPlayer: (token: string, userId: string, why: string, note: string, said: string[]) => Promise<string>;
  blockPlayer: (token: string, userId: string) => Promise<void>;
}

/**
 * The database's functions for the chat at a table: starring out words on the owner's list
 * (anyone may ask, so guests' lines are cleaned too), and reporting and blocking, which act for
 * the player whose token is given.
 */
export function supabaseTableTools(url: string, key: string, fetcher: typeof fetch = fetch): TableTools {
  const base = url.replace(/\/+$/, '');
  const call = async (name: string, args: object, token?: string): Promise<unknown> => {
    const answer = await fetcher(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8_000),
    });
    if (!answer.ok) throw new Error(`${name} answered ${answer.status}`);
    const text = await answer.text();
    return text ? (JSON.parse(text) as unknown) : null;
  };
  return {
    starOut: async (text) => {
      const starred = await call('star_out', { message: text });
      return typeof starred === 'string' ? starred : text;
    },
    reportPlayer: async (token, userId, why, note, said) =>
      String(await call('report_table_player', { who: userId, why, note: note || null, said }, token)),
    blockPlayer: async (token, userId) => {
      await call('block_player', { who: userId }, token);
    },
  };
}

/**
 * Records games for the players' accounts (`record_game`, which only the project's secret key may
 * call). The secret key goes on the `apikey` header only: it is not a token. It lives in the
 * host's settings (SUPABASE_SECRET_KEY), never in the repository.
 */
export function supabaseRecorder(url: string, secretKey: string, fetcher: typeof fetch = fetch): Recorder {
  const base = url.replace(/\/+$/, '');
  return async (report) => {
    const answer = await fetcher(`${base}/rest/v1/rpc/record_game`, {
      method: 'POST',
      headers: { apikey: secretKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ report }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!answer.ok) throw new Error(`Recording a game failed: ${answer.status}`);
    const got = (await answer.json()) as { coins?: unknown; title?: unknown; achievements?: unknown } | null;
    if (!got) return null;
    return {
      coins: typeof got.coins === 'number' ? got.coins : 0,
      title: typeof got.title === 'string' ? got.title : null,
      achievements: Array.isArray(got.achievements)
        ? got.achievements.filter((a): a is string => typeof a === 'string')
        : [],
    };
  };
}

/** Reads what a player uses and has earned from their public card (`player_card`, open to anyone). */
export function supabaseLooks(url: string, key: string, fetcher: typeof fetch = fetch): LookUp {
  const base = url.replace(/\/+$/, '');
  return async (publicId) => {
    const answer = await fetcher(`${base}/rest/v1/rpc/player_card`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_public_id: publicId }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!answer.ok) return null;
    return lookOf(await answer.json());
  };
}
