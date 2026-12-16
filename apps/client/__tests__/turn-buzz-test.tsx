import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { VibrateButton } from '@/components/VibrateButton';
import { setVibrationOn, vibration, vibrationOn } from '@/game/vibration';
import { useTurnBuzz } from '@/hooks/useTurnBuzz';
import { setLanguage } from '@/i18n';

beforeEach(() => {
  localStorage.clear();
  setVibrationOn(true);
  setLanguage('en');
  jest.clearAllMocks();
});

describe('the buzz when your turn comes', () => {
  it('buzzes once when your turn comes, not again while it lasts, and again on your next turn', async () => {
    const buzz = jest.fn();
    const { rerender } = await renderHook(({ yours }: { yours: boolean }) => useTurnBuzz(yours, buzz), {
      initialProps: { yours: false },
    });
    expect(buzz).not.toHaveBeenCalled();
    await rerender({ yours: true });
    expect(buzz).toHaveBeenCalledTimes(1);
    // Drawing and then discarding: still the same turn.
    await rerender({ yours: true });
    expect(buzz).toHaveBeenCalledTimes(1);
    await rerender({ yours: false });
    expect(buzz).toHaveBeenCalledTimes(1);
    await rerender({ yours: true });
    expect(buzz).toHaveBeenCalledTimes(2);
  });

  it('buzzes when a table opens on your turn (a game that starts with you)', async () => {
    const buzz = jest.fn();
    await renderHook(() => useTurnBuzz(true, buzz));
    expect(buzz).toHaveBeenCalledTimes(1);
  });
});

describe("Gur's vibration switch", () => {
  it('vibrates with two short pulses while on, and not at all once turned off', () => {
    vibration.yourTurn();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
    jest.clearAllMocks();
    setVibrationOn(false);
    vibration.yourTurn();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('the button at the table turns it off and on, and the choice is remembered on this device', async () => {
    await render(<VibrateButton />);
    const button = screen.getByRole('switch', { name: 'Vibrate when your turn comes' });
    expect(button.props.accessibilityState).toEqual({ checked: true });
    await fireEvent.press(button);
    expect(vibrationOn()).toBe(false);
    expect(localStorage.getItem('gur.vibrate')).toBe('off');
    expect(screen.getByRole('switch', { name: 'Vibrate when your turn comes' }).props.accessibilityState).toEqual({
      checked: false,
    });
    await fireEvent.press(screen.getByRole('switch', { name: 'Vibrate when your turn comes' }));
    expect(vibrationOn()).toBe(true);
    expect(localStorage.getItem('gur.vibrate')).toBe('on');
  });
});
