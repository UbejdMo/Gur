import { act, render, renderHook, screen } from '@testing-library/react-native';
import { FRESH_MS, FreshCover, ScreenCover } from '@/components/FreshCover';
import { useBusy } from '@/hooks/useBusy';

// One tap is one tap, however often a finger comes down.

describe('a button that does something', () => {
  it('does it once until it is done, however fast it is tapped, and so do its neighbours', async () => {
    let done: () => void = () => {};
    const pay = jest.fn(
      (_what: string) =>
        new Promise<void>((resolve) => {
          done = resolve;
        }),
    );
    const { result } = await renderHook(() => useBusy<'pay' | 'other'>());
    const { run } = result.current;
    // all three taps are there before the button could be drawn as busy
    await act(async () => {
      void run('pay', () => pay('pay'));
      void run('pay', () => pay('pay'));
      void run('other', () => pay('other'));
    });
    expect(pay.mock.calls).toEqual([['pay']]);
    expect(result.current.busy).toBe('pay');
    await act(async () => void run('pay', () => pay('pay')));
    expect(pay).toHaveBeenCalledTimes(1);

    await act(async () => done());
    expect(result.current.busy).toBeNull();
    await act(async () => void run('other', () => pay('other')));
    expect(pay.mock.calls).toEqual([['pay'], ['other']]);
    await act(async () => done());
  });

  it('works again after something went wrong', async () => {
    const { result } = await renderHook(() => useBusy());
    await act(async () => {
      await expect(result.current.run('pay', () => Promise.reject(new Error('broken')))).rejects.toThrow('broken');
    });
    expect(result.current.busy).toBeNull();
    const pay = jest.fn(() => Promise.resolve());
    await act(() => result.current.run('pay', pay));
    expect(pay).toHaveBeenCalledTimes(1);
  });
});

it('what has just appeared does not mind the finger for a moment', async () => {
  jest.useFakeTimers();
  try {
    await render(<FreshCover />);
    expect(screen.toJSON()).not.toBeNull();
    await act(() => jest.advanceTimersByTime(FRESH_MS - 10));
    expect(screen.toJSON()).not.toBeNull();
    await act(() => jest.advanceTimersByTime(10));
    expect(screen.toJSON()).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it('nor does what was under something that a tap has just closed', async () => {
  jest.useFakeTimers();
  try {
    const app = (open: 'panel' | 'invite' | null) => (
      <>
        {open === 'panel' && <FreshCover />}
        {open === 'invite' && <FreshCover goesByItself />}
        <ScreenCover />
      </>
    );
    const { rerender } = await render(app('panel'));
    await act(() => jest.advanceTimersByTime(FRESH_MS));
    expect(screen.toJSON()).toBeNull();
    // closed: the screen under it is covered, for as long as a double tap takes, each time
    for (let twice = 0; twice < 2; twice += 1) {
      await rerender(app(null));
      expect(screen.toJSON()).not.toBeNull();
      await act(() => jest.advanceTimersByTime(FRESH_MS));
      expect(screen.toJSON()).toBeNull();
      await rerender(app('panel'));
      await act(() => jest.advanceTimersByTime(FRESH_MS));
    }
    // what goes by itself, in the middle of a game, leaves the player's fingers alone
    await rerender(app('invite'));
    await act(() => jest.advanceTimersByTime(FRESH_MS));
    await rerender(app(null));
    expect(screen.toJSON()).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
