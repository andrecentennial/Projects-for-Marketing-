/*
  site-content.js: keeps each project page in step with its content.json.

  The page already contains the facts, plans and FAQ (written in by
  tools/bake_content.py), so search engines, AI assistants and people without
  JavaScript all see them. This script then:
    - adds the dismissible "What's new" banner
    - re-draws the facts, plans and FAQ from the live content.json, so an edit on
      GitHub shows up within a minute, even before the page is baked again
    - fills [data-content="key"] elements with text from content.json
  If content.json can't load, the baked content simply stays.
*/
(function () {
  'use strict';

  var get = function (obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  };
  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  var safeUrl = function (u) { return /^(https:\/\/|\.{0,2}\/|#)/.test(u || '') ? u : null; };
  var store = function (action, key) {
    try {
      if (action === 'get') return localStorage.getItem(key);
      localStorage.setItem(key, '1');
    } catch (e) { return null; }
  };

  function banner(b) {
    if (!b || !b.text) return;
    var key = 'sc-banner-closed:' + location.pathname + ':' + (b.id || b.text);
    if (store('get', key) || document.querySelector('.sc-banner')) return;
    var bar = el('div', 'sc-banner');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', "What's new");
    bar.appendChild(el('span', 'sc-new', 'New'));
    bar.appendChild(el('span', '', b.text));
    var href = safeUrl(b.linkUrl);
    if (b.linkText && href) { var a = el('a', '', b.linkText); a.href = href; bar.appendChild(a); }
    var x = el('button', '', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close announcement');
    x.addEventListener('click', function () { store('set', key); bar.remove(); });
    bar.appendChild(x);
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function section(id, title, intro) {
    var s = el('section', 'sc-sec');
    s.id = id;
    s.setAttribute('aria-labelledby', id + '-h');
    var h = el('h2', '', title); h.id = id + '-h';
    s.appendChild(h);
    if (intro) s.appendChild(el('p', 'sc-sub', intro));
    return s;
  }

  function place(node, before) {
    var old = document.getElementById(node.id);
    if (old) old.replaceWith(node);
    else before.parentNode.insertBefore(node, before);
  }

  function stats(c, before) {
    if (!c.stats || !c.stats.length) return;
    var s = section('numbers', c.statsTitle || 'By the numbers', c.statsIntro);
    var g = el('ul', 'sc-grid');
    c.stats.forEach(function (st) {
      var card = el('li', 'sc-card');
      card.appendChild(el('p', 'sc-val', st.value));
      card.appendChild(el('p', '', st.label));
      var src = el('p', 'sc-src', 'Source: ');
      var href = safeUrl(st.url);
      if (href) { var a = el('a', '', st.source); a.href = href; a.rel = 'noopener'; src.appendChild(a); }
      else src.appendChild(document.createTextNode(st.source || ''));
      if (st.asOf) src.appendChild(document.createTextNode(' · data as of ' + st.asOf));
      card.appendChild(src);
      g.appendChild(card);
    });
    s.appendChild(g);
    place(s, before);
  }

  function plans(c, before) {
    if (!c.plans || !c.plans.length) return;
    var s = section('plans', c.plansTitle || 'Plans', c.plansIntro);
    var g = el('ul', 'sc-grid');
    c.plans.forEach(function (p) {
      var card = el('li', 'sc-card' + (p.highlight ? ' sc-hi' : ''));
      card.appendChild(el('h3', '', p.name));
      card.appendChild(el('p', 'sc-price', p.price));
      card.appendChild(el('p', 'sc-muted', p.detail));
      g.appendChild(card);
    });
    s.appendChild(g);
    place(s, before);
  }

  function faq(c, before) {
    if (!c.faq || !c.faq.length) return;
    var s = section('faq', c.faqTitle || 'Questions people ask', null);
    s.classList.add('sc-faq');
    c.faq.forEach(function (f) {
      var q = el('div', 'sc-q');
      q.appendChild(el('h3', '', f.q));
      q.appendChild(el('p', '', f.a));
      s.appendChild(q);
    });
    place(s, before);
  }

  function updated(date, footer) {
    if (!date || !footer) return;
    var d = new Date(date + 'T12:00:00');
    var txt = isNaN(d) ? date : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
    var target = footer.querySelector('.wrap') || footer;
    var span = target.querySelector('.sc-updated') || target.appendChild(el('span', 'sc-updated'));
    span.textContent = 'Last updated ' + txt;
  }

  function apply(c) {
    document.querySelectorAll('[data-content]').forEach(function (n) {
      var v = get(c, n.getAttribute('data-content'));
      if (typeof v === 'string' || typeof v === 'number') n.textContent = v;
    });
    var footer = document.querySelector('footer');
    banner(c.banner);
    if (footer) { stats(c, footer); plans(c, footer); faq(c, footer); }
    updated(c.lastUpdated, footer);
    document.dispatchEvent(new CustomEvent('site-content', { detail: c }));
  }

  function start() {
    fetch('content.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(apply)
      .catch(function () { /* keep the baked content */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
