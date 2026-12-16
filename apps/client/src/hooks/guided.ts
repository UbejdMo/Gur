import { useSyncExternalStore } from 'react';

/**
 * The guided first game of each game: whether to offer it on the game's first screen. It is
 * offered until the player finishes or skips it, and never to someone who has played that game
 * on this device before (their bots or online settings are remembered). Kept on the device.
 */
export type GuidedGame = 'gur' | 'pishpirik';

const DONE = (game: GuidedGame) => `${game}.guided`;
/** What a player who has played before leaves behind on this device. */
const PLAYED: Record<GuidedGame, readonly string[]> = {
  gur: ['gur.bots', 'gur.online'],
  pishpirik: ['gur.pishpirik.bots', 'pishpirik.online', 'pishpirik.plis'],
};

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Offer the guided game: not finished or skipped yet, and no sign of an earlier game here. */
export function offerGuided(game: GuidedGame): boolean {
  if (read(DONE(game)) === 'done') return false;
  return !PLAYED[game].some((key) => read(key) !== null);
}

const listeners = new Set<() => void>();

/** The guided game was finished or skipped: it is not offered again (the rulebook still has it). */
export function guidedDone(game: GuidedGame): void {
  try {
    globalThis.localStorage?.setItem(DONE(game), 'done');
  } catch {
    // Not remembered this time: it is offered once more.
  }
  for (const listener of [...listeners]) listener();
}

/** Whether to offer the guided game, kept in step on every screen (a screen further back too). */
export function useOfferGuided(game: GuidedGame): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => offerGuided(game),
    () => offerGuided(game),
  );
}
