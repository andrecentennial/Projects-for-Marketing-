// Practice sets: every question must be one Quotie can solve and mark, answers must be clean
// at the easier levels, sets must be repeatable by seed, and the streak must count days right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS, LEVELS, SET_SIZE, makeSet, makeQuestion, rng, recordSet, setMessage } from '../engine/practice.js';
import { checkAnswer } from '../engine/check.js';

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);

test('every topic and level makes 5 different questions the solver can mark', () => {
  for (const topic of Object.keys(TOPICS)) for (const level of Object.keys(LEVELS).map(Number)) for (const seed of SEEDS) {
    const set = makeSet(topic, level, seed);
    assert.equal(set.questions.length, SET_SIZE, `${topic} ${level} seed ${seed}`);
    assert.equal(new Set(set.questions.map((q) => q.question)).size, SET_SIZE, 'no repeats');
    for (const q of set.questions) {
      assert.ok(q.solution.steps.length > 0, q.question);
      // The solver's own answer is marked right, so a correct student never gets "wrong".
      assert.equal(checkAnswer(q.solution.answer.replace(/[−]/g, '-').replace(/\s*\(an? (increase|decrease)\)/, ''), q.solution), 'right', `${q.question} → ${q.solution.answer}`);
    }
  }
});

test('questions read naturally: no "+ 0", "+ -3", "− -3" or "1x"', () => {
  for (const topic of Object.keys(TOPICS)) for (const level of [1, 2, 3]) for (const seed of SEEDS) {
    for (const { question } of makeSet(topic, level, seed).questions) {
      assert.doesNotMatch(question, /[+−-]\s*0(?![\d./])|[+−]\s*-|\b1x|\b0x|-\d+%/, question);
    }
  }
});

test('fractions in questions start in lowest terms and below 1', () => {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  for (const level of [1, 2, 3]) for (const seed of SEEDS) for (const { question } of makeSet('fractions', level, seed).questions) {
    for (const [, n, d] of question.matchAll(/(\d+)\/(\d+)/g)) {
      assert.ok(+n < +d && gcd(+n, +d) === 1, `${n}/${d} in "${question}"`);
    }
  }
});

test('levels 1 and 2 have clean answers', () => {
  for (const seed of SEEDS) {
    for (const q of makeSet('equations', 1, seed).questions.concat(makeSet('equations', 2, seed).questions)) {
      assert.match(q.solution.answer, /^x = \d+$/, q.question);
    }
    for (const q of makeSet('bedmas', 1, seed).questions.concat(makeSet('bedmas', 2, seed).questions)) {
      assert.match(q.solution.answer, /^−?\d+$/, `${q.question} = ${q.solution.answer}`);
    }
    for (const q of makeSet('percent', 1, seed).questions) assert.match(q.solution.answer, /^\d+$/, q.question);
  }
});

test('the same seed gives the same set; different seeds differ', () => {
  assert.deepEqual(makeSet('fractions', 2, 42).questions.map((q) => q.question), makeSet('fractions', 2, 42).questions.map((q) => q.question));
  assert.notDeepEqual(makeSet('fractions', 2, 42).questions.map((q) => q.question), makeSet('fractions', 2, 43).questions.map((q) => q.question));
  const r = rng(7); const xs = Array.from({ length: 1000 }, r);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

test('unknown topics and levels are refused clearly', () => {
  assert.throws(() => makeQuestion('calculus', 1, rng(1)), /No practice for topic "calculus"/);
  assert.throws(() => makeQuestion('bedmas', 9, rng(1)), /level 9/);
});

test('streak counts days in a row, resets after a gap, and only once per day', () => {
  let s = recordSet(null, { right: 3, total: 5, today: '2026-12-22' });
  assert.equal(s.streak, 1);
  s = recordSet(s, { right: 5, total: 5, today: '2026-12-23' });
  assert.equal(s.streak, 2); assert.equal(s.best, 5);
  s = recordSet(s, { right: 2, total: 5, today: '2026-12-23' });
  assert.equal(s.streak, 2, 'two sets in one day still count as one day'); assert.equal(s.sets, 3); assert.equal(s.best, 5);
  s = recordSet(s, { right: 4, total: 5, today: '2027-01-01' });
  assert.equal(s.streak, 1, 'Dec 23 → Jan 1 is a gap: start again');
  const y = recordSet(recordSet(null, { right: 1, total: 5, today: '2026-12-31' }), { right: 1, total: 5, today: '2027-01-01' });
  assert.equal(y.streak, 2, 'Dec 31 → Jan 1 is the next day');
});

test('end-of-set messages match the score', () => {
  assert.match(setMessage(5, 5), /perfect/);
  assert.match(setMessage(4, 5), /close/);
  assert.match(setMessage(3, 5), /good progress/);
  assert.match(setMessage(1, 5), /warm-up/);
});
