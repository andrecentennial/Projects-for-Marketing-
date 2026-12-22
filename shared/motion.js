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

  if (reduced) return;
  document.documentElement.classList.add('motion-ready');

  // Floating glyphs in the hero.
  const glyphs = (body.dataset.floaters || '').split(/\s+/).filter(Boolean);
  let floaters = [];
  if (hero && glyphs.length) {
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
  if (finePointer) {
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
  sections.forEach((s) => {
    // Anything already on screen shows at once, so nothing flickers on load.
    const r = s.getBoundingClientRect();
    if (r.top < innerHeight) return;
    s.classList.add('sc-reveal');
    io.observe(s);
  });
})();
