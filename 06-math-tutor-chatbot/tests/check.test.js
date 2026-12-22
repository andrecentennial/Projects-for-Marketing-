import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine/router.js';
import { checkAnswer } from '../engine/check.js';

const q = (problem, student) => checkAnswer(student, answer(problem));

test('equations: 4, x = 4 and x=4 are all right', () => {
  for (const s of ['4', 'x = 4', 'x=4', ' 8/2 ']) assert.equal(q('2x + 3 = 11', s), 'right', s);
  assert.equal(q('2x + 3 = 11', '5'), 'wrong');
});

test('fractions: equivalent forms count, rounded decimals are close', () => {
  for (const s of ['1/2', '2/4', '0.5', '.5']) assert.equal(q('1/3 + 1/6', s), 'right', s);
  assert.equal(q('1/3 + 0', '0.33'), 'close');
  assert.equal(q('1/3 + 0', '0.4'), 'wrong');
});

test('whole-number answers must be exact (no "close" for 11.99)', () => {
  assert.equal(q('15% of 80', '12'), 'right');
  assert.equal(q('15% of 80', '11.99'), 'wrong');
});

test('percent change: with or without the % sign', () => {
  for (const s of ['25', '25%', '25 %']) assert.equal(q('percent change from 40 to 50', s), 'right', s);
});

test('negative numbers with any minus sign', () => {
  assert.equal(q('-2^2 + 10', '6'), 'right');
  assert.equal(q('3 - 10', '−7'), 'right');
  assert.equal(q('3 - 10', '-7'), 'right');
});

test('nonsense is unreadable, not wrong', () => {
  assert.equal(q('2x + 3 = 11', 'no idea'), 'unreadable');
  assert.equal(q('2x + 3 = 11', ''), 'unreadable');
});
