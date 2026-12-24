// The logo trick: 876 is Jamaica's area code, so as you scroll, the F in 87Fix turns into a 6.
//
// It's a scroll-driven morph. The F and the 6 are drawn with the same list of points, so every
// in-between shape is just a mix of the two. The page's scroll position decides the mix, which
// means scrolling back up turns the 6 into an F again.
//
// Without JavaScript, or with reduced motion on, people see the plain logo in the heading.
(() => {
  const heading = document.querySelector('.logo');
  if (!heading || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Same commands, same order; only the numbers differ.
  const SHAPE = 'M# #C# # # # # #L# #L# #L# #C# # # # # #L# #L# #L# #L# #L# #L# #L# #C# # # # # #Z';
  const F = [0, 30, 0, 13, 13, 0, 30, 0, 102, 0, 102, 32, 59, 32, 53, 32, 41, 32, 41, 32, 41, 50, 60, 50, 60, 80, 41, 80, 41, 101, 41, 101, 41, 130, 27, 130, 14, 130, 0, 130];
  const SIX = [0, 68, 0, 24, 26, 0, 68, 0, 92, 0, 92, 30, 70, 30, 54, 30, 43, 36, 41, 52, 41, 52, 60, 50, 60, 79, 41, 79, 41, 101, 60, 101, 60, 130, 22, 130, 0, 108, 0, 68];
  const mix = (a, b, t) => a + (b - a) * t;
  const shape = (t) => { let i = 0; return SHAPE.replace(/#/g, () => { const n = mix(F[i], SIX[i], t); i++; return n.toFixed(2); }); };
  const between = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
  const ease = (t) => t * t * (3 - 2 * t);

  const logo = document.createElement('a');
  logo.className = 'morph';
  logo.href = '#';
  logo.setAttribute('aria-label', '87Fix, back to the top');
  logo.innerHTML = `87<svg class="six" viewBox="0 0 106 130" aria-hidden="true"><path class="bowl" pathLength="1" stroke-dasharray="1 1" d="M57 64.5H66A25.5 25.5 0 0 1 66 115.5H57"/><path class="f"/></svg><span class="ix">ix</span>`;
  const [letter, bowl, ix] = ['.f', '.bowl', '.ix'].map((s) => logo.querySelector(s));
  const bar = document.createElement('div'); // a slim strip for the small logo, so it never covers the menu
  bar.className = 'topbar';
  document.body.append(bar, logo);
  document.documentElement.classList.add('has-morph');

  let from, size, small, distance, shown = -1;

  function measure() { // where the heading sits when the page is at the top
    const box = heading.getBoundingClientRect(), style = getComputedStyle(heading);
    size = parseFloat(style.fontSize);
    from = { x: box.left, y: box.top + scrollY };
    small = { size: innerWidth < 700 || innerHeight < 500 ? 34 : 46, x: Math.max(20, (innerWidth - 1180) / 2) , y: -3 };
    logo.style.fontSize = `${size}px`;
    // Shrink just fast enough that the text below never catches up with the logo.
    distance = Math.max(90, from.y + size - small.y - small.size);
    draw(true);
  }

  function draw(force) {
    const goal = between(scrollY, 0, distance);
    // Ease towards the scroll position, so a flick of the thumb still looks smooth.
    const t = force || shown < 0 || Math.abs(goal - shown) < 0.002 ? goal : shown + (goal - shown) * 0.22;
    if (t === shown && !force) return;
    shown = t;
    const scale = mix(1, small.size / size, t), turn = ease(between(t, 0.12, 0.92));
    logo.style.transform = `translate(${mix(from.x, small.x, t)}px, ${mix(from.y, small.y, t)}px) scale(${scale})`;
    letter.setAttribute('d', shape(turn));
    bowl.style.strokeDashoffset = 1 - turn;
    bowl.style.visibility = turn < 0.01 ? 'hidden' : 'visible';
    ix.style.opacity = 1 - between(t, 0.35, 0.8);
    ix.style.transform = `translateX(${-0.5 * turn}em) scale(${mix(1, 0.6, turn)})`;
    bar.style.opacity = between(t, 0.86, 1);
    const isSmall = t > 0.9;
    logo.classList.toggle('small', isSmall);
    logo.tabIndex = isSmall ? 0 : -1;
    if (isSmall) logo.removeAttribute('aria-hidden'); else logo.setAttribute('aria-hidden', 'true'); // the heading already says it
    if (t !== goal) requestAnimationFrame(() => draw());
  }

  let waiting = false;
  addEventListener('scroll', () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; draw(); });
  }, { passive: true });
  addEventListener('resize', measure);
  document.fonts?.ready.then(measure); // letter widths change once the font arrives
  measure();
})();
