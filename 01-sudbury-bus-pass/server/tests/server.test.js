import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, ensureIndexes } from '../app.js';
import { fakeDb } from './fake-db.js';

const ADMIN = 'x'.repeat(30);
let server, base, db;
const call = async (path, { token, method = 'GET', body } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};

before(async () => {
  db = fakeDb();
  // an old non-unique index with the same keys, like the one made by hand in Atlas
  await db.collection('riders').createIndex({ tokenHash: 1 }, { name: 'tokenHash_unique' });
  await ensureIndexes(db);
  server = createApp({ db, adminToken: ADMIN }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('ensureIndexes replaces a non-unique index and seeds products', async () => {
  const ix = (await db.collection('riders').indexes()).find((i) => i.name === 'tokenHash_unique');
  assert.equal(ix.unique, true);
  assert.equal(await db.collection('products').countDocuments({}), 4);
});

test('register validates input and returns a token once', async () => {
  assert.equal((await call('/api/register', { method: 'POST', body: { name: 'A', email: 'bad' } })).status, 400);
  const r = await call('/api/register', { method: 'POST', body: { name: 'Test Rider', email: 'Test@Example.com', fareType: 'Student' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.token.length > 30);
  const stored = await db.collection('riders').findOne({ email: 'test@example.com' });
  assert.ok(stored && !('token' in stored) && stored.tokenHash);
  assert.equal(stored.fareType, 'Student (pending verification)');
  assert.equal((await call('/api/register', { method: 'POST', body: { name: 'X', email: 'test@example.com' } })).status, 409);
});

test('demo purchase, then ride use is atomic and stops at zero', async () => {
  const { body: { token } } = await call('/api/register', { method: 'POST', body: { name: 'B', email: 'b@example.com' } });
  assert.equal((await call('/api/products')).body.demo, true);
  assert.equal((await call('/api/payment-sheet', { token, method: 'POST', body: { productId: 'single' } })).body.demo, true);
  assert.equal((await call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'nope' } })).status, 400);
  assert.equal((await call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'single' } })).status, 200);
  const [pass] = (await call('/api/passes', { token })).body;
  assert.equal(pass.ridesLeft, 1);
  const first = await call(`/api/passes/${pass.id}/activate`, { token, method: 'POST' });
  assert.match(first.body.qr, /^RIDEEASY-DEMO\./);
  assert.equal((await call(`/api/passes/${pass.id}/activate`, { token, method: 'POST' })).body.error, 'No rides left');
  assert.equal((await call('/api/passes/not-an-id/activate', { token, method: 'POST' })).status, 404);
});

test("riders can't see or use another rider's pass", async () => {
  const a = (await call('/api/register', { method: 'POST', body: { name: 'C', email: 'c@example.com' } })).body.token;
  const b = (await call('/api/register', { method: 'POST', body: { name: 'D', email: 'd@example.com' } })).body.token;
  await call('/api/demo-purchase', { token: a, method: 'POST', body: { productId: 'day' } });
  const [pass] = (await call('/api/passes', { token: a })).body;
  assert.equal((await call('/api/passes', { token: b })).body.length, 0);
  assert.equal((await call(`/api/passes/${pass.id}/activate`, { token: b, method: 'POST' })).status, 404);
});

test('admin: password required, fare edits validated, notices go live and end, all logged', async () => {
  assert.equal((await call('/api/admin/summary')).status, 401);
  assert.equal((await call('/api/admin/summary', { token: 'wrong' })).status, 401);
  assert.equal((await call('/api/admin/products/day', { token: ADMIN, method: 'PUT', body: { name: 'Day', priceCents: 1, days: 1 } })).status, 400);
  assert.equal((await call('/api/admin/products/day', { token: ADMIN, method: 'PUT', body: { name: 'Day', priceCents: 900, days: 1, rides: 2 } })).status, 400);
  assert.equal((await call('/api/admin/products/day', { token: ADMIN, method: 'PUT', body: { name: 'Day pass', priceCents: 900, days: 1, sort: 2 } })).status, 200);
  const prices = (await call('/api/products')).body.products;
  assert.equal(prices.find((p) => p.id === 'day').priceCents, 900);

  const n = await call('/api/admin/notices', { token: ADMIN, method: 'POST', body: { title: 'Snow', body: 'Route 2 detour', level: 'warning' } });
  assert.equal(n.status, 200);
  assert.ok((await call('/api/notices')).body.some((x) => x.title === 'Snow'));
  await call(`/api/admin/notices/${n.body.id}/end`, { token: ADMIN, method: 'POST' });
  assert.ok(!(await call('/api/notices')).body.some((x) => x.title === 'Snow'));
  const log = (await call('/api/admin/audit', { token: ADMIN })).body.map((a) => a.action);
  assert.deepEqual(log.sort(), ['notice.create', 'notice.end', 'product.save']);
});

test('admin panel is off when no admin password is set', async () => {
  const s = createApp({ db: fakeDb() }).listen(0);
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/admin/summary`, { headers: { Authorization: 'Bearer ' } });
  assert.equal(r.status, 401);
  s.close();
});

test('webhook route is closed in demo mode', async () => {
  assert.equal((await fetch(`${base}/webhooks/stripe`, { method: 'POST' })).status, 404);
});
