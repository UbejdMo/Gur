import { useSyncExternalStore } from 'react';

/**
 * The name a guest plays under, in both games: typed once, on the first screens (`GuestPanel`) or
 * before a game, and kept on the device. A signed-in player goes by the name on their profile.
 */
export const MAX_NAME = 16;
export const NAME_KEY = 'gur.name';

/**
 * A name as everybody will see it: letters and digits of any alphabet, spaces and . _ ' - , at most
 * MAX_NAME of them. The game server does the same (`cleanName` in apps/server/src/lobby.ts) and has
 * the last word; doing it here too shows a player what they get. '' when nothing is left.
 */
export function cleanName(raw: string): string {
  const allowed = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...allowed].slice(0, MAX_NAME).join('').trim();
}

const listeners = new Set<() => void>();

/** The name kept on this device, or ''. */
export function guestName(): string {
  try {
    return cleanName(globalThis.localStorage?.getItem(NAME_KEY) ?? '');
  } catch {
    return '';
  }
}

/** Keeps a name (cleaned) for the next game. Answers what was kept; '' keeps nothing and changes nothing. */
export function setGuestName(raw: string): string {
  const name = cleanName(raw);
  if (!name) return '';
  try {
    globalThis.localStorage?.setItem(NAME_KEY, name);
  } catch {
    // Not remembered (storage blocked): typed again the next time.
  }
  for (const listener of [...listeners]) listener();
  return name;
}

/** The guest's name; the component draws again when it changes. */
export function useGuestName(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    guestName,
    guestName,
  );
}
