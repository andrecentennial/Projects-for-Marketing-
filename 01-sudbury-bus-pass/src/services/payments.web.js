import { api } from './api';

/**
 * Web checkout: the browser goes to Stripe's own payment page. Stripe shows a Back link
 * there; it returns to the app with "?checkout=cancelled" and nothing is charged. After
 * paying, Stripe returns with "?checkout=paid" and the pass appears once Stripe confirms.
 * The return addresses are fixed on the server, never taken from the browser.
 */
export async function buyPass(token, productId, purchaseKey) {
  const session = await api.checkout(token, productId, purchaseKey);
  // Demo mode (server has no Stripe key yet): the server adds the pass with no payment.
  if (session.demo) return api.demoPurchase(token, productId, purchaseKey);
  window.location.assign(session.url);
  return { redirecting: true };
}

// Read (and clear) the result Stripe sent the browser back with: 'paid', 'cancelled' or null.
export function takeCheckoutResult() {
  try {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('checkout');
    if (!result) return null;
    url.searchParams.delete('checkout');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    return result === 'paid' || result === 'cancelled' ? result : null;
  } catch { return null; }
}
