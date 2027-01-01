// Same-day changes and personal calendars, the two things people complain about most in reviews of
// scheduling apps: changes that don't reach staff, and a schedule they can't see on their phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCsv } from '../web/importer.js';
import { planBreaks, replan, takeOff, whoCanCover, personDays, personIcs, toMinutes } from '../web/planner.js';

const shift = (employeeId, name, day, start, end, role = 'Desk') => ({ employeeId, name, role, start: toMinutes(day, start), end: toMinutes(day, end) });
const D = '2026-12-21';

test('sick before the shift removes it; going home early trims it; later is no change', () => {
  const s = [shift('1', 'Ana', D, '09:00', '17:00'), shift('2', 'Ben', D, '09:00', '17:00'), shift('1', 'Ana', '2026-12-22', '09:00', '17:00')];
  assert.deepEqual(takeOff(s, '1', s[0].start).map((x) => x.employeeId), ['2', '1']);
  const early = takeOff(s, '1', s[0].start, toMinutes(D, '13:00'));
  assert.equal(early[0].end, toMinutes(D, '13:00'));
  assert.deepEqual(takeOff(s, '1', s[0].start, toMinutes(D, '17:00')), s);
  assert.equal(s[0].end, toMinutes(D, '17:00'), 'the original list is untouched, so undo works');
});

test('re-planning after someone leaves keeps breaks already taken and gives none to the person who left', () => {
  const shifts = loadCsv(readFileSync(new URL('../sample_data/dayforce_export_sample.csv', import.meta.url), 'utf8'));
  const plan = planBreaks(shifts, 1);
  const gone = shifts[0], now = gone.start + 60;
  const next = replan(takeOff(shifts, gone.employeeId, gone.start, now), plan, now, 1);
  assert.ok(!next.breaks.some((b) => b.employeeId === gone.employeeId && b.start >= gone.start && b.start < gone.end));
  for (const b of plan.breaks.filter((x) => x.start < now && x.employeeId !== gone.employeeId)) assert.ok(next.breaks.some((x) => x.employeeId === b.employeeId && x.start === b.start));
  const keys = next.breaks.map((b) => `${b.employeeId}|${b.kind}|${b.start}`);
  assert.equal(new Set(keys).size, keys.length, 'no break twice');
});

test('changes on two days work in any order: Friday first, then Monday', () => {
  const F = '2026-12-25', at = (d) => toMinutes(d, '08:00');
  const s = [D, F].flatMap((d) => [shift('1', 'Ann', d, '08:00', '16:00'), shift('2', 'Bob', d, '08:00', '16:00'), shift('3', 'Cy', d, '09:00', '17:00')]);
  const run = (days) => {
    let shifts = s, plan = planBreaks(s, 1), now = {};
    for (const d of days) { shifts = takeOff(shifts, '1', at(d), at(d)); now = { ...now, [d]: at(d) }; plan = replan(shifts, plan, now, 1); }
    return plan.breaks.map((b) => `${b.employeeId}|${b.kind}|${b.start}`).sort();
  };
  assert.deepEqual(run([F, D]), run([D, F]));
  assert.ok(run([F, D]).includes(`2|meal|${toMinutes(D, '10:30')}`), "Bob's Monday meal moves into the time Ann left free");
});

test('who can cover: same area, free then, no new Ontario hours problem, fewest hours first', () => {
  const gone = shift('1', 'Ana', D, '14:00', '22:00');
  const s = [
    shift('2', 'Busy', D, '15:00', '20:00'),
    shift('3', 'Morning', D, '05:00', '13:00'),              // 8 h already that day
    shift('4', 'Free', '2026-12-22', '14:00', '20:00'),
    shift('5', 'Floor', '2026-12-22', '09:00', '12:00', 'Floor'),
    ...['20', '22', '23', '24', '25'].map((d) => shift('6', 'Full', `2026-12-${d}`, '09:00', '17:00')), // 40 h, so 8 more is overtime
    shift('7', 'Early', '2026-12-22', '05:00', '13:00'),      // only 7 h off after a 22:00 finish
    shift('8', 'Fewer', '2026-12-24', '14:00', '17:00'),
  ];
  assert.deepEqual(whoCanCover(s, gone).map((c) => c.name), ['Fewer', 'Free']);
  assert.deepEqual(whoCanCover(s, gone, toMinutes(D, '20:00')).map((c) => c.name).includes('Busy'), true); // free once their own shift ends
});

test('one person: shifts in order, each with its own breaks', () => {
  const s = [shift('1', 'Ana', '2026-12-22', '09:00', '17:00'), shift('1', 'Ana', D, '09:00', '17:00'), shift('2', 'Ben', D, '09:00', '17:00')];
  const days = personDays(s, planBreaks(s, 0).breaks, '1');
  assert.deepEqual(days.map((d) => d.start), [s[1].start, s[0].start]);
  assert.ok(days.every((d) => d.breaks.length === 2 && d.breaks.every((b) => b.employeeId === '1')));
});

test('the calendar file is valid: times, reminders, escaping and line lengths', () => {
  const s = [shift('E,1', 'Zoë', D, '09:00', '17:00', 'Front desk; pool, sauna and the very long name of an area é'.repeat(2)), shift('2', 'Ben', D, '09:00', '17:00')];
  const plan = planBreaks(s, 0);
  const ics = personIcs(s, plan.breaks, 'E,1', new Date(Date.UTC(2026, 11, 20, 12)));
  assert.match(ics, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(ics, /DTSTART:20261221T090000\r\nDTEND:20261221T170000/);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3);
  assert.equal(ics.match(/TRIGGER:-PT5M/g).length, 2);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.match(ics.replace(/\r\n /g, ''), /SUMMARY:Work: Front desk\\; pool\\, sauna/);
  assert.doesNotMatch(ics, /Ben/);
  const uids = ics.match(/UID:.*/g);
  assert.equal(new Set(uids).size, 3);
  assert.ok(!/[^\r]\n/.test(ics));
});
