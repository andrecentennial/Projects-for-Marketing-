/*
  site-content.js — makes every project website editable from one file.

  Each website folder has a content.json next to its index.html. Edit that
  file on GitHub (pencil icon), commit, and the live site updates in about a
  minute. No code changes needed for:
    - "What's new" banner      -> banner { id, text, linkText, linkUrl }
                                  (change the id to show it again to people who closed it)
    - "Last updated" date      -> lastUpdated "YYYY-MM-DD"
    - Pricing / plans cards    -> plans [ { name, price, detail, highlight } ]
    - FAQ                      -> faq [ { q, a } ]
    - Sourced facts            -> stats [ { value, label, source, url, asOf } ]
    - Any text on the page     -> add data-content="some.key" to an element in
                                  index.html, then put that key in content.json
  If content.json can't load (for example the page is opened straight from
  disk), the page simply shows its built-in text.
*/
(function () {
  'use strict';

  function get(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function safeUrl(u) {
    return /^(https?:\/\/|\.{0,2}\/|#)/.test(u || '') ? u : null;
  }

  function store(action, key) {
    try {
      if (action === 'get') return localStorage.getItem(key);
      localStorage.setItem(key, '1');
    } catch (e) { return null; }
  }

  function css(t) {
    var a = t.accent || '#5b5bd6', ink = t.ink || 'inherit', panel = t.panel || 'rgba(127,127,127,.12)',
        onAccent = t.onAccent || '#ffffff', muted = t.muted || 'inherit';
    var s = document.createElement('style');
    s.textContent =
      '.sc-banner{display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap;padding:10px 48px 10px 16px;background:' + a + ';color:' + onAccent + ';font:600 15px/1.4 system-ui,sans-serif;position:relative;text-align:center}' +
      '.sc-banner a{color:inherit;text-decoration:underline}' +
      '.sc-banner .sc-new{background:rgba(0,0,0,.2);border-radius:99px;padding:2px 10px;font-size:12px;letter-spacing:.06em;text-transform:uppercase}' +
      '.sc-banner button{position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:0;color:inherit;font-size:22px;line-height:1;cursor:pointer;padding:6px 10px;border-radius:8px}' +
      '.sc-banner button:focus-visible{outline:2px solid currentColor}' +
      '.sc-sec{max-width:1100px;margin:0 auto;padding:72px 24px;color:' + ink + '}' +
      '.sc-sec h2{font-size:clamp(28px,4vw,40px);margin:0 0 8px}' +
      '.sc-sec .sc-sub{color:' + muted + ';margin:0 0 28px;max-width:640px}' +
      '.sc-plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:18px}' +
      '.sc-plan{background:' + panel + ';border-radius:18px;padding:24px;border:2px solid transparent;min-width:0}' +
      '.sc-plan.sc-hi{border-color:' + a + '}' +
      '.sc-plan h3{margin:0 0 6px;font-size:20px}' +
      '.sc-plan .sc-price{font-size:26px;overflow-wrap:anywhere;line-height:1.2;font-weight:800;color:' + a + ';margin:0 0 8px}' +
      '.sc-plan p{margin:0;color:' + muted + '}' +
      '.sc-faq details{background:' + panel + ';border-radius:14px;padding:4px 20px;margin:0 0 12px}' +
      '.sc-faq summary{cursor:pointer;font-weight:700;padding:14px 0;list-style-position:outside}' +
      '.sc-faq details p{margin:0 0 16px;color:' + muted + '}' +
      '.sc-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:18px}' +
      '.sc-stat{background:' + panel + ';border-radius:18px;padding:24px;display:flex;flex-direction:column;gap:8px;min-width:0}' +
      '.sc-stat p{margin:0}' +
      '.sc-stat .sc-val{font-size:32px;font-weight:800;line-height:1.1;color:' + a + '}' +
      '.sc-stat .sc-lab{margin:0;color:' + ink + '}' +
      '.sc-stat .sc-src{margin-top:auto;font-size:13px;color:' + muted + '}' +
      '.sc-stat .sc-src a{color:inherit}' +
      '.sc-updated{display:block;margin-top:6px;opacity:.8;font-size:.9em}';
    document.head.appendChild(s);
  }

  function banner(b) {
    if (!b || !b.text) return;
    var key = 'sc-banner-closed:' + location.pathname + ':' + (b.id || b.text);
    if (store('get', key)) return;
    var bar = el('div', 'sc-banner');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', "What's new");
    bar.appendChild(el('span', 'sc-new', 'New'));
    bar.appendChild(el('span', '', b.text));
    var href = safeUrl(b.linkUrl);
    if (b.linkText && href) {
      var a = el('a', '', b.linkText);
      a.href = href;
      bar.appendChild(a);
    }
    var x = el('button', '', '×');
    x.setAttribute('aria-label', 'Close announcement');
    x.addEventListener('click', function () { store('set', key); bar.remove(); });
    bar.appendChild(x);
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function section(id, title, sub) {
    var s = el('section', 'sc-sec');
    s.id = id;
    s.appendChild(el('h2', '', title));
    if (sub) s.appendChild(el('p', 'sc-sub', sub));
    return s;
  }


  function stats(c, before) {
    if (!c.stats || !c.stats.length) return;
    var s = section('numbers', c.statsTitle || 'By the numbers', c.statsIntro);
    var g = el('div', 'sc-stats');
    c.stats.forEach(function (st) {
      var card = el('div', 'sc-stat');
      card.appendChild(el('p', 'sc-val', st.value));
      card.appendChild(el('p', 'sc-lab', st.label));
      var src = el('p', 'sc-src', 'Source: ');
      var href = safeUrl(st.url);
      if (href) {
        var a = el('a', '', st.source);
        a.href = href; a.target = '_blank'; a.rel = 'noopener';
        src.appendChild(a);
      } else src.appendChild(document.createTextNode(st.source || ''));
      if (st.asOf) src.appendChild(document.createTextNode(' · data as of ' + st.asOf));
      card.appendChild(src);
      g.appendChild(card);
    });
    s.appendChild(g);
    before.parentNode.insertBefore(s, before);
  }

  function plans(c, before) {
    if (!c.plans || !c.plans.length) return;
    var s = section('plans', c.plansTitle || 'Plans', c.plansIntro);
    var g = el('div', 'sc-plans');
    c.plans.forEach(function (p) {
      var card = el('div', 'sc-plan' + (p.highlight ? ' sc-hi' : ''));
      card.appendChild(el('h3', '', p.name));
      card.appendChild(el('p', 'sc-price', p.price));
      card.appendChild(el('p', '', p.detail));
      g.appendChild(card);
    });
    s.appendChild(g);
    before.parentNode.insertBefore(s, before);
  }

  function faq(c, before) {
    if (!c.faq || !c.faq.length) return;
    var s = section('faq', c.faqTitle || 'Questions people ask', null);
    s.classList.add('sc-faq');
    c.faq.forEach(function (f) {
      var d = el('details');
      d.appendChild(el('summary', '', f.q));
      d.appendChild(el('p', '', f.a));
      s.appendChild(d);
    });
    before.parentNode.insertBefore(s, before);
  }

  function updated(date, footer) {
    if (!date || !footer) return;
    var d = new Date(date + 'T12:00:00');
    var txt = isNaN(d) ? date : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
    var target = footer.querySelector('.wrap') || footer;
    target.appendChild(el('span', 'sc-updated', 'Last updated ' + txt));
  }

  function apply(c) {
    css(c.theme || {});
    document.querySelectorAll('[data-content]').forEach(function (n) {
      var v = get(c, n.getAttribute('data-content'));
      if (typeof v === 'string' || typeof v === 'number') n.textContent = v;
    });
    var footer = document.querySelector('footer');
    var anchor = footer || null;
    banner(c.banner);
    if (anchor) { stats(c, anchor); plans(c, anchor); faq(c, anchor); }
    updated(c.lastUpdated, footer);
    document.dispatchEvent(new CustomEvent('site-content', { detail: c }));
  }

  function start() {
    fetch('content.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(apply)
      .catch(function () { /* keep the page's built-in text */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
