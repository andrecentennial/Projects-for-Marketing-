// Shared rate limits and the background email queue: the parts that let more than one copy of
// the server run at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createLimiter, mongoStore, memoryStore } from '../limits.js';
import { createOutbox } from '../outbox.js';
import { createApp, ensureIndexes } from '../app.js';
import { fakeDb } from './fake-db.js';
import { freshDb, skip } from './db.js';

async function serve(app) {
  const s = app.listen(0);
  return { url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() };
}
function limitedApp(store, opts = {}) {
  const app = express();
  app.set('trust proxy', 1);
  const limit = createLimiter({ store, ...opts });
  app.post('/try', limit({ name: 'login', windowMs: 60_000, max: 3 }), (req, res) => res.json({ ok: true }));
  return app;
}
const tryIt = (url, ip = '1.2.3.4') => fetch(`${url}/try`, { method: 'POST', headers: { 'x-forwarded-for': ip } });

test('two copies of the server share one limit', async () => {
  const db = fakeDb();
  const store = mongoStore(db.collection('rateLimits'));
  const a = await serve(limitedApp(store)), b = await serve(limitedApp(store));
  try {
    const codes = [];
    for (const s of [a, b, a, b, a]) codes.push((await tryIt(s.url)).status);
    assert.deepEqual(codes, [200, 200, 200, 429, 429], 'the 4th try is refused, whichever copy gets it');
    const refused = await tryIt(b.url);
    assert.ok(Number(refused.headers.get('retry-after')) >= 1);
    assert.equal((await tryIt(a.url, '5.6.7.8')).status, 200, 'other addresses are not affected');
  } finally { a.close(); b.close(); }
  const [doc] = await db.collection('rateLimits').find({}).toArray();
  assert.match(doc._id, /^login:1\.2\.3\.4:\d+$/);
  assert.ok(doc.expiresAt instanceof Date, 'MongoDB deletes it after the window (TTL index)');
});

test('counts start again in the next minute', async () => {
  let t = 1_800_000_000_000;
  const limit = createLimiter({ store: memoryStore(), now: () => t });
  const app = express(); app.post('/try', limit({ name: 'x', windowMs: 60_000, max: 1 }), (q, r) => r.json({}));
  const s = await serve(app);
  try {
    assert.equal((await tryIt(s.url)).status, 200);
    assert.equal((await tryIt(s.url)).status, 429);
    t += 60_000;
    assert.equal((await tryIt(s.url)).status, 200);
  } finally { s.close(); }
});

test('if the database is down, limits still apply (in memory) and the outage is reported once', async () => {
  const errors = [];
  const broken = { hit: async () => { throw new Error('db down'); } };
  const s = await serve(limitedApp(broken, { onError: (e) => errors.push(e.message) }));
  try {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await tryIt(s.url)).status);
    assert.deepEqual(codes, [200, 200, 200, 429]);
    assert.deepEqual(errors, ['db down']);
  } finally { s.close(); }
});

test('the indexes MongoDB needs are created, including the ones that delete old records', { skip }, async () => {
  const db = await freshDb();
  await ensureIndexes(db);
  const names = async (c) => (await db.collection(c).indexes()).map((i) => [i.name, i.expireAfterSeconds]);
  assert.deepEqual((await names('rateLimits')).find(([n]) => n === 'expire_after_window'), ['expire_after_window', 0]);
  assert.deepEqual((await names('outbox')).find(([n]) => n === 'expire_unsent'), ['expire_unsent', 0]);
});

test('email queue: sent once, then deleted', async () => {
  const db = fakeDb();
  const sent = [];
  const box = createOutbox({ collection: db.collection('outbox'), mailer: async (m) => { sent.push(m); } });
  await box.enqueue({ to: 'a@example.com', subject: 'Hi', text: 'Code 123456', ttlMs: 900_000 });
  await box.idle();
  assert.deepEqual(sent, [{ to: 'a@example.com', subject: 'Hi', text: 'Code 123456' }]);
  assert.equal(await db.collection('outbox').countDocuments({}), 0, 'no code left sitting in the database');
});

test('email queue: a failed send is retried later, then given up and reported', async () => {
  const db = fakeDb();
  let t = 1_800_000_000_000, fails = 2;
  const sent = [], problems = [];
  const box = createOutbox({ collection: db.collection('outbox'), now: () => t, retryDelaysMs: [5_000, 15_000],
    mailer: async (m) => { if (fails-- > 0) throw new Error('email service down'); sent.push(m); },
    onError: (e, info) => problems.push(info) });
  await box.enqueue({ to: 'b@example.com', subject: 'Code', text: 'x', ttlMs: 900_000 });
  await box.idle();
  assert.equal(sent.length, 0);
  await box.kick(); await box.idle();
  assert.equal(sent.length, 0, 'not retried before its time');
  t += 5_000; await box.kick(); await box.idle();
  assert.equal(sent.length, 0, 'second failure');
  t += 15_000; await box.kick(); await box.idle();
  assert.equal(sent.length, 1, 'third try works');
  assert.deepEqual(problems, [{ gaveUp: false, attempts: 1 }, { gaveUp: false, attempts: 2 }]);

  fails = 99;
  await box.enqueue({ to: 'c@example.com', subject: 'Code', text: 'y', ttlMs: 900_000 });
  await box.idle(); t += 5_000; await box.kick(); await box.idle(); t += 15_000; await box.kick(); await box.idle();
  assert.deepEqual(problems.at(-1), { gaveUp: true, attempts: 3 });
  assert.equal(await db.collection('outbox').countDocuments({}), 0);
});

test('email queue: two copies never send the same email, and expired codes are never sent', async () => {
  const db = fakeDb();
  const sent = [];
  const mailer = async (m) => { await new Promise((r) => setTimeout(r, 5)); sent.push(m.to); };
  const one = createOutbox({ collection: db.collection('outbox'), mailer });
  const two = createOutbox({ collection: db.collection('outbox'), mailer });
  for (let i = 0; i < 6; i++) await db.collection('outbox').insertOne({ to: `r${i}@example.com`, subject: 's', text: 't', attempts: 0, nextAt: 0, claimedUntil: 0, expiresAtMs: Date.now() + 60_000 });
  await db.collection('outbox').insertOne({ to: 'late@example.com', subject: 's', text: 't', attempts: 0, nextAt: 0, claimedUntil: 0, expiresAtMs: Date.now() - 1 });
  await Promise.all([one.kick(), two.kick()]);
  await one.idle(); await two.idle();
  assert.equal(sent.length, 6);
  assert.equal(new Set(sent).size, 6, 'each email exactly once');
  assert.ok(!sent.includes('late@example.com'));
});

test('forgot password answers at once, even when the email service is slow', { skip }, async () => {
  const db = await freshDb(); await ensureIndexes(db);
  let release;
  const slow = new Promise((r) => { release = r; });
  const sent = [];
  const app = createApp({ db, mailer: async (m) => { await slow; sent.push(m); } });
  const s = await serve(app);
  try {
    await fetch(`${s.url}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ann', email: 'ann@example.com', password: 'Slow mail 2026' }) });
    const t0 = Date.now();
    const r = await fetch(`${s.url}/api/password/forgot`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ann@example.com' }) });
    assert.deepEqual(await r.json(), { sent: true });
    assert.ok(Date.now() - t0 < 1_000, 'did not wait for the email');
    assert.equal(sent.length, 0);
    release(); await app.outbox.idle();
    assert.match(sent[0].subject, /^Your NorthRoute code: \d{6}$/);
  } finally { s.close(); }
});
