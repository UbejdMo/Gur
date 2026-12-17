import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';
import { vibrationOn } from '@/hooks/vibration';
import cardSound from '../../assets/sounds/card.wav';
import dealSound from '../../assets/sounds/deal.wav';
import pishpirikSound from '../../assets/sounds/pishpirik.wav';
import takeSound from '../../assets/sounds/take.wav';
import winSound from '../../assets/sounds/win.wav';

/**
 * The table's sounds and the phone's taps. The sounds are made by `scripts/make-sounds.py`
 * (no recordings). Each has its own switch at the table, remembered on this device: the speaker
 * for the sounds, and the phone for the vibration (the same setting as Gur's, `src/hooks/vibration.ts`,
 * which also gives the long buzz when your turn comes). Like a phone on silent, a muted table still vibrates.
 */
export type Sound = 'card' | 'take' | 'pishpirik' | 'deal' | 'win';
/** light: your card lands; medium: your side takes the pile; success: your side's pishpirik. */
export type Buzz = 'light' | 'medium' | 'success';

const FILES: Record<Sound, number> = {
  card: cardSound,
  take: takeSound,
  pishpirik: pishpirikSound,
  deal: dealSound,
  win: winSound,
};

const KEY = 'pishpirik.sound';

function loadOn(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

let on = loadOn();
const listeners = new Set<() => void>();

/** Whether the sounds are on (they are, until the player turns them off). */
export function soundOn(): boolean {
  return on;
}

export function setSoundOn(next: boolean): void {
  on = next;
  try {
    globalThis.localStorage?.setItem(KEY, next ? 'on' : 'off');
  } catch {
    // Not remembered this time.
  }
  for (const listener of listeners) listener();
}

/** The speaker button's state, kept in step on every screen. */
export function useSoundOn(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => on,
    () => on,
  );
}

// One player per sound, made the first time it is needed and kept: they are a few kilobytes.
const players = new Map<Sound, AudioPlayer>();
let modeSet = false;

function player(sound: Sound): AudioPlayer {
  let p = players.get(sound);
  if (!p) {
    if (!modeSet) {
      modeSet = true;
      // Mixed with the player's own music, never stopping it; the phone's silent switch is respected.
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    p = createAudioPlayer(FILES[sound]);
    players.set(sound, p);
  }
  return p;
}

/** The sounds and the taps, in one object so tests can watch them. */
export const feel = {
  play(sound: Sound): void {
    if (!on) return;
    try {
      const p = player(sound);
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // A sound that cannot play (a browser that blocks it before a tap) is skipped, never an error.
    }
  },
  buzz(kind: Buzz): void {
    if (!vibrationOn()) return;
    const done =
      kind === 'success'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(
            kind === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium,
          );
    // iPhone browsers cannot vibrate: nothing happens there.
    done.catch(() => {});
  },
};
