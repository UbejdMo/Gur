import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { createGameWithDeal, discard, nextRound, playerView, timeoutMove } from '@gur/engine';
import type { Game, PlayerView } from '@gur/engine';
import type { Ack, LobbyState } from '@gur/server/protocol';
import Friends from '@/app/friends';
import Home from '@/app/gur';
import Gurik from '@/app/index';
import LobbyScreen from '@/app/lobby';
import { LobbyRoom } from '@/components/LobbyRoom';
import { OnlineTable } from '@/components/OnlineTable';
import { ResultsOverlay } from '@/components/ResultsOverlay';
import type { Connection, OnlineSnapshot } from '@/online/connection';
import type * as ReactNative from 'react-native';
import { FILLER, NORMAL, t, ts } from '../test-utils/deal';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('@/online/connection', () => {
  const nothing: OnlineSnapshot = { status: 'idle', lobby: null, clockOffset: 0, notice: null, chat: [] };
  let snapshot = nothing;
  const listeners = new Set<() => void>();
  const set = (change: Partial<OnlineSnapshot>) => {
    snapshot = { ...nothing, ...change };
    for (const l of [...listeners]) l();
  };
  return {
    online: {
      subscribe: (l: () => void) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      get: () => snapshot,
      set,
      clearNotice: jest.fn(() => set({ notice: null })),
      savedName: jest.fn(() => 'Ana'),
      hasSavedSession: jest.fn(() => false),
      peekSaved: jest.fn(async () => ({ state: 'unknown', waitsMs: null })),
      create: jest.fn(),
      join: jest.fn(),
      find: jest.fn(),
      act: jest.fn(async () => ({ ok: true })),
      leave: jest.fn(async () => {}),
      stepAway: jest.fn(async () => {}),
      giveUp: jest.fn(),
      resume: jest.fn(async () => false),
      stopResuming: jest.fn(),
    },
    pishpirikOnline: {
      subscribe: () => () => undefined,
      get: () => nothing,
      hasSavedSession: jest.fn(() => false),
      peekSaved: jest.fn(async () => ({ state: 'unknown', waitsMs: null })),
    },
  };
});

type FakeLine = Record<
  | 'clearNotice'
  | 'savedName'
  | 'hasSavedSession'
  | 'peekSaved'
  | 'create'
  | 'join'
  | 'find'
  | 'leave'
  | 'stepAway'
  | 'giveUp'
  | 'resume'
  | 'stopResuming',
  jest.Mock
> & { set: (change: Partial<OnlineSnapshot>) => void };

const mocks = () => ({
  router: (jest.requireMock('expo-router') as { router: { push: jest.Mock; replace: jest.Mock } }).router,
  params: (jest.requireMock('expo-router') as { useLocalSearchParams: jest.Mock }).useLocalSearchParams,
  online: (jest.requireMock('@/online/connection') as { online: FakeLine }).online,
  pishpirikOnline: (jest.requireMock('@/online/connection') as { pishpirikOnline: FakeLine }).pishpirikOnline,
});

beforeEach(() => jest.clearAllMocks());

const NAMES = ['Ana', 'Ben', 'Cem'];

/** Three players at a table; `starter` holds the 15th tile, red 9. */
function game(starter = 0, rounds: 1 | 3 = 1): Game {
  const hands = [NORMAL, FILLER[0]!, FILLER[1]!].map(ts);
  const top = t('R9b');
  const used = new Set([...hands.flat(), t('R12'), top]);
  const rest = Array.from({ length: 106 }, (_, id) => id).filter((id) => !used.has(id));
  return createGameWithDeal({ aceHigh: true, rounds }, NAMES, starter, {
    indicator: t('R12'),
    hands,
    middle: [top, ...rest],
  });
}

function lobby(over: Partial<LobbyState> = {}): LobbyState {
  return {
    code: 'WRCCS',
    you: 0,
    members: NAMES.map((name, i) => ({
      name,
      bot: false,
      connected: true,
      host: i === 0,
      avatarUrl: null,
      publicId: null,
      chatId: `chat-${i}`,
    })),
    settings: { aceHigh: true, rounds: 1, fillWithBots: false },
    game: null,
    kind: 'friends',
    startsAt: null,
    turnEndsAt: null,
    nextRoundAt: null,
    now: Date.now(),
    ...over,
  };
}

