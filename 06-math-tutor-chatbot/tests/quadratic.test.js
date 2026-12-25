import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine/router.js';
import { checkAnswer } from '../engine/check.js';
import { isqrt, simplifyRoot } from '../engine/quadratic.js';

const a = (q) => answer(q).answer;
const mark = (problem, student) => checkAnswer(student, answer(problem));

test('factoring: whole numbers and fractions', () => {
  assert.equal(a('x² + 5x + 6 = 0'), 'x = −3 or x = −2');
  assert.equal(a('x^2 - 5x + 6 = 0'), 'x = 2 or x = 3');
  assert.equal(a('2x^2 + 7x + 3 = 0'), 'x = −3 or x = −1/2');
  assert.equal(a('6x² - 5x + 1 = 0'), 'x = 1/3 or x = 1/2');
  assert.equal(a('x^2 = 3x'), 'x = 0 or x = 3');
  assert.equal(a('x squared equals 49'), 'x = −7 or x = 7');
  assert.equal(a('(x - 1)(x + 4) = 0'), 'x = −4 or x = 1');
  assert.equal(a('x(x + 1) = 12'), 'x = −4 or x = 3');
  assert.equal(a('-x^2 + 4 = 0'), 'x = −2 or x = 2');
  assert.equal(a('x^2/2 - 2 = 0'), 'x = −2 or x = 2');
  assert.equal(a('y^2 + 2y + 1 = 0'), 'y = −1');
  assert.equal(a('x² = 0'), 'x = 0');
});

test('the quadratic formula gives simplified roots', () => {
  assert.equal(a('x^2 + 3x + 1 = 0'), 'x = (−3 ± √5)/2');
  assert.equal(a('x^2 - 2x - 1 = 0'), 'x = 1 ± √2');
  assert.equal(a('x^2 = 72'), 'x = ±6√2');
  assert.equal(a('2x^2 = 1'), 'x = ±√2/2');
  assert.equal(answer('x^2 - 2x - 1 = 0').decimal, '−0.414214 or 2.414214');
});

test('no real solution, x² terms that cancel, and higher powers', () => {
  assert.equal(a('x^2 + 1 = 0'), 'No real solution');
  assert.equal(a('x^2 + x + 1 = 0'), 'No real solution');
  assert.equal(a('x^2 + 2x = x^2 + 6'), 'x = 3');
  assert.equal(a('(x+1)^2 = x^2 + 2x + 1'), 'Every value of x works');
  assert.throws(() => answer('x^3 = 8'), /x³/);
  assert.throws(() => answer('x^2 * x^2 = 1'), /x³/);
});

test('steps show the method and prove the answer', () => {
  const r = answer('x² + 5x + 6 = 0');
  assert.equal(r.kind, 'quadratic');
  assert.match(r.steps[0].rule, /multiply to 6 and add to 5/);
  assert.match(r.steps[0].work, /^3 and 2$/);
  assert.equal(r.steps[1].work, '(x + 2)(x + 3) = 0');
  assert.match(r.steps.at(-1).work, /0 = 0 ✓/);
});

test('every quadratic with small numbers: answers really solve it, and factors multiply back', () => {
  let factored = 0;
  for (let p = -6; p <= 6; p++) for (let q = -12; q <= 12; q++) for (let k = -12; k <= 12; k++) {
    if (!p) continue;
    const r = answer(`${p}x^2 + (${q})x + (${k}) = 0`);
    const D = q * q - 4 * p * k;
    assert.equal(r.roots.length, D < 0 ? 0 : D === 0 ? 1 : 2, `${p} ${q} ${k}`);
    for (const { value: x } of r.roots) assert.ok(Math.abs(p * x * x + q * x + k) < 1e-6, `${p}x²+${q}x+${k}: ${x}`);
    assert.equal(checkAnswer(r.answer, r), 'right', `${p} ${q} ${k}: ${r.answer}`);
    const f = r.steps.find((s) => s.rule === 'Use them to factor');
    if (f) { // evaluate the factored side at x = 10 and compare with the simplified equation
      factored++;
      const js = f.work.replace(' = 0', '').replace(/−/g, '-').replace(/²/g, '**2').replace(/(\d)x/g, '$1*x').replace(/(\d)\(/g, '$1*(').replace(/\)\(/g, ')*(');
      const got = Function('x', `return ${js}`)(10), full = p * 100 + q * 10 + k;
      const g = [p, q, k].reduce((m, n) => { n = Math.abs(n); while (n) [m, n] = [n, m % n]; return m; }, 0) * Math.sign(p);
      assert.ok(got === full / g, `${p} ${q} ${k}: ${f.work}`);
    }
  }
  assert.ok(factored > 500);
});

test('marking: any order, one of two, roots and rounded decimals', () => {
  for (const s of ['2, 3', '3 or 2', 'x = 2 or x = 3', 'x=3 and x=2', '2;3']) assert.equal(mark('x^2 - 5x + 6 = 0', s), 'right', s);
  assert.equal(mark('x^2 - 5x + 6 = 0', '2'), 'partial');
  assert.equal(mark('x^2 - 5x + 6 = 0', '2, 4'), 'wrong');
  assert.equal(mark('x^2 - 5x + 6 = 0', 'dunno'), 'unreadable');
  for (const s of ['±2', '+/-2', '2, -2']) assert.equal(mark('x^2 = 4', s), 'right', s);
  for (const s of ['1 ± √2', '1+sqrt(2), 1-sqrt(2)', '2.41 or -0.41']) assert.equal(mark('x^2 - 2x - 1 = 0', s), 'right', s);
  assert.equal(mark('x^2 + 3x + 1 = 0', '(-3 ± √5)/2'), 'right');
  assert.equal(mark('x^2 = 72', '±6√2'), 'right');
  assert.equal(mark('9x^2 = 1', '0.33, -0.33'), 'close');
  assert.equal(mark('x^2 + 1 = 0', 'none'), 'right');
  assert.equal(mark('x^2 + 1 = 0', 'no real solution'), 'right');
});

test('root helpers', () => {
  for (let n = 0n; n < 500n; n++) { const s = isqrt(n); assert.ok(s * s <= n && (s + 1n) * (s + 1n) > n); }
  assert.deepEqual(simplifyRoot(72n), { k: 6n, m: 2n });
});
