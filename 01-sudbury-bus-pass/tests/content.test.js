import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeContent, pickNewest } from '../src/lib/content.js';

const bundled = JSON.parse(readFileSync(new URL('../src/content/content.json', import.meta.url)));

test('bundled content has sourced facts, plans and FAQ', () => {
  const c = normalizeContent(bundled);
  assert.ok(c.stats.length >= 3);
  assert.ok(c.stats.every((s) => s.url && s.url.startsWith('https://')));
  assert.ok(c.plans.length > 0 && c.faq.length > 0);
});

test('malformed content cannot crash the screen', () => {
  const c = normalizeContent({ stats: [null, { value: 'x' }, { value: '1', label: 'ok', url: 'javascript:alert(1)' }], faq: 'nope' });
  assert.equal(c.stats.length, 1);
  assert.equal(c.stats[0].url, null);
  assert.deepEqual(c.faq, []);
  assert.deepEqual(normalizeContent(null).stats, []);
});

test('an older live copy never replaces a newer bundled one', () => {
  const a = { lastUpdated: '2026-12-18' };
  const b = { lastUpdated: '2026-01-01' };
  assert.equal(pickNewest(a, b), a);
  assert.equal(pickNewest(b, a), a);
  assert.equal(pickNewest(a, null), a);
});
