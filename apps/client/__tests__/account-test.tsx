import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import { Image } from 'react-native';
import { Account, usernameProblem } from '@/account/account';
import type { AuthBackend, Profile, RenameResult } from '@/account/account';
import type { Person } from '@/account/friends';
import Friends from '@/app/friends';
import { setStringAsync } from 'expo-clipboard';
import { router } from 'expo-router';
import { CLASSIC } from '@/account/shop';
import type { ShopSnapshot } from '@/account/shop';
import { Avatar } from '@/components/Avatar';
import { InviteFriends } from '@/components/InviteFriends';
import { Invites } from '@/components/Invites';
import { TopBar } from '@/components/TopBar';
import { LobbyRoom } from '@/components/LobbyRoom';
import { PlayerPanel } from '@/components/PlayerPanel';

// The app's one account is swapped for one over a stand-in service, different in each test.
afterEach(() => {
  mockHolder.shop = null;
});

const mockHolder: { account: Account | null; people: Person[]; unread: number; shop: ShopSnapshot | null } = {
  account: null,
  people: [],
  unread: 0,
  shop: null,
};
jest.mock('@/account', () => ({
  get account() {
    return mockHolder.account;
  },
  useAccount: () => {
    const { useSyncExternalStore } = jest.requireActual<typeof ReactModule>('react');
    const current = mockHolder.account!;
    return useSyncExternalStore(current.subscribe, current.get, current.get);
  },
  useFriends: () => ({ status: 'ready', people: mockHolder.people }),
  friends: { refresh: jest.fn(async () => undefined) },
  useShop: () =>
    mockHolder.shop ?? {
      status: 'idle',
      coins: 0,
      owner: false,
      owned: [],
      loadout: {
        cards: 'classic',
        tiles: 'classic',
        table: 'classic',
        rack: 'classic',
        frame: 'classic',
        chat: 'classic',
        avatar: 'classic',
      },
      dailyStreak: 0,
      dailyWaiting: false,
      dailyDay: 1,
      dailyNext: 0,
      catalogue: [],
      card: null,
      missions: null,
    },
  shop: { claimDaily: jest.fn(async () => 10), onLoadout: () => () => undefined },
  useMessages: () => ({ status: 'ready', chats: [], unread: mockHolder.unread, threads: {}, blocked: [] }),
  messages: {
    setPoke: jest.fn(),
    news: jest.fn(async () => undefined),
    refresh: jest.fn(async () => undefined),
    loadBlocked: jest.fn(async () => undefined),
    open: jest.fn(async () => undefined),
    close: jest.fn(),
  },
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: jest.fn(() => ({})),
  usePathname: jest.fn(() => '/gur'),
}));
jest.mock('@/online/connection', () => ({
  online: {
    subscribe: () => () => undefined,
    savedName: jest.fn(() => 'Typed name'),
    hasSavedSession: jest.fn(() => false),
    peekSaved: jest.fn(async () => ({ state: 'unknown', waitsMs: null })),
    create: jest.fn(),
    join: jest.fn(),
    setPresent: jest.fn(),
    onInvite: jest.fn(() => () => undefined),
    onNews: jest.fn(() => () => undefined),
    poke: jest.fn(async () => ({ ok: true })),
    get: jest.fn(() => ({ lobby: null })),
    leave: jest.fn(async () => undefined),
    giveUp: jest.fn(),
  },
  pishpirikOnline: {
    join: jest.fn(),
    get: jest.fn(() => ({ lobby: null })),
    leave: jest.fn(async () => undefined),
  },
}));

const friend = (username: string, state: Person['state']): Person => ({
  id: `id-${username}`,
  publicId: String(10000000 + username.charCodeAt(0)),
  username,
  avatarUrl: null,
  state,
});

const ANA: Profile = {
  id: 'user-1',
  publicId: '48213377',
  username: 'AnaKrasniqi',
  avatarUrl: 'https://example.com/a.png',
};

/** A stand-in for Supabase: a saved sign-in (or none), one profile, and names that are taken. */
function fakeBackend(
  start: { signedIn?: boolean; profile?: Profile | null; taken?: string[]; down?: boolean; keeps?: boolean } = {},
) {
  let signedIn = start.signedIn ?? false;
  let profile = start.profile === undefined ? ANA : start.profile;
  const listeners = new Set<() => void>();
  const calls: string[] = [];
  const backend: AuthBackend = {
    session: () => {
      if (start.down) return Promise.reject(new Error('offline'));
      return Promise.resolve(signedIn ? { userId: ANA.id, token: 'token-1' } : null);
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    signInWithGoogle: (returnTo) => {
      calls.push(`google:${returnTo}`);
      return Promise.resolve(start.down ? 'Signing in did not work. Please try again' : null);
    },
    signOut: () => {
      signedIn = false;
      calls.push('signOut');
      return Promise.resolve();
    },
    profile: () => Promise.resolve(profile),
    rename: (_id, username): Promise<RenameResult> => {
      calls.push(`rename:${username}`);
      if (start.down) return Promise.reject(new Error('offline'));
      if (start.taken?.includes(username.toLowerCase())) return Promise.resolve({ ok: false, reason: 'taken' });
      if (username === 'Refused') return Promise.resolve({ ok: false, reason: 'invalid' });
      if (username === 'Admin') return Promise.resolve({ ok: false, reason: 'refused' });
      if (username === 'Broken') return Promise.resolve({ ok: false, reason: 'failed' });
      profile = { ...profile!, username };
      return Promise.resolve({ ok: true, profile });
    },
    deleteAccount: () => {
      calls.push('delete');
      if (start.down) return Promise.reject(new Error('offline'));
      if (start.keeps) return Promise.resolve(false);
      signedIn = false;
      profile = null;
      return Promise.resolve(true);
    },
  };
  /** The player comes back from Google signed in: the service says something changed. */
  const arrive = () => {
    signedIn = true;
    listeners.forEach((l) => l());
  };
  return { backend, calls, arrive };
}

const running: Account[] = [];
// One that could not reach its service goes on trying until it is signed out.
afterEach(async () => {
  for (const account of running.splice(0)) await account.signOut();
});

/** An account that has finished looking up the saved sign-in. */
async function started(start: Parameters<typeof fakeBackend>[0] = {}) {
  const fake = fakeBackend(start);
  const account = new Account(fake.backend);
  running.push(account);
  account.start();
  await waitFor(() => expect(account.get().status).not.toBe('starting'));
  return { ...fake, account };
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockHolder.account = new Account(null);
  mockHolder.people = [];
  mockHolder.unread = 0;
});

