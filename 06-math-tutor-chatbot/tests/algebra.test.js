import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine/router.js';
import { MathError } from '../engine/fraction.js';

const a = (q) => answer(q).answer;

test('one-step and two-step equations', () => {
  assert.equal(a('x + 5 = 12'), 'x = 7');
  assert.equal(a('3x = 12'), 'x = 4');
  assert.equal(a('2x + 3 = 11'), 'x = 4');
  assert.equal(a('x/4 = 3'), 'x = 12');
  assert.equal(a('5 - x = 2'), 'x = 3');
});

test('brackets, both sides, fractions, other letters', () => {
  assert.equal(a('3(x + 2) = 21'), 'x = 5');
  assert.equal(a('5x - 4 = 2x + 8'), 'x = 4');
  assert.equal(a('2x = 5'), 'x = 5/2');
  assert.equal(answer('2x = 5').decimal, '2.5');
  assert.equal(a('solve for y: 4y - 7 = 2y + 1'), 'y = 4');
  assert.equal(a('-2(n - 3) = 10'), 'n = −2');
  assert.equal(a('x/2 + x/3 = 5'), 'x = 6');
});

test('steps explain and the check proves the answer', () => {
  const r = answer('5x - 4 = 2x + 8');
  assert.equal(r.kind, 'equation');
  assert.match(r.steps[0].rule, /Subtract 2x from both sides/);
  assert.match(r.steps.at(-1).work, /^16 = 16 ✓$/);
});

test('special cases', () => {
  assert.equal(a('2x + 1 = 2x + 1'), 'Every value of x works');
  assert.equal(a('x + 1 = x + 2'), 'No solution');
  assert.throws(() => answer('x*x = 4'), /linear/);
  assert.throws(() => answer('x + y = 4'), /one letter/);
});

test('percentages', () => {
  assert.equal(a('What is 15% of 80?'), '12');
  assert.equal(a('20 is what percent of 80'), '25%');
  assert.equal(a('what percent of 80 is 20'), '25%');
  assert.equal(a('30 is 20% of what'), '150');
  assert.equal(a('increase 50 by 10%'), '55');
  assert.equal(a('decrease $80 by 25 percent'), '60');
  assert.equal(a('percent change from 40 to 50'), '25% (an increase)');
  assert.equal(a('percent change from 50 to 40'), '−20% (a decrease)');
  assert.equal(a('12.5% of 8'), '1');
  assert.throws(() => answer('percent change from 0 to 5'), MathError);
});

test('arithmetic still works and words go to the tutor', () => {
  assert.equal(a('3 times 4 plus 2'), '14');
  assert.equal(answer('how do I find the area of a circle'), null);
  assert.equal(answer('what is the capital of France'), null);
});
