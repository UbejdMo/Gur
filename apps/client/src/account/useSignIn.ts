import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { account } from '@/account';
import { strings } from '@/i18n';
import { returnAddress } from './returnAddress';

/** How long the browser may take to leave for Google before the button works again. */
const LEAVING_MS = 10_000;

/**
 * A "Sign in with Google" button: what it does, whether it is busy, and what went wrong, in words.
 * One tap is one sign-in, however often it is tapped. On the web the button stays busy until the
 * browser has left for Google's page; a player who comes back from there with Back, without having
 * signed in, finds it ready again. `keepQuery` comes back to this very page (`returnAddress`).
 */
export function useSignIn(keepQuery = false): { busy: boolean; problem: string | null; signIn: () => Promise<void> } {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const under = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ready = () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      under.current = false;
      setBusy(false);
    };
    // Back from Google: the browser shows this page as it was left, in the middle of leaving.
    const back = (event: { persisted?: boolean }) => event.persisted && ready();
    if (Platform.OS === 'web') window.addEventListener('pageshow', back);
    return () => {
      if (Platform.OS === 'web') window.removeEventListener('pageshow', back);
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  const signIn = async () => {
    if (under.current) return;
    // Google's page would not open either: better said here than on a page of the browser's.
    if (Platform.OS === 'web' && navigator.onLine === false) return setProblem(strings().common.noInternet);
    under.current = true;
    setProblem(null);
    setBusy(true);
    const wrong = await account.signIn(returnAddress(keepQuery));
    setProblem(wrong);
    const done = () => {
      under.current = false;
      setBusy(false);
    };
    if (wrong || Platform.OS !== 'web') done();
    else timer.current = setTimeout(done, LEAVING_MS);
  };
  return { busy, problem, signIn };
}
