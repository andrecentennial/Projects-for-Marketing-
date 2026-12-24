const $ = (id) => document.getElementById(id);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let current = 0, playing = false, at = 0, dragging = false; // at = where we are, in steps
let shuffle = false, repeat = false, tab = 'all', spin = 0;
let queue = []; // song ids chosen with "Play next"
const trail = []; // songs already played, for Back
let liked = [];
try { liked = JSON.parse(localStorage.getItem('riddim-liked')) || []; } catch { /* storage is off */ }

const song = () => SONGS[current];

// ---------- Playing ----------
async function start() {
  playing = true;
  drawButtons();
  await Synth.play(song(), Math.floor(at));
}
function pause() { at = Synth.position() ?? at; playing = false; Synth.stop(); drawButtons(); }

function load(index, { remember = true, autoplay = true } = {}) {
  if (remember && index !== current) trail.push(current);
  current = index; at = 0;
  drawNow(); drawList();
  if (autoplay) start(); else if (playing) pause();
}
function skip() {
  if (queue.length) {
    const id = queue.shift();
    return load(SONGS.findIndex((s) => s.id === id));
  }
  if (shuffle) {
    const others = SONGS.map((_, i) => i).filter((i) => i !== current);
    return load(others[Math.floor(Math.random() * others.length)]);
  }
  return load((current + 1) % SONGS.length);
}
Synth.onEnd = () => { if (repeat) { at = 0; start(); } else skip(); };

$('play').addEventListener('click', () => (playing ? pause() : start()));
$('next').addEventListener('click', skip);
$('prev').addEventListener('click', () => {
  // As on most players: early in a song goes back one, later restarts it.
  if (at * Synth.stepLength(song()) > 3 || !trail.length) { at = 0; if (playing) start(); return; }
  load(trail.pop(), { remember: false });
});
$('shuffle').addEventListener('click', () => { shuffle = !shuffle; drawButtons(); });
$('repeat').addEventListener('click', () => { repeat = !repeat; drawButtons(); });
$('volume').addEventListener('input', () => Synth.setVolume($('volume').value / 100));
$('seek').addEventListener('input', () => { dragging = true; at = $('seek').value / 1000 * Synth.steps(song()); drawTime(); });
$('seek').addEventListener('change', () => { dragging = false; if (playing) start(); });
addEventListener('keydown', (e) => {
  if (e.key === ' ' && !/INPUT|BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); $('play').click(); }
});

// ---------- Drawing ----------
function drawButtons() {
  $('play').textContent = playing ? 'Pause' : 'Play';
  $('shuffle').setAttribute('aria-pressed', String(shuffle));
  $('repeat').setAttribute('aria-pressed', String(repeat));
}
function drawNow() {
  const s = song();
  document.documentElement.style.setProperty('--song', s.colour);
  document.documentElement.style.setProperty('--on', s.ink);
  $('title').textContent = s.title;
  $('style').textContent = `${s.style}, ${s.bpm} beats a minute`;
  $('length').textContent = clock(Synth.seconds(s));
  drawTime();
}
function drawTime() {
  const text = clock(at * Synth.stepLength(song()));
  if ($('at').textContent !== text) { $('at').textContent = text; $('seek').setAttribute('aria-valuetext', text); }
  if (!dragging) $('seek').value = at / Synth.steps(song()) * 1000;
}

function drawList() {
  const words = $('search').value.trim().toLowerCase();
  const source = tab === 'queue' ? queue.map((id) => SONGS.find((s) => s.id === id)) : SONGS.filter((s) => tab === 'all' || liked.includes(s.id));
  const list = source.filter((s) => `${s.title} ${s.style}`.toLowerCase().includes(words));
  $('empty').textContent = list.length ? '' : words ? 'No songs match that.' : tab === 'liked' ? 'No liked songs yet. Tap Like beside one.' : 'Nothing lined up. Tap “Play next” beside a song.';
  $('list').replaceChildren(...list.map((s) => {
    const index = SONGS.indexOf(s), on = liked.includes(s.id);
    const li = document.createElement('li');
    li.innerHTML = `<button class="song" ${index === current ? 'aria-current="true"' : ''}><i style="--c:${s.colour};--d:${s.ink}"></i><strong>${s.title}</strong><span>${s.style}, ${clock(Synth.seconds(s))}</span></button>
      <button class="like" aria-pressed="${on}" aria-label="Like ${s.title}">${on ? 'Liked' : 'Like'}</button><button class="add">${tab === 'queue' ? 'Remove' : 'Play next'}</button>`;
    const [play, like, add] = li.children;
    play.addEventListener('click', () => load(index));
    like.addEventListener('click', () => {
      liked = on ? liked.filter((id) => id !== s.id) : [...liked, s.id];
      try { localStorage.setItem('riddim-liked', JSON.stringify(liked)); } catch { /* storage is off */ }
      drawList();
    });
    add.setAttribute('aria-label', tab === 'queue' ? `Remove ${s.title}` : `Play next: ${s.title}`);
    add.addEventListener('click', () => {
      if (tab === 'queue') { queue.splice(queue.indexOf(s.id), 1); drawList(); return; }
      queue = [s.id, ...queue.filter((id) => id !== s.id)];
      add.textContent = 'Added';
      setTimeout(() => { add.textContent = 'Play next'; }, 900);
    });
    return li;
  }));
}
$('search').addEventListener('input', drawList);
document.querySelector('.tabs').addEventListener('click', (e) => {
  if (!e.target.dataset.tab) return;
  tab = e.target.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
  drawList();
});

// The record's edge ripples with the sound.
const pen = $('disc').getContext('2d');
function drawDisc() {
  const { ink, colour } = song(), levels = playing && !still ? Synth.levels() : [];
  pen.clearRect(0, 0, 640, 640);
  pen.save(); pen.translate(320, 320); pen.rotate(spin);
  pen.fillStyle = ink; pen.beginPath();
  for (let i = 0; i <= 96; i++) {
    const mirror = i % 96 < 48 ? i % 96 : 96 - i % 96;
    const r = 250 + (levels[mirror] || 0) / 255 * 64, a = i / 96 * Math.PI * 2;
    pen.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  pen.fill();
  pen.strokeStyle = colour; pen.globalAlpha = 0.28; pen.lineWidth = 2;
  for (let r = 120; r < 246; r += 14) { pen.beginPath(); pen.arc(0, 0, r, 0, 7); pen.stroke(); }
  pen.globalAlpha = 1; pen.fillStyle = colour; pen.beginPath(); pen.arc(0, 0, 100, 0, 7); pen.fill();
  pen.fillStyle = ink; // the label shows the drum pattern: outer dots are the kick, inner dots the offbeat
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 - Math.PI / 2;
    for (const [line, r] of [[song().kick, 80], [song().skank, 54]]) { pen.beginPath(); pen.arc(Math.cos(a) * r, Math.sin(a) * r, line[i] === 'x' ? 8 : 2.5, 0, 7); pen.fill(); }
  }
  pen.beginPath(); pen.arc(0, 0, 14, 0, 7); pen.fill();
  pen.restore();
}
(function frame() {
  if (playing && !dragging) { at = Synth.position() ?? at; drawTime(); if (!still) spin += 0.012; }
  drawDisc();
  requestAnimationFrame(frame);
})();

drawNow(); drawButtons(); drawList();
