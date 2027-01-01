// Shared interaction layer: floating hero glyphs, tilting cards, magnetic buttons,
// scroll reveals and hero parallax. Reads its settings from the page:
//   <body data-motif="sun" data-floaters="☀ ✦ ◦" data-cards=".card, .sc-card">
// Does nothing for people who prefer reduced motion, except the static glow.
(() => {
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const hero = document.querySelector('.hero, body > header, header.wrap');
  if (hero) hero.classList.add('sc-hero');

  const cardSel = body.dataset.cards || '.sc-card, .card, .kpis > div, .feat li, .feat > div > div, .tier, .steps > div, .moves li, .grid > article';
  const btnSel = 'a.btn, button.btn, .btns a, .cta';
  const finePointerOk = !reduced && matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Cards and buttons can be redrawn later (content updates), so enhance on demand.
  const enhance = () => {
    for (const c of document.querySelectorAll(cardSel)) {
      if (c.dataset.scLift) continue;
      c.dataset.scLift = '1';
      c.classList.add('sc-lift');
      if (!finePointerOk) continue;
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 8}deg`);
        c.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - .5) * 8}deg`);
      });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    }
    for (const b of document.querySelectorAll(btnSel)) {
      if (b.dataset.scMagnet) continue;
      b.dataset.scMagnet = '1';
      b.classList.add('sc-magnet');
      if (!finePointerOk) continue;
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.setProperty('--mx', `${(e.clientX - r.left - r.width / 2) * .15}px`);
        b.style.setProperty('--my', `${(e.clientY - r.top - r.height / 2) * .25}px`);
      });
      b.addEventListener('pointerleave', () => { b.style.setProperty('--mx', '0'); b.style.setProperty('--my', '0'); });
    }
  };
  enhance();
  let pending = 0;
  new MutationObserver(() => { cancelAnimationFrame(pending); pending = requestAnimationFrame(enhance); })
    .observe(body, { childList: true, subtree: true });

  if (!reduced) document.documentElement.classList.add('motion-ready');

  // Floating glyphs in the hero.
  const glyphs = (body.dataset.floaters || '').split(/\s+/).filter(Boolean);
  let floaters = [];
  if (!reduced && hero && glyphs.length) {
    const layer = document.createElement('div');
    layer.className = 'sc-floaters';
    layer.setAttribute('aria-hidden', 'true');
    const count = Math.min(14, Math.max(8, Math.round(hero.offsetWidth / 110)));
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'sc-floater';
      s.textContent = glyphs[i % glyphs.length];
      const size = 18 + Math.random() * 34;
      s.style.cssText = `left:${Math.random() * 96}%;top:${Math.random() * 90}%;font-size:${size}px;` +
        `--dur:${10 + Math.random() * 10}s;--delay:${-Math.random() * 10}s;` +
        `--dx:${(Math.random() - .5) * 80}px;--dy:${(Math.random() - .5) * 80}px;--rot:${(Math.random() - .5) * 40}deg`;
      layer.appendChild(s);
    }
    hero.prepend(layer);
    floaters = [...layer.children];
  }

  // Pointer effects (desktop only).
  if (!reduced && finePointer) {
    const art = hero && hero.querySelector('svg, img');
    if (art) art.classList.add('sc-parallax');
    hero && hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      hero.style.setProperty('--gx', `${x * 100}%`);
      hero.style.setProperty('--gy', `${y * 100}%`);
      if (art) { art.style.setProperty('--px', `${(x - .5) * 14}px`); art.style.setProperty('--py', `${(y - .5) * 10}px`); }
      // Glyphs drift away from the pointer.
      for (const f of floaters) {
        const fr = f.getBoundingClientRect();
        const dx = fr.left + fr.width / 2 - e.clientX, dy = fr.top + fr.height / 2 - e.clientY;
        const d = Math.hypot(dx, dy);
        f.style.translate = d < 140 ? `${(dx / d) * (140 - d) * .5}px ${(dy / d) * (140 - d) * .5}px` : '0 0';
      }
    });
    hero && hero.addEventListener('pointerleave', () => floaters.forEach((f) => { f.style.translate = '0 0'; }));

  }

  // Sections ease in once as they scroll into view.
  const sections = [...document.querySelectorAll('main > section, body > section, .sc-sec')].filter((s) => s !== hero);
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }, { threshold: 0.08 });
  if (!reduced) sections.forEach((s) => {
    // Anything already on screen shows at once, so nothing flickers on load.
    const r = s.getBoundingClientRect();
    if (r.top < innerHeight) return;
    s.classList.add('sc-reveal');
    io.observe(s);
  });

  // ---------- Patterns from top iOS apps ----------
  const SC = (window.SC = window.SC || {});

  // Numbers tick from their old value to the new one (e.g. "JMD 225,363", "3.4 yrs", "$0.29").
  const NUM = /-?\d[\d,]*(\.\d+)?/;
  SC.tick = (node, text, ms = 700) => {
    const m = String(text).match(NUM);
    const prev = (node.textContent.match(NUM) || [])[0];
    if (reduced || !m || prev == null || node.textContent === text) { node.textContent = text; return; }
    const from = parseFloat(prev.replace(/,/g, '')), to = parseFloat(m[0].replace(/,/g, ''));
    const dec = (m[1] || '').length ? m[1].length - 1 : 0;
    const comma = m[0].includes(',') || Math.abs(to) >= 10000;
    const fmt = (v) => comma ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
    node.classList.add('sc-ticking');
    const t0 = performance.now();
    cancelAnimationFrame(node._tick);
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      node.textContent = text.replace(m[0], fmt(from + (to - from) * e));
      if (k < 1) node._tick = requestAnimationFrame(step); else node.textContent = text;
    };
    node._tick = requestAnimationFrame(step);
  };

  // Count stat numbers up from zero the first time they scroll into view.
  const statIO = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const n = en.target; statIO.unobserve(n);
      const text = n.dataset.final || n.textContent;
      const m = text.match(NUM); if (!m) continue;
      n.textContent = text.replace(m[0], m[0].replace(/\d/g, '0'));
      SC.tick(n, text, 1100);
    }
  }, { threshold: 0.6 });
  const watchStats = () => {
    if (reduced) return;
    for (const n of document.querySelectorAll('.sc-val')) {
      if (n.dataset.scTick) continue;
      n.dataset.scTick = '1'; n.dataset.final = n.textContent; statIO.observe(n);
    }
  };
  watchStats();

  // Confetti burst from an element (or the middle of the screen).
  SC.confetti = (from) => {
    if (reduced) return;
    const colors = (body.dataset.confetti || '#e2a52b #12704a #13201a #ffffff').split(/\s+/);
    const r = from ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    const box = document.createElement('div'); box.className = 'sc-confetti'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 36; i++) {
      const c = document.createElement('i');
      const ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 220;
      c.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colors[i % colors.length]};` +
        `--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist * .6 + 260}px;--r:${(Math.random() - .5) * 720}deg;` +
        `--t:${1.1 + Math.random() * .7}s;--d:${Math.random() * .12}s`;
      box.appendChild(c);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 2200);
  };

  // A checkmark that draws itself, for success states.
  SC.check = (color = 'currentColor') =>
    `<svg class="sc-check" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>`;

  // Segmented controls: a pill slides to the selected option.
  for (const seg of document.querySelectorAll('.seg, [data-seg]')) {
    const btns = [...seg.querySelectorAll('button[aria-pressed]')];
    if (btns.length < 2) continue;
    seg.classList.add('sc-seg');
    const pill = document.createElement('span'); pill.className = 'sc-pill'; pill.setAttribute('aria-hidden', 'true');
    seg.appendChild(pill);
    const place = () => {
      const on = btns.find((b) => b.getAttribute('aria-pressed') === 'true'); if (!on) return;
      pill.style.borderRadius = getComputedStyle(on).borderRadius;
      Object.assign(pill.style, { left: on.offsetLeft + 'px', top: on.offsetTop + 'px', width: on.offsetWidth + 'px', height: on.offsetHeight + 'px' });
    };
    seg.classList.add('sc-seg-on');
    new MutationObserver(place).observe(seg, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    addEventListener('resize', place); place();
  }

  // Gentle idle pulse on the hero's main button.
  const cta = hero && hero.querySelector('a.btn, .btns a, .cta, a[class*="btn"]');
  if (cta && !reduced) cta.classList.add('sc-idle');

  // Staggered entrances: number the cards in each grid.
  const numberCards = () => {
    const groups = new Map();
    for (const c of document.querySelectorAll('.sc-lift')) {
      const p = c.parentElement; groups.set(p, (groups.get(p) || 0) + 1);
      c.style.setProperty('--i', groups.get(p) - 1);
    }
  };
  numberCards();

  // ---------- Floating navigation ----------
  // <body data-nav="Features#features|Plans#plans|FAQ#faq" data-nav-brand="NorthRoute" data-nav-cta="Try it|../web/">
  // A frosted pill: top centre on wide screens, a bottom tab bar on phones (thumb reach).
  // It tucks away while you scroll down to read and comes back when you scroll up,
  // never while it has keyboard focus. The section you're reading is highlighted.
  const navSpec = document.body.dataset.nav;
  if (navSpec && !document.querySelector('.sc-float')) {
    const nav = document.createElement('nav');
    nav.className = 'sc-float';
    nav.setAttribute('aria-label', 'On this page');
    const brand = document.body.dataset.navBrand;
    if (brand) { const b = document.createElement('a'); b.className = 'sc-float-brand'; b.href = '#'; b.textContent = brand; nav.append(b); }
    const list = document.createElement('div'); list.className = 'sc-float-links';
    const links = navSpec.split('|').map((spec) => {
      const at = spec.indexOf('#');
      const a = document.createElement('a'); a.textContent = spec.slice(0, at).trim(); a.href = spec.slice(at);
      list.append(a); return a;
    });
    nav.append(list);
    const cta = document.body.dataset.navCta;
    if (cta) { const [label, href] = cta.split('|'); const c = document.createElement('a'); c.className = 'sc-float-cta'; c.textContent = label; c.href = href; nav.append(c); }
    const skip = document.querySelector('.skip, .skip-link, a[href="#main"]');
    (skip ? skip.after(nav) : document.body.prepend(nav));
    document.body.classList.add('sc-has-float');

    // Highlight the section in view.
    const targets = links.map((a) => [a, document.getElementById(a.hash.slice(1))]).filter(([, t]) => t);
    // The current section is the last one whose top has passed a third of the way down.
    const mark = () => {
      let current = null;
      for (const [a, t] of targets) if (t.getBoundingClientRect().top <= innerHeight / 3) current = a;
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = targets.at(-1)?.[0] ?? current; // at the very bottom
      for (const [a] of targets) { const on = a === current; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); }
    };
    let marking = false;
    addEventListener('scroll', () => { if (!marking) { marking = true; requestAnimationFrame(() => { mark(); marking = false; }); } }, { passive: true });
    addEventListener('resize', mark); mark();

    // Follows your finger: scrolling down slides the bar out by exactly as far as you scrolled
    // (fading as it goes), scrolling up brings it back the same way, like a phone browser's own
    // toolbar. When scrolling stops, it settles fully in or fully out, whichever is nearer.
    // Near the top of the page, or while a link in it has keyboard focus, it always shows.
    const phone = matchMedia('(max-width: 700px)'); // bottom tab bar there (see motion.css)
    let lastY = scrollY, hidden = 0, ticking = false, settle = 0;
    const span = () => nav.offsetHeight + 24;
    const place = (px) => {
      const max = span();
      hidden = Math.max(0, Math.min(max, px));
      nav.style.setProperty('--sc-hide', `${(phone.matches ? 1 : -1) * hidden}px`);
      nav.style.setProperty('--sc-hide-p', String(hidden / max));
      nav.classList.toggle('away', hidden >= max); // fully out: links can't be clicked by accident
    };
    const update = () => {
      ticking = false;
      const maxY = document.documentElement.scrollHeight - innerHeight;
      const y = Math.min(Math.max(scrollY, 0), Math.max(maxY, 0)); // ignore iPhone bounce past either end
      const dy = y - lastY;
      lastY = y;
      clearTimeout(settle);
      if (y < 120 || nav.matches(':focus-within')) { nav.classList.remove('sc-dragging'); place(0); return; }
      nav.classList.add('sc-dragging'); // no easing while following the finger
      place(hidden + dy);
      settle = setTimeout(() => { nav.classList.remove('sc-dragging'); place(hidden > span() / 2 ? span() : 0); }, 140);
    };
    if (!reduced) addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    nav.addEventListener('focusin', () => { clearTimeout(settle); nav.classList.remove('sc-dragging'); place(0); });
  }

  // Content can be redrawn after load (site-content.js), so re-run these when it is.
  let later = 0;
  new MutationObserver(() => { cancelAnimationFrame(later); later = requestAnimationFrame(() => { watchStats(); numberCards(); }); })
    .observe(body, { childList: true, subtree: true });
})();
