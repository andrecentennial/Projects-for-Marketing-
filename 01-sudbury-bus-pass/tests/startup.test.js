import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareLaunch, within } from '../src/services/startup.js';

const later = (v, ms = 5) => new Promise((r) => setTimeout(() => r(v), ms));
const never = () => new Promise(() => {});
const base = { getSession: () => later(null), getPendingCode: () => later(null), wakeUp: () => later(true), fetchPasses: () => later([]) };

test('signed out: waits for the server to wake, then opens sign-up', async () => {
  let woke = false;
  const r = await prepareLaunch({ ...base, wakeUp: () => later(true, 20).then((v) => { woke = true; return v; }) });
  assert.equal(r.route, 'onboarding');
  assert.equal(woke, true);
});

test('signed in: fetches the passes before opening', async () => {
  const s = { token: 't', name: 'Andre' };
  const r = await prepareLaunch({ ...base, getSession: () => later(s), fetchPasses: (tok) => later([{ id: 1, tok }]) });
  assert.equal(r.route, 'locked');
  assert.deepEqual(r.passes, [{ id: 1, tok: 't' }]);
});

test('unsaved recovery code goes back to the code screen', async () => {
  const s = { token: 't' };
  const r = await prepareLaunch({ ...base, getSession: () => later(s), getPendingCode: () => later('K7PM-2XQF-9WRT') });
  assert.equal(r.route, 'onboarding');
  assert.equal(r.resume.recoveryCode, 'K7PM-2XQF-9WRT');
});

test('a server that never answers cannot trap the loading screen', async () => {
  const start = Date.now();
  const r = await prepareLaunch({ ...base, getSession: () => later({ token: 't' }), wakeUp: never, fetchPasses: never }, 60);
  assert.equal(r.route, 'locked');
  assert.equal(r.passes, null);
  assert.ok(Date.now() - start < 1000);
});

test('a failed pass download opens the wallet without them', async () => {
  const r = await prepareLaunch({ ...base, getSession: () => later({ token: 't' }), fetchPasses: () => Promise.reject(new Error('offline')) });
  assert.equal(r.passes, null);
});

test('within falls back on timeout and on error', async () => {
  assert.equal(await within(never(), 10, 'x'), 'x');
  assert.equal(await within(Promise.reject(new Error()), 10, 'y'), 'y');
  assert.equal(await within(later(3), 50, 'z'), 3);
});
