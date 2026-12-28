import { Platform } from 'react-native';

/**
 * On the web, lets the browser keep a copy of the game (public/sw.js), so that it opens with a bad
 * connection, or without one. Asked for once the game runs and the first page is in, so it never
 * takes anything away from the first visit. The phone app has the game on the phone already.
 */
export function keepOfflineCopy(): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !('serviceWorker' in navigator)) return;
  // The game's own address, from the address of its code: https://…/Gur/_expo/static/js/web/index-….js.
  // The development server's code has another one, and there every change must show at once.
  const code = document.querySelector<HTMLScriptElement>('script[src*="/_expo/static/js/"]')?.src;
  if (!code) return;
  const game = code.slice(0, code.indexOf('_expo/static/js/'));
  const register = () => {
    // Refused in a private window, or on a page without https: then there is simply no copy.
    navigator.serviceWorker.register(`${game}sw.js`, { scope: game }).catch(() => undefined);
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
