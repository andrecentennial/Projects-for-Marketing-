// Running the server in production: request IDs, one log line per request, a readiness check,
// and a clean shutdown when Render replaces this copy during a deploy.
import crypto from 'node:crypto';

const GOOD_ID = /^[A-Za-z0-9_-]{8,64}$/;

// Every request gets an ID (kept if the caller sent a sensible one), returned in X-Request-Id so
// a rider's "something went wrong" can be matched to the log line. The log line holds no personal
// data: method, path without the query string, status and time. Health checks aren't logged.
export function requestLog({ log = (line) => console.log(line), skip = ['/api/health', '/api/ready'] } = {}) {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    const id = incoming && GOOD_ID.test(incoming) ? incoming : crypto.randomUUID();
    req.id = id;
    res.set('X-Request-Id', id);
    const t0 = process.hrtime.bigint();
    res.on('finish', () => {
      const path = (req.originalUrl || req.url).split('?')[0];
      if (skip.includes(path)) return;
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      log(JSON.stringify({ t: new Date().toISOString(), id, method: req.method, path: path.replace(/[0-9a-f]{24}/g, ':id'), status: res.statusCode, ms: Math.round(ms * 10) / 10 }));
    });
    next();
  };
}

// Readiness: can this copy reach the database right now? (Liveness stays /api/health, which
// never touches the database, so a database blip doesn't make Render restart a healthy copy.)
export async function databaseReady(db, timeoutMs = 2_000) {
  if (typeof db.command !== 'function') return true; // the in-memory test database
  let timer;
  try {
    await Promise.race([db.command({ ping: 1 }), new Promise((_, no) => { timer = setTimeout(() => no(new Error('timeout')), timeoutMs); })]);
    return true;
  } catch { return false; } finally { clearTimeout(timer); }
}

// On SIGTERM (Render sends it before replacing this copy): stop taking new connections, let
// requests in flight finish, send any queued emails, close the database, then exit. If that takes
// longer than graceMs, exit anyway.
export function gracefulShutdown({ server, outbox, mongo, graceMs = 20_000, log = console.log, exit = (code) => process.exit(code) }) {
  let closing = false;
  const stop = async (signal) => {
    if (closing) return;
    closing = true;
    log(`${signal}: finishing requests and closing`);
    const force = setTimeout(() => { log('Shutdown took too long; exiting'); exit(1); }, graceMs);
    force.unref?.();
    try {
      outbox?.stop();
      await new Promise((resolve) => server.close(() => resolve()));
      await outbox?.idle();
      await mongo?.close();
      clearTimeout(force);
      exit(0);
    } catch (e) {
      log(`Shutdown problem: ${e.message}`);
      exit(1);
    }
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
  return stop;
}
