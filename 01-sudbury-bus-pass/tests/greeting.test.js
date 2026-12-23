import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstName } from '../src/lib/greeting.js';

test('greeting uses the first name only', () => {
  assert.equal(firstName('Andre Blake'), 'Andre');
  assert.equal(firstName('  Ana-María   Lopez '), 'Ana-María');
  assert.equal(firstName('DeShawn'), 'DeShawn');
});

test('greeting falls back when there is no usable name', () => {
  assert.equal(firstName(''), '');
  assert.equal(firstName(undefined), '');
  assert.equal(firstName('123'), '');
});

test('greeting shortens very long first names', () => {
  assert.equal(firstName('A'.repeat(40)).length, 20);
});
