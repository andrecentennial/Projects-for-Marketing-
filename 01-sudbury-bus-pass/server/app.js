// NorthRoute API. createApp() takes its database and Stripe client as arguments,
// so tests can run it against an in-memory database with no network.
import express from 'express';
import { createLimiter, mongoStore, LIMIT_INDEXES } from './limits.js';
import { createOutbox, OUTBOX_INDEXES } from './outbox.js';
import { requestLog, databaseReady } from './ops.js';
import { createIdentity, IDENTITY_INDEXES, moveOldPasswords } from './identity.js';
import compression from 'compression';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ObjectId } from 'mongodb';
import * as Sentry from '@sentry/node';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Used only to fill an empty products collection.
export const DEFAULT_PRODUCTS = [
  // Starting prices match the City of Greater Sudbury's adult fares (greatersudbury.ca, checked
  // Dec 24, 2026). The agency sets the real ones in the admin panel.
  { _id: 'single', name: 'Single ride', priceCents: 400, rides: 1, days: null, active: true, sort: 1, demo: true },
  { _id: 'day', name: 'Day pass', priceCents: 1150, rides: null, days: 1, active: true, sort: 2, demo: true },
  { _id: 'six', name: '6-ride card', priceCents: 2000, rides: 6, days: null, active: true, sort: 3, demo: true },
  { _id: 'month', name: '31-day pass', priceCents: 10050, rides: null, days: 31, active: true, sort: 4, demo: true },
];

// Shown on a brand-new database so the app and admin panel have something to display.
export const DEMO_NOTICES = [
  { title: 'Welcome to NorthRoute (demo)', body: 'This is a test server. Passes bought here are not valid on buses.', level: 'info' },
  { title: 'Holiday schedule (demo)', body: 'Example notice: buses run a Sunday schedule on statutory holidays. Edit or end notices in the admin panel.', level: 'warning' },
];

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const toId = (s) => (ObjectId.isValid(s) && String(new ObjectId(s)) === s ? new ObjectId(s) : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Names are shown on passes and to agency staff. Strip anything that isn't text: control
// characters, invisible direction overrides (used to disguise text), and < > so a name can
// never be read as markup anywhere it ends up. Collapse runs of spaces.
export const cleanName = (v) => str(typeof v === 'string' ? v.normalize('NFC') : v, 200)
  .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069<>]/g, '')
  .replace(/\s+/g, ' ').trim().slice(0, 80);

// A purchase key comes from the phone, once per purchase attempt. The same key always means
// the same purchase, so a double tap or a retry after a dropped connection can't charge twice.
const purchaseKey = (v) => (typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v) ? v : null);

// Recovery code: shown once at sign-up, so a rider with a lost or dead phone can get
// their passes back on a new one. 12 characters from an alphabet without look-alikes
// (no 0/O, 1/I/L), grouped for reading aloud: "K7PM-2XQF-9WRT". Only its hash is stored.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newRecoveryCode() {
  const bytes = crypto.randomBytes(12);
  const chars = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
export const normalizeCode = (c) => (typeof c === 'string' ? c.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');

// Passwords: stored only as a salted scrypt hash (Node's built-in, no extra package).
// Format "scrypt$N$r$p$salt$hash" so the cost can be raised later without breaking old ones.
const scrypt = (pw, salt, N, r, p) => new Promise((ok, fail) =>
  crypto.scrypt(pw, salt, 64, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))));
