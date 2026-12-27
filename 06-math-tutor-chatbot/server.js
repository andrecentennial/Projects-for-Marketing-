// Zero-dependency server: serves the chat page and (optionally) forwards
// non-arithmetic questions to Claude with a tutoring system prompt.
//   node --env-file=.env server.js     (Node 20+)
import http from 'node:http';
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { needsSupport, supportText } from './engine/safety.js';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { createCounter, mongoStore, ensureLimitIndex } from './lib/limits.js';
import { createAnswerCache } from './lib/answerCache.js';

const PORT = process.env.PORT || 3000;
// Error reports (see instrument.mjs). Only loaded when Sentry is switched on.
const Sentry = process.env.SENTRY_DSN ? await import('@sentry/node') : null;
const ROOT = resolve('.');
const PUBLIC = join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

// Optional practice tally in MongoDB (set MONGODB_URI). Stores only an anonymous
// device id, the kind of problem and the time. No names, no problem text.
// "-solo": solved in Try it first before seeing any working.
const KINDS = new Set(['arithmetic', 'equation', 'quadratic', 'percent', 'arithmetic-solo', 'equation-solo', 'quadratic-solo', 'percent-solo',
  // finished practice sets: practice-<topic>-<level>
  ...['bedmas', 'fractions', 'equations', 'quadratics', 'percent'].flatMap((t) => [1, 2, 3].map((l) => `practice-${t}-${l}`))]);
let progress = null;
let limitStore = null; // shared counters (see lib/limits.js), when MongoDB is set up
let mongoClient = null;
if (process.env.MONGODB_URI) {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  mongoClient = client;
  progress = client.db(process.env.MONGODB_DB || 'mathbuddy').collection('progress');
  await progress.createIndex({ deviceId: 1, at: -1 }, { name: 'deviceId_at' });
  // Privacy notice promises tallies are deleted after 12 months: MongoDB removes them itself.
  await progress.createIndex({ at: 1 }, { name: 'expire_12_months', expireAfterSeconds: 365 * 24 * 60 * 60 });
  const rateLimits = client.db(process.env.MONGODB_DB || 'mathbuddy').collection('rateLimits');
  await ensureLimitIndex(rateLimits);
  limitStore = mongoStore(rateLimits);
  console.log('Practice progress: saving to MongoDB');
}
// Limits that protect the AI bill and the database from scripts hammering the server.
// The per-address limit is best effort (addresses can be faked); the daily total is a hard cap.
const AI_PER_MINUTE = 6;
const AI_PER_DAY = Number(process.env.AI_DAILY_LIMIT) || 300;
const SAVES_PER_MINUTE = 30;
const DAY_MS = 24 * 3600_000;
// Shared by every copy of the server when MongoDB is set up, so a second copy can't double
// anyone's limit or the AI bill. Without MongoDB, counted in this copy's memory.
const counter = createCounter({ store: limitStore, onError: (e) => Sentry?.captureException(e) });
// The same AI question asked again is answered from here: instant, and no AI cost.
const answers = createAnswerCache();

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}
async function tooMany(bucket, req, max) {
  return (await counter.hit(`${bucket}:${clientIp(req)}`, 60_000)) > max;
}
// Counts this AI call against today's budget (UTC day) and says whether it's still within it.
async function spendAiBudget() {
  return (await counter.hit('ai-day', DAY_MS)) <= AI_PER_DAY;
}

// Page files, kept in memory after the first read in production (they only change on deploy),
// with a gzipped copy for browsers that accept it (most of these files shrink by about 70%).
const fileCache = new Map();
async function readStatic(file) {
  const hit = fileCache.get(file);
  if (hit) return hit;
  const data = await readFile(file);
  const entry = { data, gz: /\.(html|css|js|json|svg|webmanifest)$/.test(file) && data.length > 1024 ? gzipSync(data) : null };
  if (process.env.NODE_ENV === 'production' && data.length < 1_000_000 && fileCache.size < 300) fileCache.set(file, entry);
  return entry;
}

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw Object.assign(new Error('too big'), { status: 413 });
  }
  const data = JSON.parse(body || '{}');
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; // "null", "[1]" or "5" count as empty
}

const TUTOR_PROMPT = `You are Quotie, a patient math tutor for high-school students (grades 9-12, Ontario curriculum).
- Guide, don't just hand over answers: ask one leading question or give one hint at a time.
- Use simple words, short sentences, and BEDMAS terminology.
- Show worked steps on separate lines when explaining.
- SAFETY FIRST: if the student mentions suicide, self-harm, wanting to die, being hurt or abused, or being in danger, never steer back to math. Reply warmly in a few short sentences, say they deserve support, and give these: in Canada call or text 9-8-8, or Kids Help Phone at 1-800-668-6868 (text CONNECT to 686868); in Jamaica 888-NEW-LIFE (888-639-5433); in danger right now, 9-1-1 in Canada or 119 in Jamaica. Encourage them to tell a trusted adult.
- If a student seems stressed or upset (about tests, school or anything else), be kind first and keep it gentle.
- If the question isn't about math or school and the student is not in distress, kindly steer back to math.
- Never ask for personal information.`;

