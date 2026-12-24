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

// Sleeping server: Render's gateway answers 502 (an HTML page, not NorthRoute's JSON) while the
// server wakes. Those requests never reached NorthRoute, so even a sign-up is safely sent again.
const gatewayPage = (status = 502) => ({ ok: false, status, json: async () => { throw new SyntaxError('not JSON'); } });

test('a sign-up bounced by the waking server is sent again until it gets through', async () => {
  config.wakeDelaysMs = [1, 1, 1, 1, 1];
  let n = 0;
  globalThis.fetch = async () => { n += 1; return n <= 3 ? gatewayPage(n === 2 ? 503 : 502) : ok({ token: 't', recoveryCode: 'c' }); };
  const r = await api.register({ name: 'A', email: 'a@example.com', password: 'Sudbury bus 22' });
  assert.equal(r.token, 't');
  assert.equal(n, 4);
});

test('a server that stays down gives up with a clear "starting up" message', async () => {
  config.wakeDelaysMs = [1, 1];
  let n = 0;
  globalThis.fetch = async () => { n += 1; return gatewayPage(502); };
  await assert.rejects(api.login('a@example.com', 'x'), (e) => e.gateway && /starting up/.test(e.message));
  assert.equal(n, 3, 'first try + 2 wake retries');
});

test("NorthRoute's own errors are never retried, even a 503", async () => {
  config.wakeDelaysMs = [1, 1, 1];
  let n = 0;
  globalThis.fetch = async () => { n += 1; return { ok: false, status: 503, json: async () => ({ error: 'Email reset is not switched on yet.', code: 'NO_EMAIL' }) }; };
  await assert.rejects(api.forgotPassword('a@example.com'), (e) => e.code === 'NO_EMAIL' && !e.gateway);
  assert.equal(n, 1);
});

test('a purchase bounced by the gateway is resent with the same key (still no double charge)', async () => {
  config.wakeDelaysMs = [1];
  const keys = [];
  globalThis.fetch = async (url, opts) => { keys.push(JSON.parse(opts.body).purchaseKey); return keys.length === 1 ? gatewayPage(502) : ok({ paid: true }); };
  await api.demoPurchase('tok', 'day', 'key-12345678');
  assert.deepEqual(keys, ['key-12345678', 'key-12345678']);
});

test('waking the server keeps asking until it answers', async () => {
  const { wakeServer } = await import('../src/services/api.js');
  config.wakePollMs = 1; config.wakeLimitMs = 2000;
  let n = 0;
  globalThis.fetch = async () => { n += 1; if (n === 1) throw new TypeError('offline'); return n < 4 ? gatewayPage(502) : ok({ ok: true }); };
  assert.equal(await wakeServer(), true);
  assert.equal(n, 4);
  config.wakeLimitMs = 20;
  globalThis.fetch = async () => gatewayPage(502);
  assert.equal(await wakeServer(), false, 'gives up after the limit, never throws');
});
