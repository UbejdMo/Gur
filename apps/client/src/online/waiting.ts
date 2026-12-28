import { useEffect, useState } from 'react';
import { useT } from '@/i18n';
import { useNoConnection } from './reach';

/** An answer that takes longer than this is most likely the free server waking up: then the screen says so. */
const SLOW_MS = 4_000;

/**
 * What to tell a player who waits for the game server: that there is no connection, or that the
 * server is waking when it takes long; null while there is nothing to say.
 */
export function useWaiting(busy: boolean): string | null {
  const t = useT();
  const lost = useNoConnection();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);
  if (!busy) return null;
  return lost ? t.common.goesOn : slow ? t.common.waking : null;
}
