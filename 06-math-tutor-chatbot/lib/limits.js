// Counts that every copy of the server shares: "slow down" limits per address, and the daily
// AI budget. They live in MongoDB when it's set up (one small document per counter, deleted by
// MongoDB after its window, via a TTL index); otherwise, or if the database can't be reached,
// they are kept in this copy's memory. A second copy of the server can't double the AI bill.

export function memoryStore({ maxKeys = 50_000 } = {}) {
  const counts = new Map(); // key -> { start, n }
  return {
    async hit(key, windowMs, now, by = 1) {
      const start = Math.floor(now / windowMs) * windowMs;
      if (counts.size > maxKeys) for (const [k, v] of counts) if (v.start < start) counts.delete(k);
      if (counts.size > maxKeys) counts.clear();
      const c = counts.get(key);
      if (!c || c.start !== start) { counts.set(key, { start, n: by }); return by; }
      c.n += by;
      return c.n;
    },
  };
}

export function mongoStore(collection) {
  return {
    async hit(key, windowMs, now, by = 1) {
      const start = Math.floor(now / windowMs) * windowMs;
      const doc = await collection.findOneAndUpdate(
        { _id: `${key}:${start}` },
        { $inc: { n: by }, $setOnInsert: { expiresAt: new Date(start + 2 * windowMs) } },
        { upsert: true, returnDocument: 'after' },
      );
      return doc?.n ?? by;
    },
  };
}

export async function ensureLimitIndex(collection) {
  await collection.createIndex({ expiresAt: 1 }, { name: 'expire_after_window', expireAfterSeconds: 0 });
}

// counter.hit(key, windowMs) -> how many times in this window, this one included.
// counter.peek(key, windowMs) -> the count so far, without adding to it.
export function createCounter({ store = null, fallback = memoryStore(), now = () => Date.now(), onError = () => {} } = {}) {
  let failing = false;
  const run = async (key, windowMs, by) => {
    try {
      const n = store ? await store.hit(key, windowMs, now(), by) : await fallback.hit(key, windowMs, now(), by);
      failing = false;
      return n;
    } catch (e) {
      if (!failing) onError(e);
      failing = true;
      return fallback.hit(key, windowMs, now(), by);
    }
  };
  return { hit: (key, windowMs) => run(key, windowMs, 1), peek: (key, windowMs) => run(key, windowMs, 0) };
}
