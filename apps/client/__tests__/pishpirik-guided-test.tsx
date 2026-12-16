import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import PishpirikFirstScreen from '@/app/pishpirik';
import PishpirikLearn from '@/app/pishpirik/learn';
import PishpirikRules from '@/app/pishpirik/rules';
import { offerGuided } from '@/hooks/guided';
import { setLanguage } from '@/i18n';
import { LESSON, guidedGame, stepNumber } from '@/pishpirik/guided';
import { useGuidedPishpirik } from '@/pishpirik/useGuidedPishpirik';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
}));

const BOT_MS = 10;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  localStorage.clear();
  setLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe("Pishpirik's guided first game", () => {
  it('deals the lesson: the 7 of hearts face up, your 7, 9, 5 and jack, and you play first', () => {
    const game = guidedGame();
    expect(game.round.cards.pile).toEqual([LESSON.top]);
    expect(game.round.cards.hidden).toHaveLength(3);
    expect(game.round.cards.hands[0]).toEqual([LESSON.seven, LESSON.nine, LESSON.five, LESSON.jack]);
    expect(game.round.current).toBe(0);
  });

  it('goes as the coach says: a take, a pishpirik, a card left, the jack', async () => {
    const { result } = await renderHook(() => useGuidedPishpirik(BOT_MS));
    const g = () => result.current;
    expect(g().step).toBe('welcome');
    await act(async () => g().next());
    expect(g().step).toBe('table');
    await act(async () => g().next());
    expect(g().step).toBe('capture');

    // only the asked card is played; another is refused with the reason
    await act(async () => g().table.play(LESSON.nine));
    expect(g().refused).toBe('capture');
    expect(g().table.moves).toBe(0);
    await act(async () => g().table.play(LESSON.seven));
    expect(g().step).toBe('bot');
    expect(g().refused).toBeNull();
    await act(async () => jest.advanceTimersByTime(BOT_MS + 5));

    // the bot left its 9 alone; your 9 takes it: a pishpirik
    expect(g().step).toBe('pishpirik');
    expect(g().table.view.pile).toHaveLength(1);
    // a tap only picks a card; the second tap would play it, and the jack is not this step's card
    await act(async () => g().table.tap(LESSON.jack));
    expect(g().refused).toBeNull();
    await act(async () => g().table.tap(LESSON.jack));
    expect(g().refused).toBe('pishpirik');
    await act(async () => g().table.tap(LESSON.nine));
    await act(async () => g().table.tap(LESSON.nine));
    expect(g().table.view.lastPlay?.pishpirik).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(BOT_MS + 5));

    expect(g().step).toBe('leave');
    await act(async () => g().table.play(LESSON.jack));
    expect(g().refused).toBe('leave');
    await act(async () => g().table.play(LESSON.five));
    await act(async () => jest.advanceTimersByTime(BOT_MS + 5));

    // the jack takes the whole pile: the king, your 5 and the queen
    expect(g().step).toBe('jack');
    expect(g().table.view.pile).toHaveLength(3);
    await act(async () => g().table.play(LESSON.jack));
    // the three cards and the jack that took them
    expect(g().table.view.lastPlay?.takenCount).toBe(4);
    expect(g().step).toBe('done');
  });

  it('counts its steps, the bot’s turns too', () => {
    expect([stepNumber(0, 0), stepNumber(0, 1), stepNumber(0, 2), stepNumber(1, 2), stepNumber(7, 2)]).toEqual([
      1, 2, 3, 4, 10,
    ]);
  });
});

describe('the guided game on screen', () => {
  it('the coach explains, a card is played by tapping it twice, and Skip ends it for good', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock } };
    await render(<PishpirikLearn />);
    expect(screen.getByTestId('coach')).toHaveTextContent(/1 of 10.*Welcome to Pishpirik!/);
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('coach-text')).toHaveTextContent(/one face up on them, the 7 of hearts/);
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByTestId('coach-text')).toHaveTextContent(/Your 7 matches the 7/);
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    // the wrong card twice: not played, and the coach says which
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    expect(screen.getByTestId('coach-note')).toHaveTextContent('Play your 7: it matches the 7 on top.');
    await fireEvent.press(screen.getByRole('button', { name: '7 of clubs' }));
    await fireEvent.press(screen.getByRole('button', { name: '7 of clubs' }));
    expect(screen.getByTestId('coach')).toHaveTextContent(/4 of 10.*Bot 1 plays a card/);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip the guided game' }));
    expect(router.replace).toHaveBeenCalledWith('/pishpirik');
    expect(offerGuided('pishpirik')).toBe(false);
  });

  it('in Albanian', async () => {
    setLanguage('sq');
    await render(<PishpirikLearn />);
    expect(screen.getByTestId('coach')).toHaveTextContent(/1 nga 10.*Mirë se erdhe në Pishpirik!/);
  });
});

describe('the offer on Pishpirik’s first screen', () => {
  it('is there the first time: Start opens the guided game, Skip puts it away for good', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    await render(<PishpirikFirstScreen />);
    expect(screen.getByTestId('guided-offer')).toHaveTextContent(/New to Pishpirik\?/);
    await fireEvent.press(screen.getByRole('button', { name: 'Start the guided game' }));
    expect(router.push).toHaveBeenCalledWith('/pishpirik/learn');
    await fireEvent.press(screen.getByRole('button', { name: 'Skip the guided game' }));
    expect(screen.queryByTestId('guided-offer')).toBeNull();
    expect(offerGuided('pishpirik')).toBe(false);
  });

  it('is not offered to someone who has played Pishpirik on this device', async () => {
    localStorage.setItem('gur.pishpirik.bots', '{}');
    await render(<PishpirikFirstScreen />);
    expect(screen.queryByTestId('guided-offer')).toBeNull();
  });

  it('the rulebook can always start it again', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    await render(<PishpirikRules />);
    await fireEvent.press(screen.getByRole('button', { name: 'Play the guided game' }));
    expect(router.push).toHaveBeenCalledWith('/pishpirik/learn');
  });
});
