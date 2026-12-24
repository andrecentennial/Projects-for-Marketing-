// name, colour, diameter (km), distance from the Sun (million km), year (Earth days),
// day length sunrise to sunrise (hours), mean longitude on 1 Jan 2000 (degrees), a sentence.
// Figures rounded from NASA's planetary fact sheets.
const PLANETS = [
  ['Mercury', '#b9b0a6', 4879, 57.9, 88, 4222.6, 252.3, 'The smallest planet and the fastest: its year is over in 88 days.'],
  ['Venus', '#f0cf8e', 12104, 108.2, 224.7, 2802, 182, 'Hotter than Mercury, because its thick air traps the heat. It also spins backwards.'],
  ['Earth', '#4c9bff', 12756, 149.6, 365.2, 24, 100.5, 'Home. The only planet we know of with oceans on its surface.'],
  ['Mars', '#e8683f', 6792, 228, 687, 24.7, 355.5, 'Its day is only about 40 minutes longer than ours.'],
  ['Jupiter', '#e0b48a', 142984, 778.5, 4331, 9.9, 34.4, 'The giant. It spins so fast that its day lasts under ten hours.'],
  ['Saturn', '#ecd9a0', 120536, 1432, 10747, 10.7, 49.9, 'Its rings are mostly water ice, from grains to house-sized chunks.'],
  ['Uranus', '#9fe5e8', 51118, 2867, 30589, 17.2, 313.2, 'It is tipped on its side, so it rolls around the Sun.'],
  ['Neptune', '#5877ff', 49528, 4515, 59800, 16.1, 304.9, 'The farthest planet. One trip around the Sun takes about 164 years.'],
].map(([name, colour, size, distance, year, day, start, about]) => ({ name, colour, size, distance, year, day, start, about }));

const $ = (id) => document.getElementById(id);
const canvas = $('space');
const ctx = canvas.getContext('2d');
const DAY = 86400000;
const EPOCH = Date.UTC(2000, 0, 1, 12);

let days = (Date.now() - EPOCH) / DAY; // simulated days since 1 Jan 2000
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let selected = PLANETS[2];
let width, height, last;

// Square roots squeeze huge ranges while keeping the order right.
const orbit = (p) => Math.sqrt(p.distance / 4515);
const radius = (p) => 3 + 15 * Math.sqrt(p.size / 142984);
const daysPerSecond = () => 0.5 * 2000 ** ($('speed').value / 100); // from half a day to 1,000 days a second

const stars = Array.from({ length: 260 }, () => [Math.random(), Math.random(), Math.random() * 1.3 + 0.3]);

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  width = innerWidth; height = innerHeight;
  canvas.width = width * ratio; canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function place(p) { // where a planet is on screen
  const angle = (p.start / 360 + days / p.year) * Math.PI * 2;
  const tilt = Math.sin($('tilt').value * Math.PI / 180);
  const zoom = 1 + ($('zoom').value / 100) * 5;
  const r = orbit(p) * Math.min(width * 0.44, 620) * zoom;
  const cx = width / 2, cy = height * 0.36;
  return { x: cx + r * Math.cos(angle), y: cy - r * Math.sin(angle) * tilt, r, tilt, cx, cy, size: radius(p) * Math.sqrt(zoom), depth: -Math.sin(angle) };
}

function ball(x, y, r, colour, sunX, sunY) { // lit on the side that faces the Sun
  const d = Math.hypot(sunX - x, sunY - y) || 1;
  const light = ctx.createRadialGradient(x + (sunX - x) / d * r * 0.55, y + (sunY - y) / d * r * 0.55, r * 0.1, x, y, r * 1.25);
  light.addColorStop(0, '#fff'); light.addColorStop(0.25, colour); light.addColorStop(1, '#05081c');
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}

