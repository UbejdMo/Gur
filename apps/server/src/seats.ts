/** What both games' servers check before a connection is given a seat (./server.ts, ./pishpirik/server.ts). */
import { LobbyError } from './lobby';

/**
 * Whether the app that asked is still there. Checking a sign-in takes a moment, and the app may
 * have been closed meanwhile. Seated then, it would count as here for good (nothing says it went
 * a second time), and the others at the table would wait out its every turn.
 */
export function assertHere(socket: { connected: boolean }): void {
  if (!socket.connected) throw new LobbyError('You are not in a lobby');
}

/** The seat this connection already has in that very lobby, or null. */
export function ownSeat(
  socket: { data: { code?: string; memberId?: string } },
  lobby: { code: string; has: (memberId: string) => boolean },
): string | null {
  const { code, memberId } = socket.data;
  return code === lobby.code && memberId && lobby.has(memberId) ? memberId : null;
}

/**
 * The seat a player had before they sat down somewhere else, by its key (`insteadOf`): given up for
 * good at once, so nobody at that table waits for them any longer. Nothing happens when it has gone
 * already, or when they are still there from another tab or device (`isHere`).
 */
export function giveUpSeat(
  lobbies: { find: (code: unknown) => { has: (memberId: string) => boolean; leave: (memberId: string) => void } },
  seat: unknown,
  isHere: (memberId: string) => boolean,
): void {
  const { code, memberId } = (typeof seat === 'object' && seat ? seat : {}) as { code?: unknown; memberId?: unknown };
  if (typeof memberId !== 'string' || isHere(memberId)) return;
  try {
    const lobby = lobbies.find(code);
    if (lobby.has(memberId)) lobby.leave(memberId);
  } catch {
    // that lobby has gone
  }
}

/**
 * The lobby of a seat somebody comes back to with the key they were given. The answer is the same
 * whether the lobby or the seat is gone, so it does not tell which codes are lobbies.
 */
export function lobbyOfSeat<T extends { has: (memberId: string) => boolean }>(
  lobbies: { find: (code: unknown) => T },
  seat: { code: string; memberId: string } | undefined,
): T {
  let lobby: T | null = null;
  try {
    lobby = lobbies.find(seat?.code);
  } catch {
    // gone: said below
  }
  if (!lobby || typeof seat?.memberId !== 'string' || !lobby.has(seat.memberId)) {
    throw new LobbyError('You are no longer in that lobby');
  }
  return lobby;
}