describe('names', () => {
  it('are 3 to 16 letters, digits or underscores, in any alphabet', () => {
    for (const good of ['Ana', 'Ana_K', 'Çelë', 'Player4821', 'a'.repeat(16)]) expect(usernameProblem(good)).toBeNull();
    expect(usernameProblem('ab')).toMatch(/at least 3/);
    expect(usernameProblem('a'.repeat(17))).toMatch(/16 characters/);
    for (const bad of ['has space', 'semi;colon', 'star★']) expect(usernameProblem(bad)).toMatch(/letters, digits/);
  });
});

describe('the account', () => {
  it('is simply absent in a build without accounts: everybody is a guest', async () => {
    const account = new Account(null);
    account.start();
    expect(account.get()).toEqual({ available: false, status: 'signedOut', profile: null, unreachable: false });
    expect(await account.token()).toBeNull();
    expect(await account.signIn('https://example.com/')).toMatch(/not set up/);
    expect(await account.rename('Ana')).toMatch(/Sign in first/);
    expect(await account.deleteAccount()).toMatch(/Sign in first/);
    await account.signOut();
    expect(account.get().status).toBe('signedOut');
  });

  it('picks up a saved sign-in, with the profile and the token for the game server', async () => {
    const fake = fakeBackend({ signedIn: true });
    const account = new Account(fake.backend);
    expect(account.get()).toEqual({ available: true, status: 'starting', profile: null, unreachable: false });
    expect(await account.token()).toBeNull();
    const seen: string[] = [];
    // the first screen that listens starts the lookup
    account.subscribe(() => seen.push(account.get().status));
    await waitFor(() => expect(account.get()).toMatchObject({ status: 'signedIn', profile: ANA, unreachable: false }));
    expect(seen).toEqual(['signedIn']);
    expect(await account.token()).toBe('token-1');
  });

  it('is signed out without one, and signed in once the player is back from Google', async () => {
    const { account, calls, arrive } = await started();
    expect(account.get().status).toBe('signedOut');
    expect(await account.signIn('https://example.com/Gur/')).toBeNull();
    expect(calls).toEqual(['google:https://example.com/Gur/']);
    arrive();
    await waitFor(() => expect(account.get().profile).toEqual(ANA));
  });

  it('signs out', async () => {
    const { account, calls } = await started({ signedIn: true });
    await account.signOut();
    expect(calls).toEqual(['signOut']);
    expect(account.get()).toMatchObject({ status: 'signedOut', profile: null });
    expect(await account.token()).toBeNull();
  });

  it('changes the name, and says in words why it cannot', async () => {
    const { account, calls } = await started({ signedIn: true, taken: ['ben'] });
    // caught on the device, without asking
    expect(await account.rename('ab')).toMatch(/at least 3/);
    expect(await account.rename('has space')).toMatch(/letters, digits/);
    expect(await account.rename(' AnaKrasniqi ')).toBeNull();
    expect(calls).toEqual([]);
    // refused by the database
    expect(await account.rename('Ben')).toBe('Somebody already has that name');
    expect(await account.rename('Refused')).toMatch(/letters, digits/);
    expect(await account.rename('Admin')).toBe('That name cannot be used. Please choose another');
    expect(await account.rename('Broken')).toMatch(/could not be saved/);
    expect(account.get().profile?.username).toBe('AnaKrasniqi');
    // free
    expect(await account.rename('  Ana_K ')).toBeNull();
    expect(account.get().profile?.username).toBe('Ana_K');
    expect(calls.at(-1)).toBe('rename:Ana_K');
  });

  it('deletes the account for good, and says so when that did not work', async () => {
    const { account, calls } = await started({ signedIn: true });
    expect(await account.deleteAccount()).toBeNull();
    expect(calls).toEqual(['delete']);
    expect(account.get()).toMatchObject({ status: 'signedOut', profile: null });
    expect(await account.token()).toBeNull();
    // there is nothing left to delete
    expect(await account.deleteAccount()).toMatch(/Sign in first/);

    // refused by the service, or the service cannot be reached: the account stays as it is
    const kept = await started({ signedIn: true, keeps: true });
    expect(await kept.account.deleteAccount()).toMatch(/could not be deleted/);
    expect(kept.account.get().status).toBe('signedIn');
    const later = fakeBackend({ signedIn: true });
    const offline = new Account({ ...later.backend, deleteAccount: () => Promise.reject(new Error('offline')) });
    offline.start();
    await waitFor(() => expect(offline.get().status).toBe('signedIn'));
    expect(await offline.deleteAccount()).toMatch(/could not be deleted/);
    expect(offline.get().profile).toEqual(ANA);
  });

  it('tells what the accounts hold when the answer to a change gets lost: done is done, and never asked twice', async () => {
    const lost = () => Promise.reject(new Error('offline'));
    const fake = fakeBackend({ signedIn: true });
    const { rename, deleteAccount } = fake.backend;
    const account = new Account({
      ...fake.backend,
      rename: (id, name) => rename(id, name).then(lost),
      deleteAccount: () => deleteAccount().then(lost),
    });
    account.start();
    await waitFor(() => expect(account.get().status).toBe('signedIn'));
    expect(await account.rename('Ana_K')).toBeNull();
    expect(account.get().profile?.username).toBe('Ana_K');
    expect(await account.deleteAccount()).toBeNull();
    expect(account.get()).toMatchObject({ status: 'signedOut', profile: null });
    expect(fake.calls).toEqual(['rename:Ana_K', 'delete', 'signOut']); // forgotten on the device as well
  });

  it('takes a letter however the keyboard sends it: ë may come as an e and its two dots', async () => {
    const { account, calls } = await started({ signedIn: true });
    expect(await account.rename('C\u0327ele\u0308')).toBeNull();
    expect(calls).toEqual(['rename:Çelë'.normalize('NFC')]);
  });

  it('falls back to playing as a guest when the service cannot be reached', async () => {
    const down = await started({ signedIn: true, down: true });
    expect(down.account.get()).toMatchObject({ available: true, status: 'signedOut', profile: null });
    expect(await down.account.signIn('https://example.com/')).toMatch(/did not work/);

    // signed in, but no profile row to show: treated as signed out rather than half an account
    const blank = await started({ signedIn: true, profile: null });
    expect(blank.account.get().status).toBe('signedOut');

    // the service goes down after signing in
    const later = fakeBackend({ signedIn: true });
    const account = new Account({
      ...later.backend,
      rename: () => Promise.reject(new Error('offline')),
      signInWithGoogle: () => Promise.reject(new Error('offline')),
    });
    account.start();
    await waitFor(() => expect(account.get().status).toBe('signedIn'));
    expect(await account.rename('Ana_K')).toMatch(/could not be saved/);
    expect(await account.signIn('https://example.com/')).toMatch(/did not work/);
  });
});

