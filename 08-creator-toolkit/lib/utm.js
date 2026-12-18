// Tag links so the Growth tracker (and any analytics) can tell which post sent a visitor.
export function withUtm(url, { source, medium = 'social', campaign, content } = {}) {
  const u = new URL(url);
  if (source) u.searchParams.set('utm_source', source);
  if (medium) u.searchParams.set('utm_medium', medium);
  if (campaign) u.searchParams.set('utm_campaign', campaign);
  if (content) u.searchParams.set('utm_content', content);
  return u.toString();
}

// Carry utm_* from the current page onto an outgoing link (used by the Link hub).
export function carryUtm(fromSearch, toUrl) {
  const from = new URLSearchParams(fromSearch);
  const u = new URL(toUrl);
  for (const [k, v] of from) if (k.startsWith('utm_') && !u.searchParams.has(k)) u.searchParams.set(k, v);
  return u.toString();
}
