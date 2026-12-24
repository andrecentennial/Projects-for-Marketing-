const KEY = 'countdowns';
const $ = (id) => document.getElementById(id);

// Always offers the next New Year and the next Jamaican Independence Day (6 August).
function builtIn() {
  const now = new Date();
  const next = (month, day) => {
    const date = new Date(now.getFullYear(), month, day);
    return date > now ? date : new Date(now.getFullYear() + 1, month, day);
  };
  return [
    { id: 'newyear', title: `New Year ${next(0, 1).getFullYear()}`, at: next(0, 1).getTime() },
    { id: 'jamaica', title: 'Jamaican Independence Day', at: next(7, 6).getTime() },
  ];
}

let mine = [];
try { mine = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* storage is off */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* storage is off */ } };

const events = [...builtIn()];
const all = () => [...events, ...mine];
let active = all()[0];
let celebrated = null;

// Pure function: easy to test, and correct even if the tab was asleep.
function timeLeft(at, now) {
  const total = Math.max(0, Math.ceil((at - now) / 1000));
  return { total, d: Math.floor(total / 86400), h: Math.floor(total / 3600) % 24, m: Math.floor(total / 60) % 60, s: total % 60 };
}

function tick() {
  const left = timeLeft(active.at, Date.now());
  $('d').textContent = left.d;
  for (const unit of ['h', 'm', 's']) $(unit).textContent = String(left[unit]).padStart(2, '0');
  document.title = left.total ? `${left.d}d ${left.h}h to ${active.title}` : active.title;
  const over = left.total === 0;
  if (over && celebrated !== active.id) {
    celebrated = active.id;
    $('over').textContent = `It’s here: ${active.title}!`;
    confetti();
  }
}

function choose(event) {
  active = event;
  celebrated = null;
  $('name').textContent = event.title;
  $('when').textContent = new Date(event.at).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
  $('over').textContent = '';
  drawList();
  tick();
}

function drawList() {
  $('list').replaceChildren(...all().map((event) => {
    const li = document.createElement('li');
    const pick = document.createElement('button');
    pick.className = 'pick';
    const days = document.createElement('span');
    const { total, d } = timeLeft(event.at, Date.now());
    days.textContent = total ? (d ? `${d} ${d === 1 ? 'day' : 'days'}` : 'Today or tomorrow') : 'Done';
    pick.append(event.title, days);
    if (event.id === active.id) pick.setAttribute('aria-current', 'true');
    pick.addEventListener('click', () => { choose(event); scrollTo({ top: 0 }); });
    li.append(pick);
    if (mine.includes(event)) {
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove ${event.title}`);
      remove.addEventListener('click', () => {
        mine = mine.filter((e) => e !== event);
        save();
        if (active === event) choose(all()[0]); else drawList();
      });
      li.append(remove);
    }
    return li;
  }));
}

$('add').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const at = new Date(form.elements.date.value).getTime();
  const error = form.querySelector('.error');
  error.textContent = at > Date.now() ? '' : 'Pick a date and time that hasn’t happened yet.';
  if (error.textContent) return;
  const event = { id: `e${Date.now()}`, title: form.elements.title.value.trim() || 'My countdown', at };
  mine.push(event);
  save();
  form.reset();
  form.closest('details').open = false;
  choose(event);
  scrollTo({ top: 0 });
});

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = $('confetti');
  const ctx = canvas.getContext('2d');
  canvas.width = innerWidth; canvas.height = innerHeight;
  const bits = Array.from({ length: 160 }, () => ({ x: Math.random() * innerWidth, y: -Math.random() * innerHeight, v: 2 + Math.random() * 4, spin: Math.random() * 6, size: 6 + Math.random() * 8, hue: ['#ff5d8f', '#ffe9f0', '#ffc145', '#46d5c5'][Math.floor(Math.random() * 4)] }));
  const end = performance.now() + 6000;
  (function frame(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (now > end) return;
    for (const b of bits) {
      b.y += b.v; b.spin += 0.08;
      ctx.save();
      ctx.translate(b.x + Math.sin(b.spin) * 14, b.y);
      ctx.rotate(b.spin);
      ctx.fillStyle = b.hue;
      ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  })(performance.now());
}

choose(active);
setInterval(tick, 250); // four times a second, so the display never visibly skips a second
