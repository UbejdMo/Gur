import { useEffect, useState } from 'react';

/** Either game's connection, as far as a seat saved from an earlier visit goes. */
type SavedSeat = {
  hasSavedSession(): boolean;
  peekSaved(): Promise<'held' | 'gone' | 'unknown'>;
};

/**
 * Whether to offer "Go back to your game" on a screen before the table, in Gur or Pishpirik:
 * a seat is saved from an earlier visit (the app closed, the page reloaded) and the server still
 * holds it, its game still on. The player chooses whether to go back: nothing takes them there
 * by itself. It shows at once while the server is asked, and goes when the seat has gone or its
 * game is over (forgotten then: nothing to go back to).
 */
export function useHeldSeat(connection: SavedSeat): boolean {
  const [held, setHeld] = useState(() => connection.hasSavedSession());
  useEffect(() => {
    if (!connection.hasSavedSession()) return;
    let left = false;
    void connection.peekSaved().then((seat) => {
      if (!left && seat === 'gone') setHeld(false);
    });
    return () => {
      left = true;
    };
  }, [connection]);
  return held;
}
