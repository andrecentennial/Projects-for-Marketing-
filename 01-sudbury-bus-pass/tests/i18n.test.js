import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { FR } from '../src/lib/fr.js';

// Every literal passed to t('...') in the app must have a French translation,
// and each translation must keep the same {slots}.
const root = new URL('../src/', import.meta.url).pathname;
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : []);
const used = new Set();
for (const f of files(root)) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) used.add(m[2].replace(/\\(['"])/g, '$1'));
  for (const m of src.matchAll(/\bt\(\s*valid \? '([^']+)' : '([^']+)'/g)) { used.add(m[1]); used.add(m[2]); }
}
const slots = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('every phrase on screen has a French translation', () => {
  assert.ok(used.size > 60, `found only ${used.size} phrases`);
  const missing = [...used].filter((s) => !(s in FR));
  assert.deepEqual(missing, []);
});

test('translations keep the same {slots} as the English', () => {
  const bad = Object.entries(FR).filter(([en, fr]) => slots(en) !== slots(fr)).map(([en]) => en);
  assert.deepEqual(bad, []);
});

test('fare names and pass names the server sends are translated', () => {
  for (const s of ['Adult', 'Student', 'Senior', 'Concession', 'Single ride', 'Day pass', '6-ride card', '31-day pass']) assert.ok(FR[s], s);
});
