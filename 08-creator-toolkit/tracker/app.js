import { PROJECTS, projectById } from '../lib/projects.js';
import { TRACKED, label } from '../lib/platforms.js';
import { summarize, weekly, insights, engagementRate, toCsv, fromCsv } from '../lib/metrics.js';
import { load, save, download, pickFile, toast, registerSW, el, today } from '../shared/store.js';

const KEY = 'growth-tracker-v1';
const FIELDS = ['date', 'platform', 'projectId', 'title', 'views', 'likes', 'comments', 'shares', 'follows', 'clicks', 'leads', 'url'];
// Damaged or old saved data never stops the page from drawing.
const saved = load(KEY, null);
const state = saved && typeof saved === 'object' && Array.isArray(saved.entries) ? saved : { entries: [] };
state.entries = state.entries.filter((e) => e && typeof e === 'object');
const DRAFT = 'growth-tracker-draft-v1';
const $ = (id) => document.getElementById(id);
const persist = () => save(KEY, state);
const fmt = (v) => Math.round(v).toLocaleString();
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const projectName = (id) => PROJECTS.find((p) => p.id === id)?.name || id;

function setup() {
  $('f-platform').replaceChildren(...TRACKED.map((id) => el('option', { value: id }, label(id))));
  $('f-project').replaceChildren(...PROJECTS.map((p) => el('option', { value: p.id }, p.name)), el('option', { value: 'general' }, 'General / me'));
  $('f-date').value = today();
  // Prefill from Content Studio's "Log results" link.
  const q = new URLSearchParams(location.search);
  for (const k of ['date', 'platform', 'projectId', 'title']) if (q.get(k)) $(`f-${k === 'projectId' ? 'project' : k}`).value = q.get(k);
}

function table(node, rows, nameOf) {
  if (!rows.length) return node.replaceChildren(el('tr', {}, el('td', { class: 'muted' }, 'Nothing logged yet.')));
  node.replaceChildren(
    el('thead', {}, el('tr', {}, ...['', 'Posts', 'Views', 'Views/post', 'Engagement', 'Followers', 'Leads'].map((h) => el('th', {}, h)))),
    el('tbody', {}, ...rows.map((g) => el('tr', {}, el('td', {}, nameOf(g.key)), el('td', {}, g.posts), el('td', {}, fmt(g.views)), el('td', {}, fmt(g.viewsPerPost)), el('td', {}, pct(g.engagement)), el('td', {}, fmt(g.follows)), el('td', {}, fmt(g.leads))))));
}

