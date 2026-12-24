const $ = (id) => document.getElementById(id);
const KEY = 'porchlight';

// ---------- Sample people and posts. Pictures come from ../shared/scenes.js ----------
const PEOPLE = { kemar: ['Kemar', '#a8456b'], nadia: ['Nadia', '#2f7f79'], ling: ['Ling', '#5a4fb0'], omar: ['Omar', '#a35a16'], you: ['You', '#15304a'] };
const picture = (kind, seed, sky, land, sun) => scene({ kind, seed, sky, land, sun, w: 700, h: 700 });
const SAMPLES = [
  { id: 'p1', by: 'nadia', place: 'Negril', src: picture('sea', 41, ['#2d2a68', '#ff9b62'], ['#4a3a72', '#38408a', '#17193c'], '#ffe6a0'), text: 'Stayed ten more minutes and got this.', likes: 128, comments: [['kemar', 'Worth missing the bus for.'], ['ling', 'That stripe of light!']] },
  { id: 'p2', by: 'ling', place: 'Downtown', src: picture('city', 77, ['#14224a', '#8a5a94'], ['#2c3768', '#1c2650', '#0d1330'], '#ffd98a'), text: 'Every window is somebody’s Tuesday.', likes: 86, comments: [['omar', 'Spotted my office.']] },
  { id: 'p3', by: 'omar', place: 'Blue Mountains', src: picture('hills', 15, ['#8fc9dd', '#fbeccb'], ['#6fa3b0', '#3f7f7d', '#1d4f4a'], '#fffbe6'), text: 'Up at four for this. My legs have questions.', likes: 203, comments: [] },
  { id: 'p4', by: 'kemar', place: 'By the lake', src: picture('sea', 90, ['#b7dfe6', '#fff3e0'], ['#7fb0bd', '#3f94a8', '#e2cd9d'], '#ffffff'), text: 'Flat water, loud birds.', likes: 54, comments: [['nadia', 'Bring me next time.']] },
  { id: 'p5', by: 'nadia', place: 'Fall drive', src: picture('hills', 33, ['#f3bd7c', '#fdeacb'], ['#d17a3f', '#a5482a', '#582620'], '#fff6cf'), text: 'The two weeks a year when the whole hill shows off.', likes: 171, comments: [] },
];
const STORIES = [
  { by: 'kemar', pictures: [['sea', 5, ['#ff9aa8', '#ffe7c4'], ['#b56a86', '#7a5c9a', '#392a55'], '#fff2c4'], ['city', 6, ['#7cb8e4', '#e2f0f8'], ['#6b97c2', '#3f6d9e', '#214873'], '#ffffff']] },
  { by: 'ling', pictures: [['city', 21, ['#ffb27a', '#ffe6bb'], ['#c9788a', '#874c78', '#422857'], '#fff0b8']] },
  { by: 'omar', pictures: [['hills', 52, ['#ffd566', '#fff2c0'], ['#86b255', '#4d8845', '#245536'], '#ffffff'], ['hills', 53, ['#b5c8e0', '#eef3fa'], ['#dbe5f0', '#aec1d9', '#7489aa'], '#ffffff']] },
  { by: 'nadia', pictures: [['sea', 64, ['#74cfbd', '#ecf8da'], ['#489884', '#1b8a82', '#eedcaa'], '#fffce4']] },
].map((s) => ({ ...s, pictures: s.pictures.map((p) => picture(...p)) }));
const LOOKS = { Plain: 'none', Warm: 'sepia(.35) saturate(1.4)', Faded: 'contrast(.85) brightness(1.1) saturate(.8)', 'Black and white': 'grayscale(1) contrast(1.1)', Punchy: 'contrast(1.2) saturate(1.5)' };