describe('Home', () => {
  it('leads to playing with friends', async () => {
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play with friends' }));
    expect(mocks().router.push).toHaveBeenCalledWith('/friends');
  });

  it('says for a while why you are no longer at your table, when that is what brought you here', async () => {
    jest.useFakeTimers();
    try {
      mocks().online.set({ notice: 'You are no longer in that lobby' });
      await render(<Home />);
      expect(screen.getByRole('alert')).toHaveTextContent('You are no longer in that lobby');
      await act(() => jest.advanceTimersByTime(16_000));
      expect(screen.queryByRole('alert')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('going back into a lobby', () => {
  it('says so when the server is slow (asleep), and there is a way back meanwhile', async () => {
    jest.useFakeTimers();
    try {
      mocks().online.resume.mockReturnValueOnce(new Promise(() => {}));
      await render(<LobbyScreen />);
      expect(screen.getByText('Getting you back to your lobby…')).toBeOnTheScreen();
      expect(screen.queryByText(/waking/i)).toBeNull();
      await act(() => jest.advanceTimersByTime(4_100));
      expect(screen.getByText(/waking/i)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
      expect(mocks().online.stopResuming).toHaveBeenCalled();
      expect(mocks().router.replace).toHaveBeenCalledWith('/gur');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('the Leave button', () => {
  const leaveFrom = async (at: LobbyState, button = 'Leave the game') => {
    const { online, router } = mocks();
    online.set({ status: 'online', lobby: at });
    const { unmount } = await render(<LobbyScreen />);
    await fireEvent.press(screen.getByRole('button', { name: button }));
    const asked = screen.queryByTestId('leave-confirm')?.props.children ? screen.getByTestId('leave-confirm') : null;
    if (asked) {
      expect(asked).toHaveTextContent(/You have 30 seconds to come back to your seat/);
      await fireEvent.press(within(asked).getByRole('button', { name: 'Leave' }));
    }
    expect(router.replace).toHaveBeenCalledWith('/gur');
    // on the way out, the screen does not take the seat back by itself
    online.resume.mockClear();
    await act(async () => online.set({ lobby: null }));
    expect(online.resume).not.toHaveBeenCalled();
    await unmount();
    return { held: online.stepAway.mock.calls.length, left: online.leave.mock.calls.length };
  };

  it('in the middle of a match keeps the seat for a while, and says so', async () => {
    expect(await leaveFrom(lobby({ game: playerView(game(), 0) }))).toEqual({ held: 1, left: 0 });
  });

  it('is leaving before a game, after the match, and once the other player has gone and you won', async () => {
    expect(await leaveFrom(lobby(), 'Leave the lobby')).toEqual({ held: 0, left: 1 });
    jest.clearAllMocks();
    let over = game(1);
    while (over.status === 'playing') over = timeoutMove(over);
    expect(await leaveFrom(lobby({ game: playerView(over, 0) }), 'Leave')).toEqual({ held: 0, left: 1 });
    jest.clearAllMocks();
    const won = lobby({ game: playerView(game(), 0), opponentLeft: { name: 'Ben', chatId: 'chat-1', ended: true } });
    expect(await leaveFrom(won, 'Leave')).toEqual({ held: 0, left: 1 });
  });
});

describe('gone from the table by going back, not with its Leave button', () => {
  /** How often the seat was given up when the screen went, with this lobby on it. */
  const givenUp = async (at: LobbyState | null) => {
    const { online } = mocks();
    online.leave.mockClear();
    online.set({ status: 'online', lobby: at });
    const { unmount } = await render(<LobbyScreen />);
    expect(online.leave).not.toHaveBeenCalled();
    await unmount();
    online.set({});
    return online.leave.mock.calls.length;
  };

  it('gives the seat up before a game and after one: nobody is sat down with a player who is not there', async () => {
    expect(await givenUp(lobby())).toBe(1);
    expect(await givenUp(lobby({ kind: 'public' }))).toBe(1);
    let over = game(1);
    while (over.status === 'playing') over = timeoutMove(over);
    expect(await givenUp(lobby({ game: playerView(over, 0) }))).toBe(1);
  });

  it('keeps it in the middle of a match, between two rounds too; and stops waiting to get back to one', async () => {
    expect(await givenUp(lobby({ game: playerView(game(), 0) }))).toBe(0);
    let between = game(1, 3);
    while (between.status === 'playing') between = timeoutMove(between);
    expect(between.status).toBe('roundOver');
    expect(await givenUp(lobby({ game: playerView(between, 0) }))).toBe(0);

    mocks().online.stopResuming.mockClear();
    mocks().online.resume.mockReturnValueOnce(new Promise(() => {}));
    expect(await givenUp(null)).toBe(0);
    expect(mocks().online.stopResuming).toHaveBeenCalled();
  });
});

describe('Play online', () => {
  beforeEach(() => localStorage.clear());

  it('asks a guest for a name, 12-13-1 and the rounds, finds a table, and remembers the choices', async () => {
    mocks().online.find.mockResolvedValue({ ok: true, code: 'QWERT' });
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play online' }));
    const setup = within(screen.getByTestId('online-setup'));
    expect(setup.getByLabelText('Your name').props.value).toBe('Ana');
    expect(setup.getByRole('switch', { name: 'Allow 12-13-1' }).props.value).toBe(true);
    // one round unless chosen otherwise, as before
    expect(setup.getByRole('radio', { name: '1 round' })).toBeChecked();
    await fireEvent(setup.getByRole('switch', { name: 'Allow 12-13-1' }), 'valueChange', false);
    await fireEvent.press(setup.getByRole('radio', { name: '3 rounds' }));
    expect(setup.getByRole('radio', { name: '3 rounds' })).toBeChecked();
    await fireEvent.press(setup.getByRole('button', { name: 'Find players' }));
    expect(mocks().online.find).toHaveBeenCalledWith('Ana', false, 3);
    expect(mocks().router.push).toHaveBeenCalledWith('/lobby');
    expect(JSON.parse(localStorage.getItem('gur.online')!)).toEqual({ aceHigh: false, rounds: 3 });
  });

  it("needs a name, and shows the server's reason when it refuses", async () => {
    mocks().online.find.mockResolvedValue({ ok: false, error: 'The server is full right now. Please try again later' });
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play online' }));
    await fireEvent.changeText(screen.getByLabelText('Your name'), '  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Find players' }));
    expect(screen.getByTestId('online-error')).toHaveTextContent('Please choose a name');
    expect(mocks().online.find).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Find players' }));
    expect(screen.getByTestId('online-error')).toHaveTextContent(
      'The server is full right now. Please try again later',
    );
    expect(mocks().router.push).not.toHaveBeenCalled();
  });

  it('closed while the server wakes, the table is not wanted any more: nobody is taken to it later', async () => {
    let answer: (found: Ack<{ code: string }>) => void = () => {};
    mocks().online.find.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mocks().online.giveUp.mockImplementation(() => answer({ ok: false, error: 'The server did not answer' }));
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play online' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Find players' }));
    expect(mocks().online.giveUp).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Close play online' }));
    expect(mocks().online.giveUp).toHaveBeenCalled();
    await act(async () => {});
    expect(mocks().router.push).not.toHaveBeenCalled();
  });

  it('remembers 12-13-1 off and the rounds from an earlier visit (an older visit chose one round)', async () => {
    localStorage.setItem('gur.online', JSON.stringify({ aceHigh: false }));
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play online' }));
    expect(screen.getByRole('switch', { name: 'Allow 12-13-1' }).props.value).toBe(false);
    expect(screen.getByRole('radio', { name: '1 round' })).toBeChecked();
  });

  it('remembers 5 rounds', async () => {
    localStorage.setItem('gur.online', JSON.stringify({ aceHigh: true, rounds: 5 }));
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play online' }));
    expect(screen.getByRole('radio', { name: '5 rounds' })).toBeChecked();
  });
});

describe('waiting at a public table', () => {
  const room = (players: number, startsAt: number | null) =>
    lobby({
      kind: 'public',
      startsAt,
      you: 0,
      members: lobby()
        .members.slice(0, players)
        .map((m) => ({ ...m, host: false })),
      settings: { aceHigh: false, rounds: 1, fillWithBots: false },
    });
  const props = () => ({
    onSettings: jest.fn(),
    onStart: jest.fn(),
    onInvite: jest.fn(),
    onLeave: jest.fn(),
    clockOffset: 0,
  });

  it('shows the seats filling up and when the game starts, with no options, no leader and no bots', async () => {
    const p = props();
    await render(<LobbyRoom lobby={room(2, Date.now() + 20_400)} {...p} />);
    expect(screen.getByRole('header', { name: 'Finding players' })).toBeOnTheScreen();
    expect(await screen.findByText('The game starts in 21 seconds, or as soon as four are here.')).toBeOnTheScreen();
    expect(screen.getAllByTestId('member')).toHaveLength(2);
    expect(screen.getAllByText('Looking for a player…')).toHaveLength(2);
    expect(screen.getByTestId('table-rules')).toHaveTextContent('12-13-1 not allowed · One round');
    expect(screen.getByTestId('lobby-code')).toHaveTextContent(/type WRCCS/);
    expect(screen.queryByText(/bot/i)).toBeNull();
    for (const name of ['Start the game', 'Allow 12-13-1', 'Play against bots']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByText('Leader')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Stop looking' }));
    expect(p.onLeave).toHaveBeenCalled();
  });

  it('the players there can start sooner: Start now shows how many asked, and asking again does nothing', async () => {
    const p = props();
    p.onStart.mockResolvedValue({ ok: true });
    const three = room(3, Date.now() + 20_400);
    await render(<LobbyRoom lobby={{ ...three, startVotes: [] }} {...p} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start now · 0/3' }));
    expect(p.onStart).toHaveBeenCalledTimes(1);

    // the server counts Ana (you) and Cem: two of three, and Ana waits for Ben
    const asked = { ...three, startVotes: [three.members[0]!.chatId, three.members[2]!.chatId] };
    await render(<LobbyRoom lobby={asked} {...p} />);
    const waiting = screen.getByRole('button', { name: 'Waiting for the others · 2/3' });
    await fireEvent.press(waiting);
    expect(p.onStart).toHaveBeenCalledTimes(1);
    // a player whose app dropped is not counted among those there
    const dropped = { ...asked, members: asked.members.map((m, i) => (i === 1 ? { ...m, connected: false } : m)) };
    await render(<LobbyRoom lobby={dropped} {...p} />);
    expect(screen.getByRole('button', { name: 'Waiting for the others · 2/2' })).toBeOnTheScreen();
  });

  it('shows why asking to start was refused, and nothing to press alone or with an older server', async () => {
    const p = props();
    p.onStart.mockResolvedValue({ ok: false, error: 'Wait until somebody else sits down' });
    await render(<LobbyRoom lobby={{ ...room(2, Date.now() + 9_000), startVotes: [] }} {...p} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start now · 0/2' }));
    expect(screen.getByTestId('lobby-error')).toHaveTextContent('Wait until somebody else sits down');

    await render(<LobbyRoom lobby={{ ...room(1, null), startVotes: [] }} {...p} />);
    expect(screen.queryByTestId('start-now')).toBeNull();
    await render(<LobbyRoom lobby={room(2, Date.now() + 9_000)} {...p} />);
    expect(screen.queryByTestId('start-now')).toBeNull();
  });

  it('a player alone waits for at least one more, however long it takes, with no clock', async () => {
    for (const players of [1, 2]) {
      // two seats, but one player dropped: the server has stopped the clock
      await render(<LobbyRoom lobby={room(players, null)} {...props()} />);
      expect(screen.getByTestId('match-status')).toHaveTextContent(
        'Looking for players… The game starts when at least one more player comes.',
      );
      expect(screen.queryByRole('button', { name: 'Play against bots' })).toBeNull();
    }
  });

  it('on a phone on its side, puts the seats beside the choices', async () => {
    const rn = jest.requireActual<typeof ReactNative>('react-native');
    const size = jest
      .spyOn(rn, 'useWindowDimensions')
      .mockReturnValue({ width: 844, height: 390, scale: 3, fontScale: 1 });
    try {
      await render(<LobbyRoom lobby={room(1, null)} {...props()} />);
      expect(screen.getByRole('header', { name: 'Finding players' })).toHaveStyle({ fontSize: 22 });
    } finally {
      size.mockRestore();
    }
  });
});

describe('Play with friends', () => {
  it('starts with the choice: create a lobby or join one', async () => {
    await render(<Friends />);
    expect(screen.getByRole('button', { name: 'Create a lobby' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Join a lobby' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Lobby code')).toBeNull();
    // joining asks for the code; Back returns to the choice, and then to the first screen
    await fireEvent.press(screen.getByRole('button', { name: 'Join a lobby' }));
    expect(screen.getByLabelText('Lobby code')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Create a lobby' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Create a lobby' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mocks().router.replace).toHaveBeenCalledWith('/gur');
  });

  it('remembers your name, opens a lobby and goes to it', async () => {
    const { online, router } = mocks();
    online.create.mockResolvedValue({ ok: true, code: 'WRCCS' });
    await render(<Friends />);
    expect(screen.getByLabelText('Your name')).toHaveProp('value', 'Ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Create a lobby' }));
    expect(online.create).toHaveBeenCalledWith('Ana');
    expect(router.replace).toHaveBeenCalledWith('/lobby');
  });

  it("joins with a code, typed in any case, and shows the server's reason when it is refused", async () => {
    const { online, router } = mocks();
    online.join.mockResolvedValue({ ok: false, error: 'No lobby has that code. Check it and try again' });
    await render(<Friends />);
    await fireEvent.press(screen.getByRole('button', { name: 'Join a lobby' }));
    await fireEvent.changeText(screen.getByLabelText('Lobby code'), 'wrccs');
    expect(screen.getByLabelText('Lobby code')).toHaveProp('value', 'WRCCS');
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    expect(online.join).toHaveBeenCalledWith('WRCCS', 'Ana');
    expect(screen.getByTestId('friends-error')).toHaveTextContent(/No lobby has that code/);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('left before the lobby is there, it is not wanted any more', async () => {
    mocks().online.create.mockReturnValue(new Promise(() => {}));
    const view = await render(<Friends />);
    await fireEvent.press(screen.getByRole('button', { name: 'Create a lobby' }));
    expect(mocks().online.giveUp).not.toHaveBeenCalled();
    await view.unmount();
    expect(mocks().online.giveUp).toHaveBeenCalledTimes(1);
  });

  it('asks for a name and a code before bothering the server', async () => {
    const { online } = mocks();
    online.savedName.mockReturnValueOnce('');
    await render(<Friends />);
    await fireEvent.press(screen.getByRole('button', { name: 'Create a lobby' }));
    expect(screen.getByTestId('friends-error')).toHaveTextContent('Please choose a name');
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Ben');
    await fireEvent.press(screen.getByRole('button', { name: 'Join a lobby' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByTestId('friends-error')).toHaveTextContent(/Type the code/);
    expect(online.create).not.toHaveBeenCalled();
    expect(online.join).not.toHaveBeenCalled();
  });

  it("Gur's first screen offers the way back to a seat still held, and never takes you there by itself", async () => {
    const { online, router } = mocks();
    online.hasSavedSession.mockReturnValue(true);
    online.peekSaved.mockResolvedValueOnce({ state: 'held', waitsMs: null });
    await render(<Home />);
    await act(async () => {});
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Go back to your game' }));
    expect(router.push).toHaveBeenCalledWith('/lobby');
    online.hasSavedSession.mockReturnValue(false);
  });

  it('counts down on the button the seconds the seat still waits as if you never went', async () => {
    const { online } = mocks();
    online.hasSavedSession.mockReturnValue(true);
    online.peekSaved.mockResolvedValueOnce({ state: 'held', waitsMs: 14_000 });
    await render(<Home />);
    await act(async () => {});
    expect(screen.getByTestId('rejoin')).toHaveTextContent('Go back to your game · 14s');
    expect(screen.getByRole('button', { name: 'Go back to your game, 14 seconds left' })).toBeOnTheScreen();
    online.hasSavedSession.mockReturnValue(false);
  });

  it('offers nothing once the server says the seat has gone, or its game is over', async () => {
    const { online } = mocks();
    online.hasSavedSession.mockReturnValue(true);
    online.peekSaved.mockResolvedValueOnce({ state: 'gone', waitsMs: null });
    await render(<Home />);
    await act(async () => {});
    expect(screen.queryByTestId('rejoin')).toBeNull();
    online.hasSavedSession.mockReturnValue(false);
  });

  it("Gurik's first page, where a closed app opens again, offers the way back to either game by its name", async () => {
    const { online, pishpirikOnline, router } = mocks();
    online.hasSavedSession.mockReturnValue(true);
    pishpirikOnline.hasSavedSession.mockReturnValue(true);
    let answer: (seat: object) => void = () => undefined;
    online.peekSaved.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    pishpirikOnline.peekSaved.mockResolvedValueOnce({ state: 'held', waitsMs: null });
    await render(<Gurik />);
    // never on a guess: only once the server has said that the seat is there
    expect(screen.queryByTestId('rejoin-gur')).toBeNull();
    await act(async () => answer({ state: 'held', waitsMs: 27_000 }));
    expect(screen.getByTestId('rejoin-gur')).toHaveTextContent('Go back to Gur · 27s');
    expect(screen.getByTestId('rejoin-pishpirik')).toHaveTextContent('Go back to Pishpirik');
    await fireEvent.press(screen.getByRole('button', { name: 'Go back to Gur, 27 seconds left' }));
    expect(router.push).toHaveBeenCalledWith('/lobby');
    await fireEvent.press(screen.getByRole('button', { name: 'Go back to Pishpirik' }));
    expect(router.push).toHaveBeenLastCalledWith('/pishpirik/lobby');
    online.hasSavedSession.mockReturnValue(false);
    pishpirikOnline.hasSavedSession.mockReturnValue(false);
  });

  it('fills the code in from an invitation link, and offers the way back into an earlier game', async () => {
    const { online, params, router } = mocks();
    params.mockReturnValueOnce({ code: 'abcde' });
    online.hasSavedSession.mockReturnValue(true);
    await render(<Friends />);
    expect(screen.getByLabelText('Lobby code')).toHaveProp('value', 'ABCDE');
    await fireEvent.press(screen.getByRole('button', { name: 'Go back to your game' }));
    expect(router.replace).toHaveBeenCalledWith('/lobby');
    online.hasSavedSession.mockReturnValue(false);
  });
});

describe('the waiting room', () => {
  const ok = jest.fn(async (): Promise<Ack> => ({ ok: true }));
  const invite = jest.fn(async (): Promise<Ack<{ seconds: number }>> => ({ ok: true, seconds: 10 }));

  it('shows the code, who is here and the free seats; the host sets the options and starts', async () => {
    const onSettings = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    const onStart = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    await render(
      <LobbyRoom lobby={lobby()} onSettings={onSettings} onStart={onStart} onLeave={jest.fn()} onInvite={invite} />,
    );
    expect(screen.getByTestId('lobby-code')).toHaveTextContent('WRCCS');
    expect(screen.getAllByTestId('member')).toHaveLength(3);
    expect(screen.getByText('Ana (you)')).toBeOnTheScreen();
    expect(screen.getByText('Waiting for a player…')).toBeOnTheScreen();

    await fireEvent(screen.getByLabelText('Allow 12-13-1'), 'valueChange', false);
    expect(onSettings).toHaveBeenLastCalledWith({ aceHigh: false });
    await fireEvent(screen.getByLabelText('Fill empty seats with bots'), 'valueChange', true);
    expect(onSettings).toHaveBeenLastCalledWith({ fillWithBots: true });
    await fireEvent.press(screen.getByRole('radio', { name: '5 rounds' }));
    expect(onSettings).toHaveBeenLastCalledWith({ rounds: 5 });
    expect(screen.getByRole('radio', { name: '1 round' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'Start the game' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('the others see the code and the players, invite their friends, and wait for the lobby leader: no options', async () => {
    await render(
      <LobbyRoom lobby={lobby({ you: 1 })} onSettings={ok} onStart={ok} onLeave={jest.fn()} onInvite={invite} />,
    );
    expect(screen.getByTestId('lobby-code')).toHaveTextContent('WRCCS');
    expect(screen.getAllByTestId('member')).toHaveLength(3);
    expect(within(screen.getAllByTestId('member')[0]!).getByText('Leader')).toBeOnTheScreen();
    expect(screen.getByTestId('waiting-for-host')).toHaveTextContent(
      'Waiting for the lobby leader (Ana) to start the game…',
    );
    expect(screen.queryByRole('button', { name: 'Start the game' })).toBeNull();
    expect(screen.queryByLabelText('Allow 12-13-1')).toBeNull();
    expect(screen.queryByLabelText('Fill empty seats with bots')).toBeNull();
    expect(screen.queryByRole('radio', { name: '3 rounds' })).toBeNull();
    // anyone may invite, not only the leader (a guest is told to sign in first)
    expect(screen.getByTestId('invite-friends')).toHaveTextContent(/Sign in on the first screen/);
  });

  it('alone, the host is told what is missing; with bots the empty seats say so', async () => {
    const alone = lobby({
      members: [
        { name: 'Ana', bot: false, connected: true, host: true, avatarUrl: null, publicId: null, chatId: 'chat-ana' },
      ],
    });
    const onStart = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    const view = await render(
      <LobbyRoom lobby={alone} onSettings={ok} onStart={onStart} onLeave={jest.fn()} onInvite={invite} />,
    );
    expect(screen.getByText(/You need at least 2 players/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Start the game' }));
    expect(onStart).not.toHaveBeenCalled();

    const withBots = { ...alone, settings: { ...alone.settings, fillWithBots: true } };
    await view.rerender(
      <LobbyRoom lobby={withBots} onSettings={ok} onStart={onStart} onLeave={jest.fn()} onInvite={invite} />,
    );
    expect(screen.getAllByText('A bot will sit here')).toHaveLength(3);
    await fireEvent.press(screen.getByRole('button', { name: 'Start the game' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("shows who is away, the server's reason for a refusal, and lets you leave", async () => {
    const away = lobby();
    away.members[2] = { ...away.members[2]!, connected: false };
    const onLeave = jest.fn();
    const refuse = jest.fn(async (): Promise<Ack> => ({ ok: false, error: 'This game has already started' }));
    await render(<LobbyRoom lobby={away} onSettings={ok} onStart={refuse} onLeave={onLeave} onInvite={invite} />);
    expect(within(screen.getAllByTestId('member')[2]!).getByText('Away')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Start the game' }));
    expect(screen.getByTestId('lobby-error')).toHaveTextContent('This game has already started');
    await fireEvent.press(screen.getByRole('button', { name: 'Leave the lobby' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});

describe('the online table', () => {
  function connection(answer: Ack = { ok: true }) {
    const act = jest.fn(async () => answer);
    const next = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    const get = jest.fn(() => ({ status: 'online' }));
    return { act, next, get, fake: { act, next, get } as unknown as Connection };
  }
  const table = (g: Game, seat = 0, over: Partial<LobbyState> = {}) =>
    lobby({ you: seat, game: playerView(g, seat), ...over }) as LobbyState & { game: PlayerView };

  it('seats the others by name and tells the server how your rack lies', async () => {
    const c = connection();
    await render(
      <OnlineTable lobby={table(game(1))} connection={c.fake} clockOffset={0} status="online" onLeave={jest.fn()} />,
    );
    const seats = screen.getAllByTestId('seat');
    expect(seats).toHaveLength(2);
    expect(seats.map((s) => s.props.accessibilityLabel as string).join(' ')).toMatch(/Cem.*Ben|Ben.*Cem/);
    expect(screen.getByTestId('status')).toHaveTextContent('Ben is playing…');
    // the rack is dealt in two rows; the server still has one long group, so it is told
    expect(c.act).toHaveBeenCalledWith({ type: 'arrange', groups: [ts(NORMAL).slice(0, 7), ts(NORMAL).slice(7)] });
    expect(c.act).toHaveBeenCalledTimes(1);
  });

  it("a tap on any player opens their card: a guest's and a bot's say they have no stats", async () => {
    const c = connection();
    const members = lobby().members.map((m, i) => (i === 2 ? { ...m, bot: true } : m));
    await render(
      <OnlineTable
        lobby={table(game(1), 0, { members })}
        connection={c.fake}
        clockOffset={0}
        status="online"
        onLeave={jest.fn()}
      />,
    );
    const seatOf = (name: string) =>
      screen.getAllByTestId('seat').find((s) => (s.props.accessibilityLabel as string).startsWith(name))!;
    await fireEvent.press(seatOf('Ben'));
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Ben.*A guest: no stats\./);
    await fireEvent.press(within(screen.getByTestId('player-card')).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('player-card')).toBeNull();
    await fireEvent.press(seatOf('Cem'));
    expect(screen.getByTestId('player-card')).toHaveTextContent(/Cem.*A bot: no stats\./);
  });

  it("sends your moves as intentions and shows the server's reason when one is refused", async () => {
    let g = discard(game(1), 1, t('R9b'));
    g = timeoutMove(g);
    const c = connection({ ok: false, error: 'It is not your turn' });
    await render(
      <OnlineTable lobby={table(g)} connection={c.fake} clockOffset={0} status="online" onLeave={jest.fn()} />,
    );
    expect(screen.getByTestId('status')).toHaveTextContent(/^Your turn/);
    await fireEvent.press(screen.getByTestId('draw-middle'));
    expect(c.act).toHaveBeenCalledWith({ type: 'draw', source: 'middle' });
    expect(await screen.findByTestId('message')).toHaveTextContent('It is not your turn');
    await fireEvent.press(screen.getByTestId('indicator'));
    expect(c.act).toHaveBeenLastCalledWith({ type: 'draw', source: 'indicator' });
  });

  it('discards the picked tile, and follows the game as the server sends it', async () => {
    const start = game(0);
    const c = connection();
    const view = await render(
      <OnlineTable lobby={table(start)} connection={c.fake} clockOffset={0} status="online" onLeave={jest.fn()} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'red 9' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(c.act).toHaveBeenLastCalledWith({ type: 'discard', tile: t('R9b') });
    // the server agrees and sends the new state
    await view.rerender(
      <OnlineTable
        lobby={table(discard(start, 0, t('R9b')))}
        connection={c.fake}
        clockOffset={0}
        status="online"
        onLeave={jest.fn()}
      />,
    );
    expect(screen.getAllByTestId('rack-tile')).toHaveLength(14);
    expect(screen.getByTestId('log')).toHaveTextContent('You discarded red 9');
    expect(within(screen.getByLabelText('Tiles left for Ben')).getByTestId('last-discard')).toBeOnTheScreen();
  });

  it('pops what a player just said up over their seat for a few seconds; the chat button opens the chat', async () => {
    jest.useFakeTimers();
    const say = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    const fake = {
      act: jest.fn(async () => ({ ok: true })),
      next: jest.fn(),
      say,
      report: jest.fn(),
    } as unknown as Connection;
    const line = (id: number, seat: number, text: string, fresh: boolean) => ({
      id,
      from: `chat-${seat}`,
      seat,
      name: NAMES[seat]!,
      text,
      at: id,
      fresh,
    });
    // Cem said something before you came back (history: no bubble); Ben just sent a fire
    const chat = [line(1, 2, 'hello all', false), line(2, 1, '🔥', true)];
    await render(
      <OnlineTable
        lobby={table(game(1))}
        connection={fake}
        clockOffset={0}
        status="online"
        onLeave={jest.fn()}
        chat={chat}
      />,
    );
    const ben = screen.getAllByTestId('seat').find((s) => /^Ben/.test(s.props.accessibilityLabel as string))!;
    expect(within(ben).getByTestId('speech')).toHaveTextContent('🔥');
    expect(screen.getAllByTestId('speech')).toHaveLength(1);
    await act(() => jest.advanceTimersByTime(4_100));
    expect(screen.queryByTestId('speech')).toBeNull();
    jest.useRealTimers();

    await fireEvent.press(screen.getByRole('button', { name: 'Chat, 2 unread' }));
    expect(screen.getByText('hello all')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Send 👏' }));
    expect(say).toHaveBeenCalledWith('👏');
  });

  it('says when the connection is lost', async () => {
    const c = connection();
    await render(
      <OnlineTable lobby={table(game(1))} connection={c.fake} clockOffset={0} status="offline" onLeave={jest.fn()} />,
    );
    expect(screen.getByTestId('connection-lost')).toHaveTextContent(/Connection lost/);
  });

  it('a move that could not be sent says nothing beside that, and the server is told again how the rack lies', async () => {
    const g = game(0);
    const c = connection({ ok: false, error: 'Connection lost. Getting you back to the table…' });
    c.get.mockReturnValue({ status: 'offline' });
    const drawn = (status: 'online' | 'offline') => (
      <OnlineTable lobby={table(g)} connection={c.fake} clockOffset={0} status={status} onLeave={jest.fn()} />
    );
    const view = await render(drawn('offline'));
    const arranged = () =>
      (c.act.mock.calls as unknown[][]).filter(([a]) => (a as { type: string }).type === 'arrange');
    expect(arranged()).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'red 9' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(c.act).toHaveBeenLastCalledWith({ type: 'discard', tile: t('R9b') });
    expect(screen.queryByTestId('message')).toBeNull();
    expect(screen.getAllByTestId('rack-tile')).toHaveLength(15);
    // back in the seat: the server sends the table again, still with the rack as it was dealt
    c.act.mockResolvedValue({ ok: true });
    c.get.mockReturnValue({ status: 'online' });
    await view.rerender(drawn('online'));
    expect(arranged()).toHaveLength(2);
    expect(screen.queryByTestId('connection-lost')).toBeNull();
  });

  it('after a round the host can start the next one at once; the others see the countdown', async () => {
    jest.useFakeTimers();
    try {
      let g = game(1, 3);
      while (g.status === 'playing') g = timeoutMove(g);
      expect(g.status).toBe('roundOver');
      const c = connection();
      const onLeave = jest.fn();
      const soon = { nextRoundAt: Date.now() + 9_000 };
      const view = await render(
        <OnlineTable lobby={table(g, 0, soon)} connection={c.fake} clockOffset={0} status="online" onLeave={onLeave} />,
      );
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(screen.getByTestId('round-count')).toHaveTextContent('Round 1 of 3');
      expect(screen.getByTestId('results-note')).toHaveTextContent('The next round starts in 9 seconds');
      expect(screen.getByTestId('total-0')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Next round now' }));
      expect(c.next).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
      expect(onLeave).toHaveBeenCalledTimes(1);

      await view.rerender(
        <OnlineTable lobby={table(g, 1, soon)} connection={c.fake} clockOffset={0} status="online" onLeave={onLeave} />,
      );
      expect(screen.queryByRole('button', { name: 'Next round now' })).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('a rematch after a match with friends', () => {
  /** A finished one-round match, seen from `seat`, with the rematch asks the server sent. */
  function finished(seat: number, rematch: string[] | undefined, over: Partial<LobbyState> = {}) {
    let g = game(1);
    while (g.status === 'playing') g = timeoutMove(g);
    expect(g.status).toBe('matchOver');
    return lobby({ you: seat, game: playerView(g, seat), rematch, ...over }) as LobbyState & { game: PlayerView };
  }
  const connection = () => {
    const rematch = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    const next = jest.fn(async (): Promise<Ack> => ({ ok: true }));
    return { rematch, next, fake: { act: jest.fn(), next, rematch } as unknown as Connection };
  };

  it('everyone may ask for one; the leader can also go back to the lobby to change the options', async () => {
    const c = connection();
    const view = await render(
      <OnlineTable lobby={finished(0, [])} connection={c.fake} clockOffset={0} status="online" onLeave={jest.fn()} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Rematch' }));
    expect(c.rematch).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the lobby' }));
    expect(c.next).toHaveBeenCalledTimes(1);

    // Ben, not the leader: the same Rematch, counting who asked; nobody waits for the leader
    await view.rerender(
      <OnlineTable
        lobby={finished(1, ['chat-0'])}
        connection={c.fake}
        clockOffset={0}
        status="online"
        onLeave={jest.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Rematch · 1/3' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Back to the lobby' })).toBeNull();
    expect(screen.queryByText(/Waiting for Ana/)).toBeNull();
  });

  it('once you asked it waits for the others, and asking again does nothing', async () => {
    const c = connection();
    await render(
      <OnlineTable
        lobby={finished(1, ['chat-0', 'chat-1'])}
        connection={c.fake}
        clockOffset={0}
        status="online"
        onLeave={jest.fn()}
      />,
    );
    const waiting = screen.getByRole('button', { name: 'Waiting for the others · 2/3' });
    await fireEvent.press(waiting);
    expect(c.rematch).not.toHaveBeenCalled();
  });

  it('with nobody left to play with (and no bots), or an older server, the leader goes back to the lobby', async () => {
    const c = connection();
    const alone = finished(0, [], {
      members: lobby().members.map((m, i) => (i === 0 ? m : { ...m, connected: false })),
    });
    const view = await render(
      <OnlineTable lobby={alone} connection={c.fake} clockOffset={0} status="online" onLeave={jest.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /Rematch/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to the lobby' })).toBeOnTheScreen();

    await view.rerender(
      <OnlineTable
        lobby={finished(1, undefined)}
        connection={c.fake}
        clockOffset={0}
        status="online"
        onLeave={jest.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /Rematch/ })).toBeNull();
    expect(screen.getByTestId('results-note')).toHaveTextContent('Waiting for Ana to go back to the lobby');
  });
});

describe('after the round at a public table', () => {
  it('a match of three rounds online goes on by itself: the next round comes, nobody steers it', async () => {
    jest.useFakeTimers();
    try {
      let g = game(1, 3);
      while (g.status === 'playing') g = timeoutMove(g);
      expect(g.status).toBe('roundOver');
      const room = lobby({ game: playerView(g, 0), nextRoundAt: Date.now() + 9_000 }) as LobbyState & {
        game: PlayerView;
      };
      await render(
        <OnlineTable
          lobby={{ ...room, kind: 'public', members: room.members.map((m) => ({ ...m, host: false })) }}
          connection={{ act: jest.fn(), next: jest.fn() } as unknown as Connection}
          clockOffset={0}
          status="online"
          onLeave={jest.fn()}
          onPlayAgain={jest.fn()}
        />,
      );
      await act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(screen.getByTestId('results-note')).toHaveTextContent('The next round starts in 9 seconds');
      expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Next round now' })).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('offers to play again at a new table, or to leave; nobody waits for a leader', async () => {
    let g = game(1);
    while (g.status === 'playing') g = timeoutMove(g);
    const onPlayAgain = jest.fn();
    const onLeave = jest.fn();
    const room = lobby({ game: playerView(g, 0) }) as LobbyState & { game: PlayerView };
    await render(
      <OnlineTable
        lobby={{ ...room, kind: 'public', members: room.members.map((m) => ({ ...m, host: false })) }}
        connection={{ act: jest.fn(), next: jest.fn() } as unknown as Connection}
        clockOffset={0}
        status="online"
        onLeave={onLeave}
        onPlayAgain={onPlayAgain}
      />,
    );
    expect(screen.queryByText(/Waiting for/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Play again' }));
    expect(onPlayAgain).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(onLeave).toHaveBeenCalled();
  });
});

describe('results of a match of several rounds', () => {
  it('shows round points and totals, and says who won the match', async () => {
    let g = game(1, 3);
    for (let round = 0; round < 3; round++) {
      while (g.status === 'playing') g = timeoutMove(g);
      if (g.status === 'roundOver') g = nextRound(g, () => 0.5);
    }
    expect(g.status).toBe('matchOver');
    const view = playerView(g, 0);
    await render(<ResultsOverlay view={view} names={NAMES} primary={null} note="Waiting for Ana" onMenu={jest.fn()} />);
    expect(screen.getByTestId('round-count')).toHaveTextContent(/wins the match|You win the match|shared/);
    for (const seat of [0, 1, 2]) {
      expect(screen.getByTestId(`total-${seat}`)).toHaveTextContent(String(view.players[seat]!.total));
    }
    expect(screen.getByTestId('results-note')).toHaveTextContent('Waiting for Ana');
    expect(screen.getByText('Ana (you)', { exact: false })).toBeOnTheScreen();
  });

  it('on a phone on its side, puts points and hand side by side, with the buttons outside the part that scrolls', async () => {
    const rn = jest.requireActual<typeof ReactNative>('react-native');
    const size = jest
      .spyOn(rn, 'useWindowDimensions')
      .mockReturnValue({ width: 844, height: 390, scale: 3, fontScale: 1 });
    try {
      let g = game(1, 3);
      while (g.status === 'playing') g = timeoutMove(g);
      const next = jest.fn();
      await render(
        <ResultsOverlay
          view={playerView(g, 0)}
          names={NAMES}
          primary={{ label: 'Next round', onPress: next }}
          note="The next round starts in 9 seconds"
          onMenu={jest.fn()}
        />,
      );
      const body = screen.getByTestId('results-body');
      expect(body.props.contentContainerStyle).toEqual(
        expect.arrayContaining([expect.objectContaining({ flexDirection: 'row' })]),
      );
      // however much there is to read, the buttons are never scrolled away
      expect(within(body).queryByRole('button')).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Next round' }));
      expect(next).toHaveBeenCalled();
    } finally {
      size.mockRestore();
    }
  });
});
