import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCsv, planBreaks, breaksCsv, fmtDay, toMinutes } from '../web/planner.js';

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
  assert.throws(() => loadCsv('Name,EmployeeId,Date,Start,End,Role\nA,1,21/12/2026,09:00,17:00,Desk\n'), /Line 2/);
});

test('per-area coverage and CSV export', () => {
  const plan = planBreaks(loadCsv(sample), { 'Front Desk': 2 });
  assert.ok(plan.problems.some((p) => p.includes('Front Desk drops below 2')));
  const csv = breaksCsv(plan);
  assert.match(csv, /^Date,Employee,Role,Break,Start,End\n/);
  assert.equal(csv.trim().split('\n').length, plan.breaks.length + 1);
  assert.equal(fmtDay(toMinutes('2026-12-21', '06:00')), 'Mon Dec 21');
});
