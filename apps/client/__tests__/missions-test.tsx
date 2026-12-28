import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import { Text } from 'react-native';
import { Account } from '@/account/account';
import type { AuthBackend, Profile } from '@/account/account';
import { Shop, toMissions, waitingToClaim } from '@/account/shop';
import type { Mine, Mission, ShopBackend } from '@/account/shop';
import Missions from '@/app/missions';
import { setLanguage } from '@/i18n';
import { useRewardNews } from '@/online/rewardNews';

const mockHolder: { account: Account | null; shop: Shop | null } = { account: null, shop: null };

jest.mock('@/account', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof ReactModule>('react');
  return {
    get account() {
      return mockHolder.account;
    },
    get shop() {
      return mockHolder.shop;
    },
    useAccount: () => {
      const a = mockHolder.account!;
      return useSyncExternalStore(a.subscribe, a.get, a.get);
    },
    useShop: () => {
      const s = mockHolder.shop!;
      return useSyncExternalStore(s.subscribe, s.get, s.get);
    },
    useFriends: () => ({ status: 'ready', people: [] }),
    useMessages: () => ({ status: 'ready', chats: [], unread: 0, threads: {}, blocked: [] }),
    friends: { refresh: async () => undefined },
    messages: { setPoke: () => undefined, refresh: async () => undefined },
  };
});

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const ANA: Profile = { id: 'user-a', publicId: '11111111', username: 'Ana', avatarUrl: null };

/** A stand-in for Supabase: who is signed in, their coins, today's bonus and today's missions. */
function service(start: { streak?: number; waiting?: boolean; missions?: Mission[]; down?: boolean } = {}) {
  let who: Profile | null = null;
  const listeners = new Set<() => void>();
  const state = {
    coins: 1000,
    streak: start.streak ?? 2,
    waiting: start.waiting ?? true,
    missions: (
      start.missions ?? [
        { id: 'play3', goal: 3, progress: 3, reward: 30, claimed: false },
        { id: 'win1', goal: 1, progress: 0, reward: 40, claimed: false },
        { id: 'closes2', goal: 2, progress: 1, reward: 40, claimed: false },
      ]
    ).map((m) => ({ ...m })),
    down: start.down ?? false,
  };
  const DAILY = [10, 15, 20, 25, 30, 40, 50];
  const auth: AuthBackend = {
    session: async () => (who ? { userId: who.id, token: 't' } : null),
    onChange: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    signInWithGoogle: jest.fn(async () => null),
    signOut: async () => undefined,
    profile: async (id) => (id === ANA.id ? ANA : null),
    rename: async () => ({ ok: false, reason: 'failed' }),
    deleteAccount: async () => false,
  };
  const backend: ShopBackend = {
    catalogue: async () => [],
    mine: async (): Promise<Mine> => {
      if (state.down) throw new Error('offline');
      // as my_shop: the day the waiting bonus would be, or (taken) the streak's day today
      const day = state.waiting ? (state.streak % 7) + 1 : 1;
      return {
        coins: state.coins,
        owner: false,
        owned: [],
        loadout: {},
        dailyStreak: state.streak,
        dailyWaiting: state.waiting,
        dailyDay: day,
        dailyNext: DAILY[day - 1]!,
      };
    },
    buy: async () => 'failed',
    use: async () => false,
    useSet: async () => false,
    claimDaily: jest.fn(async () => {
      if (!state.waiting) return 0;
      state.waiting = false;
      state.streak = (state.streak % 7) + 1;
      const coins = DAILY[state.streak - 1]!;
      state.coins += coins;
      return coins;
    }),
    claimPractice: async () => 0,
    card: async () => null,
    missions: async () => state.missions.map((m) => ({ ...m })),
    claimMission: jest.fn(async (id: string) => {
      const m = state.missions.find((x) => x.id === id);
      if (!m || m.claimed || m.progress < m.goal) return 0;
      m.claimed = true;
      state.coins += m.reward;
      return m.reward;
    }),
  };
  mockHolder.account = new Account(auth);
  mockHolder.shop = new Shop(mockHolder.account, backend);
  mockHolder.shop.start();
  mockHolder.account.start();
  const signIn = async (then: 'ready' | 'failed' = 'ready') => {
    who = ANA;
    listeners.forEach((l) => l());
    await waitFor(() => expect(mockHolder.shop!.get().status).toBe(then));
  };
  return { state, backend, auth, signIn };
}

beforeEach(() => {
  jest.clearAllMocks();
  setLanguage('en');
});

