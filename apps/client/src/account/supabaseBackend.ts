import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform } from 'react-native';
import type { AuthBackend, Profile } from './account';
import type { AddStatus, FriendsBackend, Person } from './friends';
import { toBoard } from './leaderboard';
import type { LeaderboardBackend } from './leaderboard';
import type { Blocked, Chat, Line, MessagesBackend, ReportStatus, SendStatus } from './messages';
import { cleanLoadout, toMissions } from './shop';
import type { BuyStatus, GameStats, Kind, PlayerCard, ShopBackend, ShopItem } from './shop';
import { strings } from '@/i18n';

type Row = { id: string; public_id: string; username: string; avatar_url: string | null };
const COLUMNS = 'id, public_id, username, avatar_url';
const toProfile = (row: Row): Profile => ({
  id: row.id,
  publicId: row.public_id,
  username: row.username,
  avatarUrl: row.avatar_url,
});

/**
 * Accounts kept in a Supabase project: Google sign-in through Supabase Auth, and the
 * `profiles` table from supabase/migrations. The sign-in is remembered by the browser and
 * picked up again when the player comes back from Google.
 */
type LineRow = { id: number; from_me: boolean; body: string; created_at: string; read_at: string | null };
const toLine = (row: LineRow): Line => ({
  id: Number(row.id),
  fromMe: row.from_me,
  body: row.body,
  at: row.created_at,
  readAt: row.read_at,
});

type ItemRow = {
  id: string;
  kind: string;
  design: string;
  coins: number | null;
  euro_cents: number | null;
  contents: string[] | null;
};

const toStats = (raw: unknown): GameStats => {
  const g = (raw ?? {}) as Record<string, unknown>;
  const counts: Record<string, number> = {};
  if (g.counts && typeof g.counts === 'object') {
    for (const [key, value] of Object.entries(g.counts)) if (typeof value === 'number') counts[key] = value;
  }
  return {
    played: Number(g.played ?? 0),
    won: Number(g.won ?? 0),
    bestStreak: Number(g.bestStreak ?? 0),
    counts,
    title: typeof g.title === 'string' ? g.title : 'beginner',
  };
};

/** A player's public card, as `player_card` answers it; null when there is no such player. */
export function toCard(raw: unknown): PlayerCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const games = (c.games ?? {}) as Record<string, unknown>;
  return {
    username: String(c.username ?? ''),
    publicId: String(c.publicId ?? ''),
    avatarUrl: typeof c.avatarUrl === 'string' ? c.avatarUrl : null,
    owner: c.owner === true,
    loadout: cleanLoadout(c.loadout),
    games: { gur: toStats(games.gur), pishpirik: toStats(games.pishpirik) },
    achievements: Array.isArray(c.achievements) ? c.achievements.filter((a): a is string => typeof a === 'string') : [],
  };
}

/**
 * The phone app's own address that a sign-in comes back to: gur://signed-in in the store apps; in
 * Expo Go one under exp:// that changes with each version. Supabase's allowed addresses must cover
 * both (`exp://u.expo.dev/**` and `gur://**`, and nothing wider: docs/sign-in-setup.md).
 */
export const PHONE_SIGNED_IN_PATH = 'signed-in';

/** The one-time code in the address the sheet came back to (a phone has the standard URL: Expo's). */
function codeIn(address: string): string | null {
  try {
    return new URL(address).searchParams.get('code') || null;
  } catch {
    return null;
  }
}

/**
 * Signing in from the phone app. Google opens in the phone's sign-in sheet (Apple's or Android's,
 * never a page of the app, so the app never sees the password), which closes when Supabase sends
 * it back to the app's own address with a one-time code. That code, with a secret only this phone
 * has (PKCE: phoneCrypto.native.ts), becomes the sign-in. As on the web it resolves to an error in
 * words, or null: signed in, or the player closed the sheet.
 */
export async function signInOnPhone(client: Pick<SupabaseClient, 'auth'>): Promise<string | null> {
  const failed = strings().profile.signInFailed;
  const back = Linking.createURL(PHONE_SIGNED_IN_PATH);
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    // Google always asks which account: after signing out, you can sign in as someone else.
    options: { redirectTo: back, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) return failed;
  const result = await WebBrowser.openAuthSessionAsync(data.url, back);
  if (result.type !== 'success') return null;
  const code = codeIn(result.url);
  if (!code) return failed;
  const { error: refused } = await client.auth.exchangeCodeForSession(code);
  return refused ? failed : null;
}

/** A request without an answer after this long has failed: a phone that lost its connection never says so. */
export const REQUEST_MS = 20_000;

/** `fetch`, given up after REQUEST_MS. */
export async function fetchInTime(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), REQUEST_MS);
  const stop = () => giveUp.abort();
  init.signal?.addEventListener('abort', stop);
  try {
    return await fetch(input, { ...init, signal: giveUp.signal });
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', stop);
  }
}

