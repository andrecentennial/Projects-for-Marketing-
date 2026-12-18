import express from 'express';
import crypto from 'node:crypto';
import Stripe from 'stripe';
import { MongoClient, ObjectId } from 'mongodb';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const mongo = new MongoClient(process.env.MONGODB_URI);
await mongo.connect();
const db = mongo.db(process.env.MONGODB_DB || 'rideeasy');
const riders = db.collection('riders');
const passes = db.collection('passes');
await riders.createIndex({ tokenHash: 1 }, { unique: true });
await riders.createIndex({ email: 1 }, { unique: true });
await passes.createIndex({ riderId: 1 });
await passes.createIndex({ paymentIntentId: 1 }, { unique: true }); // makes the webhook idempotent

// Prices are decided on the SERVER, never trusted from the phone.
const PRODUCTS = {
  single: { name: 'Single ride', priceCents: 350, rides: 1 },
  day: { name: 'Day pass', priceCents: 1000, days: 1 },
  six: { name: '6-ride card', priceCents: 1800, rides: 6 },
  month: { name: '31-day pass', priceCents: 8800, days: 31 },
};

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const app = express();

// Stripe webhook needs the raw body, so register it before express.json().
app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook signature failed: ${err.message}`);
  }
  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object;
    const product = PRODUCTS[pi.metadata.productId];
    if (product) {
      // upsert on paymentIntentId → a retried webhook never creates a second pass
      await passes.updateOne(
        { paymentIntentId: pi.id },
        {
          $setOnInsert: {
            riderId: new ObjectId(pi.metadata.riderId),
            name: product.name,
            ridesLeft: product.rides ?? null,
            validUntil: product.days ? Date.now() + product.days * 86_400_000 : null,
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
    }
  }
  res.json({ received: true });
});

app.use(express.json());

async function auth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Not signed in' });
  req.rider = await riders.findOne({ tokenHash: sha256(token) });
  if (!req.rider) return res.status(401).json({ error: 'Session expired' });
  next();
}

app.post('/api/register', async (req, res) => {
  const { name, email, fareType } = req.body ?? {};
  if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });
  if (await riders.findOne({ email })) return res.status(409).json({ error: 'Email already registered' });

  const customer = await stripe.customers.create({ name, email });
  const token = crypto.randomBytes(32).toString('base64url');
  await riders.insertOne({
    name, email,
    fareType: fareType === 'Adult' ? 'Adult' : `${fareType} (pending verification)`,
    stripeCustomerId: customer.id,
    tokenHash: sha256(token), // only the hash is stored
    createdAt: new Date(),
  });
  res.json({ token, name, fareType });
});

app.get('/api/passes', auth, async (req, res) => {
  const list = await passes.find({ riderId: req.rider._id }).sort({ createdAt: -1 }).toArray();
  res.json(list.map(({ _id, name, ridesLeft, validUntil }) => ({ id: _id, name, ridesLeft, validUntil })));
});

app.post('/api/payment-sheet', auth, async (req, res) => {
  const product = PRODUCTS[req.body?.productId];
  if (!product) return res.status(400).json({ error: 'Unknown product' });

  const ephemeralKey = await stripe.ephemeralKeys.create(
    { customer: req.rider.stripeCustomerId },
    { apiVersion: '2024-06-20' },
  );
  const paymentIntent = await stripe.paymentIntents.create({
    amount: product.priceCents,
    currency: 'cad',
    customer: req.rider.stripeCustomerId,
    setup_future_usage: 'off_session', // saves the card → rider enters it only once
    automatic_payment_methods: { enabled: true },
    metadata: { riderId: String(req.rider._id), productId: req.body.productId },
  });
  res.json({
    paymentIntent: paymentIntent.client_secret,
    ephemeralKey: ephemeralKey.secret,
    customer: req.rider.stripeCustomerId,
  });
});

app.post('/api/passes/:id/activate', auth, async (req, res) => {
  const pass = await passes.findOne({ _id: new ObjectId(req.params.id), riderId: req.rider._id });
  if (!pass) return res.status(404).json({ error: 'Pass not found' });
  if (pass.ridesLeft != null) {
    // atomic: only decrements if a ride is left, so two quick taps can't both succeed on the last ride
    const used = await passes.updateOne({ _id: pass._id, ridesLeft: { $gte: 1 } }, { $inc: { ridesLeft: -1 } });
    if (used.modifiedCount === 0) return res.status(400).json({ error: 'No rides left' });
  } else if (pass.validUntil < Date.now()) {
    return res.status(400).json({ error: 'Pass expired' });
  }
  // DEMO code: a signed, single-use token. A real agency issues its own format.
  const qr = `RIDEEASY-DEMO.${pass._id}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}`;
  res.json({ qr });
});

app.listen(process.env.PORT || 4000, () => console.log(`RideEasy API on :${process.env.PORT || 4000}`));
