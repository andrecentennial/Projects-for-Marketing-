// The starter pictures come from ../shared/scenes.js, so the site has no image files to download.
const $ = (id) => document.getElementById(id);

const SCENES = [
  ['Negril, just before dark', 'sea', ['#3a2a63', '#ff8a5b'], ['#4b2f5e', '#3d3b78', '#1d1838'], '#ffe08a', 1.5],
  ['Blue Mountain ridge', 'hills', ['#9fd0e6', '#f5e7c8'], ['#6d9bb5', '#3d7188', '#1f4a57'], '#fff6d8', 1.33],
  ['Night lights downtown', 'city', ['#0d1838', '#51407f'], ['#28315f', '#1a2147', '#0c1029'], '#ffd27a', 0.8],
  ['Flat calm', 'sea', ['#bfe6ea', '#fdf3df'], ['#8cb9c4', '#4fa3b3', '#e4cf9f'], '#ffffff', 1.78],
  ['Autumn hills', 'hills', ['#f6cf9b', '#fce9d0'], ['#c9764a', '#a34a2c', '#5b2a22'], '#fff3c9', 0.8],
  ['Rush hour, pink sky', 'city', ['#ff9aa8', '#ffe0b8'], ['#c77590', '#854a78', '#43295a'], '#ffeeb0', 1.5],
  ['Storm moving off', 'sea', ['#33434f', '#a9bcc0'], ['#4d6069', '#2f4a57', '#17242b'], '#e9f3f0', 1.33],
  ['First snow', 'hills', ['#b9c9de', '#eef2f8'], ['#dfe7f1', '#b4c4da', '#7d93b3'], '#ffffff', 1.5],
  ['Five in the morning', 'city', ['#1f3a5f', '#f2a977'], ['#4a5578', '#2d3558', '#161b36'], '#ffe2a3', 1.78],
  ['Mango season', 'hills', ['#ffd25e', '#fff0b8'], ['#7fae4d', '#4a8541', '#235233'], '#ffffff', 1.33],
  ['Green water', 'sea', ['#7bd3c0', '#e9f7d8'], ['#4d9c86', '#1f8f86', '#f0dfae'], '#fffbe0', 0.8],
  ['Office block blues', 'city', ['#7fb2dd', '#dcecf7'], ['#6f97bf', '#45709e', '#234a75'], '#f7fbff', 1.33],
];

let photos = SCENES.map(([title, kind, sky, land, sun, ratio], i) => ({
  id: `s${i}`, title, kind, ratio, src: scene({ kind, seed: i * 97 + 11, sky, land, sun, w: Math.round(600 * Math.sqrt(ratio)), h: Math.round(600 / Math.sqrt(ratio)) }),
}));

let saved = new Set();
try { saved = new Set(JSON.parse(localStorage.getItem('gallery-saved')) || []); } catch { /* storage is off */ }
let filter = 'all';
let shown = [];
let open = 0;

const matches = (p) => filter === 'all' || (filter === 'saved' ? saved.has(p.id) : p.kind === filter);

function render() {
  shown = photos.filter(matches);
  $('wall').replaceChildren(...shown.map((photo, i) => {
    const button = document.createElement('button');
    button.style.setProperty('--ratio', photo.ratio);
    const img = document.createElement('img');
    img.src = photo.src;
    img.alt = photo.title;
    button.append(img);
    button.addEventListener('click', () => grow(img, () => { show(i); $('viewer').showModal(); }));
    return button;
  }));
  const empty = { saved: 'Nothing saved yet. Open a photo and tap Save.', mine: 'No photos of yours yet. Tap “Add your photos”. They stay on this device.' };
  $('status').textContent = shown.length ? `${shown.length} ${shown.length === 1 ? 'photo' : 'photos'}` : empty[filter];
}

// The tapped photo grows into the viewer, where the browser supports view transitions.
function grow(from, change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { change(); return; }
  from.style.viewTransitionName = 'photo';
  const move = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    change();
    $('big').style.viewTransitionName = 'photo';
  });
  move.finished.finally(() => { $('big').style.viewTransitionName = ''; });
}

function show(i) {
  open = (i + shown.length) % shown.length;
  const photo = shown[open];
  $('big').src = photo.src;
  $('big').alt = photo.title;
  $('title').textContent = `${photo.title} (${open + 1} of ${shown.length})`;
  $('save').textContent = saved.has(photo.id) ? 'Unsave' : 'Save';
}

document.querySelector('.filters').addEventListener('click', (e) => {
  if (!e.target.dataset.filter) return;
  filter = e.target.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
  render();
});

$('upload').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  const loaded = await Promise.all(files.map((file) => new Promise((resolve) => {
    const src = URL.createObjectURL(file); // the photo is read on this device and never uploaded
    const img = new Image();
    img.onload = () => resolve({ id: `m${Date.now()}${Math.random()}`, title: file.name.replace(/\.\w+$/, ''), kind: 'mine', src, ratio: Math.min(2.4, Math.max(0.6, img.width / img.height)) });
    img.onerror = () => { URL.revokeObjectURL(src); resolve(null); };
    img.src = src;
  })));
  const good = loaded.filter(Boolean);
  photos = [...good, ...photos];
  render();
  if (good.length < files.length) $('status').textContent = `${files.length - good.length} file(s) couldn’t be opened as a picture. Try JPG or PNG.`;
  e.target.value = '';
});

$('save').addEventListener('click', () => {
  const { id } = shown[open];
  if (saved.has(id)) saved.delete(id); else saved.add(id);
  try { localStorage.setItem('gallery-saved', JSON.stringify([...saved].filter((s) => s.startsWith('s')))); } catch { /* storage is off */ }
  show(open);
});
$('prev').addEventListener('click', () => show(open - 1));
$('next').addEventListener('click', () => show(open + 1));
$('close').addEventListener('click', () => $('viewer').close());
$('viewer').addEventListener('close', render);
$('viewer').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') show(open - 1);
  if (e.key === 'ArrowRight') show(open + 1);
});
let touchX = 0;
$('big').addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
$('big').addEventListener('touchend', (e) => {
  const moved = e.changedTouches[0].clientX - touchX;
  if (Math.abs(moved) > 50) show(open + (moved < 0 ? 1 : -1));
});

render();
