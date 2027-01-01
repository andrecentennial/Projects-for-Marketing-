// The web app: browsers from NorthRoute's own site may call the API (CORS), and card payments
// go through Stripe's checkout page, whose Back link returns to the app with nothing charged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, ensureIndexes, WEB_APP_URL } from '../app.js';
import { freshDb, skip } from './db.js';

const SITE = 'https://dreco-projects.vercel.app';

async function serve(opts = {}) {
  const db = await freshDb(); await ensureIndexes(db);
  const s = createApp({ db, ...opts }).listen(0);
  const base = `http://127.0.0.1:${s.address().port}`;
  const call = async (path, { method = 'POST', body, token, headers = {} } = {}) => {
    const r = await fetch(base + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
  };
  return { db, s, call };
}

test('the web app\'s own site may call the API; other sites may not', { skip }, async () => {
  const { s, call } = await serve();
  try {
    const ours = await call('/api/products', { method: 'GET', headers: { Origin: SITE } });
    assert.equal(ours.headers.get('access-control-allow-origin'), SITE);
    assert.equal(ours.headers.get('access-control-allow-credentials'), null, 'no cookies cross sites');
    const theirs = await call('/api/products', { method: 'GET', headers: { Origin: 'https://evil.example' } });
    assert.equal(theirs.headers.get('access-control-allow-origin'), null);
    // Before a signed-in request the browser asks first (preflight).
    const pre = await call('/api/passes', { method: 'OPTIONS', headers: { Origin: SITE, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get('access-control-allow-headers'), /Authorization/);
    assert.equal((await call('/api/passes', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).status, 403);
    // Phones send no Origin: unchanged.
    const phone = await call('/api/products', { method: 'GET' });
    assert.equal(phone.status, 200);
    assert.equal(phone.headers.get('access-control-allow-origin'), null);
  } finally { s.close(); }
});

test('web checkout before payments are switched on: demo, like the phone app', { skip }, async () => {
  const { s, call } = await serve();
  try {
    const reg = await call('/api/register', { body: { name: 'Web', email: 'web@example.com', password: 'Web rider 2026' } });
    assert.deepEqual((await call('/api/checkout', { token: reg.body.token, body: { productId: 'single' } })).body, { demo: true });
    assert.equal((await call('/api/checkout', { body: { productId: 'single' } })).status, 401);
  } finally { s.close(); }
});

test('web checkout: Stripe page at the server\'s price, with a Back link to the app', { skip }, async () => {
  const made = [];
  const stripe = {
    customers: { create: async () => ({ id: 'cus_web_1' }) },
    checkout: { sessions: { create: async (params, opts) => { made.push({ params, opts }); return { url: 'https://checkout.stripe.com/c/pay/cs_test_1' }; } } },
  };
  const { db, s, call } = await serve({ stripe });
  try {
    const reg = await call('/api/register', { body: { name: 'Payer', email: 'payer@example.com', password: 'Pay by web 2026' } });
    const product = await db.collection('products').findOne({ active: true });
    const r = await call('/api/checkout', { token: reg.body.token, body: { productId: product._id, purchaseKey: 'web-key-12345', priceCents: 1, successUrl: 'https://evil.example', cancelUrl: 'https://evil.example' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.url, 'https://checkout.stripe.com/c/pay/cs_test_1');
    const { params, opts } = made[0];
    assert.equal(params.line_items[0].price_data.unit_amount, product.priceCents, 'price from the server, never the browser');
    assert.equal(params.cancel_url, `${WEB_APP_URL}?checkout=cancelled`, 'Back on Stripe returns to the app');
    assert.equal(params.success_url, `${WEB_APP_URL}?checkout=paid`);
    assert.equal(params.customer, 'cus_web_1');
    const rider = await db.collection('riders').findOne({ email: 'payer@example.com' });
    assert.deepEqual(params.payment_intent_data.metadata, { riderId: String(rider._id), productId: product._id }, 'the same webhook adds the pass');
    assert.equal(opts.idempotencyKey, `cs-${rider._id}-web-key-12345`, 'a double click is one checkout');
    assert.equal((await call('/api/checkout', { token: reg.body.token, body: { productId: 'no-such-pass' } })).status, 400);
  } finally { s.close(); }
});
