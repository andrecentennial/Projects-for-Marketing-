// Busy times, short-staffing and Ontario hours rules: what managers asked for and what
// per-user tools (Deputy, When I Work) don't plan breaks around.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCsv } from '../web/importer.js';
import { planBreaks, needAt, coverageGaps, hoursCheck, toMinutes } from '../web/planner.js';

const sample = readFileSync(new URL('../sample_data/dayforce_export_sample.csv', import.meta.url), 'utf8');
const shift = (employeeId, name, day, start, end, role = 'Desk') => ({ employeeId, name, role, start: toMinutes(day, start), end: toMinutes(day, end) });

test('busy times raise the need only while they last', () => {
  const rule = { Desk: { base: 1, busy: [{ from: '17:00', to: '20:00', need: 2 }] } };
  const at = (t, len = 15) => needAt(rule, 'Desk', toMinutes('2026-12-21', t), toMinutes('2026-12-21', t) + len);
  assert.equal(at('16:00'), 1);
  assert.equal(at('16:50'), 2, 'a break running into the rush counts as in it');
  assert.equal(at('19:45'), 2);
  assert.equal(at('20:00'), 1);
  assert.equal(needAt(3, 'Anything', 0), 3);
  assert.equal(needAt({ Desk: 2 }, 'Gym', 0), 1, 'areas not listed need 1');
});

test('no busy times: plans exactly as before (still matches the Python planner)', () => {
  const shifts = loadCsv(sample);
  const a = planBreaks(shifts, { 'Front Desk': 1, 'Fitness Floor': 1 });
  const b = planBreaks(shifts, { 'Front Desk': { base: 1 }, 'Fitness Floor': { base: 1, busy: [] } });
  assert.deepEqual(a, b);
});

test('breaks move out of the busy time when they can', () => {
  // Three on the desk 10:00-18:00; the 17:00-18:00 rush needs all three, so nobody's meal or
  // rest may land there (each break has a legal slot before 17:00).
  const shifts = [1, 2, 3].map((i) => shift(String(i), `P${i}`, '2026-12-21', '10:00', '18:00'));
  const plan = planBreaks(shifts, { Desk: { base: 1, busy: [{ from: '17:00', to: '18:00', need: 3 }] } });
  for (const b of plan.breaks) assert.ok(b.start + b.minutes <= toMinutes('2026-12-21', '17:00'), `${b.name} ${b.kind} lands in the rush`);
  assert.deepEqual(plan.problems, []);
  // When the law's break window sits inside the rush (12:00-20:00 shifts: rest 17:30-18:45),
  // the break is still given and the manager is told to add cover.
  const late = [1, 2, 3].map((i) => shift(String(i), `P${i}`, '2026-12-21', '12:00', '20:00'));
  const forced = planBreaks(late, { Desk: { base: 1, busy: [{ from: '17:00', to: '20:00', need: 3 }] } });
  assert.equal(forced.breaks.length, 6);
  assert.ok(forced.problems.some((m) => /Desk drops below 3 on floor during P\d's rest break/.test(m)));
});

test('short-staffing is reported once per stretch, with what to do', () => {
  const shifts = [shift('1', 'Ana', '2026-12-21', '06:00', '14:00'), shift('2', 'Ben', '2026-12-21', '10:00', '20:00')];
  const gaps = coverageGaps(shifts, { Desk: { base: 1, busy: [{ from: '17:00', to: '20:00', need: 2 }] } });
  assert.deepEqual(gaps, ['Mon Dec 21 17:00–20:00: Desk has 1 scheduled but needs 2 — add a shift']);
  assert.deepEqual(coverageGaps(shifts, 1), [], 'always someone on 06:00-20:00');
  assert.deepEqual(coverageGaps([shift('1', 'Ana', '2026-12-21', '06:00', '10:00'), shift('2', 'Ben', '2026-12-21', '12:00', '16:00')], 1),
    ['Mon Dec 21 10:00–12:00: Desk has 0 scheduled but needs 1 — add a shift']);
});

test('Ontario hours: overtime after 44, agreement over 48 a week or 8 a day', () => {
  const week = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
  const nine = week.map((d) => shift('7', 'Cleo', d, '08:00', '17:00')); // 5 × 9 h = 45 h
  const out = hoursCheck(nine);
  assert.ok(out.some((m) => /45h scheduled, so 1h is overtime at 1½×/.test(m)), out.join('\n'));
  assert.equal(out.filter((m) => /in one day/.test(m)).length, 5, 'each 9-hour day flagged');
  const long = [...week, '2026-12-25'].map((d) => shift('8', 'Dev', d, '08:00', '16:30')); // 6 × 8.5 = 51 h
  assert.ok(hoursCheck(long).some((m) => /51h scheduled\. Over 48 hours a week needs their written agreement/.test(m)));
  assert.deepEqual(hoursCheck(week.slice(0, 5).map((d) => shift('9', 'Eve', d, '09:00', '17:00'))), [], '40 h, 8 a day: fine');
});

test('Ontario hours: 8 hours between shifts, unless both total 13 or less', () => {
  const close = [shift('1', 'Fay', '2026-12-21', '14:00', '22:00'), shift('1', 'Fay', '2026-12-22', '04:00', '12:00')];
  assert.ok(hoursCheck(close).some((m) => /only 6h off between Mon Dec 21 22:00 and Tue Dec 22 04:00/.test(m)));
  const short = [shift('2', 'Gus', '2026-12-21', '15:00', '21:00'), shift('2', 'Gus', '2026-12-22', '03:00', '09:00')];
  assert.ok(!hoursCheck(short).some((m) => /off between/.test(m)), '6 h + 6 h = 12 h: allowed');
});

test('weeks can start on another day', () => {
  const shifts = ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']
    .map((d) => shift('3', 'Hal', d, '09:00', '17:00')); // Sat to Thu, 6 × 8 = 48 h
  assert.ok(hoursCheck(shifts, { weekStartsOn: 6 }).some((m) => /48h scheduled, so 4h is overtime/.test(m)));
  assert.ok(!hoursCheck(shifts, { weekStartsOn: 0 }).some((m) => /overtime/.test(m)), 'split Sat | Sun–Thu: 8 h + 40 h');
});
