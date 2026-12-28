/**
 * Whether the game server can be reached, so the screens can say so instead of leaving a player to
 * wonder. The app knocks on the server's `/health` as soon as it opens; a knock that fails means
 * there is no connection (or, once in a while, no server). Then it knocks again, by itself, until it
 * is answered. A knock not answered yet says nothing: a sleeping server takes a minute or two.
 */
import { useSyncExternalStore } from 'react';
import { serverUrl } from './config';

/** After a knock that failed, how long until the next: soon at first. */
const AGAIN_MS = [3_000, 5_000, 10_000, 15_000] as const;

let lost = false;
let failed = 0;
/** Counts the knocks, so the answer to an old one no longer matters. */
let knocks = 0;
let again: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

/** Told each time the connection is back after it was gone. */
const waiting = new Set<() => void>();

function set(next: boolean): void {
  if (next === lost) return;
  lost = next;
  for (const listener of [...listeners]) listener();
  if (!lost) for (const listener of [...waiting]) listener();
}

/** Calls `listener` each time the connection is back: what could not be fetched is asked for again. Returns a way to stop. */
export function whenBack(listener: () => void): () => void {
  waiting.add(listener);
  return () => waiting.delete(listener);
}

/** The server has just been heard from. */
export function reached(): void {
  knocks += 1;
  failed = 0;
  if (again !== null) clearTimeout(again);
  again = null;
  set(false);
}

/**
 * Asks whether the server is there. Nothing is sent but the knock, and the answer is not read
 * (`no-cors`): that there is one is enough.
 */
export function knock(): void {
  if (typeof fetch !== 'function') return;
  if (again !== null) clearTimeout(again);
  again = null;
  const mine = ++knocks;
  const nobody = () => {
    if (mine !== knocks) return;
    set(true);
    again = setTimeout(knock, AGAIN_MS[Math.min(failed, AGAIN_MS.length - 1)]);
    failed += 1;
  };
  try {
    fetch(`${serverUrl()}/health`, { mode: 'no-cors' }).then(() => mine === knocks && reached(), nobody);
  } catch {
    nobody();
  }
}

/** The connection to the server could not be made: is it the server, asleep, or is there no connection? */
export function troubled(): void {
  // Already known: it knocks by itself.
  if (!lost) knock();
}

/**
 * The first knock, as Gurik opens. It also starts waking the server (Render's free plan sleeps after
 * 15 quiet minutes), so it is usually awake by the time a player taps Play online. From then on the
 * browser's own word that the connection went, or is back, is listened to as well.
 */
export function wakeServer(): void {
  knock();
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  window.addEventListener('online', knock);
  window.addEventListener('offline', knock);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether there is no connection right now, as far as the app knows. */
export function useNoConnection(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => lost,
    () => false,
  );
}
