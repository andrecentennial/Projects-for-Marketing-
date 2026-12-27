// Emails sent in the background, with retries.
//
// A request that needs an email (a reset code, "your password was changed") saves it to the
// `outbox` collection and answers the rider straight away, so a slow email service can't hold up
// the app. A worker in each copy of the server sends what's waiting:
// - It claims one message at a time with an atomic update, so two copies never send the same one.
// - A claim lasts a minute; if a copy crashes mid-send, another picks the message up after that.
// - A failed send is retried after 5 s, 15 s, 45 s, 2 min and 5 min, then given up and reported.
// - A sent message is deleted at once. Reset emails hold a code, so they are never kept: each
//   also carries an expiry, and MongoDB deletes anything past it (a TTL index) even if unsent.

export const RETRY_DELAYS_MS = [5_000, 15_000, 45_000, 120_000, 300_000];
const CLAIM_MS = 60_000;

export const OUTBOX_INDEXES = [
  ['outbox', { expiresAt: 1 }, { name: 'expire_unsent', expireAfterSeconds: 0 }],
  ['outbox', { nextAt: 1 }, { name: 'nextAt' }],
];

export function createOutbox({ collection, mailer, now = () => Date.now(), onError = () => {}, retryDelaysMs = RETRY_DELAYS_MS, claimMs = CLAIM_MS }) {
  let running = null, again = false, timer = null;

  async function enqueue({ to, subject, text, ttlMs }) {
    const t = now();
    await collection.insertOne({ to, subject, text, attempts: 0, nextAt: t, claimedUntil: 0, expiresAtMs: t + ttlMs, expiresAt: new Date(t + ttlMs), createdAt: new Date(t) });
    kick();
  }

  async function claim() {
    const t = now();
    return collection.findOneAndUpdate(
      { nextAt: { $lte: t }, claimedUntil: { $lte: t }, expiresAtMs: { $gt: t } },
      { $set: { claimedUntil: t + claimMs } },
      { sort: { nextAt: 1 }, returnDocument: 'after' },
    );
  }

  async function sendWaiting() {
    let sent = 0;
    for (let m = await claim(); m; m = await claim()) {
      try {
        await mailer({ to: m.to, subject: m.subject, text: m.text });
        await collection.deleteOne({ _id: m._id });
        sent += 1;
      } catch (e) {
        const attempts = m.attempts + 1;
        const delay = retryDelaysMs[attempts - 1];
        if (delay == null || now() + delay >= m.expiresAtMs) {
          await collection.deleteOne({ _id: m._id }); // out of retries, or too late to be useful
          onError(e, { gaveUp: true, attempts });
        } else {
          await collection.updateOne({ _id: m._id }, { $set: { attempts, nextAt: now() + delay, claimedUntil: 0 } });
          onError(e, { gaveUp: false, attempts });
        }
      }
    }
    return sent;
  }

  // Send what's waiting now, without making the caller wait.
  function kick() {
    if (running) { again = true; return running; }
    running = sendWaiting().catch((e) => onError(e, { worker: true })).finally(() => {
      running = null;
      if (again) { again = false; kick(); }
    });
    return running;
  }

  return {
    enqueue,
    kick,
    // Resolves once nothing is being sent (tests use this).
    async idle() { while (running) await running; },
    // Check for due retries every few seconds.
    start(intervalMs = 5_000) { if (!timer) { timer = setInterval(kick, intervalMs); timer.unref?.(); } },
    stop() { clearInterval(timer); timer = null; },
  };
}
