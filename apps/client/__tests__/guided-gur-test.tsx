import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { handOf } from '@gur/engine';
import GurLearn from '@/app/gur-learn';
import Home from '@/app/gur';
import GurRules from '@/app/gur-rules';
import { GUIDED, guidedGame, guidedLayout } from '@/game/guided';
import { layoutGroups } from '@/game/rackLayout';
import { useGuidedGur } from '@/game/useGuidedGur';
import { offerGuided } from '@/hooks/guided';
import { setLanguage, tileName } from '@/i18n';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));

const BOT_MS = 10;
const name = (id: number) => tileName(id);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  localStorage.clear();
  setLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe("Gur's guided first game", () => {
  it('deals you a rack already in groups, with the two tiles that fit nowhere', () => {
    const game = guidedGame();
    expect(handOf(game.players[0]!)).toHaveLength(15);
    expect(game.round.phase).toBe('discard');
    expect(game.round.joker).toEqual({ color: 'black', number: 10 });
    const groups = layoutGroups(guidedLayout()).map((g) => g.map(name).join(' '));
    expect(groups).toEqual([
      'yellow 3 yellow 4 yellow 5 black 10 yellow 7',
      'red 11 blue 11 yellow 11',
      'blue 1',
      'red 5 red 6 red 7',
      'blue 6 blue 7',
      'black 2',
    ]);
  });

  it('goes as the coach says: words, a discard, the bot, a draw, a move, a close', async () => {
    const { result } = await renderHook(() => useGuidedGur(BOT_MS));
    const table = () => result.current.table;
    for (const step of ['welcome', 'groups', 'joker'] as const) {
      expect(result.current.step).toBe(step);
      await act(async () => result.current.next());
    }
    expect(result.current.step).toBe('discard');

    // a tile in a group is kept, with the reason
    await act(async () => table().dropUp(GUIDED.joker));
    expect(result.current.note).toBe('keep');
    expect(table().hand).toHaveLength(15);
    // the middle is for closing, not for throwing a tile away
    await act(async () => table().dropUp(GUIDED.blueOne, true));
    expect(result.current.note).toBe('middleCloses');
    expect(table().hand).toHaveLength(15);

    await act(async () => table().dropUp(GUIDED.blueOne));
    expect(result.current.step).toBe('bot');
    expect(result.current.note).toBeNull();
    await act(async () => jest.advanceTimersByTime(BOT_MS + 5));
    expect(result.current.step).toBe('draw');

    // the bot's discard is not part of the lesson
    await act(async () => table().takeDiscard());
    expect(result.current.note).toBe('middle');
    await act(async () => table().drawMiddle());
    const eight = table().hand.find((t) => GUIDED.blueEights.includes(t))!;
    expect(eight).toBeDefined();
    expect(result.current.step).toBe('arrange');

    // closing waits until the blue 8 joins its run
    await act(async () => table().dropUp(GUIDED.blackTwo));
    expect(result.current.note).toBe('arrangeFirst');
    const afterSeven = table().layout.indexOf(GUIDED.blueSeven) + 1;
    await act(async () => table().drop(eight, afterSeven));
    expect(result.current.step).toBe('close');
    expect(result.current.loose).toBe(GUIDED.blackTwo);

    await act(async () => table().dropUp(GUIDED.joker, true));
    expect(result.current.note).toBe('closeWith');
    // dropped anywhere but the middle, the closing tile would only be thrown away
    await act(async () => table().dropUp(GUIDED.blackTwo));
    expect(result.current.note).toBe('putOnMiddle');
    expect(result.current.step).toBe('close');
    await act(async () => table().dropUp(GUIDED.blackTwo, true));
    expect(result.current.step).toBe('done');
    expect(table().view.results.at(-1)).toMatchObject({ reason: 'close', winners: [0] });
  });

  it('closes just as well when you threw the black 2 first: then the blue 1 is the one left', async () => {
    const { result } = await renderHook(() => useGuidedGur(BOT_MS));
    await act(async () => result.current.table.dropUp(GUIDED.blackTwo));
    await act(async () => jest.advanceTimersByTime(BOT_MS + 5));
    await act(async () => result.current.table.drawMiddle());
    const afterSeven = result.current.table.layout.indexOf(GUIDED.blueSeven) + 1;
    const eight = result.current.table.hand.find((t) => GUIDED.blueEights.includes(t))!;
    await act(async () => result.current.table.drop(eight, afterSeven));
    expect(result.current.loose).toBe(GUIDED.blueOne);
    await act(async () => result.current.table.close());
    expect(result.current.step).toBe('done');
  });
});

describe('the guided game on screen', () => {
  it('the coach counts the steps, explains, and Skip ends it for good', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock } };
    await render(<GurLearn />);
    expect(screen.getByTestId('coach')).toHaveTextContent(/1 of 8.*Welcome to Gur!/);
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('coach-text')).toHaveTextContent(/Tiles side by side on your rack make a group/);
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('coach-text')).toHaveTextContent(
      'The tile by the middle is the indicator, the black 9. The joker is the next number in its colour: the black 10.',
      { exact: false },
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('coach-text')).toHaveTextContent(/drag the blue 1 up off your rack/);
    // no Next once the game itself moves the lesson on
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip the guided game' }));
    expect(router.replace).toHaveBeenCalledWith('/gur');
    expect(offerGuided('gur')).toBe(false);
  });

  it('in Albanian', async () => {
    setLanguage('sq');
    await render(<GurLearn />);
    expect(screen.getByTestId('coach')).toHaveTextContent(/1 nga 8.*Mirë se erdhe në Gur!/);
    expect(screen.getByRole('button', { name: 'Vazhdo' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Kalo lojën me udhëzime' })).toBeOnTheScreen();
  });
});

describe('the offer on Gur’s first screen', () => {
  it('is there the first time: Start opens the guided game', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    await render(<Home />);
    expect(screen.getByTestId('guided-offer')).toHaveTextContent(/New to Gur\?/);
    await fireEvent.press(screen.getByRole('button', { name: 'Start the guided game' }));
    expect(router.push).toHaveBeenCalledWith('/gur-learn');
  });

  it('Skip puts it away for good', async () => {
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip the guided game' }));
    expect(screen.queryByTestId('guided-offer')).toBeNull();
    expect(offerGuided('gur')).toBe(false);
  });

  it('is not offered to someone who has played Gur on this device', async () => {
    localStorage.setItem('gur.bots', JSON.stringify({ aceHigh: true, seconds: 3 }));
    await render(<Home />);
    expect(screen.queryByTestId('guided-offer')).toBeNull();
  });

  it('the rulebook can always start it again', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    await render(<GurRules />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play the guided game' }));
    expect(router.push).toHaveBeenCalledWith('/gur-learn');
  });
});
