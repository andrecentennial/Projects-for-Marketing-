// Zero-dependency server: serves the chat page and (optionally) forwards
// non-arithmetic questions to Claude with a tutoring system prompt.
//   node --env-file=.env server.js     (Node 20+)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const PORT = process.env.PORT || 3000;
const ROOT = resolve('.');
const PUBLIC = join(ROOT, 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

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
    if (req.method === 'POST' && req.url === '/api/ask') {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 10_000) return res.writeHead(413).end();
      }
      const { question } = JSON.parse(body || '{}');
      const out = typeof question === 'string' && question.trim() ? await askClaude(question) : { error: 'Empty question' };
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(out));
      return;
    }
    const file = resolveStatic(new URL(req.url, 'http://x').pathname);
    if (!file) return res.writeHead(403).end();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(data);
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
}).listen(PORT, () => console.log(`Mathbuddy on http://localhost:${PORT}`));
