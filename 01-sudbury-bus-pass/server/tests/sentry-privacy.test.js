// Error reports must reach Sentry without sign-in tokens, cookies or personal details.
// Runs the real instrument.mjs in a child process against a fake Sentry receiver.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// The child builds its secret values at runtime, so they never appear in source code
// (Sentry attaches nearby source lines to stack traces, which would cause false alarms).
const child = `
import http from 'node:http';
import { gunzipSync } from 'node:zlib';
const got = [];
const ingest = http.createServer((req, res) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => {
  let b = Buffer.concat(c); if (req.headers['content-encoding'] === 'gzip') b = gunzipSync(b); got.push(b.toString()); res.end('{}'); }); }).listen(Number(process.env.PROBE_PORT));
await new Promise((r) => ingest.once('listening', r));
const { createApp } = await import('./app.js');
const broken = () => ({ findOne: async () => { throw new Error('probe: database down'); } });
const app = createApp({ db: { collection: broken } }).listen(0);
await new Promise((r) => app.once('listening', r));
const token = ['tok', 'en', 'value', String(7 * 6)].join('-');
const email = ['rider', 'example.com'].join('@');
await fetch('http://127.0.0.1:' + app.address().port + '/api/passes?email=' + email, { headers: { Authorization: 'Bearer ' + token, Cookie: 'sid=' + token } });
const Sentry = await import('@sentry/node'); await Sentry.flush(3000);
const all = got.join('\\n');
console.log(JSON.stringify({ sent: all.includes('probe: database down'), token: all.includes(token), email: all.includes(email) }));
app.close(); ingest.close();
`;

test('Sentry gets the error but no token, cookie or email', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', child], {
    cwd: SERVER,
    env: { ...process.env, PROBE_PORT: '47321', SENTRY_DSN: 'http://key@127.0.0.1:47321/1', NODE_OPTIONS: '--import ./instrument.mjs' },
    encoding: 'utf8',
    timeout: 20000,
  });
  const line = r.stdout.trim().split('\n').pop();
  const out = JSON.parse(line);
  assert.equal(out.sent, true, 'the error should reach Sentry');
  assert.equal(out.token, false, 'sign-in token must not be sent');
  assert.equal(out.email, false, 'email must not be sent');
});
