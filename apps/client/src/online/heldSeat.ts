import { useEffect, useState, useSyncExternalStore } from 'react';
import type { SeatPeek } from './connection';

/** Either game's connection, as far as a seat you went from goes. */
export type SavedSeat = {
  subscribe(listener: () => void): () => void;
  get(): { lobby: unknown };
  hasSavedSession(): boolean;
  peekSaved(): Promise<SeatPeek>;
};

/** What a screen before the table shows for a seat you went from. */
export type HeldSeat = {
  /** Offer "Go back to your game". */
  held: boolean;
  /** The server has said that the seat is there; until it has, the offer is only a guess. */
  sure: boolean;
  /** The seconds the seat still waits as if you never went, shown on the button; null: no countdown. */
  seconds: number | null;
};

/** With no countdown, the server is asked again this often, so the button goes when the seat does. */
export const HELD_SEAT_POLL_MS = 10_000;

/**
 * Whether to offer "Go back to your game" on a screen before the table, in Gur or Pishpirik: you
 * went from the table (the app closed, the page reloaded, or Leave in the middle of a game), the key
 * to your seat is kept, and the server still holds it, its game still on. The player chooses whether
 * to go back: nothing takes them there by itself. It shows at once while the server is asked, and
 * goes when the seat has gone or its game is over (forgotten then: nothing to go back to).
 *
 * A screen may have been there since before the game (going back in a browser shows it again), so
 * this follows the connection: it starts whenever there is a seat to go back to, and stops while you
 * are at the table.
 *
 * For the 30 seconds after you went, the seat waits as if you never did, and the button counts them
 * down. When they are over the server is asked again (after Leave the seat has gone then; after a lost
 * connection it may still be yours: the game plays your turns, or the other player is choosing), and
 * every 10 seconds after.
 */
export function useHeldSeat(line: SavedSeat): HeldSeat {
  const toGoBackTo = () => line.get().lobby === null && line.hasSavedSession();
  const saved = useSyncExternalStore(line.subscribe, toGoBackTo, toGoBackTo);
  // What the server last said of it: null until it has. `until`: when the countdown ends, on this device's clock.
  const [answer, setAnswer] = useState<{ held: boolean; until: number | null } | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!saved) return;
    let left = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      void line.peekSaved().then((seat) => {
        if (left) return;
        if (seat.state === 'gone') return setAnswer({ held: false, until: null });
        const waits = typeof seat.waitsMs === 'number' && seat.waitsMs > 0 ? seat.waitsMs : null;
        if (seat.state === 'held') {
          const asked = Date.now();
          setNow(asked);
          setAnswer({ held: true, until: waits === null ? null : asked + waits });
        }
        // No answer ('unknown'): the button stays as it is, and the server is asked again as well.
        again = setTimeout(ask, waits === null ? HELD_SEAT_POLL_MS : waits + 500);
      });
    };
    ask();
    return () => {
      left = true;
      clearTimeout(again);
      setAnswer(null); // back at the table, or another seat: what was said is about the one before
    };
  }, [line, saved]);

  // The countdown moves on each whole second, and stops at the end.
  const until = answer?.until ?? null;
  useEffect(() => {
    if (until === null) return;
    let every: ReturnType<typeof setInterval> | undefined;
    const look = () => {
      const at = Date.now();
      setNow(at);
      if (at >= until) clearInterval(every);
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
      clearInterval(every);
    };
  }, [until]);

  const held = saved && answer?.held !== false;
  return {
    held,
    sure: held && answer !== null,
    seconds: held && until !== null && until > now ? Math.ceil((until - now) / 1000) : null,
  };
}
