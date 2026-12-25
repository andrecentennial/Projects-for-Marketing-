import { Fraction, MathError } from './fraction.js';

// ---------- 1. Turn a student's message into a clean expression ----------
const WORDS = [
  [/\bdivided by\b/gi, '/'], [/\bover\b/gi, '/'], [/\btimes\b/gi, '*'], [/\bmultiplied by\b/gi, '*'],
  [/\bplus\b/gi, '+'], [/\bminus\b/gi, '-'], [/\bto the power of\b/gi, '^'], [/\bsquared\b/gi, '^2'],
  [/\bcubed\b/gi, '^3'], [/²/g, '^2'], [/³/g, '^3'], [/[×·]/g, '*'], [/÷/g, '/'], [/[−–]/g, '-'], [/\*\*/g, '^'],
  [/(\d)\s*x\s*(?=[\d(])/gi, '$1*'], // "3 x 4" → 3*4 (only between numbers)
];

export function extractExpression(message) {
  let s = message.toLowerCase();
  for (const [pattern, replacement] of WORDS) s = s.replace(pattern, replacement);
  s = s.replace(/^(what('?s| is)|calculate|solve|evaluate|simplify|compute|how much is|find)\s*/i, '');
  s = s.replace(/[?=!]+\s*$/, '').trim();
  if (!s || /[^\d.+\-*/^()\s]/.test(s)) return null;
  return s;
}

// ---------- 2. Parse into a tree (recursive descent, BEDMAS precedence) ----------
function tokenize(src) {
  const tokens = [];
  const re = /\s*(\d+(?:\.\d+)?|[+\-*/^()])/y;
  let m;
  while (re.lastIndex < src.length && (m = re.exec(src))) tokens.push(m[1]);
  if (re.lastIndex < src.trimEnd().length) throw new MathError(`I got stuck reading "${src.slice(re.lastIndex).trim()}".`);
  return tokens;
}

export function parse(src) {
  const t = tokenize(src);
  let i = 0;
  const peek = () => t[i];
  const take = () => t[i++];

  function expr() { // + and -
    let left = term();
    while (peek() === '+' || peek() === '-') left = { op: take(), left, right: term() };
    return left;
  }
  function term() { // * and /, plus implied multiplication like 2(3+4)
    let left = unary();
    while (peek() === '*' || peek() === '/' || peek() === '(') {
      const op = peek() === '(' ? '*' : take();
      left = { op, left, right: unary() };
    }
    return left;
  }
  function unary() { // the sign binds looser than ^, so -2^2 = -(2^2) = -4
    if (peek() === '-') { take(); return { op: 'neg', arg: unary() }; }
    if (peek() === '+') { take(); return unary(); }
    return power();
  }
  function power() { // ^ is right-associative: 2^3^2 = 2^(3^2); exponent may be negative: 2^-2
    const base = atom();
    if (peek() === '^') { take(); return { op: '^', left: base, right: unary() }; }
    return base;
  }
  function atom() {
    const tok = take();
    if (tok === undefined) throw new MathError('The expression ends too early — is something missing?');
    if (tok === '(') {
      const inside = expr();
      if (take() !== ')') throw new MathError('A bracket was opened but never closed.');
      return { ...inside, bracket: true };
    }
    if (/^\d/.test(tok)) return { value: Fraction.parse(tok) };
    throw new MathError(`I didn't expect "${tok}" there.`);
  }

  const tree = expr();
  if (i < t.length) throw new MathError(t[i] === ')' ? 'There is a closing bracket without an opening one.' : `I didn't expect "${t[i]}" there.`);
  return tree;
}

// ---------- 3. Print a tree back as text ----------
const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4 };
const SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^' };

export function show(node) {
  if ('value' in node) {
    const s = node.value.toString().replace('-', '−');
    if (node.top) return s;
    return node.value.isInteger() && node.value.num >= 0n ? s : `(${s})`;
  }
  let s;
  if (node.op === 'neg') s = `−${show(node.arg)}`;
  else {
    const wrap = (child, rightSide) => {
      if (!child.op || child.bracket) return show(child);
      const needs = PREC[child.op] < PREC[node.op] || (rightSide && PREC[child.op] === PREC[node.op] && node.op !== '^');
      return needs ? `(${show(child)})` : show(child);
    };
    s = `${wrap(node.left, false)} ${SYMBOL[node.op]} ${wrap(node.right, true)}`;
  }
  return node.bracket ? `(${s})` : s;
}

// ---------- 4. Solve one operation at a time, explaining each step ----------
const RULE = {
  '^': 'Exponents come before × ÷ + − (the E in BEDMAS)',
  '*': 'Multiply (× and ÷ go left to right)',
  '/': 'Divide (× and ÷ go left to right)',
  '+': 'Add (+ and − go left to right)',
  '-': 'Subtract (+ and − go left to right)',
  neg: 'Apply the negative sign',
};

function compute(node) {
  const a = node.left?.value, b = node.right?.value;
  switch (node.op) {
    case '+': return a.add(b);
    case '-': return a.sub(b);
    case '*': return a.mul(b);
    case '/': return a.div(b);
    case '^': return a.pow(b);
    case 'neg': return node.arg.value.neg();
  }
}

const isNum = (n) => 'value' in n;
const ready = (n) => (n.op === 'neg' ? isNum(n.arg) : isNum(n.left) && isNum(n.right));

// Find the first operation that's ready, searching left → right, inside brackets first.
function reduceOnce(node, insideBracket = false) {
  if (isNum(node)) return null;
  const inB = insideBracket || !!node.bracket;
  const kids = node.op === 'neg' ? ['arg'] : ['left', 'right'];

  // brackets first (B in BEDMAS)
  for (const k of kids) {
    if (node[k].bracket && !isNum(node[k])) {
      const r = reduceOnce(node[k], true);
      if (r) return { node: { ...node, [k]: r.node }, info: r.info };
    }
  }
  for (const k of kids) {
    const r = reduceOnce(node[k], inB);
    if (r) return { node: { ...node, [k]: r.node }, info: r.info };
  }
  if (ready(node)) {
    const value = compute(node);
    const before = show({ ...node, bracket: false });
    return { node: { value }, info: { before, after: value.toString(), rule: inB ? `Brackets first → ${RULE[node.op]}` : RULE[node.op] } };
  }
  return null;
}

export function solve(input) {
  const tree = parse(input);
  const steps = [];
  let current = tree;
  while (!isNum(current)) {
    const r = reduceOnce(current);
    current = r.node;
    steps.push({ ...r.info, after: r.info.after.replace('-', '−'), expression: show({ ...current, top: true }) });
    if (steps.length > 200) throw new MathError('That problem has too many steps for me.');
  }
  const answer = current.value;
  return {
    problem: show(tree),
    steps,
    answer: answer.toString(),
    decimal: answer.isInteger() ? null : answer.toDecimal(),
  };
}

export { MathError };
