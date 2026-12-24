const { CAR, STREET, LEVELS, MAX_STEER } = Parking;
const $ = (id) => document.getElementById(id);
const canvas = $('street');
const ctx = canvas.getContext('2d');
// Phones show part of the street and the view follows the car, so the controls stay on screen.
const phone = matchMedia('(max-width: 799px)');
const sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
const viewHeight = () => {
  if (!sideways.matches && !phone.matches) return STREET.height;
  // Upright: the screen, minus everything from the top of the page to the bottom of the pedals.
  const others = $('reverse').getBoundingClientRect().bottom + scrollY - canvas.getBoundingClientRect().height;
  const room = sideways.matches ? innerHeight - 16 : innerHeight - others - 10;
  return Math.max(5.5, Math.min(sideways.matches ? STREET.height : 11.5, room / canvas.clientWidth * STREET.width));
};
let shownHeight = STREET.height; // metres of street on screen, set by resize()
const viewTop = () => Math.max(0, Math.min(STREET.height - shownHeight, Parking.centre(car)[1] - shownHeight * 0.55));

let level = 0, car, steer, pedal, state, held, moves, seconds, lastDirection, marks;
const keys = new Set();

function reset() {
  car = Parking.start();
  steer = 0; pedal = 0; state = 'ready'; held = 0; moves = 0; seconds = 0; lastDirection = 0; marks = [];
  $('wheel').value = 0;
  $('message').textContent = 'Pull up beside the front car, then reverse into the gap.';
}

// ---------- Drawing (1 unit = 1 metre) ----------
function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const wide = canvas.clientWidth;
  shownHeight = viewHeight();
  canvas.style.height = `${wide * shownHeight / STREET.width}px`;
  canvas.width = wide * ratio;
  canvas.height = wide * ratio * shownHeight / STREET.width;
}
const rounded = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };

function drawCar(cx, cy, heading, colour, wheels = 0) {
  const { length: L, width: W } = CAR;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(heading);
  rounded(-W / 2 + 0.1, -L / 2 + 0.14, W, L, 0.45, '#0004');
  for (const [x, y, turn] of [[-W / 2 + 0.1, L / 2 - CAR.rear, 0], [W / 2 - 0.1, L / 2 - CAR.rear, 0], [-W / 2 + 0.1, L / 2 - CAR.rear - CAR.wheelbase, wheels], [W / 2 - 0.1, L / 2 - CAR.rear - CAR.wheelbase, wheels]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn); rounded(-0.13, -0.34, 0.26, 0.68, 0.08, '#14171b'); ctx.restore();
  }
  rounded(-W / 2, -L / 2, W, L, 0.45, colour);
  rounded(-W / 2 + 0.2, -L / 2 + 1.05, W - 0.4, 0.75, 0.2, '#1d2a38');
  rounded(-W / 2 + 0.24, -L / 2 + 1.85, W - 0.48, 1.3, 0.12, '#fff3');
  rounded(-W / 2 + 0.24, L / 2 - 1.15, W - 0.48, 0.5, 0.18, '#1d2a38');
  rounded(-W / 2 + 0.12, -L / 2 + 0.05, 0.42, 0.2, 0.08, '#fff7c9'); rounded(W / 2 - 0.54, -L / 2 + 0.05, 0.42, 0.2, 0.08, '#fff7c9');
  rounded(-W / 2 + 0.12, L / 2 - 0.22, 0.42, 0.16, 0.06, '#e3261b'); rounded(W / 2 - 0.54, L / 2 - 0.22, 0.42, 0.16, 0.06, '#e3261b');
  ctx.restore();
}

function draw() {
  const scale = canvas.width / STREET.width;
  ctx.setTransform(scale, 0, 0, scale, 0, -viewTop() * scale);
  ctx.fillStyle = '#4a4f57'; ctx.fillRect(0, 0, 10, STREET.height);
  ctx.fillStyle = '#c9c4b8'; ctx.fillRect(STREET.curb, 0, 1, STREET.height);
  ctx.fillStyle = '#8f8b81'; ctx.fillRect(STREET.curb, 0, 0.14, STREET.height);
  ctx.fillStyle = '#ffd400'; for (let y = 0; y < STREET.height; y += 2.6) ctx.fillRect(3.1, y, 0.14, 1.5);

  const { gap } = LEVELS[level], top = STREET.middle - gap / 2;
  ctx.setLineDash([0.4, 0.25]); ctx.lineWidth = 0.1;
  ctx.strokeStyle = Parking.parked(car, level) ? '#6df09a' : '#fff';
  ctx.strokeRect(STREET.parkX - CAR.width / 2 - 0.2, top + 0.1, CAR.width + 0.4, gap - 0.2);
  ctx.setLineDash([]);

  ctx.fillStyle = '#23262b'; for (const [x, y] of marks) ctx.fillRect(x - 0.05, y - 0.05, 0.1, 0.1);

  const half = gap / 2 + CAR.length / 2, m = STREET.middle;
  [[m - half - 5.2, '#8aa0b5'], [m - half, '#e9e5da'], [m + half, '#2f8f83'], [m + half + 5.2, '#b9bcc2']].forEach(([y, c]) => drawCar(STREET.parkX, y, 0, c));
  const [cx, cy] = Parking.centre(car);
  drawCar(cx, cy, car.heading, state === 'crashed' ? '#7d1a12' : '#f04e23', steer * MAX_STEER);
}

