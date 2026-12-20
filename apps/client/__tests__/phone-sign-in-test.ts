import * as WebBrowser from 'expo-web-browser';
import { createClient } from '@supabase/supabase-js';
import { accountsConfig, DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from '@/account/config';
import { returnAddress } from '@/account/returnAddress';
import { signInOnPhone, supabaseBackend } from '@/account/supabaseBackend';
import { setLanguage, strings } from '@/i18n';

// The phone app's sign-in (the unit tests run as an iPhone): Google in the phone's sign-in sheet,
// back to the app's own address with a one-time code, which becomes the sign-in.

const BACK = 'exp://u.expo.dev/project/--/signed-in';
const GOOGLE = 'https://project.supabase.co/auth/v1/authorize?provider=google';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: jest.fn((path: string) => `exp://u.expo.dev/project/--/${path}`),
}));
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

const sheet = WebBrowser.openAuthSessionAsync as jest.Mock;

function auth(over: Record<string, jest.Mock> = {}) {
  return {
    signInWithOAuth: jest.fn(async () => ({ data: { provider: 'google', url: GOOGLE }, error: null })),
    exchangeCodeForSession: jest.fn(async () => ({ data: {}, error: null })),
    ...over,
  };
}
const client = (a = auth()) => ({ auth: a }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  setLanguage('en');
});

describe('signing in from the phone app', () => {
  it("opens Google in the phone's sign-in sheet, always asking which account, and keeps the code it comes back with", async () => {
    const a = auth();
    sheet.mockResolvedValueOnce({ type: 'success', url: `${BACK}?code=one-time` });
    expect(await signInOnPhone(client(a))).toBeNull();
    expect(a.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: BACK, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    expect(sheet).toHaveBeenCalledWith(GOOGLE, BACK);
    expect(a.exchangeCodeForSession).toHaveBeenCalledWith('one-time');
  });

  it('says nothing when the player closes the sheet', async () => {
    const a = auth();
    sheet.mockResolvedValueOnce({ type: 'cancel' });
    expect(await signInOnPhone(client(a))).toBeNull();
    expect(a.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('says it did not work when Google or Supabase refuse, or the code is not taken', async () => {
    const failed = strings().profile.signInFailed;
    sheet.mockResolvedValueOnce({ type: 'success', url: `${BACK}?error=access_denied` });
    const refused = auth();
    expect(await signInOnPhone(client(refused))).toBe(failed);
    expect(refused.exchangeCodeForSession).not.toHaveBeenCalled();

    const noUrl = auth({ signInWithOAuth: jest.fn(async () => ({ data: {}, error: new Error('down') })) });
    expect(await signInOnPhone(client(noUrl))).toBe(failed);
    expect(sheet).toHaveBeenCalledTimes(1);

    sheet.mockResolvedValueOnce({ type: 'success', url: `${BACK}?code=old` });
    const stale = auth({ exchangeCodeForSession: jest.fn(async () => ({ data: {}, error: new Error('used') })) });
    expect(await signInOnPhone(client(stale))).toBe(failed);
  });

  it('keeps the sign-in in the phone app’s own storage, and signs in through the sheet', async () => {
    const a = auth();
    (createClient as jest.Mock).mockReturnValueOnce({ auth: a });
    const backend = supabaseBackend('https://project.supabase.co', 'sb_publishable_x');
    const options = (createClient as jest.Mock).mock.calls[0][2];
    expect(options.auth).toMatchObject({ flowType: 'pkce', detectSessionInUrl: false, storage: localStorage });
    sheet.mockResolvedValueOnce({ type: 'cancel' });
    expect(await backend.signInWithGoogle('')).toBeNull();
    expect(sheet).toHaveBeenCalledWith(GOOGLE, BACK);
  });

  it('has accounts on a phone too, and no web page to come back to there', () => {
    const g = globalThis as { __GUR_ACCOUNTS__?: null };
    g.__GUR_ACCOUNTS__ = undefined;
    expect(accountsConfig()).toEqual({ url: DEFAULT_SUPABASE_URL, key: DEFAULT_SUPABASE_KEY });
    g.__GUR_ACCOUNTS__ = null;
    expect(accountsConfig()).toBeNull();
    expect(returnAddress()).toBe('');
  });
});