export function supabaseBackend(
  url: string,
  key: string,
): AuthBackend & {
  friends: FriendsBackend;
  messages: MessagesBackend;
  shop: ShopBackend;
  leaderboard: LeaderboardBackend;
} {
  const onWeb = Platform.OS === 'web';
  const client = createClient(url, key, {
    global: { fetch: fetchInTime },
    auth: {
      flowType: 'pkce',
      // On the web Google comes back to the page with a code in its address; a phone app gets it
      // from the sign-in sheet instead (signInOnPhone).
      detectSessionInUrl: onWeb,
      persistSession: true,
      autoRefreshToken: true,
      // A phone has no browser storage: the app installs one (phoneStorage.native.ts), and the
      // sign-in is kept there, so the phone app stays signed in when it is opened again.
      ...(onWeb ? {} : { storage: globalThis.localStorage }),
    },
  });
  // A phone app's clock stops in the background: the sign-in is kept fresh only while it is open.
  if (!onWeb) {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });
  }
  return {
    // The leaderboards (supabase/migrations/0011_leaderboards.sql): anyone may look at everyone's;
    // the friends' board is the caller's own.
    leaderboard: {
      board: async (game, period, scope) => {
        const { data, error } = await client.rpc('leaderboard', {
          board_game: game,
          board_period: period,
          board_scope: scope,
        });
        if (error) throw new Error(error.message);
        return toBoard(data);
      },
    },
    // The shop (supabase/migrations/0009_shop.sql): the functions only ever act for the caller.
    shop: {
      catalogue: async () => {
        const { data, error } = await client.rpc('shop_catalogue');
        if (error) throw new Error(error.message);
        return ((data ?? []) as ItemRow[]).map((row): ShopItem => ({
          id: row.id,
          kind: row.kind as ShopItem['kind'],
          design: row.design,
          coins: row.coins,
          euroCents: row.euro_cents,
          contents: row.contents,
        }));
      },
      mine: async () => {
        const { data, error } = await client.rpc('my_shop');
        if (error) throw new Error(error.message);
        const got = (data ?? {}) as Record<string, unknown>;
        return {
          coins: Number(got.coins ?? 0),
          owner: got.owner === true,
          owned: Array.isArray(got.owned) ? got.owned.filter((x): x is string => typeof x === 'string') : [],
          loadout: cleanLoadout(got.loadout),
          dailyStreak: Number(got.dailyStreak ?? 0),
          dailyWaiting: got.dailyWaiting === true,
          dailyDay: Number(got.dailyDay ?? 1),
          dailyNext: Number(got.dailyNext ?? 0),
        };
      },
      buy: async (item) => {
        const { data, error } = await client.rpc('buy_with_coins', { item_id: item });
        if (error) throw new Error(error.message);
        return data as BuyStatus;
      },
      use: async (kind: Kind, design: string) => {
        const { data, error } = await client.rpc('use_item', { kind, design });
        return !error && data === true;
      },
      useSet: async (design: string) => {
        const { data, error } = await client.rpc('use_set', { design });
        return !error && data === true;
      },
      claimDaily: async () => {
        const { data, error } = await client.rpc('claim_daily');
        if (error) throw new Error(error.message);
        return Number(data ?? 0);
      },
      claimPractice: async () => {
        const { data, error } = await client.rpc('claim_practice');
        if (error) throw new Error(error.message);
        return Number(data ?? 0);
      },
      card: async (publicId) => {
        const { data, error } = await client.rpc('player_card', { player_public_id: publicId });
        if (error) throw new Error(error.message);
        return toCard(data);
      },
      // The daily missions (supabase/migrations/0012_missions.sql).
      missions: async () => {
        const { data, error } = await client.rpc('my_missions');
        if (error) throw new Error(error.message);
        return toMissions(data);
      },
      claimMission: async (id) => {
        const { data, error } = await client.rpc('claim_mission', { mission: id });
        if (error) throw new Error(error.message);
        return Number(data ?? 0);
      },
    },
    session: async () => {
      const { data, error } = await client.auth.getSession();
      // The sign-in is still kept, only it could not be renewed without a connection: not signed out.
      if (error && isAuthRetryableFetchError(error)) throw error;
      return data.session ? { userId: data.session.user.id, token: data.session.access_token } : null;
    },
    onChange: (listener) => {
      const { data } = client.auth.onAuthStateChange(() => listener());
      return () => data.subscription.unsubscribe();
    },
    signInWithGoogle: async (returnTo) => {
      if (!onWeb) return signInOnPhone(client);
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        // Google always asks which account: after signing out, you can sign in as someone else.
        options: { redirectTo: returnTo, queryParams: { prompt: 'select_account' } },
      });
      return error ? strings().profile.signInFailed : null;
    },
    signOut: async () => {
      // Of this device only, which needs no connection: the phone stays signed in when the player
      // signs out on a computer.
      await client.auth.signOut({ scope: 'local' });
    },
    profile: async (userId) => {
      const { data, error } = await client.from('profiles').select(COLUMNS).eq('id', userId).maybeSingle<Row>();
      if (error) throw new Error(error.message);
      return data ? toProfile(data) : null;
    },
    rename: async (userId, username) => {
      const { data, error } = await client
        .from('profiles')
        .update({ username })
        .eq('id', userId)
        .select(COLUMNS)
        .single<Row>();
      if (data) return { ok: true, profile: toProfile(data) };
      // Postgres codes: 23505 = the name is taken (unique), 23514 = it breaks the shape rule (check);
      // GK001 = our own, a name nobody may have (0014_safer_accounts.sql).
      const reasons = { '23505': 'taken', '23514': 'invalid', GK001: 'refused' } as const;
      return { ok: false, reason: reasons[error?.code as keyof typeof reasons] ?? 'failed' };
    },
    deleteAccount: async () => {
      // `delete_account` (supabase/migrations) removes the caller's own account, and nobody else's.
      const { error } = await client.rpc('delete_account');
      if (error) return false;
      // The account is gone, so there is nothing left to sign out of on the service: just forget it here.
      await client.auth.signOut({ scope: 'local' });
      return true;
    },
    // Friends go through the database's own functions (supabase/migrations), which only act for the caller.
    friends: {
      list: async () => {
        const { data, error } = await client.rpc('my_friends');
        if (error) throw new Error(error.message);
        return (data as (Row & { state: Person['state'] })[]).map((row) => ({ ...toProfile(row), state: row.state }));
      },
      add: async (who) => {
        const { data, error } = await client.rpc('add_friend', { who });
        const answer = (data as { status: AddStatus; username: string | null }[] | null)?.[0];
        if (error || !answer) throw new Error(error?.message ?? 'No answer');
        return answer;
      },
      accept: async (id) => {
        const { error } = await client.rpc('accept_friend', { who: id });
        if (error) throw new Error(error.message);
      },
      remove: async (id) => {
        const { error } = await client.rpc('remove_friend', { who: id });
        if (error) throw new Error(error.message);
      },
    },
    // Messages, blocking and reporting go through the database's own functions too
    // (supabase/migrations/0004_messages.sql), which only act for the caller.
    messages: {
      conversations: async () => {
        const { data, error } = await client.rpc('my_conversations');
        if (error) throw new Error(error.message);
        return (data as (Row & { last_body: string; last_at: string; last_from_me: boolean; unread: number })[]).map(
          (row): Chat => ({
            ...toProfile(row),
            lastBody: row.last_body,
            lastAt: row.last_at,
            lastFromMe: row.last_from_me,
            unread: Number(row.unread),
          }),
        );
      },
      thread: async (other, beforeId) => {
        const { data, error } = await client.rpc('conversation', { other, before_id: beforeId, max_rows: 50 });
        if (error) throw new Error(error.message);
        return (data as LineRow[]).map(toLine);
      },
      send: async (to, body) => {
        const { data, error } = await client.rpc('send_message', { to_player: to, message: body });
        const answer = (data as ({ status: SendStatus } & Partial<LineRow>)[] | null)?.[0];
        if (error || !answer) throw new Error(error?.message ?? 'No answer');
        const line =
          answer.status === 'sent' && answer.id !== undefined && answer.id !== null
            ? toLine({
                id: answer.id,
                from_me: true,
                body: answer.body!,
                created_at: answer.created_at!,
                read_at: null,
              })
            : null;
        return { status: answer.status, line };
      },
      unsend: async (id) => {
        const { data, error } = await client.rpc('unsend_message', { message_id: id });
        if (error) throw new Error(error.message);
        return data === true;
      },
      hide: async (id) => {
        const { data, error } = await client.rpc('hide_message', { message_id: id });
        if (error) throw new Error(error.message);
        return data === true;
      },
      hideChat: async (other) => {
        const { error } = await client.rpc('hide_conversation', { other });
        if (error) throw new Error(error.message);
        return true;
      },
      markRead: async (other) => {
        const { error } = await client.rpc('mark_read', { other });
        if (error) throw new Error(error.message);
      },
      block: async (who) => {
        const { error } = await client.rpc('block_player', { who });
        if (error) throw new Error(error.message);
      },
      unblock: async (who) => {
        const { error } = await client.rpc('unblock_player', { who });
        if (error) throw new Error(error.message);
      },
      blocks: async () => {
        const { data, error } = await client.rpc('my_blocks');
        if (error) throw new Error(error.message);
        return (data as Row[]).map((row): Blocked => toProfile(row));
      },
      report: async (who, why, note) => {
        const { data, error } = await client.rpc('report_player', { who, why, note: note || null });
        if (error) throw new Error(error.message);
        return data as ReportStatus;
      },
    },
  };
}
