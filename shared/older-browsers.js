// Helps browsers that are a few years old show these pages properly. New ones skip all of it.
//
//   light-dark()   colours for light and dark mode (missing before Safari 17.5, Chrome 123, Firefox 120)
//   :has()         highlights the option you picked (missing before Safari 15.4, Chrome 105, Firefox 121)
//   color-mix()    tints (missing before Safari 16.2, Chrome 111, Firefox 113)
//   dvh            the real height of a phone screen (missing before Safari 15.4, Chrome 108)
//
// It reads the page's stylesheets, swaps in plain values, and puts them back in the same order.
(() => {
  const pen = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (pen && !pen.roundRect) pen.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); }; // square corners beat no car

  const can = (...question) => Boolean(window.CSS && CSS.supports(...question));
  const missing = {
    lightDark: !can('color', 'light-dark(#000, #fff)'),
    mix: !can('color', 'color-mix(in srgb, red, blue)'),
    has: !can('selector(:has(a))'),
    dvh: !can('height', '1dvh'),
  };
  if (!Object.values(missing).some(Boolean)) return;

  // Replaces every name(...) in some CSS. choose() gets the parts between the commas.
  function swap(css, name, choose) {
    let out = '', from = 0;
    for (;;) {
      const at = css.indexOf(`${name}(`, from);
      if (at < 0) return out + css.slice(from);
      let depth = 0, i = at + name.length, start = i + 1;
      const parts = [];
      for (; i < css.length; i++) {
        if (css[i] === '(') depth++;
        else if (css[i] === ')' && --depth === 0) break;
        else if (css[i] === ',' && depth === 1) { parts.push(css.slice(start, i)); start = i + 1; }
      }
      parts.push(css.slice(start, i));
      out += css.slice(from, at) + swap(choose(parts.map((p) => p.trim())), name, choose);
      from = i + 1;
    }
  }

  const system = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => ({ dark: true, light: false }[document.documentElement.dataset.theme] ?? system.matches);

  function plain(css) {
    let text = css;
    if (missing.lightDark) text = swap(text, 'light-dark', ([light, dark = light]) => (isDark() ? dark : light));
    if (missing.mix) text = swap(text, 'color-mix', ([, first, second]) => (/transparent/.test(second) ? first.replace(/\s[\d.]+%$/, '') : isDark() ? '#8d99ad' : first.replace(/\s[\d.]+%$/, '')));
    if (missing.dvh) text = text.replace(/([\d.]+)dvh/g, '$1vh');
    if (missing.has) text = text.replace(/:has\(:checked\)/g, '.has-checked').replace(/:has\(:focus-visible\)/g, ':focus-within');
    return text;
  }

  const sheets = [];
  const apply = () => sheets.forEach((s) => { s.node.textContent = plain(s.css); });

  async function start() {
    for (const node of document.querySelectorAll('style, link[rel=stylesheet]')) {
      if (node.tagName === 'STYLE') { sheets.push({ node, css: node.textContent }); continue; }
      if (new URL(node.href).origin !== location.origin) continue; // fonts
      try {
        const reply = await fetch(node.href);
        if (!reply.ok) continue;
        const style = document.createElement('style');
        style.textContent = '';
        sheets.push({ node: style, css: await reply.text(), link: node });
      } catch { /* opened as a file: leave this stylesheet alone */ }
    }
    apply();
    for (const s of sheets) if (s.link) s.link.replaceWith(s.node);
    document.documentElement.dataset.olderBrowser = 'ready';
  }
  start();
  if (missing.lightDark) {
    system.addEventListener?.('change', apply);
    new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  if (missing.has) {
    const mark = () => document.querySelectorAll('label').forEach((label) => label.classList.toggle('has-checked', Boolean(label.querySelector(':checked'))));
    addEventListener('change', mark);
    new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
    mark();
  }
})();
