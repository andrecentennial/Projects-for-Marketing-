const BASE = process.env.EXPO_PUBLIC_API_URL;

async function request(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  register: (profile) => request('/api/register', { method: 'POST', body: profile }),
  // Lost or dead phone: email + the recovery code shown at sign-up.
  restore: (email, recoveryCode) => request('/api/restore', { method: 'POST', body: { email, recoveryCode } }),
  passes: (token) => request('/api/passes', { token }),
  deleteAccount: (token) => request('/api/account', { token, method: 'DELETE' }),
  paymentSheet: (token, productId) =>
    request('/api/payment-sheet', { token, method: 'POST', body: { productId } }),
  activate: (token, passId) => request(`/api/passes/${passId}/activate`, { token, method: 'POST' }),
  demoPurchase: (token, productId) => request('/api/demo-purchase', { token, method: 'POST', body: { productId } }),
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
