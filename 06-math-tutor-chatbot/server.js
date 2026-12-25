// Zero-dependency server: serves the chat page and (optionally) forwards
// non-arithmetic questions to Claude with a tutoring system prompt.
//   node --env-file=.env server.js     (Node 20+)
import http from 'node:http';
import { needsSupport, supportText } from './engine/safety.js';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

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
if (process.env.MONGODB_URI) {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  progress = client.db(process.env.MONGODB_DB || 'mathbuddy').collection('progress');
  await progress.createIndex({ deviceId: 1, at: -1 }, { name: 'deviceId_at' });
  // Privacy notice promises tallies are deleted after 12 months: MongoDB removes them itself.
  await progress.createIndex({ at: 1 }, { name: 'expire_12_months', expireAfterSeconds: 365 * 24 * 60 * 60 });
  console.log('Practice progress: saving to MongoDB');
}
// Limits that protect the AI bill and the database from scripts hammering the server.
// The per-address limit is best effort (addresses can be faked); the daily total is a hard cap.
const AI_PER_MINUTE = 6;
const AI_PER_DAY = Number(process.env.AI_DAILY_LIMIT) || 300;
const SAVES_PER_MINUTE = 30;
const recent = new Map(); // "bucket:address" -> request times in the last minute
let aiDay = '', aiToday = 0;

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}
function tooMany(bucket, req, max) {
  const now = Date.now();
  if (recent.size > 50_000) recent.clear();
  const key = `${bucket}:${clientIp(req)}`;
  const h = (recent.get(key) || []).filter((t) => now - t < 60_000);
  h.push(now);
  recent.set(key, h);
  return h.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, h] of recent) if (now - h[h.length - 1] >= 60_000) recent.delete(k); }, 60_000).unref();
function aiBudgetLeft() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== aiDay) { aiDay = today; aiToday = 0; }
  return aiToday < AI_PER_DAY;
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
  res = await fetch('https://api.anthropic.com/v1/messages', {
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
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const base = clean.startsWith('/engine/') ? ROOT : PUBLIC;
  const file = resolve(join(base, clean === '/' ? 'index.html' : clean));
  return file.startsWith(base) ? file : null; // blocks ../../ path tricks
}

http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, ai: Boolean(process.env.ANTHROPIC_API_KEY), progress: Boolean(progress), version: (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7) }));
    }
    if (url.pathname === '/api/progress') {
      if (!progress) return res.writeHead(404).end();
      if (req.method === 'POST') {
        if (tooMany('save', req, SAVES_PER_MINUTE)) return res.writeHead(429).end();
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
      if (tooMany('ai', req, AI_PER_MINUTE)) {
        return res.writeHead(429, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Slow down a little: try again in a minute.' }));
      }
      const { question } = await readJson(req);
      let out;
      if (typeof question !== 'string' || !question.trim()) out = { error: 'Empty question' };
      else if (needsSupport(question)) out = { support: true, reply: supportText() }; // people, not AI
      else if (process.env.ANTHROPIC_API_KEY && !aiBudgetLeft()) out = { error: 'AI help has reached today’s limit. Arithmetic, equations and percentages still work.' };
      else {
        if (process.env.ANTHROPIC_API_KEY) aiToday += 1;
        out = await askClaude(question);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(out));
      return;
    }
    const file = resolveStatic(new URL(req.url, 'http://x').pathname);
    if (!file) return res.writeHead(403).end();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(data);
  } catch (err) {
    if (err.status === 413) return res.writeHead(413).end();
    if (err instanceof URIError || err.code === 'ERR_INVALID_ARG_VALUE') return res.writeHead(400).end('Bad address');
    if (err instanceof SyntaxError) return res.writeHead(400).end('Bad JSON');
    if (err.code !== 'ENOENT') Sentry?.captureException(err);
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
}).listen(PORT, () => console.log(`Quotie on http://localhost:${PORT}`));
