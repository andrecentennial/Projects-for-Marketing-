import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remindersFor } from '../src/lib/reminders.js';

const TORONTO = 300; // minutes behind UTC in winter (EST)
const at = (iso) => Date.parse(iso);

test('a day before a monthly pass ends', () => {
  const now = at('2027-01-05T15:00:00Z'); // 10 am in Sudbury
  const r = remindersFor([{ id: 'm1', name: '31-day pass', validUntil: at('2027-02-05T17:00:00Z') }], now, { tzOffsetMin: TORONTO });
  assert.deepEqual(r.map((x) => new Date(x.at).toISOString()), ['2027-02-04T17:00:00.000Z']);
});

test('day passes that end within a day get an hour-before reminder', () => {
  const now = at('2027-01-05T14:00:00Z'); // 9 am
  const r = remindersFor([{ id: 'd1', name: 'Day pass', validUntil: at('2027-01-05T23:00:00Z') }], now, { tzOffsetMin: TORONTO });
  assert.equal(new Date(r[0].at).toISOString(), '2027-01-05T22:00:00.000Z'); // 5 pm local
});

test('no night-time alerts: moved to 8 pm the evening before', () => {
  const now = at('2027-01-01T15:00:00Z');
  const r = remindersFor([{ id: 'm2', name: '31-day pass', validUntil: at('2027-01-10T11:00:00Z') }], now, { tzOffsetMin: TORONTO }); // ends 6 am local
  assert.equal(new Date(r[0].at).toISOString(), '2027-01-09T01:00:00.000Z'); // 8 pm local on Jan 8
});

test('ride cards, ended passes and passes ending within the hour get none', () => {
  const now = at('2027-01-05T15:00:00Z');
  const r = remindersFor([
    { id: 'r', name: '6-ride card', ridesLeft: 3, validUntil: null },
    { id: 'old', name: 'Day pass', validUntil: now - 1 },
    { id: 'soon', name: 'Day pass', validUntil: now + 30 * 60_000 },
  ], now, { tzOffsetMin: TORONTO });
  assert.deepEqual(r, []);
  assert.deepEqual(remindersFor(null, now), []);
});
