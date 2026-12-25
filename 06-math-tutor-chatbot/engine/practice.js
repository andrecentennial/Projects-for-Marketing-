// Practice sets: "give me 5 questions" by topic and level. Every question is made so Quotie's
// own solver can work it out and mark it, and the numbers are chosen so the answers come out
// clean (whole numbers or simple fractions at levels 1 and 2). A seed makes a set repeatable,
// so a teacher can hand out "set 42" and everyone gets the same questions.
//
// Why this exists: a 2026 school trial of an AI tutor found small gains mainly because students
// rarely used it. Short sets with a score and a streak give a reason to come back.
import { answer } from './router.js';

export const TOPICS = {
  bedmas: 'Order of operations (BEDMAS)',
  fractions: 'Fractions',
  equations: 'Equations',
  quadratics: 'Quadratic equations',
  percent: 'Percentages',
};
export const LEVELS = { 1: 'Warm-up', 2: 'Getting there', 3: 'Challenge' };
export const SET_SIZE = 5;

/** Small, fast, seedable random numbers (mulberry32). Same seed, same questions. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// A numerator from 1 to max (default den − 1) that shares no factor with the denominator.
const num = (r, den, max = den - 1) => {
  const ok = Array.from({ length: Math.max(1, max) }, (_, i) => i + 1).filter((n) => gcd(n, den) === 1);
  return ok.length ? ok[r(0, ok.length - 1)] : 1;
};

// x² + bx + c with no "1x", "+ 0" or "+ −3"
const term = (n, letter = '') => (n === 0 ? '' : ` ${n < 0 ? '−' : '+'} ${letter && Math.abs(n) === 1 ? '' : Math.abs(n)}${letter}`);
const quad = (a, b, c) => `${a === 1 ? '' : a}x²${term(b, 'x')}${term(c)}`;
const nonZero = (r, m) => r(1, m) * (r(0, 1) ? 1 : -1);

const MAKERS = {
  bedmas: {
    1: (r) => `${r(2, 9)} + ${r(2, 9)} × ${r(2, 9)}`,
    2: (r) => { const e = r(2, 5); return `(${r(2, 9)} + ${r(1, 9)}) × ${r(2, 6)} − ${e * r(2, 6)} ÷ ${e}`; },
    3: (r) => { const a = r(6, 12), b = r(1, a - 2), d = a - b; return `(${a} − ${b})^2 ÷ ${d} + ${r(2, 15)}`; },
  },
  fractions: {
    // Every fraction starts in lowest terms and below 1 (no 2/4 or 2/2).
    1: (r) => { const d = [5, 7, 8, 9, 10, 11, 12][r(0, 6)]; const a = num(r, d, d - 2); return `${a}/${d} + ${num(r, d, d - a - 1)}/${d}`; },
    2: (r) => { const b = r(2, 6); let d = r(2, 8); if (d === b) d += 1; return `${num(r, b)}/${b} + ${num(r, d)}/${d}`; },
    3: (r) => { const b = r(2, 6), d = r(2, 6), f = r(3, 10); return `${num(r, b)}/${b} × ${num(r, d)}/${d} − ${num(r, f)}/${f}`; },
  },
  equations: {
    1: (r) => { const a = r(2, 9), x = r(1, 12), b = r(1, 20); return `${a}x + ${b} = ${a * x + b}`; },
    2: (r) => {
      const x = r(1, 10), c = r(1, 5), a = c + r(1, 5), b = r(1, 12); // ax − b = cx + d, a > c
      const d = a * x - b - c * x;
      return `${a}x − ${b} = ${c === 1 ? '' : c}x${d > 0 ? ` + ${d}` : d < 0 ? ` − ${-d}` : ''}`;
    },
    3: (r) => { // brackets on both sides; the answer may be negative or a fraction
      const a = r(2, 6), b = r(1, 9), d = r(1, 9);
      let c = r(2, 6); if (c === a) c += 1;
      return `${a}(x + ${b}) = ${c}(x − ${d})`;
    },
  },
  quadratics: {
    1: (r) => { const p = r(1, 7), q = r(1, 7); return `${quad(1, p + q, p * q)} = 0`; },
    2: (r) => { const p = nonZero(r, 8), q = nonZero(r, 8), k = r(1, 9); return `${quad(1, p + q, p * q + k)} = ${k}`; },
    3: (r) => { // the formula, with a root that isn't a whole number
      for (;;) {
        const a = r(1, 3), b = nonZero(r, 9), c = nonZero(r, 6), d = b * b - 4 * a * c;
        if (d > 0 && !Number.isInteger(Math.sqrt(d))) return `${quad(a, b, c)} = 0`;
      }
    },
  },
  percent: {
    1: (r) => { const p = [10, 20, 25, 50, 75][r(0, 4)]; return `${p}% of ${r(1, 20) * 20}`; },
    2: (r) => { const a = r(2, 20) * 5, p = [10, 20, 25, 40, 50][r(0, 4)]; return `percent change from ${a} to ${a + (a * p) / 100 * (r(0, 1) ? 1 : -1)}`; },
    3: (r) => { const whole = r(4, 30) * 4, p = [5, 12.5, 15, 35, 62.5][r(0, 4)]; return `${(whole * p) / 100} is what percent of ${whole}`; },
  },
};

/** One question. The solution is attached so the page can mark the student's answer. */
export function makeQuestion(topic, level, random) {
  const make = MAKERS[topic]?.[level];
  if (!make) throw new Error(`No practice for topic "${topic}" at level ${level}`);
  const r = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  for (let tries = 0; tries < 20; tries++) {
    const question = make(r);
    let solution = null;
    try { solution = answer(question); } catch { /* try another */ }
    if (solution && solution.answer && !/no (real )?solution|every value/i.test(solution.answer)) return { topic, level, question, solution };
  }
  throw new Error(`Couldn't make a ${topic} question`); // never seen in tests; a safety net
}

/** A set of SET_SIZE questions with no repeats. */
export function makeSet(topic, level, seed = Date.now() % 1e9, size = SET_SIZE) {
  const random = rng(seed);
  const seen = new Set(), out = [];
  for (let i = 0; out.length < size && i < size * 10; i++) {
    const q = makeQuestion(topic, level, random);
    if (!seen.has(q.question)) { seen.add(q.question); out.push(q); }
  }
  return { topic, level, seed, questions: out };
}

/**
 * Score and streak, kept on the student's device only. `today` is a YYYY-MM-DD string.
 * A streak counts days in a row with at least one finished set.
 */
export function recordSet(state, { right, total, today }) {
  const s = { best: 0, streak: 0, lastDay: null, sets: 0, ...(state || {}) };
  const day = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  if (s.lastDay !== today) s.streak = s.lastDay && day(today) - day(s.lastDay) === 1 ? s.streak + 1 : 1;
  s.lastDay = today;
  s.sets += 1;
  s.best = Math.max(s.best, right);
  return { ...s, last: { right, total } };
}

/** A short, honest message for the end of a set. */
export function setMessage(right, total) {
  if (right === total) return `${right}/${total}: a perfect set! Try the next level?`;
  if (right >= total - 1) return `${right}/${total}: really close to perfect. One more set?`;
  if (right >= Math.ceil(total / 2)) return `${right}/${total}: good progress. The hints show where the others went wrong.`;
  return `${right}/${total}: keep going. Try the warm-up level and use the hints; that's what they're for.`;
}

