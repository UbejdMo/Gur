import type * as ReactNative from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { DEFAULT_SETTINGS, createGameWithDeck } from '@gur/pishpirik';
import type { Game, Settings } from '@gur/pishpirik';
import { PishpirikTable } from '@/pishpirik/PishpirikTable';
import { playerIds } from '@/pishpirik/practice';
import { PISHPIRIK_STRINGS } from '@/pishpirik/strings';
import { usePishpirikPractice } from '@/pishpirik/usePishpirikPractice';
import { setLanguage } from '@/i18n';
import { c, deck } from '../test-utils/pishpirik';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() }, Redirect: () => null }));

const en = PISHPIRIK_STRINGS.en;

/** 1v1: pile 7H on 3 hidden cards; you hold 7S 9S QD 5H, the bot 9D KD 5C 6C. The dealer is seat 1 unless said. */
const fixed = (settings: Settings = DEFAULT_SETTINGS, dealer = 1) =>
  createGameWithDeck(settings, playerIds(settings), dealer, deck('2C 3C 4C 7H 7S 9S QD 5H 9D KD 5C 6C'));

/** One card each left and nothing in the deck: you take the pile with 7S, the bot plays 5D, the round is over. */
function lastTrick(scores = [0, 0]): Game {
  const game = fixed();
  return {
    ...game,
    scores,
    round: {
      ...game.round,
      cards: { hands: [[c('7S')], [c('5D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
      lastCapture: 1,
    },
  };
}

function Harness({
  game,
  cut = false,
  timer = false,
  settings = DEFAULT_SETTINGS,
  names,
}: {
  game: () => Game;
  cut?: boolean;
  timer?: boolean;
  settings?: Settings;
  names?: string[];
}) {
  const model = usePishpirikPractice({ settings, botDelayMs: 1000, timer, cut, newGame: game });
  return <PishpirikTable model={names ? { ...model, names } : model} onLeave={() => {}} />;
}

const handSize = () => within(screen.getByTestId('hand')).queryAllByRole('button').length;

/** Time going by, a little at a time, so each step of the deal can start the next. */
async function wait(ms: number) {
  for (let t = 0; t < ms; t += 100) await act(() => jest.advanceTimersByTime(100));
}

async function play(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await fireEvent.press(screen.getByRole('button', { name }));
}

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  setLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe('cutting the deck', () => {
  it('the dealer shuffles, then you cut with a tap, and only then are the cards in your hand', async () => {
    await render(<Harness game={() => fixed()} cut />);
    expect(screen.getByTestId('deck-cut')).toHaveTextContent(/Bot 1 shuffles/);
    expect(handSize()).toBe(0);
    await act(() => jest.advanceTimersByTime(1000));
    await fireEvent.press(screen.getByRole('button', { name: en.cutYours }));
    expect(screen.getByTestId('deck-cut')).toHaveTextContent(new RegExp(en.youCut));
    await act(() => jest.advanceTimersByTime(700));
    expect(screen.queryByTestId('deck-cut')).toBeNull();
    expect(handSize()).toBe(4);
  });

  it('cuts by itself if you wait', async () => {
    await render(<Harness game={() => fixed()} cut />);
    await wait(1000 + 3500 + 700);
    expect(screen.queryByTestId('deck-cut')).toBeNull();
    expect(handSize()).toBe(4);
  });

  it('a bot cuts by itself, and the first bot waits until the cards are dealt', async () => {
    // You deal, so the bot cuts and then plays first.
    await render(<Harness game={() => fixed(DEFAULT_SETTINGS, 0)} cut />);
    expect(screen.getByTestId('deck-cut')).toHaveTextContent(new RegExp(en.shuffles(null)));
    await wait(1100);
    expect(screen.getByTestId('deck-cut')).toHaveTextContent(/cuts the deck/);
    expect(screen.queryByRole('button', { name: en.cutYours })).toBeNull();
    await wait(1400);
    expect(screen.queryByTestId('deck-cut')).toBeNull();
    expect(handSize()).toBe(4);
    // nothing played while the deck was being cut
    expect(screen.getByTestId('status')).toHaveTextContent(/is thinking/);
  });

  it('is skipped where the table starts from a fixed deal', async () => {
    await render(<Harness game={() => fixed()} />);
    expect(screen.queryByTestId('deck-cut')).toBeNull();
    expect(handSize()).toBe(4);
  });
});

describe('the score on paper', () => {
  it('writes a line for the round and the total under it', async () => {
    await render(<Harness game={() => lastTrick()} />);
    await play('7 of spades');
    await act(() => jest.advanceTimersByTime(1000));
    // a tap goes on to the score without waiting
    await fireEvent.press(screen.getByRole('button', { name: en.toScore }));
    const paper = within(screen.getByTestId('score-paper'));
    expect(paper.getByText(en.scoreSheet)).toBeOnTheScreen();
    expect(paper.getByText('to 121')).toBeOnTheScreen();
    expect(paper.getByText('1.')).toBeOnTheScreen();
    // you took every card: 3 for the majority, the bot nothing
    expect(paper.getAllByLabelText('3')).toHaveLength(1);
    expect(paper.queryByTestId('circled')).toBeNull();
  });

  it('on a small phone the end of a game leaves its ornaments out, so its buttons fit on the screen', async () => {
    const size = jest.spyOn(jest.requireActual<typeof ReactNative>('react-native'), 'useWindowDimensions');
    for (const [height, crowns] of [
      [664, 0],
      [800, 1],
    ] as const) {
      size.mockReturnValue({ width: 390, height, scale: 3, fontScale: 1 });
      const view = await render(<Harness game={() => lastTrick([118, 40])} />);
      await play('7 of spades');
      await wait(5000);
      const results = within(screen.getByTestId('results'));
      expect(results.getByRole('header', { name: 'You win!' })).toBeOnTheScreen();
      expect(results.queryAllByTestId('results-crown')).toHaveLength(crowns);
      await view.unmount();
    }
    size.mockRestore();
  });

  it('partners head their column each on a line of their own, so no long name runs into the next column', async () => {
    const teams: Settings = { ...DEFAULT_SETTINGS, mode: 'teams' };
    const names = ['Bardhyl_Krasniqi', 'Mirdita_Berishaj', 'Shpresa_Gashi_WM', 'Valdrin_Hoxha_MW'];
    const game = createGameWithDeck(teams, playerIds(teams), 3, deck('2C 3C 4C 7H 7S'));
    const lastCards = (): Game => ({
      ...game,
      scores: [118, 40],
      round: {
        ...game.round,
        cards: { hands: [[c('7S')], [c('5D')], [c('6D')], [c('8D')]], stock: [], hidden: [], pile: [c('9H'), c('7H')] },
        lastCapture: 1,
      },
    });
    await render(<Harness game={lastCards} settings={teams} names={names} />);
    await play('7 of spades');
    await wait(8000);
    const results = within(screen.getByTestId('results'));
    // in the table and again on the paper
    for (const name of ['Bardhyl_Krasniqi &', 'Shpresa_Gashi_WM', 'Mirdita_Berishaj &', 'Valdrin_Hoxha_MW']) {
      const heads = results.getAllByText(name);
      expect(heads).toHaveLength(2);
      for (const head of heads) expect(head.props.numberOfLines).toBe(1);
    }
    // one crown at the top, one over the winners' column
    expect(results.getAllByText('♛')).toHaveLength(2);
  });

  it('circles the winner at the end of the game, and the winner wears the plis', async () => {
    await render(<Harness game={() => lastTrick([118, 40])} />);
    expect(screen.queryByTestId('plis')).toBeNull();
    await play('7 of spades');
    await act(() => jest.advanceTimersByTime(1000));
    await act(() => jest.advanceTimersByTime(3000));
    const results = within(screen.getByTestId('results'));
    expect(results.getByRole('header', { name: 'You win!' })).toBeOnTheScreen();
    expect(results.getAllByTestId('circled')).toHaveLength(1);
    expect(within(screen.getByTestId('score-paper')).getByLabelText('121')).toBeOnTheScreen();
    await fireEvent.press(results.getByTestId('play-again'));
    expect(screen.getByLabelText(en.plis)).toBeOnTheScreen();
    // remembered on the device for the next game against the bots
    expect(localStorage.getItem('pishpirik.plis')).toContain('you');
  });
});

describe('the table at the kafana', () => {
  it('your clock is a glass of çaj', async () => {
    await render(<Harness game={() => fixed()} timer />);
    expect(screen.getByTestId('clock')).toHaveProp('accessibilityLabel', '15s');
    await act(() => jest.advanceTimersByTime(6000));
    expect(screen.getByTestId('clock')).toHaveProp('accessibilityLabel', '9s');
  });

  it('says so when the last cards are dealt', async () => {
    const game = lastTrick();
    const withStock: Game = {
      ...game,
      round: { ...game.round, cards: { ...game.round.cards, stock: deck('2D 3D 4D 6D 8D 3S 4S 6S').slice(0, 8) } },
    };
    await render(<Harness game={() => withStock} />);
    expect(screen.queryByTestId('last-cards')).toBeNull();
    await play('7 of spades');
    await act(() => jest.advanceTimersByTime(1000)); // the bot plays, the last 8 cards are dealt
    expect(screen.getByTestId('last-cards')).toHaveTextContent(new RegExp(en.lastCards));
    await act(() => jest.advanceTimersByTime(3000));
    expect(screen.queryByTestId('last-cards')).toBeNull();
  });

  it('the hidden cards turn over for your side only, until you show them', async () => {
    await render(<Harness game={() => fixed()} />);
    await play('7 of spades');
    const panel = within(screen.getByTestId('hidden-cards'));
    expect(panel.getByText(en.onlyYourSide)).toBeOnTheScreen();
    await fireEvent.press(panel.getByRole('button', { name: 'Show opponents' }));
    expect(within(screen.getByTestId('hidden-cards')).queryByText(en.onlyYourSide)).toBeNull();
  });

  it('rrëzimi on the spot: the banner says so, and both pishpirik cards turn face down', async () => {
    // The bot already has a pishpirik (on 7S); the pile is a lone 5C for your 5H.
    const game = fixed();
    const knock: Game = {
      ...game,
      round: {
        ...game.round,
        cards: { ...game.round.cards, hidden: [], pile: [c('5C')] },
        lastCapture: 1,
        pishpiriks: [0, 1],
        pishpirikCards: [[], [{ card: c('7S'), kind: 'normal' }]],
      },
    };
    await render(<Harness game={() => knock} />);
    expect(screen.getByTestId('pishpiriks-1')).toBeOnTheScreen();
    await play('5 of hearts');
    expect(screen.getByTestId('knocked-down')).toHaveTextContent(new RegExp(en.knockStamp));
    expect(screen.queryByTestId('pishpiriks-0')).toBeNull();
    expect(screen.queryByTestId('pishpiriks-1')).toBeNull();
    expect(screen.queryByTestId('pishpirik-card-0')).toBeNull();
    expect(screen.getByTestId('knocked-card-0')).toBeOnTheScreen();
    expect(screen.getByTestId('knocked-card-1')).toBeOnTheScreen();
  });

  it('a table opened on the results shows them at once', async () => {
    const game = lastTrick();
    const played: Game = {
      ...game,
      round: { ...game.round, status: 'over', cards: { ...game.round.cards, hands: [[], []] } },
      status: 'roundOver',
      results: [
        {
          voided: false,
          sides: [0, 1].map(() => ({
            cards: 0,
            cardPoints: 0,
            majority: 0,
            pishpiriks: 0,
            jackPishpiriks: 0,
            cancelledPishpiriks: 0,
            cancelledJackPishpiriks: 0,
            pishpirikPoints: 0,
            total: 0,
          })),
        },
      ],
    };
    await render(<Harness game={() => played} />);
    expect(screen.queryByTestId('round-end')).toBeNull();
    expect(screen.getByTestId('results')).toBeOnTheScreen();
  });
});
