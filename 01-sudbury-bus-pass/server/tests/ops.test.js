// Production basics: request IDs and logs, gzip, readiness, data export and clean shutdown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createApp, ensureIndexes } from '../app.js';
import { requestLog, databaseReady, gracefulShutdown } from '../ops.js';
import { fakeDb } from './fake-db.js';
import { freshDb, skip } from './db.js';

async function start(opts = {}) {
  const db = opts.db || await freshDb();
  await ensureIndexes(db);
  const app = createApp({ db, ...opts });
  const server = app.listen(0);
  return { db, app, base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
const post = (base, path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('every answer carries a request ID; the log line has no query string or personal data', async () => {
  const lines = [];
  const app = express();
  app.use(requestLog({ log: (l) => lines.push(JSON.parse(l)) }));
  app.get('/api/passes/:id', (req, res) => res.json({ id: req.id }));
  app.get('/api/health', (req, res) => res.json({}));
  const s = app.listen(0); const base = `http://127.0.0.1:${s.address().port}`;
  try {
    const r = await fetch(`${base}/api/passes/64b7f0c2a1b2c3d4e5f60718?email=ann@example.com`, { headers: { 'x-request-id': 'phone-abc-12345' } });
    assert.equal(r.headers.get('x-request-id'), 'phone-abc-12345');
    const bad = await fetch(`${base}/api/health`, { headers: { 'x-request-id': '<script>' } });
    assert.match(bad.headers.get('x-request-id'), /^[0-9a-f-]{36}$/, 'a strange ID is replaced');
    await new Promise((r2) => setTimeout(r2, 20));
    assert.equal(lines.length, 1, 'health checks are not logged');
    assert.deepEqual({ ...lines[0], t: 0, ms: 0 }, { t: 0, id: 'phone-abc-12345', method: 'GET', path: '/api/passes/:id', status: 200, ms: 0 });
    assert.ok(!JSON.stringify(lines).includes('ann@'), 'no query string, no email');
  } finally { s.close(); }
});

test('large answers are gzipped for phones on slow data', { skip }, async () => {
  const db = await freshDb(); await ensureIndexes(db);
  for (let i = 0; i < 40; i++) await db.collection('products').insertOne({ name: `Test product number ${i} with a longer name`, priceCents: 100 + i, active: true, sort: 10 + i });
  const s = await start({ db });
  try {
    const r = await fetch(`${s.base}/api/products`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(r.headers.get('content-encoding'), 'gzip');
    assert.ok((await r.json()).products.length >= 40, 'still reads fine');
    assert.ok(r.headers.get('x-request-id'));
  } finally { s.close(); }
});

test('readiness says whether the database answers', { skip }, async () => {
  assert.equal(await databaseReady(fakeDb()), true);
  assert.equal(await databaseReady({ command: async () => { throw new Error('down'); } }), false);
  assert.equal(await databaseReady({ command: () => new Promise(() => {}) }, 50), false, 'a hung database counts as not ready');
  const s = await start();
  try { assert.deepEqual(await (await fetch(`${s.base}/api/ready`)).json(), { ok: true, db: 'ok' }); } finally { s.close(); }
});

test('download my data: everything about me, and no secrets', { skip }, async () => {
  const s = await start();
  try {
    const reg = await (await post(s.base, '/api/register', { name: 'Ann', email: 'ann@example.com', password: 'Export me 2026' })).json();
    const products = (await (await fetch(`${s.base}/api/products`)).json()).products;
    await post(s.base, '/api/demo-purchase', { productId: products[0].id }, { authorization: `Bearer ${reg.token}`, 'idempotency-key': 'k-12345678' });
    const r = await fetch(`${s.base}/api/me/export`, { headers: { authorization: `Bearer ${reg.token}` } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-disposition'), /attachment; filename="northroute-my-data.json"/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const data = await r.json();
    assert.equal(data.account.email, 'ann@example.com');
    assert.equal(data.account.name, 'Ann');
    assert.equal(data.passes.length, 1);
    const text = JSON.stringify(data);
    for (const secret of ['Hash', 'token', 'scrypt', reg.token, reg.recoveryCode]) assert.ok(!text.includes(secret), `no ${secret}`);
    assert.equal((await fetch(`${s.base}/api/me/export`)).status, 401, 'signed-in riders only');
  } finally { s.close(); }
});

test('clean shutdown: stops new requests, finishes emails, closes the database, then exits', async () => {
  const steps = [];
  const server = { close: (cb) => { steps.push('server'); cb(); } };
  const outbox = { stop: () => steps.push('outbox stop'), idle: async () => steps.push('emails sent') };
  const mongo = { close: async () => steps.push('database') };
  let code = null;
  const stop = gracefulShutdown({ server, outbox, mongo, log: () => {}, exit: (c) => { code = c; } });
  await stop('SIGTERM');
  await stop('SIGTERM');
  assert.deepEqual(steps, ['outbox stop', 'server', 'emails sent', 'database'], 'runs once, in order');
  assert.equal(code, 0);
  process.removeAllListeners('SIGTERM'); process.removeAllListeners('SIGINT');
});
