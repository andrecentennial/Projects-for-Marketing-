import { readRows, findTable, guessColumns, missingColumns, dateOrder, toShifts, FIELDS, OPTIONAL } from './importer.js';
import { planBreaks, replan, takeOff, whoCanCover, personDays, personIcs, esaCheck, coverageGaps, hoursCheck, breaksCsv, fmtDay, fmtTime, dayKey, toMinutes } from './planner.js';

const $ = (id) => document.getElementById(id);
const el = (tag, { ariaLabel, ...props } = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); if (ariaLabel) n.setAttribute('aria-label', ariaLabel); n.append(...kids.filter((k) => k != null)); return n; };
let shifts = [];
let plan = null;
let undo = []; // same-day changes: { shifts, plan, now } from before each one
let now = {}; // per day: breaks before this minute have happened and are never moved

// ---- 1. Reading the file ----
let table = null; // the open file: { head, body }
let latestFile = 0; // so a slow file can't replace one chosen after it

async function openFile(file) {
  const turn = ++latestFile;
  startOver();
  try {
    const rows = await readRows(await file.arrayBuffer());
    if (turn !== latestFile) return;
    table = findTable(rows);
    const map = { ...guessColumns(table), ...remembered(table) };
    if (missingColumns(map).length || dateOrder(table, map) === 'ask' && !map.order) askColumns(map);
    else useColumns(map);
  } catch (e) { if (turn === latestFile) $('err').textContent = e.message; }
}
function startOver() {
  table = null;
  $('err').textContent = $('read').textContent = '';
  $('match').hidden = $('rematch').hidden = $('settings').hidden = $('result').hidden = $('today').hidden = $('mine').hidden = true;
}

// Columns matched by hand are remembered in this browser, so next week's file just opens. Only the
// column headings are kept, never anything about staff.
const COLUMNS_KEY = 'breakboard.columns.v1';
const headings = (t) => t.head.join('|');
function remembered(t) {
  try {
    const saved = JSON.parse(localStorage.getItem(COLUMNS_KEY));
    if (saved?.headings !== headings(t)) return {};
    const fits = Object.keys(FIELDS).every((f) => Number.isInteger(saved.map[f]) && saved.map[f] < t.head.length && saved.map[f] >= (OPTIONAL[f] ? -1 : 0));
    return fits ? saved.map : {};
  } catch { return {}; }
}

/** Shows the "match the columns" step, filled in with whatever is known so far. */
function askColumns(map) {
  const example = (i) => table.body.find((r) => r.cells[i])?.cells[i] || '';
  const columns = table.head.map((h, i) => [i, h, example(i)]).filter(([, h, eg]) => h || eg);
  $('match-fields').replaceChildren(...Object.entries(FIELDS).map(([f, label]) => {
    const select = el('select', { name: f }, option('', 'Choose a column'),
      ...columns.map(([i, h, eg]) => option(i, `${h || `Column ${i + 1}`}${eg ? ` (like ${eg.slice(0, 24)})` : ''}`)),
      OPTIONAL[f] ? option(-1, OPTIONAL[f]) : null);
    select.value = map[f] ?? '';
    return el('label', {}, label, select);
  }));
  $('order').value = map.order || '';
  $('match').hidden = false;
  showOrder();
}
const chosenColumns = () => Object.fromEntries([...$('match-fields').querySelectorAll('select')].map((s) => [s.name, s.value === '' ? undefined : +s.value]));
function showOrder() {
  let ask = false;
  try { ask = dateOrder(table, chosenColumns()) === 'ask'; } catch { /* mixed orders: explained when they continue */ }
  $('order-row').hidden = !ask;
}
$('match-fields').addEventListener('change', showOrder);
$('match').addEventListener('submit', (e) => {
  e.preventDefault();
  const map = { ...chosenColumns(), order: $('order').value };
  $('err').textContent = '';
  const missing = missingColumns(map);
  if (missing.length) { $('err').textContent = `Choose a column for: ${missing.map((f) => FIELDS[f].toLowerCase()).join(', ')}.`; return; }
  if (!$('order-row').hidden && !map.order) { $('err').textContent = 'Choose how the dates are written.'; return; }
  if (useColumns(map)) {
    try { localStorage.setItem(COLUMNS_KEY, JSON.stringify({ headings: headings(table), map })); } catch { /* private mode: asks again next time */ }
    $('match').hidden = true;
    $('rematch').focus();
  }
});
$('rematch').addEventListener('click', () => {
  askColumns(lastMap);
  $('match-fields').querySelector('select').focus();
});

