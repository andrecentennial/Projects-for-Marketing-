// Quadratic equations (Grade 10): square roots, factoring and the quadratic formula, picking the
// method a teacher would. Answers are exact: whole numbers, fractions or simplified roots.
import { Fraction, MathError } from './fraction.js';

const abs = (n) => (n < 0n ? -n : n);
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return abs(a); };
const S = (x) => x.toString().replace('-', '−');
const paren = (n) => (n < 0n ? `(${S(n)})` : S(n));

/** Whole part of √n. */
export function isqrt(n) {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2)); // starts at or above √n, then only goes down
  for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; }
}

/** √n as k√m with the square factors taken out: √72 → 6√2. */
export function simplifyRoot(n) {
  const whole = isqrt(n);
  if (whole * whole === n) return { k: whole, m: 1n };
  let k = 1n, m = n;
  for (let p = 2n; p * p <= m && p < 2000n; p += 1n) while (m % (p * p) === 0n) { m /= p * p; k *= p; }
  return { k, m };
}
const rootText = ({ k, m }) => (m === 1n ? S(k) : `${k === 1n ? '' : S(k)}√${m}`);

const toNumber = (f) => Number(f.num) / Number(f.den);
const tidy = (x) => (Number.isFinite(x) ? String(Number(x.toFixed(6))).replace('-', '−') : null);

// (p ± k√m) / d in lowest terms, as text
function surdText(p, k, m, d) {
  const g = gcd(gcd(p, k), d);
  p /= g; k /= g; d /= g;
  const root = rootText({ k, m });
  if (p === 0n) return d === 1n ? `±${root}` : `±${root}/${d}`;
  return d === 1n ? `${S(p)} ± ${root}` : `(${S(p)} ± ${root})/${d}`;
}