function draw() {
  ctx.fillStyle = '#0a1030';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#c9d6ff';
  for (const [x, y, s] of stars) { ctx.globalAlpha = s / 1.7; ctx.fillRect(x * width, y * height, s, s); }
  ctx.globalAlpha = 1;

  const spots = PLANETS.map((p) => ({ p, ...place(p) }));
  for (const s of spots) {
    ctx.strokeStyle = s.p === selected ? '#ffd36b' : '#3a4680';
    ctx.lineWidth = s.p === selected ? 2 : 1;
    ctx.beginPath(); ctx.ellipse(s.cx, s.cy, s.r, s.r * s.tilt, 0, 0, 7); ctx.stroke();
  }
  const { cx, cy } = spots[0];
  const sunSize = 11 * Math.sqrt(1 + ($('zoom').value / 100) * 5);
  const drawSun = () => {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, sunSize * 3.2);
    glow.addColorStop(0, '#fff6d0'); glow.addColorStop(0.3, '#ffd36b'); glow.addColorStop(0.36, '#ff9c3a66'); glow.addColorStop(1, '#ff9c3a00');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, sunSize * 3.2, 0, 7); ctx.fill();
  };
  // Farthest first, so nearer planets pass in front of the Sun and each other.
  let sunDrawn = false;
  for (const s of spots.sort((a, b) => a.depth * a.r - b.depth * b.r)) {
    if (!sunDrawn && s.depth > 0) { drawSun(); sunDrawn = true; }
    const ring = (from, to) => {
      ctx.strokeStyle = '#d9c48c'; ctx.lineWidth = s.size * 0.35;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.size * 1.8, s.size * 1.8 * Math.max(0.2, s.tilt * 0.6), -0.35, from, to); ctx.stroke();
    };
    if (s.p.name === 'Saturn') ring(Math.PI, Math.PI * 2);
    ball(s.x, s.y, s.size, s.p.colour, cx, cy);
    if (s.p.name === 'Saturn') ring(0, Math.PI);
    if (s.p === selected) {
      ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size + 7, 0, 7); ctx.stroke();
      ctx.fillStyle = '#eaf0ff'; ctx.font = '500 16px Jost, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(s.p.name, s.x, s.y - s.size - 14);
    }
  }
  if (!sunDrawn) drawSun();
}

let shownDate = '';
function frame(now) {
  const seconds = Math.min(0.1, (now - (last ?? now)) / 1000);
  last = now;
  if (playing) days += seconds * daysPerSecond();
  draw();
  const text = new Date(EPOCH + days * DAY).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  if (text !== shownDate) { $('date').textContent = text; shownDate = text; }
  requestAnimationFrame(frame);
}

const length = (hours) => (hours > 100 ? `${Math.round(hours / 24)} Earth days` : `${hours} hours`);
const period = (d) => (d > 1000 ? `${(d / 365.25).toFixed(1)} Earth years` : `${Math.round(d)} Earth days`);

function select(p) {
  selected = p;
  $('name').textContent = p.name;
  $('about').textContent = p.about;
  $('numbers').innerHTML = [['Width', `${p.size.toLocaleString()} km`], ['From the Sun', `${p.distance.toLocaleString()} million km`], ['One year', period(p.year)], ['One day', length(p.day)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  document.querySelectorAll('.planets button').forEach((b, i) => b.setAttribute('aria-pressed', String(PLANETS[i] === p)));
}

for (const p of PLANETS) {
  const button = document.createElement('button');
  button.innerHTML = `<i style="--c:${p.colour}"></i>${p.name}`;
  button.addEventListener('click', () => select(p));
  document.querySelector('.planets').append(button);
}
const label = () => { $('play').textContent = playing ? 'Pause' : 'Play'; };
$('play').addEventListener('click', () => { playing = !playing; label(); });

// Tap a planet, or drag up and down to tilt.
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, tilt: Number($('tilt').value), moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
  if (drag.moved) $('tilt').value = drag.tilt + (e.clientY - drag.y) / 4;
});
canvas.addEventListener('pointerup', (e) => {
  if (drag && !drag.moved) {
    const near = PLANETS.map((p) => { const s = place(p); return { p, d: Math.hypot(s.x - e.clientX, s.y - e.clientY) - s.size }; }).sort((a, b) => a.d - b.d)[0];
    if (near.d < 24) select(near.p);
  }
  drag = null;
});
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); $('zoom').value = Number($('zoom').value) - e.deltaY / 12; }, { passive: false });

addEventListener('resize', resize);
resize(); label(); select(selected);
requestAnimationFrame(frame);
