// The code on screen while boarding. It used to live only in the wallet screen, so opening
// "Buses near me", a phone call or a restart lost a ride the rider had already used.
// No React here, so it's easy to test.

/** A saved code if it's still good at `now`, else null. Garbage and far-future times count as none. */
export function restoreCode(saved, now, maxMs = 5 * 60_000) {
  const ok = saved && typeof saved.qr === 'string' && saved.qr && Number.isFinite(saved.expiresAt);
  return ok && saved.expiresAt > now && saved.expiresAt <= now + maxMs + 5_000 ? { qr: saved.qr, expiresAt: saved.expiresAt } : null;
}

/** The running code the server knows about, with the most time left. */
export function codeFromPasses(passes, now) {
  const running = (Array.isArray(passes) ? passes : []).map((p) => p.active)
    .filter((a) => a && typeof a.qr === 'string' && a.expiresInSeconds > 0)
    .sort((a, b) => b.expiresInSeconds - a.expiresInSeconds)[0];
  return running ? { qr: running.qr, expiresAt: now + running.expiresInSeconds * 1000 } : null;
}
