// Purchase history and receipts: what riders expect from any app that takes money.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, ensureIndexes } from '../app.js';
import { freshDb, skip } from './db.js';

async function serve(opts = {}) {
  const db = await freshDb(); await ensureIndexes(db);
  const s = createApp({ db, ...opts }).listen(0);
  const base = `http://127.0.0.1:${s.address().port}`;
  const call = async (path, { method = 'POST', body, token } = {}) => {
    const r = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
  };
  return { db, s, call };
}

test('purchase history lists every pass with its price, newest first, and only your own', { skip }, async () => {
  const { db, s, call } = await serve();
  try {
    const a = await call('/api/register', { body: { name: 'Ann', email: 'ann@example.com', password: 'History 2026 a' } });
    const b = await call('/api/register', { body: { name: 'Bo', email: 'bo@example.com', password: 'History 2026 b' } });
    const { products } = (await call('/api/products', { method: 'GET' })).body;
    const [first, second] = products;
    await call('/api/demo-purchase', { token: a.body.token, body: { productId: first.id, purchaseKey: 'hist-key-0001' } });
    await call('/api/demo-purchase', { token: a.body.token, body: { productId: second.id, purchaseKey: 'hist-key-0002' } });
    await call('/api/demo-purchase', { token: b.body.token, body: { productId: first.id, purchaseKey: 'hist-key-0003' } });
    // the price is kept on the pass, so a later price change doesn't rewrite history
    await db.collection('products').updateOne({ _id: first.id }, { $set: { priceCents: 9999 } });
    const h = await call('/api/purchases', { method: 'GET', token: a.body.token });
    assert.equal(h.status, 200);
    assert.equal(h.headers.get('cache-control'), 'no-store');
    assert.equal(h.body.length, 2, 'only Ann\'s');
    assert.equal(h.body[0].name, second.name, 'newest first');
    assert.equal(h.body[1].priceCents, first.priceCents);
    assert.equal(h.body[0].paid, false, 'demo: no money taken');
    assert.equal(h.body[0].receiptRef, null);
    assert.ok(!JSON.stringify(h.body).includes('riderId'));
    assert.equal((await call('/api/purchases', { method: 'GET' })).status, 401);
  } finally { s.close(); }
});

test('Stripe is asked to email a receipt, on the phone and on the web', { skip }, async () => {
  const made = {};
  const stripe = {
    customers: { create: async () => ({ id: 'cus_r_1' }) },
    ephemeralKeys: { create: async () => ({ secret: 'ek_test' }) },
    paymentIntents: { create: async (params) => { made.phone = params; return { client_secret: 'pi_secret' }; } },
    checkout: { sessions: { create: async (params) => { made.web = params; return { url: 'https://checkout.stripe.com/c/pay/x' }; } } },
  };
  const { s, call } = await serve({ stripe });
  try {
    const r = await call('/api/register', { body: { name: 'Rae', email: 'rae@example.com', password: 'Receipts 2026' } });
    const productId = (await call('/api/products', { method: 'GET' })).body.products[0].id;
    assert.equal((await call('/api/payment-sheet', { token: r.body.token, body: { productId } })).status, 200);
    assert.equal(made.phone.receipt_email, 'rae@example.com');
    assert.equal((await call('/api/checkout', { token: r.body.token, body: { productId } })).status, 200);
    assert.equal(made.web.payment_intent_data.receipt_email, 'rae@example.com');
  } finally { s.close(); }
});
