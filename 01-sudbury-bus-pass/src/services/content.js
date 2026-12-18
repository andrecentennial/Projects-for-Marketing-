import bundled from '../content/content.json';
import { normalizeContent, pickNewest } from '../lib/content.js';

// The website's content.json is the single source of truth. Edit it on GitHub and
// the site and this app both update; run `python3 tools/sync_content.py` to refresh
// the offline copy that ships inside the app.
export const LIVE_URL = 'https://andrecentennial.github.io/Projects-for-Marketing-/01-sudbury-bus-pass/website/content.json';

export const BUNDLED = normalizeContent(bundled);

export async function loadContent({ timeoutMs = 4000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(LIVE_URL, { signal: ctrl.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!res.ok) throw new Error(String(res.status));
    return pickNewest(BUNDLED, normalizeContent(await res.json()));
  } catch {
    return BUNDLED; // offline or site not live yet: show the copy that shipped with the app
  } finally {
    clearTimeout(timer);
  }
}
