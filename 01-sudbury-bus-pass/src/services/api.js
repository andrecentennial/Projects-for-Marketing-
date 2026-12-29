// The live server. Store builds set EXPO_PUBLIC_API_URL in eas.json; `npx expo start` on a laptop
// doesn't read eas.json, so without this fallback requests went to "undefined/api/..." and the
// Expo dev server answered 404. A .env file can still point at a local server instead.
export const DEFAULT_API_URL = 'https://rideeasy-api.onrender.com';
const BASE = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

// The free server sleeps after 15 quiet minutes, and its gateway answers 502 while it wakes (up
// to about a minute). The app starts this when it opens and keeps asking until the server is
// really up, so it's usually awake by the time someone taps Continue. Never throws.
export async function wakeServer() {
  const until = Date.now() + config.wakeLimitMs;
  while (Date.now() < until) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return true;
    } catch { /* offline or still waking */ }
    await new Promise((res) => setTimeout(res, config.wakePollMs));
  }
  return false;
}

// Bad connection: every request gives up after 15 s instead of hanging, and reads are tried
// once more (a weak signal often answers the second time). Writes are not retried for that,
// and purchases carry their own key so a retry can't charge twice.
// Sleeping server: Render's gateway answers 502/503/504 while the server wakes. Those requests
// never reached NorthRoute, so any request (sign-up included) is safely sent again, a few times.
export const config = {
  timeoutMs: 15_000, retryDelayMs: 1_500,
  wakeDelaysMs: [2_000, 4_000, 8_000, 15_000, 20_000], // about 50 s in all: a full cold start
  wakeLimitMs: 60_000, wakePollMs: 2_000,
};

export class ApiError extends Error {
  constructor(message, { status = 0, offline = false, code = '', gateway = false } = {}) {
    super(message);
    this.gateway = gateway; // true: the hosting gateway answered, the server itself never saw it
    this.code = code;       // a stable reason from the server, e.g. NO_PASSWORD
    this.status = status;   // HTTP status, 0 when the server never answered
    this.offline = offline; // true: no connection / timed out
  }
}

async function once(path, { token, method, body }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), config.timeoutMs);
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Network request failed', { offline: true });
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const ours = typeof data.error === 'string'; // NorthRoute's own errors always carry { error }
    const gateway = !ours && [502, 503, 504].includes(res.status);
    throw new ApiError(ours ? data.error : gateway ? 'NorthRoute is starting up. Try again in a moment.' : `Request failed (${res.status})`,
      { status: res.status, code: typeof data.code === 'string' ? data.code : '', gateway });
  }
  return data;
}

async function request(path, { token, method = 'GET', body } = {}) {
  let readRetried = false;
  for (let wake = 0; ; ) {
    try {
      return await once(path, { token, method, body });
    } catch (e) {
      if (e.gateway && wake < config.wakeDelaysMs.length) {
        await new Promise((r) => setTimeout(r, config.wakeDelaysMs[wake++]));
        continue;
      }
      const retryable = method === 'GET' && !readRetried && (e.offline || e.status >= 500);
      if (!retryable) throw e;
      readRetried = true;
      await new Promise((r) => setTimeout(r, config.retryDelayMs));
    }
  }
}

export const api = {
  register: (profile) => request('/api/register', { method: 'POST', body: profile }),
  login: (email, password) => request('/api/login', { method: 'POST', body: { email, password } }),
  // Forgot password: email a 6-digit code, then trade it (or the recovery code) for a new password.
  forgotPassword: (email) => request('/api/password/forgot', { method: 'POST', body: { email } }),
  resetPassword: ({ email, code, recoveryCode, newPassword }) =>
    request('/api/password/reset', { method: 'POST', body: { email, code, recoveryCode, newPassword } }),
  setPassword: (token, currentPassword, newPassword) =>
    request('/api/password', { token, method: 'POST', body: { currentPassword, newPassword } }),
  me: (token) => request('/api/me', { token }),
  // Every pass bought, with its price, for purchase history and receipts.
  purchases: (token) => request('/api/purchases', { token }),
  // Lost or dead phone: email + the recovery code shown at sign-up.
  restore: (email, recoveryCode) => request('/api/restore', { method: 'POST', body: { email, recoveryCode } }),
  passes: (token) => request('/api/passes', { token }),
  deleteAccount: (token) => request('/api/account', { token, method: 'DELETE' }),
  exportData: (token) => request('/api/me/export', { token }),
  paymentSheet: (token, productId, purchaseKey) =>
    request('/api/payment-sheet', { token, method: 'POST', body: { productId, purchaseKey } }),
  activate: (token, passId) => request(`/api/passes/${passId}/activate`, { token, method: 'POST' }),
  // Web only: a Stripe checkout page for this pass (or { demo: true } before payments are on).
  checkout: (token, productId, purchaseKey) =>
    request('/api/checkout', { token, method: 'POST', body: { productId, purchaseKey } }),
  demoPurchase: (token, productId, purchaseKey) => request('/api/demo-purchase', { token, method: 'POST', body: { productId, purchaseKey } }),
  newRecoveryCode: (token) => request('/api/recovery-code', { token, method: 'POST' }),
  // Fares and service notices are set by the agency in the admin panel.
  products: () => request('/api/products'),
  notices: () => request('/api/notices'),
  // Live buses (City of Greater Sudbury open data). Only a stop ID is sent, never the rider's location.
  liveStops: () => request('/api/live/stops'),
  liveBuses: () => request('/api/live/buses'),
  liveArrivals: (stopId) => request(`/api/live/stops/${encodeURIComponent(stopId)}/arrivals`),
};

// Shown only if the server can't be reached. Real prices come from the server.
export const PRODUCTS = [
  { id: 'single', name: 'Single ride', priceCents: 400, rides: 1, days: null },
  { id: 'day', name: 'Day pass', priceCents: 1150, rides: null, days: 1 },
  { id: 'six', name: '6-ride card', priceCents: 2000, rides: 6, days: null },
  { id: 'month', name: '31-day pass', priceCents: 10050, rides: null, days: 31 },
];
