import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';

/**
 * Gur's vibration: one buzz when your turn comes (`useTurnBuzz`). Players turn it off with the
 * button at the table; the choice is remembered on this device. Phones vibrate, and so do
 * Android browsers; a computer has nothing to vibrate, so nothing happens there.
 */
const KEY = 'gur.vibrate';

function loadOn(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

let on = loadOn();
const listeners = new Set<() => void>();

/** Whether the phone vibrates on your turn (it does, until the player turns it off). */
export function vibrationOn(): boolean {
  return on;
}

export function setVibrationOn(next: boolean): void {
  on = next;
  try {
    globalThis.localStorage?.setItem(KEY, next ? 'on' : 'off');
  } catch {
    // Not remembered this time.
  }
  for (const listener of listeners) listener();
}

/** The switch's state, kept in step on every screen. */
export function useVibrationOn(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => on,
    () => on,
  );
}

/** The buzz itself, in one object so tests can watch it. */
export const vibration = {
  yourTurn(): void {
    if (!on) return;
    // Two short pulses, unlike anything else in the game.
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
};
