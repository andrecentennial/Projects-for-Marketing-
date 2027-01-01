# Load test: NorthRoute and Quotie servers

Run it yourself: `npm i --no-save autocannon@8 && node tools/loadtest.mjs` (10 s per endpoint, 50 connections).

Last run: 26 Dec 2026, on a 2-core cloud machine, Node 22. NorthRoute used the in-memory test database,
so these numbers are the server code alone. MongoDB Atlas adds a network round trip (usually a few ms
in the same region) to every database call.

| Endpoint | Requests/s | Median (ms) | Slowest 1% (ms) |
|---|---|---|---|
| NorthRoute GET /api/health | 10,605 | 3 | 12 |
| NorthRoute GET /api/products | 10,180 | 4 | 10 |
| NorthRoute GET /api/notices | 9,696 | 4 | 10 |
| NorthRoute GET /api/passes (signed in) | 9,400 | 4 | 10 |
| NorthRoute POST /api/login (10 at once) | 13 | 705 | 906 |
| Quotie GET / (app page) | 10,807 | 4 | 15 |
| Quotie GET /api/health | 43,484 | 1 | 2 |
| Quotie POST /api/ask (AI off) | 23,974 | 2 | 4 |

Quotie's /api/ask "errors" in the raw output are the test's first few requests sharing one address and
hitting the 6-a-minute AI limit, as designed.

## What it means

- **Sign-in is the limit, by design.** Each password check uses scrypt (OWASP settings) so stolen password
  hashes are slow to crack. One CPU core does roughly 6–7 checks a second. Render's free plan gives a
  fraction of a core, so expect about 1–2 sign-ins a second there. Everything else is far below its limit.
- **When to add capacity:** if sign-ins regularly queue (p99 over 2 s in Sentry), move to a paid Render
  plan with a full core first, then add a second copy. Both servers can now run as several copies:
  anti-guessing limits, the daily AI budget and the email queue are shared through MongoDB.
- **Before and after the scaling changes** (shared limits, email queue, answer and page caching): no
  endpoint got slower; reads were within normal run-to-run variation.
