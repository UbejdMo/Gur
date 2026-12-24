import { useEffect, useState } from 'react';

/** An answer that takes longer than this is most likely the free server waking up: then the screen says so. */
const SLOW_MS = 4_000;

/** Whether something asked of the game server is taking long. */
export function useSlow(busy: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);
  return slow;
}
