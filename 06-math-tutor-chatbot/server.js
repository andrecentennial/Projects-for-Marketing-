// Zero-dependency server: serves the chat page and (optionally) forwards
// non-arithmetic questions to Claude with a tutoring system prompt.
//   node --env-file=.env server.js     (Node 20+)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const PORT = process.env.PORT || 3000;
const ROOT = resolve('.');
const PUBLIC = join(ROOT, 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

// Optional practice tally in MongoDB (set MONGODB_URI). Stores only an anonymous
// device id, the kind of problem and the time. No names, no problem text.
const KINDS = new Set(['arithmetic', 'equation', 'percent']);
let progress = null;
if (process.env.MONGODB_URI) {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  progress = client.db(process.env.MONGODB_DB || 'mathbuddy').collection('progress');
  await progress.createIndex({ deviceId: 1, at: -1 }, { name: 'deviceId_at' });
  console.log('Practice progress: saving to MongoDB');
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw Object.assign(new Error('too big'), { status: 413 });
  }
  return JSON.parse(body || '{}');
}

const TUTOR_PROMPT = `You are Mathbuddy, a patient math tutor for high-school students (grades 9-12, Ontario curriculum).
- Guide, don't just hand over answers: ask one leading question or give one hint at a time.
- Use simple words, short sentences, and BEDMAS terminology.
- Show worked steps on separate lines when explaining.
- If the question isn't about math or school, kindly steer back to math.
- Never ask for personal information.`;

async function askClaude(question) {
  if (!process.env.ANTHROPIC_API_KEY) return { error: 'AI help is off. Add ANTHROPIC_API_KEY to .env to turn it on.' };
  const res = await fetch('https://api.anthropic.com/v1/messages', {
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
  if (!res.ok) return { error: `AI service error (${res.status})` };
  const data = await res.json();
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
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, ai: Boolean(process.env.ANTHROPIC_API_KEY), progress: Boolean(progress) }));
    }
    if (url.pathname === '/api/progress') {
      if (!progress) return res.writeHead(404).end();
      if (req.method === 'POST') {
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
      const { question } = await readJson(req);
      const out = typeof question === 'string' && question.trim() ? await askClaude(question) : { error: 'Empty question' };
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(out));
      return;
    }
    const file = resolveStatic(new URL(req.url, 'http://x').pathname);
    if (!file) return res.writeHead(403).end();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(data);
  } catch (err) {
    if (err.status === 413) return res.writeHead(413).end();
    if (err instanceof SyntaxError) return res.writeHead(400).end('Bad JSON');
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
}).listen(PORT, () => console.log(`Mathbuddy on http://localhost:${PORT}`));