describe('a connection that comes and goes', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

  /** A service that can be out of reach, for its sign-ins or only for the profiles. */
  function patchy(out: { session: boolean; profile: boolean }) {
    const fake = fakeBackend({ signedIn: true });
    const { session, profile } = fake.backend;
    const backend: AuthBackend = {
      ...fake.backend,
      session: () => (out.session ? Promise.reject(new Error('offline')) : session()),
      profile: (id) => (out.profile ? Promise.reject(new Error('offline')) : profile(id)),
    };
    return { ...fake, account: new Account(backend) };
  }

  it('back in the game without a connection for a moment, a player stays signed in', async () => {
    const out = { session: false, profile: false };
    const { account, arrive } = patchy(out);
    account.start();
    await wait(0);
    expect(account.get().status).toBe('signedIn');
    const seen: string[] = [];
    account.subscribe(() => seen.push(account.get().status));
    // a phone taken out of a pocket: the service says "look again" before the phone is online
    for (const what of ['profile', 'session'] as const) {
      out[what] = true;
      arrive();
      await wait(60_000);
      expect(account.get()).toMatchObject({ status: 'signedIn', profile: ANA });
      out[what] = false;
      await wait(30_000);
    }
    expect(new Set(seen)).toEqual(new Set(['signedIn']));
  });

  it('opened without a connection, it is still theirs: who they are is remembered on the device', async () => {
    const out = { session: false, profile: false };
    const first = patchy(out);
    first.account.start();
    await wait(0);
    expect(first.account.get()).toMatchObject({ status: 'signedIn', profile: ANA });
    // the app is closed, and opened again in a tunnel: at once, before anything is asked
    for (const what of ['session', 'profile'] as const) {
      out.session = what === 'session';
      out.profile = what === 'profile';
      const { account } = patchy(out);
      expect(account.get()).toMatchObject({ status: 'signedIn', profile: ANA, unreachable: false });
      account.start();
      await wait(60_000);
      expect(account.get()).toMatchObject({ status: 'signedIn', profile: ANA, unreachable: true });
      // out of the tunnel: asked again at once, not in half a minute
      out.session = false;
      out.profile = false;
      account.lookAgain();
      await wait(0);
      expect(account.get()).toMatchObject({ status: 'signedIn', profile: ANA, unreachable: false });
      await wait(0);
    }
  });

  it('what is remembered goes with signing out, and is not believed when the sign-in is no longer good', async () => {
    const { account } = patchy({ session: false, profile: false });
    account.start();
    await wait(0);
    await account.signOut();
    expect(new Account(fakeBackend({}).backend).get()).toMatchObject({ status: 'starting', profile: null });

    // remembered, but the accounts say there is no sign-in (any more)
    localStorage.setItem('gur.account', JSON.stringify(ANA));
    const later = new Account(fakeBackend({}).backend);
    expect(later.get().status).toBe('signedIn');
    later.start();
    await wait(0);
    expect(later.get()).toMatchObject({ status: 'signedOut', profile: null });
    expect(localStorage.getItem('gur.account')).toBeNull();

    // something else in its place is nobody
    for (const odd of ['', '{', 'null', '{"id":1}', '["x"]', '{"id":"a","publicId":"b"}']) {
      localStorage.setItem('gur.account', odd);
      expect(new Account(fakeBackend({}).backend).get().status).toBe('starting');
    }
  });

  it('somebody else signed in here meanwhile: never shown under the name of the one before', async () => {
    localStorage.setItem('gur.account', JSON.stringify({ ...ANA, id: 'somebody-else', username: 'Before' }));
    const out = { session: false, profile: true };
    const { account } = patchy(out);
    expect(account.get().profile?.username).toBe('Before');
    account.start();
    await wait(0);
    expect(account.get()).toMatchObject({ status: 'signedOut', profile: null, unreachable: true });
    out.profile = false;
    account.lookAgain();
    await wait(0);
    expect(account.get().profile).toEqual(ANA);
  });

  it('opened without a connection by nobody it knows, it plays as a guest and signs in by itself once there is one', async () => {
    const out = { session: false, profile: true };
    const { account } = patchy(out);
    account.start();
    await wait(0);
    expect(account.get()).toMatchObject({ status: 'signedOut', profile: null, unreachable: true });
    await wait(1_500);
    out.profile = false;
    await wait(1_000);
    expect(account.get()).toMatchObject({ status: 'signedIn', profile: ANA });
    // and then it is left in peace
    out.profile = true;
    await wait(120_000);
    expect(account.get().status).toBe('signedIn');
  });

  it('signing out counts at once, whatever was still being looked up', async () => {
    const out = { session: false, profile: false };
    const { account, arrive } = patchy(out);
    account.start();
    await wait(0);
    out.profile = true;
    arrive();
    await wait(100);
    await account.signOut();
    out.profile = false;
    await wait(120_000);
    expect(account.get()).toMatchObject({ status: 'signedOut', profile: null });
  });
});

