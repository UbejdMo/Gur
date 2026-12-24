import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { DEFAULT_SETTINGS, createGameWithDeck } from '@gur/pishpirik';
import type { Game, Settings } from '@gur/pishpirik';
import type * as ReactNative from 'react-native';
import { PishpirikTable } from '@/pishpirik/PishpirikTable';
import { PishpirikHome } from '@/pishpirik/Home';
import { Setup } from '@/pishpirik/Setup';
import { playerIds } from '@/pishpirik/practice';
import { usePishpirikPractice } from '@/pishpirik/usePishpirikPractice';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { pishpirikOnline } from '@/online/connection';
import { setLanguage } from '@/i18n';
import { c, deck } from '../test-utils/pishpirik';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() }, Redirect: () => null }));

/** 1v1, the bot deals, so you play first: pile 7H on 3 hidden cards; you hold 7S 9S QD 5H, the bot 9D KD 5C 6C. */
const fixed = (settings: Settings) =>
  createGameWithDeck(settings, playerIds(settings), 1, deck('2C 3C 4C 7H 7S 9S QD 5H 9D KD 5C 6C'));

function Harness({
  game,
  onLeave = () => {},
  timer = false,
}: {
  game: () => Game;
  onLeave?: () => void;
  timer?: boolean;
}) {
  const model = usePishpirikPractice({ settings: DEFAULT_SETTINGS, botDelayMs: 1000, timer, newGame: game });
  return <PishpirikTable model={model} onLeave={onLeave} />;
}

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  setLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe('the Pishpirik table', () => {
  it('is on while developing (the hidden switch)', () => {
    expect(PISHPIRIK_ENABLED).toBe(true);
  });

  it('shows your hand, the pile with its hidden cards, the deck and the other player', async () => {
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} />);
    const hand = within(screen.getByTestId('hand'));
    expect(hand.getAllByRole('button')).toHaveLength(4);
    expect(hand.getByRole('button', { name: '7 of spades' })).toBeOnTheScreen();
    expect(screen.getByText('3 hidden')).toBeOnTheScreen();
    expect(screen.getByLabelText('7 of hearts')).toBeOnTheScreen();
    expect(screen.getByLabelText('40 cards left')).toBeOnTheScreen();
    expect(screen.getByText('Bot 1')).toBeOnTheScreen();
    expect(screen.getByTestId('status')).toHaveTextContent(/Your turn: pick a card to play/);
  });

  it('a first tap picks a card, a second plays it; then the bot plays after its delay', async () => {
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} />);
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    expect(screen.getByRole('button', { name: '9 of spades' })).toBeSelected();
    expect(screen.getByTestId('status')).toHaveTextContent(/Tap again to play 9♠/);
    await fireEvent.press(screen.getByRole('button', { name: '9 of spades' }));
    expect(within(screen.getByTestId('hand')).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByTestId('status')).toHaveTextContent(/You played 9♠/);
    expect(screen.getByTestId('status')).toHaveTextContent(/Bot 1 is thinking/);
    await act(() => jest.advanceTimersByTime(1000));
    // the bot takes the pile with 9D: the first capture, with the hidden cards
    expect(screen.getByTestId('status')).toHaveTextContent(/Bot 1 played 9♦ · Bot 1 took 6 cards/);
    expect(screen.getByTestId('captured-1')).toHaveTextContent('6');
  });

  it('the Play button plays the picked card', async () => {
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} />);
    expect(screen.queryByTestId('play')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    await fireEvent.press(screen.getByTestId('play'));
    expect(screen.getByTestId('captured-0')).toHaveTextContent('5');
  });

  it('after taking the hidden cards you see them and can show them to your opponents', async () => {
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} />);
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    const panel = within(screen.getByTestId('hidden-cards'));
    expect(panel.getByText('The hidden cards')).toBeOnTheScreen();
    expect(panel.getByLabelText('2 of clubs')).toBeOnTheScreen();
    await fireEvent.press(panel.getByRole('button', { name: 'Show opponents' }));
    expect(within(screen.getByTestId('hidden-cards')).getByText('Shown to everyone')).toBeOnTheScreen();
  });

  it('when your time runs out, the bot plays your best card', async () => {
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} timer />);
    expect(screen.getByTestId('clock')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(15_500));
    expect(screen.getByTestId('status')).toHaveTextContent(/You played 7♠ · You took 5 cards/);
  });

  it('a pishpirik pops up in gold, and stays up while play goes on', async () => {
    const game = fixed(DEFAULT_SETTINGS);
    const lone: Game = {
      ...game,
      round: { ...game.round, cards: { ...game.round.cards, hidden: [], pile: [c('5C')] }, lastCapture: 1 },
    };
    await render(<Harness game={() => lone} />);
    await fireEvent.press(screen.getByRole('button', { name: '5 of hearts' }));
    await fireEvent.press(screen.getByRole('button', { name: '5 of hearts' }));
    expect(screen.getByTestId('pishpirik-banner')).toHaveTextContent(/Pishpirik!You · \+10/);
    expect(screen.getByTestId('pishpiriks-0')).toHaveTextContent('P');
    await act(() => jest.advanceTimersByTime(1000)); // the bot plays its card
    expect(screen.getByTestId('pishpirik-banner')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(900));
    expect(screen.queryByTestId('pishpirik-banner')).toBeNull();
  });

  it('rule 10.6: the pishpirik card lies face up under your captured cards', async () => {
    const game = fixed(DEFAULT_SETTINGS);
    const lone: Game = {
      ...game,
      round: { ...game.round, cards: { ...game.round.cards, hidden: [], pile: [c('5C')] }, lastCapture: 1 },
    };
    await render(<Harness game={() => lone} />);
    expect(screen.queryByTestId('pishpirik-card-0')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '5 of hearts' }));
    await fireEvent.press(screen.getByRole('button', { name: '5 of hearts' }));
    expect(screen.getByTestId('pishpirik-card-0')).toHaveProp('accessibilityLabel', '5 of clubs');
    expect(screen.getByTestId('captured-0')).toHaveTextContent('2');
  });

  it('a capture is swept off the table, then the pile is empty again', async () => {
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} />);
    const hidden = { includeHiddenElements: true };
    expect(screen.queryByTestId('sweep', hidden)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    expect(screen.getByTestId('sweep', hidden)).toBeTruthy();
    expect(screen.queryByTestId('pile-top')).toBeNull();
    await act(() => jest.advanceTimersByTime(1200)); // the bot plays meanwhile
    expect(screen.queryByTestId('sweep', hidden)).toBeNull();
    expect(screen.getByTestId('pile-top')).toHaveProp('accessibilityLabel', '9 of diamonds');
  });

  it('in teams the captured cards lie at one place per team: by you, and by one opponent', async () => {
    await render(<Harness game={() => fixed({ ...DEFAULT_SETTINGS, mode: 'teams' })} />);
    expect(screen.getAllByTestId('captured-pile-0')).toHaveLength(1);
    expect(screen.getAllByTestId('captured-pile-1')).toHaveLength(1);
    expect(within(screen.getByTestId('seat-2')).queryByTestId('captured-pile-0')).toBeNull();
    expect(within(screen.getByTestId('seat-1')).getByTestId('captured-pile-1')).toBeOnTheScreen();
  });

  it('on an upright phone your captured cards are in your plaque: on the felt they lay over the words and the players there', async () => {
    const screenOf = (width: number, height: number) =>
      jest
        .spyOn(jest.requireActual<typeof ReactNative>('react-native'), 'useWindowDimensions')
        .mockReturnValue({ width, height, scale: 2, fontScale: 1 });
    const inPlaque = () => within(screen.getByTestId('you')).queryByTestId('captured-pile-0');
    for (const mode of ['1v1', 'teams'] as const) {
      const size = screenOf(390, 664);
      const view = await render(<Harness game={() => fixed({ ...DEFAULT_SETTINGS, mode })} />);
      expect(inPlaque()).toBeOnTheScreen();
      expect(screen.getAllByTestId('captured-pile-0')).toHaveLength(1);
      // on a computer there is room for them on the table, as at a real one
      size.mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
      await view.rerender(<Harness game={() => fixed({ ...DEFAULT_SETTINGS, mode })} />);
      expect(inPlaque()).toBeNull();
      expect(screen.getAllByTestId('captured-pile-0')).toHaveLength(1);
      await view.unmount();
      size.mockRestore();
    }
  });

  it('leaving asks first', async () => {
    const onLeave = jest.fn();
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} onLeave={onLeave} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Leave the game' }));
    expect(screen.getByText('Leave this game?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.queryByText('Leave this game?')).toBeNull();
    expect(onLeave).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave the game' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(onLeave).toHaveBeenCalled();
  });

  it('shows the results after a round, then deals the next one', async () => {
    const game = fixed(DEFAULT_SETTINGS);
    const last: Game = {
      ...game,
      round: {
        ...game.round,
        cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
        lastCapture: 1,
      },
    };
    await render(<Harness game={() => last} />);
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    await fireEvent.press(screen.getByRole('button', { name: '7 of spades' }));
    await act(() => jest.advanceTimersByTime(1000));
    // the last card stays on the table a moment: the last take, and where the card left over went
    expect(screen.queryByTestId('results')).toBeNull();
    const end = within(screen.getByTestId('round-end'));
    expect(end.queryByText(/Last take/)).toBeNull(); // the last card took nothing
    expect(end.getByTestId('leftovers')).toHaveTextContent('The card left on the table goes to you');
    expect(end.getByLabelText('5 of diamonds')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(3000));
    expect(screen.queryByTestId('round-end')).toBeNull();
    const results = within(screen.getByTestId('results'));
    expect(results.getByRole('header', { name: 'Round 1 is over' })).toBeOnTheScreen();
    expect(results.getByText('Most cards')).toBeOnTheScreen();
    expect(results.getByText('+3')).toBeOnTheScreen();
    await fireEvent.press(results.getByRole('button', { name: 'Next round' }));
    expect(screen.queryByTestId('results')).toBeNull();
    expect(within(screen.getByTestId('hand')).getAllByRole('button')).toHaveLength(4);
  });

  it('speaks Albanian when the app does', async () => {
    setLanguage('sq');
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS)} />);
    expect(screen.getByTestId('status')).toHaveTextContent(/Radha jote/);
    expect(screen.getByRole('button', { name: '7 pik' })).toBeOnTheScreen();
  });
});

