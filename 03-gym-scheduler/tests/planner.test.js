import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCsv } from '../web/importer.js';
import { planBreaks, breaksCsv, fmtDay, toMinutes } from '../web/planner.js';

const sample = readFileSync(new URL('../sample_data/dayforce_export_sample.csv', import.meta.url), 'utf8');
const expected = JSON.parse(readFileSync(new URL('./fixtures/sample_plan.json', import.meta.url), 'utf8'));
const stamp = (m) => new Date(m * 60000).toISOString().slice(0, 16).replace('T', ' ');

test('web planner gives exactly the same plan as the Python planner', () => {
  const plan = planBreaks(loadCsv(sample), 1);
  assert.deepEqual(plan.breaks.map((b) => [b.name, b.kind, stamp(b.start), b.minutes]), expected.breaks);
  assert.deepEqual(plan.problems, expected.problems);
});

test('reads Dayforce column spellings and rejects bad rows clearly', () => {
  const alt = 'Employee,EmployeeId,Shift Date,Start Time,End Time,Job\n"Lee, Ana",9,2026-12-21,9:00,17:00,Desk\n';
  const [s] = loadCsv(alt);
  assert.equal(s.name, 'Lee, Ana');
  assert.equal(s.end - s.start, 480);
  assert.throws(() => loadCsv('Name,Date\nA,2026-12-21\n'), /missing a column/);
  assert.throws(() => loadCsv('Name,EmployeeId,Date,Start,End,Role\nA,1,2026-12-21,17:00,09:00,Desk\n'), /Line 2: shift ends before/);
  assert.throws(() => loadCsv('Name,EmployeeId,Date,Start,End,Role\nA,1,31/02/2026,09:00,17:00,Desk\n'), /Line 2: can't read the date/);
});

test('per-area coverage and CSV export', () => {
  const plan = planBreaks(loadCsv(sample), { 'Front Desk': 2 });
  assert.ok(plan.problems.some((p) => p.includes('Front Desk drops below 2')));
  const csv = breaksCsv(plan);
  assert.match(csv, /^Date,Employee,Role,Break,Start,End\n/);
  assert.equal(csv.trim().split('\n').length, plan.breaks.length + 1);
  assert.equal(fmtDay(toMinutes('2026-12-21', '06:00')), 'Mon Dec 21');
});

test('Ontario ESA: a 12-hour shift with one meal break is flagged; an 8-hour shift is not', async () => {
  const { esaCheck } = await import('../web/planner.js');
  const csv = 'Name,EmployeeId,Date,Start,End,Role\nLong,1,2026-12-21,08:00,20:00,Desk\nNormal,2,2026-12-21,09:00,17:00,Desk\nCover,3,2026-12-21,07:00,21:00,Desk\n';
  const shifts = loadCsv(csv);
  const plan = planBreaks(shifts, 1);
  const flags = esaCheck(shifts, plan.breaks);
  assert.ok(flags.some((f) => f.startsWith('Long ') && /ESA/.test(f)), flags.join('\n'));
  assert.ok(!flags.some((f) => f.startsWith('Normal ')));
  // a second meal break fixes it
  const extra = { employeeId: '1', name: 'Long', role: 'Desk', kind: 'meal', start: toMinutes('2026-12-21', '15:00'), minutes: 30 };
  assert.ok(!esaCheck(shifts, [...plan.breaks, extra]).some((f) => f.startsWith('Long ')));
});

test('re-plan from now keeps breaks already taken and never schedules in the past', async () => {
  const { replan } = await import('../web/planner.js');
  const shifts = loadCsv(sample);
  const first = planBreaks(shifts, 1);
  const day = first.breaks[0].start;
  const now = day + 60; // an hour after the first break started
  const taken = first.breaks.filter((b) => b.start < now);
  const again = replan(shifts, first, now, 1);
  for (const b of taken) assert.ok(again.breaks.some((x) => x.employeeId === b.employeeId && x.kind === b.kind && x.start === b.start), 'kept as taken');
  for (const b of again.breaks.filter((x) => !taken.includes(x))) assert.ok(b.start >= now, 'new breaks start after now');
});

test('script in name: break plan CSV never exports a live spreadsheet formula', async () => {
  const csv = 'Name,EmployeeId,Date,Start,End,Role\n"=cmd|\' /C calc\'!A0",1,2026-12-21,09:00,17:00,Desk\n<script>alert(1)</script>,2,2026-12-21,09:00,17:00,Desk\n';
  const out = breaksCsv(planBreaks(loadCsv(csv), 0));
  assert.ok(!/\n[^,]*,=|,=/.test(out.replace(/'=/g, '')), out);
  assert.match(out, /'=cmd/);
  assert.match(out, /<script>alert\(1\)<\/script>/); // plain text in a CSV is harmless; it's never put into a page as HTML
});

test('a big week plans quickly, and a too-big file gets a clear message instead of freezing', () => {
  let csv = 'Name,EmployeeId,Date,Start,End,Role\n';
  for (let i = 0; i < 1500; i++) csv += `Person ${i},${i},2026-12-${21 + (i % 7)},0${7 + (i % 3)}:00,1${5 + (i % 3)}:00,${['Desk', 'Floor', 'Pool'][i % 3]}\n`;
  const t0 = Date.now();
  const plan = planBreaks(loadCsv(csv), 1);
  assert.ok(Date.now() - t0 < 3000, `took ${Date.now() - t0} ms`);
  assert.equal(plan.breaks.length, 3000);
  assert.throws(() => loadCsv('Name,EmployeeId,Date,Start,End,Role\n' + 'A,1,2026-12-21,09:00,17:00,Desk\n'.repeat(2600)), /up to 2,500/);
});

test('shifts of 10 to 10.5 hours get one legal meal; longer ones are reported', async () => {
  const { esaCheck, fmtTime } = await import('../web/planner.js');
  const plan = (end) => { const s = [{ name: 'A', employeeId: '1', role: 'D', start: toMinutes('2026-12-21', '08:00'), end: toMinutes('2026-12-21', end) }]; const { breaks } = planBreaks(s, 0); return [fmtTime(breaks.find((b) => b.kind === 'meal').start), esaCheck(s, breaks).length]; };
  assert.deepEqual(plan('18:15'), ['12:45', 0]);
  assert.deepEqual(plan('18:30'), ['13:00', 0]); // 5 hours, meal, 5 hours
  assert.equal(plan('18:45')[1], 1);
});