// ---------- What you've done, saved on this device ----------
let state = { liked: [], saved: [], following: [], comments: {}, mine: [], seen: [] };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* storage is off */ }
function save() { // returns false when the browser has no room left, or storage is off
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
const toggle = (list, id) => { state[list] = state[list].includes(id) ? state[list].filter((x) => x !== id) : [...state[list], id]; save(); };
const posts = () => [...state.mine, ...SAMPLES];

// ---------- A post ----------
const el = (tag, props = {}, ...children) => { // builds elements with textContent, so typed HTML can't run
  const { ariaLabel, ariaHidden, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (ariaLabel) node.setAttribute('aria-label', ariaLabel); // older Firefox ignores the .ariaLabel shortcut
  if (ariaHidden) node.setAttribute('aria-hidden', ariaHidden);
  node.append(...children);
  return node;
};
const ICONS = { like: 'M12 3l7 8v10H5V11zM10 21v-6h4v6', save: 'M6 3h12v18l-6-5-6 5z' };
const icon = (name) => { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`; return s.firstChild; };

function postCard(post) {
  const [name, colour] = PEOPLE[post.by];
  const card = el('article', { className: 'post' });
  const badge = el('i', { textContent: name[0], ariaHidden: 'true' });
  badge.style.setProperty('--c', colour);
  const by = el('div', { className: 'by' }, badge, el('div', {}, el('strong', { textContent: name }), el('span', { textContent: post.place })));
  if (post.by !== 'you') {
    const follow = el('button');
    const label = () => { const on = state.following.includes(post.by); follow.textContent = on ? 'Following' : 'Follow'; follow.setAttribute('aria-label', `${on ? 'Following' : 'Follow'} ${name}`); follow.setAttribute('aria-pressed', String(on)); };
    follow.addEventListener('click', () => { toggle('following', post.by); renderFeed(); });
    label();
    by.append(follow);
  } else {
    const remove = el('button', { textContent: 'Delete' });
    remove.addEventListener('click', () => {
      if (remove.textContent === 'Delete') { remove.textContent = 'Tap again to delete'; return; }
      state.mine = state.mine.filter((p) => p.id !== post.id);
      save(); $('single').close(); renderAll();
    });
    by.append(remove);
  }

  const image = el('img', { src: post.src, alt: `${name}’s photo. ${post.text}`, loading: 'lazy' });
  image.style.filter = LOOKS[post.look] || 'none';
  const frame = el('button', { className: 'frame', ariaLabel: `Like ${name}’s photo: double tap` }, image);

  const like = el('button', { className: 'like' });
  const drawLike = () => {
    const on = state.liked.includes(post.id), n = post.likes + (on ? 1 : 0);
    like.replaceChildren(icon('like'), `${n}`);
    like.classList.toggle('on', on);
    like.setAttribute('aria-pressed', String(on));
    like.setAttribute('aria-label', `Like, ${n}`);
  };
  like.addEventListener('click', () => { toggle('liked', post.id); drawLike(); });
  let lastTap = 0;
  frame.addEventListener('click', () => { // two quick taps leave a light on
    if (Date.now() - lastTap < 350) {
      if (!state.liked.includes(post.id)) { toggle('liked', post.id); drawLike(); }
      frame.classList.remove('lit'); void frame.offsetWidth; frame.classList.add('lit');
      lastTap = 0;
    } else lastTap = Date.now();
  });

  const keep = el('button', { className: 'save' });
  const drawKeep = () => { const on = state.saved.includes(post.id); keep.replaceChildren(icon('save'), on ? 'Saved' : 'Save'); keep.classList.toggle('on', on); keep.setAttribute('aria-pressed', String(on)); };
  keep.addEventListener('click', () => { toggle('saved', post.id); drawKeep(); renderYou(); });
  drawLike(); drawKeep();

  const list = el('ul');
  const drawComments = () => list.replaceChildren(...[...(post.comments || []), ...(state.comments[post.id] || []).map((t) => ['you', t])]
    .map(([who, text]) => el('li', {}, el('strong', { textContent: `${PEOPLE[who][0]} ` }), text)));
  drawComments();
  const input = el('input', { placeholder: 'Add a comment', ariaLabel: `Comment on ${name}’s photo`, maxLength: 200 });
  const form = el('form', {}, input, el('button', { textContent: 'Send' }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    state.comments[post.id] = [...(state.comments[post.id] || []), input.value.trim()];
    save(); input.value = ''; drawComments();
  });

  card.append(by, frame, el('div', { className: 'acts' }, like, keep));
  if (post.text) card.append(el('p', { textContent: post.text }));
  card.append(list, form);
  return card;
}

function gridOf(list) {
  return list.map((post) => {
    const img = el('img', { src: post.src, alt: `${PEOPLE[post.by][0]}: ${post.text || 'photo'}` });
    img.style.filter = LOOKS[post.look] || 'none';
    const button = el('button', {}, img);
    button.addEventListener('click', () => { $('single').querySelector('div').replaceChildren(postCard(post)); $('single').showModal(); });
    return button;
  });
}

// ---------- Screens ----------
const renderFeed = () => $('feed').replaceChildren(...posts().map(postCard));
function renderSearch() {
  const q = $('query').value.trim().toLowerCase();
  const words = { p1: 'beach sea sunset', p2: 'city night', p3: 'mountain hills', p4: 'beach water', p5: 'autumn hills' };
  const found = posts().filter((p) => `${PEOPLE[p.by][0]} ${p.place} ${p.text} ${words[p.id] || ''}`.toLowerCase().includes(q));
  $('matches').textContent = found.length ? '' : `Nothing for “${$('query').value.trim()}”. Try a name or a place.`;
  $('results').replaceChildren(...gridOf(found));
}
let tab = 'mine';
function renderYou() {
  const list = tab === 'mine' ? state.mine : posts().filter((p) => state.saved.includes(p.id));
  $('you-stats').textContent = `${state.mine.length} ${state.mine.length === 1 ? 'post' : 'posts'}, following ${state.following.length}`;
  $('you-empty').textContent = list.length ? '' : tab === 'mine' ? 'No posts yet. Tap Post to share your first photo.' : 'Nothing saved yet. Tap Save under a photo to keep it here.';
  $('you-grid').replaceChildren(...gridOf(list));
}
function renderAll() { renderFeed(); renderSearch(); renderYou(); }

function go(view) {
  document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== `view-${view}`; });
  document.querySelectorAll('[data-view]').forEach((b) => (b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  scrollTo(0, 0);
}
document.querySelector('body > nav').addEventListener('click', (e) => { if (e.target.dataset.view) { renderAll(); go(e.target.dataset.view); } });
$('query').addEventListener('input', renderSearch);
document.querySelector('.tabs').addEventListener('click', (e) => {
  if (!e.target.dataset.tab) return;
  tab = e.target.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
  renderYou();
});
document.querySelector('.shut').addEventListener('click', () => $('single').close());
$('single').addEventListener('close', renderFeed);

// ---------- Making a post ----------
let photo = null;
const looks = el('div');
Object.keys(LOOKS).forEach((name, i) => looks.append(el('label', {}, el('input', { type: 'radio', name: 'look', value: name, checked: i === 0 }), name)));
$('looks').append(looks);
$('looks').addEventListener('change', (e) => { $('preview').style.filter = LOOKS[e.target.value]; });

$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    const bitmap = await createImageBitmap(file);
    const size = Math.min(900, bitmap.width, bitmap.height); // crop to a square and shrink, so it fits in browser storage
    const crop = Math.min(bitmap.width, bitmap.height);
    const canvas = el('canvas', { width: size, height: size });
    canvas.getContext('2d').drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, size, size);
    photo = canvas.toDataURL('image/jpeg', 0.8);
    $('preview').src = photo;
    $('preview').hidden = false; $('drop-text').hidden = true; $('looks').hidden = false;
    $('compose-error').textContent = '';
  } catch {
    $('compose-error').textContent = 'That file couldn’t be opened as a photo. Try a JPG or PNG.';
  }
});
$('compose').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!photo) { $('compose-error').textContent = 'Choose a photo first.'; $('file').focus(); return; }
  state.mine.unshift({ id: `m${Date.now()}`, by: 'you', place: new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric' }), src: photo, look: $('compose').elements.look.value, text: $('caption').value.trim(), likes: 0, comments: [] });
  if (!save()) {
    state.mine.shift();
    $('compose-error').textContent = 'This browser has no room for another photo. Delete one of your posts, then share again.';
    return;
  }
  $('compose').reset();
  photo = null;
  $('preview').hidden = true; $('preview').style.filter = 'none'; $('drop-text').hidden = false; $('looks').hidden = true;
  renderAll();
  go('home');
});

// ---------- Stories ----------
let who = 0, which = 0, progress = 0, playing = null;
function renderStories() {
  $('stories').replaceChildren(...STORIES.map((s, i) => {
    const seen = state.seen.includes(s.by);
    const button = el('button', { className: seen ? 'seen' : '', ariaLabel: `${PEOPLE[s.by][0]}’s story${seen ? ', seen' : ''}` }, el('img', { src: s.pictures[0], alt: '' }), PEOPLE[s.by][0]);
    button.addEventListener('click', () => { who = i; which = 0; $('story').showModal(); showStory(); });
    return button;
  }));
}
function showStory() {
  const s = STORIES[who];
  if (!state.seen.includes(s.by)) { state.seen.push(s.by); save(); }
  $('story').querySelector('strong').textContent = PEOPLE[s.by][0];
  Object.assign($('story').querySelector('img'), { src: s.pictures[which], alt: `Picture ${which + 1} of ${s.pictures.length} in ${PEOPLE[s.by][0]}’s story` });
  $('story').querySelector('.ticks').replaceChildren(...s.pictures.map((_, i) => { const t = el('i'); t.style.setProperty('--p', i < which ? 1 : 0); return t; }));
  progress = 0;
  clearInterval(playing);
  // With reduced motion on, stories wait for you to press Next.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  playing = setInterval(() => {
    progress += 0.01;
    $('story').querySelectorAll('.ticks i')[which]?.style.setProperty('--p', progress);
    if (progress >= 1) moveStory(1);
  }, 50);
}
function moveStory(by) {
  which += by;
  if (which >= STORIES[who].pictures.length) { who++; which = 0; } else if (which < 0) { who = Math.max(0, who - 1); which = 0; }
  if (who >= STORIES.length) $('story').close(); else showStory();
}
$('story-next').addEventListener('click', () => moveStory(1));
$('story-prev').addEventListener('click', () => moveStory(-1));
$('story-close').addEventListener('click', () => $('story').close());
$('story').addEventListener('close', () => { clearInterval(playing); renderStories(); });

renderStories(); renderAll();
