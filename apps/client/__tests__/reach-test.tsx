import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { knock, reached, troubled, useNoConnection, wakeServer } from '@/online/reach';
import { useWaiting } from '@/online/waiting';

// Whether the game server can be reached: the app knocks as it opens, and says when nobody answers.

let answer: () => Promise<unknown>;
const fetcher = jest.fn((..._asked: unknown[]) => answer());
const before = globalThis.fetch;

beforeEach(() => {
  jest.useFakeTimers();
  fetcher.mockClear();
  globalThis.fetch = fetcher as unknown as typeof fetch;
});
afterEach(async () => {
  await act(async () => reached());
  globalThis.fetch = before;
  jest.useRealTimers();
});

const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const there = () => Promise.resolve({ type: 'opaque' });
const nobody = () => Promise.reject(new TypeError('Network request failed'));
const silence = () => new Promise(() => {});

function Said({ busy = true }: { busy?: boolean }) {
  const lost = useNoConnection();
  return (
    <>
      <Text testID="lost">{lost ? 'no connection' : 'fine'}</Text>
      <Text testID="waiting">{useWaiting(busy) ?? 'nothing to say'}</Text>
    </>
  );
}
const lost = () => screen.getByTestId('lost').props.children as string;
const waiting = () => screen.getByTestId('waiting').props.children as string;

it('knocks on the server as Gurik opens, which wakes it, without reading the answer', async () => {
  answer = there;
  wakeServer();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith('https://gur-server.onrender.com/health', { mode: 'no-cors' });
  await wait(600_000);
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('says when there is no connection, and knocks again until there is one', async () => {
  await render(<Said />);
  answer = nobody;
  await act(async () => knock());
  expect(lost()).toBe('no connection');
  expect(waiting()).toMatch(/^No connection\. Check your internet: this goes on by itself/);
  await wait(60_000);
  const tries = fetcher.mock.calls.length;
  expect(tries).toBeGreaterThan(4);
  expect(tries).toBeLessThan(10);

  answer = there;
  await wait(15_000);
  expect(lost()).toBe('fine');
  const then = fetcher.mock.calls.length;
  await wait(600_000);
  expect(fetcher).toHaveBeenCalledTimes(then);
});

it('takes a server that is slow to answer for asleep, not for gone', async () => {
  await render(<Said />);
  answer = silence;
  await act(async () => knock());
  await wait(3_000);
  expect(waiting()).toBe('nothing to say');
  await wait(2_000);
  expect(lost()).toBe('fine');
  expect(waiting()).toMatch(/^Waking up the game server/);
});

it('has nothing to say to a player who waits for nothing', async () => {
  await render(<Said busy={false} />);
  answer = nobody;
  await act(async () => knock());
  expect(lost()).toBe('no connection');
  expect(waiting()).toBe('nothing to say');
});

it('a line that cannot be opened asks at once, and one that opens is answer enough', async () => {
  await render(<Said />);
  answer = nobody;
  await act(async () => troubled());
  expect(lost()).toBe('no connection');
  // already known: it knocks by itself, and not once more for every try of the line
  const tries = fetcher.mock.calls.length;
  await act(async () => troubled());
  expect(fetcher).toHaveBeenCalledTimes(tries);
  await act(async () => reached());
  expect(lost()).toBe('fine');
  await wait(600_000);
  expect(fetcher).toHaveBeenCalledTimes(tries);
});
