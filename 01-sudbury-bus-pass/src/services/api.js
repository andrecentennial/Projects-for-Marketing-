// The live server. Store builds set EXPO_PUBLIC_API_URL in eas.json; `npx expo start` on a laptop
// doesn't read eas.json, so without this fallback requests went to "undefined/api/..." and the
// Expo dev server answered 404. A .env file can still point at a local server instead.
export const DEFAULT_API_URL = 'https://rideeasy-api.onrender.com';
const BASE = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

// The free server sleeps after 15 minutes idle and takes up to a minute to wake. Pinging it when
// the app opens means it's usually awake by the time someone taps Continue. Errors are ignored.
export function wakeServer() {
  // Resolves true once the server answers (false if it can't be reached); never throws.
  try {
    return fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

// Bad connection: every request gives up after 15 s instead of hanging, and reads are tried
// once more (a sleeping server or a weak signal often answers the second time). Writes are not
// retried here; purchases carry their own key so a retry can't charge twice.
export const config = { timeoutMs: 15_000, retryDelayMs: 1_500 };

export class ApiError extends Error {
  constructor(message, { status = 0, offline = false, code = '' } = {}) {
    super(message);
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
  if (!res.ok) throw new ApiError(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`, { status: res.status, code: typeof data.code === 'string' ? data.code : '' });
  return data;
}

async function request(path, { token, method = 'GET', body } = {}) {
  try {
    return await once(path, { token, method, body });
  } catch (e) {
    const retryable = method === 'GET' && (e.offline || e.status >= 500);
    if (!retryable) throw e;
    await new Promise((r) => setTimeout(r, config.retryDelayMs));
    return once(path, { token, method, body });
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
  // Lost or dead phone: email + the recovery code shown at sign-up.
  restore: (email, recoveryCode) => request('/api/restore', { method: 'POST', body: { email, recoveryCode } }),
  passes: (token) => request('/api/passes', { token }),
  deleteAccount: (token) => request('/api/account', { token, method: 'DELETE' }),
  paymentSheet: (token, productId, purchaseKey) =>
    request('/api/payment-sheet', { token, method: 'POST', body: { productId, purchaseKey } }),
  activate: (token, passId) => request(`/api/passes/${passId}/activate`, { token, method: 'POST' }),
  demoPurchase: (token, productId, purchaseKey) => request('/api/demo-purchase', { token, method: 'POST', body: { productId, purchaseKey } }),
  newRecoveryCode: (token) => request('/api/recovery-code', { token, method: 'POST' }),
  // Fares and service notices are set by the agency in the admin panel.
  products: () => request('/api/products'),
  notices: () => request('/api/notices'),
};

// Shown only if the server can't be reached. Real prices come from the server.
export const PRODUCTS = [
  { id: 'single', name: 'Single ride', priceCents: 350 },
  { id: 'day', name: 'Day pass', priceCents: 1000 },
  { id: 'six', name: '6-ride card', priceCents: 1800 },
  { id: 'month', name: '31-day pass', priceCents: 8800 },
];
