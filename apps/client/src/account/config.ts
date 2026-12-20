/**
 * The Supabase project that holds the accounts. Both values are public by design (the
 * "publishable" key only allows what the database's own rules allow), so they can sit here
 * in the open. A build can point at another project with EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_KEY.
 *
 * While they are empty the app has no accounts: everybody plays as a guest. The same project
 * serves the web game and the phone app (whose sign-in is `signInOnPhone`). The browser tests set
 * `__GUR_ACCOUNTS__` on the page before the app loads: to the stand-in they started, or to `null`
 * for an app without accounts; the unit tests set it to `null` (jest.setup.ts).
 */
export const DEFAULT_SUPABASE_URL = 'https://kszmzshepwzxwicdubmr.supabase.co';
export const DEFAULT_SUPABASE_KEY = 'sb_publishable_00rnN-o9ubbMvBB4Vqn1aA_PD6bVG7x';

export function accountsConfig(): { url: string; key: string } | null {
  const override = (globalThis as { __GUR_ACCOUNTS__?: { url?: unknown; key?: unknown } | null }).__GUR_ACCOUNTS__;
  if (override === null) return null;
  if (override && typeof override.url === 'string' && typeof override.key === 'string') {
    return { url: override.url, key: override.key };
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_KEY || DEFAULT_SUPABASE_KEY;
  return url && key ? { url, key } : null;
}
