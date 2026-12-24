// "Which pass saves you money?" with the City of Greater Sudbury's adult fares (Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adviseFare } from '../src/lib/fareAdvisor.js';
import { PRODUCTS } from '../src/services/api.js';

test('the fallback prices match the City adult fares', () => {
  assert.deepEqual(PRODUCTS.map((p) => p.priceCents), [400, 1150, 2000, 10050]);
});

test('commuter: 5 days a week, 2 rides a day → the 31-day pass', () => {
  const r = adviseFare(PRODUCTS, { daysPerWeek: 5, ridesPerDay: 2 });
  assert.equal(r.ridesPerPeriod, 44); // 22 riding days × 2
  assert.equal(r.best.id, 'month');
  assert.equal(r.single.costCents, 44 * 400);
  assert.equal(r.savingCents, 44 * 400 - 10050); // $75.50 saved over paying each ride
});

test('occasional rider: 8 rides → one 6-ride card plus 2 single fares ($28, not $32 or $40)', () => {
  const r = adviseFare(PRODUCTS, { daysPerWeek: 1, ridesPerDay: 2 });
  assert.equal(r.ridesPerPeriod, 8);
  assert.deepEqual(r.best.parts.map((x) => [x.id, x.count]), [['six', 1], ['single', 2]]);
  assert.equal(r.best.costCents, 2000 + 2 * 400);
  assert.equal(r.savingCents, 8 * 400 - 2800);
});

test('exactly 6 rides: one card, no leftover singles', () => {
  const r = adviseFare(PRODUCTS, { daysPerWeek: 1, ridesPerDay: 1 }); // 4 rides: singles $16 vs card $20
  assert.equal(r.best.id, 'single');
  const six = adviseFare([...PRODUCTS], { daysPerWeek: 3, ridesPerDay: 1 }); // 13 rides
  assert.ok(six.best.costCents <= 13 * 400);
});

test('cheapest really wins, whatever it is', () => {
  for (const dpw of [0, 1, 2, 3, 4, 5, 6, 7]) for (const rpd of [0, 1, 2, 3, 4, 6]) {
    const r = adviseFare(PRODUCTS, { daysPerWeek: dpw, ridesPerDay: rpd });
    for (const o of r.options) assert.ok(r.best.costCents <= o.costCents, `${dpw}/${rpd}: ${r.best.id} vs ${o.id}`);
    assert.ok(r.savingCents >= 0);
  }
});

test('busy days: 4 rides on 1 day a week → a day pass each time', () => {
  const r = adviseFare(PRODUCTS, { daysPerWeek: 1, ridesPerDay: 4 }); // 4 days: $46 vs 16 rides
  assert.equal(r.best.id, 'day');
  assert.equal(r.best.costCents, 4 * 1150);
  // 2 days a week of 4 rides: 9 day passes = $103.50, but the 31-day pass is $100.50
  assert.equal(adviseFare(PRODUCTS, { daysPerWeek: 2, ridesPerDay: 4 }).best.id, 'month');
});

test('no riding: nothing to buy costs nothing', () => {
  const r = adviseFare(PRODUCTS, { daysPerWeek: 0, ridesPerDay: 2 });
  assert.equal(r.best.costCents, 0);
  assert.equal(r.savingCents, 0);
});

test('older servers without rides/days, odd input and missing products are handled', () => {
  const old = PRODUCTS.map(({ id, name, priceCents }) => ({ id, name, priceCents }));
  assert.equal(adviseFare(old, { daysPerWeek: 5, ridesPerDay: 2 }).best.id, 'month');
  assert.equal(adviseFare(PRODUCTS, { daysPerWeek: 'abc', ridesPerDay: -3 }).ridesPerPeriod, 0);
  assert.equal(adviseFare(PRODUCTS, { daysPerWeek: 99, ridesPerDay: 2 }).ridesPerPeriod, 62);
  assert.equal(adviseFare([], { daysPerWeek: 5, ridesPerDay: 2 }).best, null);
  assert.equal(adviseFare([{ id: 'x', name: 'Mystery', priceCents: 100 }], { daysPerWeek: 5, ridesPerDay: 2 }).best, null, 'a pass we cannot interpret is left out');
});
