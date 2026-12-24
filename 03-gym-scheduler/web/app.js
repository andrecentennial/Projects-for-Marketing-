import { loadCsv, planBreaks, esaCheck, coverageGaps, hoursCheck, breaksCsv, fmtDay, fmtTime, dayKey } from './planner.js';

const $ = (id) => document.getElementById(id);
const el = (tag, { ariaLabel, ...props } = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); if (ariaLabel) n.setAttribute('aria-label', ariaLabel); n.append(...kids.filter((k) => k != null)); return n; };
let shifts = [];
let plan = null;

function useText(text) {
  $('err').textContent = '';
  try {
    shifts = loadCsv(text);
    if (!shifts.length) throw new Error('No shifts found in the file.');
  } catch (e) {
    $('err').textContent = e.message;
    $('settings').hidden = true; $('result').hidden = true;
    return;
  }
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
  plan = planBreaks(shifts, need);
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
  $('result').hidden = false;
}

$('file').addEventListener('change', async (e) => { const f = e.target.files?.[0]; if (f) useText(await f.text()); });
$('sample').addEventListener('click', async () => {
  try { useText(await (await fetch('../sample_data/dayforce_export_sample.csv')).text()); }
  catch { $('err').textContent = 'Could not load the sample. Open this page from a web server or GitHub Pages.'; }
});
$('run').addEventListener('click', run);
$('cov').addEventListener('change', run);
$('csv').addEventListener('click', () => {
  const a = el('a', { href: URL.createObjectURL(new Blob([breaksCsv(plan)], { type: 'text/csv' })), download: 'break-plan.csv' });
  document.body.append(a); a.click(); a.remove();
});
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', async (e) => { const f = e.dataTransfer.files?.[0]; if (f) useText(await f.text()); });