export function solveQuadratic({ L, R, v, problem, fmt, linear }) {
  const steps = [];
  const done = (answer, extra) => ({ kind: 'quadratic', problem, steps, answer, decimal: null, ...extra });
  const typed = problem.replace(/\s|×/g, '');
  const expanded = `${fmt(L, v)} = ${fmt(R, v)}`;
  if (expanded.replace(/\s/g, '') !== typed) steps.push({ rule: 'Simplify each side (expand brackets, collect like terms)', work: expanded });

  // Everything on one side, then the smallest whole numbers with a positive x² term.
  let P = L.sub(R);
  if (P.q.num === 0n) { // the x² terms cancel, so it was a linear equation all along
    const zero = P.sub(P);
    steps.push({ rule: `Move everything to one side. The ${v}² terms cancel`, work: `${fmt(P, v)} = 0` });
    return linear(P, zero, steps);
  }
  const isZero = (p) => p.q.num === 0n && p.a.num === 0n && p.b.num === 0n;
  // x² = 72 needs no rearranging into "= 0": the x² is just moved to be alone, below.
  const squareOnly = P.a.num === 0n && P.b.num !== 0n;
  if (!isZero(R) && !squareOnly) steps.push({ rule: 'Move everything to one side so it equals 0', work: `${fmt(P, v)} = 0` });
  const parts = [P.q, P.a, P.b];
  const lcm = parts.reduce((m, f) => (m * f.den) / gcd(m, f.den), 1n);
  const whole = parts.map((f) => (f.num * lcm) / f.den);
  const g = whole.reduce((m, n) => gcd(m, n), 0n) * (whole[0] < 0n ? -1n : 1n);
  const [a, b, c] = whole.map((n) => n / g);
  const scale = new Fraction(lcm, g); // what both sides were multiplied by
  if (!(scale.num === 1n && scale.den === 1n)) {
    const by = scale.den === 1n ? `Multiply both sides by ${S(scale)}` : `Divide both sides by ${S(new Fraction(g, lcm))}`;
    P = P.mul(P.sub(P).add({ q: new Fraction(0n), a: new Fraction(0n), b: scale }));
    if (!squareOnly) steps.push({ rule: `${by} to keep the numbers simple`, work: `${fmt(P, v)} = 0` });
  }

  const alone = `${fmt(L, v)} = ${fmt(R, v)}` === `${v}² = ${S(new Fraction(-c, a))}`; // already "x² = number"
  const D = b * b - 4n * a * c;
  const s = D >= 0n ? isqrt(D) : 0n;
  const none = (why) => done('No real solution', { roots: [], note: why });

  if (D >= 0n && s * s === D) { // rational answers
    const roots = [new Fraction(-b - s, 2n * a), new Fraction(-b + s, 2n * a)];
    const factor = (r) => (r.num === 0n ? v : `(${r.den === 1n ? '' : r.den}${v} ${r.num > 0n ? '−' : '+'} ${abs(r.num)})`);
    // a(x − r)(x − s) with the denominators moved into the brackets; a common number may be left over.
    const k = a / (roots[0].den * roots[1].den);
    const lead = k === 1n ? '' : S(k);
    if (b === 0n && c !== 0n) {
      if (!alone) steps.push({ rule: `Get ${v}² alone`, work: `${v}² = ${S(new Fraction(-c, a))}` });
      steps.push({ rule: 'Take the square root of both sides. There are two answers, + and −', work: `${v} = ±${S(roots[1])}` });
    } else {
      if (c === 0n) steps.push({ rule: b === 0n ? `Only ${v}² is left` : `Both terms share ${v}, so take it out as a factor`, work: b === 0n ? `${v}² = 0` : `${v}(${fmt(P.sub(P).add({ q: new Fraction(0n), a: new Fraction(a), b: new Fraction(b) }), v)}) = 0` });
      else {
        const m = (b - s) / 2n, n = (b + s) / 2n;
        steps.push({ rule: `Find two numbers that multiply to ${S(a * c)}${a === 1n ? '' : ` (${S(a)} × ${paren(c)})`} and add to ${S(b)}`, work: `${S(n)} and ${S(m)}` });
        steps.push({ rule: 'Use them to factor', work: s === 0n ? `${lead}${factor(roots[0])}² = 0` : `${lead}${factor(roots[1])}${factor(roots[0])} = 0` });
      }
      if (b !== 0n || c !== 0n) steps.push({ rule: 'If two things multiply to 0, one of them must be 0', work: s === 0n ? `${v} = ${S(roots[0])}` : `${v} = ${S(roots[0])} or ${v} = ${S(roots[1])}` });
    }
    const distinct = s === 0n ? [roots[0]] : roots;
    steps.push({ rule: `Check: put ${distinct.length > 1 ? 'each answer' : `${v} = ${S(roots[0])}`} back into the original equation`,
      work: distinct.map((r) => `${distinct.length > 1 ? `${v} = ${S(r)}: ` : ''}${S(L.at(r))} = ${S(R.at(r))} ✓`).join(', ') });
    return done(distinct.map((r) => `${v} = ${S(r)}`).join(' or '), {
      roots: distinct.map((r) => ({ exact: r.toString(), value: toNumber(r) })),
      decimal: distinct.some((r) => !r.isInteger()) ? distinct.map((r) => r.toDecimal().replace('-', '−')).join(' or ') : null,
      note: s === 0n && c !== 0n ? 'Both factors are the same, so there is only one answer.' : undefined,
    });
  }

  if (b === 0n) {
    if (!alone) steps.push({ rule: `Get ${v}² alone`, work: `${v}² = ${S(new Fraction(-c, a))}` });
    if (D < 0n) return none('No real number squares to a negative number.');
  } else {
    steps.push({ rule: `It doesn't factor with whole numbers, so use the quadratic formula ${v} = (−b ± √(b² − 4ac)) / 2a`, work: `a = ${S(a)}, b = ${S(b)}, c = ${S(c)}` });
    steps.push({ rule: 'Work out the part under the root (the discriminant)', work: `b² − 4ac = ${paren(b)}² − 4 × ${S(a)} × ${paren(c)} = ${S(D)}` });
    if (D < 0n) return none('The part under the root is negative, so no real number works. The graph never touches the x-axis.');
  }
  const root = simplifyRoot(D);
  const text = surdText(-b, root.k, root.m, 2n * a);
  if (b === 0n) steps.push({ rule: 'Take the square root of both sides. There are two answers, + and −', work: `${v} = ${text}` });
  else {
    const raw = `(${S(-b)} ± √${D}) / ${S(2n * a)}`;
    steps.push({ rule: 'Put the numbers into the formula', work: `${v} = ${raw}` });
    if (raw.replace(/\s/g, '') !== text.replace(/\s/g, '')) steps.push({ rule: root.k > 1n ? `Simplify: √${D} = ${rootText(root)}, then divide by anything the numbers share` : 'Simplify', work: `${v} = ${text}` });
  }
  // Vieta's formulas check both answers exactly, with no rounding.
  steps.push({ rule: 'Check: the two answers should add to −b/a and multiply to c/a', work: `sum = ${S(new Fraction(-b, a))} ✓, product = ${S(new Fraction(c, a))} ✓` });
  const A = Number(a), B = Number(b), q = Math.sqrt(Number(D));
  const values = [(-B - q) / (2 * A), (-B + q) / (2 * A)];
  if (!values.every(Number.isFinite)) throw new MathError('Those numbers are too big for me.');
  return done(`${v} = ${text}`, { roots: values.map((value) => ({ exact: null, value })), decimal: values.map(tidy).join(' or ') });
}
