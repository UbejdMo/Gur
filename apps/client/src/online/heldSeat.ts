import { useEffect, useState } from 'react';
import type { SeatPeek } from './connection';

/** Either game's connection, as far as a seat saved from an earlier visit goes. */
type SavedSeat = {
  hasSavedSession(): boolean;
  peekSaved(): Promise<SeatPeek>;
};

/** What a screen before the table shows for a seat saved from an earlier visit. */
export type HeldSeat = {
  /** Offer "Go back to your game". */
  held: boolean;
  /** The seconds the seat still waits as if you never went, shown on the button; null: no countdown. */
  seconds: number | null;
};

/** With no countdown, the server is asked again this often, so the button goes when the seat does. */
export const HELD_SEAT_POLL_MS = 10_000;

/**
 * Whether to offer "Go back to your game" on a screen before the table, in Gur or Pishpirik:
 * a seat is saved from an earlier visit (the app closed, the page reloaded) and the server still
 * holds it, its game still on. The player chooses whether to go back: nothing takes them there
 * by itself. It shows at once while the server is asked, and goes when the seat has gone or its
 * game is over (forgotten then: nothing to go back to).
 *
 * For the 20 seconds after their app went away, the seat waits as if they never went, and the
 * button counts them down. When they are over the server is asked again (the seat may still be
 * theirs: the game plays their turns, or the other player is choosing), and every 10 seconds after.
 */
export function useHeldSeat(connection: SavedSeat): HeldSeat {
  const [held, setHeld] = useState(() => connection.hasSavedSession());
  // When the countdown ends, on this device's clock, and the time it was last looked at.
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!connection.hasSavedSession()) return;
    let left = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      void connection.peekSaved().then((seat) => {
        if (left) return;
        if (seat.state === 'gone') {
          setHeld(false);
          setUntil(null);
          return;
        }
        // No answer (or a server from before this question): the plain button, nothing to count.
        if (seat.state === 'unknown') return;
        const waits = typeof seat.waitsMs === 'number' && seat.waitsMs > 0 ? seat.waitsMs : null;
        const asked = Date.now();
        setNow(asked);
        setUntil(waits === null ? null : asked + waits);
        again = setTimeout(ask, waits === null ? HELD_SEAT_POLL_MS : waits + 500);
      });
    };
    ask();
    return () => {
      left = true;
      if (again !== undefined) clearTimeout(again);
    };
  }, [connection]);

  // The countdown moves on each whole second, and stops at the end.
  useEffect(() => {
    if (until === null) return;
    let every: ReturnType<typeof setInterval> | undefined;
    const look = () => {
      const at = Date.now();
      setNow(at);
      if (at >= until && every !== undefined) clearInterval(every);
    };
    const first = setTimeout(
      () => {
        look();
        if (Date.now() < until) every = setInterval(look, 1000);
      },
      (until - Date.now()) % 1000 || 1000,
    );
    return () => {
      clearTimeout(first);
      if (every !== undefined) clearInterval(every);
    };
  }, [until]);

  const seconds = held && until !== null && until > now ? Math.ceil((until - now) / 1000) : null;
  return { held, seconds };
}
