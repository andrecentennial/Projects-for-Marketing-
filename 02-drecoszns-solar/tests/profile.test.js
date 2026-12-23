import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, firstName, restoreProfile } from '../src/lib/profile.js';

test('names are cleaned and kept short', () => {
  assert.equal(cleanName('  Andre   Blake '), 'Andre Blake');
  assert.equal(cleanName('<script>alert(1)</script>Ann'), 'scriptalert(1)/scriptAnn');
  assert.equal(cleanName('Ann\u202Eevil'), 'Annevil');
  assert.equal(cleanName('x'.repeat(80)).length, 40);
});

test('greeting uses the first name only', () => {
  assert.equal(firstName('Andre Blake'), 'Andre');
  assert.equal(firstName('Ana-María López'), 'Ana-María');
  assert.equal(firstName(''), '');
  assert.equal(firstName('42'), '');
});

test('saved profile survives damage', () => {
  assert.deepEqual(restoreProfile(null), { name: '', welcomed: false });
  assert.deepEqual(restoreProfile('not json'), { name: '', welcomed: false });
  assert.deepEqual(restoreProfile('[1,2]'), { name: '', welcomed: false });
  assert.deepEqual(restoreProfile(JSON.stringify({ name: ' Andre ', welcomed: true })), { name: 'Andre', welcomed: true });
  assert.deepEqual(restoreProfile({ name: 5, welcomed: 'yes' }), { name: '', welcomed: false });
});
