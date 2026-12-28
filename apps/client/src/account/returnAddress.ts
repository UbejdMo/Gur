/**
 * Where Google sends a player back to after signing in on the web: this page (with its query
 * when asked, so the shop keeps a design it was showing). A phone app has no page: a phone's
 * `window` has no `location`, so there it is '' and the sign-in comes back to the app itself
 * (`supabaseBackend`'s phone sign-in).
 */
export function returnAddress(keepQuery = false): string {
  const location = typeof window === 'undefined' ? undefined : window.location;
  if (!location) return '';
  return location.origin + location.pathname + (keepQuery ? location.search : '');
}

/**
 * What a trip to Google left in the address of the page: a one-time code to sign in with ('code'),
 * the news that the player said no ('cancelled'), or that it did not work ('failed'). Null on any
 * other page.
 */
export function signInAnswer(): 'code' | 'cancelled' | 'failed' | null {
  const location = typeof window === 'undefined' ? undefined : window.location;
  if (!location) return null;
  const query = new URLSearchParams(location.search);
  const error = query.get('error') ?? new URLSearchParams(location.hash.slice(1)).get('error');
  if (error) return error === 'access_denied' ? 'cancelled' : 'failed';
  return query.has('code') ? 'code' : null;
}
