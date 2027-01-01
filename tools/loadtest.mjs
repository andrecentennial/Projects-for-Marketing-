// Load test for the two servers (NorthRoute and Quotie), run on this machine.
//
//   npm i --no-save autocannon@8
//   node tools/loadtest.mjs [seconds per endpoint, default 10] [connections, default 50]
//
// NorthRoute runs in this process with the in-memory test database, so the numbers show what
// the server code itself can do. A real MongoDB (Atlas) adds a network round trip to every
// database call: expect slower times there, and see docs/LOAD-TEST.md for how to read them.
// Each request says it comes from a different address, so the anti-guessing limits (which
// count per address) don't stop the test; that matches many riders, not one attacker.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import crypto from 'node:crypto';

let autocannon;
try { autocannon = (await import('autocannon')).default; }
catch { console.error('Install it first: npm i --no-save autocannon@8'); process.exit(1); }

const SECONDS = Number(process.argv[2]) || 10;
const CONNECTIONS = Number(process.argv[3]) || 50;
let n = 0;
const fakeIp = () => { n += 1; return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`; };

async function run(title, url, opts = {}) {
  const result = await autocannon({
    url, duration: SECONDS, connections: opts.connections || CONNECTIONS, method: opts.method || 'GET',
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    body: opts.body,
    setupClient: (client) => client.on('response', () => client.setHeaders({ 'content-type': 'application/json', 'x-forwarded-for': fakeIp(), ...(opts.headers || {}) })),
  });
  const row = {
    endpoint: title,
    'req/s': Math.round(result.requests.average),
    'p50 ms': result.latency.p50,
    'p99 ms': result.latency.p99,
    errors: result.errors + result.timeouts + (result.non2xx || 0),
  };
  console.log(JSON.stringify(row));
  return row;
}

const rows = [];

// ---------- NorthRoute ----------
const { createApp, ensureIndexes } = await import('../01-sudbury-bus-pass/server/app.js');
const { fakeDb } = await import('../01-sudbury-bus-pass/server/tests/fake-db.js');
const db = fakeDb();
await ensureIndexes(db);
const app = createApp({ db });
const server = app.listen(0);
const nr = `http://127.0.0.1:${server.address().port}`;
// One signed-in rider for the "my passes" test.
const reg = await fetch(`${nr}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'load@example.com', password: 'Load test 2026', name: 'Load' }) }).then((r) => r.json());
const token = reg.token;

rows.push(await run('NorthRoute GET /api/health', `${nr}/api/health`));
rows.push(await run('NorthRoute GET /api/products', `${nr}/api/products`));
rows.push(await run('NorthRoute GET /api/notices', `${nr}/api/notices`));
rows.push(await run('NorthRoute GET /api/passes (signed in)', `${nr}/api/passes`, { headers: { authorization: `Bearer ${token}` } }));
rows.push(await run('NorthRoute POST /api/login (password check)', `${nr}/api/login`, { method: 'POST', connections: 10,
  body: JSON.stringify({ email: 'load@example.com', password: 'Load test 2026' }) }));
server.close();

// ---------- Quotie ----------
const port = 30000 + crypto.randomInt(0, 9999);
const quotie = spawn(process.execPath, ['server.js'], { cwd: new URL('../06-math-tutor-chatbot/', import.meta.url), env: { ...process.env, PORT: String(port), MONGODB_URI: '', ANTHROPIC_API_KEY: '' }, stdio: 'ignore' });
const q = `http://127.0.0.1:${port}`;
for (let i = 0; i < 50; i++) { try { await fetch(`${q}/api/health`); break; } catch { await sleep(100); } }
rows.push(await run('Quotie GET / (the app page)', `${q}/`));
rows.push(await run('Quotie GET /api/health', `${q}/api/health`));
rows.push(await run('Quotie POST /api/ask (AI off)', `${q}/api/ask`, { method: 'POST', body: JSON.stringify({ question: 'Why do we flip the sign when dividing by a negative?' }) }));
quotie.kill();

console.log('\n| Endpoint | Requests/s | Median (ms) | Slowest 1% (ms) | Errors |\n|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.endpoint} | ${r['req/s']} | ${r['p50 ms']} | ${r['p99 ms']} | ${r.errors} |`);
console.log(`\n${SECONDS} s per endpoint, ${CONNECTIONS} connections (10 for login), Node ${process.version}, ${(await import('node:os')).cpus().length} CPU cores.`);
process.exit(0);
