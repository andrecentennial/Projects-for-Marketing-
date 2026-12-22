// Link-in-bio hub. One link for every profile bio. You own it, so if a platform
// changes its rules, your audience can still find you here. Edit links.json to update it.
import { PROJECTS, SITE_BASE } from '../lib/projects.js';
import { carryUtm } from '../lib/utm.js';
import { registerSW, el } from '../shared/store.js';

const $ = (id) => document.getElementById(id);
const safe = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
const out = (url) => carryUtm(location.search, url);

function linkCard(label, url, note) {
  return el('a', { class: 'link', href: out(url), rel: 'noopener' }, el('b', {}, label), note ? el('span', {}, note) : null);
}

function projectCards() {
  // Cards show straight away with each project's pitch, then switch to its own
  // "What's new" banner as it arrives, so the page never waits on the network.
  return PROJECTS.map((p) => {
    const card = linkCard(p.name, `${SITE_BASE}/${p.folder}/website/`, p.pitch);
    fetch(`../../${p.folder}/website/content.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => { if (c?.banner?.text) card.querySelector('span').textContent = `New: ${c.banner.text}`; })
      .catch(() => { /* keep the pitch */ });
    return card;
  });
}

async function main() {
  let cfg;
  try { cfg = await (await fetch('links.json', { cache: 'no-cache' })).json(); } catch { cfg = {}; }

  if (cfg.name) { $('name').textContent = cfg.name; document.title = `${cfg.name}: projects and links`; }
  if (cfg.initials) $('avatar').textContent = cfg.initials;
  $('tagline').textContent = cfg.tagline || '';

  $('socials').replaceChildren(...(cfg.socials || []).filter((s) => safe(s.url))
    .map((s) => el('a', { class: 'btn ghost', href: s.url, rel: 'me noopener' }, s.label)));

  const links = (cfg.featured || []).filter((f) => safe(f.url)).map((f) => linkCard(f.label, f.url, f.note));
  if (cfg.projectsFromContent !== false) links.push(...projectCards());
  $('links').replaceChildren(...links);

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