let lastMap = {};
function useColumns(map) {
  let result;
  try {
    const order = dateOrder(table, map);
    result = toShifts(table, map, order === 'ask' ? map.order : order);
  } catch (e) { // maybe the wrong column was picked, so let them change it
    $('settings').hidden = $('result').hidden = $('today').hidden = $('mine').hidden = $('rematch').hidden = true;
    askColumns(map);
    $('err').textContent = e.message;
    return false;
  }
  lastMap = map;
  shifts = result.shifts;
  const days = shifts.map((s) => s.start), first = fmtDay(Math.min(...days)), last = fmtDay(Math.max(...days));
  $('read').textContent = `Read ${shifts.length} shift${shifts.length === 1 ? '' : 's'}, ${first === last ? first : `${first} to ${last}`}.${result.skipped ? ` Skipped ${result.skipped} row${result.skipped === 1 ? '' : 's'} with no times, such as days off.` : ''}`;
  $('rematch').hidden = false;
  undo = []; now = {}; plan = null; $('changed').replaceChildren();
  const roles = [...new Set(shifts.map((s) => s.role))].sort();
  // Per area: the usual minimum, plus an optional busy time (after-work rush, a class) that
  // needs more people. Leave the busy time empty to skip it.
  $('cov').replaceChildren(...roles.map((r) => el('fieldset', { className: 'area' },
    el('legend', { textContent: r }),
    el('label', {}, 'Usually', el('input', { type: 'number', min: 0, max: 20, value: 1, name: 'base', inputMode: 'numeric' })),
    el('label', {}, 'Busy from', el('input', { type: 'time', name: 'from', step: 900 })),
    el('label', {}, 'to', el('input', { type: 'time', name: 'to', step: 900 })),
    el('label', {}, 'needs', el('input', { type: 'number', min: 0, max: 20, value: 2, name: 'need', inputMode: 'numeric' })))));
  for (const [i, f] of [...$('cov').children].entries()) f.dataset.role = roles[i];
  $('settings').hidden = false;
  run();
  return true;
}

function run() {
  const need = Object.fromEntries([...$('cov').querySelectorAll('fieldset')].map((f) => {
    const v = (n) => f.querySelector(`[name=${n}]`).value;
    const base = Math.max(0, +v('base') || 0);
    const busy = v('from') && v('to') && v('from') < v('to') ? [{ from: v('from'), to: v('to'), need: Math.max(0, +v('need') || 0) }] : [];
    return [f.dataset.role, { base, busy }];
  }));
  plan = plan && Object.keys(now).length ? replan(shifts, plan, now, need) : planBreaks(shifts, need);
  plan.problems = [...coverageGaps(shifts, need), ...plan.problems, ...esaCheck(shifts, plan.breaks), ...hoursCheck(shifts)];
  render();
}

function render() {
  const people = new Set(shifts.map((s) => s.employeeId)).size;
  $('summary').replaceChildren(`${plan.breaks.length} breaks for ${people} people across ${new Set(shifts.map((s) => dayKey(s.start))).size} day(s). `,
    plan.problems.length ? el('span', { className: 'bad', textContent: `${plan.problems.length} need attention:` }) : el('span', { className: 'ok', textContent: 'Every area stays covered.' }));
  // Success state: a checkmark draws itself and a little confetti falls.
  const ok = $('summary').querySelector('.ok');
  if (ok && window.SC) { ok.insertAdjacentHTML('afterbegin', window.SC.check()); window.SC.confetti(ok); }
  $('problems').replaceChildren(...plan.problems.map((p) => el('li', { textContent: p })));

  const byDay = new Map();
  for (const s of shifts) (byDay.get(dayKey(s.start)) || byDay.set(dayKey(s.start), []).get(dayKey(s.start))).push(s);
  const days = [...byDay.keys()].sort().map((day) => {
    const ds = byDay.get(day);
    const from = Math.floor(Math.min(...ds.map((s) => s.start)) / 60) * 60;
    const to = Math.ceil(Math.max(...ds.map((s) => s.end)) / 60) * 60;
    const pct = (m) => `${((m - from) / (to - from)) * 100}%`;
    const wid = (a, b) => `${((b - a) / (to - from)) * 100}%`;
    const hours = el('div', { className: 'hours' });
    for (let h = from; h <= to; h += 120) hours.append(el('span', { textContent: fmtTime(h), style: `left:${pct(h)}` }));
    const roles = [...new Set(ds.map((s) => s.role))].sort();
    return el('div', { className: 'day' }, el('h3', { textContent: fmtDay(ds[0].start) }),
      ...roles.map((role) => el('div', {}, el('div', { className: 'role', textContent: role }),
        el('div', { className: 'tl' }, el('span'), hours.cloneNode(true), // a copy each: one element can only be in one place
          ...ds.filter((s) => s.role === role).sort((a, b) => a.start - b.start).flatMap((s) => {
            const bs = plan.breaks.filter((b) => b.employeeId === s.employeeId && b.start >= s.start && b.start < s.end);
            const label = `${s.name}: shift ${fmtTime(s.start)}–${fmtTime(s.end)}; ${bs.map((b) => `${b.kind} ${fmtTime(b.start)}–${fmtTime(b.start + b.minutes)}`).join(', ') || 'no break needed'}`;
            const track = el('div', { className: 'track', role: 'img', ariaLabel: label },
              el('div', { className: 'bar shift', style: `left:${pct(s.start)};width:${wid(s.start, s.end)}` }),
              ...bs.map((b) => el('div', { className: `bar ${b.kind}`, title: `${b.kind} ${fmtTime(b.start)}`, style: `left:${pct(b.start)};width:${wid(b.start, b.start + b.minutes)}` })));
            return [el('span', { className: 'name', textContent: s.name, title: s.name }), track];
          })))));
  });
  $('days').replaceChildren(...days);
  fillToday(); fillPeople();
  $('result').hidden = $('today').hidden = $('mine').hidden = false;
}

