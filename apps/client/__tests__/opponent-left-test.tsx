import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as safeArea from 'react-native-safe-area-context';
import type { MemberView } from '@gur/server/protocol';
import { AwayNotice, OpponentLeftOverlay } from '@/components/OpponentLeft';

const member = (name: string, more: Partial<MemberView> = {}): MemberView => ({
  name,
  bot: false,
  connected: true,
  host: false,
  avatarUrl: null,
  publicId: null,
  chatId: `chat-${name}`,
  ...more,
});

describe('a player whose app went away', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows how long their seat still waits for them, counting down; nothing for yourself or nobody', async () => {
    const now = Date.now();
    const members = [member('Ana'), member('Ben', { connected: false, awayUntil: now + 17_000 })];
    const { rerender } = await render(<AwayNotice members={members} you={0} clockOffset={0} />);
    await act(async () => jest.advanceTimersByTime(300));
    expect(screen.getByTestId('away-notice')).toHaveTextContent('Ben is away. Their seat waits 17 s.');
    await act(async () => jest.advanceTimersByTime(5_000));
    expect(screen.getByTestId('away-notice')).toHaveTextContent(/waits 12 s/);
    // you are not told about yourself, and a player who is back takes the notice away
    await rerender(<AwayNotice members={members} you={1} clockOffset={0} />);
    expect(screen.queryByTestId('away-notice')).toBeNull();
    await rerender(<AwayNotice members={[member('Ana'), member('Ben')]} you={0} clockOffset={0} />);
    expect(screen.queryByTestId('away-notice')).toBeNull();
  });

  it("says so clear of a phone's island, and between the buttons in the table's corners", async () => {
    const insets = jest
      .spyOn(safeArea, 'useSafeAreaInsets')
      .mockReturnValue({ top: 59, bottom: 34, left: 3, right: 0 });
    const members = [member('Ana'), member('Ben', { connected: false, awayUntil: Date.now() + 17_000 })];
    await render(<AwayNotice members={members} you={0} clockOffset={0} />);
    await act(async () => jest.advanceTimersByTime(300));
    expect(screen.getByTestId('away-notice').parent).toHaveStyle({ top: 67, left: 57, right: 54 });
    insets.mockRestore();
  });
});

describe('the other player of a 1v1 has gone', () => {
  it('asks: end the game and win, or play on with a bot', async () => {
    const onChoose = jest.fn();
    const asked = (forGood: boolean) => (
      <OpponentLeftOverlay
        left={{ name: 'Ben', chatId: 'chat-Ben', ended: false, forGood }}
        onChoose={onChoose}
        onLeave={jest.fn()}
        leaveLabel="Leave"
      />
    );
    const { rerender } = await render(asked(false));
    expect(screen.getByRole('header', { name: 'Ben has left the game' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'End the game and win' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Play on with a bot' }));
    expect(onChoose.mock.calls).toEqual([['end'], ['bot']]);
    // whose app went away may still come back; who pressed Leave and did not come back in time cannot
    expect(screen.getByText(/If they come back first, the game goes on/)).toBeOnTheScreen();
    await rerender(asked(true));
    expect(screen.queryByText(/come back/)).toBeNull();
    expect(screen.getByText(/End the game and take the win/)).toBeOnTheScreen();
  });

  it('once ended: you win, then back to the table or leave', async () => {
    const back = jest.fn();
    const onLeave = jest.fn();
    await render(
      <OpponentLeftOverlay
        left={{ name: 'Ben', chatId: 'chat-Ben', ended: true }}
        onChoose={jest.fn()}
        primary={{ label: 'Back to the lobby', onPress: back }}
        onLeave={onLeave}
        leaveLabel="Leave"
      />,
    );
    expect(screen.getByRole('header', { name: 'You win! Ben left the game.' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Play on with a bot' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the lobby' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
    expect(back).toHaveBeenCalled();
    expect(onLeave).toHaveBeenCalled();
  });
});
