import { loadCsv, planBreaks, replan, takeOff, whoCanCover, personDays, personIcs, esaCheck, coverageGaps, hoursCheck, breaksCsv, fmtDay, fmtTime, dayKey, toMinutes } from './planner.js';

const $ = (id) => document.getElementById(id);
const el = (tag, { ariaLabel, ...props } = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); if (ariaLabel) n.setAttribute('aria-label', ariaLabel); n.append(...kids.filter((k) => k != null)); return n; };
let shifts = [];
let plan = null;
let undo = []; // same-day changes: { shifts, plan, now } from before each one
let now = {}; // per day: breaks before this minute have happened and are never moved

function useText(text) {
  $('err').textContent = '';
  try {
    shifts = loadCsv(text);
    if (!shifts.length) throw new Error('No shifts found in the file.');
  } catch (e) {
    $('err').textContent = e.message;
    $('settings').hidden = $('result').hidden = $('today').hidden = $('mine').hidden = true;
    return;
  }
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
        el('div', { className: 'tl' }, el('span'), hours,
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

$('file').addEventListener('change', async (e) => { const f = e.target.files?.[0]; if (f) useText(await f.text()); });
$('sample').addEventListener('click', async () => {
  try { useText(await (await fetch('../sample_data/dayforce_export_sample.csv')).text()); }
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
drop.addEventListener('drop', async (e) => { const f = e.dataTransfer.files?.[0]; if (f) useText(await f.text()); });
