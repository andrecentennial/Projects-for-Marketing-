// "Why Mathbuddy?" panel. Reads content.json (a copy of website/content.json kept in
// sync by tools/sync_content.py), so the tutor and the website say the same thing.
const body = document.getElementById('why-body');

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function render(c) {
  body.replaceChildren();
  (c.stats || []).forEach((st) => {
    const card = el('div', 'why-stat');
    card.append(el('strong', 'why-val', st.value), el('p', '', st.label));
    const src = el('p', 'why-note', 'Source: ');
    if (typeof st.url === 'string' && st.url.startsWith('https://')) {
      const a = el('a', '', st.source);
      a.href = st.url; a.target = '_blank'; a.rel = 'noopener';
      src.append(a);
    } else src.append(st.source || '');
    if (st.asOf) src.append(` · data as of ${st.asOf}`);
    card.append(src);
    body.append(card);
  });
  if (c.plans?.length) {
    body.append(el('h3', '', 'Plans'));
    c.plans.forEach((p) => body.append(el('p', '', `${p.name}: ${p.price}. ${p.detail || ''}`)));
  }
  if (c.faq?.length) {
    body.append(el('h3', '', 'Questions people ask'));
    c.faq.forEach((f) => {
      const d = el('details');
      d.append(el('summary', '', f.q), el('p', '', f.a));
      body.append(d);
    });
  }
  if (c.lastUpdated) body.append(el('p', 'why-note', `Last updated ${c.lastUpdated}`));
}

fetch('content.json', { cache: 'no-cache' })
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then(render)
  .catch(() => { body.replaceChildren(el('p', 'why-note', 'Could not load facts right now.')); });
