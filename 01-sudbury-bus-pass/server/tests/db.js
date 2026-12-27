// A real MongoDB for the tests that run the whole server (Better Auth needs real queries).
// CI starts one; on a laptop, run MongoDB and set MONGO_TEST_URL=mongodb://127.0.0.1:27017.
// Each call gets its own empty database, dropped when the test file ends.
import { after } from 'node:test';
import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';

const url = process.env.MONGO_TEST_URL;
export const skip = url ? false : 'needs MongoDB: set MONGO_TEST_URL to run it';
let client;
const made = [];
// Registered when the test file loads, so it runs once at the end of the file.
after(async () => {
  if (!client) return;
  for (const db of made) await db.dropDatabase().catch(() => {});
  await client.close();
});

export async function freshDb() {
  if (!url) throw new Error(skip);
  if (!client) {
    client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
  }
  const db = client.db(`nr_test_${crypto.randomBytes(5).toString('hex')}`);
  made.push(db);
  return db;
}