describe('the top bar of the first screen', () => {
  it('shows nothing on the right in a build without accounts', async () => {
    await render(<TopBar />);
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Your profile' })).toBeNull();
  });

  it('signed out, offers to sign in with Google, and says when that did not work', async () => {
    const fake = await started();
    mockHolder.account = fake.account;
    await render(<TopBar />);
    expect(screen.queryByRole('button', { name: 'Friends' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Messages' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toMatch(/^google:/);
    expect(screen.queryByTestId('account-error')).toBeNull();

    const down = await started({ down: true });
    mockHolder.account = down.account;
    await render(<TopBar />);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Sign in with Google' }).at(-1)!);
    expect(screen.getByTestId('account-error')).toHaveTextContent(/did not work/);
  });

  it('signed in, shows messages, friends and your picture, at the top right', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    await render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Messages' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Friends' })).toBeOnTheScreen();
    expect(screen.getByTestId('profile-picture')).toHaveProp('source', { uri: ANA.avatarUrl });
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
  });

  it('the profile shows your name and ID, which can be copied', async () => {
    const copy = jest.mocked(setStringAsync);
    mockHolder.account = (await started({ signedIn: true })).account;
    await render(<TopBar />);
    expect(screen.queryByTestId('account-name')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Your profile' }));
    expect(screen.getByTestId('account-name')).toHaveTextContent('AnaKrasniqi');
    expect(screen.getByTestId('account-id')).toHaveTextContent('ID 48213377');
    await fireEvent.press(screen.getByRole('button', { name: 'Copy your ID' }));
    // on a phone, by the phone's own clipboard: it has no browser's (that one: e2e/account.spec.ts)
    expect(copy).toHaveBeenCalledWith('48213377');
    expect(screen.getByText('Copied')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close profile' }));
    expect(screen.queryByTestId('account-name')).toBeNull();

    // where that does not work, the player is told how to copy it themselves
    copy.mockRejectedValueOnce(new Error('not allowed'));
    await fireEvent.press(screen.getByRole('button', { name: 'Your profile' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Copy your ID' }));
    expect(screen.getByText(/Select the number/)).toBeOnTheScreen();
  });

  it('the profile shows your coins (the way to the shop), #owner, titles, stats and achievements', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    const stats = (played: number, won: number, title: string, counts: Record<string, number> = {}) => ({
      played,
      won,
      bestStreak: 3,
      counts,
      title,
    });
    mockHolder.shop = {
      status: 'ready',
      coins: 4250,
      owner: true,
      owned: [],
      loadout: { ...CLASSIC, avatar: 'jokerSmile', frame: 'royalGoldLuxe' },
      dailyStreak: 2,
      dailyWaiting: true,
      dailyDay: 3,
      dailyNext: 20,
      catalogue: [],
      card: {
        username: 'AnaKrasniqi',
        publicId: '48213377',
        avatarUrl: null,
        owner: true,
        loadout: CLASSIC,
        games: { gur: stats(40, 31, 'skilled', { closes: 12, mosaics: 1 }), pishpirik: stats(8, 7, 'amateur') },
        achievements: ['gur:firstClose', 'gur:mosaic', 'pishpirik:first'],
      },
      // one mission done and waiting, one claimed, one not done yet
      missions: [
        { id: 'play3', goal: 3, progress: 3, reward: 30, claimed: false },
        { id: 'win1', goal: 1, progress: 1, reward: 40, claimed: true },
        { id: 'closes2', goal: 2, progress: 1, reward: 40, claimed: false },
      ],
    };
    await render(<TopBar />);
    // the coins are in the top bar, the way to the missions: today's bonus and a mission wait
    expect(screen.getByRole('button', { name: '4,250 coins. Missions, 2 to claim' })).toBeOnTheScreen();
    expect(screen.getByTestId('coins-waiting')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('coins'));
    expect(router.push).toHaveBeenLastCalledWith('/missions');
    expect(screen.getAllByTestId('frame-royalGoldLuxe')).toHaveLength(1); // your picture in the bar, in its frame
    await fireEvent.press(screen.getByRole('button', { name: 'Your profile' }));
    expect(screen.getAllByTestId('frame-royalGoldLuxe')).toHaveLength(2); // and in the profile
    expect(screen.getByTestId('title-line')).toHaveTextContent('#ownerSkilled');
    expect(screen.getByTestId('title-gur')).toHaveTextContent('Skilled');
    expect(screen.getByText('44 more wins to Pro')).toBeOnTheScreen();
    expect(screen.getByLabelText('Win rate: 78%')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mosaics: 1')).toBeOnTheScreen();
    expect(screen.getByTestId('achievement-gur:mosaic')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Pishpirik' }));
    expect(screen.getByTestId('title-pishpirik')).toHaveTextContent('Amateur');
    expect(screen.getByText('13 more wins to Skilled')).toBeOnTheScreen();
    // the designs are chosen in the shop now
    expect(screen.queryByTestId('profile-designs')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-shop'));
    expect(router.push).toHaveBeenCalledWith('/shop');
    expect(screen.queryByTestId('account-name')).toBeNull(); // the panel closes on the way
  });

  it('in the profile you change your name, and sign out', async () => {
    const fake = await started({ signedIn: true, taken: ['ben'] });
    mockHolder.account = fake.account;
    await render(<TopBar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Your profile' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Change name' }));
    expect(screen.getByLabelText('New name')).toHaveProp('value', 'AnaKrasniqi');
    await fireEvent.changeText(screen.getByLabelText('New name'), 'Ben');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('account-error')).toHaveTextContent('Somebody already has that name');
    await fireEvent.changeText(screen.getByLabelText('New name'), 'Ana_K');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('account-name')).toHaveTextContent('Ana_K');
    expect(screen.queryByLabelText('New name')).toBeNull();
    expect(screen.queryByTestId('account-error')).toBeNull();

    // changing your mind leaves the name alone
    await fireEvent.press(screen.getByRole('button', { name: 'Change name' }));
    await fireEvent.changeText(screen.getByLabelText('New name'), 'x');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByTestId('account-name')).toHaveTextContent('Ana_K');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeOnTheScreen();
    expect(screen.queryByTestId('account-name')).toBeNull();
  });

  it('deletes your account only after asking, and then says it is gone', async () => {
    const fake = await started({ signedIn: true });
    mockHolder.account = fake.account;
    await render(<TopBar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Your profile' }));

    // changing your mind deletes nothing
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(screen.getByTestId('delete-warning')).toHaveTextContent(/cannot be undone/);
    await fireEvent.press(screen.getByRole('button', { name: 'Keep my account' }));
    expect(fake.calls).toEqual([]);
    expect(screen.getByTestId('account-name')).toHaveTextContent('AnaKrasniqi');

    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete for good' }));
    expect(fake.calls).toEqual(['delete']);
    expect(screen.getByTestId('account-deleted')).toHaveTextContent(/Your account is deleted/);
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeOnTheScreen();
    expect(screen.queryByTestId('account-name')).toBeNull();
  });

  it('says so when the account could not be deleted, and keeps it', async () => {
    const fake = await started({ signedIn: true, keeps: true });
    mockHolder.account = fake.account;
    await render(<TopBar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Your profile' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete for good' }));
    expect(screen.getByTestId('account-error')).toHaveTextContent(/could not be deleted/);
    expect(screen.getByTestId('account-name')).toHaveTextContent('AnaKrasniqi');
    expect(screen.queryByTestId('account-deleted')).toBeNull();
  });

  it('shows a letter when the account has no picture, or the picture does not load', async () => {
    mockHolder.account = (await started({ signedIn: true, profile: { ...ANA, avatarUrl: null } })).account;
    const first = await render(<TopBar />);
    expect(screen.getByText('A')).toBeOnTheScreen();
    await first.unmount();

    mockHolder.account = (await started({ signedIn: true })).account;
    await render(<TopBar />);
    await fireEvent(screen.getByTestId('profile-picture'), 'error');
    expect(screen.queryByTestId('profile-picture')).toBeNull();
    expect(screen.getByText('A')).toBeOnTheScreen();
  });

  it('opens your friends, with the number of requests waiting for an answer on the button', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    mockHolder.people = [friend('Cem', 'incoming'), friend('Dea', 'incoming'), friend('Ben', 'friend')];
    await render(<TopBar />);
    expect(screen.getByTestId('requests-badge')).toHaveTextContent('2');
    await fireEvent.press(screen.getByRole('button', { name: 'Friends, 2 requests' }));
    expect(screen.getByTestId('friends-panel')).toBeOnTheScreen();
    expect(screen.getByLabelText('Username or ID')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Accept Cem' })).toBeOnTheScreen();
  });

  it('opens your messages, with the number of unread messages on the button', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    mockHolder.unread = 3;
    await render(<TopBar />);
    expect(screen.getByTestId('unread-badge')).toHaveTextContent('3');
    await fireEvent.press(screen.getByRole('button', { name: 'Messages, 3 unread' }));
    expect(screen.getByTestId('conversations')).toBeOnTheScreen();
  });

  it('Message on a friend opens the conversation with them', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    mockHolder.people = [friend('Ben', 'friend')];
    await render(<TopBar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Friends' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Message Ben' }));
    expect(screen.queryByTestId('friends-panel')).toBeNull();
    expect(screen.getByRole('header', { name: 'Ben' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Message to Ben')).toBeOnTheScreen();
  });

  it('passes nudges from the server on to the messages, and lets messages nudge friends', async () => {
    const { messages } = jest.requireMock('@/account') as {
      messages: { setPoke: jest.Mock; news: jest.Mock };
    };
    const { online } = jest.requireMock('@/online/connection') as { online: { onNews: jest.Mock; poke: jest.Mock } };
    mockHolder.account = (await started({ signedIn: true })).account;
    await render(<Invites />);
    (online.onNews.mock.calls.at(-1)![0] as (n: { with: string }) => void)({ with: 'id-Ben' });
    expect(messages.news).toHaveBeenCalledWith('id-Ben');
    (messages.setPoke.mock.calls.at(-1)![0] as (to: string) => void)('id-Ben');
    expect(online.poke).toHaveBeenCalledWith('id-Ben');
  });
});

