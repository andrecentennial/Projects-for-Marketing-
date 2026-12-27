// Remembers AI answers for a day, so the same question asked again is answered at once and
// doesn't cost another AI call or count against the daily AI budget.
// - Only good answers are kept: never errors, never "please talk to someone" safety replies.
// - Kept only in this copy's memory, never in the database, and forgotten after 24 hours or when
//   the cache is full (the least recently used answer goes first).
// - Questions are matched after tidying spaces and capitals: "What is 2x?" = "what is  2X ?".

export const normalizeQuestion = (q) => String(q).toLowerCase().replace(/\s+/g, ' ').replace(/\s*([?.!,])\s*$/, '$1').trim();

export function createAnswerCache({ max = 500, ttlMs = 24 * 3600_000, now = () => Date.now() } = {}) {
  const map = new Map(); // key -> { reply, at }; Map keeps insertion order, used as recency
  let hits = 0, misses = 0;
  return {
    get(question) {
      const key = normalizeQuestion(question);
      const e = map.get(key);
      if (!e || now() - e.at > ttlMs) { if (e) map.delete(key); misses += 1; return null; }
      map.delete(key); map.set(key, e); // most recently used goes last
      hits += 1;
      return e.reply;
    },
    set(question, reply) {
      if (typeof reply !== 'string' || !reply.trim()) return;
      const key = normalizeQuestion(question);
      map.delete(key);
      map.set(key, { reply, at: now() });
      while (map.size > max) map.delete(map.keys().next().value);
    },
    stats: () => ({ size: map.size, hits, misses }),
  };
}
