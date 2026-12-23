// Growth tracker maths. Pure functions so they can be tested.
const n = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);

export function engagementRate(e) {
  const views = n(e.views);
  return views ? (n(e.likes) + n(e.comments) + n(e.shares)) / views : 0;
}

export function summarize(entries, key) {
  const groups = new Map();
  for (const e of entries) {
    const k = e[key] || 'other';
    const g = groups.get(k) || { key: k, posts: 0, views: 0, likes: 0, comments: 0, shares: 0, follows: 0, clicks: 0, leads: 0 };
    g.posts++;
    for (const f of ['views', 'likes', 'comments', 'shares', 'follows', 'clicks', 'leads']) g[f] += n(e[f]);
    groups.set(k, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, engagement: g.views ? (g.likes + g.comments + g.shares) / g.views : 0, viewsPerPost: g.posts ? g.views / g.posts : 0 }))
    .sort((a, b) => b.views - a.views);
}

// Weekly totals (week starting Monday) for the trend chart.
export function weekly(entries, field = 'views') {
  const m = new Map();
  for (const e of entries) {
    if (!e.date) continue;
    const d = new Date(`${e.date}T12:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    m.set(k, (m.get(k) || 0) + n(e[field]));
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, value]) => ({ week, value }));
}

// Plain-language suggestions, only when there's enough data to mean something.
export function insights(entries, { minPosts = 3 } = {}) {
  const out = [];
  if (entries.length < minPosts) return [`Log at least ${minPosts} posts to see what's working.`];
  const byPlatform = summarize(entries, 'platform').filter((g) => g.posts >= 2);
  if (byPlatform.length >= 2) {
    const best = [...byPlatform].sort((a, b) => b.viewsPerPost - a.viewsPerPost)[0];
    out.push(`${best.key} gets the most views per post (${Math.round(best.viewsPerPost).toLocaleString()}). Post there first.`);
  }
  const byProject = summarize(entries, 'projectId').filter((g) => g.posts >= 2);
  if (byProject.length >= 2) {
    const best = [...byProject].sort((a, b) => b.engagement - a.engagement)[0];
    out.push(`${best.key} gets the strongest reactions (${(best.engagement * 100).toFixed(1)}% engagement). Make more about it.`);
  }
  const top = [...entries].sort((a, b) => engagementRate(b) - engagementRate(a))[0];
  if (top && engagementRate(top) > 0) out.push(`Best post so far: "${top.title || top.date}". Reuse its hook in a new video.`);
  const totals = summarize(entries, 'all-same')[0];
  if (totals && totals.clicks && totals.leads) out.push(`${((totals.leads / totals.clicks) * 100).toFixed(1)}% of link clicks became leads.`);
  else if (totals && totals.views && !totals.clicks) out.push('No link clicks logged yet. Add a clear "link in bio" ask at the end of each video.');
  return out;
}

// A cell starting with = + - @ (or a tab/return) would run as a formula in Excel or Sheets
// (CSV injection). Prefix it with ' so it shows as text. Plain numbers are left alone.
const defuse = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v) ? `'${v}` : v);
export function toCsv(entries, fields) {
  const q = (raw) => { const v = defuse(raw); return /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''); };
  return [fields.join(','), ...entries.map((e) => fields.map((f) => q(e[f])).join(','))].join('\n') + '\n';
}

export function fromCsv(text) {
  const rows = [];
  let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x !== ''));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}