describe('inviting friends from the lobby', () => {
  const members = (...names: string[]) =>
    names.map((name, i) => ({
      name,
      bot: false,
      connected: true,
      host: i === 0,
      avatarUrl: null,
      chatId: `chat-${name}`,
      publicId: name === 'Ana' ? '48213377' : name === 'Ben' ? friend('Ben', 'friend').publicId : null,
    }));
  const room = (...names: string[]) => ({
    code: 'WRCCS',
    you: 0,
    members: members(...names),
    settings: { aceHigh: true, rounds: 1 as const, fillWithBots: false },
    game: null,
    kind: 'friends' as const,
    startsAt: null,
    turnEndsAt: null,
    nextRoundAt: null,
    now: Date.now(),
  });

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('lists your friends who are not here yet; an invite runs ten seconds, then it can be sent again', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    mockHolder.people = [friend('Ben', 'friend'), friend('Cem', 'friend'), friend('Dea', 'outgoing')];
    const onInvite = jest.fn(async (_id: string) => ({ ok: true as const, seconds: 10 }));
    await render(<InviteFriends members={room('Ana', 'Ben').members} onInvite={onInvite} />);
    // Ben is in the lobby already, and Dea has not accepted yet
    expect(screen.queryByTestId('invite-Ben')).toBeNull();
    expect(screen.queryByTestId('invite-Dea')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Invite Cem' }));
    expect(onInvite).toHaveBeenCalledWith('id-Cem');
    expect(screen.getByText('Invited · 10s')).toBeOnTheScreen();
    // pressing again while it runs sends nothing
    await fireEvent.press(screen.getByRole('button', { name: /^Invited Cem/ }));
    expect(onInvite).toHaveBeenCalledTimes(1);

    await act(async () => jest.advanceTimersByTime(4_000));
    expect(screen.getByText('Invited · 6s')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(6_000));
    expect(screen.getByRole('button', { name: 'Invite Cem' })).toHaveTextContent('Invite again');
    await fireEvent.press(screen.getByRole('button', { name: 'Invite Cem' }));
    expect(onInvite).toHaveBeenCalledTimes(2);
  });

  it("shows the server's reason when an invite is refused", async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    mockHolder.people = [friend('Cem', 'friend')];
    const onInvite = jest.fn(async () => ({
      ok: false as const,
      error: 'Your friend does not have the game open right now',
    }));
    await render(<InviteFriends members={room('Ana').members} onInvite={onInvite} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Invite Cem' }));
    expect(screen.getByTestId('invite-error')).toHaveTextContent(/does not have the game open/);
    expect(screen.getByRole('button', { name: 'Invite Cem' })).toHaveTextContent('Invite');
  });

  it('says what to do without friends, without signing in, and when the lobby is full', async () => {
    const onInvite = jest.fn();
    const guest = await render(<InviteFriends members={room('Ana').members} onInvite={onInvite} />);
    expect(screen.getByTestId('invite-friends')).toHaveTextContent(/Sign in on the first screen/);
    await guest.unmount();

    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    const alone = await render(<InviteFriends members={room('Ana').members} onInvite={onInvite} />);
    expect(screen.getByTestId('invite-friends')).toHaveTextContent(/Add friends with the friends button/);
    await alone.unmount();

    mockHolder.people = [friend('Ben', 'friend')];
    const all = await render(<InviteFriends members={room('Ana', 'Ben').members} onInvite={onInvite} />);
    expect(screen.getByTestId('invite-friends')).toHaveTextContent(/All your friends are here/);
    await all.unmount();

    mockHolder.people = [friend('Cem', 'friend')];
    await render(<InviteFriends members={room('Ana', 'Ben', 'Eli', 'Fat').members} onInvite={onInvite} />);
    expect(screen.getByTestId('invite-friends')).toHaveTextContent(/The lobby is full/);
  });
});

