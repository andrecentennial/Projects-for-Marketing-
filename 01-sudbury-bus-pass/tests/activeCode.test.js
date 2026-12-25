import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restoreCode, codeFromPasses } from '../src/lib/activeCode.js';
import { toggleStop, savedFrom, cleanStops, MAX_SAVED } from '../src/lib/savedStops.js';

const NOW = 1_800_000_000_000;

test('a running code comes back; an expired, broken or far-future one does not', () => {
  assert.deepEqual(restoreCode({ qr: 'A', expiresAt: NOW + 60_000 }, NOW), { qr: 'A', expiresAt: NOW + 60_000 });
  for (const v of [null, {}, 'x', { qr: 'A', expiresAt: NOW }, { qr: '', expiresAt: NOW + 1000 }, { qr: 'A' }, { qr: 5, expiresAt: NOW + 1000 },
    { qr: 'A', expiresAt: NOW + 86_400_000 }]) assert.equal(restoreCode(v, NOW), null, JSON.stringify(v)); // a clock moved back can't keep a code alive for a day
});

test("the server's copy fills in when the phone lost its own", () => {
  const passes = [{ id: 1 }, { id: 2, active: { qr: 'B', expiresInSeconds: 40 } }, { id: 3, active: { qr: 'C', expiresInSeconds: 200 } }];
  assert.deepEqual(codeFromPasses(passes, NOW), { qr: 'C', expiresAt: NOW + 200_000 });
  for (const v of [null, [], [{ id: 1 }], [{ active: { qr: 'A', expiresInSeconds: 0 } }]]) assert.equal(codeFromPasses(v, NOW), null);
});

test('saved stops: add, remove, keep the newest, ignore garbage and stops that closed', () => {
  assert.deepEqual(toggleStop([], '1000'), ['1000']);
  assert.deepEqual(toggleStop(['1000', '1002'], '1000'), ['1002']);
  let list = [];
  for (let i = 0; i < 10; i++) list = toggleStop(list, String(i));
  assert.equal(list.length, MAX_SAVED);
  assert.equal(list[0], '9');
  assert.deepEqual(cleanStops(['a', 'a', 5, null, '']), ['a']);
  assert.deepEqual(cleanStops('nope'), []);
  assert.deepEqual(savedFrom([{ id: '1' }, { id: '2' }], ['2', 'gone', '1']).map((s) => s.id), ['2', '1']);
  assert.deepEqual(savedFrom(null, ['1']), []);
});
