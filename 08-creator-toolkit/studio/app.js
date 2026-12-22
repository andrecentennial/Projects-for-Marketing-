import { PROJECTS, SITE_BASE, projectById } from '../lib/projects.js';
import { PLATFORMS, PLATFORM_IDS, AI_LABEL_HOW, label } from '../lib/platforms.js';
import { buildPost, scriptAsText } from '../lib/scripts.js';
import { suggestPlan, toIcs } from '../lib/calendar.js';
import { connectorFor, STATUS_TEXT } from '../connectors/registry.js';
import { load, save, download, pickFile, copy, toast, registerSW, el } from '../shared/store.js';

const KEY = 'creator-studio-v1';
const state = load(KEY, { projectId: 'rideeasy', platform: 'tiktok', angle: 0, usesAi: false, plan: [] });
const contentCache = new Map();
let post = null;

const $ = (id) => document.getElementById(id);
const persist = () => save(KEY, state);

// Facts come from each project's website content.json (same site, so it works on GitHub Pages
// and from a local server). If it can't load, scripts still work without the facts.
async function contentFor(project) {
  if (contentCache.has(project.id)) return contentCache.get(project.id);
  let c = null;
  for (const url of [`../../${project.folder}/website/content.json`, `${SITE_BASE}/${project.folder}/website/content.json`]) {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (r.ok) { c = await r.json(); break; }
    } catch { /* try the next one */ }
  }
  contentCache.set(project.id, c);
  return c;
}

function chips(container, items, current, onPick) {
  container.replaceChildren(...items.map(([id, text]) =>
    el('button', { type: 'button', class: 'chip', 'aria-pressed': String(id === current), onclick: () => onPick(id) }, text)));
}

function counter(node, len, max) {
  node.textContent = max ? `${len.toLocaleString()} / ${max.toLocaleString()}` : `${len}`;
  node.classList.toggle('over', !!max && len > max);
}

async function render() {
  chips($('projects'), PROJECTS.map((p) => [p.id, p.name]), state.projectId, (id) => { state.projectId = id; state.angle = 0; persist(); render(); });
  chips($('platforms'), PLATFORM_IDS.map((id) => [id, PLATFORMS[id].name]), state.platform, (id) => { state.platform = id; persist(); render(); });

  const project = projectById(state.projectId);
  const content = await contentFor(project);
  $('facts-status').textContent = content ? `Using ${content.stats?.length || 0} sourced facts, updated ${content.lastUpdated}` : 'Facts unavailable offline; using the project pitch';
  post = buildPost({ project, content, platform: state.platform, angle: state.angle, usesAi: !!state.usesAi });

  const p = PLATFORMS[state.platform];
  $('uses-ai').checked = !!state.usesAi;
  $('ai-how').hidden = !state.usesAi;
  $('ai-how').textContent = state.usesAi ? `Before posting: ${AI_LABEL_HOW[state.platform] || 'turn on the platform’s AI label.'}` : '';
  $('search-tip').textContent = p.kind === 'post'
    ? `Search phrase: "${post.searchPhrase}" (it starts the caption).`
    : `Search phrase: "${post.searchPhrase}". Show it on screen and say it early. Length: ${p.seconds}.`;
  $('title').value = post.title;
  counter($('title-count'), post.title.length, p.titleMax);
  $('script').replaceChildren(...post.script.map((s) => el('li', {}, el('b', {}, s.time || s.part), ' ', s.time ? `${s.part}: ` : '', s.say)));
  $('shots').replaceChildren(...post.shots.map((s) => el('li', {}, s)));
  $('caption').value = post.caption;
  counter($('caption-count'), post.caption.length, p.captionMax);

  const conn = connectorFor(state.platform);
  $('post').textContent = STATUS_TEXT[conn?.status] || 'Post by hand';
  $('post-info').hidden = true;
  renderPlan();
}

