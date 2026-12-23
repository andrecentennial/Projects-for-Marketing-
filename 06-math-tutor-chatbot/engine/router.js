// Decide what kind of question a message is, and solve it.
// Returns a solution, or null when it's not a calculation (then the AI tutor can help).
import { solve, extractExpression } from './solver.js';
import { extractEquation, solveEquation } from './algebra.js';
import { solvePercent } from './percent.js';
import { MathError } from './fraction.js';

// Limits that keep any input from freezing or crashing the page: no real homework problem
// is longer than this or nested deeper.
export const MAX_LENGTH = 300;
export const MAX_DEPTH = 30;

function checkSize(message) {
  if (typeof message !== 'string') throw new MathError("I didn't understand that.");
  if (message.length > MAX_LENGTH) throw new MathError(`That's too long for me (over ${MAX_LENGTH} characters). Try one problem at a time.`);
  let depth = 0;
  for (const c of message) {
    if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    if (depth > MAX_DEPTH) throw new MathError('That has too many brackets inside brackets for me.');
  }
}

export function answer(message) {
  checkSize(message);
  const pct = solvePercent(message);
  if (pct) return pct;
  const eq = extractEquation(message);
  if (eq) return solveEquation(eq);
  const expr = extractExpression(message);
  if (expr) return { kind: 'arithmetic', ...solve(expr) };
  return null;
}

export { MathError } from './fraction.js';
