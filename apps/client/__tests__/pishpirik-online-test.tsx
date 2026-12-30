import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { DEFAULT_SETTINGS, createGameWithDeck, play, playerView } from '@gur/pishpirik';
import type { Game } from '@gur/pishpirik';
import type { PishpirikLobbyState } from '@gur/server/pishpirik';
import type * as AccountModule from '@/account';
import type { AccountSnapshot } from '@/account/account';
import type { PishpirikSnapshot } from '@/online/connection';
import { OnlineEntry, OnlineLobby } from '@/pishpirik/online/OnlinePishpirik';
import { pishpirikRefusal } from '@/pishpirik/strings';
import { setLanguage } from '@/i18n';
import { c, deck } from '../test-utils/pishpirik';

// The test reads the game server's and the engine's source (Jest runs in Node; the app's types don't know it).
declare const __dirname: string;
declare function require(module: 'node:fs'): {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
};
const { readFileSync, readdirSync } = require('node:fs');
const join = (...parts: string[]) => parts.join('/');

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() }, Redirect: () => null }));

/** A stand-in for the line to the server: the test sets what the server said and answers requests. */
const GUEST: AccountSnapshot = { available: true, status: 'signedOut', profile: null, unreachable: false };
jest.mock('@/account', () => ({
  ...jest.requireActual<typeof AccountModule>('@/account'),
  useAccount: jest.fn(() => ({ available: true, status: 'signedOut', profile: null })),
}));
const whoIs = (account: AccountSnapshot) =>
  (jest.requireMock('@/account') as { useAccount: jest.Mock }).useAccount.mockReturnValue(account);
afterEach(() => void whoIs(GUEST));

jest.mock('@/online/connection', () => {
  let snapshot: PishpirikSnapshot = { status: 'idle', lobby: null, clockOffset: 0, notice: null, chat: [] };
  const listeners = new Set<() => void>();
  return {
    pishpirikOnline: {
      subscribe: (l: () => void) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      get: () => snapshot,
      set: (change: Partial<PishpirikSnapshot>) => {
        snapshot = { ...snapshot, ...change };
        for (const l of [...listeners]) l();
      },
      savedName: jest.fn(() => 'Ana'),
      hasSavedSession: jest.fn(() => false),
      peekSaved: jest.fn(async () => ({ state: 'unknown', waitsMs: null })),
      resume: jest.fn(async () => false),
      create: jest.fn(async () => ({ ok: true, code: 'PQRST' })),
      find: jest.fn(async () => ({ ok: true, code: 'PUBLC' })),
      join: jest.fn(async () => ({ ok: false, error: 'No lobby has that code. Check it and try again' })),
      settings: jest.fn(async () => ({ ok: true })),
      team: jest.fn(async () => ({ ok: true })),
      start: jest.fn(async () => ({ ok: true })),
      play: jest.fn(async () => ({ ok: true })),
      showHidden: jest.fn(async () => ({ ok: true })),
      next: jest.fn(async () => ({ ok: true })),
      rematch: jest.fn(async () => ({ ok: true })),
      say: jest.fn(async () => ({ ok: true })),
      report: jest.fn(async () => ({ ok: true })),
      leave: jest.fn(async () => {}),
      stepAway: jest.fn(async () => {}),
      giveUp: jest.fn(),
      stopResuming: jest.fn(),
    },
  };
});

type FakeLine = {
  set: (change: Partial<PishpirikSnapshot>) => void;
  savedName: jest.Mock;
  hasSavedSession: jest.Mock;
  peekSaved: jest.Mock;
  resume: jest.Mock;
  create: jest.Mock;
  find: jest.Mock;
  join: jest.Mock;
  settings: jest.Mock;
  team: jest.Mock;
  start: jest.Mock;
  play: jest.Mock;
  next: jest.Mock;
  rematch: jest.Mock;
  leave: jest.Mock;
  stepAway: jest.Mock;
  giveUp: jest.Mock;
  stopResuming: jest.Mock;
};
const line = () => (jest.requireMock('@/online/connection') as { pishpirikOnline: FakeLine }).pishpirikOnline;

