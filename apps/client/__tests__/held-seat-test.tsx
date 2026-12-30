import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import type { SeatPeek } from '@/online/connection';
import { HELD_SEAT_POLL_MS, useHeldSeat } from '@/online/heldSeat';

/** A stand-in for either game's connection: a seat saved or not, and the server's answers, given by the test. */
function seat(saved: boolean) {
  const waiting: ((answer: SeatPeek) => void)[] = [];
  const peekSaved = jest.fn(() => new Promise<SeatPeek>((resolve) => waiting.push(resolve)));
  const listeners = new Set<() => void>();
  let now = { saved, atTable: false };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => ({ lobby: now.atTable ? {} : null }),
    hasSavedSession: () => now.saved,
    peekSaved,
    /** Sat down at a table (the key to the seat is kept from then on), went from it, or left it for good. */
    is: (next: typeof now) =>
      act(async () => {
        now = next;
        for (const listener of [...listeners]) listener();
      }),
    /** The server answers the oldest question still waiting. */
    answer: (answer: SeatPeek) => act(async () => waiting.shift()!(answer)),
  };
}
const held = (waitsMs: number | null): SeatPeek => ({ state: 'held', waitsMs });
const gone: SeatPeek = { state: 'gone', waitsMs: null };
const later = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

function Offer({ connection }: { connection: Parameters<typeof useHeldSeat>[0] }) {
  const { held: offered, sure, seconds } = useHeldSeat(connection);
  return (
    <Text testID="offer">
      {!offered ? 'nothing' : `back${sure ? '' : '?'}${seconds === null ? '' : ` · ${seconds}s`}`}
    </Text>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('the way back to a seat from an earlier visit', () => {
  it('is offered at once while the server is asked, and stays while it holds the seat', async () => {
    const saved = seat(true);
    const view = await render(<Offer connection={saved} />);
    expect(view.getByTestId('offer')).toHaveTextContent('back?'); // a guess, until the server has said so
    expect(saved.peekSaved).toHaveBeenCalledTimes(1);
    await saved.answer(held(null));
    expect(view.getByTestId('offer')).toHaveTextContent('back');
  });

  it('counts down the seconds the seat waits as if you never went, then asks the server again', async () => {
    const saved = seat(true);
    const view = await render(<Offer connection={saved} />);
    await saved.answer(held(19_400));
    expect(view.getByTestId('offer')).toHaveTextContent('back · 20s');
    await later(400);
    expect(view.getByTestId('offer')).toHaveTextContent('back · 19s');
    await later(18_000);
    expect(view.getByTestId('offer')).toHaveTextContent('back · 1s');
    await later(1_000);
    // the time is over, but after a lost connection the seat can still be yours (the game plays your turns,
    // or the other player is choosing): the plain button, and the server is asked again
    expect(view.getByTestId('offer')).toHaveTextContent('back');
    expect(saved.peekSaved).toHaveBeenCalledTimes(1);
    await later(500);
    expect(saved.peekSaved).toHaveBeenCalledTimes(2);
    await saved.answer(held(null));
    expect(view.getByTestId('offer')).toHaveTextContent('back');
    // and every 10 seconds after, so the button goes when the seat does
    await later(HELD_SEAT_POLL_MS);
    expect(saved.peekSaved).toHaveBeenCalledTimes(3);
    await saved.answer(gone);
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
    await later(HELD_SEAT_POLL_MS * 3);
    expect(saved.peekSaved).toHaveBeenCalledTimes(3);
  });

  it('goes once the seat has gone or its game is over', async () => {
    const saved = seat(true);
    const view = await render(<Offer connection={saved} />);
    await saved.answer(gone);
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
  });

  it('stays without a countdown when the server does not answer (or is older), and asks again later', async () => {
    const saved = seat(true);
    const view = await render(<Offer connection={saved} />);
    await saved.answer({ state: 'unknown', waitsMs: null });
    expect(view.getByTestId('offer')).toHaveTextContent('back?');
    await later(HELD_SEAT_POLL_MS);
    expect(saved.peekSaved).toHaveBeenCalledTimes(2);
    await saved.answer(held(12_000));
    expect(view.getByTestId('offer')).toHaveTextContent('back · 12s');
  });

  it('a screen that was there before the game offers it as soon as you go from the table, each time', async () => {
    const line = seat(false);
    const view = await render(<Offer connection={line} />);
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
    // at the table: this screen is still there under it, and asks for nothing
    await line.is({ saved: true, atTable: true });
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
    expect(line.peekSaved).not.toHaveBeenCalled();
    // Leave, or a browser's Back: the seat waits
    await line.is({ saved: true, atTable: false });
    await line.answer(held(30_000));
    expect(view.getByTestId('offer')).toHaveTextContent('back · 30s');
    // back at the table, and away again: what was said of the time before does not count
    await line.is({ saved: true, atTable: true });
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
    await later(HELD_SEAT_POLL_MS * 5);
    expect(line.peekSaved).toHaveBeenCalledTimes(1);
    await line.is({ saved: true, atTable: false });
    expect(view.getByTestId('offer')).toHaveTextContent('back?');
    await line.answer(gone);
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
    // left for good: the key is gone
    await line.is({ saved: false, atTable: false });
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
  });

  it('asks nothing when no seat was saved', async () => {
    const none = seat(false);
    const view = await render(<Offer connection={none} />);
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
    expect(none.peekSaved).not.toHaveBeenCalled();
  });

  it('stops asking once the screen has gone', async () => {
    const saved = seat(true);
    const view = await render(<Offer connection={saved} />);
    await saved.answer(held(5_000));
    await view.unmount();
    await later(HELD_SEAT_POLL_MS * 3);
    expect(saved.peekSaved).toHaveBeenCalledTimes(1);
  });
});
