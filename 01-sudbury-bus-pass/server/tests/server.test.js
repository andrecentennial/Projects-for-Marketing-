import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, ensureIndexes } from '../app.js';
import { freshDb, skip } from './db.js';

const ADMIN = 'x'.repeat(30);
let server, base, db;
const call = async (path, { token, method = 'GET', body } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};

before(async () => {
  if (skip) return;
  db = await freshDb();
  // an old non-unique index with the same keys, like the one made by hand in Atlas
  await db.collection('riders').createIndex({ tokenHash: 1 }, { name: 'tokenHash_unique' });
  await ensureIndexes(db);
  server = createApp({ db, adminToken: ADMIN }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

test('ensureIndexes replaces an old index and seeds products', { skip }, async () => {
  const ixs = await db.collection('riders').indexes();
  assert.equal(ixs.find((i) => i.name === 'tokenHash_unique'), undefined, 'the old hand-made index is gone');
  const ix = ixs.find((i) => i.name === 'tokenHash_legacy');
  assert.equal(ix.unique, true);
  assert.deepEqual(ix.partialFilterExpression, { tokenHash: { $type: 'string' } }, 'riders without an old session hash never clash');
  assert.equal(await db.collection('products').countDocuments({}), 4);
});

test('register validates input and returns a token once', { skip }, async () => {
  assert.equal((await call('/api/register', { method: 'POST', body: { name: 'A', email: 'bad', password: 'bus-pass-2026' } })).status, 400);
  const r = await call('/api/register', { method: 'POST', body: { name: 'Test Rider', email: 'Test@Example.com', fareType: 'Student', password: 'bus-pass-2026' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.token.length > 30);
  const stored = await db.collection('riders').findOne({ email: 'test@example.com' });
  assert.ok(stored && !('token' in stored) && !stored.tokenHash);
  const session = await db.collection('sessions').findOne({ userId: stored._id });
  assert.equal(session.token, r.body.token, 'the phone keeps the Better Auth session token');
  assert.equal(stored.fareType, 'Student (pending verification)');
  assert.equal((await call('/api/register', { method: 'POST', body: { name: 'X', email: 'test@example.com', password: 'bus-pass-2026' } })).status, 409);
});

test('demo purchase, then ride use is atomic and stops at zero', { skip }, async () => {
  const { body: { token } } = await call('/api/register', { method: 'POST', body: { name: 'B', email: 'b@example.com', password: 'bus-pass-2026' } });
  assert.equal((await call('/api/products')).body.demo, true);
  assert.equal((await call('/api/payment-sheet', { token, method: 'POST', body: { productId: 'single' } })).body.demo, true);
  assert.equal((await call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'nope' } })).status, 400);
  assert.equal((await call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'single' } })).status, 200);
  const [pass] = (await call('/api/passes', { token })).body;
  assert.equal(pass.ridesLeft, 1);
  const first = await call(`/api/passes/${pass.id}/activate`, { token, method: 'POST' });
  assert.match(first.body.qr, /^NORTHROUTE-DEMO\./);
  assert.equal((await call(`/api/passes/${pass.id}/activate`, { token, method: 'POST' })).body.error, 'No rides left');
  assert.equal((await call('/api/passes/not-an-id/activate', { token, method: 'POST' })).status, 404);
});

test("riders can't see or use another rider's pass", { skip }, async () => {
  const a = (await call('/api/register', { method: 'POST', body: { name: 'C', email: 'c@example.com', password: 'bus-pass-2026' } })).body.token;
  const b = (await call('/api/register', { method: 'POST', body: { name: 'D', email: 'd@example.com', password: 'bus-pass-2026' } })).body.token;
  await call('/api/demo-purchase', { token: a, method: 'POST', body: { productId: 'day' } });
  const [pass] = (await call('/api/passes', { token: a })).body;
  assert.equal((await call('/api/passes', { token: b })).body.length, 0);
  assert.equal((await call(`/api/passes/${pass.id}/activate`, { token: b, method: 'POST' })).status, 404);

  // A code that's still running comes back with its pass (so closing the app never costs a ride),
  // but only to the rider who owns it.
  await call('/api/demo-purchase', { token: a, method: 'POST', body: { productId: 'single' } });
  const single = (await call('/api/passes', { token: a })).body.find((p) => p.ridesLeft === 1);
  assert.equal(single.active, undefined);
  const { qr } = (await call(`/api/passes/${single.id}/activate`, { token: a, method: 'POST' })).body;
  const used = (await call('/api/passes', { token: a })).body.find((p) => p.id === single.id);
  assert.equal(used.ridesLeft, 0);
  assert.equal(used.active.qr, qr);
  assert.ok(used.active.expiresInSeconds > 290 && used.active.expiresInSeconds <= 300);
  assert.ok(!JSON.stringify((await call('/api/passes', { token: b })).body).includes(qr));
});

