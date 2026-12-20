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