describe('an invitation', () => {
  type Listener = (invite: {
    code: string;
    from: { name: string; avatarUrl: string | null };
    seconds: number;
    game: 'gur' | 'pishpirik';
  }) => void;
  type Fake = { join: jest.Mock; setPresent: jest.Mock; onInvite: jest.Mock; get: jest.Mock; leave: jest.Mock };
  const connection = () => (jest.requireMock('@/online/connection') as { online: Fake }).online;
  const pishpirikConnection = () =>
    (jest.requireMock('@/online/connection') as { pishpirikOnline: Fake }).pishpirikOnline;
  const arrive = async (code = 'WRCCS', game: 'gur' | 'pishpirik' = 'gur') => {
    const listener = connection().onInvite.mock.calls.at(-1)![0] as Listener;
    await act(async () => listener({ code, from: { name: 'BenM', avatarUrl: null }, seconds: 10, game }));
  };

  afterEach(() => jest.useRealTimers());

  it('tells the server you can be reached only while you are signed in', async () => {
    mockHolder.account = (await started()).account;
    jest.useFakeTimers();
    const first = await render(<Invites />);
    expect(connection().setPresent).toHaveBeenLastCalledWith(false);
    await first.unmount();
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    await render(<Invites />);
    expect(connection().setPresent).toHaveBeenLastCalledWith(true);
  });

  it('pops up with who invites you and the seconds left, and is gone when they run out', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    await render(<Invites />);
    expect(screen.queryByTestId('invite')).toBeNull();
    await arrive();
    expect(screen.getByTestId('invite')).toHaveTextContent(/BenM invites you to play/);
    expect(screen.getByTestId('invite-seconds')).toHaveTextContent('Lobby WRCCS · 10 s');
    await act(async () => jest.advanceTimersByTime(3_000));
    expect(screen.getByTestId('invite-seconds')).toHaveTextContent('Lobby WRCCS · 7 s');
    await act(async () => jest.advanceTimersByTime(7_100));
    expect(screen.queryByTestId('invite')).toBeNull();
  });

  it('Join takes you into the lobby; Not now just closes it', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    connection().join.mockResolvedValue({ ok: true, code: 'WRCCS' });
    await render(<Invites />);
    await arrive();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByTestId('invite')).toBeNull();
    expect(connection().join).not.toHaveBeenCalled();

    await arrive();
    await fireEvent.press(screen.getByRole('button', { name: 'Join BenM' }));
    expect(connection().join).toHaveBeenCalledWith('WRCCS', 'AnaKrasniqi');
    expect(router.push).toHaveBeenCalledWith('/lobby');
    expect(screen.queryByTestId('invite')).toBeNull();
  });

  it("a Pishpirik invite says so, joins Pishpirik's table, and leaves the Gur lobby you were in", async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    pishpirikConnection().join.mockResolvedValue({ ok: true, code: 'PQRST' });
    connection().get.mockReturnValue({ lobby: { code: 'GUR01' } });
    await render(<Invites />);
    await arrive('PQRST', 'pishpirik');
    expect(screen.getByTestId('invite')).toHaveTextContent(/BenM invites you to play Pishpirik/);
    await fireEvent.press(screen.getByRole('button', { name: 'Join BenM' }));
    expect(pishpirikConnection().join).toHaveBeenCalledWith('PQRST', 'AnaKrasniqi');
    expect(connection().join).not.toHaveBeenCalled();
    expect(connection().leave).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/pishpirik/lobby');
    connection().get.mockReturnValue({ lobby: null });
  });

  it("the friend's table takes the place of the one you are at, never lying over a game that goes on under it", async () => {
    const { router, usePathname } = jest.requireMock('expo-router') as {
      router: { push: jest.Mock; replace: jest.Mock };
      usePathname: jest.Mock;
    };
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    connection().join.mockResolvedValue({ ok: true, code: 'WRCCS' });
    const joinFrom = async (here: string) => {
      router.push.mockClear();
      router.replace.mockClear();
      usePathname.mockReturnValue(here);
      const { unmount } = await render(<Invites />);
      await arrive();
      await fireEvent.press(screen.getByRole('button', { name: 'Join BenM' }));
      await unmount();
    };
    // in a game against the bots, or at a Pishpirik table: that one is over
    for (const table of ['/play', '/pishpirik/play', '/pishpirik/lobby']) {
      await joinFrom(table);
      expect(router.replace).toHaveBeenCalledWith('/lobby');
      expect(router.push).not.toHaveBeenCalled();
    }
    // at another Gur table already: that screen shows the friend's by itself
    await joinFrom('/lobby');
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    usePathname.mockReturnValue('/gur');
  });

  it('is not shown for the Pishpirik table you are at, and says in your language why joining one did not work', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    pishpirikConnection().get.mockReturnValue({ lobby: { code: 'HERE2' } });
    await render(<Invites />);
    await arrive('HERE2', 'pishpirik');
    expect(screen.queryByTestId('invite')).toBeNull();
    pishpirikConnection().get.mockReturnValue({ lobby: null });

    pishpirikConnection().join.mockResolvedValue({ ok: false, error: 'This game has already started' });
    await arrive('PQRST', 'pishpirik');
    await fireEvent.press(screen.getByRole('button', { name: 'Join BenM' }));
    expect(screen.getByTestId('invite-seconds')).toHaveTextContent('This game has already started');
    expect(connection().leave).not.toHaveBeenCalled();
  });

  it('says why joining did not work, and is not shown for the lobby you are already in', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    jest.useFakeTimers();
    connection().join.mockResolvedValue({ ok: false, error: 'This lobby is full' });
    await render(<Invites />);
    await arrive();
    await fireEvent.press(screen.getByRole('button', { name: 'Join BenM' }));
    expect(screen.getByTestId('invite-seconds')).toHaveTextContent('This lobby is full');
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));

    connection().get.mockReturnValue({ lobby: { code: 'HERE1' } });
    await arrive('HERE1');
    expect(screen.queryByTestId('invite')).toBeNull();
  });
});

