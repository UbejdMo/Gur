import type { PublicLength } from '@gur/server/pishpirik';

/**
 * Pishpirik's Play online choice, remembered on this device: a short game (one round) or a game
 * to 121. Players are only matched with players who made the same choice.
 */
const KEY = 'pishpirik.online';

export function loadOnlineLength(): PublicLength {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as { length?: unknown } | null;
    return saved?.length === 'full' ? 'full' : 'short';
  } catch {
    // Storage can be blocked (private browsing): a short game, as before there was a choice.
    return 'short';
  }
}

export function saveOnlineLength(length: PublicLength): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ length }));
  } catch {
    // Not remembered this time.
  }
}
