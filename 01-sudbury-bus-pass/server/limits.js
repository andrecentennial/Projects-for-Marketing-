// Rate limits that every copy of the server shares.
//
// Each copy used to count attempts in its own memory, so with two copies an attacker got twice
// the tries, and a restart wiped the count. Here the counts live in MongoDB: one small document
// per address, limit and minute, bumped with a single atomic update and deleted by MongoDB itself
// (a TTL index) once the minute is over. If the database can't be reached, the server falls back
// to counting in memory, so riders are never locked out by a database hiccup.
//
// Fixed one-minute windows: simple and cheap. At most, someone gets twice the limit across the
// edge of two windows, which is fine for slowing down guessing.

export function memoryStore({ maxKeys = 50_000 } = {}) {
  const counts = new Map(); // key -> { start, n }
  return {
    async hit(key, windowMs, now) {
      const start = Math.floor(now / windowMs) * windowMs;
      if (counts.size > maxKeys) for (const [k, v] of counts) if (v.start < start) counts.delete(k);
      if (counts.size > maxKeys) counts.clear();
      const c = counts.get(key);
      if (!c || c.start !== start) { counts.set(key, { start, n: 1 }); return 1; }
      c.n += 1;
      return c.n;
    },
  };
}

export function mongoStore(collection) {
  return {
    async hit(key, windowMs, now) {
      const start = Math.floor(now / windowMs) * windowMs;
      const doc = await collection.findOneAndUpdate(
        { _id: `${key}:${start}` },
        { $inc: { n: 1 }, $setOnInsert: { expiresAt: new Date(start + 2 * windowMs) } },
        { upsert: true, returnDocument: 'after' },
      );
      return doc?.n ?? 1;
    },
  };
}

// MongoDB deletes each counter soon after its window ends.
export const LIMIT_INDEXES = [['rateLimits', { expiresAt: 1 }, { name: 'expire_after_window', expireAfterSeconds: 0 }]];

// Returns a factory: limit({ name, windowMs, max }) gives Express middleware.
export function createLimiter({ store, fallback = memoryStore(), now = () => Date.now(), onError = () => {} } = {}) {
  let failing = false;
  return ({ name, windowMs, max }) => async (req, res, next) => {
    const key = `${name}:${req.ip || 'unknown'}`;
    const t = now();
    let n;
    try {
      n = store ? await store.hit(key, windowMs, t) : await fallback.hit(key, windowMs, t);
      failing = false;
    } catch (e) {
      if (!failing) onError(e); // report once per outage, not once per request
      failing = true;
      n = await fallback.hit(key, windowMs, t);
    }
    if (n > max) {
      const retry = Math.max(1, Math.ceil((Math.floor(t / windowMs) * windowMs + windowMs - t) / 1000));
      res.set('Retry-After', String(retry));
      return res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
    }
    next();
  };
}