// ---- Same-day change: someone called in sick or went home ----
const option = (value, text) => el('option', { value, textContent: text });
const keepChoice = (select, options) => { const was = select.value; select.replaceChildren(...options); if ([...select.options].some((o) => o.value === was)) select.value = was; };
const hrs = (m) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
function fillToday() {
  const sorted = [...shifts].sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
  keepChoice($('who'), sorted.map((s) => option(`${s.start}|${s.employeeId}`, `${fmtDay(s.start)}: ${s.name}, ${s.role} ${fmtTime(s.start)}–${fmtTime(s.end)}`)));
  $('undo').hidden = !undo.length;
  $('off').disabled = !sorted.length;
}
$('off').addEventListener('click', () => {
  const [start, ...id] = $('who').value.split('|');
  const gone = shifts.find((s) => s.start === +start && s.employeeId === id.join('|'));
  if (!gone) return;
  const at = $('when').value ? toMinutes(dayKey(gone.start), $('when').value) : gone.start;
  if (at >= gone.end) { $('changed').replaceChildren(el('p', { className: 'bad', textContent: `That shift ended at ${fmtTime(gone.end)}. Pick an earlier time.` })); return; }
  undo.push({ shifts, plan, now });
  shifts = takeOff(shifts, gone.employeeId, gone.start, at);
  const day = dayKey(gone.start);
  now = { ...now, [day]: Math.max(now[day] ?? at, at) };
  run();
  const cover = whoCanCover(shifts, gone, at).slice(0, 5);
  const from = Math.max(at, gone.start);
  $('changed').replaceChildren(
    el('p', { textContent: `${gone.name} is off from ${fmtTime(from)}. Breaks from then on are planned again; earlier ones didn't move.` }),
    cover.length ? el('p', {}, el('b', { textContent: 'Could cover without breaking Ontario hours rules: ' }), cover.map((c) => `${c.name} (${hrs(c.weekMinutes)} this week)`).join(', '), '. Ask them first: BreakBoard only knows this schedule, not their availability.')
      : el('p', { textContent: `Nobody else in ${gone.role} on this schedule can cover ${fmtTime(from)}–${fmtTime(gone.end)} without overlapping a shift or breaking an Ontario hours rule.` }));
});
$('undo').addEventListener('click', () => {
  const last = undo.pop();
  if (!last) return;
  ({ shifts, now } = last); plan = last.plan;
  $('changed').replaceChildren(el('p', { textContent: 'Last change undone.' }));
  render();
});

// ---- One person's schedule, and a calendar file for their phone ----
function fillPeople() {
  const people = [...new Map(shifts.map((s) => [s.employeeId, s.name]))].sort((a, b) => a[1].localeCompare(b[1]));
  keepChoice($('person'), people.map(([id, name]) => option(id, name)));
  showPerson();
}
function showPerson() {
  $('agenda').replaceChildren(...personDays(shifts, plan.breaks, $('person').value).map((d) => el('li', {},
    el('b', { textContent: `${fmtDay(d.start)}, ${fmtTime(d.start)}–${fmtTime(d.end)}` }), ` ${d.role}`,
    el('br'), d.breaks.map((b) => `${b.kind === 'meal' ? 'Meal' : 'Rest'} ${fmtTime(b.start)}–${fmtTime(b.start + b.minutes)}`).join(', ') || 'No break needed')));
}
$('person').addEventListener('change', showPerson);
const save = (text, type, name) => {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
};
$('ics').addEventListener('click', () => {
  const name = $('person').selectedOptions[0]?.textContent || 'schedule';
  save(personIcs(shifts, plan.breaks, $('person').value), 'text/calendar', `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'schedule'}-breaks.ics`);
});

$('file').addEventListener('change', (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openFile(f); }); // emptied, so choosing a corrected file with the same name works
$('sample').addEventListener('click', async () => {
  try { await openFile(await (await fetch('../sample_data/dayforce_export_sample.csv')).blob()); }
  catch { $('err').textContent = 'Could not load the sample. Open this page from a web server or GitHub Pages.'; }
});
$('run').addEventListener('click', run);
$('cov').addEventListener('change', run);
$('csv').addEventListener('click', () => {
  save(breaksCsv(plan), 'text/csv', 'break-plan.csv');
});
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files?.[0]; if (f) openFile(f); });