/** 1v1, Ben deals, so Ana (seat 0) plays first: pile 7H on 3 hidden cards; Ana holds 7S 9S QD 5H. */
const fixed = (): Game =>
  createGameWithDeck(DEFAULT_SETTINGS, ['Ana', 'Ben'], 1, deck('2C 3C 4C 7H 7S 9S QD 5H 9D KD 5C 6C'));

function lobby(over: Partial<PishpirikLobbyState> = {}): PishpirikLobbyState {
  return {
    code: 'PQRST',
    kind: 'friends',
    length: 'full',
    you: 0,
    members: ['Ana', 'Ben'].map((name, i) => ({
      name,
      bot: false,
      connected: true,
      host: i === 0,
      avatarUrl: null,
      publicId: null,
      chatId: `chat-${name}`,
    })),
    settings: { ...DEFAULT_SETTINGS, fillWithBots: false },
    teams: [0, 1],
    game: null,
    turnEndsAt: null,
    nextRoundAt: null,
    startsAt: null,
    now: Date.now(),
    ...over,
  };
}

afterEach(() => jest.useRealTimers());
beforeEach(() => {
  // Fake time: the table's animations then only move when the test says so.
  jest.useFakeTimers();
  jest.clearAllMocks();
  localStorage.clear();
  setLanguage('en');
  line().set({ status: 'online', lobby: null, notice: null, chat: [] });
});