test('admin: password required, fare edits validated, notices go live and end, all logged', { skip }, async () => {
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

test('admin panel is off when no admin password is set', { skip }, async () => {
  const s = createApp({ db: await freshDb() }).listen(0);
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/admin/summary`, { headers: { Authorization: 'Bearer ' } });
  assert.equal(r.status, 401);
  s.close();
});

test('webhook route is closed in demo mode', { skip }, async () => {
  assert.equal((await fetch(`${base}/webhooks/stripe`, { method: 'POST' })).status, 404);
});

test('webhook refuses every event when the webhook secret is missing (no forged payments)', { skip }, async () => {
  const Stripe = (await import('stripe')).default;
  const stripe = new Stripe('sk_test_fake');
  const s = createApp({ db: await freshDb(), stripe, webhookSecret: '' }).listen(0);
  const payload = JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded', data: { object: { id: 'pi_1', metadata: {} } } });
  const forged = stripe.webhooks.generateTestHeaderString({ payload, secret: '' });
  const r = await fetch(`http://127.0.0.1:${s.address().port}/webhooks/stripe`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': forged }, body: payload });
  assert.equal(r.status, 503);
  s.close();
});

test('webhook grants a pass only for a correctly signed event, and only once', { skip }, async () => {
  const Stripe = (await import('stripe')).default;
  const stripe = new Stripe('sk_test_fake');
  const d = await freshDb();
  await ensureIndexes(d);
  const rider = await d.collection('riders').insertOne({ name: 'W', email: 'w@example.com', tokenHash: 'h' });
  const s = createApp({ db: d, stripe, webhookSecret: 'whsec_test' }).listen(0);
  const url = `http://127.0.0.1:${s.address().port}/webhooks/stripe`;
  const payload = JSON.stringify({ id: 'evt_2', type: 'payment_intent.succeeded', data: { object: { id: 'pi_2', metadata: { riderId: String(rider.insertedId), productId: 'single' } } } });
  const send = (secret) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret }) }, body: payload });
  assert.equal((await send('whsec_wrong')).status, 400);
  assert.equal(await d.collection('passes').countDocuments({}), 0);
  assert.equal((await send('whsec_test')).status, 200);
  assert.equal((await send('whsec_test')).status, 200); // Stripe retries: still one pass
  assert.equal(await d.collection('passes').countDocuments({}), 1);
  s.close();
});

