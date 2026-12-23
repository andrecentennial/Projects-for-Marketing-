import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Bad connection: the app's network layer must give up instead of hanging, retry reads once,
// never retry a purchase by itself, and say what kind of failure it was.
process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
const { api, config } = await import('../src/services/api.js');
config.timeoutMs = 50;
config.retryDelayMs = 5;

let calls;
beforeEach(() => { calls = []; });
const ok = (data) => ({ ok: true, status: 200, json: async () => data });

test('a server that never answers times out as "offline" instead of hanging', async () => {
  globalThis.fetch = (url, opts) => { calls.push(url); return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted')))); };
  const started = Date.now();
  await assert.rejects(api.products(), (e) => e.offline === true);
  assert.ok(Date.now() - started < 1000);
  assert.equal(calls.length, 2, 'a read is tried twice');
});

test('a read that fails once (weak signal, sleeping server) succeeds on the retry', async () => {
  let n = 0;
  globalThis.fetch = async () => { n += 1; if (n === 1) throw new TypeError('Network request failed'); return ok({ products: [{ id: 'day' }] }); };
  const r = await api.products();
  assert.equal(r.products[0].id, 'day');
  assert.equal(n, 2);
});

test('a purchase is never retried by the network layer (no double charge)', async () => {
  let n = 0;
  globalThis.fetch = async () => { n += 1; throw new TypeError('Network request failed'); };
  await assert.rejects(api.demoPurchase('tok', 'day', 'key-12345678'), (e) => e.offline);
  assert.equal(n, 1);
});

test('the purchase key goes to the server with every purchase request', async () => {
  let body;
  globalThis.fetch = async (url, opts) => { body = JSON.parse(opts.body); return ok({ paid: true }); };
  await api.demoPurchase('tok', 'day', 'key-12345678');
  assert.equal(body.purchaseKey, 'key-12345678');
});

test('"signed in elsewhere" comes back as status 401, not as "offline"', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: 'Session expired' }) });
  await assert.rejects(api.passes('old-token'), (e) => e.status === 401 && !e.offline && e.message === 'Session expired');
});

test('a garbled reply from a proxy or captive portal is an error, not a crash', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token <'); } });
  await assert.rejects(api.passes('tok'), (e) => e.status === 502);
});
