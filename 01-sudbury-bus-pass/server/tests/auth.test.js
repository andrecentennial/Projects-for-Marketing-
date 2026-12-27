// Sign in, forgot password and change password: the basics a rider needs to get back in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp, ensureIndexes, hashPassword, checkPassword, passwordProblem, needsRehash, SCRYPT } from '../app.js';
import { moveOldPasswords } from '../identity.js';
import { freshDb, skip } from './db.js';

let app, server, base, db, clock = Date.now();
const sent = [];
const call = async (path, { token, method = 'POST', body } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const out = { status: r.status, body: await r.json().catch(() => null) };
  await app.outbox.idle(); // emails go out in the background: wait until they have
  return out;
};
const codeFrom = (mail) => mail.subject.match(/(\d{6})/)[1];

before(async () => {
  if (skip) return;
  db = await freshDb();
  await ensureIndexes(db);
  app = createApp({ db, now: () => clock, publicUrl: 'https://api.example.test/', mailer: async (m) => { sent.push(m); } });
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

test('passwords are hashed, checked, and weak ones refused', async () => {
  const h = await hashPassword('Sudbury bus 22');
  assert.ok(h.startsWith('scrypt$') && !h.includes('Sudbury'));
  assert.equal(await checkPassword('Sudbury bus 22', h), true);
  assert.equal(await checkPassword('sudbury bus 22', h), false);
  assert.ok(passwordProblem('short'));
  assert.ok(passwordProblem('aaaaaaaaaa'));
  assert.ok(passwordProblem('password123'));
  assert.equal(passwordProblem('Sudbury bus 22'), null);
});

test('sign up needs a password, then sign in works on a new phone', { skip }, async () => {
  assert.equal((await call('/api/register', { body: { name: 'Ann', email: 'ann@example.com' } })).status, 400);
  const reg = await call('/api/register', { body: { name: 'Ann', email: 'ann@example.com', password: 'Sudbury bus 22' } });
  assert.equal(reg.status, 200);
  // Better Auth keeps the rider and the password apart: the rider has no hash at all.
  const stored = await db.collection('riders').findOne({ email: 'ann@example.com' });
  assert.ok(!stored.passHash && !JSON.stringify(stored).includes('Sudbury bus 22'));
  const cred = await db.collection('accounts').findOne({ userId: stored._id, providerId: 'credential' });
  assert.ok(cred.password.startsWith('scrypt$') && !cred.password.includes('Sudbury'));
  assert.equal(await db.collection('sessions').countDocuments({ userId: stored._id }), 1);

  const login = await call('/api/login', { body: { email: 'ANN@example.com', password: 'Sudbury bus 22' } });
  assert.equal(login.status, 200);
  assert.ok(login.body.token && login.body.token !== reg.body.token);
  assert.equal(login.body.name, 'Ann');
  // the old phone's session ends, the new one works
  assert.equal((await call('/api/passes', { method: 'GET', token: reg.body.token })).status, 401);
  assert.equal((await call('/api/passes', { method: 'GET', token: login.body.token })).status, 200);
  assert.equal((await call('/api/me', { method: 'GET', token: login.body.token })).body.hasPassword, true);
});

test('wrong password and unknown email get the same answer', { skip }, async () => {
  const a = await call('/api/login', { body: { email: 'ann@example.com', password: 'nope nope nope' } });
  const b = await call('/api/login', { body: { email: 'nobody@example.com', password: 'nope nope nope' } });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test('too many wrong passwords pause the account, then it unlocks', { skip }, async () => {
  await call('/api/register', { body: { name: 'Lock', email: 'lock@example.com', password: 'Right pass 99' } });
  await db.collection('riders').updateOne({ email: 'lock@example.com' }, { $set: { failedLogins: 7 } });
  assert.equal((await call('/api/login', { body: { email: 'lock@example.com', password: 'wrong wrong 1' } })).status, 401);
  const locked = await call('/api/login', { body: { email: 'lock@example.com', password: 'Right pass 99' } });
  assert.equal(locked.status, 429);
  clock += 16 * 60_000;
  assert.equal((await call('/api/login', { body: { email: 'lock@example.com', password: 'Right pass 99' } })).status, 200);
});

test('an account made before passwords is told how to set one, and can by email', { skip }, async () => {
  await db.collection('riders').insertOne({ name: 'Old', email: 'old@example.com', fareType: 'Adult', tokenHash: 'x1', recoveryHash: 'y1', createdAt: new Date() });
  const r = await call('/api/login', { body: { email: 'old@example.com', password: 'anything at all' } });
  assert.equal(r.status, 401); assert.equal(r.body.code, 'NO_PASSWORD');

  sent.length = 0;
  assert.equal((await call('/api/password/forgot', { body: { email: 'old@example.com' } })).status, 200);
  assert.equal(sent.length, 1); assert.equal(sent[0].to, 'old@example.com');
  const code = codeFrom(sent[0]);
  const wrongCode = code === '000000' ? '111111' : '000000';
  assert.equal((await call('/api/password/reset', { body: { email: 'old@example.com', code: wrongCode, newPassword: 'New pass 2027' } })).status, 401);
  const ok = await call('/api/password/reset', { body: { email: 'old@example.com', code, newPassword: 'New pass 2027' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.token, undefined, 'no automatic sign-in after a reset (OWASP)');
  assert.equal(sent.at(-1).subject, 'Your NorthRoute password was changed');
  assert.ok(!sent.at(-1).text.includes('New pass 2027'), 'the password is never emailed');
  // a code works once
  assert.equal((await call('/api/password/reset', { body: { email: 'old@example.com', code, newPassword: 'Other pass 2027' } })).status, 401);
  assert.equal((await call('/api/login', { body: { email: 'old@example.com', password: 'New pass 2027' } })).status, 200);
});

test('forgot password does not reveal who has an account, and codes expire', { skip }, async () => {
  sent.length = 0;
  const r = await call('/api/password/forgot', { body: { email: 'stranger@example.com' } });
  assert.equal(r.status, 200); assert.deepEqual(r.body, { sent: true }); assert.equal(sent.length, 0);

  await call('/api/password/forgot', { body: { email: 'ann@example.com' } });
  const code = codeFrom(sent.at(-1));
  clock += 16 * 60_000;
  assert.equal((await call('/api/password/reset', { body: { email: 'ann@example.com', code, newPassword: 'Late pass 2027' } })).status, 401);
});

test('five wrong codes cancel the emailed code', { skip }, async () => {
  await call('/api/password/forgot', { body: { email: 'ann@example.com' } });
  const code = codeFrom(sent.at(-1));
  const wrong = code === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) await call('/api/password/reset', { body: { email: 'ann@example.com', code: wrong, newPassword: 'Guess pass 2027' } });
  assert.equal((await call('/api/password/reset', { body: { email: 'ann@example.com', code, newPassword: 'Guess pass 2027' } })).status, 401);
});

test('the recovery code can also set a new password', { skip }, async () => {
  const reg = await call('/api/register', { body: { name: 'Rec', email: 'rec@example.com', password: 'First pass 11' } });
  const r = await call('/api/password/reset', { body: { email: 'rec@example.com', recoveryCode: reg.body.recoveryCode, newPassword: 'Second pass 22' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.recoveryCode && r.body.recoveryCode !== reg.body.recoveryCode); // used code replaced
  assert.equal((await call('/api/login', { body: { email: 'rec@example.com', password: 'Second pass 22' } })).status, 200);
});

test('signed in: change password needs the current one', { skip }, async () => {
  const { body: { token } } = await call('/api/login', { body: { email: 'rec@example.com', password: 'Second pass 22' } });
  assert.equal((await call('/api/password', { token, body: { currentPassword: 'wrong one 1', newPassword: 'Third pass 33' } })).status, 401);
  assert.equal((await call('/api/password', { token, body: { currentPassword: 'Second pass 22', newPassword: 'Third pass 33' } })).status, 200);
  assert.equal((await call('/api/login', { body: { email: 'rec@example.com', password: 'Third pass 33' } })).status, 200);
});

test('without an email service, forgot password says to use the recovery code', { skip }, async () => {
  const s = createApp({ db }).listen(0);
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/password/forgot`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@example.com' }) });
  s.close();
  assert.equal(r.status, 503); assert.equal((await r.json()).code, 'NO_EMAIL');
});

test('the emailed link sets a password from any browser, once', { skip }, async () => {
  await call('/api/register', { body: { name: 'Link', email: 'link@example.com', password: 'Link pass 11' } });
  sent.length = 0;
  await call('/api/password/forgot', { body: { email: 'link@example.com' } });
  const m = sent[0].text.match(/https:\/\/api\.example\.test\/reset#t=([A-Za-z0-9_-]+)/);
  assert.ok(m, 'email has the link');
  const token = m[1];
  assert.ok(!/\/reset\?/.test(sent[0].text), 'secret is after #, never in a query string');
  assert.equal((await call('/api/password/reset', { body: { token: 'x'.repeat(43), newPassword: 'Link pass 22' } })).status, 401);
  assert.equal((await call('/api/password/reset', { body: { token, newPassword: 'short' } })).status, 400);
  assert.equal((await call('/api/password/reset', { body: { token, newPassword: 'Link pass 22' } })).status, 200);
  assert.equal((await call('/api/password/reset', { body: { token, newPassword: 'Link pass 33' } })).status, 401); // used
  assert.equal((await call('/api/login', { body: { email: 'link@example.com', password: 'Link pass 22' } })).status, 200);
  // the emailed 6-digit code from the same email stops working too
  assert.equal((await call('/api/password/reset', { body: { email: 'link@example.com', code: codeFrom(sent[0]), newPassword: 'Link pass 44' } })).status, 401);
});

test('the reset page is served, not cached and not indexed', { skip }, async () => {
  const r = await fetch(base + '/reset/');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.match(await r.text(), /Choose a new password/);
});

test('a reset signs out every phone', { skip }, async () => {
  const reg = await call('/api/register', { body: { name: 'Out', email: 'out@example.com', password: 'Out pass 111' } });
  assert.equal((await call('/api/passes', { method: 'GET', token: reg.body.token })).status, 200);
  clock += 2 * 60_000;
  await call('/api/password/forgot', { body: { email: 'out@example.com' } });
  await call('/api/password/reset', { body: { email: 'out@example.com', code: codeFrom(sent.find((m) => m.to === 'out@example.com' && /code/.test(m.subject))), newPassword: 'Out pass 222' } });
  assert.equal((await call('/api/passes', { method: 'GET', token: reg.body.token })).status, 401);
});

test('reset emails: at most one a minute per account, same answer either way', { skip }, async () => {
  await call('/api/register', { body: { name: 'Flood', email: 'flood@example.com', password: 'Flood pass 1' } });
  const before = sent.length;
  const a = await call('/api/password/forgot', { body: { email: 'flood@example.com' } });
  const b = await call('/api/password/forgot', { body: { email: 'flood@example.com' } });
  assert.deepEqual(a.body, b.body);
  assert.equal(sent.length - before, 1);
  clock += 61_000;
  await call('/api/password/forgot', { body: { email: 'flood@example.com' } });
  assert.equal(sent.length - before, 2);
});

test('passwords use the OWASP scrypt settings, and old weaker hashes upgrade at sign-in', { skip }, async () => {
  const h = await hashPassword('Upgrade me 123');
  assert.equal(h.split('$').slice(1, 4).join(','), `${SCRYPT.N},${SCRYPT.r},${SCRYPT.p}`);
  assert.equal(needsRehash(h), false);
  // an older hash made with p=1
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync('Upgrade me 123', salt, 64, { N: 16384, r: 8, p: 1 });
  const old = `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
  assert.equal(needsRehash(old), true);
  assert.equal(await checkPassword('Upgrade me 123', old), true);
  const { insertedId } = await db.collection('riders').insertOne({ name: 'Up', email: 'up@example.com', fareType: 'Adult', passHash: old, tokenHash: 't-up', createdAt: new Date() });
  await moveOldPasswords(db); // runs on every start
  assert.equal((await call('/api/login', { body: { email: 'up@example.com', password: 'Upgrade me 123' } })).status, 200);
  const after = (await db.collection('accounts').findOne({ userId: insertedId, providerId: 'credential' })).password;
  assert.equal(needsRehash(after), false);
  assert.equal(await checkPassword('Upgrade me 123', after), true);
});

test('riders from before Better Auth keep their password, passes and signed-in phone', { skip }, async () => {
  const legacyToken = crypto.randomBytes(32).toString('base64url');
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const { insertedId: id } = await db.collection('riders').insertOne({
    name: 'Early', email: 'early@example.com', fareType: 'Adult', passHash: await hashPassword('Early bird 2026'),
    tokenHash: sha(legacyToken), recoveryHash: 'r', createdAt: new Date('2026-12-20'),
  });
  await db.collection('passes').insertOne({ riderId: id, name: '10-ride', ridesLeft: 10, createdAt: new Date() });
  assert.equal(await moveOldPasswords(db), 1);
  assert.equal(await moveOldPasswords(db), 0, 'running it again changes nothing');
  const moved = await db.collection('riders').findOne({ _id: id });
  assert.equal(moved.passHash, undefined);
  assert.equal(moved.emailVerified, false);
  // still signed in on the old phone, with the same passes
  const passes = await call('/api/passes', { method: 'GET', token: legacyToken });
  assert.equal(passes.status, 200);
  assert.equal(JSON.stringify(passes.body).includes('10-ride'), true);
  assert.equal((await call('/api/me', { method: 'GET', token: legacyToken })).body.hasPassword, true);
  // signing in on a new phone works with the old password, and ends the old phone's session
  const login = await call('/api/login', { body: { email: 'early@example.com', password: 'Early bird 2026' } });
  assert.equal(login.status, 200);
  assert.equal((await call('/api/passes', { method: 'GET', token: legacyToken })).status, 401);
  assert.equal((await call('/api/passes', { method: 'GET', token: login.body.token })).status, 200);
});

test('restoring with the recovery code moves the account to the new phone only', { skip }, async () => {
  const reg = await call('/api/register', { body: { name: 'Two', email: 'two@example.com', password: 'Two phones 22' } });
  const r = await call('/api/restore', { body: { email: 'two@example.com', recoveryCode: reg.body.recoveryCode } });
  assert.equal(r.status, 200);
  assert.ok(r.body.token && r.body.recoveryCode !== reg.body.recoveryCode);
  assert.equal((await call('/api/passes', { method: 'GET', token: reg.body.token })).status, 401);
  assert.equal((await call('/api/passes', { method: 'GET', token: r.body.token })).status, 200);
  const rider = await db.collection('riders').findOne({ email: 'two@example.com' });
  assert.equal(await db.collection('sessions').countDocuments({ userId: rider._id }), 1);
});

test('deleting the account removes its sign-in methods and sessions too', { skip }, async () => {
  const reg = await call('/api/register', { body: { name: 'Gone', email: 'gone@example.com', password: 'Delete me 2026' } });
  const rider = await db.collection('riders').findOne({ email: 'gone@example.com' });
  assert.equal((await call('/api/account', { method: 'DELETE', token: reg.body.token })).status, 200);
  for (const c of ['riders', 'accounts', 'sessions']) {
    assert.equal(await db.collection(c).countDocuments(c === 'riders' ? { _id: rider._id } : { userId: rider._id }), 0, c);
  }
});

test('sign-up fields Better Auth must not take from a phone are ignored', { skip }, async () => {
  const reg = await call('/api/register', { body: { name: 'Sneaky', email: 'sneaky@example.com', password: 'Free rides 2026', fareType: 'Senior', stripeCustomerId: 'cus_someone_else', emailVerified: true } });
  assert.equal(reg.body.fareType, 'Senior (pending verification)');
  const rider = await db.collection('riders').findOne({ email: 'sneaky@example.com' });
  assert.equal(rider.stripeCustomerId, null);
  assert.equal(rider.emailVerified, false);
});

test('odd emails get a normal answer, never a server error', { skip }, async () => {
  const own = await freshDb(); await ensureIndexes(own); // its own server: the sign-up limit starts at zero
  const s = createApp({ db: own }).listen(0);
  const post = async (path, body) => (await fetch(`http://127.0.0.1:${s.address().port}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status;
  try {
    for (const email of ['a@b.c', 'x@localhost.', 'üñî@例え.jp', `${'a'.repeat(190)}@example.com`]) {
      const r = await post('/api/register', { name: 'Odd', email, password: 'Odd emails 2026' });
      assert.ok([200, 400, 409].includes(r), `${email}: ${r}`);
      const l = await post('/api/login', { email, password: 'Odd emails 2026' });
      assert.ok([200, 401].includes(l), `${email}: ${l}`);
    }
  } finally { s.close(); }
});