describe('the Pishpirik setup', () => {
  it('starts from the defaults, remembers your choices and starts the game', async () => {
    const onStart = jest.fn();
    await render(<Setup onStart={onStart} onBack={() => {}} />);
    expect(screen.getByRole('radio', { name: '1 v 1' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '121 points' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '5 seconds' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: '2 v 2' }));
    await fireEvent.press(screen.getByRole('radio', { name: '151 points' }));
    await fireEvent.press(screen.getByRole('radio', { name: '2 seconds' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start the game' }));
    expect(onStart).toHaveBeenCalledWith({
      mode: 'teams',
      target: 151,
      lastCardPishpirik: true,
      rrezimi: true,
      seconds: 2,
    });
    expect(JSON.parse(localStorage.getItem('gur.pishpirik.bots')!)).toMatchObject({ mode: 'teams', seconds: 2 });
  });

  it("has Gurik's top bar: back to Pishpirik's first screen and the language", async () => {
    const onBack = jest.fn();
    await render(<Setup onStart={() => {}} onBack={onBack} />);
    expect(screen.getByRole('button', { name: 'Switch to Shqip' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Pishpirik' }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe("Pishpirik's first screen", () => {
  it('has three ways to play, as Gur does: against bots, with friends and online', async () => {
    const go = {
      onBots: jest.fn(),
      onFriends: jest.fn(),
      onOnline: jest.fn(),
      onBack: jest.fn(),
      onRejoin: jest.fn(),
      onRules: jest.fn(),
    };
    await render(<PishpirikHome {...go} />);
    expect(screen.getByRole('header', { name: 'Pishpirik' })).toBeOnTheScreen();
    expect(screen.queryByTestId('pp-rejoin')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Play against bots' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Play with friends' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Play online' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the games' }));
    await fireEvent.press(screen.getByRole('button', { name: /How to play/ }));
    expect(go.onRules).toHaveBeenCalled();
    expect(go.onBots).toHaveBeenCalled();
    expect(go.onFriends).toHaveBeenCalled();
    expect(go.onOnline).toHaveBeenCalled();
    expect(go.onBack).toHaveBeenCalled();
  });

  it('offers the way back to a table you still have a seat at', async () => {
    localStorage.setItem('gur.pishpirik.session', JSON.stringify({ code: 'PQRST', memberId: 'm1' }));
    const peek = jest.spyOn(pishpirikOnline, 'peekSaved').mockResolvedValue({ state: 'held', waitsMs: null });
    const onRejoin = jest.fn();
    await render(
      <PishpirikHome
        onBots={jest.fn()}
        onFriends={jest.fn()}
        onOnline={jest.fn()}
        onBack={jest.fn()}
        onRejoin={onRejoin}
        onRules={jest.fn()}
      />,
    );
    expect(peek).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Go back to your game' }));
    expect(onRejoin).toHaveBeenCalled();
    peek.mockRestore();
  });

  it('offers no way back once the server says that seat has gone', async () => {
    localStorage.setItem('gur.pishpirik.session', JSON.stringify({ code: 'PQRST', memberId: 'm1' }));
    const peek = jest.spyOn(pishpirikOnline, 'peekSaved').mockResolvedValue({ state: 'gone', waitsMs: null });
    await render(
      <PishpirikHome
        onBots={jest.fn()}
        onFriends={jest.fn()}
        onOnline={jest.fn()}
        onBack={jest.fn()}
        onRejoin={jest.fn()}
        onRules={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('pp-rejoin')).toBeNull();
    peek.mockRestore();
  });

  it('rrëzimi cannot be chosen with three or four players each for themselves', async () => {
    await render(<Setup onStart={() => {}} onBack={() => {}} />);
    await fireEvent.press(screen.getByRole('radio', { name: '3 players' }));
    expect(screen.getByText('Only in 1 v 1 and 2 v 2')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio', { name: 'On' })[1]).toBeDisabled();
  });
});
