import { useEffect, useRef } from 'react';

/**
 * The phone's signal that your turn has come: `buzz` is called each time `yourTurn` turns true,
 * also when a table opens on your turn (a game that starts with you, a public table that filled
 * while you looked away). It is not called again while the turn lasts. Both games use it, each
 * with its own switch.
 */
export function useTurnBuzz(yourTurn: boolean, buzz: () => void): void {
  const before = useRef(false);
  useEffect(() => {
    if (yourTurn && !before.current) buzz();
    before.current = yourTurn;
  }, [yourTurn]); // eslint-disable-line react-hooks/exhaustive-deps
}
