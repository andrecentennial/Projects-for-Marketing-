// Equations in one variable. Linear ones (Grade 9: one-step, two-step, brackets, variables on
// both sides, fractions) are solved here; anything with an x² goes to quadratic.js (Grade 10).
// Exact fractions throughout.
import { Fraction, MathError } from './fraction.js';
import { solveQuadratic } from './quadratic.js';

const ZERO = new Fraction(0n);
const ONE = new Fraction(1n);

const TOO_HIGH = 'That makes an x³ term or higher. I can solve linear equations and quadratics (x²) so far.';

// q·x² + a·x + b
class Lin {
  constructor(a = ZERO, b = ZERO, q = ZERO) { this.a = a; this.b = b; this.q = q; }
  add(o) { return new Lin(this.a.add(o.a), this.b.add(o.b), this.q.add(o.q)); }
  sub(o) { return new Lin(this.a.sub(o.a), this.b.sub(o.b), this.q.sub(o.q)); }
  neg() { return new Lin(this.a.neg(), this.b.neg(), this.q.neg()); }
  isConst() { return this.a.num === 0n && this.q.num === 0n; }
  at(x) { return this.q.mul(x).mul(x).add(this.a.mul(x)).add(this.b); }
  mul(o) {
    const cubic = this.q.mul(o.a).add(this.a.mul(o.q));
    if (cubic.num !== 0n || this.q.mul(o.q).num !== 0n) throw new MathError(TOO_HIGH);
    return new Lin(this.a.mul(o.b).add(this.b.mul(o.a)), this.b.mul(o.b), this.q.mul(o.b).add(this.a.mul(o.a)).add(this.b.mul(o.q)));
  }
  div(o) {
    if (!o.isConst()) throw new MathError('Dividing by an expression with the variable in it is coming soon.');
    return new Lin(this.a.div(o.b), this.b.div(o.b), this.q.div(o.b));
  }
}

const fmtNum = (f) => f.toString().replace('-', '−');
export function fmtLin(l, v) {
  const parts = [];
  for (const [c, letter] of [[l.q, `${v}²`], [l.a, v]]) {
    if (c.num === 0n) continue;
    const first = !parts.length;
    const size = first ? c : (c.num < 0n ? c.neg() : c); // later terms carry their sign as + or −
    const coef = size.num === 1n && size.den === 1n ? '' : size.num === -1n && size.den === 1n ? '−' : size.den === 1n ? fmtNum(size) : `(${fmtNum(size)})`;
    parts.push(`${first ? '' : c.num < 0n ? '− ' : '+ '}${coef}${letter}`);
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
        if (exp.b.num === 2n) return base.mul(base);
        throw new MathError(exp.b.num > 2n ? TOO_HIGH : `I can't solve equations with ${v} to the power ${fmtNum(exp.b)} yet.`);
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
    .replace(/²|\s*\bsquared\b/g, '^2').replace(/³|\s*\bcubed\b/g, '^3')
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
  const steps = [];
  const problem = `${left} = ${right}`.replace(/\*/g, '×').replace(/-/g, '−').replace(/\^2(?!\d)/g, '²');
  if (L.q.num !== 0n || R.q.num !== 0n) return solveQuadratic({ L, R, v, problem, fmt: fmtLin, linear: (l, r, first) => solveLinear({ L, R, l, r, v, problem, steps: first }) });
  return solveLinear({ L, R, l: L, r: R, v, problem, steps });
}

// L and R are the sides as typed (for the check at the end); l and r are what's left to solve.
function solveLinear({ L, R, l, r, v, problem, steps }) {
  const eq = (a, b) => `${fmtLin(a, v)} = ${fmtLin(b, v)}`;
  const simplified = eq(l, r);
  if (!steps.length && simplified.replace(/\s/g, '') !== problem.replace(/\s|\(|\)|×/g, '').replace(/\s/g, '')) {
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
  steps.push({ rule: `Check: put ${v} = ${fmtNum(x)} back into the original equation`, work: `${fmtNum(L.at(x))} = ${fmtNum(R.at(x))} ✓` });
  return { kind: 'equation', problem, steps, answer: `${v} = ${fmtNum(x)}`, decimal: x.isInteger() ? null : x.toDecimal() };
}

export { MathError };
