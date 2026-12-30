import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import { Account } from '@/account/account';
import type { AuthBackend, Profile } from '@/account/account';
import { toBoard } from '@/account/leaderboard';
import type { Board, BoardGame, BoardPeriod, BoardRow, BoardScope, LeaderboardBackend } from '@/account/leaderboard';
import { Shop } from '@/account/shop';
import type { ShopBackend } from '@/account/shop';
import Gurik from '@/app/index';
import Rankings from '@/app/rankings';
import { setLanguage } from '@/i18n';

const mockHolder: { account: Account | null; shop: Shop | null; boards: LeaderboardBackend | null } = {
  account: null,
  shop: null,
  boards: null,
};

jest.mock('@/account', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof ReactModule>('react');
  return {
    get account() {
      return mockHolder.account;
    },
    get shop() {
      return mockHolder.shop;
    },
    get leaderboards() {
      return mockHolder.boards;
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

jest.mock('@/online/connection', () => {
  const line = {
    subscribe: () => () => undefined,
    get: () => ({ lobby: null }),
    hasSavedSession: () => false,
    peekSaved: async () => ({ state: 'gone', waitsMs: null }),
  };
  return { online: line, pishpirikOnline: line };
});

const mockParams: { game?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const ANA: Profile = { id: 'user-a', publicId: '11111111', username: 'Ana', avatarUrl: null };

const row = (rank: number, username: string, wins: number, over: Partial<BoardRow> = {}): BoardRow => ({
  rank,
  publicId: `id-${username}`,
  username,
  avatarUrl: null,
  avatar: null,
  frame: null,
  owner: false,
  wins,
  played: wins,
  you: false,
  ...over,
});

/** A stand-in for Supabase: who is signed in, and the boards it answers with. */
function service(answer: (game: BoardGame, period: BoardPeriod, scope: BoardScope) => Promise<Board>) {
  let who: Profile | null = null;
  const listeners = new Set<() => void>();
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
  const shopBackend: ShopBackend = {
    catalogue: async () => [],
    mine: async () => ({
      coins: 0,
      owner: false,
      owned: [],
      loadout: {},
      dailyStreak: 0,
      dailyWaiting: false,
      dailyDay: 1,
      dailyNext: 0,
    }),
    buy: async () => 'failed',
    use: async () => false,
    useSet: async () => false,
    claimDaily: async () => 0,
    claimPractice: async () => 0,
    card: async () => null,
    missions: async () => [],
    claimMission: async () => 0,
  };
  const board = jest.fn(answer);
  mockHolder.account = new Account(auth);
  mockHolder.shop = new Shop(mockHolder.account, shopBackend);
  mockHolder.shop.start();
  mockHolder.account.start();
  mockHolder.boards = { board };
  const signIn = async () => {
    who = ANA;
    listeners.forEach((l) => l());
    await waitFor(() => expect(mockHolder.account!.get().status).toBe('signedIn'));
  };
  return { board, auth, signIn };
}

const TOP: Board = {
  rows: [row(1, 'Dea', 5, { owner: true }), row(1, 'Era', 5), row(3, 'Fan', 2)],
  you: row(57, 'Ana', 1, { you: true }),
};

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  setLanguage('en');
  delete mockParams.game;
});

describe('the rankings', () => {
  it("opens on the game it was opened for: this week's wins among everyone, with your own place below", async () => {
    mockParams.game = 'pishpirik';
    const { board, signIn } = service(async () => TOP);
    await signIn();
    await render(<Rankings />);
    expect(screen.getByRole('header', { name: 'Rankings' })).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: '1. Dea, 5 wins' })).toBeOnTheScreen();
    expect(board).toHaveBeenLastCalledWith('pishpirik', 'week', 'everyone');
    expect(screen.getByRole('tab', { name: 'Pishpirik' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'This week' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Everyone' })).toBeSelected();
    // as many wins share a place
    expect(screen.getByRole('button', { name: '1. Era, 5 wins' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '3. Fan, 2 wins' })).toBeOnTheScreen();
    expect(screen.getByText('#owner')).toBeOnTheScreen();
    expect(screen.getByText('Your place')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '57. Ana (you), 1 win' })).toBeOnTheScreen();
    expect(screen.getByText('Wins since Monday. Only games against other players count.')).toBeOnTheScreen();
  });

  it('opens on the first game, Pishpirik, and asks again for each game, period and scope', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { setParams: jest.Mock } };
    const { board, signIn } = service(async () => TOP);
    await signIn();
    await render(<Rankings />);
    await screen.findByRole('button', { name: '1. Dea, 5 wins' });
    expect(screen.getByRole('tab', { name: 'Pishpirik' })).toBeSelected();
    expect(board).toHaveBeenLastCalledWith('pishpirik', 'week', 'everyone');
    await fireEvent.press(screen.getByRole('tab', { name: 'Gur' }));
    expect(router.setParams).toHaveBeenLastCalledWith({ game: 'gur' });
    await waitFor(() => expect(board).toHaveBeenLastCalledWith('gur', 'week', 'everyone'));
    await fireEvent.press(screen.getByRole('tab', { name: 'All time' }));
    await waitFor(() => expect(board).toHaveBeenLastCalledWith('gur', 'all', 'everyone'));
    expect(screen.getByText('Every win. Only games against other players count.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Friends' }));
    await waitFor(() => expect(board).toHaveBeenLastCalledWith('gur', 'all', 'friends'));
  });

  it('opens next time on the game looked at last', async () => {
    const { board } = service(async () => TOP);
    const first = await render(<Rankings />);
    await screen.findByRole('button', { name: '1. Dea, 5 wins' });
    await fireEvent.press(screen.getByRole('tab', { name: 'Gur' }));
    await first.unmount();
    board.mockClear();
    await render(<Rankings />);
    await screen.findByRole('button', { name: '1. Dea, 5 wins' });
    expect(screen.getByRole('tab', { name: 'Gur' })).toBeSelected();
    expect(board).toHaveBeenLastCalledWith('gur', 'week', 'everyone');
  });

  it("the friends' board asks you to sign in first", async () => {
    const { board, auth } = service(async () => TOP);
    await render(<Rankings />);
    await screen.findByRole('button', { name: '1. Dea, 5 wins' });
    await fireEvent.press(screen.getByRole('tab', { name: 'Friends' }));
    expect(screen.getByText('Sign in to see how you rank among your friends.')).toBeOnTheScreen();
    expect(board).not.toHaveBeenCalledWith('pishpirik', 'week', 'friends');
    const signIns = screen.getAllByRole('button', { name: 'Sign in with Google' });
    await fireEvent.press(signIns[signIns.length - 1]!);
    expect(auth.signInWithGoogle).toHaveBeenCalled();
  });

  it('says so when nobody has won yet, and when you have no win on the board', async () => {
    const { signIn } = service(async () => ({ rows: [], you: null }));
    await signIn();
    await render(<Rankings />);
    expect(await screen.findByText('Nobody has won a game this week yet. Be the first!')).toBeOnTheScreen();
    expect(screen.getByText('You are not on this board yet: win a game online or with friends.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'All time' }));
    expect(await screen.findByText('Nobody has won a game yet. Be the first!')).toBeOnTheScreen();
  });

  it('a board that could not be loaded can be asked for again', async () => {
    let down = true;
    const { board } = service(async () => {
      if (down) throw new Error('offline');
      return TOP;
    });
    await render(<Rankings />);
    expect(await screen.findByText('The rankings could not be loaded.')).toBeOnTheScreen();
    down = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: '1. Dea, 5 wins' })).toBeOnTheScreen();
    expect(board).toHaveBeenCalledTimes(2);
  });

  it('a tap on a player opens their stats in that game', async () => {
    service(async () => TOP);
    await render(<Rankings />);
    await fireEvent.press(await screen.findByRole('button', { name: '3. Fan, 2 wins' }));
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Fan/);
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Pishpirik/);
  });

  it('in Albanian', async () => {
    setLanguage('sq');
    service(async () => TOP);
    await render(<Rankings />);
    expect(await screen.findByRole('button', { name: '1. Dea, 5 fitore' })).toBeOnTheScreen();
    for (const tab of ['Këtë javë', 'Gjithsej', 'Të gjithë', 'Shokët']) {
      expect(screen.getByRole('tab', { name: tab })).toBeOnTheScreen();
    }
    expect(screen.getByRole('header', { name: 'Renditja' })).toBeOnTheScreen();
  });

  it('keeps only designs this app knows, and drops what is not a player', () => {
    const board = toBoard({
      rows: [
        { ...row(1, 'Dea', 5), avatar: 'kingOfSpades', frame: 'emeraldFelt' },
        { ...row(2, 'Era', 3), avatar: 'somethingElse', frame: 'classic' },
        { rank: 3, wins: 1 },
      ],
      you: null,
    });
    expect(board.rows.map((r) => [r.username, r.avatar, r.frame])).toEqual([
      ['Dea', 'kingOfSpades', 'emeraldFelt'],
      ['Era', null, null],
    ]);
    expect(toBoard(null)).toEqual({ rows: [], you: null });
  });
});

describe('the rankings on the first page', () => {
  it('are one button under both games, opening the rankings', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    service(async () => TOP);
    await render(<Gurik />);
    expect(screen.getAllByRole('button', { name: 'Rankings' })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Rankings' }));
    expect(router.push).toHaveBeenLastCalledWith('/rankings');
  });

  it('are not there when the game has no accounts', async () => {
    mockHolder.account = new Account(null);
    mockHolder.shop = new Shop(mockHolder.account, null);
    mockHolder.boards = null;
    await render(<Gurik />);
    expect(screen.getByRole('button', { name: 'Gur' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Rankings' })).toBeNull();
  });
});