function chart(points) {
  const box = $('chart');
  if (points.length < 2) return box.replaceChildren(el('p', { class: 'muted' }, 'The chart appears after two weeks of data.'));
  const W = 640, H = 180, P = 28, max = Math.max(...points.map((p) => p.value), 1);
  const x = (i) => P + (i * (W - 2 * P)) / (points.length - 1);
  const y = (v) => H - P - (v / max) * (H - 2 * P);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', '100%');
  const mk = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  svg.append(mk('line', { x1: P, x2: W - P, y1: H - P, y2: H - P, stroke: 'currentColor', 'stroke-opacity': '.2' }));
  svg.append(mk('polyline', { points: points.map((p, i) => `${x(i)},${y(p.value)}`).join(' '), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  points.forEach((p, i) => {
    svg.append(mk('circle', { cx: x(i), cy: y(p.value), r: 4, fill: 'var(--accent)' }));
    if (i === 0 || i === points.length - 1 || points.length <= 8) {
      const t = mk('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }); t.textContent = p.week.slice(5); svg.append(t);
    }
  });
  const top = mk('text', { x: P, y: 14 }); top.textContent = `peak ${fmt(max)} views/week`; svg.append(top);
  box.setAttribute('aria-label', `Weekly views, ${points.length} weeks, from ${fmt(points[0].value)} to ${fmt(points.at(-1).value)}`);
  box.replaceChildren(svg);
}

function render() {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 90);
  const recent = state.entries.filter((e) => new Date(`${e.date}T12:00:00`) >= cutoff);
  const t = summarize(recent, 'all-same')[0] || { posts: 0, views: 0, follows: 0, clicks: 0, leads: 0, engagement: 0 };
  $('kpis').replaceChildren(...[['Posts', t.posts], ['Views', fmt(t.views)], ['Engagement', pct(t.engagement)], ['New followers', fmt(t.follows)], ['Link clicks', fmt(t.clicks)], ['Leads', fmt(t.leads)]]
    .map(([k, v]) => el('div', { class: 'kpi' }, el('span', {}, k), el('div', { class: 'stat' }, String(v)))));
  chart(weekly(state.entries).slice(-12));
  $('insights').replaceChildren(...insights(recent).map((s) => el('li', {}, s.replace(/^(\w+) gets/, (m, k) => `${label(k) !== k ? label(k) : projectName(k)} gets`))));
  table($('by-platform'), summarize(recent, 'platform'), label);
  table($('by-project'), summarize(recent, 'projectId'), projectName);

  const all = [...state.entries].sort((a, b) => b.date.localeCompare(a.date));
  if (!all.length) return $('all').replaceChildren(el('tr', {}, el('td', { class: 'muted' }, 'No posts logged yet.')));
  $('all').replaceChildren(
    el('thead', {}, el('tr', {}, ...['Date', 'Platform', 'Project', 'Post', 'Views', 'Engagement', 'Leads', ''].map((h) => el('th', {}, h)))),
    el('tbody', {}, ...all.map((e) => el('tr', {},
      el('td', {}, e.date), el('td', {}, label(e.platform)), el('td', {}, projectName(e.projectId)),
      el('td', {}, /^https:\/\//.test(e.url || '') ? el('a', { href: e.url, target: '_blank', rel: 'noopener' }, e.title || 'link') : (e.title || '')),
      el('td', {}, fmt(+e.views || 0)), el('td', {}, pct(engagementRate(e))), el('td', {}, fmt(+e.leads || 0)),
      el('td', {}, el('button', { type: 'button', class: 'ghost', 'aria-label': `Delete ${e.title || e.date}`, onclick: () => { if (confirm('Delete this entry?')) { state.entries = state.entries.filter((x) => x !== e); persist(); render(); } } }, '✕'))))));
}

// Back wipes it: a half-typed post is kept as a draft until it's saved or cleared.
const form = $('form');
form.addEventListener('input', () => save(DRAFT, Object.fromEntries(new FormData(form))));
form.addEventListener('reset', () => { try { localStorage.removeItem(DRAFT); } catch {} });
const draft = load(DRAFT, null);
if (draft && typeof draft === 'object') {
  for (const [k, v] of Object.entries(draft)) { const f = form.elements.namedItem(k); if (f && typeof v === 'string' && v.length <= 2000) f.value = v; }
}

let lastSaved = { key: '', at: 0 }; // a double click on Save must not add the post twice
$('form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const entry = Object.fromEntries(new FormData(ev.target));
  // Double click: the first click saves and clears the form, so ignore any save within 1.5 s,
  // and never save a post with nothing in it.
  if (Date.now() - lastSaved.at < 1500) return;
  const metrics = ['views', 'likes', 'comments', 'shares', 'follows', 'clicks', 'leads'];
  if (!String(entry.title || '').trim() && !String(entry.url || '').trim() && metrics.every((m) => !String(entry[m] || '').trim())) {
    toast('Add a title, a link or some numbers first'); return;
  }
  lastSaved = { key: JSON.stringify(entry), at: Date.now() };
  entry.id = `${Date.now()}`;
  state.entries.push(entry); persist(); render();
  ev.target.reset(); $('f-date').value = today();
  try { localStorage.removeItem(DRAFT); } catch {}
  history.replaceState(null, '', location.pathname);
  toast('Saved');
});
$('csv-out').addEventListener('click', () => download(`growth-${today()}.csv`, toCsv(state.entries, FIELDS), 'text/csv'));
$('csv-in').addEventListener('click', async () => {
  const text = await pickFile('.csv,text/csv');
  if (!text) return;
  const rows = fromCsv(text).filter((r) => r.date);
  state.entries.push(...rows.map((r, i) => ({ ...r, id: `${Date.now()}-${i}` }))); persist(); render();
  toast(`Imported ${rows.length} posts`);
});
$('backup').addEventListener('click', () => download(`growth-tracker-backup-${today()}.json`, JSON.stringify({ app: 'growth-tracker', version: 1, data: state }, null, 2)));
$('restore').addEventListener('click', async () => {
  const text = await pickFile('application/json,.json');
  if (!text) return;
  try {
    const b = JSON.parse(text);
    if (b.app !== 'growth-tracker' || !Array.isArray(b.data?.entries)) throw new Error();
    state.entries = b.data.entries; persist(); render(); toast('Restored');
  } catch { toast('That file is not a Growth Tracker backup'); }
});
$('example').addEventListener('click', () => {
  if (state.entries.length && !confirm('Add example posts to your data? You can delete them after.')) return;
  const plats = ['tiktok', 'shorts', 'reels', 'linkedin'];
  const d0 = new Date(); d0.setDate(d0.getDate() - 56);
  for (let i = 0; i < 16; i++) {
    const d = new Date(d0); d.setDate(d0.getDate() + i * 3.5);
    const platform = plats[i % 4]; const projectId = PROJECTS[i % PROJECTS.length].id;
    const views = Math.round((platform === 'tiktok' ? 1800 : platform === 'shorts' ? 1100 : platform === 'reels' ? 700 : 300) * (1 + i / 10));
    state.entries.push({ id: `ex-${i}`, date: d.toLocaleDateString('en-CA'), platform, projectId, title: `EXAMPLE: ${projectById(projectId).name} hook ${i + 1}`,
      views, likes: Math.round(views * 0.06), comments: Math.round(views * 0.008), shares: Math.round(views * 0.01), follows: Math.round(views * 0.004), clicks: Math.round(views * 0.006), leads: i % 3 === 0 ? 1 : 0, url: '' });
  }
  persist(); render(); toast('Example data added. Titles start with EXAMPLE.');
});

registerSW();
setup();
render();

// The most-used action is one tap from the top of the page: jump to the form and start typing.
$('log-jump').addEventListener('click', (ev) => {
  ev.preventDefault();
  $('log-h').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  $('f-date').focus({ preventScroll: true });
});
