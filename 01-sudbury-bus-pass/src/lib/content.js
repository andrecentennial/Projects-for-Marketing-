// Pure helpers for the "Why this matters" screen. No React Native imports,
// so they can be unit-tested with `node --test`.

// Accept only the shapes the screen knows how to draw; drop anything malformed
// so one bad edit to content.json can't crash the app.
export function normalizeContent(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const str = (v) => (typeof v === 'string' ? v : '');
  const isHttps = (u) => typeof u === 'string' && u.startsWith('https://');
  return {
    lastUpdated: str(c.lastUpdated),
    banner: c.banner && str(c.banner.text) ? { text: str(c.banner.text), id: str(c.banner.id) } : null,
    stats: (Array.isArray(c.stats) ? c.stats : [])
      .filter((s) => s && str(s.value) && str(s.label))
      .map((s) => ({ value: s.value, label: s.label, source: str(s.source), url: isHttps(s.url) ? s.url : null, asOf: str(s.asOf) })),
    plans: (Array.isArray(c.plans) ? c.plans : [])
      .filter((p) => p && str(p.name) && str(p.price))
      .map((p) => ({ name: p.name, price: p.price, detail: str(p.detail), highlight: !!p.highlight })),
    faq: (Array.isArray(c.faq) ? c.faq : []).filter((f) => f && str(f.q) && str(f.a)).map((f) => ({ q: f.q, a: f.a })),
  };
}

// Prefer the live copy only if it is at least as new as the bundled one.
export function pickNewest(bundled, live) {
  if (!live) return bundled;
  return (live.lastUpdated || '') >= (bundled.lastUpdated || '') ? live : bundled;
}

export function formatDate(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
}