export const PASSWORD_MIN = 8;
export function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters for your password`;
  if (pw.length > 200) return 'That password is too long';
  if (/^(.)\1+$/.test(pw) || /^(password|12345678|123456789|qwertyui)/i.test(pw)) return 'That password is too easy to guess';
  return null;
}
// OWASP Password Storage Cheat Sheet: N=2^14, r=8, p=5 is one of its equivalent minimums
// (16 MiB, which suits a small server). Raise these later; old hashes upgrade at sign-in.
export const SCRYPT = { N: 16384, r: 8, p: 5 };
export const needsRehash = (stored) => {
  const [, N, r, p] = String(stored || '').split('$');
  return +N < SCRYPT.N || +r < SCRYPT.r || +p < SCRYPT.p;
};
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const { N, r, p } = SCRYPT;
  const key = await scrypt(pw.normalize('NFC'), salt, N, r, p);
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function checkPassword(pw, stored) {
  if (typeof pw !== 'string' || typeof stored !== 'string') return false;
  const [kind, N, r, p, salt, hash] = stored.split('$');
  if (kind !== 'scrypt') return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(pw.normalize('NFC'), Buffer.from(salt, 'base64'), +N, +r, +p);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// Reset emails go through Resend (https://resend.com) when RESEND_API_KEY is set on the
// server. Without it, "Forgot password" says so and points to the recovery code instead.
export function resendMailer(apiKey, from) {
  if (!apiKey) return null;
  return async ({ to, subject, text }) => {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from || 'NorthRoute <onboarding@resend.dev>', to: [to], subject, text }),
    });
    if (!r.ok) throw new Error(`Email send failed (${r.status})`);
  };
}
const LOCK_AFTER = 8;            // wrong passwords in a row before a pause
const LOCK_MS = 15 * 60_000;     // pause length
const RESET_MS = 15 * 60_000;    // emailed codes last 15 minutes
const RESET_TRIES = 5;           // wrong codes before the code is cancelled
const RESET_COOLDOWN_MS = 60_000; // one reset email per account per minute

// Make sure each index exists with the right options. If an older index has the same
// keys but is missing `unique`, replace it rather than crash on start-up.
export async function ensureIndexes(db) {
  const want = [
    // Sessions from before Better Auth (only on older riders), so those phones stay signed in.
    ['riders', { tokenHash: 1 }, { unique: true, name: 'tokenHash_legacy', partialFilterExpression: { tokenHash: { $type: 'string' } } }],
    ['riders', { email: 1 }, { unique: true, name: 'email_unique' }],
    ['passes', { riderId: 1, createdAt: -1 }, { name: 'riderId_createdAt' }],
    ['passes', { paymentIntentId: 1 }, { unique: true, sparse: true, name: 'paymentIntentId_unique' }],
    ['passes', { purchaseKey: 1 }, { unique: true, sparse: true, name: 'purchaseKey_unique' }],
    ['notices', { active: 1, startsAt: -1 }, { name: 'active_startsAt' }],
    ...IDENTITY_INDEXES,
    ...LIMIT_INDEXES,
    ...OUTBOX_INDEXES,
  ];
  for (const [coll, keys, opts] of want) {
    const c = db.collection(coll);
    const existing = await c.indexes().catch(() => []);
    for (const ix of existing) {
      const sameKeys = JSON.stringify(ix.key) === JSON.stringify(keys);
      const sameFilter = JSON.stringify(ix.partialFilterExpression || null) === JSON.stringify(opts.partialFilterExpression || null);
      if ((sameKeys || ix.name === opts.name) && (!!ix.unique !== !!opts.unique || ix.name !== opts.name || !sameKeys || !sameFilter)) {
        await c.dropIndex(ix.name);
      }
    }
    await c.createIndex(keys, opts);
  }
  await moveOldPasswords(db);
  if ((await db.collection('products').countDocuments({})) === 0) {
    await db.collection('products').insertMany(DEFAULT_PRODUCTS.map((p) => ({ ...p })));
  }
  if ((await db.collection('notices').countDocuments({})) === 0) {
    const startsAt = new Date();
    await db.collection('notices').insertMany(DEMO_NOTICES.map((n) => ({ ...n, active: true, startsAt, endsAt: null, demo: true })));
  }
}

// Tiny in-memory rate limiter, kept for the overall /api cap: a database call on every request
// would cost more than it protects. The limits on sign-in, sign-up and password routes, where
// guessing matters, are shared by every copy of the server (see limits.js).
// One counter per address for each limiter (not per path, so changing the URL can't
// create endless counters), and old counters are cleared so memory can't fill up.
export function limiter({ windowMs, max, maxKeys = 50_000 }) {
  const hits = new Map();
  let lastSweep = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - lastSweep > windowMs || hits.size > maxKeys) {
      for (const [k, h] of hits) if (!h.length || now - h[h.length - 1] >= windowMs) hits.delete(k);
      if (hits.size > maxKeys) hits.clear();
      lastSweep = now;
    }
    const key = req.ip || 'unknown';
    const h = (hits.get(key) || []).filter((t) => now - t < windowMs);
    h.push(now);
    hits.set(key, h);
    if (h.length > max) return res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
    next();
  };
}

// The NorthRoute web app: where it lives, and the sites allowed to call this API from a browser.
// Phones don't send an Origin, so this only matters for browsers. Sign-in is a Bearer token,
// never a cookie, so no credentials are shared across sites either way.
export const WEB_APP_URL = 'https://dreco-projects.vercel.app/01-sudbury-bus-pass/app/';
export const WEB_ORIGINS = ['https://dreco-projects.vercel.app', 'http://localhost:8081', 'http://localhost:8765'];

export function createApp({ db, stripe = null, adminToken = '', webhookSecret = '', mailer = null, publicUrl = '', now = () => Date.now(), live = null, logRequests = false, authSecret = crypto.randomBytes(32).toString('hex'), webOrigins = WEB_ORIGINS, webAppUrl = WEB_APP_URL }) {
  const riders = db.collection('riders');
  const accounts = db.collection('accounts');
  const sessions = db.collection('sessions');
  // Better Auth: riders, their sign-in methods and their signed-in phones (see identity.js).
  const identity = createIdentity({ db, secret: authSecret, baseURL: publicUrl, hashPassword, checkPassword });
  const identityCtx = identity.$context;
  const credential = (riderId) => accounts.findOne({ userId: riderId, providerId: 'credential' });
  const passes = db.collection('passes');
  const products = db.collection('products');
  const notices = db.collection('notices');
  const auditLog = db.collection('auditLog');
  const demoMode = !stripe;
  // Anti-guessing limits shared by every copy of the server, kept in MongoDB.
  const limit = createLimiter({ store: mongoStore(db.collection('rateLimits')), onError: (e) => Sentry.captureException?.(e) });
  // Emails go out in the background, with retries (see outbox.js).
  const outbox = mailer ? createOutbox({ collection: db.collection('outbox'), mailer, onError: (e) => Sentry.captureException?.(e) }) : null;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY', // the admin panel can't be hidden inside another site (clickjacking)
      'Referrer-Policy': 'no-referrer',
      'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
    });
    next();
  });

  const grantPass = async ({ riderId, product, paymentIntentId, key }) => {
    const doc = {
      riderId,
      productId: product._id,
      name: product.name,
      ridesLeft: product.rides ?? null,
      validUntil: product.days ? now() + product.days * 86_400_000 : null,
      priceCents: product.priceCents, // what it cost on the day, for purchase history and receipts
      createdAt: new Date(now()),
    };
    // Two identical requests at the same moment: MongoDB lets one upsert insert and rejects the
    // other with a duplicate-key error (11000). The pass exists either way, so that is a success,
    // as long as it is this rider's.
    const once = async (filter, insert) => {
      try { await passes.updateOne(filter, { $setOnInsert: insert }, { upsert: true }); }
      catch (e) {
        if (e?.code !== 11000 || !(await passes.findOne(filter))) throw e;
      }
    };
    if (paymentIntentId) {
      // upsert on paymentIntentId, so a retried webhook never creates a second pass
      await once({ paymentIntentId }, { ...doc, paymentIntentId });
    } else if (key) {
      // same purchase key = same purchase: a second tap finds the pass already there
      await once({ purchaseKey: key, riderId }, { ...doc, demo: true, purchaseKey: key });
    } else {
      await passes.insertOne({ ...doc, demo: true });
    }
  };

  // Stripe webhook needs the raw body, so it's registered before express.json().
  app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
    if (!stripe) return res.status(404).end();
    // Without the secret anyone could sign a fake "payment succeeded" event, so refuse.
    if (!webhookSecret) return res.status(503).send('Webhook secret not set');
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], webhookSecret);
    } catch (err) {
      return res.status(400).send('Webhook signature failed');
    }
    if (event.type === 'payment_intent.succeeded') {
      const pi = event.data.object;
      const product = await products.findOne({ _id: pi.metadata?.productId });
      const riderId = toId(pi.metadata?.riderId);
      if (product && riderId) await grantPass({ riderId, product, paymentIntentId: pi.id });
    }
    res.json({ received: true });
  });

  // A request ID on every answer, and one log line per request (see ops.js). Off in tests.
  if (logRequests) app.use(requestLog());
  else app.use((req, res, next) => { req.id = crypto.randomUUID(); res.set('X-Request-Id', req.id); next(); });
  // Browsers: only the NorthRoute web app's own site may call the API (CORS).
  const allowed = new Set(webOrigins);
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin');
    if (origin) res.vary('Origin');
    if (origin && allowed.has(origin)) {
      res.set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, DELETE',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Expose-Headers': 'X-Request-Id',
        'Access-Control-Max-Age': '600',
      });
    }
    if (req.method === 'OPTIONS') return res.status(origin && allowed.has(origin) ? 204 : 403).end();
    next();
  });
  // Smaller answers over slow mobile data (gzip), for anything over 1 KB.
  app.use(compression({ threshold: 1024 }));
  app.use(express.json({ limit: '20kb' }));

  // version = the Git commit Render deployed (RENDER_GIT_COMMIT), so a deploy can be confirmed from this page.
  const version = (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7);
  app.get('/api/health', (req, res) => res.json({ ok: true, payments: demoMode ? 'demo' : 'stripe', version }));
  // Readiness: 503 when this copy can't reach the database (for load balancers and uptime checks).
  app.get('/api/ready', async (req, res) => {
    const ok = await databaseReady(db);
    res.status(ok ? 200 : 503).json({ ok, db: ok ? 'ok' : 'unreachable' });
  });

  // Flood guard only: generous, because riders on one campus or café Wi-Fi share an address.
  app.use('/api', limiter({ windowMs: 60_000, max: 600 }));

  async function auth(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token || token.length > 200) return res.status(401).json({ error: 'Not signed in' });
    const found = await identity.api.getSession({ headers: new Headers({ authorization: `Bearer ${token}` }) }).catch(() => null);
    req.rider = found ? await riders.findOne({ _id: new ObjectId(found.user.id) })
      : await riders.findOne({ tokenHash: sha256(token) }); // phones signed in before Better Auth
    if (!req.rider) return res.status(401).json({ error: 'Session expired' });
    next();
  }

  app.post('/api/register', limit({ name: 'register', windowMs: 60_000, max: 10 }), async (req, res) => {
    const name = cleanName(req.body?.name);
    const email = str(req.body?.email, 200).toLowerCase();
    const fareType = ['Adult', 'Student', 'Senior', 'Concession'].includes(req.body?.fareType) ? req.body.fareType : 'Adult';
    if (!name || !/\p{L}/u.test(name) || !EMAIL.test(email)) return res.status(400).json({ error: 'Name and a valid email are required' });
    const weak = passwordProblem(req.body?.password);
    if (weak) return res.status(400).json({ error: weak });
    if (await riders.findOne({ email })) return res.status(409).json({ error: 'Email already registered' });

    let made;
    try { made = await identity.api.signUpEmail({ body: { name, email, password: req.body.password } }); }
    catch (e) {
      if (e?.body?.code?.includes('ALREADY_EXISTS')) return res.status(409).json({ error: 'Email already registered' });
      if (e?.statusCode >= 400 && e?.statusCode < 500) return res.status(400).json({ error: 'Name and a valid email are required' });
      throw e;
    }
    const riderId = new ObjectId(made.user.id);
    const customer = stripe ? await stripe.customers.create({ name, email }) : null;
    const recoveryCode = newRecoveryCode();
    const storedFare = fareType === 'Adult' ? 'Adult' : `${fareType} (pending verification)`;
    await riders.updateOne({ _id: riderId }, { $set: {
      fareType: storedFare,
      stripeCustomerId: customer?.id ?? null,
      recoveryHash: sha256(normalizeCode(recoveryCode)), // only the hash is stored
      failedLogins: 0, lockedUntil: 0,
    } });
    res.json({ token: made.token, name, fareType: storedFare, recoveryCode });
  });

  // Lost or dead phone: email + recovery code moves the account to this phone.
  // The old phone is signed out and a fresh recovery code replaces the used one.
  app.post('/api/restore', limit({ name: 'restore', windowMs: 60_000, max: 5 }), async (req, res) => {
    const email = str(req.body?.email, 200).toLowerCase();
    const code = normalizeCode(req.body?.recoveryCode);
    const fail = () => res.status(401).json({ error: 'That email and recovery code do not match.' });
    if (!EMAIL.test(email) || code.length !== 12) return fail();
    const rider = await riders.findOne({ email, recoveryHash: sha256(code) });
    if (!rider) return fail();
    const recoveryCode = newRecoveryCode();
    const { token } = await newSession(rider, { recoveryHash: sha256(normalizeCode(recoveryCode)) });
    res.json({ token, name: rider.name, fareType: rider.fareType, recoveryCode });
  });

  // Sign in with email + password. Signing in moves the account to this phone (the old
  // phone's session ends), the same as restoring with a recovery code.
  const onlyThisPhone = async (riderId, token) => {
    await sessions.deleteMany({ userId: riderId, token: { $ne: token } });
    await riders.updateOne({ _id: riderId }, { $unset: { tokenHash: '' } });
  };
  const signOutEverywhere = async (riderId) => {
    await sessions.deleteMany({ userId: riderId });
    await riders.updateOne({ _id: riderId }, { $unset: { tokenHash: '' } });
  };
  // A new session without a password (recovery code): made by Better Auth, then the
  // other phones are signed out.
  const newSession = async (rider, extra = {}) => {
    const ctx = await identityCtx;
    const { token } = await ctx.internalAdapter.createSession(String(rider._id));
    await onlyThisPhone(rider._id, token);
    await riders.updateOne({ _id: rider._id }, { $set: { failedLogins: 0, lockedUntil: 0, ...extra } });
    return { token, name: rider.name, fareType: rider.fareType };
  };
  const setPassword = async (riderId, password) => {
    const hash = await hashPassword(password);
    const ctx = await identityCtx;
    if (await credential(riderId)) await ctx.internalAdapter.updatePassword(String(riderId), hash);
    else await ctx.internalAdapter.linkAccount({ userId: String(riderId), accountId: String(riderId), providerId: 'credential', password: hash });
  };

  app.post('/api/login', limit({ name: 'login', windowMs: 60_000, max: 30 }), async (req, res) => {
    const email = str(req.body?.email, 200).toLowerCase();
    const password = req.body?.password;
    const wrong = () => res.status(401).json({ error: 'Wrong email or password' });
    if (!EMAIL.test(email) || typeof password !== 'string' || !password) return wrong();
    const rider = await riders.findOne({ email });
    if (!rider) { await hashPassword('timing-equaliser'); return wrong(); } // same delay either way
    if ((rider.lockedUntil || 0) > now()) {
      return res.status(429).json({ error: 'Too many wrong passwords. Wait 15 minutes or tap Forgot password.' });
    }
    const cred = await credential(rider._id);
    if (!cred?.password) {
      return res.status(401).json({ error: 'This account has no password yet. Tap Forgot password to set one.', code: 'NO_PASSWORD' });
    }
    let signedIn;
    try { signedIn = await identity.api.signInEmail({ body: { email, password } }); }
    catch (e) {
      if (!(e?.statusCode >= 400 && e?.statusCode < 500)) throw e; // a real fault, not a wrong password
      const fails = (rider.failedLogins || 0) + 1;
      await riders.updateOne({ _id: rider._id }, { $set: { failedLogins: fails, lockedUntil: fails >= LOCK_AFTER ? now() + LOCK_MS : 0 } });
      return wrong();
    }
    await onlyThisPhone(rider._id, signedIn.token);
    await riders.updateOne({ _id: rider._id }, { $set: { failedLogins: 0, lockedUntil: 0 } });
    // Hashed with older, weaker settings? Upgrade it now, while we know the password.
    if (needsRehash(cred.password)) await setPassword(rider._id, password);
    res.json({ token: signedIn.token, name: rider.name, fareType: rider.fareType });
  });

  // Forgot password, step 1: email a 6-digit code. The answer is the same whether or not the
  // email has an account, so this can't be used to find out who uses NorthRoute.
  app.post('/api/password/forgot', limit({ name: 'forgot', windowMs: 60_000, max: 10 }), async (req, res) => {
    const email = str(req.body?.email, 200).toLowerCase();
    if (!EMAIL.test(email)) return res.status(400).json({ error: 'Enter a valid email' });
    if (!outbox) {
      return res.status(503).json({ error: 'Email reset is not switched on yet. Use your recovery code instead.', code: 'NO_EMAIL' });
    }
    const rider = await riders.findOne({ email });
    // Per account: one email a minute at most, so nobody can flood someone's inbox. The answer
    // stays the same, so this can't be used to find out who has an account either.
    if (rider && now() - (rider.resetSentAt || 0) < RESET_COOLDOWN_MS) return res.json({ sent: true });
    if (rider) {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      // The email carries both: a 6-digit code to type into the app, and a link that opens a
      // "choose a new password" page in any browser. The link's secret sits after "#", which
      // browsers never send to a server, so it can't end up in anyone's logs.
      const linkToken = crypto.randomBytes(32).toString('base64url');
      const base = (publicUrl || '').replace(/\/+$/, '');
      await riders.updateOne({ _id: rider._id }, { $set: {
        resetHash: sha256(`${rider._id}:${code}`), resetLinkHash: sha256(linkToken), resetUntil: now() + RESET_MS, resetTries: 0, resetSentAt: now(),
      } });
      const link = base ? `\n\nOr tap this link to choose a new password:\n${base}/reset#t=${linkToken}` : '';
      // Saved and sent in the background (with retries), so the answer doesn't wait on the email
      // service. The email holds the code, so it is deleted once sent and expires with the code.
      await outbox.enqueue({
        to: email,
        subject: `Your NorthRoute code: ${code}`,
        text: `Your NorthRoute code is ${code}\n\nEnter it in the app to choose a new password.${link}\n\nThe code and link work once, for 15 minutes.\n\nDidn't ask for this? You can ignore this email; your password hasn't changed.`,
        ttlMs: RESET_MS,
      });
    }
    res.json({ sent: true });
  });

  // After any password change, tell the owner by email (OWASP: never include the password).
  // If it wasn't them, this is how they find out. Failure to send never blocks the change.
  const tellPasswordChanged = async (to) => {
    if (!outbox || !to) return;
    try {
      await outbox.enqueue({
        to,
        subject: 'Your NorthRoute password was changed',
        text: "Your NorthRoute password was just changed.\n\nIf this was you, there's nothing else to do.\n\nIf it wasn't you, open NorthRoute, tap Forgot password and choose a new one right away.",
        ttlMs: 24 * 3600_000,
      });
    } catch (e) { Sentry.captureException?.(e); }
  };

  // Forgot password, step 2: the emailed code (or the recovery code) + a new password.
  app.post('/api/password/reset', limit({ name: 'reset', windowMs: 60_000, max: 20 }), async (req, res) => {
    const email = str(req.body?.email, 200).toLowerCase();
    const bad = () => res.status(401).json({ error: 'That code is wrong or has expired. Ask for a new one.' });
    const weak = passwordProblem(req.body?.newPassword);

    // From the emailed link (the web page): the long secret alone identifies the account.
    // Sets the password only; the rider then signs in on their phone as usual.
    const linkToken = typeof req.body?.token === 'string' ? req.body.token.slice(0, 100) : '';
    if (linkToken) {
      const byLink = await riders.findOne({ resetLinkHash: sha256(linkToken) });
      if (!byLink || (byLink.resetUntil || 0) < now()) {
        return res.status(401).json({ error: 'This link has expired or was already used. Ask for a new one in the app.' });
      }
      if (weak) return res.status(400).json({ error: weak });
      await setPassword(byLink._id, req.body.newPassword);
      await signOutEverywhere(byLink._id); // every phone signs in again
      await riders.updateOne({ _id: byLink._id }, { $set: {
        resetHash: null, resetLinkHash: null, resetUntil: 0, resetTries: 0, failedLogins: 0, lockedUntil: 0,
      } });
      await tellPasswordChanged(byLink.email);
      return res.json({ ok: true });
    }

    if (!EMAIL.test(email)) return bad();
    const rider = await riders.findOne({ email });
    if (!rider) return bad();
    const emailCode = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
    const recovery = normalizeCode(req.body?.recoveryCode);
    let extra = {};
    let newRecovery = null;
    if (emailCode) {
      if (!rider.resetHash || (rider.resetUntil || 0) < now() || (rider.resetTries || 0) >= RESET_TRIES) return bad();
      if (sha256(`${rider._id}:${emailCode}`) !== rider.resetHash) {
        await riders.updateOne({ _id: rider._id }, { $set: { resetTries: (rider.resetTries || 0) + 1 } });
        return bad();
      }
    } else if (recovery.length === 12 && sha256(recovery) === rider.recoveryHash) {
      newRecovery = newRecoveryCode(); // a used recovery code is replaced
      extra.recoveryHash = sha256(normalizeCode(newRecovery));
    } else {
      return bad();
    }
    if (weak) return res.status(400).json({ error: weak });
    // OWASP: no automatic sign-in after a reset. Every phone is signed out, and the rider signs
    // in with the new password the usual way, which also proves they know it.
    await setPassword(rider._id, req.body.newPassword);
    await signOutEverywhere(rider._id);
    await riders.updateOne({ _id: rider._id }, { $set: {
      ...extra, resetHash: null, resetLinkHash: null, resetUntil: 0, resetTries: 0, failedLogins: 0, lockedUntil: 0,
    } });
    await tellPasswordChanged(rider.email);
    res.json({ ok: true, ...(newRecovery ? { recoveryCode: newRecovery } : {}) });
  });

  // Signed in: set a password (accounts made before passwords) or change it.
  app.post('/api/password', auth, limit({ name: 'password', windowMs: 60_000, max: 10 }), async (req, res) => {
    const weak = passwordProblem(req.body?.newPassword);
    if (weak) return res.status(400).json({ error: weak });
    const cred = await credential(req.rider._id);
    if (cred?.password && !(await checkPassword(req.body?.currentPassword, cred.password))) {
      return res.status(401).json({ error: 'Your current password is wrong' });
    }
    await setPassword(req.rider._id, req.body.newPassword);
    await riders.updateOne({ _id: req.rider._id }, { $set: { failedLogins: 0, lockedUntil: 0 } });
    await tellPasswordChanged(req.rider.email);
    res.json({ ok: true });
  });

  // Lets the app show "Set a password" or "Change password".
  app.get('/api/me', auth, async (req, res) => res.json({ name: req.rider.name, fareType: req.rider.fareType, hasPassword: !!(await credential(req.rider._id))?.password }));

  // Download my data (PIPEDA right of access): everything NorthRoute holds about this rider, as a
  // readable file. Secrets are left out: password, token and recovery-code hashes, and QR codes.
  app.get('/api/me/export', auth, async (req, res) => {
    const r = req.rider;
    const mine = await passes.find({ riderId: r._id }).sort({ createdAt: -1 }).limit(1000).toArray();
    res.set({ 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="northroute-my-data.json"' });
    res.json({
      exportedAt: new Date(now()).toISOString(),
      account: { name: r.name, email: r.email ?? null, fareType: r.fareType, createdAt: r.createdAt ?? null, hasPassword: !!(await credential(r._id))?.password, paymentsProfile: r.stripeCustomerId ? 'Stripe customer (cards are held by Stripe, not NorthRoute)' : null },
      passes: mine.map((x) => ({ name: x.name, ridesLeft: x.ridesLeft ?? null, validUntil: x.validUntil ? new Date(x.validUntil).toISOString() : null, boughtAt: x.createdAt ?? null, demo: !!x.demo })),
      note: 'Payment records are kept by Stripe. Location used for "Buses near me" never leaves your phone, so there is none here.',
    });
  });

  // Delete my account (App Store guideline 5.1.1(v)): started in the app, done at once,
  // no email or phone call. Removes the rider, their passes and their saved cards at Stripe.
  // Stripe keeps its own payment records as the law requires; nothing here links back to the person.
  app.delete('/api/account', auth, async (req, res) => {
    const r = req.rider;
    if (stripe && r.stripeCustomerId) {
      try { await stripe.customers.del(r.stripeCustomerId); }
      catch (e) { if (e?.code !== 'resource_missing') throw e; }
    }
    const { deletedCount: passCount } = await passes.deleteMany({ riderId: r._id });
    await sessions.deleteMany({ userId: r._id });
    await accounts.deleteMany({ userId: r._id });
    await riders.deleteOne({ _id: r._id });
    await audit('account.deleted', { passes: passCount }); // no name, email or id kept
    res.json({ deleted: true });
  });

  // Lost the recovery code (app closed before it was saved)? Signed-in riders get a new one;
  // the old one stops working.
  app.post('/api/recovery-code', auth, limit({ name: 'recovery-code', windowMs: 60_000, max: 5 }), async (req, res) => {
    const recoveryCode = newRecoveryCode();
    await riders.updateOne({ _id: req.rider._id }, { $set: { recoveryHash: sha256(normalizeCode(recoveryCode)) } });
    res.json({ recoveryCode });
  });

  app.get('/api/products', async (req, res) => {
    const list = await products.find({ active: true }).sort({ sort: 1 }).toArray();
    res.json({ demo: demoMode, products: list.map(({ _id, name, priceCents, rides = null, days = null }) => ({ id: _id, name, priceCents, rides, days })) });
  });

  app.get('/api/notices', async (req, res) => {
    const t = new Date(now());
    const list = await notices.find({ active: true }).sort({ startsAt: -1 }).toArray();
    res.json(list
      .filter((n) => (!n.startsAt || new Date(n.startsAt) <= t) && (!n.endsAt || new Date(n.endsAt) > t))
      .map(({ _id, title, body, level }) => ({ id: _id, title, body, level })));
  });

  // Live buses (City of Greater Sudbury open data). The phone picks nearby stops itself and only
  // sends a stop ID, so the rider's location never reaches this server.
  const liveDown = (res) => res.status(503).json({ error: 'Live bus times are unavailable right now. Try again in a minute.', code: 'LIVE_DOWN' });
  const STOP_ID = /^[A-Za-z0-9_.:-]{1,40}$/;
  app.get('/api/live/stops', async (req, res) => {
    if (!live) return liveDown(res);
    try { res.set('Cache-Control', 'public, max-age=3600'); res.json({ stops: await live.stops(), attribution: live.attribution }); }
    catch { liveDown(res); }
  });
  app.get('/api/live/buses', async (req, res) => {
    if (!live) return liveDown(res);
    try { res.set('Cache-Control', 'public, max-age=10'); res.json({ ...(await live.buses()), attribution: live.attribution }); }
    catch { liveDown(res); }
  });
  app.get('/api/live/stops/:id/arrivals', async (req, res) => {
    if (!live) return liveDown(res);
    if (!STOP_ID.test(req.params.id)) return res.status(400).json({ error: 'Unknown stop.' });
    try {
      const r = await live.arrivals(req.params.id);
      if (!r) return res.status(404).json({ error: 'Unknown stop.' });
      res.set('Cache-Control', 'public, max-age=10');
      res.json({ ...r, attribution: live.attribution });
    } catch { liveDown(res); }
  });
  app.get('/api/live/alerts', async (req, res) => {
    if (!live) return liveDown(res);
    try { res.set('Cache-Control', 'public, max-age=30'); res.json({ ...(await live.alerts()), attribution: live.attribution }); }
    catch { liveDown(res); }
  });

  app.get('/api/passes', auth, async (req, res) => {
    // Newest 200: far more than any rider holds, and keeps the answer small if that ever changes.
    const list = await passes.find({ riderId: req.rider._id }).sort({ createdAt: -1 }).limit(200).toArray();
    // A code that is still running comes back with its pass, so closing the app, a dropped
    // connection or a restart never costs a rider the ride they just used.
    res.json(list.map(({ _id, name, ridesLeft, validUntil, code }) => ({
      id: _id, name, ridesLeft, validUntil,
      ...(code && code.until > now() ? { active: { qr: code.qr, expiresInSeconds: Math.ceil((code.until - now()) / 1000) } } : {}),
    })));
  });

  // Purchase history: every pass bought, newest first, with what it cost. Used-up and expired
  // passes stay here (they leave the wallet), so riders can find a receipt for an expense claim.
  app.get('/api/purchases', auth, async (req, res) => {
    const list = await passes.find({ riderId: req.rider._id }).sort({ createdAt: -1 }).limit(200).toArray();
    const priced = new Map((await products.find({}).toArray()).map((p) => [p._id, p.priceCents]));
    res.set('Cache-Control', 'no-store');
    res.json(list.map((x) => ({
      id: x._id,
      name: x.name,
      boughtAt: x.createdAt,
      priceCents: x.priceCents ?? priced.get(x.productId) ?? null, // older passes: today's price list
      paid: !!x.paymentIntentId, // false: demo, no money taken
      receiptRef: x.paymentIntentId ? x.paymentIntentId.slice(-8).toUpperCase() : null,
    })));
  });

  app.post('/api/payment-sheet', auth, async (req, res) => {
    const product = await products.findOne({ _id: str(req.body?.productId, 40), active: true });
    if (!product) return res.status(400).json({ error: 'Unknown product' });
    if (demoMode) return res.json({ demo: true });

    const ephemeralKey = await stripe.ephemeralKeys.create({ customer: req.rider.stripeCustomerId }, { apiVersion: '2024-06-20' });
    const key = purchaseKey(req.body?.purchaseKey);
    const paymentIntent = await stripe.paymentIntents.create({
      amount: product.priceCents, // price decided by the server, never by the phone
      currency: 'cad',
      customer: req.rider.stripeCustomerId,
      setup_future_usage: 'off_session', // saves the card, so the rider enters it only once
      automatic_payment_methods: { enabled: true },
      metadata: { riderId: String(req.rider._id), productId: product._id },
      receipt_email: req.rider.email, // Stripe emails the receipt once the payment goes through
    }, key ? { idempotencyKey: `pi-${req.rider._id}-${key}` } : undefined); // a retry returns the same payment, never a second one
    res.json({ paymentIntent: paymentIntent.client_secret, ephemeralKey: ephemeralKey.secret, customer: req.rider.stripeCustomerId });
  });

  // Web app: pay on Stripe's own checkout page. Its Back link returns to the app with
  // ?checkout=cancelled (nothing charged); after paying it returns with ?checkout=paid, and the
  // pass is added by the same payment_intent.succeeded webhook as the phone app. The return
  // addresses are fixed here, never taken from the request, so nobody can bounce riders elsewhere.
  app.post('/api/checkout', auth, limit({ name: 'checkout', windowMs: 60_000, max: 20 }), async (req, res) => {
    const product = await products.findOne({ _id: str(req.body?.productId, 40), active: true });
    if (!product) return res.status(400).json({ error: 'Unknown product' });
    if (demoMode) return res.json({ demo: true });
    const key = purchaseKey(req.body?.purchaseKey);
    const back = (result) => `${webAppUrl}?checkout=${result}`;
    const checkout = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: { currency: 'cad', unit_amount: product.priceCents, product_data: { name: `NorthRoute ${product.name}` } }, // price decided here
      }],
      ...(req.rider.stripeCustomerId ? { customer: req.rider.stripeCustomerId } : { customer_email: req.rider.email }),
      client_reference_id: String(req.rider._id),
      payment_intent_data: {
        metadata: { riderId: String(req.rider._id), productId: product._id },
        receipt_email: req.rider.email,
        ...(req.rider.stripeCustomerId ? { setup_future_usage: 'off_session' } : {}), // the card stays saved for the phone app too
      },
      success_url: back('paid'),
      cancel_url: back('cancelled'), // Stripe shows a Back link to this
    }, key ? { idempotencyKey: `cs-${req.rider._id}-${key}` } : undefined);
    res.json({ url: checkout.url });
  });

  // Demo mode only (no Stripe key set): add the pass straight away, no payment.
  app.post('/api/demo-purchase', auth, async (req, res) => {
    if (!demoMode) return res.status(404).json({ error: 'Not available' });
    const product = await products.findOne({ _id: str(req.body?.productId, 40), active: true });
    if (!product) return res.status(400).json({ error: 'Unknown product' });
    await grantPass({ riderId: req.rider._id, product, key: purchaseKey(req.body?.purchaseKey) });
    res.json({ paid: true, demo: true });
  });

  const CODE_SECONDS = 300;
  app.post('/api/passes/:id/activate', auth, async (req, res) => {
    const id = toId(req.params.id);
    const pass = id && (await passes.findOne({ _id: id, riderId: req.rider._id }));
    if (!pass) return res.status(404).json({ error: 'Pass not found' });
    // DEMO code. A real agency issues its own signed format.
    const qr = `NORTHROUTE-DEMO.${pass._id}.${now()}.${crypto.randomBytes(6).toString('hex')}`;
    const code = { qr, until: now() + CODE_SECONDS * 1000 };
    if (pass.ridesLeft != null) {
      // atomic: only decrements if a ride is left, so two quick taps can't both use the last ride,
      // and the code is saved in the same step as the ride is used
      const used = await passes.updateOne({ _id: pass._id, ridesLeft: { $gte: 1 } }, { $inc: { ridesLeft: -1 }, $set: { code } });
      if (used.modifiedCount === 0) return res.status(400).json({ error: 'No rides left' });
    } else if (pass.validUntil < now()) {
      return res.status(400).json({ error: 'Pass expired' });
    } else {
      await passes.updateOne({ _id: pass._id }, { $set: { code } });
    }
    res.json({ qr, expiresInSeconds: CODE_SECONDS });
  });

  // ---- Admin (transit agency staff) ----
  const adminHash = adminToken ? sha256(adminToken) : null;
  function admin(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '') || '';
    const ok = adminHash && crypto.timingSafeEqual(Buffer.from(sha256(token)), Buffer.from(adminHash));
    if (!ok) return res.status(401).json({ error: 'Admin sign-in required' });
    next();
  }
  const audit = (action, detail) => auditLog.insertOne({ action, detail, at: new Date(now()) });

  app.use('/api/admin', limit({ name: 'admin', windowMs: 60_000, max: 60 }));
  app.get('/api/admin/summary', admin, async (req, res) => {
    res.json({
      riders: await riders.countDocuments({}),
      passes: await passes.countDocuments({}),
      payments: demoMode ? 'demo' : 'stripe',
    });
  });
  app.get('/api/admin/products', admin, async (req, res) => res.json(await products.find({}).sort({ sort: 1 }).toArray()));
  app.put('/api/admin/products/:id', admin, async (req, res) => {
    const id = str(req.params.id, 40);
    if (!/^[a-z0-9-]{1,40}$/.test(id)) return res.status(400).json({ error: 'Product id: lower-case letters, numbers and dashes' });
    const b = req.body || {};
    const priceCents = Math.round(Number(b.priceCents));
    const rides = b.rides == null || b.rides === '' ? null : Math.round(Number(b.rides));
    const days = b.days == null || b.days === '' ? null : Math.round(Number(b.days));
    const name = str(b.name, 60);
    if (!name || !(priceCents >= 50 && priceCents <= 100_000)) return res.status(400).json({ error: 'Name and a price between $0.50 and $1,000 are required' });
    if ((rides == null) === (days == null)) return res.status(400).json({ error: 'Set either a number of rides or a number of days' });
    if ((rides != null && !(rides >= 1 && rides <= 100)) || (days != null && !(days >= 1 && days <= 366))) return res.status(400).json({ error: 'Rides 1–100 or days 1–366' });
    const doc = { name, priceCents, rides, days, active: b.active !== false, sort: Math.round(Number(b.sort) || 99), demo: false };
    await products.updateOne({ _id: id }, { $set: doc }, { upsert: true });
    await audit('product.save', { id, ...doc });
    res.json({ id, ...doc });
  });
  app.get('/api/admin/notices', admin, async (req, res) => res.json(await notices.find({}).sort({ startsAt: -1 }).toArray()));
  app.post('/api/admin/notices', admin, async (req, res) => {
    const b = req.body || {};
    const title = str(b.title, 80);
    const body = str(b.body, 500);
    const level = ['info', 'warning', 'alert'].includes(b.level) ? b.level : 'info';
    const startsAt = b.startsAt ? new Date(b.startsAt) : new Date(now());
    const endsAt = b.endsAt ? new Date(b.endsAt) : null;
    if (!title || !body) return res.status(400).json({ error: 'Title and message are required' });
    if (Number.isNaN(startsAt.getTime()) || (endsAt && Number.isNaN(endsAt.getTime()))) return res.status(400).json({ error: 'Dates must be valid' });
    const doc = { title, body, level, active: true, startsAt, endsAt, demo: false };
    const r = await notices.insertOne(doc);
    await audit('notice.create', { id: r.insertedId, title });
    res.json({ id: r.insertedId, ...doc });
  });
  app.post('/api/admin/notices/:id/end', admin, async (req, res) => {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Notice not found' });
    const r = await notices.updateOne({ _id: id }, { $set: { active: false, endsAt: new Date(now()) } });
    if (!r.matchedCount) return res.status(404).json({ error: 'Notice not found' });
    await audit('notice.end', { id });
    res.json({ ok: true });
  });
  app.get('/api/admin/audit', admin, async (req, res) => res.json(await auditLog.find({}).sort({ at: -1 }).limit(50).toArray()));

  app.use('/admin', express.static(path.join(HERE, 'admin')));
  // The page the reset email links to. Never cached, never indexed.
  app.use('/reset', (req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }); next(); },
    express.static(path.join(HERE, 'reset')));

  app.use((err, req, res, next) => {
    console.error(err);
    Sentry.captureException(err); // does nothing unless instrument.mjs turned Sentry on
    res.status(500).json({ error: 'Something went wrong' });
  });
  app.outbox = outbox; // index.js starts its retry timer; tests wait on it
  return app;
}
