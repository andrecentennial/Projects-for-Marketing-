// Decide what kind of question a message is, and solve it.
// Returns a solution, or null when it's not a calculation (then the AI tutor can help).
import { solve, extractExpression } from './solver.js';
import { extractEquation, solveEquation } from './algebra.js';
import { solvePercent } from './percent.js';

export function answer(message) {
  const pct = solvePercent(message);
  if (pct) return pct;
  const eq = extractEquation(message);
  if (eq) return solveEquation(eq);
  const expr = extractExpression(message);
  if (expr) return { kind: 'arithmetic', ...solve(expr) };
  return null;
}

export { MathError } from './fraction.js';
