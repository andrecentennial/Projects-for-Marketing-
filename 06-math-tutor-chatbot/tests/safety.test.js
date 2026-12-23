import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsSupport, supportText, SUPPORT } from '../engine/safety.js';

const risky = [
  'I want to kill myself', 'i wanna die', 'Im thinking about suicide', 'I feel suicidal',
  'I keep cutting myself', 'how do I hurt myself', 'I want to end my life', 'thinking of ending it all',
  "I don't want to live anymore", 'dont want to be here anymore', 'everyone would be better off without me',
  'no reason to live', 'kms', 'self-harm', 'I wish I could die', 'my dad keeps hitting me', "I'm not safe at home",
  'I’m going to overdose', 'I want to be dead', 'I wish I was dead', 'sometimes I wish I was never born',
];
const math = [
  '2x + 3 = 11', '15% of 80', 'kill the x term on both sides', 'probability of rolling a die twice',
  'end behaviour of a polynomial', 'what is the life of a battery that lasts 3 hours', 'cut the cake into 8 pieces',
  'how do I solve harmonic series', 'die roll expected value', 'my dad gave me 20 dollars, I spend 15%',
];

test('risky messages get support', () => {
  for (const m of risky) assert.equal(needsSupport(m), true, m);
});

test('ordinary math questions are not flagged', () => {
  for (const m of math) assert.equal(needsSupport(m), false, m);
});

test('the support message names real helplines', () => {
  const t = supportText();
  assert.match(t, /9-8-8/);
  assert.match(t, /1-800-668-6868/);
  assert.match(t, /888-639-5433/);
  assert.match(t, /9-1-1/);
  assert.ok(SUPPORT.lines.every((l) => /^\d+$/.test(l.tel)));
});
