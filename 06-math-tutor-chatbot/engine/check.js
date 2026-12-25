// "Try it first": compares a student's own answer with the solver's, so Quotie can say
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

// Every answer a student typed for a quadratic, as numbers: "2 or -3", "x = 2, x = -3", "±2",
// "1 ± √2", "(3 + sqrt(5))/2". Returns null when any part can't be read.
function typedRoots(student) {
  const text = String(student).replace(/[−–]/g, '-').replace(/\+\s*\/\s*-|\+-/g, '±').replace(/sqrt/gi, '√').replace(/√\s*\(\s*(\d+(?:\.\d+)?)\s*\)/g, '√$1');
  const out = [];
  for (const part of text.split(/\bor\b|\band\b|[,;&]/i).filter((p) => p.trim())) {
    for (const sign of part.includes('±') ? ['+', '-'] : ['']) {
      let bad = false;
      const one = clean(part).replace('±', sign).replace(/(\d|\))\s*(?=√)/g, '$1*')
        .replace(/√\s*(\d+(?:\.\d+)?)/g, (_, n) => { const r = Math.sqrt(Number(n)); if (!(r < 1e12)) bad = true; return bad ? '' : `(${r.toFixed(10)})`; });
      const c = bad ? null : canonical(one);
      if (c == null) return null;
      out.push(value(c));
    }
  }
  return out.length ? out : null;
}

function checkRoots(student, roots) {
  const mine = typedRoots(student);
  if (!mine) return 'unreadable';
  const near = (x, r) => Math.abs(x - r.value) <= 0.006 * Math.max(1, Math.abs(r.value));
  const exact = (x, r) => (r.exact ? Math.abs(x - r.value) <= 1e-9 * Math.max(1, Math.abs(r.value)) : near(x, r)); // a root like √2 may be given rounded
  const loose = (x, r) => exact(x, r) || (!/^-?\d+$/.test(r.exact) && near(x, r));
  if (!mine.every((x) => roots.some((r) => loose(x, r)))) return 'wrong';
  if (!roots.every((r) => mine.some((x) => loose(x, r)))) return 'partial';
  return mine.every((x) => roots.some((r) => exact(x, r))) ? 'right' : 'close';
}

/** @returns {'right' | 'close' | 'partial' | 'wrong' | 'unreadable'} 'partial': one of two answers */
export function checkAnswer(student, solution) {
  const target = String(solution.answer);
  if (/no (real )?solution|every value/i.test(target)) {
    const s = String(student).toLowerCase();
    if (/no (real )?solution/i.test(target)) return /\bno(ne| real| solution)?\b|∅|empty/.test(s) ? 'right' : 'wrong';
    return /every|all|any|infinite|∞/.test(s) ? 'right' : 'wrong';
  }
  if (solution.roots?.length) return checkRoots(student, solution.roots);
  const mine = canonical(student);
  if (mine == null) return 'unreadable';
  const theirs = canonical(target);
  if (theirs == null) return clean(student) === clean(target) ? 'right' : 'wrong';
  if (mine === theirs) return 'right';
  const a = value(mine), b = value(theirs);
  if (Number.isFinite(a) && Number.isFinite(b) && !/^-?\d+$/.test(theirs) && Math.abs(a - b) <= 0.006 * Math.max(1, Math.abs(b))) return 'close';
  return 'wrong';
}
