/** The game server used when nothing else is set: the one that runs for the public web game. */
export const DEFAULT_SERVER = 'https://gur-server.onrender.com';

/**
 * Where the game server is. A build can point somewhere else with EXPO_PUBLIC_SERVER_URL
 * (a server on your own computer is http://localhost:3001). The browser tests set
 * `__GUR_SERVER__` on the page before the app loads, to use the server they started.
 */
/**
 * Starts waking the game server as soon as Gurik opens, so it is usually awake by the time a
 * player taps Play online or Play with friends. Nothing is sent but a knock on `/health`, and
 * the answer is not read (`no-cors`): on a quiet day it only starts the minute of waking early.
 */
export function wakeServer(): void {
  if (typeof fetch !== 'function') return;
  try {
    fetch(`${serverUrl()}/health`, { mode: 'no-cors' }).catch(() => {});
  } catch {
    // Not this time: the first request will wake it.
  }
}

export function serverUrl(): string {
  const override = (globalThis as { __GUR_SERVER__?: unknown }).__GUR_SERVER__;
  if (typeof override === 'string' && override) return override;
  return process.env.EXPO_PUBLIC_SERVER_URL || DEFAULT_SERVER;
}