test('security headers are sent', { skip }, async () => {
  const r = await fetch(`${base}/api/health`);
  assert.equal((await r.clone().json()).version, 'local');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('rate limiter: one counter per address whatever the URL, and it blocks past the limit', { skip }, async () => {
  const { limiter } = await import('../app.js');
  const lim = limiter({ windowMs: 60_000, max: 3 });
  const codes = [];
  const res = { status: (c) => ({ json: () => codes.push(c) }) };
  for (let i = 0; i < 5; i++) lim({ ip: '1.2.3.4', path: `/x/${i}` }, res, () => codes.push(200));
  assert.deepEqual(codes, [200, 200, 200, 429, 429]);
});

test('recovery code: shown once at sign-up, restores passes on a new phone, then changes', { skip }, async () => {
  const reg = await call('/api/register', { method: 'POST', body: { name: 'R', email: 'r@example.com', password: 'bus-pass-2026' } });
  assert.match(reg.body.recoveryCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const stored = await db.collection('riders').findOne({ email: 'r@example.com' });
  assert.ok(stored.recoveryHash && !JSON.stringify(stored).includes(reg.body.recoveryCode.replace(/-/g, '')));
  await call('/api/demo-purchase', { token: reg.body.token, method: 'POST', body: { productId: 'day' } });

  // wrong code, wrong email, malformed: all the same refusal
  assert.equal((await call('/api/restore', { method: 'POST', body: { email: 'r@example.com', recoveryCode: 'AAAA-BBBB-CCCC' } })).status, 401);
  assert.equal((await call('/api/restore', { method: 'POST', body: { email: 'x@example.com', recoveryCode: reg.body.recoveryCode } })).status, 401);
  assert.equal((await call('/api/restore', { method: 'POST', body: { email: 'r@example.com', recoveryCode: { $ne: 1 } } })).status, 401);

  // typed in lower case with spaces still works
  const typed = reg.body.recoveryCode.toLowerCase().replace(/-/g, ' ');
  const restored = await call('/api/restore', { method: 'POST', body: { email: 'R@Example.com', recoveryCode: typed } });
  assert.equal(restored.status, 200);
  assert.equal((await call('/api/passes', { token: restored.body.token })).body.length, 1, 'passes follow the rider');
  assert.equal((await call('/api/passes', { token: reg.body.token })).status, 401, 'old phone is signed out');
  assert.notEqual(restored.body.recoveryCode, reg.body.recoveryCode);
  assert.equal((await call('/api/restore', { method: 'POST', body: { email: 'r@example.com', recoveryCode: reg.body.recoveryCode } })).status, 401, 'a used code stops working');
});

test('delete account: removes the rider and their passes, old token stops working, email can sign up again', { skip }, async () => {
  const r = await call('/api/register', { method: 'POST', body: { name: 'Leaving Rider', email: 'leave@example.com', password: 'bus-pass-2026' } });
  const token = r.body.token;
  await call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'day' } });
  const rider = await db.collection('riders').findOne({ email: 'leave@example.com' });
  assert.equal(await db.collection('passes').countDocuments({ riderId: rider._id }), 1);
  assert.equal((await call('/api/account', { method: 'DELETE' })).status, 401);
  const del = await call('/api/account', { token, method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.equal(await db.collection('riders').findOne({ email: 'leave@example.com' }), null);
  assert.equal(await db.collection('passes').countDocuments({ riderId: rider._id }), 0);
  assert.equal((await call('/api/passes', { token })).status, 401);
  const log = await db.collection('auditLog').findOne({ action: 'account.deleted' });
  assert.ok(log && !JSON.stringify(log).includes('leave@example.com') && !JSON.stringify(log).includes('Leaving'));
  assert.equal((await call('/api/register', { method: 'POST', body: { name: 'Back Again', email: 'leave@example.com', password: 'bus-pass-2026' } })).status, 200);
});

test('every fare type the app offers is accepted', { skip }, async () => {
  const r = await call('/api/register', { method: 'POST', body: { name: 'C Rider', email: 'concession@example.com', fareType: 'Concession', password: 'bus-pass-2026' } });
  assert.equal(r.body.fareType, 'Concession (pending verification)');
});


// The break-case tests below each get a fresh server, so the sign-up rate limit
// (10 a minute per address) from earlier tests doesn't get in the way.
async function fresh(opts = {}) {
  const fdb = await freshDb(); await ensureIndexes(fdb);
  const srv = createApp({ db: fdb, adminToken: ADMIN, ...opts }).listen(0);
  const b = `http://127.0.0.1:${srv.address().port}`;
  const c = async (path, { token, method = 'GET', body } = {}) => {
    const r = await fetch(b + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { db: fdb, call: c, close: () => srv.close() };
}

test('charged twice: the same purchase key twice (double tap, retry after a dropped connection) gives one pass', { skip }, async () => {
  const { call, close } = await fresh();
  after(close);
  const r = await call('/api/register', { method: 'POST', body: { name: 'Double Tap', email: 'double@example.com', password: 'bus-pass-2026' } });
  const token = r.body.token;
  const buy = () => call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'day', purchaseKey: 'tap-1234567890ab' } });
  const [a, b] = await Promise.all([buy(), buy()]);
  await buy(); // and a late retry
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal((await call('/api/passes', { token })).body.length, 1);
  // a new purchase (new key) is a second pass, as it should be
  await call('/api/demo-purchase', { token, method: 'POST', body: { productId: 'day', purchaseKey: 'tap-second-purchase' } });
  assert.equal((await call('/api/passes', { token })).body.length, 2);
});

test('charged twice: the same key always asks Stripe for the same payment', { skip }, async () => {
  const seen = [];
  const fakeStripe = {
    customers: { create: async () => ({ id: 'cus_1' }) },
    ephemeralKeys: { create: async () => ({ secret: 'ek' }) },
    paymentIntents: { create: async (params, opts) => { seen.push(opts?.idempotencyKey); return { client_secret: `pi_${seen.length}` }; } },
    webhooks: { constructEvent: () => { throw new Error('x'); } },
  };
  const db2 = await freshDb(); await ensureIndexes(db2);
  const srv = createApp({ db: db2, stripe: fakeStripe, webhookSecret: 'whsec_test', adminToken: ADMIN }).listen(0);
  const b2 = `http://127.0.0.1:${srv.address().port}`;
  const c2 = async (path, opts = {}) => { const r = await fetch(b2 + path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined }); return r.json(); };
  const { token } = await c2('/api/register', { method: 'POST', body: { name: 'Pay Er', email: 'pay@example.com', password: 'bus-pass-2026' } });
  for (let i = 0; i < 2; i++) await c2('/api/payment-sheet', { token, method: 'POST', body: { productId: 'day', purchaseKey: 'same-key-12345678' } });
  srv.close();
  assert.equal(seen.length, 2);
  assert.ok(seen[0] && seen[0] === seen[1], 'both calls carry the same idempotency key');
});

