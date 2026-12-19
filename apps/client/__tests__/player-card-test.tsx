import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import { Friends } from '@/account/friends';
import type { FriendsBackend, Person } from '@/account/friends';
import { PlayerCardSheet } from '@/components/PlayerStats';
import { setLanguage } from '@/i18n';

/** Who is signed in, and a friends list over a stand-in for the database. */
const mockHolder: { signedIn: boolean; friends: Friends | null } = { signedIn: true, friends: null };

jest.mock('@/account', () => {
  const { useEffect, useSyncExternalStore } = jest.requireActual<typeof ReactModule>('react');
  const card = {
    username: 'Ben',
    publicId: '22222222',
    avatarUrl: null,
    owner: false,
    loadout: { avatar: 'classic', frame: 'classic', chat: 'classic', tiles: 'classic', cards: 'classic' },
    games: {
      gur: { played: 4, won: 1, bestStreak: 1, counts: { closes: 2 }, title: 'beginner' },
      pishpirik: { played: 0, won: 0, bestStreak: 0, counts: {}, title: 'beginner' },
    },
    achievements: [],
  };
  return {
    get friends() {
      return mockHolder.friends;
    },
    shop: { card: async () => card },
    useShop: () => ({ card: null }),
    useAccount: () => ({ status: mockHolder.signedIn ? 'signedIn' : 'signedOut' }),
    useFriends: () => {
      const f = mockHolder.friends!;
      useEffect(() => void f.refresh(), [f]);
      return useSyncExternalStore(f.subscribe, f.get, f.get);
    },
  };
});

const BEN: Person = { id: 'user-ben', publicId: '22222222', username: 'Ben', avatarUrl: null, state: 'friend' };

/** The database's side: Ana's list as it is, and what it answers to a request. */
function database(people: Person[]) {
  const list = jest.fn(async () => people);
  const add = jest.fn<ReturnType<FriendsBackend['add']>, Parameters<FriendsBackend['add']>>(async () => {
    people = [{ ...BEN, state: 'outgoing' }];
    return { status: 'sent', username: 'Ben' };
  });
  const accept = jest.fn(async () => {
    people = [{ ...BEN, state: 'friend' }];
  });
  const backend: FriendsBackend = { list, add, accept, remove: jest.fn(async () => undefined) };
  mockHolder.friends = new Friends(backend);
  return { list, add, accept };
}

const sheet = (over: Partial<Parameters<typeof PlayerCardSheet>[0]> = {}) => (
  <PlayerCardSheet game="gur" name="Ben" publicId="22222222" look={null} you={false} onClose={jest.fn()} {...over} />
);

async function open(over: Partial<Parameters<typeof PlayerCardSheet>[0]> = {}) {
  await render(sheet(over));
  await act(async () => {});
}

beforeEach(() => {
  mockHolder.signedIn = true;
  setLanguage('en');
});

describe("a player's card at a table", () => {
  it('asks a player you do not know yet to be friends', async () => {
    const db = database([]);
    await open();
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Ben/);
    await fireEvent.press(screen.getByRole('button', { name: 'Add friend' }));
    expect(db.add).toHaveBeenCalledWith('22222222');
    expect(screen.getByTestId('friendship-note')).toHaveTextContent('Request sent to Ben');
    expect(screen.getByTestId('friendship')).toHaveTextContent('Friend request sent');
    expect(screen.queryByRole('button', { name: 'Add friend' })).toBeNull();
    // closing is still there, now the only button
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();
  });

  it('accepts their request when they asked you first', async () => {
    const db = database([{ ...BEN, state: 'incoming' }]);
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Accept friend request' }));
    expect(db.accept).toHaveBeenCalledWith('user-ben');
    expect(screen.getByTestId('friendship')).toHaveTextContent('You are friends');
    expect(screen.queryByRole('button', { name: 'Accept friend request' })).toBeNull();
  });

  it('says so when you are friends already, or asked already, and offers nothing more', async () => {
    database([BEN]);
    await open();
    expect(screen.getByTestId('friendship')).toHaveTextContent('You are friends');
    expect(screen.queryByRole('button', { name: 'Add friend' })).toBeNull();
  });

  it("shows the database's reason when nothing came of it, and lets you try again", async () => {
    const db = database([]);
    db.add.mockResolvedValueOnce({ status: 'blocked', username: 'Ben' });
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Add friend' }));
    expect(screen.getByTestId('friendship-note')).toHaveTextContent(/You blocked Ben/);
    expect(screen.getByRole('button', { name: 'Add friend' })).toBeOnTheScreen();
  });

  it('offers no friend request while you are signed out', async () => {
    database([]);
    mockHolder.signedIn = false;
    await open();
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Ben/);
    expect(screen.queryByRole('button', { name: 'Add friend' })).toBeNull();
  });

  it('offers none on your own card', async () => {
    database([]);
    await open({ you: true });
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Ben/);
    expect(screen.queryByRole('button', { name: 'Add friend' })).toBeNull();
  });

  it('a guest has no stats, and no friend request', async () => {
    database([]);
    await open({ publicId: null });
    expect(screen.getByTestId('player-card')).toHaveTextContent(/A guest: no stats\./);
    expect(screen.queryByRole('button', { name: 'Add friend' })).toBeNull();
  });

  it('a bot neither', async () => {
    database([]);
    await open({ publicId: null, bot: true });
    expect(screen.getByTestId('player-card')).toHaveTextContent(/A bot: no stats\./);
    expect(screen.queryByRole('button', { name: 'Add friend' })).toBeNull();
  });

  it('in Albanian too', async () => {
    database([]);
    setLanguage('sq');
    await open();
    expect(screen.getByRole('button', { name: 'Shto si shok' })).toBeOnTheScreen();
  });
});
