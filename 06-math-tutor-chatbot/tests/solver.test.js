import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, extractExpression, MathError } from '../engine/solver.js';

test('BEDMAS: multiply before add', () => {
  const r = solve('2 + 3 * 4');
  assert.equal(r.answer, '14');
  assert.equal(r.steps[0].before, '3 × 4');
  assert.equal(r.steps.length, 2);
});

test('Brackets go first and are explained', () => {
  const r = solve('(2 + 3) * 4');
  assert.equal(r.answer, '20');
  assert.match(r.steps[0].rule, /Brackets/);
});

test('Left to right for same precedence', () => {
  assert.equal(solve('20 - 5 - 3').answer, '12');
  assert.equal(solve('48 / 6 / 2').answer, '4');
  assert.equal(solve('8 / 2 * 4').answer, '16');
});

test('Exponents, including right-associative towers', () => {
  assert.equal(solve('2 ^ 3 ^ 2').answer, '512');
  assert.equal(solve('3 + 2^3 * 2').answer, '19');
  assert.equal(solve('2^-2').answer, '1/4');
});

test('Exact fractions', () => {
  const r = solve('1/3 + 1/6');
  assert.equal(r.answer, '1/2');
  assert.equal(r.decimal, '0.5');
});

test('Decimals', () => {
  assert.equal(solve('0.1 + 0.2').answer, '3/10');
  assert.equal(solve('2.5 * 4').answer, '10');
});

test('Negatives and implied multiplication', () => {
  assert.equal(solve('-3 + 5').answer, '2');
  assert.equal(solve('-(2 + 3)').answer, '-5');
  assert.equal(solve('2(3 + 4)').answer, '14');
  assert.equal(solve('-2^2').answer, '-4'); // exponent before the negative sign
});

test('Friendly errors', () => {
  assert.throws(() => solve('5 / 0'), MathError);
  assert.throws(() => solve('(2 + 3'), /never closed/);
  assert.throws(() => solve('2 +'), /ends too early/);
  assert.throws(() => solve('2 + 3)'), /closing bracket/);
});

test('Understands how students type', () => {
  assert.equal(extractExpression('What is 3 times 4 plus 2?'), '3 * 4 + 2');
  assert.equal(extractExpression('12 ÷ 4 × 3'), '12 / 4 * 3');
  assert.equal(extractExpression('solve 5 squared minus 1'), '5 ^2 - 1');
  assert.equal(extractExpression('3 x 4'), '3*4');
  assert.equal(extractExpression('how do I find the area of a circle'), null);
});
