/**
 * The application used hash-based routing (`/#/about`) until it switched to path-based routing (`/about`).
 * Rewrites a legacy hash URL into its path equivalent before the router starts, so that links already
 * shared or bookmarked keep working. Plain anchors (`#section`) are left untouched.
 */
export function redirectLegacyHashUrl(location: Location = window.location, history: History = window.history): void {
  if (!location.hash.startsWith('#/')) {
    return;
  }
  // Collapse leading slashes ("#//survey" was produced by an old iframe redirect) so the URL can't point to another host
  const legacyUrl = new URL(location.hash.substring(1).replace(/^\/+/, '/'), location.origin);
  // Keep a query string placed before the hash (e.g. /?lang=fr#/about) when the hash route has none
  if (!legacyUrl.search && location.search) {
    legacyUrl.search = location.search;
  }
  history.replaceState(history.state, '', `${legacyUrl.pathname}${legacyUrl.search}${legacyUrl.hash}`);
}