test('script in name and long names: stored as plain, cleaned text, at most 80 characters', { skip }, async () => {
  const { call, db, close } = await fresh();
  after(close);
  const evil = '<script>alert(1)</script>Ann\u202Eevil\u0000 ' + 'x'.repeat(300);
  const r = await call('/api/register', { method: 'POST', body: { name: evil, email: 'evil@example.com', password: 'bus-pass-2026' } });
  assert.equal(r.status, 200);
  const stored = await db.collection('riders').findOne({ email: 'evil@example.com' });
  assert.ok(!/[<>\u202E\u0000]/.test(stored.name), stored.name);
  assert.ok(stored.name.length <= 80);
  // a "name" with no letters at all is refused
  assert.equal((await call('/api/register', { method: 'POST', body: { name: '<<<>>>', email: 'none@example.com', password: 'bus-pass-2026' } })).status, 400);
  // accents and non-Latin names are kept
  const intl = await call('/api/register', { method: 'POST', body: { name: 'Zoë Ñúñez 李', email: 'intl@example.com', password: 'bus-pass-2026' } });
  assert.equal(intl.body.name, 'Zoë Ñúñez 李');
});

test('save is lost: a signed-in rider can get a new recovery code; the old one stops working', { skip }, async () => {
  const { call, close } = await fresh();
  after(close);
  const r = await call('/api/register', { method: 'POST', body: { name: 'Lost Code', email: 'lost@example.com', password: 'bus-pass-2026' } });
  const newCode = await call('/api/recovery-code', { token: r.body.token, method: 'POST' });
  assert.equal(newCode.status, 200);
  assert.notEqual(newCode.body.recoveryCode, r.body.recoveryCode);
  assert.equal((await call('/api/restore', { method: 'POST', body: { email: 'lost@example.com', recoveryCode: r.body.recoveryCode } })).status, 401);
  assert.equal((await call('/api/restore', { method: 'POST', body: { email: 'lost@example.com', recoveryCode: newCode.body.recoveryCode } })).status, 200);
  assert.equal((await call('/api/recovery-code', { method: 'POST' })).status, 401);
});
