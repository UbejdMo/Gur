import { useEffect, useRef } from 'react';
import { router, usePathname } from 'expo-router';
import type { LobbyState } from '@gur/server/protocol';
import type { PishpirikLobbyState } from '@gur/server/pishpirik';
import { online, pishpirikOnline } from './connection';

/** The screens the app opens on. Opened anywhere else (a reloaded table, a link with a code), it is left alone. */
const OPENING = new Set(['/', '/gur', '/pishpirik']);

/** A game that is over, or that was ended because the other player went: nothing to go back to. */
export function gurGameEnded(lobby: LobbyState | null): boolean {
  return lobby?.game?.status === 'matchOver' || lobby?.opponentLeft?.ended === true;
}

export function pishpirikGameEnded(lobby: PishpirikLobbyState | null): boolean {
  return lobby?.game?.status === 'over' || lobby?.opponentLeft?.ended === true;
}

const TABLES = [
  { connection: online, table: '/lobby', ended: () => gurGameEnded(online.get().lobby) },
  {
    connection: pishpirikOnline,
    table: '/pishpirik/lobby',
    ended: () => pishpirikGameEnded(pishpirikOnline.get().lobby),
  },
] as const;

/**
 * The app opened again (started anew, or its page reloaded on a first screen) while a seat is still
 * held for you at a table, Gur's or Pishpirik's: straight back to it, as if the app had never
 * closed. The seat waits 20 seconds for you (`AWAY_GRACE_MS` on the server). A game that has ended
 * meanwhile is left quietly: there is nothing to go back to. Used once, by the root layout.
 */
export function useBackToYourTable(): void {
  const pathname = usePathname();
  // Where the app opened, and where it is now (a player may have tapped on while the server answered).
  const opened = useRef(pathname);
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!OPENING.has(opened.current)) return;
    let gone = false;
    void (async () => {
      for (const { connection, table, ended } of TABLES) {
        if (!connection.hasSavedSession()) continue;
        if (!(await connection.resume()) || gone) continue;
        if (ended()) {
          void connection.leave();
          continue;
        }
        if (OPENING.has(here.current)) router.push(table);
        return;
      }
    })();
    return () => {
      gone = true;
    };
  }, []);
}
