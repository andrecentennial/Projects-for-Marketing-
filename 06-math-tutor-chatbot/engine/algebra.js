// Linear equations in one variable (Grade 9: one-step, two-step, brackets,
// variables on both sides, fractions). Exact fractions throughout.
import { Fraction, MathError } from './fraction.js';

const ZERO = new Fraction(0n);
const ONE = new Fraction(1n);

// a·x + b
class Lin {
  constructor(a = ZERO, b = ZERO) { this.a = a; this.b = b; }
  add(o) { return new Lin(this.a.add(o.a), this.b.add(o.b)); }
  sub(o) { return new Lin(this.a.sub(o.a), this.b.sub(o.b)); }
  neg() { return new Lin(this.a.neg(), this.b.neg()); }
  isConst() { return this.a.num === 0n; }
  mul(o) {
    if (!this.isConst() && !o.isConst()) throw new MathError('That makes an x² term. I can solve linear equations (no x², x³…) so far.');
    if (this.isConst()) return new Lin(o.a.mul(this.b), o.b.mul(this.b));
    return new Lin(this.a.mul(o.b), this.b.mul(o.b));
  }
  div(o) {
    if (!o.isConst()) throw new MathError('Dividing by an expression with the variable in it is coming soon.');
    return new Lin(this.a.div(o.b), this.b.div(o.b));
  }
}

const fmtNum = (f) => f.toString().replace('-', '−');
export function fmtLin(l, v) {
  const parts = [];
  if (l.a.num !== 0n) {
    const coef = l.a.num === 1n && l.a.den === 1n ? '' : l.a.num === -1n && l.a.den === 1n ? '−' : l.a.den === 1n ? fmtNum(l.a) : `(${fmtNum(l.a)})`;
    parts.push(`${coef}${v}`);
  }
  if (l.b.num !== 0n || !parts.length) {
    if (!parts.length) parts.push(fmtNum(l.b));
    else parts.push(l.b.num < 0n ? `− ${fmtNum(l.b.neg())}` : `+ ${fmtNum(l.b)}`);
  }
  return parts.join(' ');
}

function tokenize(src, v) {
  const tokens = [];
  const re = /\s*(\d+(?:\.\d+)?|[a-z]|[+\-*/^()])/y;
  let m;
  while (re.lastIndex < src.length && (m = re.exec(src))) {
    if (/[a-z]/.test(m[1]) && m[1] !== v) throw new MathError(`I can solve for one letter at a time. I see "${v}" and "${m[1]}".`);
    tokens.push(m[1]);
  }
  if (re.lastIndex < src.trimEnd().length) throw new MathError(`I got stuck reading "${src.slice(re.lastIndex).trim()}".`);
  return tokens;
}

function parseSide(src, v) {
  const t = tokenize(src, v);
  if (!t.length) throw new MathError('One side of the equation is empty.');
  let i = 0;
  const peek = () => t[i];
  const take = () => t[i++];
  const startsAtom = (tok) => tok === '(' || tok === v || /^\d/.test(tok ?? '');
  function expr() {
    let left = term();
    while (peek() === '+' || peek() === '-') left = take() === '+' ? left.add(term()) : left.sub(term());
    return left;
  }
  function term() {
    let left = unary();
    while (peek() === '*' || peek() === '/' || startsAtom(peek())) {
      const op = peek() === '*' || peek() === '/' ? take() : '*'; // 2x, 3(x+1), x(2)
      const right = unary();
      left = op === '*' ? left.mul(right) : left.div(right);
    }
    return left;
  }
  function unary() {
    if (peek() === '-') { take(); return unary().neg(); }
    if (peek() === '+') { take(); return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek() === '^') {
      take();
      const exp = unary();
      if (!exp.isConst() || exp.b.den !== 1n) throw new MathError('Exponents must be whole numbers.');
      if (!base.isConst()) {
        if (exp.b.num === 1n) return base;
        throw new MathError('That makes an x² term. I can solve linear equations (no x², x³…) so far.');
      }
      return new Lin(ZERO, base.b.pow(exp.b));
    }
    return base;
  }
  function atom() {
    const tok = take();
    if (tok === undefined) throw new MathError('The equation ends too early. Is something missing?');
    if (tok === '(') {
      const inside = expr();
      if (take() !== ')') throw new MathError('A bracket was opened but never closed.');
      return inside;
    }
    if (tok === v) return new Lin(ONE, ZERO);
    if (/^\d/.test(tok)) return new Lin(ZERO, Fraction.parse(tok));
    throw new MathError(`I didn't expect "${tok}" there.`);
  }
  const out = expr();
  if (i < t.length) throw new MathError(`I didn't expect "${t[i]}" there.`);
  return out;
}