function renderPlan() {
  const rows = [...state.plan].sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) {
    $('plan').replaceChildren(el('tr', {}, el('td', { colspan: '5', class: 'muted' }, 'No posts planned yet. Tap "Suggest 4 weeks" or "Add to plan".')));
    return;
  }
  $('plan').replaceChildren(...rows.map((item) => {
    const status = el('select', { 'aria-label': `Status for ${item.date}`, onchange: (e) => { item.status = e.target.value; persist(); if (item.status === 'posted') logPrompt(item); } },
      ...['idea', 'scripted', 'filmed', 'posted'].map((s) => el('option', { value: s, selected: s === item.status }, s)));
    return el('tr', {},
      el('td', {}, item.date),
      el('td', {}, label(item.platform)),
      el('td', {}, projectById(item.projectId).name),
      el('td', {}, status),
      el('td', {}, el('div', { class: 'row' },
        item.status === 'posted' ? el('a', { class: 'btn ghost', href: trackerLink(item) }, 'Log results') : null,
        el('button', { type: 'button', class: 'ghost', onclick: () => { Object.assign(state, { projectId: item.projectId, platform: item.platform, angle: item.angle || 0 }); persist(); render(); scrollTo({ top: 0, behavior: 'smooth' }); } }, 'Open'),
        el('button', { type: 'button', class: 'ghost', 'aria-label': `Remove ${item.date}`, onclick: () => { state.plan = state.plan.filter((x) => x !== item); persist(); renderPlan(); } }, '✕'))));
  }));
}

const trackerLink = (item) => `../tracker/?${new URLSearchParams({ date: item.date, platform: item.platform, projectId: item.projectId, title: `${projectById(item.projectId).name}: ${label(item.platform)}` })}`;

function logPrompt() {
  renderPlan();
  toast('Marked as posted. Log its numbers in Growth in a few days.');
}

$('title').addEventListener('input', (e) => counter($('title-count'), e.target.value.length, PLATFORMS[state.platform].titleMax));
$('caption').addEventListener('input', (e) => counter($('caption-count'), e.target.value.length, PLATFORMS[state.platform].captionMax));
$('another').addEventListener('click', () => { state.angle++; persist(); render(); });
$('uses-ai').addEventListener('change', (e) => { state.usesAi = e.target.checked; persist(); render(); });
$('copy-script').addEventListener('click', async () => toast((await copy(scriptAsText({ ...post, title: $('title').value }))) ? 'Script copied' : 'Copy blocked: select the text instead'));
$('copy-caption').addEventListener('click', async () => toast((await copy($('caption').value)) ? 'Caption copied' : 'Copy blocked: select the text instead'));
$('copy-link').addEventListener('click', async () => toast((await copy(post.link)) ? 'Tracked link copied' : post.link));
$('add').addEventListener('click', () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  state.plan.push({ id: `${Date.now()}`, date: d.toLocaleDateString('en-CA'), platform: state.platform, projectId: state.projectId, angle: state.angle, status: 'scripted' });
  persist(); renderPlan(); toast('Added to plan for tomorrow');
});
$('post').addEventListener('click', () => {
  const c = connectorFor(state.platform);
  const info = $('post-info');
  info.hidden = false;
  info.replaceChildren(
    el('b', {}, c ? `${c.name}: ` : ''), c?.approval || 'Copy the caption and post in the app.',
    c?.source ? el('span', {}, ' ', el('a', { href: c.source, target: '_blank', rel: 'noopener' }, 'Rules')) : '',
    ' For now: copy the caption, post in the app, then mark it posted below.');
});
$('suggest').addEventListener('click', () => {
  const add = suggestPlan({ start: new Date(), weeks: 4, projectIds: PROJECTS.map((p) => p.id) });
  const have = new Set(state.plan.map((p) => p.id));
  state.plan.push(...add.filter((p) => !have.has(p.id)));
  persist(); renderPlan(); toast(`${add.length} posts suggested`);
});
$('ics').addEventListener('click', () => {
  const upcoming = state.plan.filter((p) => p.status !== 'posted');
  if (!upcoming.length) return toast('Nothing to add yet');
  download('posting-plan.ics', toIcs(upcoming, { titleFor: (i) => `Post: ${projectById(i.projectId).name} on ${label(i.platform)}` }), 'text/calendar');
});
$('backup').addEventListener('click', () => download(`content-studio-backup-${new Date().toLocaleDateString('en-CA')}.json`, JSON.stringify({ app: 'content-studio', version: 1, data: state }, null, 2)));
$('restore').addEventListener('click', async () => {
  const text = await pickFile('application/json,.json');
  if (!text) return;
  try {
    const b = JSON.parse(text);
    if (b.app !== 'content-studio' || !Array.isArray(b.data?.plan)) throw new Error();
    Object.assign(state, b.data); persist(); render(); toast('Restored');
  } catch { toast('That file is not a Content Studio backup'); }
});

registerSW();
render();
