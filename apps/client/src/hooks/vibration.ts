import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';
import { Platform, Vibration } from 'react-native';

/**
 * The phone's vibration, in both games: one long buzz when your turn comes (`useTurnBuzz`), like
 * one ring of a phone call, and at Pishpirik's table a light tap for your own plays (`feel.buzz`).
 * One switch turns it off for both (`VibrateButton` at Gur's table, `VibrationButton` at
 * Pishpirik's); the choice is remembered on this device. It is apart from Pishpirik's sound: like
 * a phone on silent, a muted table still vibrates.
 *
 * Where it buzzes:
 * - the apps on iPhone and Android, also on silent (an iPhone as its Haptics setting says, which
 *   plays them in silent mode unless the player changed it);
 * - browsers on Android, but not while the phone is set to Silent (the browser's own rule; Vibrate
 *   mode is fine);
 * - never in an iPhone browser: Apple lets no website vibrate the phone. The most one can do is
 *   the tiny tick of a switch, and only just after a tap on the screen, so that is tried there.
 * A computer has nothing to vibrate.
 */
// The name is from when only Gur vibrated: kept, so a player's choice stays.
const KEY = 'gur.vibrate';

/** How long the buzz on your turn lasts: about one ring of a call. An iPhone's own buzz is fixed at about 0.4 s. */
export const TURN_BUZZ_MS = 500;
/**
 * Android treats a vibration of less than a second as a touch tap, which its "touch feedback"
 * setting can switch off. A still moment after the buzz makes it a vibration of its own, which
 * plays on silent too.
 */
export const ANDROID_STILL_MS = 600;

function loadOn(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

let on = loadOn();
const listeners = new Set<() => void>();

/** Whether the phone vibrates (it does, until the player turns it off). */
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

/** The switch's state, kept in step on every screen and in both games. */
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
    if (Platform.OS === 'ios') {
      // The iPhone's own vibration, the one a call makes.
      Vibration.vibrate();
    } else if (Platform.OS === 'android') {
      Vibration.vibrate([0, TURN_BUZZ_MS, ANDROID_STILL_MS]);
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(TURN_BUZZ_MS);
    } else {
      // An iPhone browser (or a computer, where nothing happens): the switch's tick, if it is allowed.
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
  },
};
