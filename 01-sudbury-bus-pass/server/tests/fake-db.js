// A small in-memory stand-in for the MongoDB driver: just the calls the server uses.
import { ObjectId } from 'mongodb';

const same = (a, b) => (a instanceof ObjectId || b instanceof ObjectId ? String(a) === String(b) : a === b);
const OPS = { $gte: (a, b) => a >= b, $gt: (a, b) => a > b, $lte: (a, b) => a <= b, $lt: (a, b) => a < b };
function matches(doc, filter) {
  return Object.entries(filter).every(([k, v]) => {
    if (v && typeof v === 'object' && !(v instanceof ObjectId) && !(v instanceof Date) && Object.keys(v).some((o) => o in OPS)) {
      return Object.entries(v).every(([op, b]) => doc[k] !== undefined && OPS[op](doc[k], b));
    }
    return same(doc[k], v);
  });
}
function apply(d, u) {
  Object.assign(d, u.$set);
  for (const [k, v] of Object.entries(u.$inc || {})) d[k] = (d[k] ?? 0) + v;
}

class Cursor {
  constructor(docs) { this.docs = docs; }
  sort(spec) { const [[k, d]] = Object.entries(spec); this.docs.sort((a, b) => (a[k] > b[k] ? d : a[k] < b[k] ? -d : 0)); return this; }
  limit(n) { this.docs = this.docs.slice(0, n); return this; }
  async toArray() { return this.docs.map((d) => ({ ...d })); }
}

class Collection {
  constructor() { this.docs = []; this.ix = [{ key: { _id: 1 }, name: '_id_' }]; }
  async indexes() { return this.ix; }
  async createIndex(key, opts) { if (!this.ix.some((i) => i.name === opts.name)) this.ix.push({ key, ...opts }); }
  async dropIndex(name) { this.ix = this.ix.filter((i) => i.name !== name); }
  async countDocuments(f) { return this.docs.filter((d) => matches(d, f)).length; }
  find(f = {}) { return new Cursor(this.docs.filter((d) => matches(d, f))); }
  async findOne(f) { const d = this.docs.find((x) => matches(x, f)); return d ? { ...d } : null; }
  async insertOne(doc) { const _id = doc._id ?? new ObjectId(); this.docs.push({ ...doc, _id }); return { insertedId: _id }; }
  async insertMany(docs) { for (const d of docs) await this.insertOne(d); }
  async deleteOne(f) { const i = this.docs.findIndex((d) => matches(d, f)); if (i >= 0) this.docs.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; }
  async deleteMany(f) { const n = this.docs.length; this.docs = this.docs.filter((d) => !matches(d, f)); return { deletedCount: n - this.docs.length }; }
  // Atomic in real MongoDB; here there is no await between the find and the change, so also atomic.
  async findOneAndUpdate(f, u, opts = {}) {
    let list = this.docs.filter((x) => matches(x, f));
    if (opts.sort) { const [[k, dir]] = Object.entries(opts.sort); list = [...list].sort((a, b) => (a[k] > b[k] ? dir : a[k] < b[k] ? -dir : 0)); }
    let d = list[0];
    if (!d) {
      if (!opts.upsert) return null;
      const base = Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v !== 'object' || v instanceof ObjectId));
      d = { _id: base._id ?? new ObjectId(), ...base, ...u.$setOnInsert };
      this.docs.push(d);
    }
    const beforeChange = { ...d };
    apply(d, u);
    return { ...(opts.returnDocument === 'after' ? d : beforeChange) };
  }
  async updateOne(f, u, opts = {}) {
    const d = this.docs.find((x) => matches(x, f));
    if (!d) {
      if (!opts.upsert) return { matchedCount: 0, modifiedCount: 0 };
      const base = Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v !== 'object' || v instanceof ObjectId));
      await this.insertOne({ ...base, ...u.$setOnInsert, ...u.$set });
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
    }
    apply(d, u);
    return { matchedCount: 1, modifiedCount: u.$set || u.$inc ? 1 : 0 };
  }
}

export function fakeDb() {
  const colls = new Map();
  return { collection: (n) => { if (!colls.has(n)) colls.set(n, new Collection()); return colls.get(n); } };
}
