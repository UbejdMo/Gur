import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';
import { VibrateButton } from '@/components/VibrateButton';
import { ANDROID_STILL_MS, setVibrationOn, TURN_BUZZ_MS, vibration, vibrationOn } from '@/hooks/vibration';
import { useTurnBuzz } from '@/hooks/useTurnBuzz';
import { setLanguage } from '@/i18n';

beforeEach(() => {
  localStorage.clear();
  setVibrationOn(true);
  setLanguage('en');
  jest.clearAllMocks();
});
afterEach(() => {
  jest.restoreAllMocks();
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

describe('one long buzz, like a call', () => {
  it("on an iPhone: the phone's own vibration, the one a call makes", () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    vibration.yourTurn();
    expect(Vibration.vibrate).toHaveBeenCalledTimes(1);
    expect(Vibration.vibrate).toHaveBeenCalledWith();
  });

  it('on Android: half a second, then a still moment so that it is never taken for a touch tap', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    vibration.yourTurn();
    expect(Vibration.vibrate).toHaveBeenCalledWith([0, TURN_BUZZ_MS, ANDROID_STILL_MS]);
    expect(TURN_BUZZ_MS).toBe(500);
    // More than a second in all: Android would count anything shorter as a tap.
    expect(TURN_BUZZ_MS + ANDROID_STILL_MS).toBeGreaterThan(1000);
  });

  it("in a browser that can vibrate (Android's): half a second", () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const vibrate = jest.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    try {
      vibration.yourTurn();
      expect(vibrate).toHaveBeenCalledWith(500);
      expect(Vibration.vibrate).not.toHaveBeenCalled();
    } finally {
      delete (navigator as { vibrate?: unknown }).vibrate;
    }
  });

  it("in an iPhone's browser, which lets no website vibrate: the most it allows, the tick of a switch", () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    expect('vibrate' in navigator).toBe(false);
    vibration.yourTurn();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
    expect(Vibration.vibrate).not.toHaveBeenCalled();
  });

  it('nothing at all once the switch is off', () => {
    for (const os of ['ios', 'android', 'web'] as const) {
      jest.replaceProperty(Platform, 'OS', os);
      setVibrationOn(false);
      vibration.yourTurn();
    }
    expect(Vibration.vibrate).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});

describe("Gur's vibration switch", () => {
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
