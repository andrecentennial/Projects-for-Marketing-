const KEY = 'commute-survey';
const form = document.getElementById('survey');
const done = document.getElementById('done');
const steps = [...form.querySelectorAll('.step')];
const stops = [...document.querySelectorAll('.route li')];
let current = 0;

// ---------- Saving (browser storage can be blocked, so never let it break the form) ----------
const answers = () => {
  const data = new FormData(form);
  return { ...Object.fromEntries(data), better: data.getAll('better') };
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(answers())); } catch { /* storage is off */ } };
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

function restore() {
  for (const [name, value] of Object.entries(load())) {
    const field = form.elements[name];
    if (!field) continue;
    if (name === 'better') field.forEach((box) => { box.checked = value.includes(box.value); });
    else field.value = value;
  }
}

// ---------- Validation ----------
const messages = {
  name: (v) => (v.trim() ? '' : 'Enter your first name.'),
  email: (v) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? '' : 'Enter an email like sam@example.com.'),
  age: (v) => (v === '' || (v >= 13 && v <= 110) ? '' : 'Enter an age from 13 to 110, or leave it blank.'),
  mode: (v) => (v ? '' : 'Pick how you usually travel.'),
  days: (v) => (v ? '' : 'Choose how many days.'),
};

function check(name) {
  const field = form.elements[name];
  // A number box holding text like "abc" reports an empty value, so ask the browser too.
  const text = field.validity?.badInput ? 'Enter an age from 13 to 110, or leave it blank.' : messages[name](field.value);
  document.getElementById(`${name}-error`).textContent = text;
  const inputs = field instanceof RadioNodeList ? [...field] : [field];
  inputs.forEach((el) => {
    if (el.type !== 'radio') el.setAttribute('aria-invalid', String(Boolean(text)));
    el.setAttribute('aria-describedby', `${name}-error`);
  });
  return text ? inputs[0] : null;
}

const stepIsValid = () => {
  const names = Object.keys(messages).filter((n) => steps[current].querySelector(`[name="${n}"]`));
  const bad = names.map(check).filter(Boolean);
  bad[0]?.focus();
  return bad.length === 0;
};

// ---------- Moving between steps ----------
function show(index, focus = true) {
  current = index;
  const finished = index === steps.length;
  form.hidden = finished;
  done.hidden = !finished;
  steps.forEach((s, i) => { s.hidden = i !== index; });
  stops.forEach((s, i) => {
    s.classList.toggle('passed', i < index);
    if (i === index) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
  });
  document.querySelector('.route').style.setProperty('--progress', Math.min(100, index * 50));
  document.getElementById('back').hidden = index === 0;
  document.getElementById('next').textContent = index === steps.length - 1 ? 'See my answers' : 'Next';
  if (finished) {
    summarise();
    const heading = done.querySelector('h2');
    heading.innerHTML = `${window.SC ? SC.check() : ''}Your answers`;
  }
  if (focus) (finished ? done : steps[index]).querySelector('h2').focus();
}

function summarise() {
  const a = answers();
  const rows = [
    ['Name', a.name], ['Email', a.email], ['Age', a.age || 'Not given'], ['Travels by', a.mode],
    ['Trip', `${a.minutes} minutes each way`], ['Days a week', a.days],
    ['Would help', a.better.join(', ') || 'Nothing picked'], ['Comments', a.comments || 'None'],
  ];
  document.getElementById('summary').replaceChildren(...rows.map(([term, detail]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt'); dt.textContent = term;
    const dd = document.createElement('dd'); dd.textContent = detail; // textContent keeps typed HTML harmless
    row.append(dt, dd);
    return row;
  }));
}

function refreshLabels() {
  document.getElementById('minutes-out').textContent = `${form.elements.minutes.value} minutes`;
  document.getElementById('count').textContent = `${form.elements.comments.value.length} of 300`;
}

form.addEventListener('input', (e) => {
  refreshLabels();
  save();
  const error = document.getElementById(`${e.target.name}-error`);
  if (error?.textContent) check(e.target.name); // clear the message as soon as it's fixed
});
form.addEventListener('submit', (e) => { e.preventDefault(); if (stepIsValid()) show(current + 1); });
document.getElementById('back').addEventListener('click', () => show(current - 1));
document.getElementById('edit').addEventListener('click', () => show(0));
document.getElementById('restart').addEventListener('click', () => {
  form.reset();
  try { localStorage.removeItem(KEY); } catch { /* storage is off */ }
  refreshLabels();
  show(0);
});

restore();
refreshLabels();
show(0, false);
