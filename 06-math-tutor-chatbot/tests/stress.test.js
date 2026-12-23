import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, MAX_LENGTH, MAX_DEPTH } from '../engine/router.js';
import { MathError } from '../engine/fraction.js';

// Anything a student (or a prankster) types must end as an answer, a friendly MathError,
// or "not math" (null) — never a crash or a frozen page.
const safe = (q) => {
  const t0 = Date.now();
  try { answer(q); } catch (e) { assert.ok(e instanceof MathError, `${JSON.stringify(q).slice(0, 40)} threw ${e.constructor.name}: ${e.message}`); }
  assert.ok(Date.now() - t0 < 500, `${JSON.stringify(q).slice(0, 40)} took too long`);
};

test('very long input and deep brackets are refused politely', () => {
  assert.throws(() => answer('1+'.repeat(400) + '1'), MathError);
  assert.throws(() => answer('('.repeat(MAX_DEPTH + 1) + '1' + ')'.repeat(MAX_DEPTH + 1)), /brackets/);
  assert.equal(answer('('.repeat(MAX_DEPTH) + '2' + ')'.repeat(MAX_DEPTH)).answer, '2');
});

test('the longest allowed inputs still finish quickly', () => {
  const n = Math.floor((MAX_LENGTH - 1) / 2);
  safe(Array(n).fill('1').join('+'));
  safe(Array(Math.floor(MAX_LENGTH / 4)).fill('2^2').join('*').slice(0, MAX_LENGTH));
  safe('9'.repeat(MAX_LENGTH));
  safe('1/'.repeat(Math.floor(MAX_LENGTH / 2) - 1) + '1');
});

test('hostile and odd inputs never crash', () => {
  for (const q of ['9^999999', '2^2^2^2^2^2', '5/0', '()', ')(', '((', '<script>alert(1)</script>', '\u202E2+2\u0000',
    '2 = 3', 'x = x', '0x = 5', '1e308% of 1e308', '%%%', '=', '', ' ', '-'.repeat(200) + '1', '.'.repeat(50), '\n\n2+2\n',
    '१२ + ३', '２＋２', 'x^2 = 4', '2x + 3 = 11 = 4', 'NaN', 'Infinity - Infinity', '1/3 + 1/7 + 1/11 + 1/13 + 1/17 + 1/19 + 1/23']) safe(q);
});