describe('Pishpirik with friends: before the table', () => {
  it('makes a table under your name, then opens it', async () => {
    const onLobby = jest.fn();
    await render(<OnlineEntry mode="friends" onBack={() => {}} onLobby={onLobby} />);
    expect(screen.queryByTestId('find-players')).toBeNull();
    expect(screen.getByLabelText('Your name')).toHaveDisplayValue('Ana');
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Drita');
    await fireEvent.press(screen.getByTestId('create-table'));
    expect(line().create).toHaveBeenCalledWith('Drita');
    expect(onLobby).toHaveBeenCalled();
  });

  it('as in Gur, a signed-in player goes by the name on their profile: there is none to type', async () => {
    const profile = { id: 'id-1', publicId: '12345678', username: 'AnaK', avatarUrl: null };
    whoIs({ available: true, status: 'signedIn', profile, unreachable: false });
    await render(<OnlineEntry mode="online" onBack={() => {}} onLobby={() => {}} />);
    expect(screen.queryByLabelText('Your name')).toBeNull();
    expect(screen.getByTestId('pp-playing-as')).toHaveTextContent('AnaK');
    await fireEvent.press(screen.getByTestId('find-players'));
    expect(line().find).toHaveBeenLastCalledWith('AnaK', 'short');
  });

  it('left before the table is there, it is not wanted any more', async () => {
    line().create.mockReturnValueOnce(new Promise(() => {}));
    const onLobby = jest.fn();
    const view = await render(<OnlineEntry mode="friends" onBack={() => {}} onLobby={onLobby} />);
    await fireEvent.press(screen.getByTestId('create-table'));
    line().giveUp.mockClear();
    await view.unmount();
    expect(line().giveUp).toHaveBeenCalledTimes(1);
    expect(onLobby).not.toHaveBeenCalled();
  });

  it('online: finds players to play with, under your name (and only that)', async () => {
    await render(<OnlineEntry mode="online" onBack={() => {}} onLobby={() => {}} />);
    expect(screen.queryByTestId('create-table')).toBeNull();
    expect(screen.queryByTestId('join-table')).toBeNull();
    await fireEvent.press(screen.getByTestId('find-players'));
    expect(line().find).toHaveBeenCalledWith('Ana', 'short');
  });

  it('online: a short game or a game to 121, remembered on this device', async () => {
    const view = await render(<OnlineEntry mode="online" onBack={() => {}} onLobby={() => {}} />);
    const short = screen.getByRole('radio', { name: 'Short game' });
    const full = screen.getByRole('radio', { name: 'Game to 121' });
    expect(short).toBeChecked();
    await fireEvent.press(full);
    expect(full).toBeChecked();
    await fireEvent.press(screen.getByTestId('find-players'));
    expect(line().find).toHaveBeenLastCalledWith('Ana', 'full');
    // the next time, the same choice
    await view.unmount();
    await render(<OnlineEntry mode="online" onBack={() => {}} onLobby={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Game to 121' })).toBeChecked();
  });

  it('joins by code, and shows a refusal in the player’s language', async () => {
    setLanguage('sq');
    await render(<OnlineEntry mode="friends" onBack={() => {}} onLobby={() => {}} />);
    await fireEvent.changeText(screen.getByLabelText('Kodi'), 'zzzzz');
    await fireEvent.press(screen.getByTestId('join-table'));
    expect(line().join).toHaveBeenCalledWith('zzzzz', 'Ana');
    expect(screen.getByRole('alert')).toHaveTextContent('Asnjë dhomë nuk e ka këtë kod. Kontrolloje dhe provo përsëri');
  });

  it('offers the way back to a seat you still hold, as in Gur, and nothing once it has gone', async () => {
    line().hasSavedSession.mockReturnValue(true);
    line().peekSaved.mockResolvedValueOnce({ state: 'held', waitsMs: null });
    const onLobby = jest.fn();
    await render(<OnlineEntry mode="friends" onBack={() => {}} onLobby={onLobby} />);
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Go back to your game' }));
    expect(onLobby).toHaveBeenCalled();

    line().peekSaved.mockResolvedValueOnce({ state: 'gone', waitsMs: null });
    await render(<OnlineEntry mode="friends" onBack={() => {}} onLobby={onLobby} />);
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Go back to your game' })).toBeNull();
  });

  it('the table, opened again (a reload), goes back into your seat; with none, it goes home', async () => {
    line().resume.mockResolvedValueOnce(true);
    const onHome = jest.fn();
    await render(<OnlineLobby onHome={onHome} />);
    expect(screen.getByText('Getting you back to your table…')).toBeOnTheScreen();
    expect(line().resume).toHaveBeenCalled();
    expect(onHome).not.toHaveBeenCalled();
    line().resume.mockResolvedValueOnce(false);
    await render(<OnlineLobby onHome={onHome} />);
    expect(onHome).toHaveBeenCalled();
  });
});

describe('Pishpirik: going back to a table with the server asleep', () => {
  it('says so, and there is a way back meanwhile, as in Gur', async () => {
    line().resume.mockReturnValueOnce(new Promise(() => {}));
    const onHome = jest.fn();
    await render(<OnlineLobby onHome={onHome} />);
    expect(screen.queryByText(/waking/i)).toBeNull();
    await act(() => jest.advanceTimersByTime(4_100));
    expect(screen.getByText(/waking/i)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(line().stopResuming).toHaveBeenCalled();
    expect(onHome).toHaveBeenCalled();
  });
});

describe('Pishpirik with friends: the waiting room', () => {
  it('the host sees the code, the players, the options and Start', async () => {
    line().set({ lobby: lobby() });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.getByTestId('pp-lobby-code')).toHaveTextContent('PQRST');
    expect(screen.getAllByTestId('pp-member')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('radio', { name: '151 points' }));
    expect(line().settings).toHaveBeenCalledWith({ target: 151 });
    await fireEvent.press(screen.getByTestId('pp-start'));
    expect(line().start).toHaveBeenCalled();
  });

  it('with too few players for the mode, says how many are missing until bots fill the seats', async () => {
    line().set({ lobby: lobby({ settings: { ...DEFAULT_SETTINGS, mode: 'four', fillWithBots: false } }) });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.getByTestId('pp-lobby-status')).toHaveTextContent('Waiting for 2 more players');
    expect(screen.getAllByText('Empty seat')).toHaveLength(2);
    await act(() =>
      line().set({ lobby: lobby({ settings: { ...DEFAULT_SETTINGS, mode: 'four', fillWithBots: true } }) }),
    );
    expect(screen.queryByTestId('pp-lobby-status')).toBeNull();
    expect(screen.getAllByText('Bot')).toHaveLength(2);
  });

  it('a friend waits for the host, cannot change the options, and can leave', async () => {
    line().set({ lobby: lobby({ you: 1 }) });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.getByTestId('pp-lobby-status')).toHaveTextContent('Waiting for Ana to start');
    expect(screen.queryByTestId('pp-start')).toBeNull();
    expect(screen.getByRole('radio', { name: '151 points' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(line().leave).toHaveBeenCalled();
  });
});

describe('Pishpirik: the Leave button', () => {
  it('rule 15.3: in the middle of a game keeps the seat for a while, says so, and does not take it back on the way out', async () => {
    const onHome = jest.fn();
    line().set({ lobby: lobby({ game: playerView(fixed(), 0) }) });
    await render(<OnlineLobby onHome={onHome} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Leave the game' }));
    expect(screen.getByText('Leave this game?')).toBeOnTheScreen();
    expect(screen.getByText(/You have 30 seconds to come back to your seat/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(line().stepAway).toHaveBeenCalledTimes(1);
    expect(line().leave).not.toHaveBeenCalled();
    expect(onHome).toHaveBeenCalled();
    line().resume.mockClear();
    await act(async () => line().set({ lobby: null }));
    expect(line().resume).not.toHaveBeenCalled();
  });

  it('says nothing of coming back once a short public game is over: leaving is leaving then', async () => {
    const over = { ...playerView(fixed(), 0), status: 'roundOver' as const };
    line().set({ lobby: lobby({ kind: 'public', length: 'short', game: over }) });
    await render(<OnlineLobby onHome={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Leave the game' }));
    expect(screen.getByText('Leave this game?')).toBeOnTheScreen();
    expect(screen.queryByText(/come back to your seat/)).toBeNull();
  });

  it('is leaving once the other player has gone and you won', async () => {
    const opponentLeft = { name: 'Ben', chatId: 'chat-Ben', ended: true };
    line().set({ lobby: lobby({ game: playerView(fixed(), 0), opponentLeft }) });
    await render(<OnlineLobby onHome={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(line().leave).toHaveBeenCalledTimes(1);
    expect(line().stepAway).not.toHaveBeenCalled();
  });
});

describe('Pishpirik: gone from the table by going back, not with its Leave button', () => {
  it('gives the seat up before a game and after one, as in Gur, and keeps it in the middle of one', async () => {
    const givenUp = async (at: PishpirikLobbyState) => {
      line().leave.mockClear();
      line().set({ status: 'online', lobby: at });
      const { unmount } = await render(<OnlineLobby onHome={() => {}} />);
      expect(line().leave).not.toHaveBeenCalled();
      await unmount();
      return line().leave.mock.calls.length;
    };
    expect(await givenUp(lobby())).toBe(1);
    expect(await givenUp(lobby({ kind: 'public' }))).toBe(1);
    const playing = playerView(fixed(), 0);
    expect(await givenUp(lobby({ game: playing }))).toBe(0);
    expect(await givenUp(lobby({ game: { ...playing, status: 'roundOver' } }))).toBe(0);
    expect(await givenUp(lobby({ game: { ...playing, status: 'over', winners: [0] } }))).toBe(1);
    // a short public game is over after its one round
    expect(await givenUp(lobby({ kind: 'public', length: 'short', game: { ...playing, status: 'roundOver' } }))).toBe(
      1,
    );
  });
});

describe('Pishpirik with friends: teams in 2v2', () => {
  const teams = (over: Partial<PishpirikLobbyState> = {}) =>
    lobby({ settings: { ...DEFAULT_SETTINGS, mode: 'teams', fillWithBots: true }, ...over });

  it('shows the two teams, with bots in the empty seats; the host can move anyone to the other team', async () => {
    line().set({ lobby: teams() });
    await render(<OnlineLobby onHome={() => {}} />);
    const first = within(screen.getByTestId('pp-team-1'));
    const second = within(screen.getByTestId('pp-team-2'));
    expect(first.getByText('Ana (You)')).toBeOnTheScreen();
    expect(second.getByText('Ben')).toBeOnTheScreen();
    expect(first.getAllByText('Bot')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Move Ben to Team 1' }));
    expect(line().team).toHaveBeenCalledWith('chat-Ben', 0);
    expect(screen.getByRole('button', { name: 'Move Ana to Team 2' })).toBeOnTheScreen();
  });

  it('a friend can move only themselves; a full team takes nobody', async () => {
    line().set({ lobby: teams({ you: 1 }) });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Move Ana to Team 2' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Move Ben to Team 1' }));
    expect(line().team).toHaveBeenCalledWith('chat-Ben', 0);
    await act(() => line().set({ lobby: teams({ you: 1, teams: [0, 0] }) }));
    expect(within(screen.getByTestId('pp-team-1')).getByText('Ben (You)')).toBeOnTheScreen();
    // only Ben's own button: back to the empty Team 2
    expect(screen.getAllByTestId('pp-switch-team')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Move Ben to Team 2' })).toBeOnTheScreen();
  });

  it('a team change the server refuses says why', async () => {
    line().team.mockResolvedValueOnce({ ok: false, error: 'That team is full' });
    setLanguage('sq');
    line().set({ lobby: teams() });
    await render(<OnlineLobby onHome={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Kaloje Ben te Ekipi 1' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Ai ekip është plot');
  });

  it('without teams there is nothing to switch', async () => {
    line().set({ lobby: lobby() });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.queryByTestId('pp-switch-team')).toBeNull();
  });
});

describe('Pishpirik with friends: the game', () => {
  it('draws the table from the server, plays a card on the second tap, and shows the clock', async () => {
    const game = fixed();
    const now = Date.now();
    line().set({ lobby: lobby({ game: playerView(game, 0), turnEndsAt: now + 15_000 }) });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(within(screen.getByTestId('hand')).getAllByRole('button')).toHaveLength(4);
    expect(screen.getByTestId('clock')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    expect(line().play).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    expect(line().play).toHaveBeenCalledWith(c('9S'));
    // the server's new state arrives: Ana's card is on the pile, and it is Ben's turn
    await act(() => line().set({ lobby: lobby({ game: playerView(play(game, 0, c('9S')), 0) }) }));
    expect(screen.getByTestId('status')).toHaveTextContent(/You played 9♠.*Ben is thinking/);
  });

  it('a card refused by the server says why', async () => {
    line().play.mockResolvedValueOnce({ ok: false, error: 'It is not your turn' });
    line().set({ lobby: lobby({ game: playerView(fixed(), 0) }) });
    await render(<OnlineLobby onHome={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    expect(screen.getByTestId('status')).toHaveTextContent(/It is not your turn/);
  });

  it('shows a lost connection over the table', async () => {
    line().set({ status: 'offline', lobby: lobby({ game: playerView(fixed(), 0) }) });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.getByTestId('table-notice')).toHaveTextContent(/Connection lost/);
  });

  it('after a round a friend sees the countdown to the next one; only the host can start it sooner', async () => {
    const game = fixed();
    const last: Game = {
      ...game,
      round: {
        ...game.round,
        current: 0,
        cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
        lastCapture: 1,
      },
    };
    const over = play(play(last, 0, c('7S')), 1, c('5D'));
    expect(over.status).toBe('roundOver');
    line().set({ lobby: lobby({ you: 1, game: playerView(over, 1), nextRoundAt: Date.now() + 9_000 }) });
    await render(<OnlineLobby onHome={() => {}} />);
    const results = within(screen.getByTestId('results'));
    expect(results.getByTestId('next-round-in')).toHaveTextContent('Next round in 9s');
    expect(results.queryByTestId('next-round')).toBeNull();
  });
});

describe('Play online: a public table', () => {
  it('while it fills shows who sat down, and waits; with two the countdown runs', async () => {
    const one = lobby({
      kind: 'public',
      members: lobby()
        .members.slice(0, 1)
        .map((m) => ({ ...m, host: false })),
    });
    line().set({ lobby: one });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.getByRole('header', { name: 'Looking for players' })).toBeOnTheScreen();
    expect(screen.getByTestId('pp-public-status')).toHaveTextContent('Waiting for another player…');
    expect(screen.getAllByTestId('pp-member')).toHaveLength(1);
    expect(screen.queryByTestId('pp-start')).toBeNull();
    await act(() => line().set({ lobby: lobby({ kind: 'public', startsAt: Date.now() + 20_000 }) }));
    await act(() => jest.advanceTimersByTime(300));
    expect(screen.getByTestId('pp-public-status')).toHaveTextContent('Starts in 20s');
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(line().leave).toHaveBeenCalled();
  });

  it('its one round is the end: the winner, and New table finds another table', async () => {
    const game = fixed();
    const last: Game = {
      ...game,
      round: {
        ...game.round,
        current: 0,
        cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
        lastCapture: 1,
      },
    };
    const over = play(play(last, 0, c('7S')), 1, c('5D'));
    line().set({ lobby: lobby({ kind: 'public', length: 'short', you: 1, game: playerView(over, 1) }) });
    await render(<OnlineLobby onHome={() => {}} />);
    const results = within(screen.getByTestId('results'));
    expect(results.getByRole('header')).toHaveTextContent(/win/);
    expect(results.queryByTestId('next-round-in')).toBeNull();
    await fireEvent.press(results.getByRole('button', { name: 'New table' }));
    expect(line().find).toHaveBeenCalledWith('Ana', 'short');
  });

  /** A short public table of Ana and Ben (you), its one round over. */
  function finished(over: Partial<PishpirikLobbyState> = {}) {
    const game = fixed();
    const last: Game = {
      ...game,
      round: {
        ...game.round,
        current: 0,
        cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
        lastCapture: 1,
      },
    };
    const end = play(play(last, 0, c('7S')), 1, c('5D'));
    return lobby({ kind: 'public', length: 'short', you: 1, game: playerView(end, 1), ...over });
  }

  it('with friends, anyone takes the table back after the game, not only the host', async () => {
    const end = finished().game!;
    line().set({ lobby: lobby({ kind: 'friends', you: 1, game: { ...end, status: 'over', winners: [0] } }) });
    await render(<OnlineLobby onHome={() => {}} />);
    const results = within(screen.getByTestId('results'));
    expect(results.queryByText('The host goes back to the table')).toBeNull();
    expect(results.queryByRole('button', { name: 'Rematch' })).toBeNull();
    await fireEvent.press(results.getByRole('button', { name: 'Back to the table' }));
    expect(line().next).toHaveBeenCalled();
  });

  it('a rematch: ask, then wait for the others; it says who has asked', async () => {
    line().set({ lobby: finished({ rematch: ['chat-Ana'] }) });
    await render(<OnlineLobby onHome={() => {}} />);
    const results = within(screen.getByTestId('results'));
    expect(results.getByTestId('rematch-status')).toHaveTextContent('A player wants a rematch · 1 of 2');
    await fireEvent.press(results.getByRole('button', { name: 'Rematch' }));
    expect(line().rematch).toHaveBeenCalled();
    await act(() => line().set({ lobby: finished({ rematch: ['chat-Ana', 'chat-Ben'] }) }));
    expect(results.getByRole('button', { name: 'Rematch' })).toBeDisabled();
  });

  it('a rematch waits for you; alone at the table there is none', async () => {
    line().set({ lobby: finished({ rematch: ['chat-Ben'] }) });
    await render(<OnlineLobby onHome={() => {}} />);
    const results = within(screen.getByTestId('results'));
    expect(results.getByTestId('rematch-status')).toHaveTextContent('Waiting for the others · 1 of 2');
    expect(results.getByRole('button', { name: 'Rematch' })).toBeDisabled();
    await act(() =>
      line().set({
        lobby: finished({
          rematch: [],
          members: lobby().members.map((m) => (m.name === 'Ana' ? { ...m, connected: false } : m)),
        }),
      }),
    );
    expect(results.getByTestId('rematch-status')).toHaveTextContent('Everyone else has left the table');
    expect(results.getByRole('button', { name: 'Rematch' })).toBeDisabled();
    expect(results.getByRole('button', { name: 'New table' })).toBeEnabled();
  });

  it('a game to 121: after a round, the next one starts by itself, and nobody can hurry it', async () => {
    const game = fixed();
    const last: Game = {
      ...game,
      round: {
        ...game.round,
        current: 0,
        cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
        lastCapture: 1,
      },
    };
    const roundOver = play(play(last, 0, c('7S')), 1, c('5D'));
    line().set({
      lobby: lobby({
        kind: 'public',
        length: 'full',
        you: 1,
        game: playerView(roundOver, 1),
        nextRoundAt: Date.now() + 12_000,
      }),
    });
    await render(<OnlineLobby onHome={() => {}} />);
    const results = within(screen.getByTestId('results'));
    expect(results.getByRole('header')).toHaveTextContent('Round 1 is over');
    expect(results.getByTestId('next-round-in')).toBeOnTheScreen();
    expect(results.queryByRole('button', { name: 'Next round' })).toBeNull();
    expect(results.queryByRole('button', { name: 'Play again' })).toBeNull();
  });

  it('the waiting room says which game it is', async () => {
    line().set({
      lobby: lobby({
        kind: 'public',
        length: 'full',
        members: [
          { name: 'Ana', bot: false, connected: true, host: false, avatarUrl: null, publicId: null, chatId: 'c-ana' },
        ],
      }),
    });
    await render(<OnlineLobby onHome={() => {}} />);
    expect(screen.getByTestId('pp-public-rules')).toHaveTextContent(
      'Game to 121 · last card counts as pishpirik · rrëzimi in 1 v 1',
    );
  });
});

describe("Pishpirik's refusals", () => {
  const ROOT = join(__dirname, '..', '..', '..');
  function refusalsIn(dir: string, kind: string): string[] {
    const found = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const text = readFileSync(join(dir, file), 'utf8');
      for (const m of text.matchAll(new RegExp(`${kind}\\(\\s*([\\s\\S]*?)\\)`, 'g'))) {
        for (const s of m[1]!.matchAll(/'([^']+)'/g)) found.add(s[1]!);
      }
    }
    return [...found];
  }
  // Checks only a program error could break: a player never sees these.
  const INTERNAL = [
    'A deck must hold each of the 52 cards exactly once',
    'A game needs 2 to 4 players',
    'Cards are dealt again only when every hand is empty',
    'Options must be on or off',
    'The deck is empty: the round is over',
    'The target score must be 101, 121 or 151',
    'Unknown game mode',
  ];

  it('every refusal a player can get from Pishpirik’s server or engine has an Albanian text', () => {
    setLanguage('sq');
    const all = [
      ...refusalsIn(join(ROOT, 'apps', 'server', 'src', 'pishpirik'), 'LobbyError'),
      ...refusalsIn(join(ROOT, 'packages', 'pishpirik', 'src'), 'RuleError'),
    ].filter((m) => m.includes(' ') && !INTERNAL.includes(m));
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((m) => pishpirikRefusal(m) === m)).toEqual([]);
    expect(pishpirikRefusal('You do not have 7♠')).toBe('Nuk e ke 7♠');
    setLanguage('en');
    expect(pishpirikRefusal('It is not your turn')).toBe('It is not your turn');
  });
});