describe('playing with friends when signed in', () => {
  const online = () =>
    (jest.requireMock('@/online/connection') as { online: { create: jest.Mock; join: jest.Mock } }).online;

  it('you play under the name on your profile: there is no name to type', async () => {
    mockHolder.account = (await started({ signedIn: true })).account;
    online().create.mockResolvedValue({ ok: true, code: 'WRCCS' });
    await render(<Friends />);
    expect(screen.getByTestId('playing-as')).toHaveTextContent('AnaKrasniqi');
    expect(screen.queryByLabelText('Your name')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Create a lobby' }));
    expect(online().create).toHaveBeenCalledWith('AnaKrasniqi');
  });

  it('a guest still types a name', async () => {
    mockHolder.account = (await started()).account;
    await render(<Friends />);
    expect(screen.getByLabelText('Your name')).toHaveProp('value', 'Typed name');
    expect(screen.queryByTestId('playing-as')).toBeNull();
  });
});

describe('pictures', () => {
  it('show a letter until they have come, which takes a while on a slow connection', async () => {
    let arrive: (came: boolean) => void = () => undefined;
    const prefetch = jest.spyOn(Image, 'prefetch').mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const url = 'https://example.com/slow.png';
    const first = await render(<Avatar name="Ana" url={url} testID="ana" />);
    expect(screen.getByText('A')).toBeOnTheScreen();
    expect(screen.queryByTestId('ana')).toBeNull();
    await act(async () => arrive(true));
    expect(screen.getByTestId('ana')).toHaveProp('source', { uri: url });
    expect(screen.queryByText('A')).toBeNull();
    // once it has come, it is there at once wherever the player is shown
    await first.unmount();
    await render(<Avatar name="Ana" url={url} testID="again" />);
    expect(screen.getByTestId('again')).toBeOnTheScreen();
    expect(prefetch).toHaveBeenCalledTimes(1);
    // one that does not come at all: the letter stays, a whole one
    prefetch.mockReturnValue(Promise.reject(new Error('offline')));
    await render(<Avatar name="𝒜na" url="https://example.com/none.png" testID="none" />);
    expect(screen.queryByTestId('none')).toBeNull();
    expect(screen.getByText('𝒜')).toBeOnTheScreen();
    prefetch.mockRestore();
  });

  it('a signed-in player shows their picture in the waiting room and at the table; others a letter', async () => {
    const member = (name: string, avatarUrl: string | null) => ({
      name,
      bot: false,
      connected: true,
      host: name === 'Ana',
      avatarUrl,
      chatId: `chat-${name}`,
      publicId: avatarUrl ? '48213377' : null,
    });
    await render(
      <LobbyRoom
        lobby={{
          code: 'WRCCS',
          you: 0,
          members: [member('Ana', 'https://example.com/a.png'), member('Ben', null)],
          settings: { aceHigh: true, rounds: 1, fillWithBots: false },
          game: null,
          kind: 'friends' as const,
          startsAt: null,
          turnEndsAt: null,
          nextRoundAt: null,
          now: Date.now(),
        }}
        onSettings={jest.fn()}
        onStart={jest.fn()}
        onLeave={jest.fn()}
        onInvite={jest.fn()}
      />,
    );
    expect(screen.getByTestId('picture-0')).toHaveProp('source', { uri: 'https://example.com/a.png' });
    expect(screen.queryByTestId('picture-1')).toBeNull();
    expect(screen.getByText('B')).toBeTruthy();

    const picture = 'https://example.com/c.png';
    await render(<PlayerPanel name="Cem" seat={2} avatarUrl={picture} tileCount={14} points={0} isTurn={false} />);
    expect(screen.getByTestId('picture-2')).toHaveProp('source', { uri: picture });
    // your own badge keeps saying "You"
    await render(<PlayerPanel name="Dea" seat={3} avatarUrl={picture} tileCount={14} points={0} isTurn={false} you />);
    expect(screen.queryByTestId('picture-3')).toBeNull();
    expect(screen.getByText('You')).toBeTruthy();
  });
});
