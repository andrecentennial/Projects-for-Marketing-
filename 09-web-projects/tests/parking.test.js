const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../parallel-parking/physics.js');

test('drives straight ahead, and reversing with the wheel right swings the back right', () => {
  let car = P.start();
  for (let i = 0; i < 120; i++) car = P.step(car, 0, 1, 1 / 120);
  assert.ok(car.y < P.start().y - 1 && Math.abs(car.x - P.start().x) < 1e-9);
  car = P.start();
  for (let i = 0; i < 120; i++) car = P.step(car, 1, -1, 1 / 120);
  assert.ok(car.x > P.start().x && car.heading < 0);
});

test('boxes that touch overlap, and boxes side by side do not', () => {
  assert.ok(P.overlap(P.box(0, 0, 0), P.box(1, 1, 0.4)));
  assert.ok(!P.overlap(P.box(0, 0, 0), P.box(1.9, 0, 0)));
});

test('the start position is clear on every level, and not already parked', () => {
  P.LEVELS.forEach((_, i) => { assert.equal(P.hit(P.start(), i), null); assert.ok(!P.parked(P.start(), i)); });
});

// Searches through possible drives, so we know every level can really be finished.
P.LEVELS.forEach(({ name }, level) => {
  test(`${name} can be parked without touching anything`, () => {
    const id = (c) => `${Math.round(c.x * 4)},${Math.round(c.y * 4)},${Math.round(c.heading * 14)}`;
    let edge = [P.start()];
    const seen = new Set([id(edge[0])]);
    for (let turn = 0; turn < 60; turn++) {
      const next = [];
      for (const from of edge) {
        for (const steer of [-1, -0.5, 0, 0.5, 1]) {
          for (const pedal of [-1, 1]) {
            let car = { ...from, speed: pedal }, clear = true;
            for (let i = 0; i < 10 && clear; i++) { car = { ...P.step({ ...car, speed: pedal * 1.5 }, steer, 0, 0.05), speed: 0 }; clear = !P.hit(car, level); }
            if (!clear || Math.abs(car.heading) > 1.2) continue;
            if (P.parked(car, level)) return;
            if (!seen.has(id(car))) { seen.add(id(car)); next.push(car); }
          }
        }
      }
      edge = next;
    }
    assert.fail('no way in');
  });
});
