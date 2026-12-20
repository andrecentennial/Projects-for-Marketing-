// Percentage questions, worked step by step with exact fractions.
import { Fraction, MathError } from './fraction.js';

const N = '(-?\\d+(?:\\.\\d+)?)';
const num = (s) => (s.startsWith('-') ? Fraction.parse(s.slice(1)).neg() : Fraction.parse(s));
const HUNDRED = new Fraction(100n);
const f = (x) => x.toString().replace('-', '−');
const nice = (x) => (x.isInteger() ? f(x) : `${f(x)} ≈ ${x.toDecimal()}`);

const PATTERNS = [
  // 15% of 80
  [new RegExp(`^(?:what is |find |calculate )?${N}\\s*%\\s*of\\s*\\$?${N}$`), ([p, n]) => {
    const P = num(p), X = num(n), r = P.div(HUNDRED).mul(X);
    return { problem: `${p}% of ${n}`, answer: f(r), decimal: r.isInteger() ? null : r.toDecimal(), steps: [
      { rule: 'Percent means "out of 100", so write it as a fraction', work: `${p}% = ${p}/100 = ${f(P.div(HUNDRED))}` },
      { rule: '"Of" means multiply', work: `${f(P.div(HUNDRED))} × ${n} = ${nice(r)}` },
    ] };
  }],
  // 20 is what percent of 80 / what percent of 80 is 20
  [new RegExp(`^${N}\\s*is what (?:percent|%) of\\s*${N}$`), ([a, b]) => partOf(a, b)],
  [new RegExp(`^what (?:percent|%) of\\s*${N}\\s*is\\s*${N}$`), ([b, a]) => partOf(a, b)],
  // 30 is 20% of what
  [new RegExp(`^${N}\\s*is\\s*${N}\\s*%\\s*of what(?: number)?$`), ([a, p]) => {
    const A = num(a), P = num(p).div(HUNDRED);
    if (P.num === 0n) throw new MathError('0% of any number is 0, so I can’t find the whole.');
    const r = A.div(P);
    return { problem: `${a} is ${p}% of what number?`, answer: f(r), decimal: r.isInteger() ? null : r.toDecimal(), steps: [
      { rule: 'Write the percent as a fraction', work: `${p}% = ${f(P)}` },
      { rule: 'Part = percent × whole, so whole = part ÷ percent', work: `${a} ÷ ${f(P)} = ${nice(r)}` },
    ] };
  }],
  // increase / decrease 50 by 10%
  [new RegExp(`^(increase|decrease|raise|reduce|discount)\\s*\\$?${N}\\s*by\\s*${N}\\s*%$`), ([verb, n, p]) => {
    const up = verb === 'increase' || verb === 'raise';
    const X = num(n), P = num(p).div(HUNDRED);
    const factor = up ? new Fraction(1n).add(P) : new Fraction(1n).sub(P);
    const change = X.mul(P), r = X.mul(factor);
    return { problem: `${up ? 'Increase' : 'Decrease'} ${n} by ${p}%`, answer: f(r), decimal: r.isInteger() ? null : r.toDecimal(), steps: [
      { rule: `Find ${p}% of ${n}`, work: `${f(P)} × ${n} = ${nice(change)}` },
      { rule: up ? 'Add it on' : 'Take it off', work: `${n} ${up ? '+' : '−'} ${f(change)} = ${nice(r)}` },
      { rule: `Shortcut: multiply by ${up ? '1 + ' : '1 − '}${f(P)} = ${f(factor)}`, work: `${n} × ${f(factor)} = ${nice(r)}` },
    ] };
  }],
  // percent change from 40 to 50
  [new RegExp(`^(?:what is the )?(?:percent(?:age)?|%) (?:change|increase|decrease) from\\s*${N}\\s*to\\s*${N}$`), ([a, b]) => {
    const A = num(a), B = num(b);
    if (A.num === 0n) throw new MathError("Percent change from 0 is undefined: you can't divide by zero.");
    const diff = B.sub(A), r = diff.div(A).mul(HUNDRED);
    return { problem: `Percent change from ${a} to ${b}`, answer: `${f(r)}%${r.num < 0n ? ' (a decrease)' : r.num > 0n ? ' (an increase)' : ''}`, decimal: r.isInteger() ? null : `${r.toDecimal()}%`, steps: [
      { rule: 'Change = new − original', work: `${b} − ${a} = ${f(diff)}` },
      { rule: 'Divide by the ORIGINAL amount, then × 100', work: `${f(diff)} ÷ ${a} × 100 = ${nice(r)}%` },
    ] };
  }],
];

function partOf(a, b) {
  const A = num(a), B = num(b);
  if (B.num === 0n) throw new MathError("You can't take a percent of 0: dividing by zero is undefined.");
  const frac = A.div(B), r = frac.mul(HUNDRED);
  return { problem: `${a} is what percent of ${b}?`, answer: `${f(r)}%`, decimal: r.isInteger() ? null : `${r.toDecimal()}%`, steps: [
    { rule: 'Write it as a fraction: part ÷ whole', work: `${a} ÷ ${b} = ${f(frac)}` },
    { rule: 'Multiply by 100 to turn it into a percent', work: `${f(frac)} × 100 = ${nice(r)}%` },
  ] };
}

export function solvePercent(message) {
  const s = message.toLowerCase().replace(/percent\b/g, (m, i, all) => (/\d\s*$/.test(all.slice(0, i)) ? '%' : m))
    .replace(/[?.!]+\s*$/, '').replace(/,/g, '').replace(/\s+/g, ' ').trim();
  for (const [re, fn] of PATTERNS) {
    const m = s.match(re);
    if (m) return { kind: 'percent', ...fn(m.slice(1)) };
  }
  return null;
}
