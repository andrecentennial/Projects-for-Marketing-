// Accounts, passwords and sign-in sessions run on Better Auth (https://better-auth.com).
// Better Auth keeps three collections in the same database:
//   riders    - one per rider (Better Auth's "user"), the same documents as before
//   accounts  - how a rider signs in; today "credential" (email + password), later Google/Apple
//   sessions  - one per signed-in phone
// NorthRoute's own rules stay on top (see app.js): one phone at a time, recovery codes,
// emailed reset codes and the pause after 8 wrong passwords.
import crypto from 'node:crypto';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { bearer } from 'better-auth/plugins';

export const SESSION_DAYS = 365; // a rider stays signed in; each day of use pushes this out again

export function createIdentity({ db, secret, baseURL, hashPassword, checkPassword }) {
  if (!secret || secret.length < 32) throw new Error('The sign-in secret must be at least 32 characters.');
  return betterAuth({
    appName: 'NorthRoute',
    secret,
    baseURL: baseURL || 'http://localhost',
    basePath: '/api/auth',
    database: mongodbAdapter(db),
    user: {
      modelName: 'riders',
      // NorthRoute's own fields. input:false means nobody can set them through a sign-up form.
      additionalFields: {
        fareType: { type: 'string', required: false, input: false },
        stripeCustomerId: { type: 'string', required: false, input: false },
      },
    },
    account: { modelName: 'accounts' },
    session: { modelName: 'sessions', expiresIn: SESSION_DAYS * 24 * 3600, updateAge: 24 * 3600 },
    verification: { modelName: 'verifications' },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 200,
      // The same salted scrypt format as before, so every existing password keeps working.
      password: { hash: hashPassword, verify: ({ hash, password }) => checkPassword(password, hash) },
    },
    // Limits are NorthRoute's own, shared across servers in MongoDB (limits.js).
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: { level: 'error' },
    // Phones send "Authorization: Bearer <token>", as they always have.
    plugins: [bearer()],
  });
}

// The secret signs Better Auth's cookies and, later, Google/Apple sign-in. BETTER_AUTH_SECRET
// wins when set; otherwise a random one is made once and kept in the database, so every copy of
// the server shares it and nobody has to create or paste one by hand.
export async function storedSecret(db) {
  const settings = db.collection('settings');
  await settings.updateOne(
    { _id: 'authSecret' },
    { $setOnInsert: { value: crypto.randomBytes(48).toString('base64url'), createdAt: new Date() } },
    { upsert: true },
  );
  return (await settings.findOne({ _id: 'authSecret' })).value;
}

export const IDENTITY_INDEXES = [
  ['sessions', { token: 1 }, { unique: true, name: 'token_unique' }],
  ['sessions', { userId: 1 }, { name: 'userId' }],
  ['sessions', { expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expire_sessions' }],
  ['accounts', { userId: 1, providerId: 1 }, { name: 'userId_providerId' }],
  ['verifications', { identifier: 1 }, { name: 'identifier' }],
];

// Riders from before Better Auth kept their password hash on the rider ("passHash").
// Move each one into a credential account, once. Safe to run on every start.
export async function moveOldPasswords(db, now = () => Date.now()) {
  const riders = db.collection('riders');
  const accounts = db.collection('accounts');
  let moved = 0;
  for await (const r of riders.find({ passHash: { $type: 'string' } }, { projection: { passHash: 1, createdAt: 1 } })) {
    const at = new Date(now());
    await accounts.updateOne(
      { userId: r._id, providerId: 'credential' },
      { $setOnInsert: { userId: r._id, accountId: String(r._id), providerId: 'credential', password: r.passHash, createdAt: r.createdAt || at, updatedAt: at } },
      { upsert: true },
    );
    await riders.updateOne({ _id: r._id }, { $unset: { passHash: '' }, $set: { updatedAt: at } });
    moved += 1;
  }
  // Better Auth expects these on every rider.
  await riders.updateMany({ emailVerified: { $exists: false } }, { $set: { emailVerified: false } });
  await riders.updateMany({ updatedAt: { $exists: false } }, [{ $set: { updatedAt: { $ifNull: ['$createdAt', '$$NOW'] } } }]);
  return moved;
}
