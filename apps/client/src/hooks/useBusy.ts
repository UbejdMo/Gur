import { useCallback, useRef, useState } from 'react';

/**
 * One thing at a time. `run(what, act)` does `act`, and `busy` says what is under way; until it is
 * done, another tap on that button, or on one beside it, does nothing.
 *
 * Drawing a button as disabled is not enough by itself: it is drawn after the tap that made it busy,
 * and the second tap of a double tap can be there already.
 */
export function useBusy<What extends string = string>(): {
  busy: What | null;
  run: (what: What, act: () => Promise<unknown>) => Promise<void>;
} {
  const [busy, setBusy] = useState<What | null>(null);
  const under = useRef(false);
  const run = useCallback(async (what: What, act: () => Promise<unknown>) => {
    if (under.current) return;
    under.current = true;
    setBusy(what);
    try {
      await act();
    } finally {
      under.current = false;
      setBusy(null);
    }
  }, []);
  return { busy, run };
}
