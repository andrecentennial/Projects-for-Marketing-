// Link-in-bio hub. One link for every profile bio. You own it, so if a platform
// changes its rules, your audience can still find you here. Edit links.json to update it.
import { PROJECTS, SITE_BASE } from '../lib/projects.js';
import { carryUtm } from '../lib/utm.js';
import { registerSW, el } from '../shared/store.js';
import { arrangeLinks } from '../lib/links.js';

const $ = (id) => document.getElementById(id);
const safe = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
const out = (url) => carryUtm(location.search, url);

function linkCard(label, url, note) {
  return el('a', { class: 'link', href: out(url), rel: 'noopener' }, el('b', {}, label), note ? el('span', {}, note) : null);
}

function projectLinks() {
  return PROJECTS.map((p) => ({ label: p.name, url: `${SITE_BASE}/${p.folder}/website/`, note: p.pitch, folder: p.folder }));
}

// Cards show straight away with each project's pitch, then switch to its own
// "What's new" banner as it arrives, so the page never waits on the network.
function card(link, extraClass = '') {
  const a = linkCard(link.label, link.url, link.note);
  if (extraClass) a.classList.add(extraClass);
  if (link.folder) {
    fetch(`../../${link.folder}/website/content.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => { const span = a.querySelector('span'); if (c?.banner?.text && span) span.textContent = `New: ${c.banner.text}`; })
      .catch(() => { /* keep the pitch */ });
  }
  return a;
}

async function main() {
  let cfg;
  try { cfg = await (await fetch('links.json', { cache: 'no-cache' })).json(); } catch { cfg = {}; }

  if (cfg.name) { $('name').textContent = cfg.name; document.title = `${cfg.name}: projects and links`; }
  if (cfg.initials) $('avatar').textContent = cfg.initials;
  $('tagline').textContent = cfg.tagline || '';

  $('socials').replaceChildren(...(cfg.socials || []).filter((s) => safe(s.url))
    .map((s) => el('a', { class: 'btn ghost', href: s.url, rel: 'me noopener' }, s.label)));

  const all = [...(cfg.featured || []), ...(cfg.projectsFromContent !== false ? projectLinks() : [])];
  const { pinned, visible, more } = arrangeLinks(all, { maxLinks: cfg.maxLinks });
  const nodes = [];
  if (pinned) {
    const p = card(pinned, 'pinned');
    p.prepend(el('small', { class: 'badge' }, 'Featured'));
    nodes.push(p);
  }
  nodes.push(...visible.map((l) => card(l)));
  if (more.length) {
    nodes.push(el('details', { class: 'more' }, el('summary', {}, `More (${more.length})`), el('div', { class: 'links' }, ...more.map((l) => card(l)))));
  }
  $('links').replaceChildren(...nodes);

  const n = cfg.newsletter || {};
  if (safe(n.formAction) || n.fallbackEmail) {
    $('news').hidden = false;
    $('news-h').textContent = n.title || 'Get updates';
    $('news-text').textContent = n.text || '';
    const form = $('news-form');
    $('news-email').name = n.fieldName || 'email';
    if (safe(n.formAction)) form.action = n.formAction;
    else form.addEventListener('submit', (e) => {
      e.preventDefault();
      location.href = `mailto:${n.fallbackEmail}?subject=${encodeURIComponent('Add me to your updates')}&body=${encodeURIComponent($('news-email').value)}`;
    });
  }

  // Optional, privacy-friendly visit counts (GoatCounter). Leave blank to turn off.
  if (/^[a-z0-9-]+$/.test(cfg.analytics?.goatcounter || '')) {
    const s = el('script', { async: true, src: 'https://gc.zgo.at/count.js', 'data-goatcounter': `https://${cfg.analytics.goatcounter}.goatcounter.com/count` });
    document.body.append(s);
  }
}

registerSW();
main();
