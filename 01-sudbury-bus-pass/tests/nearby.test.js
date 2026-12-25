import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceM, nearestStops, nearbyBuses, searchStops, formatDistance, walkMinutes, delayPhrase, untilPhrase, canMakeIt } from '../src/lib/nearby.js';

// Real Sudbury stops (City of Greater Sudbury open data).
const STOPS = [
  { id: '1000', name: 'Downtown Transit Hub', lat: 46.49257, lon: -80.99162 },
  { id: '1002', name: 'Durham', lat: 46.49226, lon: -80.99462 },
  { id: '1005', name: 'St Andrews Place', lat: 46.49125, lon: -80.99271 },
  { id: '3000', name: 'Laurentian University', lat: 46.4669, lon: -80.9711 },
];
const TOWN_SQUARE = { lat: 46.4920, lon: -80.9930 };

test('distances are right to within a few metres', () => {
  assert.equal(Math.round(distanceM(STOPS[0], STOPS[0])), 0);
  const d = distanceM(STOPS[0], STOPS[1]); // about 232 m along Elm St
  assert.ok(d > 220 && d < 245, `${d}`);
  const lu = distanceM(STOPS[0], STOPS[3]); // downtown to Laurentian, about 3.3 km
  assert.ok(lu > 3_100 && lu < 3_500, `${lu}`);
});

test('nearest stops come first; out of town still shows the closest', () => {
  const near = nearestStops(STOPS, TOWN_SQUARE);
  assert.deepEqual(near.map((s) => s.id), ['1005', '1000', '1002']);
  assert.ok(near[0].distanceM < near[1].distanceM);
  const toronto = nearestStops(STOPS, { lat: 43.65, lon: -79.38 }, { limit: 2 });
  assert.equal(toronto.length, 2, 'nothing within walking distance: still show the closest two');
  assert.deepEqual(nearestStops(STOPS, null), []);
});

test('buses near me: only those within 2 km, nearest first', () => {
  const buses = [{ id: 'far', lat: 46.4669, lon: -80.9711 }, { id: 'near', lat: 46.4925, lon: -80.9917 }];
  assert.deepEqual(nearbyBuses(buses, TOWN_SQUARE).map((b) => b.id), ['near']);
});

test('stop search: name starts first, then contains; short searches ignored', () => {
  assert.deepEqual(searchStops(STOPS, 'd').map((s) => s.id), []);
  assert.deepEqual(searchStops(STOPS, 'du').map((s) => s.id), ['1002']);
  assert.deepEqual(searchStops(STOPS, 'Laur').map((s) => s.id), ['3000']);
  assert.deepEqual(searchStops(STOPS, 'place').map((s) => s.id), ['1005']);
});

test('distance, walk and delay wording', () => {
  assert.equal(formatDistance(3), '10 m');
  assert.equal(formatDistance(347), '350 m');
  assert.equal(formatDistance(1234), '1.2 km');
  assert.equal(formatDistance(12_345), '12 km');
  assert.equal(walkMinutes(40), 1);
  assert.equal(walkMinutes(400), 5);
  assert.equal(delayPhrase(null), null);
  assert.deepEqual(delayPhrase(20), { text: 'On time', n: 0, kind: 'ok' });
  assert.deepEqual(delayPhrase(65), { text: '1 min late', n: 1, kind: 'warn' });
  assert.deepEqual(delayPhrase(400), { text: '{n} min late', n: 7, kind: 'bad' });
  assert.deepEqual(delayPhrase(-130), { text: '{n} min early', n: 2, kind: 'warn' });
});

test('time until the bus, and whether you can make it', () => {
  const now = Date.UTC(2026, 11, 28, 22, 0, 0); // 5 pm in Sudbury
  assert.equal(untilPhrase(now + 20_000, now).text, 'Now');
  assert.deepEqual(untilPhrase(now + 90_000, now), { text: '1 min', n: 1 });
  assert.deepEqual(untilPhrase(now + 12 * 60_000, now), { text: '{n} min', n: 12 });
  const later = untilPhrase(now + 75 * 60_000, now);
  assert.equal(later.text, '{time}');
  assert.match(later.time, /^6:15/);
  assert.equal(canMakeIt(now + 6 * 60_000, now, 5), true);
  assert.equal(canMakeIt(now + 4 * 60_000, now, 5), false);
});