// ---------- Game loop: fixed small steps, so it plays the same on every screen ----------
const STEP = 1 / 120;
let last, spare = 0;

function update(dt) {
  if (state === 'crashed' || state === 'done') return;
  if (keys.has('ArrowLeft')) steer = Math.max(-1, steer - 1.8 * dt);
  if (keys.has('ArrowRight')) steer = Math.min(1, steer + 1.8 * dt);
  if (keys.has('ArrowLeft') || keys.has('ArrowRight')) $('wheel').value = steer * 100;
  const drive = keys.has('ArrowUp') ? 1 : keys.has('ArrowDown') ? -1 : pedal;
  if (state === 'ready') { if (!drive) return; state = 'driving'; $('message').textContent = ''; }
  seconds += dt;
  if (drive && drive !== lastDirection) { moves++; lastDirection = drive; }
  car = Parking.step(car, steer, drive, dt);
  if (Math.abs(car.speed) > 0.2 && Math.random() < 0.15) for (const s of [-0.8, 0.8]) marks.push([car.x + Math.cos(car.heading) * s, car.y + Math.sin(car.heading) * s]);
  if (marks.length > 700) marks.splice(0, 100);

  const bump = Parking.hit(car, level);
  if (bump) { state = 'crashed'; car.speed = 0; $('message').textContent = `You touched ${bump}. Press Start again.`; return; }
  held = Parking.parked(car, level) && Math.abs(car.speed) < 0.05 && !drive ? held + dt : 0;
  if (held > 0.8) finish();
}

function finish() {
  state = 'done';
  if (window.SC) SC.confetti(canvas);
  const gap = Math.max(0, Math.round(Parking.curbGap(car) * 100));
  const id = `parking-best-${level}`;
  let best = null;
  try {
    best = Number(localStorage.getItem(id)) || null;
    if (!best || seconds < best) localStorage.setItem(id, seconds.toFixed(1));
  } catch { /* storage is off */ }
  const record = !best || seconds < best ? ' Your best time yet.' : ` Your best is ${best} seconds.`;
  $('message').textContent = `Parked in ${seconds.toFixed(1)} seconds, ${gap} cm from the curb.${record}`;
}

function frame(now) {
  spare += Math.min(0.1, (now - (last ?? now)) / 1000);
  last = now;
  while (spare >= STEP) { update(STEP); spare -= STEP; }
  draw();
  const stats = `${seconds.toFixed(1)} seconds, ${moves} ${moves === 1 ? 'change' : 'changes'} of direction`;
  if ($('stats').textContent !== stats) $('stats').textContent = stats;
  const angle = Math.round(Math.abs(steer) * 100);
  const turn = angle < 4 ? 'straight' : `${angle}% ${steer < 0 ? 'left' : 'right'}`;
  if ($('turn').textContent !== turn) $('turn').textContent = turn;
  requestAnimationFrame(frame);
}

// ---------- Controls ----------
$('wheel').addEventListener('input', () => { steer = $('wheel').value / 100; });
for (const [id, direction] of [['forward', 1], ['reverse', -1]]) {
  const button = $(id);
  const press = (e) => { e.preventDefault(); pedal = direction; button.classList.add('down'); };
  const release = () => { if (pedal === direction) pedal = 0; button.classList.remove('down'); };
  button.addEventListener('pointerdown', (e) => {
    press(e);
    try { button.setPointerCapture(e.pointerId); } catch { /* the finger already lifted */ }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) button.addEventListener(type, release);
  button.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') press(e); });
  button.addEventListener('keyup', release);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}
addEventListener('keydown', (e) => {
  if (e.key.startsWith('Arrow')) { e.preventDefault(); keys.add(e.key); }
  if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) reset();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => { keys.clear(); pedal = 0; });
$('straighten').addEventListener('click', () => { steer = 0; $('wheel').value = 0; });
$('restart').addEventListener('click', reset);

LEVELS.forEach(({ name }, i) => {
  const button = document.createElement('button');
  button.textContent = name;
  button.setAttribute('aria-pressed', String(i === 0));
  button.addEventListener('click', () => {
    level = i;
    document.querySelectorAll('.levels button').forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    reset();
  });
  document.querySelector('.levels').append(button);
});
addEventListener('resize', resize);
// The title or buttons can change height when the font arrives or a line wraps. Resizing waits for the next
// frame, because Safari reports an error if the layout changes while it is being measured.
const watcher = new ResizeObserver(() => requestAnimationFrame(resize));
for (const part of ['.top', '.controls']) watcher.observe(document.querySelector(part));
resize(); reset();
requestAnimationFrame(frame);
