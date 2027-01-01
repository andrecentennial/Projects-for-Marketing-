// Caching and shared limits: the same AI question isn't paid for twice, and limits hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { createAnswerCache, normalizeQuestion } from '../lib/answerCache.js';
import { createCounter, memoryStore } from '../lib/limits.js';

test('answer cache: tidied questions match, least recently used goes first, answers expire', () => {
  let t = 0;
  const c = createAnswerCache({ max: 2, ttlMs: 1_000, now: () => t });
  assert.equal(normalizeQuestion('  What is   2X ? '), 'what is 2x?');
  c.set('What is 2x?', 'A');
  assert.equal(c.get('what is  2X ?'), 'A');
  c.set('b', 'B'); c.get('What is 2x?'); c.set('c', 'C'); // "b" is least recently used
  assert.equal(c.get('b'), null);
  assert.equal(c.get('c'), 'C');
  t = 2_000;
  assert.equal(c.get('c'), null, 'forgotten after its time');
  c.set('empty', '  ');
  assert.equal(c.get('empty'), null, 'blank answers are never kept');
});

test('shared counter: counts per window, peeks without counting, and falls back to memory', async () => {
  let t = 0;
  const c = createCounter({ store: memoryStore(), now: () => t });
  assert.equal(await c.hit('ai-day', 1_000), 1);
  assert.equal(await c.hit('ai-day', 1_000), 2);
  assert.equal(await c.peek('ai-day', 1_000), 2);
  t = 1_000;
  assert.equal(await c.hit('ai-day', 1_000), 1, 'new window');
  const errors = [];
  const broken = createCounter({ store: { hit: async () => { throw new Error('db down'); } }, onError: (e) => errors.push(e) });
  assert.equal(await broken.hit('x', 60_000), 1);
  assert.equal(await broken.hit('x', 60_000), 2);
  assert.equal(errors.length, 1, 'reported once per outage');
});

test('server: a repeated AI question is answered from the cache, and the daily AI limit holds', async () => {
  let aiCalls = 0;
  const fakeAi = http.createServer((req, res) => {
    aiCalls += 1;
    req.resume();
    req.on('end', () => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ content: [{ text: `Hint number ${aiCalls}` }] })));
  }).listen(0);
  const port = 31000 + Math.floor(Math.random() * 9000);
  const server = spawn(process.execPath, ['server.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(port), MONGODB_URI: '', ANTHROPIC_API_KEY: 'test-key-not-real', ANTHROPIC_BASE_URL: `http://127.0.0.1:${fakeAi.address().port}`, AI_DAILY_LIMIT: '2' },
    stdio: 'ignore',
  });
  const base = `http://127.0.0.1:${port}`;
  const ask = async (question, ip = '9.9.9.1') => (await fetch(`${base}/api/ask`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify({ question }) })).json();
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(`${base}/api/health`); break; } catch { await sleep(100); } }
    assert.deepEqual(await ask('Why does a negative times a negative make a positive?'), { reply: 'Hint number 1' });
    assert.deepEqual(await ask('why does a negative times a negative make a positive ?', '9.9.9.2'), { reply: 'Hint number 1', cached: true });
    assert.equal(aiCalls, 1, 'the AI was asked once, not twice');
    assert.deepEqual(await ask('What is a slope?'), { reply: 'Hint number 2' });
    const third = await ask('What is a y-intercept?');
    assert.match(third.error, /today’s limit/, 'the third paid question is over the limit of 2');
    assert.equal(aiCalls, 2);
    assert.deepEqual(await ask('What is a slope?', '9.9.9.3'), { reply: 'Hint number 2', cached: true }, 'answers already known still work after the limit');
    const support = await ask('i want to die');
    assert.equal(support.support, true, 'safety replies come from people-first text, never the AI or the cache');
    assert.equal(aiCalls, 2);
  } finally { server.kill(); fakeAi.close(); }
});

test('server: pages are gzipped, every answer has a request ID, and SIGTERM shuts down cleanly', async () => {
  const port = 41000 + Math.floor(Math.random() * 9000);
  const lines = [];
  const server = spawn(process.execPath, ['server.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(port), MONGODB_URI: '', ANTHROPIC_API_KEY: '', NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  server.stdout.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(`${base}/api/health`); break; } catch { await sleep(100); } }
    const page = await fetch(`${base}/?name=secret`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(page.headers.get('content-encoding'), 'gzip');
    assert.match(await page.text(), /<html/i, 'still reads fine');
    const again = await fetch(`${base}/`, { headers: { 'accept-encoding': 'gzip', 'x-request-id': 'phone-req-0001' } });
    assert.equal(again.headers.get('x-request-id'), 'phone-req-0001');
    await again.text();
    await sleep(50);
    const log = lines.filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
    assert.ok(log.some((l) => l.id === 'phone-req-0001' && l.path === '/' && l.status === 200));
    assert.ok(!lines.join('').includes('secret'), 'query strings are never logged');
    // Windows has no SIGTERM (kill always forces), so the clean shutdown is checked on Linux and
    // Mac only. Render, where it matters, runs Linux.
    if (process.platform !== 'win32') {
      const exited = new Promise((r) => server.on('exit', (code) => r(code)));
      server.kill('SIGTERM');
      assert.equal(await exited, 0, 'clean exit');
      assert.ok(lines.some((l) => l.includes('SIGTERM: finishing requests')));
    }
  } finally { server.kill('SIGKILL'); }
});