describe('the missions in the shop store', () => {
  it("are fetched with your coins, and count what waits to be claimed: today's bonus and missions done", async () => {
    const s = service();
    await s.signIn();
    const snapshot = mockHolder.shop!.get();
    expect(snapshot.missions?.map((m) => m.id)).toEqual(['play3', 'win1', 'closes2']);
    expect(waitingToClaim(snapshot)).toBe(2);
    expect(await mockHolder.shop!.claimMission('play3')).toBe(30);
    expect(waitingToClaim(mockHolder.shop!.get())).toBe(1);
    expect(mockHolder.shop!.get().coins).toBe(1030);
    expect(await mockHolder.shop!.claimMission('play3')).toBe(0);
    expect(await mockHolder.shop!.claimDaily()).toBe(20);
    expect(waitingToClaim(mockHolder.shop!.get())).toBe(0);
  });

  it('read from the database: only well-formed missions', () => {
    expect(
      toMissions({
        day: '2026-12-17',
        missions: [{ id: 'win1', goal: 1, progress: 1, reward: 40, claimed: true }, { goal: 2 }, null],
      }),
    ).toEqual([{ id: 'win1', goal: 1, progress: 1, reward: 40, claimed: true }]);
    expect(toMissions(null)).toEqual([]);
  });
});

describe('the missions page', () => {
  it('signed out, it asks you to sign in', async () => {
    const s = service();
    await render(<Missions />);
    expect(screen.getByRole('header', { name: 'Missions' })).toBeOnTheScreen();
    expect(screen.getByText(/Sign in to get the daily bonus and the missions/)).toBeOnTheScreen();
    const signIns = screen.getAllByRole('button', { name: 'Sign in with Google' });
    await fireEvent.press(signIns[signIns.length - 1]!);
    expect(s.auth.signInWithGoogle).toHaveBeenCalled();
  });

  it("claims today's bonus: day 3 of 7, then tomorrow's coins", async () => {
    const s = service({ streak: 2 });
    await s.signIn();
    await render(
      <>
        <Probe />
        <Missions />
      </>,
    );
    expect(screen.getByTestId('daily-bonus')).toHaveTextContent(/Day 3 of 7/);
    await fireEvent.press(screen.getByRole('button', { name: 'Claim 20 coins: Daily bonus' }));
    expect(s.backend.claimDaily).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Claimed · Tomorrow: \+25/)).toBeOnTheScreen();
    expect(screen.getByTestId('missions-coins')).toHaveTextContent('1,020 coins');
    expect(screen.getByTestId('reward-coins')).toHaveTextContent('20');
  });

  it('shows the three missions with how far you are; a done one is claimed once', async () => {
    const s = service();
    await s.signIn();
    await render(<Missions />);
    expect(screen.getByText('Play 3 games with other players')).toBeOnTheScreen();
    expect(screen.getByTestId('mission-closes2')).toHaveTextContent(/1 of 2/);
    expect(screen.getByTestId('mission-win1')).toHaveTextContent(/0 of 1/);
    // only the done one has a Claim button
    expect(screen.queryByRole('button', { name: /Claim 40 coins/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Claim 30 coins: Play 3 games with other players' }));
    expect(s.backend.claimMission).toHaveBeenCalledWith('play3');
    await waitFor(() => expect(screen.getByTestId('mission-play3')).toHaveTextContent(/Claimed/));
    expect(screen.queryByRole('button', { name: /Claim 30 coins/ })).toBeNull();
    expect(screen.getByText(/New missions (in \d+ hours|within the hour)/)).toBeOnTheScreen();
  });

  it('watching an ad for coins is coming; the shop is one tap away', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    const s = service();
    await s.signIn();
    await render(<Missions />);
    expect(screen.getByTestId('ads')).toHaveTextContent(/Watch an ad.*Coming soon/);
    await fireEvent.press(screen.getByRole('button', { name: 'Open the shop ›' }));
    expect(router.push).toHaveBeenCalledWith('/shop');
  });

  it('when the account cannot be reached, it can try again', async () => {
    const s = service({ down: true });
    await s.signIn('failed');
    await render(<Missions />);
    expect(await screen.findByText('The missions could not be loaded.')).toBeOnTheScreen();
    s.state.down = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('daily-bonus')).toBeOnTheScreen();
  });

  it('in Albanian', async () => {
    setLanguage('sq');
    const s = service();
    await s.signIn();
    await render(<Missions />);
    expect(screen.getByRole('header', { name: 'Misionet' })).toBeOnTheScreen();
    expect(screen.getByTestId('daily-bonus')).toHaveTextContent(/Bonusi ditor.*Dita 3 nga 7/);
    expect(screen.getByText('Luaj 3 lojëra me lojtarë të tjerë')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Merr 30 monedha: Luaj 3 lojëra me lojtarë të tjerë' }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('ads')).toHaveTextContent(/Së shpejti/);
  });
});

/** The coins the reward toast would show. */
function Probe() {
  return <Text testID="reward-coins">{useRewardNews()?.news.coins ?? ''}</Text>;
}