// Spot "2x + 3 = 11" style messages. Returns { left, right, variable } or null.
export function extractEquation(message) {
  let s = message.toLowerCase()
    .replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
    .replace(/\btimes\b/g, '*').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\bdivided by\b/g, '/')
    .replace(/\bequals\b|\bis equal to\b/g, '=');
  s = s.replace(/^\s*(solve( for [a-z])?|find [a-z]|what is [a-z]( if| when)?)\s*:?\s*/, '');
  s = s.replace(/[?.!]+\s*$/, '').trim();
  const parts = s.split('=');
  if (parts.length !== 2) return null;
  const letters = new Set(s.match(/[a-z]/g) || []);
  if (letters.size === 0 || /[a-z]{2,}/.test(s)) return null; // no variable, or still has words
  if (/[^\da-z.+\-*/^()=\s]/.test(s)) return null;
  const [variable] = [...letters];
  return { left: parts[0].trim(), right: parts[1].trim(), variable };
}

export function solveEquation({ left, right, variable: v }) {
  const L = parseSide(left, v);
  const R = parseSide(right, v);
  const eq = (l, r) => `${fmtLin(l, v)} = ${fmtLin(r, v)}`;
  const steps = [];
  const problem = `${left} = ${right}`.replace(/\*/g, '×').replace(/-/g, '−');
  let l = L, r = R;

  const simplified = eq(l, r);
  if (simplified.replace(/\s/g, '') !== problem.replace(/\s|\(|\)|×/g, '').replace(/\s/g, '')) {
    steps.push({ rule: 'Simplify each side (expand brackets, collect like terms)', work: simplified });
  }
  if (r.a.num !== 0n) {
    const move = new Lin(r.a, ZERO);
    const verb = r.a.num > 0n ? `Subtract ${fmtLin(move, v)} from` : `Add ${fmtLin(move.neg(), v)} to`;
    l = l.sub(move); r = r.sub(move);
    steps.push({ rule: `${verb} both sides, so the ${v} terms are on the left`, work: eq(l, r) });
  }
  if (l.a.num === 0n) {
    const same = l.b.num * r.b.den === r.b.num * l.b.den;
    return { kind: 'equation', problem, steps, answer: same ? `Every value of ${v} works` : 'No solution', decimal: null,
      note: same ? 'Both sides are always equal.' : `The ${v} terms cancel and leave a false statement, so no value of ${v} works.` };
  }
  if (l.b.num !== 0n) {
    const k = new Lin(ZERO, l.b);
    const verb = l.b.num > 0n ? `Subtract ${fmtNum(l.b)} from` : `Add ${fmtNum(l.b.neg())} to`;
    l = l.sub(k); r = r.sub(k);
    steps.push({ rule: `${verb} both sides to get the ${v} term alone`, work: eq(l, r) });
  }
  if (!(l.a.num === 1n && l.a.den === 1n)) {
    const a = l.a;
    r = new Lin(ZERO, r.b.div(a)); l = new Lin(ONE, ZERO);
    steps.push({ rule: a.den === 1n ? `Divide both sides by ${fmtNum(a)}` : `Multiply both sides by ${fmtNum(new Fraction(a.den, a.num))} (the reciprocal of ${fmtNum(a)})`, work: eq(l, r) });
  }
  const x = r.b;
  // Check by substituting back into the original equation.
  const at = (lin) => lin.a.mul(x).add(lin.b);
  steps.push({ rule: `Check: put ${v} = ${fmtNum(x)} back into the original equation`, work: `${fmtNum(at(L))} = ${fmtNum(at(R))} ✓` });
  return { kind: 'equation', problem, steps, answer: `${v} = ${fmtNum(x)}`, decimal: x.isInteger() ? null : x.toDecimal() };
}

export { MathError };
