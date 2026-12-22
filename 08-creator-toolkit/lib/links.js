// Link-in-bio rules, kept apart from the page so they can be tested.
// Reviews of link pages complain about walls of links, so the list is capped: one pinned
// link at the top, then up to `maxLinks`, and the rest fold under "More". Links can also
// be scheduled with "start" / "end" dates (a launch, a sale, a live stream).

export const DEFAULT_MAX = 6;

const parse = (d) => (d ? Date.parse(d) : NaN);

/** Is this link live at `now`? Missing or unreadable dates don't limit it. */
export function isLive(link, now = Date.now()) {
  const start = parse(link.start), end = parse(link.end);
  if (!Number.isNaN(start) && now < start) return false;
  if (!Number.isNaN(end) && now >= end) return false;
  return true;
}

/**
 * @param {Array<{label:string,url:string,note?:string,pinned?:boolean,start?:string,end?:string}>} links in display order
 * @returns {{ pinned: object|null, visible: object[], more: object[] }}
 */
export function arrangeLinks(links, { maxLinks = DEFAULT_MAX, now = Date.now() } = {}) {
  const live = links.filter((l) => l && typeof l.url === 'string' && /^https:\/\//.test(l.url) && isLive(l, now));
  const pinned = live.find((l) => l.pinned) || null; // only the first pinned link is pinned
  const rest = live.filter((l) => l !== pinned);
  const cap = Math.max(1, Math.floor(Number(maxLinks) || DEFAULT_MAX));
  return { pinned, visible: rest.slice(0, cap), more: rest.slice(cap) };
}
