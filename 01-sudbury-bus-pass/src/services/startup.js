// What the loading screen waits for before the app opens. Everything runs at once, and each
// step has a time limit, so a sleeping server or a dead signal can't trap someone on the
// loading screen: after LAUNCH_LIMIT_MS the app opens with whatever is ready, and the wallet
// falls back to the passes saved on the phone.
export const LAUNCH_LIMIT_MS = 12_000;

/** Resolve with the promise's value, or with `fallback` once `ms` passes. Never rejects. */
export function within(promise, ms, fallback) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    Promise.resolve(promise).then(
      (v) => { clearTimeout(timer); resolve(v); },
      () => { clearTimeout(timer); resolve(fallback); },
    );
  });
}

/**
 * Work out where the app opens and fetch what that screen needs.
 * deps: { getSession, getPendingCode, wakeUp, fetchPasses }  (injected so tests can fake them)
 * Returns { route: 'onboarding' | 'locked', session, resume, passes }.
 */
export async function prepareLaunch(deps, limitMs = LAUNCH_LIMIT_MS) {
  const woke = within(deps.wakeUp(), limitMs, false);            // wakes the free server
  const session = await within(deps.getSession(), 3_000, null);
  if (!session) {
    await woke;                                                  // so Continue works first time
    return { route: 'onboarding', session: null, resume: null, passes: null };
  }
  const code = await within(deps.getPendingCode(), 3_000, null);
  if (code) return { route: 'onboarding', session, resume: { session, recoveryCode: code }, passes: null };
  // Signed in: bring the passes now so the wallet opens already filled in.
  const passes = await within(deps.fetchPasses(session.token), limitMs, null);
  return { route: 'locked', session, resume: null, passes: Array.isArray(passes) ? passes : null };
}
