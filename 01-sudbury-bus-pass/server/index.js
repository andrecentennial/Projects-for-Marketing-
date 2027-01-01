// Starts the NorthRoute API. Settings come from .env (see .env.example).
import Stripe from 'stripe';
import { MongoClient } from 'mongodb';
import { createApp, ensureIndexes, resendMailer } from './app.js';
import { createLiveFeed } from './live.js';
import { storedSecret } from './identity.js';
import { gracefulShutdown } from './ops.js';

const { MONGODB_URI, MONGODB_DB = 'rideeasy', STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET = '', ADMIN_TOKEN = '', PORT = 4000, RESEND_API_KEY = '', MAIL_FROM = '', PUBLIC_URL = process.env.RENDER_EXTERNAL_URL || '' } = process.env;

if (!MONGODB_URI) {
  console.error('Set MONGODB_URI in server/.env (see .env.example).');
  process.exit(1);
}
if (STRIPE_SECRET_KEY && !STRIPE_SECRET_KEY.startsWith('sk_test_')) {
  console.error('Only Stripe TEST keys (sk_test_...) are allowed until launch is approved.');
  process.exit(1);
}
if (STRIPE_SECRET_KEY && !STRIPE_WEBHOOK_SECRET) {
  console.error('Set STRIPE_WEBHOOK_SECRET too: without it, fake payment events could be accepted.');
  process.exit(1);
}
if (ADMIN_TOKEN && ADMIN_TOKEN.length < 24) {
  console.error('ADMIN_TOKEN must be at least 24 characters.');
  process.exit(1);
}

const mongo = new MongoClient(MONGODB_URI);
await mongo.connect();
const db = mongo.db(MONGODB_DB);
await ensureIndexes(db); // also moves passwords from before Better Auth, once
// Signs Better Auth's cookies and, later, Google/Apple sign-in. Made once and kept in the database
// unless BETTER_AUTH_SECRET is set.
const authSecret = process.env.BETTER_AUTH_SECRET || await storedSecret(db);

const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;
// Live buses from the City's open data. LIVE_FEED=off turns it off (for example on a laptop with no internet).
const live = process.env.LIVE_FEED === 'off' ? null : createLiveFeed();
live?.warm(); // read the timetable now, so the first rider doesn't wait for it
const app = createApp({ db, stripe, adminToken: ADMIN_TOKEN, webhookSecret: STRIPE_WEBHOOK_SECRET, mailer: resendMailer(RESEND_API_KEY, MAIL_FROM), publicUrl: PUBLIC_URL, live, logRequests: true, authSecret });
app.outbox?.start(); // retry emails that failed, every few seconds
const server = app.listen(PORT, () => {
  console.log(`NorthRoute API on :${PORT} (${stripe ? 'Stripe test mode' : 'DEMO mode: no payments'})`);
  if (!ADMIN_TOKEN) console.log('Admin panel is off. Set ADMIN_TOKEN to turn it on.');
  else console.log(`Admin panel: http://localhost:${PORT}/admin/`);
});
// Render sends SIGTERM before replacing this copy: finish requests and emails, then exit.
gracefulShutdown({ server, outbox: app.outbox, mongo });
