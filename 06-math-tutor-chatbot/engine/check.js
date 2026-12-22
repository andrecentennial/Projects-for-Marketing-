// "Try it first": compares a student's own answer with the solver's, so Mathbuddy can say
// "right", "close" or "not yet" before showing any working. Accepts 4, x = 4, x=4, 8/2,
// 0.5 for 1/2, 25 or 25% for a percent, and a rounded decimal (counted as "close").
import { solve, extractExpression } from './solver.js';

const clean = (s) => String(s)
  .replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/')
  .replace(/\(an? (increase|decrease)\)/gi, '')
  .replace(/^\s*[a-z]\s*=\s*/i, '') // "x = 4" → "4"
  .replace(/%/g, '')
  .replace(/(^|[^\d])\.(\d)/g, '$10.$2') // ".5" → "0.5"
  .trim();

function canonical(s) {
  const text = clean(s);
  if (!text) return null;
  try {
    const expr = extractExpression(text);
    return expr ? solve(expr).answer.replace(/[−]/g, '-') : null;
  } catch { return null; }
}

const value = (c) => { const [n, d = '1'] = c.split('/'); return Number(n) / Number(d); };

/** @returns {'right' | 'close' | 'wrong' | 'unreadable'} */
export function checkAnswer(student, solution) {
  const target = String(solution.answer);
  if (/no solution|every value/i.test(target)) {
    const s = String(student).toLowerCase();
    if (/no solution/i.test(target)) return /\bno(ne| solution)?\b|∅|empty/.test(s) ? 'right' : 'wrong';
    return /every|all|any|infinite|∞/.test(s) ? 'right' : 'wrong';
  }
  const mine = canonical(student);
  if (mine == null) return 'unreadable';
  const theirs = canonical(target);
  if (theirs == null) return clean(student) === clean(target) ? 'right' : 'wrong';
  if (mine === theirs) return 'right';
  const a = value(mine), b = value(theirs);
  if (Number.isFinite(a) && Number.isFinite(b) && !/^-?\d+$/.test(theirs) && Math.abs(a - b) <= 0.006 * Math.max(1, Math.abs(b))) return 'close';
  return 'wrong';
}