async function askClaude(question) {
  if (!process.env.ANTHROPIC_API_KEY) return { error: 'AI help is off. Add ANTHROPIC_API_KEY to .env to turn it on.' };
  let res;
  try {
  // ANTHROPIC_BASE_URL is only for tests (a fake AI on this machine); leave it unset.
  res = await fetch(`${process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
    signal: AbortSignal.timeout(25_000), // a slow AI service can't hang the student's request
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: 600,
      system: TUTOR_PROMPT,
      messages: [{ role: 'user', content: question.slice(0, 1000) }],
    }),
  });
  } catch {
    return { error: 'AI help is slow or unreachable right now. Arithmetic, equations and percentages still work; try the hint again in a minute.' };
  }
  if (!res.ok) return { error: `AI service error (${res.status})` };
  const data = await res.json().catch(() => null);
  if (!data) return { error: 'AI help sent back something unreadable. Try again in a minute.' };
  return { reply: data.content?.map((c) => c.text ?? '').join('') };
}

// Static files: /engine/* comes from the shared engine folder, everything else from /public
function resolveStatic(urlPath) {
  // "/" means the app page. Checked before normalize(), which turns "/" into "\\" on Windows.
  const clean = normalize(decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath)).replace(/^(\.\.[/\\])+/, '');
  const base = urlPath.startsWith('/engine/') ? ROOT : PUBLIC; // the raw path: "\\" on Windows after normalize()
  const file = resolve(join(base, clean === '/' ? 'index.html' : clean));
  return file.startsWith(base) ? file : null; // blocks ../../ path tricks
}

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
  // A request ID on every answer, and one log line per request with no personal data:
  // method, path without the query string, status and time. Health checks aren't logged.
  const incoming = String(req.headers['x-request-id'] || '');
  const id = /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', id);
  const t0 = process.hrtime.bigint();
  res.on('finish', () => {
    const path = String(req.url || '').split('?')[0];
    if (path === '/api/health' || process.env.LOG_REQUESTS === 'off') return;
    console.log(JSON.stringify({ t: new Date().toISOString(), id, method: req.method, path, status: res.statusCode, ms: Math.round(Number(process.hrtime.bigint() - t0) / 1e5) / 10 }));
  });
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, ai: Boolean(process.env.ANTHROPIC_API_KEY), progress: Boolean(progress), version: (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7) }));
    }
    if (url.pathname === '/api/progress') {
      if (!progress) return res.writeHead(404).end();
      if (req.method === 'POST') {
        if (await tooMany('save', req, SAVES_PER_MINUTE)) return res.writeHead(429).end();
        const { deviceId, kind } = await readJson(req);
        if (!UUID.test(deviceId || '') || !KINDS.has(kind)) return res.writeHead(400).end();
        await progress.insertOne({ deviceId, kind, at: new Date() });
        return res.writeHead(204).end();
      }
      const deviceId = url.searchParams.get('deviceId') || '';
      if (!UUID.test(deviceId)) return res.writeHead(400).end();
      const rows = await progress.aggregate([{ $match: { deviceId } }, { $group: { _id: '$kind', count: { $sum: 1 } } }]).toArray();
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(Object.fromEntries(rows.map((r) => [r._id, r.count]))));
    }
    if (req.method === 'POST' && req.url === '/api/ask') {
      if (await tooMany('ai', req, AI_PER_MINUTE)) {
        return res.writeHead(429, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Slow down a little: try again in a minute.' }));
      }
      const { question } = await readJson(req);
      let out;
      const known = typeof question === 'string' && question.trim() && !needsSupport(question) ? answers.get(question) : null;
      if (typeof question !== 'string' || !question.trim()) out = { error: 'Empty question' };
      else if (needsSupport(question)) out = { support: true, reply: supportText() }; // people, not AI
      else if (known) out = { reply: known, cached: true }; // asked before: free and instant
      else if (process.env.ANTHROPIC_API_KEY && !(await spendAiBudget())) out = { error: 'AI help has reached today’s limit. Arithmetic, equations and percentages still work.' };
      else {
        out = await askClaude(question);
        if (out.reply) answers.set(question, out.reply);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(out));
      return;
    }
    const file = resolveStatic(new URL(req.url, 'http://x').pathname);
    if (!file) return res.writeHead(403).end();
    const { data, gz } = await readStatic(file);
    const type = TYPES[extname(file)] || 'application/octet-stream';
    if (gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
      return res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }).end(gz);
    }
    res.writeHead(200, { 'Content-Type': type, Vary: 'Accept-Encoding' }).end(data);
  } catch (err) {
    if (err.status === 413) return res.writeHead(413).end();
    if (err instanceof URIError || err.code === 'ERR_INVALID_ARG_VALUE') return res.writeHead(400).end('Bad address');
    if (err instanceof SyntaxError) return res.writeHead(400).end('Bad JSON');
    if (err.code !== 'ENOENT') Sentry?.captureException(err);
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
}).listen(PORT, () => console.log(`Quotie on http://localhost:${PORT}`));

// Render sends SIGTERM before replacing this copy: stop taking new requests, let the ones in
// flight finish, close the database, then exit (or exit anyway after 20 s).
let closing = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    if (closing) return;
    closing = true;
    console.log(`${signal}: finishing requests and closing`);
    setTimeout(() => process.exit(1), 20_000).unref();
    server.close(async () => { await mongoClient?.close().catch(() => {}); process.exit(0); });
    server.closeIdleConnections?.();
  });
}
